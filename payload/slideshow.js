/* Slideshow controller for the recovered Nintendo Street View renderer. */
(function (window) {
    "use strict";

    var session = null;
    var slideDuration = 60000;
    var panRamp = 1000;

    function next(state) {
        state.index = (state.index + 1) % state.spots.length;
        return state.spots[state.index];
    }

    function cameraYaw() {
        if (!session || session.panStart == null) return null;
        var time = session.loading ? session.panEnd : Date.now();
        var elapsed = Math.max(0, time - session.panStart);
        var travel = elapsed < panRamp ? elapsed * elapsed / (2 * panRamp) : elapsed - panRamp / 2;
        return (session.panHeading + travel / slideDuration + 1) % 1;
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
            state.panEnd = Date.now();
            state.loading = true;
            state.view._alignYawDegValue = spot.yawsv;
            state.view.goToByPanoIdAndLatLng(spot.panoidsv,
                new google.maps.LatLng(spot.latsv, spot.lngsv), 20);
        }, delay);
    }

    function finish(view, destination) {
        if (!session) return;
        clearTimeout(session.timer);
        clearInterval(session.clock);
        var yaw = cameraYaw();
        if (typeof session.gyro === "boolean" && view._model) view._model.setGyroMode(session.gyro);
        if (destination === "street" && yaw !== null) view._model.realignGyroFixed(-yaw, 0, 0, 1, false);
        session = null;
        ["gp", "tv"].forEach(function (display) {
            var element = view.getElement(display);
            if (element) element.classList.remove("wsu-slideshow-active");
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
            view._dispatchSoundEvent2("main", true);
            if (view.isDisplaySv()) view.requestReplaceView(null, null, "#map-view", "tv");
            view.isDisplaySv(false);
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
        var translated = localizer && localizer.get("hexagon_spot." + spot.ID);
        var name = (translated || spot.name).replace(/\\n/g, "\n").split("\n");
        if (name.length === 1) state.place = ["", name[0]];
        else if (translated && localizer.getLanguageName() !== "JP_Japanese") {
            state.place = [name.pop(), name.join(" ")];
        } else state.place = [name.shift(), name.join(" ")];
    }

    window.WSU_SLIDESHOW = {
        begin: function (menu) {
            if (session) return;
            var spots = (window.WSU_SLIDESHOW_SPOTS || []).slice();
            if (!spots.length) return;
            session = {spots:spots, index:-1, loading:true, view:null};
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
            if (element) element.classList.add("wsu-slideshow-active");
            if (display !== "gp") { updateClock(view); return; }
            if (session.view === view) return;
            session.view = view;
            session.gyro = view._model.getGyroMode();
            view._model.setGyroMode(false);
            view._setUiFlag(view._enumUiFlag.SLIDESHOW);
            view.isDisplaySv(false);
            updateClock(view);
            session.clock = setInterval(function () { updateClock(view); }, 10000);
        },
        hidden: function (view, display) {
            if (session && session.view === view && display === "gp") finish(view);
        },
        displayed: function (view) {
            if (!session || session.view !== view || !session.loading) return;
            session.loading = false;
            if (session.enterWhenReady) { finish(view, "street"); return; }
            var state = session;
            var spot = state.spots[state.index];
            setPlace(state, spot);
            updateClock(view);
            var heading = Number(spot.yawsv);
            state.panHeading = isFinite(heading) && Math.abs(heading) <= 360 ? heading / 360 : view._model.getLookAt().yaw;
            state.panStart = Date.now();
            schedule(state, slideDuration);
        },
        failed: function (view) {
            if (!session || session.view !== view) return;
            schedule(session, 1000);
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
