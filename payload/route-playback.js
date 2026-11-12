/* Road geometry and panorama sequencing for the original Street View renderer. */
(function (window) {
    "use strict";

    var session = null;
    var radians = Math.PI / 180;

    function longitudeDelta(value) {
        return ((value + 540) % 360) - 180;
    }

    function distance(a, b) {
        var latitude = Math.sin((b.lat - a.lat) * radians / 2);
        var longitude = Math.sin(longitudeDelta(b.lng - a.lng) * radians / 2);
        var h = latitude * latitude + longitude * longitude *
            Math.cos(a.lat * radians) * Math.cos(b.lat * radians);
        return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
    }

    function heading(from, to) {
        var delta = longitudeDelta(to.lng - from.lng) * radians;
        var a = from.lat * radians, b = to.lat * radians;
        var yaw = Math.atan2(Math.sin(delta) * Math.cos(b),
            Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(delta));
        return (yaw / (2 * Math.PI) + 1) % 1;
    }

    function sample(path, spacing) {
        var lengths = [0];
        for (var i = 1; i < path.length; i++)
            lengths.push(lengths[i - 1] + distance(path[i - 1], path[i]));
        var total = lengths[lengths.length - 1];
        var intervals = Math.max(1, Math.min(119, Math.ceil(total / spacing)));
        var points = [path[0]];
        var segment = 1;
        for (var step = 1; step < intervals; step++) {
            var target = total * step / intervals;
            while (lengths[segment] < target) segment++;
            var from = path[segment - 1], to = path[segment];
            var fraction = (target - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1]);
            points.push({
                lat: from.lat + fraction * (to.lat - from.lat),
                lng: longitudeDelta(from.lng + fraction * longitudeDelta(to.lng - from.lng))
            });
        }
        points.push(path[path.length - 1]);
        return points;
    }

    function lookup(state, callback) {
        if (session !== state) return;
        if (state.index >= state.points.length) {
            callback(null);
            return;
        }
        var revision = state.revision;
        var index = state.index++;
        var point = state.points[index];
        var radius = index === 0 ? state.settings.ROUTE_MODE_SEARCH_RADIUS_FIRST :
            index === state.points.length - 1 ? state.settings.ROUTE_MODE_SEARCH_RADIUS_LAST :
                state.settings.ROUTE_MODE_SEARCH_RADIUS;
        window.WSU_ORIGINAL.routePanorama(point, radius, function (panorama) {
            if (session !== state || state.revision !== revision) return;
            if (!panorama || state.seen[panorama.panoId] || distance(point, panorama) > radius) {
                // A cached rejection can be synchronous. Yield before looking again.
                setTimeout(function () { lookup(state, callback); }, 0);
                return;
            }
            state.seen[panorama.panoId] = true;
            callback(panorama);
        });
    }

    function status(state, key) {
        if (!state.view) return;
        var root = state.view.getElement("gp");
        var text = root && root.querySelector(".wsu-route-status");
        if (text) text.textContent = text.getAttribute("data-" + key);
    }

    function summaryPanel(state) {
        var root = state.view.getElement("gp");
        var panel = root && root.querySelector(".wsu-route-summary");
        if (!panel) return;
        var television = window.document.querySelector(".wsu-route-summary-tv");
        var panels = state.summaryPanels = television ? [panel, television] : [panel];
        var route = state.route, stops = route.stops || [];
        var start = state.current, end = route.path[route.path.length - 1];
        panels.forEach(function (screen) {
            screen.style.display = "block";
            screen.querySelector(".route-start").style.display = "block";
            screen.querySelector(".route-information-distance").textContent = " " + Math.round(route.meters) + " m";
            var names = screen.querySelectorAll(".route-placename-region span");
            names[0].textContent = stops[0] && stops[0].name || start.lat.toFixed(5) + ", " + start.lng.toFixed(5);
            var goal = stops[stops.length - 1];
            names[1].textContent = goal && goal.name || end.lat.toFixed(5) + ", " + end.lng.toFixed(5);
            Array.prototype.forEach.call(screen.querySelectorAll(".route-start-preview img"), function (image) {
                image.removeAttribute("src");
            });
        });
        function loadPreview(spot, index) {
            if (!spot) return;
            window.WSU_ORIGINAL.preview({panoidsv:spot.panoId,latsv:spot.lat,lngsv:spot.lng,
                yawsv:0,width:320,height:180}, function (src) {
                if (session !== state || !src) return;
                panels.forEach(function (screen) { screen.querySelectorAll(".route-start-preview img")[index].src = src; });
            });
        }
        loadPreview(start, 0);
        window.WSU_ORIGINAL.routePanorama(end, state.settings.ROUTE_MODE_SEARCH_RADIUS_LAST, function (spot) {
            if (session === state) loadPreview(spot, 1);
        });
        panel.querySelector(".route-play-button").onclick = function () { play(state); };
    }

    function hideSummary(state) {
        (state.summaryPanels || []).forEach(function (panel) { panel.style.display = "none"; });
    }

    function endIntro(state) {
        clearTimeout(state.introTimer);
        if (!state.intro) return;
        state.intro = false;
        state.view._dispatchDialogEvent("hide_telop", "", "", null);
        state.view._hideTelop();
    }

    function play(state) {
        if (!state.ready || !state.summary) return;
        state.summary = false;
        state.paused = false;
        hideSummary(state);
        var view = state.view;
        var origin = (state.route.stops || [])[0];
        var place = view._place || {};
        var telop = {
            country:place.country || "",
            region:place.region || "",
            description:place.description || (origin && origin.name) || "",
            imageDate:view.imageDate(),
            elevation:view.elevation()
        };
        state.intro = true;
        view.telop(telop);
        view._dispatchDialogEvent("telop", "", "", telop);
        view._dispatchSoundEvent("SE_ROUTE_START", 1, "gp");
        view._dispatchSoundEvent2("route", true);
        controls(state);
        state.introTimer = setTimeout(function () {
            if (session !== state) return;
            endIntro(state);
            controls(state);
            state.earliestAdvance = Date.now() + state.settings.ROUTE_MODE_WAIT / state.speed;
            advance(state);
        }, 2600);
    }

    function controls(state) {
        if (!state.route.presentSummary) return;
        var root = state.view.getElement("gp");
        var ui = root && root.querySelector(".wsu-route-controls");
        if (!ui) return;
        ui.style.display = state.summary || state.intro ? "none" : "block";
        var pause = ui.querySelector("#route-pause-button");
        pause.classList[state.paused ? "add" : "remove"]("play");
        pause.style.display = state.ended ? "none" : "block";
        pause.onclick = window.WSU_ROUTE_PLAYBACK.toggle;
        ui.querySelector("#route-menu-button").onclick = window.WSU_ROUTE_PLAYBACK.menu;
        ui.querySelector("#route-display-button").onclick = window.WSU_ROUTE_PLAYBACK.display;
        ui.querySelector("#route-speed-button").onclick = function () {
            state.speed = state.speed % 3 + 1;
            state.earliestAdvance = Date.now() + state.settings.ROUTE_MODE_WAIT / state.speed;
            controls(state);
            advance(state);
        };
        Array.prototype.forEach.call(ui.querySelectorAll(".route-speed-foot"), function (icon, i) {
            icon.classList[i < state.speed ? "add" : "remove"]("enable");
        });
    }

    function menu(state) {
        if (state.summary || state.intro) return;
        var root = state.view.getElement("gp");
        var panel = root && root.querySelector(".wsu-route-menu");
        if (!panel) return;
        if (state.menuOpen) {
            state.menuOpen = false;
            panel.style.display = "none";
            advance(state);
            return;
        }
        state.menuOpen = true;
        panel.style.display = "block";
        panel.querySelector("#route-menu-button-area").style.display = "block";
        var replay = panel.querySelectorAll('[data-source-bind*="onClickReplay"]');
        replay[0].style.display = state.ended ? "none" : "block";
        replay[1].style.display = state.ended ? "block" : "none";
        Array.prototype.forEach.call(replay, function (button) {
            button.onclick = function () {
                state.revision++;
                state.index = 0;
                state.seen = Object.create(null);
                state.ended = false;
                state.paused = false;
                state.next = null;
                state.lookupPending = false;
                menu(state);
                state.view._dispatchSoundEvent2("route", true);
                prepareNext(state);
                controls(state);
            };
        });
        panel.querySelector('[data-source-bind*="onClickFinish"]').onclick = stop;
        panel.querySelector('[data-source-bind*="onClickPlay"]').onclick = function () { menu(state); };
        panel.querySelector('[data-source-bind*="onClickBackToSearch"]').onclick = function () {
            var view = state.view;
            stop();
            window.WSU_ROUTE_SEARCH.resume();
            view.requestReplaceView(null, null, "#pause-menu-view", "gp");
        };
    }

    function advance(state) {
        if (session !== state || state.intro || state.paused || state.menuOpen || !state.ready || !state.next) return;
        var now = Date.now();
        if (state.view._isSetXFlag(state.view._enumXFlag.SV_MOVING) ||
                now < state.earliestAdvance || (!state.nextCached && now < state.prefetchDeadline)) {
            clearTimeout(state.timer);
            state.timer = setTimeout(function () { advance(state); }, 200);
            return;
        }
        var panorama = state.next;
        state.next = null;
        state.ready = false;
        status(state, "loading");
        state.view.goToRoutePanorama(panorama, heading(state.current, panorama));
        state.current = panorama;
    }

    function prepareNext(state) {
        if (state.lookupPending || state.next) return;
        state.lookupPending = true;
        lookup(state, function (panorama) {
            state.lookupPending = false;
            if (!panorama) {
                state.ended = true;
                status(state, "finished");
                return;
            }
            state.next = panorama;
            state.nextCached = false;
            state.prefetchDeadline = Date.now() + 2000;
            state.view.prefetchRoutePanorama(panorama);
            advance(state);
        });
    }

    function stop() {
        var state = session;
        if (!state) return;
        session = null;
        clearTimeout(state.timer);
        if (!state.view) return;
        endIntro(state);
        var root = state.view.getElement("gp");
        if (root) root.classList.remove("wsu-route-active");
        state.view._removeUiFlag(state.view._enumUiFlag.ROUTE);
        hideSummary(state);
        if (root && state.route.presentSummary) {
            var panel = root.querySelector(".wsu-route-menu");
            if (panel) panel.style.display = "none";
            var controls = root.querySelector(".wsu-route-controls");
            if (controls) controls.style.display = "none";
        }
        if (window.WSU_ROUTE_MAP) window.WSU_ROUTE_MAP.playback(null);
        if (state.route.presentSummary) state.view._dispatchSoundEvent2("main", true);
    }

    window.WSU_ROUTE_PLAYBACK = {
        start: function (route, menu, callback) {
            stop();
            var settings = menu.routeSettings;
            var state = session = {
                points:sample(route.path, settings.ROUTE_MODE_SEARCH_RADIUS),
                index:0, revision:0, seen:Object.create(null), settings:settings, route:route, speed:1,
                summary:!!route.presentSummary, paused:!!route.presentSummary
            };
            lookup(state, function (panorama) {
                if (!panorama) {
                    stop();
                    callback(false);
                    return;
                }
                state.current = panorama;
                callback(true);
                var direction = route.path[1];
                menu.routeStart(panorama, direction ? heading(route.path[0], direction) * 360 : -2000);
            });
        },
        show: function (view, display) {
            if (!session || display !== "gp") return;
            var state = session;
            state.view = view;
            // The ordinary Street View entry already opens the map on the TV.
            var root = view.getElement(display);
            if (root) root.classList.add("wsu-route-active");
            view._setUiFlag(view._enumUiFlag.ROUTE);
            status(session, "loading");
            if (window.WSU_ROUTE_MAP) window.WSU_ROUTE_MAP.playback(state.route);
            if (state.route.presentSummary) {
                view.isDisplaySv(false);
                view._dispatchSoundEvent2("route-settings", true);
                controls(state);
            }
        },
        hidden: function (view, display) {
            if (display === "gp" && session && session.view === view) stop();
        },
        displayed: function (view) {
            if (!session || session.view !== view) return;
            session.ready = true;
            if (window.WSU_ROUTE_MAP) window.WSU_ROUTE_MAP.position(session.current);
            session.earliestAdvance = Date.now() + session.settings.ROUTE_MODE_WAIT / session.speed;
            if (session.summary && !session.summaryPanels) summaryPanel(session);
            status(session, session.paused ? "paused" : "playing");
            prepareNext(session);
        },
        cached: function (view, panoId) {
            if (!session || session.view !== view || !session.next || session.next.panoId !== panoId) return;
            session.nextCached = true;
            advance(session);
        },
        failed: function (view) {
            if (!session || session.view !== view) return;
            session.ready = true;
            session.earliestAdvance = Date.now() + 300;
            prepareNext(session);
        },
        toggle: function () {
            if (!session || !session.view || session.intro || session.ended || session.menuOpen) return;
            if (session.summary) { play(session); return; }
            session.paused = !session.paused;
            status(session, session.paused ? "paused" : "playing");
            controls(session);
            advance(session);
        },
        menu: function () { if (session && session.view) menu(session); },
        display: function () { if (session && session.view && !session.summary && !session.intro) session.view.toggleDisplay(); },
        back: function () {
            if (!session || !session.view) return;
            if (session.menuOpen) menu(session);
            else if (session.summary) {
                var view = session.view;
                stop();
                window.WSU_ROUTE_SEARCH.resume();
                view.requestReplaceView(null, null, "#pause-menu-view", "gp");
            }
        },
        stop: function () { stop(); },
        music: function () { return session && (session.summary || !session.view) ? "route-settings" : "route"; },
        active: function () { return session !== null; },
        sample: sample
    };
}(window));
