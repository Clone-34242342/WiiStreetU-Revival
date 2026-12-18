/* Slideshow controller for the recovered Nintendo Street View renderer. */
(function (window) {
    "use strict";

    var session = null;
    var slideDuration = 60000;
    var returnToTitleAfter = 30 * 60 * 1000;
    var maxSpots = 50;
    var panTurnsPerSlide = 0.8;

    function next(state) {
        state.index = (state.index + 1) % state.spots.length;
        return state.spots[state.index];
    }

    function cameraYaw() {
        if (!session || session.panStart == null) return null;
        var time = session.loading ? session.panEnd : Date.now();
        var elapsed = Math.max(0, time - session.panStart);
        return (session.panHeading + panTurnsPerSlide * elapsed / slideDuration + 1) % 1;
    }

    function schedule(state, delay) {
        clearTimeout(state.timer);
        state.timer = setTimeout(function advance() {
            if (session !== state || !state.view) return;
            // Wait until the native panorama transition releases the camera.
            if (state.view._isSetXFlag(state.view._enumXFlag.SV_MOVING)) {
                state.timer = setTimeout(advance, 250);
                return;
            }
            var spot = next(state);
            stopPrefetch(state, spot);
            state.panEnd = Date.now();
            state.loading = true;
            state.view._alignYawDegValue = spot.yawsv;
            state.view.goToByPanoIdAndLatLng(spot.panoidsv,
                new google.maps.LatLng(spot.latsv, spot.lngsv), 20);
        }, delay);
    }

    function stopPrefetch(state, destination) {
        clearTimeout(state.prefetchTimer);
        if (state.view && state.view._model.stopSlideshowPrefetch) state.view._model.stopSlideshowPrefetch(destination);
    }

    function prefetchNext(state) {
        if (state.spots.length < 2 || !state.view._model.prefetchSlideshowPanorama) return;
        var spot = state.spots[(state.index + 1) % state.spots.length];
        state.prefetchTimer = setTimeout(function warm() {
            if (session !== state || state.loading || Date.now() - state.panStart > slideDuration - 10000) return;
            if (!state.view._model.prefetchSlideshowPanorama(spot))
                state.prefetchTimer = setTimeout(warm, 1000);
        }, 2000);
    }

    function presentTV(state) {
        if (session !== state || state.tvPresented || state.enterWhenReady) return;
        state.tvAttempts = (state.tvAttempts || 0) + 1;
        if (window.WSU_TRACE) window.WSU_TRACE.event("slide-tv-request", [state.tvAttempts]);
        state.view.requestReplaceView(null, null, "#sv-view", "tv");
        if (!state.tvPresented && state.tvAttempts < 3)
            state.tvRetry = setTimeout(function () { presentTV(state); }, 1500);
    }

    function finish(view, destination) {
        if (!session) return;
        stopPrefetch(session);
        clearTimeout(session.tvRetry);
        clearTimeout(session.timer);
        clearInterval(session.clock);
        clearTimeout(session.returnTimer);
        var spot = session.displayedSpot;
        if (typeof session.gyro === "boolean" && view._model) view._model.setGyroMode(session.gyro);
        if (destination === "street" && spot && spot.yawsv != null && spot.yawsv !== "") {
            var heading = Number(spot.yawsv);
            if (isFinite(heading)) view._model.realignGyroFixed(-heading / 360, 0, 0, 1, false);
        }
        session = null;
        window.document.documentElement.classList.remove("wsu-slideshow-running");
        if (window.WSU_REFRESH_TV_MAPS) window.WSU_REFRESH_TV_MAPS();
        ["gp", "tv"].forEach(function (display) {
            var element = view.getElement(display);
            if (element) {
                element.classList.remove("wsu-slideshow-active");
                element.classList.remove("wsu-slide-loading-" + display);
            }
        });
        var map = window.document.getElementById("map-view");
        if (map) map.classList.remove("wsu-slideshow-active");
        view._removeUiFlag(view._enumUiFlag.SLIDESHOW);
        if (destination === "menu") {
            view._dispatchSoundEvent2("init", true);
            view._dispatchChangeEvent([
                {cmd:"replace", id:"#calibration-drc-view", display:"gp"},
                {cmd:"replace", id:"#calibration-drc-view", display:"tv"}
            ], "#fff");
        } else if (destination === "street") {
            view._dispatchSoundEvent2("decide");
            view._dispatchSoundEvent2("jump-map");
            view._dispatchSoundEvent2("main", true);
            var showPanorama = window.WSU_ORIGINAL.tvMapAndSatellite === false;
            if (view.isDisplaySv() !== showPanorama)
                view.requestReplaceView(null, null, showPanorama ? "#sv-view" : "#map-view", "tv");
            view.isDisplaySv(showPanorama);
        }
    }

    function updateClock(view) {
        var now = new Date();
        var time = ("0" + now.getHours()).slice(-2) + "\u2002" + ("0" + now.getMinutes()).slice(-2);
        var map = window.document.getElementById("map-view");
        if (map) map.classList.add("wsu-slideshow-active");
        [view.getElement("gp"), view.getElement("tv"), map].forEach(function (element) {
            var clock = element && element.querySelector(".wsu-slideshow-clock");
            if (clock) clock.textContent = time;
            var label = element && element.querySelector(".wsu-slideshow-place");
            if (!label || !session.place) return;
            label.querySelector(".sv-place-country").textContent = session.place[0];
            label.querySelector(".sv-place-region").textContent = session.place[1];
        });
    }

    function setPlace(state, spot) {
        var localizer = window.gm && window.gm.util && window.gm.util.LocalizationHandler;
        localizer = localizer && localizer.getInstance();
        var translated = spot.ID && localizer && localizer.get("hexagon_spot." + spot.ID);
        var name = (translated || spot.name).replace(/\\n/g, "\n").split("\n");
        if (name.length === 1) state.place = ["", name[0]];
        else if (translated && localizer.getLanguageName() !== "JP_Japanese") {
            state.place = [name.pop(), name.join(" ")];
        } else state.place = [name.shift(), name.join(" ")];
    }

    function savedSpots() {
        var saveData = window.gm && window.gm.data && window.gm.data.SaveData;
        if (!saveData) return [];
        var bookmarks;
        try {
            bookmarks = saveData.getInstance().getBookmarkList();
        } catch (error) {
            return [];
        }
        if (!Array.isArray(bookmarks)) return [];
        return bookmarks.filter(function (bookmark) {
            return bookmark && bookmark.panoid && bookmark.lat != null && bookmark.lng != null &&
                isFinite(Number(bookmark.lat)) && isFinite(Number(bookmark.lng));
        }).map(function (bookmark) {
            return {name: bookmark.name || "", panoidsv: bookmark.panoid,
                latsv: Number(bookmark.lat), lngsv: Number(bookmark.lng), yawsv: bookmark.yaw,
                scene: bookmark.scene, se: "", zoom: 18, maptype: 0};
        });
    }

    window.WSU_SLIDESHOW = {
        begin: function (menu) {
            if (session) return;
            var spots = (window.WSU_SLIDESHOW_SPOTS || []).concat(savedSpots());
            for (var i = spots.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var spotAtEnd = spots[i];
                spots[i] = spots[j];
                spots[j] = spotAtEnd;
            }
            spots = spots.slice(0, maxSpots);
            if (!spots.length) return;
            session = {spots:spots, index:-1, loading:true, view:null};
            window.document.documentElement.classList.add("wsu-slideshow-running");
            if (window.WSU_REFRESH_TV_MAPS) window.WSU_REFRESH_TV_MAPS();
            var spot = next(session);
            setPlace(session, spot);
            menu._dispatchSoundEvent2("decide");
            menu._dispatchSoundEvent2("slideshow", true);
            menu._goToSv2({
                panoId:spot.panoidsv, lat:spot.latsv, lng:spot.lngsv, yaw:spot.yawsv,
                name:spot.name, scene:spot.scene, se:spot.se,
                maptype:Number(spot.maptype), zoom:Number(spot.zoom)
            }, 20);
        },
        show: function (view, display) {
            if (!session) return;
            var element = view.getElement(display);
            if (element) {
                element.classList.add("wsu-slideshow-active");
                if (!session.displayedSpot) element.classList.add("wsu-slide-loading-" + display);
            }
            if (display === "tv") {
                session.tvPresented = true;
                clearTimeout(session.tvRetry);
                if (window.WSU_TRACE) window.WSU_TRACE.event("slide-tv-shown", [1]);
                updateClock(view);
                return;
            }
            if (display !== "gp") return;
            if (session.view === view) return;
            session.view = view;
            var state = session;
            session.returnTimer = setTimeout(function () {
                if (session === state) finish(view, "menu");
            }, returnToTitleAfter);
            session.gyro = view._model.getGyroMode();
            view._model.setGyroMode(false);
            view._setUiFlag(view._enumUiFlag.SLIDESHOW);
            updateClock(view);
            session.clock = setInterval(function () { updateClock(view); }, 10000);
        },
        hidden: function (view, display) {
            if (session && display === "tv") session.tvPresented = false;
            if (session && session.view === view && display === "gp") finish(view);
        },
        displayed: function (view) {
            if (!session || session.view !== view || !session.loading) return;
            session.loading = false;
            ["gp", "tv"].forEach(function (display) {
                var element = view.getElement(display);
                if (element) element.classList.remove("wsu-slide-loading-" + display);
            });
            session.failedSpots = 0;
            var state = session;
            // Only the TV show callback confirms that the view switch succeeded.
            state.tvAttempts = 0;
            presentTV(state);
            var spot = state.displayedSpot = state.spots[state.index];
            var heading = Number(spot.yawsv);
            state.panHeading = isFinite(heading) && Math.abs(heading) <= 360 ? heading / 360 : view._model.getLookAt().yaw;
            state.panStart = Date.now();
            if (state.enterWhenReady) { finish(view, "street"); return; }
            setPlace(state, spot);
            updateClock(view);
            schedule(state, slideDuration);
            prefetchNext(state);
        },
        failed: function (view) {
            if (!session || session.view !== view) return false;
            if (!session.loading) return true;
            var restored = view._model.restoreDisplayedPanorama();
            view._removeXFlag(view._enumXFlag.SV_MOVING | view._enumXFlag.TELOP);
            view._removeUiFlag(view._enumUiFlag.TELOP | view._enumUiFlag.JUMPING);
            view._dispatchJumpingEvent(false);
            view._model.setTelopFlag(false);
            if (restored && session.displayedSpot && session.enterWhenReady) {
                finish(view, "street");
                return true;
            }
            session.failedSpots = (session.failedSpots || 0) + 1;
            if (session.failedSpots >= session.spots.length)
                finish(view, "menu");
            else
                schedule(session, 0);
            return true;
        },
        enter: function (view) {
            if (!session || session.view !== view) return;
            if (session.loading) session.enterWhenReady = true;
            else finish(view, "street");
        },
        back: function (view) {
            if (session && session.view === view) finish(view, "menu");
        },
        cameraYaw: cameraYaw,
        active: function () { return session !== null; }
    };
}(window));
