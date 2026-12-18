/* Converts the Wii U plugin's Google responses into the original app's format. */
(function (global) {
    var service = "file:///vol/content/app/HexagonRe_for_1.0j/wsu-direct/";
    var nextRequest = 0;
    var pendingTiles = {};
    var recentTiles = {};
    var tileOrder = [];
    var keyboardRead = 0;
    function readSetting(name, directory) {
        try {
            var xhr = new XMLHttpRequest();
            var fresh = name === "submitted-text" ? "." + (++keyboardRead) : "";
            xhr.open("GET", (directory || service) + "settings." + name + fresh + ".txt", false);
            xhr.send(null);
            return xhr.responseText;
        } catch (error) {
            return "";
        }
    }
    // The emulator can recover the submitted buffer if Nintendo's event lost a character.
    // The Wii U bridge has no such file and continues to use the native callback.
    var keyboardService = service.replace(/wsu-direct\/$/, "cemu-keyboard/");
    global.WSU_ORIGINAL.keyboard = readSetting("keyboard", keyboardService) === "on" ? function (callback) {
        var text = null;
        try { text = JSON.parse(readSetting("submitted-text", keyboardService)); }
        catch (error) { /* Native keyboard event text remains available. */ }
        callback(typeof text === "string" ? text : null);
    } : null;
    global.WSU_ORIGINAL.autoEnterStreetView = function () {
        return readSetting("auto-enter") === "on";
    };
    global.WSU_ORIGINAL.originalMenus = readSetting("original-menus") === "on";
    function applyPanoramaSettings(value) {
        if (!/^[0-5]{2}[01]{3}$/.test(value)) return false;
        var options = global.WSU_ORIGINAL;
        var changed = options.initialPanoramaDetail !== Number(value[0]) ||
            options.sharpenPanoramaDetail !== Number(value[1]) ||
            options.tvStreetViewCoverage !== (value[2] === "1") ||
            options.tvMapAndSatellite !== (value[3] === "1") ||
            options.gradualSharpening !== (value[4] === "1");
        options.initialPanoramaDetail = Number(value[0]);
        options.sharpenPanoramaDetail = Number(value[1]);
        options.tvStreetViewCoverage = value[2] === "1";
        options.tvMapAndSatellite = value[3] === "1";
        options.gradualSharpening = value[4] === "1";
        return changed;
    }
    applyPanoramaSettings("23110");
    applyPanoramaSettings(readSetting("panorama-detail.0"));
    var settingsPoll = 0;
    var settingsPending = false;
    global.WSU_ORIGINAL.refreshPanoramaSettings = function (callback) {
        if (settingsPending) return;
        var xhr = new XMLHttpRequest();
        settingsPending = true;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            settingsPending = false;
            if (applyPanoramaSettings(xhr.responseText)) callback();
        };
        try {
            xhr.open("GET", service + "settings.panorama-detail." + (++settingsPoll) + ".txt", true);
            xhr.send(null);
        } catch (error) { settingsPending = false; }
    };
    var eventMode = readSetting("historical-events") || "on";
    var stepTileRoute = readSetting("step-priority") === "on";
    var parallelDetail = readSetting("parallel-detail") === "on";
    var detailSlots = parallelDetail && readSetting("four-detail") === "on" ? 4 : 2;
    var pipelineDetail = detailSlots === 4 && readSetting("pipelined-detail") === "on";
    global.WSU_ORIGINAL.detailSlots = detailSlots;
    global.WSU_ORIGINAL.parallelDetail = parallelDetail;
    var preferPreV96 = readSetting("pre-v96-google") !== "no";
    var nativeMapExport = readSetting("native-map-export") === "on";
    // Enable the new drawing surface only in the Cemu test adapter for now.
    // Nintendo dates the Balance Board update to September 18, 2013.
    // Its correspondence to raw title version 96 is still being verified.
    var historicalCutoffDate = 20130918;
    var eventCaptures = global.WSU_EVENT_CAPTURES || [];
    var reefScenes = Object.create(null);
    if (global.WSU_OFFLINE_REEF) {
        Object.keys(global.WSU_OFFLINE_REEF.scenes).forEach(function (id) {
            reefScenes[id] = global.WSU_OFFLINE_REEF.scenes[id];
        });
    }
    var recommendationEntries = global.WSU_RECOMMENDATION_CACHE || {};
    var localMetadata = global.WSU_LOCATION_METADATA || {};
    var archivedScenes = Object.create(null);
    Object.keys(reefScenes).forEach(function(id){archivedScenes[id]=reefScenes[id];});
    Object.keys(localMetadata).forEach(function(id){
        if(localMetadata[id].offlineTiles) archivedScenes[id]=localMetadata[id];
    });
    Object.keys(recommendationEntries).forEach(function(key){
        var scene=recommendationEntries[key].scene;
        if(scene && scene.cacheKey) archivedScenes[scene.Location.panoId]=scene;
    });
    // Draw only explicit links for which both endpoints have local images.
    var archiveEdges=[], seenEdges=Object.create(null);
    Object.keys(archivedScenes).forEach(function(id){
        var scene=archivedScenes[id];
        (scene.Links||[]).forEach(function(link){
            var other=archivedScenes[link.panoId], key=[id,link.panoId].sort().join("/");
            if(!other || other===scene || seenEdges[key])return;
            seenEdges[key]=true;
            archiveEdges.push([scene,other]);
        });
    });
    global.WSU_ORIGINAL.archiveEdges=archiveEdges;
    var recommendationPreviews = global.WSU_RECOMMENDATION_PREVIEWS || {};
    var recommendationAliases = Object.create(null);
    var recommendationTiles = Object.create(null);
    var recoveredAliases = Object.create(null);
    Object.keys(recommendationEntries).forEach(function (key) {
        var entry = recommendationEntries[key];
        var id = entry.scene.Location.panoId;
        recommendationAliases[entry.original] = entry.scene;
        recommendationAliases[entry.original.split("&")[0]] = entry.scene;
        var recovered = (global.WSU_RECOVERED_RECOMMENDATIONS || {})[key];
        if (recovered) {
            var dy = (Number(recovered[1]) - Number(entry.lat)) * 111195;
            var dx = (Number(recovered[2]) - Number(entry.lng)) * 111195 *
                Math.cos(Number(entry.lat) * Math.PI / 180);
            if (dx * dx + dy * dy <= 12 * 12) {
                var recoveredId = recovered[0].split("&")[0];
                if (!recoveredAliases[recoveredId]) recoveredAliases[recoveredId] = entry.scene;
            }
        }
        recommendationTiles[id] = key;
    });
    var capturesById = Object.create(null);
    eventCaptures.forEach(function (capture) {
        if (!capturesById[capture[2]]) capturesById[capture[2]] = capture;
        if (capture[3] && !capturesById[capture[3]]) capturesById[capture[3]] = capture;
    });

    function eventCapture(id, lat, lng) {
        if (eventMode !== "on" && eventMode !== "no") return null;
        if (capturesById[id]) return capturesById[id];
        if (!isFinite(lat) || !isFinite(lng)) return null;
        var lonScale = Math.cos(lat * Math.PI / 180);
        var closest = null, best = Math.pow(10 / 111195, 2);
        function distance(lat2, lng2) {
            var dy = lat - lat2, dx = (lng - lng2) * lonScale;
            return dy * dy + dx * dx;
        }
        eventCaptures.forEach(function (capture) {
            var d = distance(capture[0], capture[1]);
            if (capture.length > 4) d = Math.min(d, distance(capture[4], capture[5]));
            if (d < best) { best = d; closest = capture; }
        });
        return closest;
    }

    var traceSequence = 0, imageSequence = 0, traceTransport = true, traceTimer = null;
    function suspendTrace() {
        global.WSU_TRACE = null;
        if (traceTimer !== null) return;
        traceTimer = setTimeout(checkTrace, 3000);
    }
    function checkTrace() {
        traceTimer = null;
        try {
            var xhr = new XMLHttpRequest();
            xhr.open("GET", service + "trace.status." + (++traceSequence) + ".txt", true);
            xhr.onload = function () {
                if (xhr.responseText === "on") {
                    global.WSU_TRACE = traceApi;
                    trace("resumed", []);
                } else suspendTrace();
            };
            xhr.onerror = suspendTrace;
            xhr.send(null);
        } catch (error) {
            suspendTrace();
        }
    }
    function trace(stage, fields) {
        if (!global.WSU_TRACE && traceTimer !== null) return;
        var breadcrumb = (++traceSequence) + "." + stage;
        for (var i = 0; i < fields.length; ++i) {
            var number = Number(fields[i]);
            breadcrumb += "." + (isFinite(number) ? Math.floor(number) : -1);
        }
        // The local file device writes to OSReport before returning. A fatal
        // native call can prevent an asynchronous JavaScript log from reaching it.
        if (traceTransport) {
            try {
                var xhr = new XMLHttpRequest();
                xhr.open("GET", service + "trace." + breadcrumb + ".txt", false);
                xhr.send(null);
                if (xhr.responseText === "ok") return;
                if (xhr.responseText === "no") {
                    suspendTrace();
                    return;
                }
            } catch (error) {}
            traceTransport = false;
        }
        if (global.console && global.console.log) global.console.log("[WSU Trace] " + breadcrumb);
    }
    var traceApi = {
        event: trace,
        image: function (stage, image, tile, result) {
            if (image && !image._wsuTraceId) image._wsuTraceId = ++imageSequence;
            // Keep failures and a sample of routine image events. Each trace opens
            // a unique WebKit resource even though the native reply is two bytes.
            if (image && image._wsuTraceId % 64 && stage !== "image-error") return;
            trace(stage, [image ? image._wsuTraceId : 0,
                tile ? tile.zoomLevel : -1, tile ? tile.x : -1, tile ? tile.y : -1,
                image ? image.naturalWidth || image.width : 0,
                image ? image.naturalHeight || image.height : 0,
                image && image.complete ? 1 : 0, result == null ? -1 : result]);
        }
    };
    global.WSU_TRACE = traceApi;
    global.WSU_MENU_TRACE = function (stage, display, error) {
        var details = error ? String(error.stack || error.message || error) : "";
        details = details.replace(/(?:https?|file):[^\s)]+/gi, function (url) {
            return url.split("/").pop().split("?")[0];
        });
        if (global.console && global.console.log) {
            global.console.log("[WSU Menu] " + stage + " " + display +
                (details ? " " + details.slice(0, 900) : ""));
        }
        var reason = error ? String(error.message || error).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 75) : "";
        traceApi.event("y-menu-" + stage + (reason ? "-" + reason : ""), [display === "gp" ? 1 : 0]);
    };
    trace("session", []);
    var loggedErrors = {};
    if (global.addEventListener) global.addEventListener("error", function (event) {
        if (!global.WSU_TRACE || !event.message) return;
        var file = (event.filename || "").split("/").pop().replace(/\.js$/i, "");
        file = file.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 36);
        var key = file + ":" + event.lineno + ":" + event.colno;
        if (loggedErrors[key]) return;
        loggedErrors[key] = true;
        var reason = String(event.message).replace(/(?:https?|file):\S+/gi, "url");
        reason = reason.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 76);
        global.WSU_TRACE.event("js-error-" + (file || "unknown") + "-" + reason,
            [event.lineno, event.colno]);
    }, false);

    function ignoreLateResponse() {}
    // The plugin returns wsudN(false), wsudN(null) or wsudN("base64").
    // Read these virtual files as data instead of compiling a script per poll.
    var useDataBridge = true;
    function readBridge(url, done, fallback) {
        if (!useDataBridge) { fallback(); return null; }
        var xhr = new XMLHttpRequest();
        if (!("onload" in xhr)) { useDataBridge = false; fallback(); return null; }
        var active = true;
        function detach() { active = false; xhr.onload = xhr.onerror = xhr.onabort = null; }
        function failed() {
            if (!active) return;
            detach();
            useDataBridge = false;
            fallback();
        }
        xhr.onerror = failed;
        xhr.onload = function () {
            if (!active) return;
            var text = xhr.responseText;
            if (!text) return failed();
            detach();
            done(text);
        };
        try {
            xhr.open("GET", url, true);
            xhr.send(null);
        } catch (error) { failed(); return null; }
        return function () { detach(); xhr.abort(); };
    }

    function request(route, args, callback) {
        if (route === "meta" && global.WSU_TRACE) global.WSU_TRACE.event("meta-request", []);
        var name = "wsud" + (++nextRequest);
        var script, retry, attempt = 0, abortRead = null;
        var completed = false;
        // Nintendo's original StreetView timeout is 30 seconds. A queued
        // native HTTPS fetch must not be declared missing after 12 seconds.
        var isPanoramaTile = route === "step" || route === "detail" || route === "tile";
        var photoPreview = route === "tile" && /^ugc\/[^/]+\/1\/[01]\/0$/.test(args);
        var timer = setTimeout(function () {
            if (global.WSU_TRACE)
                global.WSU_TRACE.event("request-timeout", [isPanoramaTile ? 1 : 0, attempt]);
            finish(null);
        }, isPanoramaTile ? 30000 : 12000);
        function clearScript() {
            if (abortRead) { abortRead(); abortRead = null; }
            if (script) {
                script.onerror = ignoreLateResponse;
                if (script.parentNode) script.parentNode.removeChild(script);
                script = null;
            }
        }
        function finish(value, rings) {
            if (completed) return;
            clearScript();
            if (value === false) {
                clearTimeout(retry);
                var backoff = Math.pow(2, Math.min(attempt - 1, 3));
                // Poll quickly through the usual walking fetch, then back off
                // so a slow request stays within the bridge's 99-poll limit.
                // Metadata gates the first tile. Keep the short interval for
                // typical fetches, without speeding up background map polls.
                var preview = route === "tile" && detailSlots === 4 &&
                    args.split("/", 1)[0] === global.WSU_ORIGINAL.forwardPreview;
                var delay = Math.min(720, 180 * backoff);
                if (photoPreview || preview || route === "step" || route === "detail" || route === "meta")
                    delay = attempt <= 12 ? 100 : 360;
                retry = setTimeout(load, delay);
                return;
            }
            completed = true;
            clearTimeout(timer);
            clearTimeout(retry);
            if (global[name] === finish) {
                global[name] = ignoreLateResponse;
                setTimeout(function () { delete global[name]; }, 30000);
            }
            callback(value, rings);
        }
        function load() {
            if (completed) return;
            var url = service + route + "." + name + "." + (++attempt) + "." +
                args.replace(/\//g, "~") + ".js";
            function legacy() {
                if (completed) return;
                global[name] = finish;
                var current = script = document.createElement("script");
                current.onerror = function () {
                    if (script === current && current.parentNode) finish(null);
                };
                current.src = url;
                document.getElementsByTagName("head")[0].appendChild(current);
            }
            abortRead = readBridge(url, function (text) {
                abortRead = null;
                if (completed) return;
                var prefix = name + "(";
                if (text.indexOf(prefix) !== 0 || text.slice(-2) !== ");") return finish(null);
                var body = text.slice(prefix.length, -2);
                if (body === "false") return finish(false);
                if (body.charAt(0) !== '"' || body.slice(-1) !== '"') return finish(null);
                finish(body.slice(1,-1));
            }, legacy);
        }
        load();
        return function () {
            if (completed) return;
            var cancel = document.createElement("script");
            function cleanup() {
                if (cancel.parentNode) cancel.parentNode.removeChild(cancel);
            }
            cancel.onload = cancel.onerror = cleanup;
            cancel.src = service + "cancel." + name + ".1.tile.js";
            readBridge(cancel.src, function () {}, function () {
                document.getElementsByTagName("head")[0].appendChild(cancel);
            });
            finish(null);
        };
    }

    var tileRequests = [], activeTileRequests = 0, activeDetailRequests = 0, activeStepRequests = 0;
    function isWalkingTile(job) {
        return job.key.split("/", 1)[0] === global.WSU_ORIGINAL.walkingDestination;
    }
    function visibleDetail(job) {
        return parallelDetail && job.detail && !global.WSU_ORIGINAL.walkingDestination &&
            job.key.split("/", 1)[0] === global.WSU_ORIGINAL.refiningPanorama;
    }
    // A burst of four cold TLS handshakes can time out together on Wii U.
    // Warm one connection first. Allow one queued tile behind three workers.
    var detailWarmUntil = 0, detailBlockedUntil = 0;
    function pumpTileRequests() {
        // Reserve space for both level-one tiles even with background work in flight.
        var stepSlots = stepTileRoute ? 2 : 1;
        var ceiling = pipelineDetail ? 5 : 3;
        var now = Date.now();
        var visibleSlots = detailSlots === 4 && now >= detailWarmUntil ? 1 : (pipelineDetail ? 4 : 2);
        while (activeTileRequests < ceiling ||
               (activeTileRequests < ceiling + stepSlots && activeStepRequests < stepSlots)) {
            var selected = -1;
            var bestPriority = Infinity;
            for (var i = 0; i < tileRequests.length; ++i) {
                var candidate = tileRequests[i];
                var priority = isWalkingTile(candidate) ? 0 : visibleDetail(candidate) ? 1 : candidate.detail ? 3 : 2;
                // Extra capacity belongs only to refinement. Keep room for one
                // forward preview even when all four detail slots are occupied.
                var limit = priority === 1 ? ceiling : Math.max(3, activeDetailRequests + 1);
                if (priority && activeTileRequests >= limit) continue;
                if (priority === 1 && now < detailBlockedUntil) continue;
                if (priority && candidate.detail && activeDetailRequests >= (priority === 1 ? visibleSlots : 2)) continue;
                if (priority < bestPriority) {
                    selected = i;
                    bestPriority = priority;
                }
            }
            if (selected < 0) return;
            startTileRequest(tileRequests.splice(selected, 1)[0]);
        }
    }
    function startTileRequest(job) {
        var walking = isWalkingTile(job);
        job.started = true;
        ++activeTileRequests;
        if (walking) ++activeStepRequests;
        if (job.detail) ++activeDetailRequests;
        var route = walking && stepTileRoute ? "step" : visibleDetail(job) ? "detail" : "tile";
        var startedAt = Date.now();
        function receiveTile(value) {
            // Retry only a failed level-one tile of the current step. Keep its
            // slot and successful sibling instead of escalating to eight tiles.
            if (!value && route === "step" && job.key.split("/")[1] === "1" &&
                    !job.retried && isWalkingTile(job) && Date.now() - startedAt < 6000) {
                job.retried = true;
                trace("walk-tile-retry", [Date.now() - startedAt]);
                job.cancelActive = request(route, job.key, receiveTile);
                return;
            }
            --activeTileRequests;
            if (walking) --activeStepRequests;
            if (job.detail) --activeDetailRequests;
            if (route === "detail" && !job.canceling && detailSlots === 4) {
                if (value) detailWarmUntil = Date.now() + 12000;
                else {
                    detailWarmUntil = 0;
                    detailBlockedUntil = Date.now() + 500;
                    setTimeout(pumpTileRequests, 510);
                }
            }
            job.callback(value);
            if (job.canceling) setTimeout(pumpTileRequests, 0);
            else pumpTileRequests();
        }
        job.cancelActive = request(route, job.key, receiveTile);
    }
    function queueTileRequest(key, detail, callback) {
        var job = {key: key, detail: detail, callback: callback, started: false};
        tileRequests.push(job);
        pumpTileRequests();
        return function () {
            if (job.started) {
                if (!job.detail) return false;
                job.canceling = true;
                job.cancelActive();
                return true;
            }
            var index = tileRequests.indexOf(job);
            if (index >= 0) tileRequests.splice(index, 1);
            return true;
        };
    }
    trace("tile-queue-settings", [pipelineDetail ? 5 : 3, 2, 30000, detailSlots === 4 ? 1 : 0]);

    function parameter(url, name) {
        var field = new RegExp("[?&]" + name + "=([^&]+)").exec(url);
        return field ? decodeURIComponent(field[1]) : "";
    }

    function validId(id) {
        return typeof id === "string" && /^[A-Za-z0-9_-]{1,96}$/.test(id);
    }

    function field(value, path, fallback) {
        for (var i = 0; i < path.length; i++) {
            if (value == null) return fallback;
            value = value[path[i]];
        }
        return value == null ? fallback : value;
    }

    function readMetadata(encoded, byId) {
        if (!encoded) return null;
        var response;
        try {
            var text = decodeURIComponent(escape(atob(encoded)));
            if (text.substr(0, 4) === ")]}'") text = text.substr(4);
            response = JSON.parse(text);
        } catch (error) {
            return null;
        }
        var status = byId ? field(response, [1, 0, 0, 0], -1) : field(response, [0, 0], -1);
        if (byId ? status !== 1 && status !== 3 : status !== 0) return null;
        var pano = byId ? field(response, [1, 0], null) : response[1];
        var id = field(pano, [1, 1], "");
        var position = field(pano, [5, 0, 1, 0], []);
        var sizes = field(pano, [2, 3, 0], []);
        var dimensions = field(sizes, [Math.min(sizes.length - 1, 5), 0], []);
        if (!validId(id) || typeof position[2] !== "number" || typeof position[3] !== "number" ||
            !dimensions[0] || !dimensions[1]) return null;

        var heading = field(pano, [5, 0, 1, 2, 0], 0);
        var neighbors = field(pano, [5, 0, 3, 0], []);
        var connections = field(pano, [5, 0, 6], []);
        var links = [];
        for (var i = 0; i < connections.length; i++) {
            var neighbor = neighbors[connections[i][0]];
            var neighborId = field(neighbor, [0, 1], "");
            var yaw = field(connections[i], [1, 3], null);
            if (yaw == null && global.google && google.maps.geometry) {
                var point = field(neighbor, [2, 0], []);
                if (typeof point[2] === "number" && typeof point[3] === "number") {
                    yaw = google.maps.geometry.spherical.computeHeading(
                        new google.maps.LatLng(position[2], position[3]),
                        new google.maps.LatLng(point[2], point[3]));
                }
            }
            if (validId(neighborId) && neighborId !== id && yaw != null)
                links.push({panoId: neighborId, yawDeg: (yaw + 360) % 360, scene: 0, description: ""});
        }
        var date = field(pano, [6, 7], null);
        var description = field(pano, [5, 0, 12, 0, 0, 0, 2, 0], "");
        var copyright = field(pano, [4, 0, 0, 0, 0], "");
        var floor = field(pano, [5, 0, 1, 3, 1], null);
        var result = {
            Location: {panoId: id, lat: position[2], lng: position[3],
                description: typeof description === "string" ? description : "",
                region: "", country: "", floor:floor},
            Projection: {pano_yaw_deg: heading, tilt_yaw_deg: 0, tilt_pitch_deg: 0,
                best_view_direction_deg: heading},
            Data: {image_width: dimensions[1], image_height: dimensions[0],
                max_tile_zoom: Math.min(5, sizes.length - 1),
                tile_width: field(pano, [2, 3, 1, 0], 512), tile_height: field(pano, [2, 3, 1, 1], 512),
                copyright: typeof copyright === "string" && copyright ? copyright : "© Google",
                image_date: date ? date[0] + "-" + ("0" + date[1]).slice(-2) : null,
                scene: 0, info_level: 0},
            Links: links
        };
        if (preferPreV96) {
            result.captureDate = date;
            result.archiveCandidates = field(pano, [5, 0, 8], []).map(function (entry) {
                var neighbor = entry && neighbors[entry[0]];
                return {id: field(neighbor, [0, 1], ""), date: entry && entry[1],
                    position: field(neighbor, [2, 0], [])};
            });
        }
        return result;
    }

    // The map can pan across repeated copies of the world.
    function wrapLongitude(lng) {
        return ((lng + 180) % 360 + 360) % 360 - 180;
    }

    var positionJobs = {}, recentPositions = [], graphJobs = {}, graphCache = [];
    function graphRows(x,y,notify) {
        var key = "v/17/"+((x+131072)%131072)+"/"+y;
        for (var i=0;i<graphCache.length;i++) {
            var item=graphCache[i];
            if (item.key===key && item.until>Date.now()) return notify(item.rows);
        }
        if (graphJobs[key]) return graphJobs[key].push(notify);
        graphJobs[key]=[notify];
        request("map",key,function(value){
            var rows=null;
            try {
                var data=JSON.parse(atob(value).replace(/^\)\]\}'/,""));
                var list=field(data,[1,1],null);
                if (Array.isArray(list) && list.length<=2500) rows=list;
            } catch (_) {}
            if(rows){
                graphCache.push({key:key,rows:rows,until:Date.now()+60000});
                if(graphCache.length>4)graphCache.shift();
            }
            var callbacks=graphJobs[key];
            delete graphJobs[key];
            callbacks.forEach(function(cb){cb(rows);});
        });
    }
    // A failed coordinate service must not make every painted street unavailable.
    // Only use actual Google road nodes inside the cursor's search radius.
    function graphLookup(lat,lng,radius,notify){
        if(!linkGraph || Math.abs(lat)>85.0511)return notify(null);
        var rad=lat*Math.PI/180,cos=Math.cos(rad),limit=Math.min(150,Math.max(8,radius));
        var x=(lng+180)*131072/360,y=(1-Math.log(Math.tan(rad)+1/cos)/Math.PI)*65536;
        var margin=limit*131072/(360*111195*cos),tiles=[],points=[],seen={};
        for(var a=Math.max(Math.floor(x)-1,Math.floor(x-margin));a<=Math.min(Math.floor(x)+1,Math.floor(x+margin));a++)
            for(var b=Math.max(Math.floor(y)-1,Math.floor(y-margin));b<=Math.min(Math.floor(y)+1,Math.floor(y+margin));b++)
                tiles.push([a,b]);
        var remaining=tiles.length;
        tiles.forEach(function(tile){
            graphRows(tile[0],tile[1],function(rows){
                (rows||[]).forEach(function(row){
                    var id=field(row,[0,0,1],""),pos=field(row,[0,2,0],[]);
                    if(field(row,[0,0,0],0)!==2||!validId(id)||seen[id])return;
                    var dx=wrapLongitude(pos[3]-lng)*cos*111195,dy=(pos[2]-lat)*111195;
                    var distance=dx*dx+dy*dy;
                    if(distance<=limit*limit){seen[id]=true;points.push({id:id,distance:distance});}
                });
                if(--remaining)return;
                points.sort(function(a,b){return a.distance-b.distance;});
                function next(i){
                    if(i>=3||i>=points.length)return notify(null);
                    metadataById(points[i].id,function(scene){
                        if(!scene||scene.Location.panoId!==points[i].id)return next(i+1);
                        trace("guide-road-recovered",[i,Math.sqrt(points[i].distance)]);
                        notify(scene);
                    });
                }
                next(0);
            });
        });
    }
    function metadataAt(lat, lng, radius, callback) {
        if (!isFinite(lat) || !isFinite(lng)) { callback(null); return; }
        lng=wrapLongitude(lng);
        var key="coords/"+lat.toFixed(6)+"/"+lng.toFixed(6)+(radius===150?"":"/"+radius);
        for(var i=0;i<recentPositions.length;i++){
            var entry=recentPositions[i];
            if(entry.key===key && entry.until>Date.now()){
                var copy=JSON.parse(entry.data);
                return setTimeout(function(){callback(copy);},0);
            }
        }
        if(positionJobs[key])return positionJobs[key].push(callback);
        positionJobs[key]=[callback];
        function finish(scene){
            var listeners=positionJobs[key];
            delete positionJobs[key];
            var data=scene&&JSON.stringify(scene);
            if(data){
                recentPositions.push({key:key,data:data,until:Date.now()+30000});
                if(recentPositions.length>12)recentPositions.shift();
            }
            listeners.forEach(function(cb){cb(data?JSON.parse(data):null);});
        }
        request("meta",key,function(value){
            var scene=readMetadata(value,false);
            if(scene||value)return finish(scene);
            graphLookup(lat,lng,radius,finish);
        });
    }

    global.WSU_ORIGINAL.isolatedGuideSphere = function (lat, lng, callback, radius) {
        radius = radius || 3;
        request("meta", "sphere/" + lat.toFixed(6) + "/" + wrapLongitude(lng).toFixed(6) + "/" + radius, function (value) {
            var response;
            try {
                var decoded = atob(value || "");
                response = JSON.parse(decoded.substr(0, 4) === ")]}'" ? decoded.substr(4) : decoded);
            } catch (error) {
                trace("guide-sphere-response", [value ? -2 : -1]);
                callback(null,null,true);
                return;
            }
            var status = field(response, [0, 0], -3);
            var pano = status === 0 ? response[1] : null;
            var position = field(pano, [5, 0, 1, 0], []);
            var type = field(pano, [1, 0], 0), links = field(pano, [5, 0, 6], []).length;
            if (type !== 10 || links ||
                typeof position[2] !== "number" || typeof position[3] !== "number" ||
                !isFinite(position[2]) || !isFinite(position[3])) {
                trace("guide-sphere-response", [status, type, links, -1]);
                callback(null);
                return;
            }
            var dy = (position[2] - lat) * 111195;
            var dx = wrapLongitude(position[3] - lng) * 111195 * Math.cos(lat * Math.PI / 180);
            trace("guide-sphere-response", [status, type, links, Math.round(100 * Math.sqrt(dx * dx + dy * dy))]);
            if (dx * dx + dy * dy > radius * radius) return callback(null);
            callback(new google.maps.LatLng(position[2], position[3]), readMetadata(value, false));
        });
    };

    // Keep mixed coverage separate from the actual painted road tiles.
    // Only probe the settled GamePad viewport, two independent tiles at a time.
    var selectedSphere = null, checkingDots = 0, dotCache = {}, dotKeys = [];
    function rememberDots(key, dots) {
        if (!dotCache[key]) dotKeys.push(key);
        dotCache[key] = {dots:dots, until:Date.now() + (dots.length ? 300000 : 60000)};
        if (dotKeys.length > 32) delete dotCache[dotKeys.shift()];
    }
    // Cache only a successful two-half decode, never a failed probe or image bytes.
    var verifiedIds=Object.create(null), verifiedOrder=[];
    function verifySphere(scene, wanted, done) {
        if (!scene || scene.Data.max_tile_zoom < 1 || !wanted()) return done(false);
        var id = scene.Location.panoId;
        if(verifiedIds[id]>Date.now())return done(true);
        // Decode both halves of the same level-one preview used for walking.
        var remaining=2,failed=false;
        function complete(ok){
            if(!ok)failed=true;
            if(--remaining!==0)return;
            if(!failed && wanted()){
                if(!verifiedIds[id])verifiedOrder.push(id);
                verifiedIds[id]=Date.now()+300000;
                if(verifiedOrder.length>128)delete verifiedIds[verifiedOrder.shift()];
                done(true);
            }else done(false);
        }
        function half(x) {
            global.WSU_ORIGINAL.image("?ugc=1&panoid="+id+"&zoom=1&x="+x+"&y=0", function (src) {
                if (!src || !wanted()) return complete(false);
                var img = new Image();
                img.onerror = function () { complete(false); };
                img.onload = function () {
                    if (!wanted() || !img.width || !img.height) return complete(false);
                    complete(true);
                };
                img.src = src;
            });
        }
        half(0); half(1);
    }
    if (readSetting("verified-dots") === "on") {
        var dotJobs = {}, dotTimer = null, previews = 0;
        function pumpDots() {
            // Overlap one metadata lookup with two previews, including inside
            // one dense tile. Never increase the two-preview memory budget.
            if (checkingDots >= 2 || previews >= 2 || dotTimer !== null) return;
            var best=null, distance=Infinity, index=0;
            Object.keys(dotJobs).forEach(function(key){
                var job=dotJobs[key];
                job.views=job.views.filter(function(v){return v.wanted();});
                if (job.busy) return;
                if (!job.views.length || (job.pairs && job.pairs.length<2)) {
                    if(job.pending)return;
                    delete dotJobs[key];
                    if(job.views.length&&!job.failed)rememberDots(key,job.dots);
                    return;
                }
                job.views.forEach(function(v){
                    var priority=v.wanted.priority, pairs=job.pairs;
                    var bound=priority ? priority() : 0;
                    if(bound>=distance)return;
                    if(!pairs || !priority){best=job;distance=bound;index=0;return;}
                    for(var i=0;i+1<pairs.length;i+=2){
                        var d=priority(pairs[i],pairs[i+1]);
                        if(d<distance){best=job;distance=d;index=i;}
                    }
                });
            });
            if (!best) return;
            if (global.WSU_ORIGINAL.walkingDestination) {
                dotTimer=setTimeout(function(){dotTimer=null;pumpDots();},200);
                return;
            }
            var z=best.z, x=best.x, y=best.y, n=Math.pow(2,z);
            function wanted(){return best.views.some(function(v){return v.wanted();});}
            function show(){best.views.forEach(function(v){if(v.wanted())v.show(best.dots);});}
            if(!best.pairs){
                checkingDots++; best.busy=true;
                request("map",best.key,function(encoded){
                    best.pairs=[];
                    try {
                        if(!encoded)best.failed=true;
                        else {
                            var text=atob(encoded).trim();
                            if(text)best.pairs=text.split(/\s+/).map(Number);
                        }
                    } catch (_) { best.failed=true; }
                    checkingDots--; best.busy=false;
                    pumpDots();
                });
                pumpDots();
                return;
            }
            if(previews+checkingDots>=2)return;
            checkingDots++; best.busy=true;
            var pair=best.pairs.splice(index,2);
            var lng=(x+(pair[0]+0.5)/256)*360/n-180;
            var lat=Math.atan(Math.exp(Math.PI*(1-2*(y+(pair[1]+0.5)/256)/n)))*360/Math.PI-90;
            var started=Date.now();
            global.WSU_ORIGINAL.isolatedGuideSphere(lat,lng,function(location,scene,failed){
                checkingDots--; best.busy=false;
                if(failed)best.failed=true;
                if(!location || !scene || !wanted()){
                    if(location&&!scene)best.failed=true;
                    pumpDots();return;
                }
                var id=scene.Location.panoId;
                if(best.ids[id]){pumpDots();return;}
                best.ids[id]=true;
                best.pending++; previews++;
                verifySphere(scene,wanted,function(ok){
                    previews--;best.pending--;
                    if(!ok)best.failed=true;
                    else {
                        var now=Date.now();
                        trace("guide-photo-ready",[z,now-best.created,now-started]);
                        var pos=scene.Location, rad=pos.lat*Math.PI/180;
                        best.dots.push({scene:scene,x:((pos.lng+180)*n/360-x)*256,
                            y:((1-Math.log(Math.tan(rad)+1/Math.cos(rad))/Math.PI)*n/2-y)*256});
                        show();
                    }
                    pumpDots();
                });
                pumpDots();
            },z===17?5:3);
            pumpDots();
        }
        global.WSU_ORIGINAL.checkGuideDots=function(z,x,y,wanted,show){
            if(z<17 || !wanted())return;
            var key=["h",z,x,y].join("/"), cached=dotCache[key];
            if(cached && cached.until>Date.now())return show(cached.dots);
            var job=dotJobs[key] || (dotJobs[key]={key:key,z:z,x:x,y:y,views:[],dots:[],pending:0,ids:Object.create(null),created:Date.now()});
            job.views.push({wanted:wanted,show:show});
            if(job.dots.length)show(job.dots);
            pumpDots();
        };
        global.WSU_ORIGINAL.selectGuideDot = function (scene) {
            selectedSphere = scene;
            if (!scene || !global.WSU_TRACE) return;
            // Use the same ID fingerprint as SvModel.traceBalancePanorama.
            var id = scene.Location.panoId, key = 0;
            for (var i=0; i<id.length; i++) key = (31*key + id.charCodeAt(i))|0;
            trace("guide-selected", [key>>>0]);
        };
    }

    var pendingMetadata = Object.create(null);
    var recentMetadata = [];

    function metadataById(id, callback) {
        if (!validId(id)) { callback(null); return; }
        var now = Date.now();
        for (var i = 0; i < recentMetadata.length; ++i) {
            var cached = recentMetadata[i];
            if (cached.id !== id) continue;
            recentMetadata.splice(i, 1);
            if (cached.expires > now) {
                recentMetadata.push(cached);
                setTimeout(function () { callback(JSON.parse(cached.scene)); }, 0);
                return;
            }
            break;
        }
        if (pendingMetadata[id]) {
            pendingMetadata[id].push(callback);
            return;
        }
        pendingMetadata[id] = [callback];
        request("meta", "id/" + id, function (value) {
            var waiting = pendingMetadata[id];
            delete pendingMetadata[id];
            var scene = readMetadata(value, true);
            // The caller can modify scene fields, so give each consumer its own copy.
            var serialized = scene ? JSON.stringify(scene) : null;
            if (scene && scene.Location.panoId === id) {
                recentMetadata.push({id: id, expires: Date.now() + 60000, scene: serialized});
                if (recentMetadata.length > 24) recentMetadata.shift();
            }
            waiting.forEach(function (notify) {
                setTimeout(function () { notify(serialized ? JSON.parse(serialized) : null); }, 0);
            });
        });
    }

    function datedBeforeV96(date) {
        if (!date || !(date[0] >= 2007 && date[1] >= 1 && date[1] <= 12)) return 0;
        // A month-only date in September cannot establish which side of release it falls on.
        var value = date[0] * 10000 + date[1] * 100 + (Number(date[2]) || 31);
        return value < historicalCutoffDate ? value : 0;
    }

    function chooseGoogleArchive(meta, callback) {
        if (!preferPreV96 || !meta || datedBeforeV96(meta.captureDate)) {
            callback(meta);
            return;
        }
        var point = meta.Location, cosine = Math.cos(point.lat * Math.PI / 180);
        var candidates = (meta.archiveCandidates || []).filter(function (candidate) {
            var position = candidate.position;
            var dy = (position[2] - point.lat) * 111195;
            var dx = (position[3] - point.lng) * 111195 * cosine;
            return validId(candidate.id) && candidate.id !== point.panoId &&
                datedBeforeV96(candidate.date) && dx * dx + dy * dy <= 30 * 30;
        }).sort(function (a, b) { return datedBeforeV96(b.date) - datedBeforeV96(a.date); });
        if (!candidates.length) { callback(meta); return; }
        var index = 0;
        var timer = setTimeout(function () { finish(meta); }, 6000);
        function finish(value) {
            if (timer === null) return;
            clearTimeout(timer);
            timer = null;
            callback(value);
        }
        function next() {
            if (timer === null) return;
            var candidate = index < 3 && candidates[index++];
            if (!candidate) { finish(meta); return; }
            metadataById(candidate.id, function (older) {
                if (timer === null) return;
                if (!older || older.Location.panoId !== candidate.id ||
                        (older.captureDate && !datedBeforeV96(older.captureDate))) {
                    next();
                    return;
                }
                request("thumb", candidate.id + "/120/90/0/0", function (value) {
                    if (value && value.substr(0, 4) === "/9j/" && hasThumbnail(value)) finish(older);
                    else next();
                });
            });
        }
        next();
    }

    function reefScene(id, lat, lng) {
        if (id) return reefScenes[id] || null;
        if (!isFinite(lat) || !isFinite(lng)) return null;
        var nearest = null, limit = 12 * 12;
        var lonScale = Math.cos(lat * Math.PI / 180);
        Object.keys(reefScenes).forEach(function (key) {
            var scene = reefScenes[key], point = scene.Location;
            var dy = (point.lat - lat) * 111195;
            var dx = (point.lng - lng) * lonScale * 111195;
            var distance = dx * dx + dy * dy;
            if (distance < limit) { nearest = scene; limit = distance; }
        });
        return nearest;
    }

    function cachedRecommendation(id, lat, lng) {
        if (id) {
            return recommendationAliases[id] ||
                (recommendationTiles[id] && recommendationEntries[recommendationTiles[id]].scene) ||
                recoveredAliases[id];
        }
        if (!isFinite(lat) || !isFinite(lng)) return null;
        var nearest = null, limit = 12 * 12;
        var longitudeScale = Math.cos(lat * Math.PI / 180);
        Object.keys(recommendationEntries).forEach(function (key) {
            var entry = recommendationEntries[key];
            var dy = (entry.lat - lat) * 111195;
            var dx = (entry.lng - lng) * longitudeScale * 111195;
            var distance = dx * dx + dy * dy;
            if (distance < limit) { nearest = entry.scene; limit = distance; }
        });
        return nearest;
    }

    function historicalCapture(capture, load, callback) {
        load(capture[2], function (value) {
            if (value || !capture[3]) callback(value);
            else load(capture[3], callback);
        });
    }

    function encounterNear(records, lat, lng) {
        var nearest = null;
        var limit = 1; // Square metres. Accept rounded clue coordinates.
        var scale = 111195 * Math.cos(lat * Math.PI / 180);
        records.forEach(function (record) {
            var point = (record.latlng || "").split(",");
            if (point.length !== 2) return;
            var dy = (Number(point[0]) - lat) * 111195;
            var dx = wrapLongitude(Number(point[1]) - lng) * scale;
            var distance = dx * dx + dy * dy;
            if (distance < limit) {
                nearest = record;
                limit = distance;
            }
        });
        return nearest;
    }

    global.WSU_ORIGINAL.meta = function (url, callback) {
        var id = parameter(url, "panoid");
        var point = parameter(url, "ll").split(",");
        var lat = point.length === 2 ? Number(point[0]) : NaN;
        var lng = point.length === 2 ? Number(point[1]) : NaN;
        var radius = Math.round(Number(parameter(url, "radius"))) || 150;
        if (selectedSphere) {
            var exactSphere = selectedSphere.Location;
            if (id === exactSphere.panoId || (!id && Math.abs(lat-exactSphere.lat)<0.000001 &&
                    Math.abs(wrapLongitude(lng-exactSphere.lng))<0.000001)) {
                var copy = JSON.parse(JSON.stringify(selectedSphere));
                setTimeout(function () { callback(copy); },0);
                return;
            }
        }
        var records = global.WSU_RECORDS_CATALOG;
        var encounters = records && global.WSU_ORIGINAL.originalMenus === false ?
            (records.records || []).concat(records.fragments || []) : [];
        var coordinateMatch = !id && encounterNear(encounters, lat, lng);
        var nearby = coordinateMatch && (reefScene("", lat, lng) || cachedRecommendation("", lat, lng));
        var walking = id && id === global.WSU_ORIGINAL.walkingDestination;
        if (coordinateMatch) id = coordinateMatch.panoid;
        var local = (id && archivedScenes[id]) || reefScene(id, lat, lng) || cachedRecommendation(id, lat, lng);
        var encounter = id && encounters.filter(function (row) { return row.panoid === id; })[0];
        if (encounter && (!local || local.Location.panoId !== id)) {
            // The recovered marker is anchored to this capture's camera position.
            // A historical substitute at the same coordinates cannot trigger it.
            var fallback = encounter.fallback && cachedRecommendation(encounter.fallback.panoid, lat, lng);
            var exact = localMetadata[id];
            if (exact && exact.Location.panoId === id) {
                setTimeout(function () { callback(JSON.parse(JSON.stringify(exact))); }, 0);
            } else {
                metadataById(id, function (value) {
                    if (value && value.Location.panoId === id) callback(value);
                    else if (fallback && fallback.Location.panoId === encounter.fallback.panoid)
                        callback(JSON.parse(JSON.stringify(fallback)));
                    else if (nearby) callback(JSON.parse(JSON.stringify(nearby)));
                    else if (walking || coordinateMatch) metadataAt(lat, lng, radius, callback);
                    else callback(null);
                });
            }
            return;
        }
        if (local) {
            setTimeout(function () { callback(JSON.parse(JSON.stringify(local))); }, 0);
            return;
        }
        // Preserve the links of the visible panorama when walking.
        if (walking) {
            metadataById(id, function (value) {
                if (value && value.Location.panoId === id) callback(value);
                else metadataAt(lat, lng, radius, callback);
            });
            return;
        }
        var capture = eventCapture(id, lat, lng);
        function finish(value) {
            chooseGoogleArchive(value, function (selected) {
                if (selected && capture && eventMode === "on" && typeof capture[6] === "number") {
                    selected.Data.scene = capture[6];
                }
                callback(selected);
            });
        }
        if (id && localMetadata[id]) {
            setTimeout(function () { finish(JSON.parse(JSON.stringify(localMetadata[id]))); }, 0);
            return;
        }
        if (capture && eventMode === "on") {
            historicalCapture(capture, function (candidate, notify) {
                metadataById(candidate, function (value) {
                    if (!value || value.Location.panoId !== candidate) { notify(null); return; }
                    notify(value);
                });
            }, function (value) {
                if (value || !preferPreV96) finish(value);
                else metadataAt(capture[0], capture[1], radius, finish);
            });
            return;
        }
        if (capture) {
            metadataAt(capture[0], capture[1], radius, function (value) {
                if (value) finish(value);
                else metadataById(id || capture[2], finish);
            });
            return;
        }
        metadataById(id, function (value) {
            if (value) finish(value);
            else metadataAt(lat, lng, radius, finish);
        });
    };

    function deliverCachedTile(callback, url) {
        var timer = setTimeout(function () { callback(url); }, 0);
        return function () { clearTimeout(timer); };
    }

    // A partial SD installation can have scene metadata without the JPEGs.
    // Keep the metadata for navigation and bypass missing tiles for this session.
    global.WSU_ORIGINAL.invalidateLocalTiles = function (url) {
        var id = parameter(url, "panoid");
        delete recommendationTiles[id];
        if (localMetadata[id]) localMetadata[id].offlineTiles = false;
    };

    global.WSU_ORIGINAL.image = function (url, callback) {
        var id = parameter(url, "panoid");
        if (!validId(id)) {
            callback(null);
            return;
        }
        var tile = [id, Number(parameter(url, "zoom")), Number(parameter(url, "x")),
            Number(parameter(url, "y"))];
        if (localMetadata[id] && localMetadata[id].offlineTiles && tile[1] <= 3)
            return deliverCachedTile(callback, "location-metadata/tiles/" + tile.join("/") + ".jpg");
        if (reefScenes[id]) {
            tile[1] = Math.min(3, tile[1]);
            var localTile = "offline-reef/tiles/" + tile.join("/") + ".jpg";
            return deliverCachedTile(callback, localTile);
        }
        var cacheKey = recommendationTiles[id];
        if (cacheKey && (tile[1] === 2 || tile[1] === 3)) {
            tile[0] = cacheKey;
            var cachedTile = "recommendation-cache/tiles/" + tile.join("/") + ".jpg";
            return deliverCachedTile(callback, cachedTile);
        }
        var contributed = parameter(url,"ugc")==="1" ||
            (localMetadata[id] && localMetadata[id].sourcePhoto) ||
            (selectedSphere && selectedSphere.Location.panoId===id && !archivedScenes[id]);
        var key = (contributed ? "ugc/" : "") + tile.join("/");
        var cached = recentTiles[key];
        if (cached) {
            return deliverCachedTile(callback, cached);
        }
        var pending = pendingTiles[key];
        var waiter = {callback: callback};
        if (!pending) {
            pending = pendingTiles[key] = {waiting: [], cancel: null};
        }
        pending.waiting.push(waiter);
        var refining = tile[1] > 2 || global.WSU_ORIGINAL.refiningPanorama === id;
        if (!pending.cancel) pending.cancel = queueTileRequest(key, refining, function (value) {
            var waiting = pending.waiting;
            if (pendingTiles[key] === pending) delete pendingTiles[key];
            var image = value ? "data:image/jpeg;base64," + value : null;
            if (image) {
                recentTiles[key] = image;
                tileOrder.push(key);
                if (tileOrder.length > 24) delete recentTiles[tileOrder.shift()];
            }
            waiting.forEach(function (entry) {
                if (entry.callback)
                    setTimeout(function () { if (entry.callback) entry.callback(image); }, 0);
            });
        });
        return function () {
            waiter.callback = null;
            var remaining = pending.waiting.some(function (entry) { return entry.callback !== null; });
            if (!remaining && pending.cancel && pending.cancel() && pendingTiles[key] === pending)
                delete pendingTiles[key];
        };
    };

    function decodeJson(value) {
        try { return value ? JSON.parse(decodeURIComponent(escape(atob(value)))) : null; }
        catch (error) { return null; }
    }

    global.WSU_ORIGINAL.search = function (query, callback) {
        var bytes, hex = "";
        try { bytes = unescape(encodeURIComponent(query)); }
        catch (error) { callback([]); return; }
        if (!bytes.length || bytes.length > 93) { callback([]); return; }
        for (var i = 0; i < bytes.length; ++i)
            hex += ("0" + bytes.charCodeAt(i).toString(16)).slice(-2);
        request("search", hex, function (value) {
            var data = decodeJson(value), places = [];
            (data && data.features || []).forEach(function (feature) {
                var p = feature.properties, point = feature.geometry && feature.geometry.coordinates;
                if (!p || !point || typeof point[0] !== "number" || typeof point[1] !== "number") return;
                var street = [p.housenumber, p.street].filter(Boolean).join(" "), parts = [];
                [p.name, street, p.city, p.state, p.postcode, p.country].forEach(function (part) {
                    if (part && parts.indexOf(part) < 0) parts.push(part);
                });
                places.push({name: parts.join(", ") || query, lat: point[1], lng: point[0],
                    locality: p.city || p.name, region: p.state, country: p.country, countryCode: p.countrycode});
            });
            callback(places);
        });
    };

    function validRoutePoint(lat, lng) {
        return typeof lat === "number" && typeof lng === "number" &&
            Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    }

    global.WSU_ORIGINAL.routePanorama = function (point, radius, callback) {
        metadataAt(point.lat, point.lng, radius, function (value) {
            var location = value && value.Location;
            callback(location && location.floor == null && validId(location.panoId) && validRoutePoint(location.lat, location.lng) ?
                {panoId:location.panoId, lat:location.lat, lng:location.lng, name:location.description} : null);
        });
    };

    global.WSU_ORIGINAL.directions = function (mode, stops, callback) {
        if ((mode !== "driving" && mode !== "walking") || !Array.isArray(stops) ||
                stops.length < 2 || stops.length > 5 || !stops.every(function (stop) {
                    return stop && validRoutePoint(stop.lat, stop.lng);
                })) {
            callback(null, "invalid-stops");
            return;
        }
        var key = (mode === "walking" ? "f" : "c") + "/" + stops.map(function (stop) {
            return stop.lat.toFixed(6) + "," + stop.lng.toFixed(6);
        }).join("/");
        request("route", key, function (value) {
            var data = decodeJson(value);
            if (!data) { callback(null, "unavailable"); return; }
            if (data.code === "NoRoute" || data.code === "NoSegment") {
                callback(null, "no-route");
                return;
            }
            var routes = data.code === "Ok" && Array.isArray(data.routes) ? data.routes.map(function (route) {
                var coordinates = route && route.geometry && route.geometry.coordinates;
                if (!Array.isArray(coordinates) || coordinates.length < 2 ||
                        typeof route.distance !== "number" || !isFinite(route.distance) || route.distance < 0 ||
                        typeof route.duration !== "number" || !isFinite(route.duration) || route.duration < 0 ||
                        !coordinates.every(function (point) {
                            return Array.isArray(point) && validRoutePoint(point[1], point[0]);
                        })) return null;
                return {mode:mode, meters:route.distance, seconds:route.duration,
                    path:coordinates.map(function (point) { return {lat:point[1], lng:point[0]}; })};
            }).filter(Boolean) : [];
            if (!routes.length) { callback(null, "invalid-response"); return; }
            var primary = routes.shift();
            primary.alternatives = routes;
            callback(primary, null);
        });
    };

    // One persistent Open-Meteo worker. Start the bridge timeout only on dispatch.
    var localQueue = [], localBusy = false;
    function pumpLocal() {
        if (localBusy || !localQueue.length) return;
        var job = localQueue.shift();
        localBusy = true;
        request(job.route, job.args, function (value) {
            try { job.done(value); }
            finally { localBusy = false; pumpLocal(); }
        });
    }
    function localRequest(route, args, done) {
        var job = {route:route, args:args, done:done};
        if (route === "elev") localQueue.unshift(job);
        else localQueue.push(job);
        // Drop obsolete positions after rapid scrolling without starving the map.
        if (localQueue.length > 6) {
            var stale = 0;
            while (stale < localQueue.length && localQueue[stale].route !== "weather") stale++;
            localQueue.splice(stale === localQueue.length ? localQueue.length - 1 : stale, 1)[0].done(null);
        }
        pumpLocal();
    }
    global.WSU_ORIGINAL.weather = function (lat, lng, callback) {
        localRequest("weather", lat + "/" + lng, function (value) {
            var data = decodeJson(value), current = data && data.current;
            if (!current || typeof current.temperature_2m !== "number" ||
                    typeof current.weather_code !== "number") { callback(null); return; }
            trace("weather-current", [current.temperature_2m * 10, current.weather_code]);
            callback({temperature:current.temperature_2m, code:current.weather_code});
        });
    };
    global.WSU_ORIGINAL.elevation = function (lat, lng, callback) {
        localRequest("elev", lat + "/" + lng, function (value) {
            var data = decodeJson(value);
            if (data && data.elevation && typeof data.elevation[0] === "number") trace("elevation-metres", [data.elevation[0]]);
            callback(data && data.elevation && typeof data.elevation[0] === "number" ? data.elevation[0] : null);
        });
    };

    // Older plugins do not advertise support for these two providers.
    var googleRoad = readSetting("google-road") === "on";
    var googleSatellite = readSetting("google-satellite") === "on";
    var mapCache = {}, mapOrder = [], guideOrder = [], mapPending = {}, mapQueue = [], mapActive = 0, guideActive = false;
    var mapCredits = {
        r: "Google Maps", s: "Google Maps",
        o: "© OpenStreetMap contributors",
        e: "EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025)",
        u: "U.S. Geological Survey, National Geospatial Program",
        m: "State of Michigan imagery (MiSAIL)"
    };
    function pumpMap() {
        if (mapActive >= 2 || !mapQueue.length) return;
        var best = -1, bestPriority = Infinity;
        for (var i = 0; i < mapQueue.length; i++) {
            var key = mapQueue[i], guide = /^[gv]\//.test(key);
            mapPending[key] = mapPending[key].filter(function (listener) {
                return !listener.wanted || listener.wanted();
            });
            if (!mapPending[key].length) {
                delete mapPending[key];
                mapQueue.splice(i--, 1);
                continue;
            }
            if (guide && guideActive) continue;
            var distance = Infinity;
            mapPending[key].forEach(function (listener) {
                var priority = listener.wanted && listener.wanted.priority;
                distance = Math.min(distance, priority ? priority() : 0);
            });
            var rank = (guide ? 0.30 : 0) + distance / (1 + distance);
            if (rank < bestPriority) {
                bestPriority = rank;
                best = i;
            }
        }
        if (best < 0) return;
        var key = mapQueue.splice(best, 1)[0];
        var guide = /^[gv]\//.test(key);
        if (guide) guideActive = true;
        mapActive++;
        function complete(image) {
            var listeners = mapPending[key];
            delete mapPending[key];
            mapActive--;
            if (guide) guideActive = false;
            if (!image || !/^[rs]\//.test(key)) {
                mapCache[key] = {image: image, expires: Date.now() + (image ? 604800000 : 45000)};
                var order = guide ? guideOrder : mapOrder;
                order.push(key);
                if (order.length > (guide ? 128 : 64)) delete mapCache[order.shift()];
            }
            listeners.forEach(function (listener) {
                if (!listener.wanted || listener.wanted()) listener.notify(image);
            });
            pumpMap();
        }
        function download() {
            request("map", key, function (value, rings) {
                if (!value) { complete(null); return; }
                var png = value.substr(0, 4) === "iVBO";
                if (guide && !png) { complete(readCoverage(value, key)); return; }
                var image = new Image();
                image.onload = function () {
                    if (guide && image.width === 1 && image.height === 1) { complete([]); return; }
                    complete(image.width === 256 && image.height === 256 ?
                        (guide ? {src: image.src, rings: rings ? rings.trim().split(" ").map(Number) : []} : image) : null);
                };
                image.onerror = function () { complete(null); };
                image.src = "data:image/" + (png ? "png" : "jpeg") + ";base64," + value;
            });
        }
        // The fixed Records world map covers all 4 x 4 tiles at zoom 2.
        var tile = /^e\/2\/([0-3])\/([0-3])$/.exec(key);
        if (!tile) { download(); return; }
        var local = new Image(), settled = false;
        function finishLocal(valid) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (valid) complete(local);
            else download();
        }
        var timer = setTimeout(function () { finishLocal(false); }, 3000);
        local.onload = function () { finishLocal(local.width === 256 && local.height === 256); };
        local.onerror = function () { finishLocal(false); };
        local.src = "records-map-2025/" + tile[1] + "-" + tile[2] + ".jpg";
    }
    function mapImage(key, callback, wanted) {
        var cached = mapCache[key];
        if (cached && cached.expires > Date.now()) {
            setTimeout(function () { callback(cached.image); }, 0); return;
        }
        var listener = {notify: callback, wanted: wanted};
        if (mapPending[key]) { mapPending[key].push(listener); return; }
        if (cached) {
            delete mapCache[key];
            var order = /^[gv]\//.test(key) ? guideOrder : mapOrder;
            var old = order.indexOf(key);
            if (old >= 0) order.splice(old, 1);
        }
        mapPending[key] = [listener];
        mapQueue.push(key);
        pumpMap();
    }
    global.WSU_ORIGINAL.roadTile = function (z, x, y, callback, wanted) {
        rasterTile(roadSources(), z, x, y, callback, wanted);
    };
    function roadSources() {
        return googleRoad ? [["r", 21], ["o", 19]] : [["o", 19]];
    }
    function readCoverage(value, key) {
        var data;
        try {
            var text = atob(value);
            if (text.substr(0, 4) !== ")]}'") return null;
            data = JSON.parse(text.substr(4));
        } catch (error) { return null; }
        if (!Array.isArray(data)) return null;
        var rows = data[1] && data[1][1];
        if (!rows) return [];
        if (!Array.isArray(rows) || rows.length > 2500) return null;
        var tile = key.split("/"), tileX = Number(tile[2]), tileY = Number(tile[3]);
        var world = Math.pow(2, Number(tile[1])), points = [], lines = [];
        for (var i = 0; i < rows.length; i++) {
            var pano = rows[i] && rows[i][0];
            var id = pano && pano[0], location = pano && pano[2] && pano[2][0];
            if (!id || id[0] !== 2 || !location) continue;
            var lat = location[2], lng = location[3];
            if (typeof lat !== "number" || typeof lng !== "number" ||
                !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 85.052 || Math.abs(lng) > 180) continue;
            var rad = lat * Math.PI / 180;
            var x = (lng + 180) * world / 360 - tileX;
            x -= Math.round(x / world) * world;
            var y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) * world / 2 - tileY;
            points[i] = [x * 256, y * 256];
        }
        var seen = {};
        for (var from = 0; from < rows.length; from++) {
            var links = rows[from] && rows[from][1], start = points[from];
            if (!start || !Array.isArray(links)) continue;
            for (var j = 0; j < links.length; j++) {
                var to = links[j], end = points[to];
                if (typeof to !== "number" || !end || to === from) continue;
                var pair = Math.min(from, to) + "/" + Math.max(from, to);
                if (seen[pair]) continue;
                seen[pair] = true;
                lines.push([start[0], start[1], end[0], end[1]]);
            }
        }
        return lines;
    }
    // The SD overlay can be refreshed before Aroma loads the updated plugin.
    try {
        var coverage = new XMLHttpRequest();
        coverage.open("GET", service + "settings.coverage.txt", false);
        coverage.send(null);
        if (coverage.responseText === "on") {
            var linkGraph = readSetting("link-graph") === "on";
            global.WSU_ORIGINAL.guideTile = function (z, x, y, callback, wanted) {
                function report(data) {
                    if (!wanted()) return;
                    trace("guide-tile-source",[z,x,y,data && data.src ? 1 : Array.isArray(data) ? 2 : 0,
                        Array.isArray(data) ? data.length : 0]);
                    callback(data);
                }
                function raster() { mapImage(["g", z, x, y].join("/"),report,wanted); }
                if (!linkGraph || z < 17) return raster();
                // Google's painted guide distinguishes dotted photo paths from
                // roads. Use the link graph only when that layer is unavailable.
                mapImage(["g",z,x,y].join("/"),function(data){
                    if (data || !wanted()) { if (wanted()) report(data); return; }
                    graphFallback();
                },wanted);
                function graphFallback(){
                // One shared graph request covers 16 child tiles at zoom 19.
                var scale = Math.pow(2,z-17), left = x%scale*256, top = y%scale*256;
                mapImage(["v",17,Math.floor(x/scale),Math.floor(y/scale)].join("/"),function(parent) {
                    if (!wanted()) return;
                    if (!Array.isArray(parent)) return report(null);
                    var lines = [];
                    for (var i=0; i<parent.length; i++) {
                        var p=parent[i], a=p[0]*scale-left, b=p[1]*scale-top;
                        var c=p[2]*scale-left, d=p[3]*scale-top;
                        if (Math.max(a,c)>=-2 && Math.min(a,c)<=258 &&
                            Math.max(b,d)>=-2 && Math.min(b,d)<=258) lines.push([a,b,c,d]);
                    }
                    report(lines);
                },wanted);
                }
            };
        }
    } catch (error) {}
    function satelliteSources(z, x, y) {
        var sources = googleSatellite && z !== 2 ? [["s", 21]] : [];
        if (z <= 14) return sources.concat([["e", 14]]);
        var n = Math.pow(2, z), lng = 360 * (x + 0.5) / n - 180;
        var lat = 360 / Math.PI * Math.atan(Math.exp(Math.PI * (1 - 2 * (y + 0.5) / n))) - 90;
        if (lng > -90.54 && lng < -82.24 && lat > 41.60 && lat < 48.43)
            sources.push(["m", 19]);
        if ((lng > -125 && lng < -66 && lat > 24 && lat < 50) ||
            (lng < -129 && lat > 50 && lat < 72) ||
            (lng > 172 && lat > 50 && lat < 55) ||
            (lng > -161 && lng < -154 && lat > 18 && lat < 23) ||
            (lng > -68 && lng < -64 && lat > 17 && lat < 19))
            sources.push(["u", 16]);
        sources.push(["e", 14]);
        return sources;
    }
    global.WSU_ORIGINAL.satelliteTile = function (z, x, y, callback, wanted) {
        rasterTile(satelliteSources(z, x, y), z, x, y, callback, wanted);
    };
    function rasterTile(sources, z, x, y, callback, wanted) {
        function nextSource() {
            if (!wanted()) return;
            var source = sources.shift();
            if (!source) { callback(null); return; }
            var zoom = Math.min(z, source[1]), scale = Math.pow(2, z - zoom);
            var key = [source[0], zoom, Math.floor(x / scale), Math.floor(y / scale)].join("/");
            mapImage(key, function (image) {
                if (!image) { nextSource(); return; }
                callback({
                    src: image.src, scale: scale,
                    x: x % scale, y: y % scale, credit: mapCredits[source[0]]
                });
            }, wanted);
        }
        nextSource();
    };
    global.WSU_ORIGINAL.map = function (z, x, y, nx, ny, layer, callback, viewport) {
        if (!googleRoad && nativeMapExport && (layer === "m" || layer === "p")) {
            var n = Math.pow(2, z);
            var crop = viewport || {x: 0, y: 0, width: nx * 256, height: ny * 256};
            request("static", [z, ((x % n) + n) % n, y, nx, ny, layer,
                crop.x, crop.y, crop.width, crop.height].join("/"), function (value) {
                callback(value ? "data:image/jpeg;base64," + value : null,
                    mapCredits.o, !!viewport);
            });
            return;
        }
        var canvas = document.createElement("canvas"), n = Math.pow(2, z);
        var offsetX = viewport ? viewport.x : 0, offsetY = viewport ? viewport.y : 0;
        canvas.width = viewport ? viewport.width : nx * 256;
        canvas.height = viewport ? viewport.height : ny * 256;
        var ctx = canvas.getContext("2d"), count = nx * ny, used = {};
        if (!ctx) { callback(null); return; }
        ctx.fillStyle = "#d8e8e7"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        function done() {
            if (--count) return;
            var keys = Object.keys(used);
            if (!keys.length) { callback(null); return; }
            var image;
            try { image = canvas.toDataURL("image/jpeg", 0.85); }
            catch (error) { callback(null); return; }
            callback(image, keys.map(function (key) { return mapCredits[key]; }).join(" · "), !!viewport);
        }
        function draw(i, j) {
            var tx = ((x + i) % n + n) % n, ty = y + j;
            if (ty < 0 || ty >= n) { done(); return; }
            var sources = layer === "s" || layer === "y" ? satelliteSources(z, tx, ty) : roadSources();
            function trySource() {
                if (!sources.length) { done(); return; }
                var source = sources.shift(), nz = Math.min(z, source[1]), scale = Math.pow(2, z - nz);
                var key = [source[0], nz, Math.floor(tx / scale), Math.floor(ty / scale)].join("/");
                mapImage(key, function (image) {
                    if (!image) { trySource(); return; }
                    var size = 256 / scale;
                    ctx.drawImage(image, (tx % scale) * size, (ty % scale) * size, size, size,
                        i * 256 - offsetX, j * 256 - offsetY, 256, 256);
                    used[source[0]] = true;
                    done();
                });
            }
            trySource();
        }
        for (var j = 0; j < ny; ++j)
            for (var i = 0; i < nx; ++i) draw(i, j);
    };

    var thumbnails = {}, thumbnailOrder = [], thumbnailPending = {};
    var previewPositions = {}, previewPositionOrder = [];
    // Google's black placeholder has fixed Huffman tables and a fixed scan start.
    // Its frame header contains the requested dimensions, so compare after it.
    var blankThumbnailScan = atob("/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AJ8=");
    function hasThumbnail(value) {
        return value && (value.length >= 1024 ||
            atob(value.slice(0, 212)).slice(102, 158) !== blankThumbnailScan);
    }

    function guidePreview(spot) {
        if (!selectedSphere || archivedScenes[selectedSphere.Location.panoId]) return false;
        var loc = selectedSphere.Location;
        return spot.panoidsv ? spot.panoidsv === loc.panoId :
            Math.abs(spot.latsv-loc.lat)<0.000001 && Math.abs(wrapLongitude(spot.lngsv-loc.lng))<0.000001;
    }
    function previewFromCache(spot) {
        if (guidePreview(spot)) return null;
        var saved=archivedScenes[spot.panoidsv];
        if(saved && saved.offlineTiles)
            return "location-metadata/tiles/"+spot.panoidsv+(Number(spot.width)===340?"/preview-tv.jpg":"/preview.jpg");
        var lat = Number(spot.latsv), lng = Number(spot.lngsv);
        var television = Number(spot.width) === 340 && Number(spot.height) === 251;
        var local = reefScene(spot.panoidsv, lat, lng);
        if (local) return "offline-reef/tiles/" + local.Location.panoId +
            (television && local.previewTV ? "/preview-tv.jpg" : "/preview.jpg");
        var savedPreview = recommendationPreviews[String(spot.panoidsv || "").split("&")[0]];
        if (!savedPreview && isFinite(lat) && isFinite(lng)) {
            var bestPreviewDistance = 12 * 12;
            var previewLongitudeScale = Math.cos(lat * Math.PI / 180);
            Object.keys(recommendationPreviews).forEach(function (key) {
                var entry = recommendationPreviews[key];
                entry.positions.forEach(function (point) {
                    var dy = (point[0] - lat) * 111195;
                    var dx = (point[1] - lng) * previewLongitudeScale * 111195;
                    var distance = dx * dx + dy * dy;
                    if (distance < bestPreviewDistance) {
                        savedPreview = entry;
                        bestPreviewDistance = distance;
                    }
                });
            });
        }
        if (savedPreview) return television && savedPreview.tv ? savedPreview.tv : savedPreview.src;
        var cached = cachedRecommendation(spot.panoidsv, lat, lng);
        return cached ? "recommendation-cache/tiles/" + cached.cacheKey +
            (television && cached.previewTV ? "/preview-tv.jpg" : "/preview.jpg") : null;
    }
    global.WSU_ORIGINAL.cachedPreview = previewFromCache;
    global.WSU_ORIGINAL.preview = function (spot, callback) {
        var width = spot.width || 240, height = spot.height || 190;
        var lat = Number(spot.latsv), lng = Number(spot.lngsv);
        var yaw = Math.round(Number(spot.yawsv) || 0) % 360;
        var pitch = Math.round(Math.max(-90, Math.min(90, Number(spot.pitch) || 0)));
        if (guidePreview(spot)) {
            load("ugc/" + selectedSphere.Location.panoId, callback);
            return;
        }
        var cached = previewFromCache(spot);
        var clueKey = spot.preferViewAngle && spot.fallbackCacheKey;
        if (!cached && clueKey && recommendationEntries[clueKey]) {
            var scene = recommendationEntries[clueKey].scene;
            if (scene && scene.cacheKey)
                cached = "recommendation-cache/tiles/" + scene.cacheKey + "/preview.jpg";
        }
        if (cached && !spot.preferViewAngle) {
            setTimeout(function () { callback(cached); }, 0);
            return;
        }
        var capture = eventCapture(spot.panoidsv, lat, lng);
        function load(id, notify) {
            var key = [id, width, height, yaw, pitch].join("/");
            if (thumbnails[key]) {
                setTimeout(function () { notify(thumbnails[key]); }, 0);
                return;
            }
            if (thumbnailPending[key]) {
                thumbnailPending[key].push(notify);
                return;
            }
            thumbnailPending[key] = [notify];
            request("thumb", key, function (value) {
                var listeners = thumbnailPending[key];
                delete thumbnailPending[key];
                var image = hasThumbnail(value) ? "data:image/jpeg;base64," + value : null;
                if (image) {
                    thumbnails[key] = image;
                    thumbnailOrder.push(key);
                    if (thumbnailOrder.length > 32) delete thumbnails[thumbnailOrder.shift()];
                }
                listeners.forEach(function (notify) { notify(image); });
            });
        }
        function resolvePosition(latitude, longitude, notify) {
            var radius = Math.round(Number(spot.radius)) || 150;
            var position = [latitude, longitude, radius].join("/");
            if (previewPositions[position]) {
                load(previewPositions[position], notify);
                return;
            }
            metadataAt(latitude, longitude, radius, function (meta) {
                if (!meta) { notify(null); return; }
                var id = meta.Location.panoId;
                if (!previewPositions[position]) {
                    previewPositions[position] = id;
                    previewPositionOrder.push(position);
                    if (previewPositionOrder.length > 32) delete previewPositions[previewPositionOrder.shift()];
                }
                load(id, notify);
            });
        }
        if (spot.preferViewAngle && validId(spot.panoidsv)) {
            load(spot.panoidsv, function (image) { callback(image || cached || null); });
        } else if (preferPreV96) {
            var url = "?panoid=" + encodeURIComponent(spot.panoidsv || "") +
                "&ll=" + encodeURIComponent(lat + "," + lng) + "&radius=" + (spot.radius || 150);
            global.WSU_ORIGINAL.meta(url, function (meta) {
                if (meta) load(meta.Location.panoId, callback);
                else callback(null);
            });
        } else if (capture && eventMode === "on") {
            historicalCapture(capture, load, callback);
        } else if (capture) {
            resolvePosition(capture[0], capture[1], function (image) {
                if (image) callback(image);
                else load(capture[2], callback);
            });
        } else if (validId(spot.panoidsv)) {
            load(spot.panoidsv, function (image) {
                if (image || spot.width === 110) callback(image);
                else resolvePosition(lat, lng, callback);
            });
        } else resolvePosition(lat, lng, callback);
    };
})(window);
