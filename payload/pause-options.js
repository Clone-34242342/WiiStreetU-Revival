// Recovered menu updates the selection immediately, then coalesces expensive
// map changes for five seconds. Flush outstanding choices on close.
var pauseTimer = null, sentOptions = {};
function pauseOptions() {
    var names = SettingMapModel.SUCCESS_NAME, result = {};
    result[names.MAP_CHANGED] = _self.mapTypeId();
    result[names.SV_CHANGED] = _self.svAreaTypeId();
    result[names.WEATHER_CHANGED] = _self.weatherTypeId();
    return result;
}
function flushPauseOptions(closing) {
    clearTimeout(pauseTimer);
    pauseTimer = null;
    var options = pauseOptions(), changed = false;
    Object.keys(options).forEach(function (name) {
        if (sentOptions[name] === options[name]) return;
        changed = true;
        sentOptions[name] = options[name];
        _self.dispatchEvent({type:"map_status_changed", target:_self, name:name, result:options[name]});
    });
    if (changed && !closing) pauseTimer = setTimeout(function () { flushPauseOptions(false); }, 5000);
}

// The US catalog's second line is the country. Match the actual panorama,
// including archived replacements. Never carry a label across a walking step.
function pauseLocation(place) {
    var parts = Util.createPlaceData(place);
    var name = [parts.description, parts.region].filter(function (v) { return !!v; }).join(", ");
    if (parts.country) return [parts.country, name];
    var spots = window.WSU_SLIDESHOW_SPOTS || [], cache = window.WSU_RECOMMENDATION_CACHE || {};
    var id = (place.panoId || "").split("&")[0];
    for (var i = 0; id && i < spots.length; ++i) {
        var spot = spots[i], entry = cache[spot.ID];
        var original = (spot.panoidsv || "").split("&")[0];
        if (id !== original && !(entry && entry.scene.Location.panoId === id &&
            (entry.original.split("&")[0] === original ||
             (Math.abs(entry.lat - spot.latsv) < 0.0001 && Math.abs(entry.lng - spot.lngsv) < 0.0001)))) continue;
        var messages = pauseSpotLabels[spot.ID] || {};
        var text = messages[LocalizationHandler.getInstance().getLanguageName()] || spot.name || "";
        var lines = text.replace(/\\n/g, "\n").split("\n");
        if (lines.length === 2 && lines[1].trim()) return [lines[1].trim(), lines[0].trim()];
    }
    return ["", name || place.placeName || ""];
}
