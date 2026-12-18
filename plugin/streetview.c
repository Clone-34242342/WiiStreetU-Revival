#include <ctype.h>
#include <content_redirection/redirection.h>
#include <coreinit/mutex.h>
#include <coreinit/semaphore.h>
#include <coreinit/time.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <coreinit/debug.h>
#include <coreinit/thread.h>
#include "wii-street-u-title.h"
#include "guide-rings.h"
#include "google-roots.h"
#include <curl/curl.h>
#include <math.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wups.h>
#include <wups/config/WUPSConfigItemBoolean.h>
#include <wups/config/WUPSConfigItemMultipleValues.h>
#include <wups/config_api.h>
#include <wups/storage.h>

/* Keep the installed probe's name so Wiiload replaces it in the current session. */
WUPS_PLUGIN_NAME("Wii Street U HTTPS Probe");
WUPS_PLUGIN_DESCRIPTION("Supplies live Street View, maps, search and weather to Wii Street U.");
WUPS_PLUGIN_VERSION("v0.4.16");
WUPS_PLUGIN_LICENSE("GPL");
WUPS_USE_STORAGE("wii_street_u_direct");

enum { MAX_DOWNLOAD = 1024 * 1024 };
enum { PANORAMA_LANE, MAP_LANE, WALK_LANE, WALK_HELPER, DETAIL_LANE, DETAIL_HELPER, DETAIL_THIRD, LOCAL_DATA_LANE, SERVICE_LANES };
static bool walkLaneReady;
static OSThread serviceThread[SERVICE_LANES];
static _Alignas(32) uint8_t serviceStack[SERVICE_LANES][96 * 1024];
static atomic_bool stopping;
static bool threadStarted[SERVICE_LANES];
static bool curlReady;
static atomic_bool detailedLogging = false;
static atomic_bool autoEnterStreetView = false;
static atomic_bool historicalEvents = true;
static atomic_bool preferPreV96 = true;
static atomic_bool originalMenus = false;
static atomic_int initialPanoramaDetail = 2;
static atomic_int sharpenPanoramaDetail = 3;
static atomic_bool gradualSharpening = false;
static atomic_bool tvStreetViewCoverage = true;
static atomic_bool tvMapAndSatellite = true;
static const char loggingKey[] = "detailed_logging";
static const char autoEnterKey[] = "auto_enter_street_view";
static const char historicalEventsKey[] = "historical_event_imagery";
static const char preferPreV96Key[] = "prefer_pre_v96_google_imagery";
static const char originalMenusKey[] = "original_menus";
static const char initialPanoramaDetailKey[] = "initial_panorama_detail";
static const char sharpenPanoramaDetailKey[] = "sharpen_panorama_detail";
static const char gradualSharpeningKey[] = "gradual_sharpening";
static const char tvStreetViewCoverageKey[] = "tv_street_view_coverage";
static const char tvMapAndSatelliteKey[] = "tv_map_and_satellite";

static atomic_bool googleRoad = true;
static const char googleRoadKey[] = "google_roads";
static atomic_bool googleSatellite = true;
static const char googleSatelliteKey[] = "google_satellite";
static bool WSULoggingEnabled(void) {
    return atomic_load_explicit(&detailedLogging, memory_order_relaxed);
}

static void saveSetting(const char *key, bool enabled) {
    WUPSStorageError status = WUPSStorageAPI_StoreBool(NULL, key, enabled);
    if (status == WUPS_STORAGE_ERROR_SUCCESS)
        status = WUPSStorageAPI_SaveStorage(false);
    if (status != WUPS_STORAGE_ERROR_SUCCESS)
        OSReport("[WSU Direct] Could not save setting %s (%d)\n", key, (int)status);
}

static void loggingChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&detailedLogging, enabled, memory_order_relaxed);
    saveSetting(loggingKey, enabled);
}

static void autoEnterChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&autoEnterStreetView, enabled, memory_order_relaxed);
    saveSetting(autoEnterKey, enabled);
}

static void historicalEventsChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&historicalEvents, enabled, memory_order_relaxed);
    saveSetting(historicalEventsKey, enabled);
}

static void preferPreV96Changed(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&preferPreV96, enabled, memory_order_relaxed);
    saveSetting(preferPreV96Key, enabled);
}

static void originalMenusChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&originalMenus, enabled, memory_order_relaxed);
    saveSetting(originalMenusKey, enabled);
}

static void storeDetail(const char *key, atomic_int *setting, uint32_t level) {
    if (level > 5) return;
    atomic_store_explicit(setting, (int)level, memory_order_relaxed);
    if (WUPSStorageAPI_StoreInt(NULL, key, (int32_t)level) == WUPS_STORAGE_ERROR_SUCCESS)
        WUPSStorageAPI_SaveStorage(false);
}

static void initialPanoramaDetailChanged(ConfigItemMultipleValues *item, uint32_t level) {
    (void)item;
    storeDetail(initialPanoramaDetailKey, &initialPanoramaDetail, level);
}

static void sharpenPanoramaDetailChanged(ConfigItemMultipleValues *item, uint32_t level) {
    (void)item;
    storeDetail(sharpenPanoramaDetailKey, &sharpenPanoramaDetail, level);
}

static void tvStreetViewCoverageChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&tvStreetViewCoverage, enabled, memory_order_relaxed);
    saveSetting(tvStreetViewCoverageKey, enabled);
}

static void gradualSharpeningChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&gradualSharpening, enabled, memory_order_relaxed);
    saveSetting(gradualSharpeningKey, enabled);
}

static void tvMapAndSatelliteChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store_explicit(&tvMapAndSatellite, enabled, memory_order_relaxed);
    saveSetting(tvMapAndSatelliteKey, enabled);
}

static void googleRoadChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store(&googleRoad, enabled);
    saveSetting(googleRoadKey, enabled);
}

static void googleSatelliteChanged(ConfigItemBoolean *item, bool enabled) {
    (void)item;
    atomic_store(&googleSatellite, enabled);
    saveSetting(googleSatelliteKey, enabled);
}

static WUPSConfigAPICallbackStatus configOpened(WUPSConfigCategoryHandle root) {
    static ConfigItemMultipleValuesPair initialLevels[] = {
        {0, "0"}, {1, "1"}, {2, "2 (default)"}, {3, "3"}, {4, "4"}, {5, "5"}
    };
    static ConfigItemMultipleValuesPair sharpenLevels[] = {
        {0, "0"}, {1, "1"}, {2, "2"}, {3, "3 (default)"}, {4, "4"}, {5, "5"}
    };
    WUPSConfigAPIStatus status = WUPSConfigItemMultipleValues_AddToCategory(
        root, initialPanoramaDetailKey, "Initial Panorama Detail", 2,
        atomic_load_explicit(&initialPanoramaDetail, memory_order_relaxed),
        initialLevels, 6, initialPanoramaDetailChanged);
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemMultipleValues_AddToCategory(
            root, sharpenPanoramaDetailKey, "Sharpen Panorama To", 3,
            atomic_load_explicit(&sharpenPanoramaDetail, memory_order_relaxed),
            sharpenLevels, 6, sharpenPanoramaDetailChanged);
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, gradualSharpeningKey, "Gradual Sharpening", false,
            atomic_load_explicit(&gradualSharpening, memory_order_relaxed),
            gradualSharpeningChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, tvStreetViewCoverageKey, "TV Street View Coverage", true,
            atomic_load_explicit(&tvStreetViewCoverage, memory_order_relaxed),
            tvStreetViewCoverageChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, tvMapAndSatelliteKey, "TV Map and Satellite", true,
            atomic_load_explicit(&tvMapAndSatellite, memory_order_relaxed),
            tvMapAndSatelliteChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, googleRoadKey, "Road Map (relaunch)", true, atomic_load(&googleRoad),
            googleRoadChanged, "Google Maps", "OpenStreetMap");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, googleSatelliteKey, "Satellite Imagery (relaunch)", true, atomic_load(&googleSatellite),
            googleSatelliteChanged, "Google Maps", "EOX + regional");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, loggingKey, "Detailed logging", false, WSULoggingEnabled(), loggingChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, autoEnterKey, "Auto-enter Street View", false,
            atomic_load_explicit(&autoEnterStreetView, memory_order_relaxed),
            autoEnterChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, historicalEventsKey, "Historical event imagery", true,
            atomic_load_explicit(&historicalEvents, memory_order_relaxed),
            historicalEventsChanged, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, preferPreV96Key, "Prefer pre-v96 Google imagery", true,
            atomic_load_explicit(&preferPreV96, memory_order_relaxed),
            preferPreV96Changed, "On", "Off");
    if (status == WUPSCONFIG_API_RESULT_SUCCESS)
        status = WUPSConfigItemBoolean_AddToCategoryEx(
            root, originalMenusKey, "Original Game Asset Menus", false,
            atomic_load_explicit(&originalMenus, memory_order_relaxed),
            originalMenusChanged, "True", "False");
    return status == WUPSCONFIG_API_RESULT_SUCCESS
        ? WUPSCONFIG_API_CALLBACK_RESULT_SUCCESS : WUPSCONFIG_API_CALLBACK_RESULT_ERROR;
}

static void configClosed(void) {}

static void loadSetting(const char *key, atomic_bool *setting) {
    bool enabled;
    WUPSStorageError storage = WUPSStorageAPI_GetBool(NULL, key, &enabled);
    if (storage == WUPS_STORAGE_ERROR_SUCCESS)
        atomic_store_explicit(setting, enabled, memory_order_relaxed);
    else if (storage != WUPS_STORAGE_ERROR_NOT_FOUND)
        OSReport("[WSU Direct] Could not read setting %s (%d)\n", key, (int)storage);
}

static void loadDetail(const char *key, atomic_int *setting) {
    int32_t value;
    if (WUPSStorageAPI_GetInt(NULL, key, &value) == WUPS_STORAGE_ERROR_SUCCESS &&
        value >= 0 && value <= 5)
        atomic_store_explicit(setting, value, memory_order_relaxed);
}

INITIALIZE_PLUGIN() {
    loadSetting(googleRoadKey, &googleRoad);
    loadSetting(googleSatelliteKey, &googleSatellite);
    loadSetting(loggingKey, &detailedLogging);
    loadSetting(autoEnterKey, &autoEnterStreetView);
    loadSetting(historicalEventsKey, &historicalEvents);
    loadSetting(preferPreV96Key, &preferPreV96);
    loadSetting(originalMenusKey, &originalMenus);
    loadDetail(initialPanoramaDetailKey, &initialPanoramaDetail);
    loadDetail(sharpenPanoramaDetailKey, &sharpenPanoramaDetail);
    loadSetting(gradualSharpeningKey, &gradualSharpening);
    loadSetting(tvStreetViewCoverageKey, &tvStreetViewCoverage);
    loadSetting(tvMapAndSatelliteKey, &tvMapAndSatellite);
    WUPSConfigAPIOptionsV1 options = {.name = "Wii Street U HTTPS Probe"};
    if (WUPSConfigAPI_Init(options, configOpened, configClosed) != WUPSCONFIG_API_RESULT_SUCCESS)
        OSReport("[WSU Direct] Could not register plugin settings\n");
}

struct Download {
    unsigned char *data;
    size_t length;
    size_t capacity;
    long httpStatus;
    long newConnections;
    CURLcode transferStatus;
};

static size_t receiveBody(char *bytes, size_t size, size_t count, void *context) {
    struct Download *body = context;
    size_t length = size * count;
    if (length > MAX_DOWNLOAD - body->length)
        return 0;
    if (body->length + length > body->capacity) {
        size_t capacity = body->capacity ? body->capacity * 2 : 4096;
        if (capacity < body->length + length)
            capacity = body->length + length;
        unsigned char *data = malloc(capacity);
        if (!data)
            return 0;
        // Preserve exactly the received bytes regardless of the active default heap.
        if (body->length)
            memcpy(data, body->data, body->length);
        free(body->data);
        body->data = data;
        body->capacity = capacity;
    }
    memcpy(body->data + body->length, bytes, length);
    body->length += length;
    return length;
}

static bool fetch(CURL *curl, const char *url, const char *post, struct Download *body) {
    curl_easy_setopt(curl, CURLOPT_HTTPGET, 1L);
    struct curl_slist *headers = NULL;
    if (post) {
        headers = curl_slist_append(NULL, "Content-Type: application/json+protobuf");
        if (!headers) return false;
        curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
        curl_easy_setopt(curl, CURLOPT_POSTFIELDS, post);
    }
    curl_easy_setopt(curl, CURLOPT_URL, url);
    // Cold tile connections can exceed 2.3 s on hardware. Keep the overall
    // five-second limit, including the handshake.
    const char tileHost[] = "https://streetviewpixels-pa.googleapis.com/v1/tile?";
    const char localHost[] = "https://api.open-meteo.com/";
    bool localData = !strncmp(url, localHost, sizeof(localHost)-1);
    curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT_MS,
                     localData ? 6500L : !strncmp(url, tileHost, sizeof(tileHost)-1) ? 3800L : 2300L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT_MS, localData ? 9000L : 5000L);
    curl_easy_setopt(curl, CURLOPT_ACCEPT_ENCODING, "");
    const char *agent = strncmp(url, "https://mts.googleapis.com/vt?", sizeof("https://mts.googleapis.com/vt?") - 1) == 0
        ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36"
        : "WiiStreetU-Revival/0.4.16 (+https://github.com/Littlemac123/WiiStreetU-Revival)";
    curl_easy_setopt(curl, CURLOPT_USERAGENT, agent);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, receiveBody);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, body);
    char reason[CURL_ERROR_SIZE] = {0};
    curl_easy_setopt(curl, CURLOPT_ERRORBUFFER, reason);
    CURLcode status = curl_easy_perform(curl);
    body->transferStatus = status;
    curl_easy_setopt(curl, CURLOPT_ERRORBUFFER, NULL);
    body->httpStatus = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &body->httpStatus);
    if (WSULoggingEnabled()) {
        long opened = 0;
        if (curl_easy_getinfo(curl, CURLINFO_NUM_CONNECTS, &opened) == CURLE_OK)
            body->newConnections += opened;
    }
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER, NULL);
    curl_easy_setopt(curl, CURLOPT_POSTFIELDS, NULL);
    curl_slist_free_all(headers);
    if (status == CURLE_ABORTED_BY_CALLBACK) return false;
    if (status != CURLE_OK || body->httpStatus != 200) {
        long verify = -1;
        curl_easy_getinfo(curl, CURLINFO_SSL_VERIFYRESULT, &verify);
        OSReport("[WSU Direct] Provider failure host=%.*s curl=%d HTTP=%ld verify=%ld reason=%.120s\n",
                 (int)strcspn(url+8,"/"), url+8, (int)status, body->httpStatus, verify, reason);
        return false;
    }
    return body->length != 0;
}

static bool validId(const char *id) {
    size_t length = strlen(id);
    return length > 0 && length <= 96 &&
           strspn(id, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-") == length;
}

static bool coordinate(const char *value, double limit, double *out) {
    char *end;
    *out = strtod(value, &end);
    return end != value && *end == '\0' && isfinite(*out) && fabs(*out) <= limit;
}

static bool fetchMetadata(CURL *curl, const char *args, struct Download *body) {
    if (strncmp(args, "id/", 3) == 0 && validId(args + 3)) {
        char url[640];
        snprintf(url, sizeof(url),
                 "https://www.google.com/maps/photometa/v1?authuser=0&hl=en&gl=en&pb="
                 "!1m4!1smaps_sv.tactile!11m2!2m1!1b1!2m2!1sen!2sen!3m3!1m2!1e2!2s%s"
                 "!4m54!1e1!1e2!1e3!1e4!1e5!1e6!1e8!1e12!2m1!1e1!4m1!1i48!5m0!6m0!9m36"
                 "!1m3!1e2!2b1!3e2!1m3!1e2!2b0!3e3!1m3!1e3!2b1!3e2!1m3!1e3!2b0!3e3"
                 "!1m3!1e8!2b0!3e3!1m3!1e1!2b0!3e3!1m3!1e4!2b0!3e3!1m3!1e10!2b1!3e2"
                 "!1m3!1e10!2b0!3e3!11m2!3m1!4b1", args + 3);
        return fetch(curl, url, NULL, body);
    }
    char lat[24], lng[24];
    double latitude, longitude;
    int end = 0;
    unsigned radius = 150;
    bool sphere = !strncmp(args, "sphere/", 7);
    const char *format = sphere ? "sphere/%23[0-9.-]/%23[0-9.-]%n" : "coords/%23[0-9.-]/%23[0-9.-]%n";
    if (sscanf(args, format, lat, lng, &end) != 2 ||
        !coordinate(lat, 90, &latitude) || !coordinate(lng, 180, &longitude))
        return false;
    if (args[end]) {
        int length = 0;
        if (sscanf(args + end, "/%u%n", &radius, &length) != 1 ||
            args[end + length] || radius < 1 || radius > 1000000)
            return false;
    }
    if (sphere && radius > 8) return false;
    // Only the panorama worker calls fetchMetadata. Back off failed TLS
    // handshakes instead of holding up every cursor movement and sphere probe.
    static OSTime retryAt, alternateUntil;
    if (OSGetTime() < retryAt) return false;
    unsigned type = sphere ? 10 : 2;
    char post[300];
    snprintf(post, sizeof(post),
             "[[\"apiv3\",null,null,null,\"US\"],[[null,null,%.6f,%.6f],%u],"
             "[null,[\"en\",\"en\"],null,null,null,null,null,null,[%u],null,[[[%u,true,2]]]],"
             "[[1,2,3,4,6,8,12],null,null,null,[],[]]]", latitude, longitude, radius, type, type);
    const char *endpoint = "https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1."
                           "MapsJsInternalService/SingleImageSearch";
    bool alternate = OSGetTime() < alternateUntil;
    bool ok = false;
    for (int attempt=0; attempt<2; ++attempt) {
        // Use the working Google map tile edge as an alternate connection
        // target only. The URL, Host, SNI and certificate identity stay maps.googleapis.com.
        struct curl_slist *edge = NULL;
        if (alternate) {
            edge = curl_slist_append(NULL, "maps.googleapis.com:443:mts.googleapis.com:443");
            if (!edge || curl_easy_setopt(curl, CURLOPT_CONNECT_TO, edge) != CURLE_OK) {
                curl_slist_free_all(edge);
                break;
            }
        }
        body->length = 0;
        ok = fetch(curl, endpoint, post, body);
        if (edge) {
            curl_easy_setopt(curl, CURLOPT_CONNECT_TO, NULL);
            curl_slist_free_all(edge);
        }
        if (WSULoggingEnabled()) {
            char *ip = NULL;
            curl_easy_getinfo(curl, CURLINFO_PRIMARY_IP, &ip);
            OSReport("[WSU Trace] coordinates alternate=%d ip=%s curl=%d http=%ld sphere=%d\n",
                     alternate, ip ? ip : "-", (int)body->transferStatus, body->httpStatus, sphere);
        }
        if (ok) {
            alternateUntil = alternate ? OSGetTime()+OSMillisecondsToTicks(600000) : 0;
            break;
        }
        if (body->transferStatus != CURLE_PEER_FAILED_VERIFICATION) break;
        alternate = !alternate;
    }
    if (!ok && body->httpStatus == 0 && !atomic_load(&stopping))
        retryAt = OSGetTime() + OSMillisecondsToTicks(5000);
    return ok;
}

static bool fetchTile(CURL *curl, const char *args, struct Download *body) {
    bool contributed = !strncmp(args, "ugc/", 4);
    if (contributed) args += 4;
    char id[97];
    unsigned level, x, y;
    int end = 0;
    if (sscanf(args, "%96[^/]/%u/%u/%u%n", id, &level, &x, &y, &end) != 4 ||
        args[end] || !validId(id) || level > 5 || x > 31 || y > 15)
        return false;
    char url[280];
    if (contributed)
        snprintf(url, sizeof(url), "https://lh3.ggpht.com/jsapi2/a/b/c/x%u-y%u-z%u-t/%s", x, y, level, id);
    else
        snprintf(url, sizeof(url), "https://streetviewpixels-pa.googleapis.com/v1/tile?"
             "cb_client=maps_sv.tactile&panoid=%s&zoom=%u&x=%u&y=%u", id, level, x, y);
    return fetch(curl, url, NULL, body) && body->length >= 3 && memcmp(body->data, "\xff\xd8\xff", 3) == 0;
}

static bool fetchThumbnail(CURL *curl, const char *args, struct Download *body) {
    char id[97];
    unsigned width, height;
    bool sphere = !strncmp(args, "ugc/", 4);
    if (sphere) args += 4;
    int yaw, pitch, end = 0;
    if (sscanf(args, "%96[^/]/%u/%u/%d/%d%n", id, &width, &height, &yaw, &pitch, &end) != 5 ||
        args[end] || !validId(id) || width < 16 || width > 340 || height < 16 || height > 251 ||
        yaw < -360 || yaw > 360 || pitch < -90 || pitch > 90)
        return false;
    char url[340];
    if (sphere)
        snprintf(url, sizeof(url), "https://lh3.ggpht.com/jsapi2/a/b/c/w%u-h%u/%s", width, height, id);
    else snprintf(url, sizeof(url), "https://streetviewpixels-pa.googleapis.com/v1/thumbnail?"
             "cb_client=maps_sv.tactile&w=%u&h=%u&pitch=%d&panoid=%s&yaw=%d", width, height, pitch, id, yaw);
    return fetch(curl, url, NULL, body) && body->length >= 3 && memcmp(body->data, "\xff\xd8\xff", 3) == 0;
}

static void reportTile(const char *args, const struct Download *body, OSTime elapsed, bool ok) {
    if (!strncmp(args, "ugc/", 4)) args += 4;
    const char *position = strchr(args, '/');
    if (!position || strspn(position, "/0123456789") != strlen(position))
        position = "/unknown";
    unsigned width = 0, height = 0;
    for (size_t i = 2; ok && i + 3 < body->length;) {
        if (body->data[i++] != 0xff) break;
        while (i < body->length && body->data[i] == 0xff) ++i;
        if (i + 2 >= body->length) break;
        unsigned marker = body->data[i++];
        size_t length = ((unsigned)body->data[i] << 8) | body->data[i + 1];
        if (length < 2 || length > body->length - i) break;
        if (marker >= 0xc0 && marker <= 0xcf && marker != 0xc4 &&
            marker != 0xc8 && marker != 0xcc && length >= 7) {
            height = ((unsigned)body->data[i + 3] << 8) | body->data[i + 4];
            width = ((unsigned)body->data[i + 5] << 8) | body->data[i + 6];
            break;
        }
        if (marker == 0xda) break;
        i += length;
    }
    OSReport("[WSU Trace] tile z/x/y=%s ok=%d bytes=%u jpeg=%ux%u elapsed=%ums\n",
             position + 1, (int)ok, (unsigned)body->length, width, height,
             (unsigned)OSTicksToMilliseconds(elapsed));
}

static bool fetchSearch(CURL *curl, const char *args, struct Download *body) {
    size_t len = strlen(args);
    if (!len || len > 186 || len % 2 || strspn(args, "0123456789abcdef") != len)
        return false;
    char url[380] = "https://photon.komoot.io/api/?limit=5&q=";
    char *out = url + strlen(url);
    for (size_t i = 0; i < len; i += 2) {
        *out++ = '%';
        *out++ = args[i];
        *out++ = args[i+1];
    }
    *out = '\0';
    return fetch(curl, url, NULL, body);
}

static bool fetchDirections(CURL *curl, const char *args, struct Download *body) {
    if ((args[0] != 'c' && args[0] != 'f') || args[1] != '/')
        return false;
    char url[384];
    int length = snprintf(url, sizeof(url),
        "https://routing.openstreetmap.de/routed-%s/route/v1/driving/",
        args[0] == 'c' ? "car" : "foot");
    args += 2;
    unsigned count = 0;
    do {
        char lat[24], lng[24];
        double latitude, longitude;
        int end = 0;
        if (sscanf(args, "%23[^/,],%23[^/]%n", lat, lng, &end) != 2 ||
            !end || !coordinate(lat, 90, &latitude) || !coordinate(lng, 180, &longitude))
            return false;
        length += snprintf(url + length, sizeof(url) - (size_t)length,
            "%s%.6f,%.6f", count ? ";" : "", longitude, latitude);
        ++count;
        args += end;
        if (!*args) break;
        if (*args++ != '/' || count == 5) return false;
    } while (*args);
    if (*args || count < 2 || args[-1] == '/') return false;
    static const char options[] = "?overview=full&geometries=geojson&steps=false&generate_hints=false&alternatives=true";
    if ((size_t)length + sizeof(options) > sizeof(url)) return false;
    memcpy(url + length, options, sizeof(options));
    return fetch(curl, url, NULL, body);
}

static bool fetchLocalData(CURL *curl, const char *args, struct Download *body, bool elevation) {
    char lat[24], lng[24], url[370];
    int end = 0;
    double x, y;
    if (sscanf(args, "%23[^/]/%23[^/]%n", lat, lng, &end) != 2 ||
        args[end] || !coordinate(lat, 90, &x) || !coordinate(lng, 180, &y))
        return false;
    if (elevation) {
        snprintf(url, sizeof(url), "https://api.open-meteo.com/v1/elevation?latitude=%.3f&longitude=%.3f", x, y);
        return fetch(curl, url, NULL, body);
    }
    snprintf(url, sizeof(url), "https://api.open-meteo.com/v1/forecast?latitude=%.2f&longitude=%.2f"
             "&current=temperature_2m,weather_code", x, y);
    return fetch(curl, url, NULL, body);
}

static bool fetchMap(CURL *curl, const char *args, struct Download *body) {
    char provider, url[400];
    unsigned z, x, y;
    int end = 0;
    if (sscanf(args, "%c/%u/%u/%u%n", &provider, &z, &x, &y, &end) != 4 ||
        args[end] || z > ((provider == 'r' || provider == 's') ? 21u : (provider == 'g' || provider == 'h') ? 20u : 19u) || x >= (1u << z) || y >= (1u << z))
        return false;
    if (provider == 'g' || provider == 'h') {
        if (provider == 'h' && z < 17) return false;
        // Map requests run on the service lane, so only one can update this timer.
        static OSTime rasterRetry;
        // Match the type-2 Street View graph used by readCoverage. Adding
        // types 3 or 10 also paints unverified single-photo targets.
        snprintf(url, sizeof(url),
                 "https://mts.googleapis.com/vt?pb=!1m4!1m3!1i%u!2i%u!3i%u"
                 "!2m8!1e2!2ssvv!4m2!1scc!2s*211m3*211e2*212b1*213e2%s"
                 "*212b1*214b1!4m2!1ssvl!2s*211b0*212b0"
                 "!3m11!2sen!3sUS!12m4!1e68!2m2!1sset!2sRoadmap!12m3!1e37!2m1!1ssmartmaps!5m1!5f1", z, x, y,
                 provider == 'h' ? "*211m3*211e10*212b1*213e2" : "");
        if (OSGetTime() >= rasterRetry) {
            if (fetch(curl, url, NULL, body) && body->length >= 8 &&
                !memcmp(body->data, "\x89PNG\r\n\x1a\n", 8))
                return true;
            if (body->httpStatus == 403 || body->httpStatus == 429)
                rasterRetry = OSGetTime() + OSMillisecondsToTicks(60000);
        }
        return false;
    }
    if (provider == 'v' && z == 17) {
        body->length = 0;
        snprintf(url, sizeof(url), "https://www.google.com/maps/photometa/ac/v1?"
                 "pb=!1m1!1smaps_sv.tactile!6m3!1i%u!2i%u!3i17!8b1", x, y);
        return fetch(curl, url, NULL, body) && body->length >= 5 &&
               !memcmp(body->data, ")]}'", 4);
    }
    if (provider == 'r' || provider == 's') {
        // The map service lane serializes these requests. Respect throttling.
        static OSTime retry[2];
        unsigned layer = provider == 's';
        if (OSGetTime() < retry[layer]) return false;
        snprintf(url, sizeof(url), "https://mt1.google.com/vt/lyrs=%c&x=%u&y=%u&z=%u",
                 layer ? 's' : 'm', x, y, z);
        bool ok = fetch(curl, url, NULL, body);
        if (!ok && (body->httpStatus == 429 || body->httpStatus == 403))
            retry[layer] = OSGetTime() + OSMillisecondsToTicks(60000);
        return ok && body->length >= 8 && (!memcmp(body->data, "\xff\xd8\xff", 3) ||
                                          !memcmp(body->data, "\x89PNG\r\n\x1a\n", 8));
    }
    if (provider == 'o')
        snprintf(url, sizeof(url), "https://tile.openstreetmap.org/%u/%u/%u.png", z, x, y);
    else if (provider == 'e' && z <= 14)
        snprintf(url, sizeof(url), "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/"
                 "default/g/%u/%u/%u.jpg", z, y, x);
    else if (provider == 'm')
        snprintf(url, sizeof(url), "https://imagery.michigan.gov/server/rest/services/"
                 "Michigan_imagery_public/MapServer/tile/%u/%u/%u?blankTile=false", z, y, x);
    else if (provider == 'u' && z <= 16)
        snprintf(url, sizeof(url), "https://basemap.nationalmap.gov/arcgis/rest/services/"
                 "USGSImageryOnly/MapServer/tile/%u/%u/%u?blankTile=false", z, y, x);
    else
        return false;
    return fetch(curl, url, NULL, body) && body->length >= 8 &&
           (!memcmp(body->data, "\xff\xd8\xff", 3) || !memcmp(body->data, "\x89PNG\r\n\x1a\n", 8));
}

static bool isTileRoute(const char *route) {
    return !strcmp(route, "tile") || !strcmp(route, "step") || !strcmp(route, "detail");
}

static unsigned workerLane(unsigned index) {
    if (index == WALK_HELPER) return WALK_LANE;
    if (index == DETAIL_HELPER || index == DETAIL_THIRD) return DETAIL_LANE;
    return index;
}

static unsigned serviceLane(const char *route) {
    if (!strcmp(route, "weather") || !strcmp(route, "elev")) return LOCAL_DATA_LANE;
    if (walkLaneReady && (!strcmp(route, "step") || !strcmp(route, "detail"))) return WALK_LANE;
    return !strcmp(route, "meta") || isTileRoute(route) ? PANORAMA_LANE : MAP_LANE;
}

enum JobState { JOB_FREE, JOB_QUEUED, JOB_RUNNING, JOB_DONE };
struct Job {
    enum JobState state;
    char callback[24];
    char route[8];
    char args[190];
    unsigned lane;
    unsigned pendingThrough;
    char *response;
    OSTime lastAccess;
    OSTime queuedAt;
    OSTime readyAt;
    bool delivered;
    OSTime canceledAt;  // Published once through canceled while the job is running.
    bool dedicatedDetail;
    atomic_bool canceled;
};
static bool photoPreview(const char *route, const char *args) {
    if (strcmp(route,"tile") || strncmp(args,"ugc/",4)) return false;
    const char *level = strchr(args+4,'/');
    return level && (!strcmp(level,"/1/0/0") || !strcmp(level,"/1/1/0"));
}
static unsigned jobPriority(const struct Job *job) {
    if (photoPreview(job->route,job->args)) return 5;
    if ((!strcmp(job->route, "map") && job->args[0]=='h') ||
        (!strcmp(job->route, "meta") && !strncmp(job->args,"sphere/",7))) return 5;
    if (!strcmp(job->route, "step")) return 0;
    if (!strcmp(job->route, "detail")) return 1;
    if (!strcmp(job->route, "meta")) return 1;
    if (!strcmp(job->route, "tile")) {
        const char *level = strchr(job->args, '/');
        unsigned zoom = 99;
        if (level && sscanf(level + 1, "%u", &zoom) == 1 && zoom <= 2) return 2;
        return 3;
    }
    return 4;
}
static bool jobBefore(const struct Job *left, const struct Job *right) {
    return !right || jobPriority(left) < jobPriority(right) ||
           (jobPriority(left) == jobPriority(right) && left->queuedAt < right->queuedAt);
}
struct VirtualFile {
    char *bytes;
    size_t size;
    size_t offset;
};
static struct Job jobs[16];
static OSMutex jobLock;
static OSSemaphore jobReady[SERVICE_LANES];
static CRLayerHandle layer;
static bool deviceAdded;

static char *makeScript(const char *callback, const struct Download *body) {
    static const char alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    size_t encodedLength = 4 * ((body->length + 2) / 3);
    char *script = malloc(strlen(callback) + encodedLength + 6);
    if (!script)
        return NULL;
    char *out = script + sprintf(script, "%s(\"", callback);
    for (size_t i = 0; i < body->length; i += 3) {
        size_t remaining = body->length - i;
        unsigned a = body->data[i];
        unsigned b = remaining > 1 ? body->data[i + 1] : 0;
        unsigned c = remaining > 2 ? body->data[i + 2] : 0;
        *out++ = alphabet[a >> 2];
        *out++ = alphabet[((a & 3) << 4) | (b >> 4)];
        *out++ = remaining > 1 ? alphabet[((b & 15) << 2) | (c >> 6)] : '=';
        *out++ = remaining > 2 ? alphabet[c & 63] : '=';
    }
    memcpy(out, "\");", 4);
    return script;
}

static bool parsePath(const char *path, char *route, char *callback, char *args, unsigned *poll) {
    const char *name = strrchr(path, '/');
    name = name ? name + 1 : path;
    int offset = 0;
    if (sscanf(name, "%7[^.].%23[^.].%u.%n", route, callback, poll, &offset) != 3 ||
        !offset || *poll > 99 || (serviceLane(route) == MAP_LANE && strcmp(route, "search") &&
                                  strcmp(route, "weather") && strcmp(route, "elev") && strcmp(route, "map") &&
                                  strcmp(route, "thumb") && strcmp(route, "route") && strcmp(route, "cancel")) ||
        strncmp(callback, "wsud", 4) || !isdigit((unsigned char) callback[4]) ||
        callback[4 + strspn(callback + 4, "0123456789")])
        return false;
    const char *parameters = name + offset;
    size_t len = strlen(parameters);
    if (len <= 3 || len >= 190 || strcmp(parameters + len - 3, ".js"))
        return false;
    memcpy(args, parameters, len - 3);
    args[len - 3] = '\0';
    for (char *c = args; *c; ++c) {
        if (*c == '~') *c = '/';
    }
    return true;
}

/* WebKit reads this local file synchronously before a renderer call. Only
   accept short numeric breadcrumbs, without URLs, image data or user input. */
static int traceFile(const char *name, char **data, size_t *size) {
    size_t length = strlen(name);
    if (length < 14 || length > 160 || strcmp(name + length - 4, ".txt") ||
        strspn(name + 6, "abcdefghijklmnopqrstuvwxyz0123456789.-") != length - 6)
        return -ENOENT;
    bool enabled = WSULoggingEnabled();
    bool status = !strncmp(name, "trace.status.", 13);
    const char *reply = enabled ? (status ? "on" : "ok") : "no";
    *size = 2;
    if (data) {
        *data = strdup(reply);
        if (!*data) return -ENOMEM;
        if (enabled && !status)
            OSReport("[WSU Trace] %.*s\n", (int)(length - 10), name + 6);
    }
    return 0;
}

static int getScript(const char *path, char **data, size_t *size) {
    const char *name = strrchr(path, '/');
    name = name ? name + 1 : path;
    if ((!strcmp(name, "settings.pipelined-detail.txt") && threadStarted[DETAIL_HELPER]) ||
        (!strcmp(name, "settings.four-detail.txt") && threadStarted[DETAIL_HELPER]) ||
        (!strcmp(name, "settings.parallel-detail.txt") && threadStarted[WALK_HELPER]) ||
        !strcmp(name, "settings.link-graph.txt") || !strcmp(name, "settings.verified-dots.txt") || !strcmp(name, "settings.coverage.txt") || !strcmp(name, "settings.step-priority.txt")) {
        *size = 2;
        if (data) {
            *data = strdup("on");
            if (!*data) return -ENOMEM;
        }
        return 0;
    }
    atomic_bool *setting = NULL;
    if (!strcmp(name, "settings.google-road.txt"))
        setting = &googleRoad;
    else if (!strcmp(name, "settings.google-satellite.txt"))
        setting = &googleSatellite;
    else if (!strcmp(name, "settings.auto-enter.txt"))
        setting = &autoEnterStreetView;
    else if (!strcmp(name, "settings.historical-events.txt"))
        setting = &historicalEvents;
    else if (!strcmp(name, "settings.pre-v96-google.txt"))
        setting = &preferPreV96;
    else if (!strcmp(name, "settings.original-menus.txt"))
        setting = &originalMenus;
    if (!strncmp(name, "settings.panorama-detail.", 25) &&
        strlen(name) > 29 && strlen(name) < 48 &&
        strspn(name + 25, "0123456789") == strlen(name) - 29 &&
        !strcmp(name + strlen(name) - 4, ".txt")) {
        *size = 5;
        if (data) {
            char value[] = {
                (char)('0' + atomic_load_explicit(&initialPanoramaDetail, memory_order_relaxed)),
                (char)('0' + atomic_load_explicit(&sharpenPanoramaDetail, memory_order_relaxed)),
                atomic_load_explicit(&tvStreetViewCoverage, memory_order_relaxed) ? '1' : '0',
                atomic_load_explicit(&tvMapAndSatellite, memory_order_relaxed) ? '1' : '0',
                atomic_load_explicit(&gradualSharpening, memory_order_relaxed) ? '1' : '0', 0};
            *data = strdup(value);
            if (!*data) return -ENOMEM;
        }
        return 0;
    }
    if (setting) {
        *size = 2;
        if (data) {
            *data = strdup(atomic_load_explicit(setting, memory_order_relaxed) ? "on" : "no");
            if (!*data) return -ENOMEM;
        }
        return 0;
    }
    if (!strncmp(name, "trace.", 6))
        return traceFile(name, data, size);
    char route[8], callback[24], args[190];
    unsigned poll;
    if (!parsePath(path, route, callback, args, &poll) ||
        (serviceLane(route) == LOCAL_DATA_LANE && !threadStarted[LOCAL_DATA_LANE]))
        return -ENOENT;
    OSLockMutex(&jobLock);
    if (!strcmp(route, "cancel")) {
        if (data) {
            for (size_t i = 0; i < sizeof(jobs) / sizeof(jobs[0]); ++i) {
                struct Job *candidate = &jobs[i];
                if (candidate->state == JOB_FREE || strcmp(candidate->callback, callback) ||
                    !isTileRoute(candidate->route))
                    continue;
                if (candidate->state == JOB_RUNNING) {
                    if (!atomic_load(&candidate->canceled)) {
                        candidate->canceledAt = OSGetTime();
                        atomic_store(&candidate->canceled, true);
                    }
                } else {
                    free(candidate->response);
                    candidate->response = NULL;
                    candidate->state = JOB_FREE;
                }
                break;
            }
            *data = strdup("/* canceled */");
        }
        *size = sizeof("/* canceled */") - 1;
        OSUnlockMutex(&jobLock);
        return data && !*data ? -ENOMEM : 0;
    }
    struct Job *job = NULL;
    struct Job *slot = NULL;
    struct Job *reclaim = NULL;
    unsigned available = 0;
    OSTime now = OSGetTime();
    for (size_t i = 0; i < sizeof(jobs) / sizeof(jobs[0]); ++i) {
        struct Job *candidate = &jobs[i];
        if (candidate->state != JOB_FREE && strcmp(candidate->callback, callback) == 0) {
            job = candidate;
            break;
        }
        if (candidate->state == JOB_FREE) {
            slot = candidate;
            ++available;
        } else if (candidate->state == JOB_DONE) {
            OSTime age = now - candidate->lastAccess;
            // Keep results briefly for repeated file opens. An unread result
            // stays available past the browser's request deadline.
            if (age > (OSTime) OSSecondsToTicks(20) ||
                (candidate->delivered && age > (OSTime) OSSecondsToTicks(1))) {
                ++available;
                if (!reclaim || candidate->lastAccess < reclaim->lastAccess)
                    reclaim = candidate;
            }
        }
    }
    if (!slot) slot = reclaim;
    // Keep admission space for movement metadata even during large tile loads.
    if (!job && strcmp(route, "meta") && strcmp(route, "step") && available <= 2) slot = NULL;
    if (!job && slot) {
        free(slot->response);
        *slot = (struct Job) {.state = JOB_QUEUED, .queuedAt = now};
        strcpy(slot->callback, callback);
        strcpy(slot->route, route);
        strcpy(slot->args, args);
        job = slot;
        job->lane = serviceLane(route);
        if (threadStarted[DETAIL_HELPER] && photoPreview(route,args)) {
            // Verify both halves concurrently behind foreground sharpening.
            // Leave the metadata and walking connections available.
            job->lane = DETAIL_LANE;
        } else if (threadStarted[DETAIL_HELPER] && !strcmp(route, "detail")) {
            // Queue ahead on the dedicated pair without occupying a walk worker.
            job->lane = DETAIL_LANE;
        }
        OSSignalSemaphore(&jobReady[job->lane]);
    }
    char status[48];
    const char *script = status;
    bool final = false;
    bool logDelivery = false;
    OSTime deliveryWait = 0;
    if (!job) {
        // The script client polls again when all slots are temporarily busy.
        snprintf(status, sizeof(status), "%s(false);", callback);
    } else {
        job->lastAccess = now;
        if (job->state != JOB_DONE || poll <= job->pendingThrough) {
            if (poll > job->pendingThrough) job->pendingThrough = poll;
            snprintf(status, sizeof(status), "%s(false);", callback);
        } else {
            final = true;
            if (job->response)
                script = job->response;
            else
                snprintf(status, sizeof(status), "%s(null);", callback);
        }
    }
    *size = strlen(script);
    if (data) {
        *data = strdup(script);
        if (final && *data) {
            logDelivery = !job->delivered && WSULoggingEnabled();
            deliveryWait = now - job->readyAt;
            job->delivered = true;
        }
    }
    OSUnlockMutex(&jobLock);
    if (logDelivery)
        OSReport("[WSU Trace] request delivery route=%s wait=%ums polls=%u\n",
                 route, (unsigned)OSTicksToMilliseconds(deliveryWait), poll);
    return data && !*data ? -ENOMEM : 0;
}

static int deviceOpen(void *context, void *file, const char *path, int flags, uint32_t mode) {
    (void) context;
    (void) mode;
    if ((flags & O_ACCMODE) != O_RDONLY) return -EACCES;
    struct VirtualFile *out = file;
    out->offset = 0;
    return getScript(path, &out->bytes, &out->size);
}

static int deviceClose(void *context, void *file) {
    (void) context;
    struct VirtualFile *in = file;
    free(in->bytes);
    return 0;
}

static ssize_t deviceRead(void *context, void *file, char *output, size_t length) {
    (void) context;
    struct VirtualFile *in = file;
    if (in->offset >= in->size) return 0;
    if (length > in->size - in->offset) length = in->size - in->offset;
    memcpy(output, in->bytes + in->offset, length);
    in->offset += length;
    return (ssize_t) length;
}

static int64_t deviceSeek(void *context, void *file, int64_t position, int origin) {
    (void) context;
    struct VirtualFile *in = file;
    if (origin == SEEK_CUR) position += in->offset;
    else if (origin == SEEK_END) position += in->size;
    else if (origin != SEEK_SET) return -EINVAL;
    if (position < 0 || position > UINT32_MAX) return -EINVAL;
    in->offset = (size_t) position;
    return position;
}

static int deviceStat(void *context, const char *path, CR_Stat *stat) {
    (void) context;
    memset(stat, 0, sizeof(*stat));
    if (!strcmp(path, "wsudata:/") || !strcmp(path, "wsudata:") || !strcmp(path, "/")) {
        stat->mode = S_IFDIR | 0555;
        return 0;
    }
    size_t length = 0;
    int result = getScript(path, NULL, &length);
    stat->mode = S_IFREG | 0444;
    stat->size = length;
    return result;
}

static int deviceFstat(void *context, void *file, CR_Stat *stat) {
    (void) context;
    struct VirtualFile *in = file;
    memset(stat, 0, sizeof(*stat));
    stat->mode = S_IFREG | 0444;
    stat->size = in->size;
    return 0;
}

static const ContentRedirectionDeviceABI device = {
    .magic = CONTENT_REDIRECTION_DEVICE_MAGIC,
    .version = CONTENT_REDIRECTION_DEVICE_VERSION,
    .name = "wsudata",
    .structSize = sizeof(struct VirtualFile),
    .open = deviceOpen,
    .close = deviceClose,
    .read = deviceRead,
    .seek = deviceSeek,
    .fstat = deviceFstat,
    .stat = deviceStat,
};

static int checkJobCanceled(void *context, curl_off_t total, curl_off_t received,
                            curl_off_t uploadTotal, curl_off_t uploaded) {

    (void)uploadTotal;
    (void)uploaded;
    const struct Job *job = context;
    if (atomic_load(&stopping)) return 1;
    if (!atomic_load(&job->canceled)) return 0;
    // Discard the result immediately, but let a small in-flight JPEG finish
    // on detail-only workers to preserve TLS. Never delay a step worker.
    if (job->lane == DETAIL_LANE && job->dedicatedDetail &&
        received > 0 && total >= received && total - received <= 32768 &&
        OSGetTime() - job->canceledAt < (OSTime)OSMillisecondsToTicks(250))
        return 0;
    if (job->dedicatedDetail) return 1;
    return strcmp(job->route, "detail") != 0 ||
           OSGetTime() - job->canceledAt >= (OSTime)OSMillisecondsToTicks(450);
}

static int runService(int argc, const char **argv) {
    (void) argv;
    // All walking workers consume the same counting semaphore and queue.
    // Claim under jobLock, then transfer on independent persistent handles.
    unsigned lane = workerLane(argc);
    CURL *primary = curlReady ? curl_easy_init() : NULL;
    // Keep the step connection idle during refinement, with independent handles.
    // Isolate Google coordinate searches from the other hosts and keep
    // hostname, chain and validity checks enabled with a dedicated CA set.
    CURL *coords = primary && lane == PANORAMA_LANE ? curl_easy_init() : NULL;
    if (coords) {
        struct curl_blob roots = {(void *)googleRoots, sizeof(googleRoots)-1, CURL_BLOB_COPY};
        CURLcode result = curl_easy_setopt(coords, CURLOPT_CAINFO_BLOB, &roots);
        OSReport("[WSU Direct] coordinate trust store result=%d\n", (int)result);
    }
    CURL *detail = primary && lane == WALK_LANE ? curl_easy_init() : NULL;
    while (!atomic_load(&stopping)) {
        OSWaitSemaphore(&jobReady[lane]);
        if (atomic_load(&stopping)) break;
        OSLockMutex(&jobLock);
        struct Job *job = NULL;
        for (size_t i = 0; i < sizeof(jobs) / sizeof(jobs[0]); ++i) {
            if (jobs[i].state == JOB_QUEUED && jobs[i].lane == lane &&
                jobBefore(&jobs[i], job))
                job = &jobs[i];
        }
        if (job) job->state = JOB_RUNNING;
        OSUnlockMutex(&jobLock);
        if (!job) continue;
        job->dedicatedDetail = (lane == DETAIL_LANE || detail) && !strcmp(job->route, "detail");
        CURL *curl = job->dedicatedDetail && detail ? detail : primary;
        if (coords && !strcmp(job->route,"meta") && strncmp(job->args,"id/",3)) curl = coords;
        struct Download body = {0};
        if (curl) {
            curl_easy_setopt(curl, CURLOPT_XFERINFOFUNCTION, checkJobCanceled);
            curl_easy_setopt(curl, CURLOPT_XFERINFODATA, job);
            curl_easy_setopt(curl, CURLOPT_NOPROGRESS, 0L);
        }
        OSTime started = OSGetTime();
        bool ok = curl && (!strcmp(job->route, "meta") ? fetchMetadata(curl, job->args, &body) :
                                isTileRoute(job->route) ? fetchTile(curl, job->args, &body) :
                                !strcmp(job->route, "thumb") ? fetchThumbnail(curl, job->args, &body) :
                                !strcmp(job->route, "search") ? fetchSearch(curl, job->args, &body) :
                                !strcmp(job->route, "route") ? fetchDirections(curl, job->args, &body) :
                                !strcmp(job->route, "weather") ? fetchLocalData(curl, job->args, &body, false) :
                                !strcmp(job->route, "elev") ? fetchLocalData(curl, job->args, &body, true) :
                                fetchMap(curl, job->args, &body));
        OSTime fetched = OSGetTime();
        // Candidate pixels are never shown. Send only compact numeric centers.
        if (ok && !strcmp(job->route, "map") && job->args[0] == 'h') {
            char *centers = guideRings(body.data, body.length);
            free(body.data);
            body.data = (unsigned char *)centers;
            body.length = centers ? strlen(centers) : 0;
        }
        char *response = ok && !atomic_load(&job->canceled) ? makeScript(job->callback, &body) : NULL;
        OSTime prepared = OSGetTime();
        if (WSULoggingEnabled()) {
            OSReport("[WSU Trace] request route=%s priority=%u queue=%ums fetch=%ums encode=%ums ok=%d new_connections=%ld worker=%d\n",
                     job->route, jobPriority(job),
                     (unsigned)OSTicksToMilliseconds(started - job->queuedAt),
                     (unsigned)OSTicksToMilliseconds(fetched - started),
                     (unsigned)OSTicksToMilliseconds(prepared - fetched), (int)ok, body.newConnections, argc);
            if (isTileRoute(job->route)) reportTile(job->args, &body, OSGetTime() - started, ok);
            if (!strcmp(job->route, "meta") && !strncmp(job->args, "sphere/", 7))
                OSReport("[WSU Trace] guide sphere http=%ld bytes=%u delivered=%d\n",
                         body.httpStatus, (unsigned)body.length, response != NULL);
            if (!strcmp(job->route, "map")) {
                char provider;
                unsigned zoom, x, y;
                int end = 0;
                if (sscanf(job->args, "%c/%u/%u/%u%n", &provider, &zoom, &x, &y, &end) == 4 &&
                    !job->args[end] && provider >= 'a' && provider <= 'z')
                    OSReport("[WSU Trace] map key=%c/%u/%u/%u http=%ld bytes=%u delivered=%d\n",
                             provider, zoom, x, y, body.httpStatus, (unsigned)body.length, response != NULL);
            }
            OSReport("[WSU Direct] %s %s (%u bytes)\n", job->route,
                     response ? "ready" : "unavailable", (unsigned) body.length);
        }
        free(body.data);
        OSLockMutex(&jobLock);
        bool canceled = atomic_load(&job->canceled);
        bool discardedDetail = canceled && !strcmp(job->route, "detail");
        OSTime drainTime = discardedDetail ? OSGetTime() - job->canceledAt : 0;
        if (canceled) {
            free(response);
            job->state = JOB_FREE;
        } else {
            job->response = response;
            job->readyAt = OSGetTime();
            job->state = JOB_DONE;
        }
        OSUnlockMutex(&jobLock);
        if (discardedDetail && WSULoggingEnabled())
            OSReport("[WSU Trace] discarded detail worker=%d finished=%d wait=%ums\n",
                     argc, (int)ok, (unsigned)OSTicksToMilliseconds(drainTime));
        if (canceled && WSULoggingEnabled())
            OSReport("[WSU Trace] canceled active panorama tile\n");
    }
    if (coords) curl_easy_cleanup(coords);
    if (detail) curl_easy_cleanup(detail);
    if (primary) curl_easy_cleanup(primary);
    return 0;
}

void WSUInstallNativeFixes(void);
void WSURemoveNativeFixes(void);

ON_APPLICATION_START() {
    if (!isWiiStreetUTitle()) return;
    WSUInstallNativeFixes();
    OSInitMutex(&jobLock);
    for (int i = 0; i < SERVICE_LANES; ++i) OSInitSemaphore(&jobReady[i], 0);
    atomic_store(&stopping, false);
    ContentRedirectionStatus status = ContentRedirection_InitLibrary();
    int result = -1;
    if (status == CONTENT_REDIRECTION_RESULT_SUCCESS) {
        status = ContentRedirection_AddDeviceABI(&device, &result);
        deviceAdded = status == CONTENT_REDIRECTION_RESULT_SUCCESS && result >= 0;
    }
    if (deviceAdded) {
        status = ContentRedirection_AddFSLayerEx(&layer, "Wii Street U data",
                "/vol/content/app/HexagonRe_for_1.0j/wsu-direct", "wsudata:/",
                FS_LAYER_TYPE_EX_REPLACE_DIRECTORY);
    }
    if (!deviceAdded || status != CONTENT_REDIRECTION_RESULT_SUCCESS) {
        OSReport("[WSU Direct] Virtual file setup failed (%d, %d)\n", (int) status, result);
        return;
    }
    curlReady = curl_global_init(CURL_GLOBAL_DEFAULT) == CURLE_OK;
    for (int i = 0; i < SERVICE_LANES; ++i) {
        threadStarted[i] = false;
        if (i >= WALK_HELPER && i != LOCAL_DATA_LANE && !threadStarted[i-1]) continue;
        threadStarted[i] = OSCreateThread(&serviceThread[i], runService, i, NULL,
                                         serviceStack[i] + sizeof(serviceStack[i]), sizeof(serviceStack[i]),
                                         i == LOCAL_DATA_LANE ? 23 : 20, OS_THREAD_ATTRIB_AFFINITY_ANY);
    }
    walkLaneReady = threadStarted[WALK_LANE];
    for (int i = 0; i < SERVICE_LANES; ++i)
        if (threadStarted[i]) OSResumeThread(&serviceThread[i]);
    OSReport("[WSU Direct] walking-lane test mounted, Street View=%d map services=%d walking=%d helper=%d detailed logging=%d\n",
             (int) threadStarted[PANORAMA_LANE], (int) threadStarted[MAP_LANE],
             (int)walkLaneReady, (int)threadStarted[WALK_HELPER], (int)WSULoggingEnabled());
}

ON_APPLICATION_ENDS() {
    const bool traceShutdown = isWiiStreetUTitle() && WSULoggingEnabled();
    if (traceShutdown) OSReport("[WSU Trace] shutdown begin\n");
    WSURemoveNativeFixes();
    if (layer) {
        ContentRedirection_RemoveFSLayer(layer);
        layer = 0;
    }
    if (deviceAdded) {
        int result;
        ContentRedirection_RemoveDeviceABI("wsudata:", &result);
        deviceAdded = false;
        ContentRedirection_DeInitLibrary();
    }
    if (traceShutdown) OSReport("[WSU Trace] shutdown filesystem detached\n");
    atomic_store(&stopping, true);
    for (int i = 0; i < SERVICE_LANES; ++i) {
        if (!threadStarted[i]) continue;
        // Wake every worker before joining any; wake order is unspecified.
        OSSignalSemaphore(&jobReady[workerLane(i)]);
    }
    for (int i = 0; i < SERVICE_LANES; ++i) {
        if (!threadStarted[i]) continue;
        if (traceShutdown) OSReport("[WSU Trace] shutdown joining lane=%d\n", i);
        const bool joined = OSJoinThread(&serviceThread[i], NULL);
        if (traceShutdown) OSReport("[WSU Trace] shutdown join lane=%d ok=%d\n", i, (int)joined);
        threadStarted[i] = false;
    }
    if (curlReady) curl_global_cleanup();
    curlReady = false;
    for (size_t i = 0; i < sizeof(jobs) / sizeof(jobs[0]); ++i) free(jobs[i].response);
    memset(jobs, 0, sizeof(jobs));
    if (traceShutdown) OSReport("[WSU Trace] shutdown complete\n");
}
