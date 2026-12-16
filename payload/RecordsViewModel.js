define(["knockout", "gm/views/ViewModelBase2", "gm/data/SaveData", "gm/models/UserModel"], function (ko, ViewModelBase2, SaveData, UserModel) {
    "use strict";
    ko.bindingHandlers.recordsClueMap = {
        init: function (element, valueAccessor) {
            var point = valueAccessor();
            if (!point || !isFinite(point[0]) || !isFinite(point[1])) return;
            var map;
            try {
                map = new google.maps.Map(element, {
                    center: new google.maps.LatLng(point[0], point[1]), zoom: 16,
                    mapTypeId: google.maps.MapTypeId.ROADMAP, disableDefaultUI: true
                });
            } catch (error) {
                element.textContent = "Map clue unavailable";
                if (window.console) window.console.error(error);
                return;
            }
            ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
                if (map.dispose) map.dispose();
            });
        }
    };
    function RecordsViewModel() {
        ViewModelBase2.call(this);
        this.className = "RecordsViewModel";
        var view = this;
        this.loading = ko.observable(true);
        this.data = {data: ko.observableArray([]), marker: ko.observableArray([])};
        this.miiIcon = ko.observable(null);
        this.labels = ko.observable({});
        this.miiname = ko.observable("Records");
        this.odoValue = ko.observable("");
        this.answer = ko.observable(0);
        this.maxAnswer = ko.observable(0);
        this.timedTravelersAnytime = ko.observable(false);
        this.toggleTimedTravelersAnytime = function () {
            view.timedTravelersAnytime(window.WSU_RECORDS.setTimedTravelersAnytime(
                SaveData.getInstance(), !view.timedTravelersAnytime()));
        };
        this.tops = ko.computed(function () { return view.top() + 190; });
        this.copyright = ko.observable("");
        this.goToPageTop = function () { view.top(0); };
        var center = {lat: 41.5, lng: -73.98497};
        var map = null;
        var gamePadShown = false;
        var visitRevision = 0;
        var userModel = null;
        function receiveMii(event) {
            if (event.icon) view.miiIcon(event.icon);
        }
        function requestMii() {
            if (userModel) return;
            userModel = new UserModel();
            userModel.addEventListener("mii", receiveMii);
            userModel.getMii(UserModel.MiiExpression.NORMAL, 80, 80);
        }
        function acknowledgeDiscovery() {
            if (gamePadShown && catalog)
                window.WSU_RECORDS.acknowledge(SaveData.getInstance());
        }
        this._onShow = function (display) {
            if (display === "gp") {
                var handler = gm.util && gm.util.LocalizationHandler;
                gamePadShown = true;
                var data = window.WSU_RECORDS_CATALOG;
                var labels = data ? window.WSU_RECORDS.localizedLabels(data) : {};
                view.labels(labels);
                view.miiname(labels["700"] || (handler && handler.getInstance().get("hexagon_message.700")) || "Records");
                var language = handler && handler.getInstance().getLanguageName();
                if (data && (!catalog || language !== recordsLanguage ||
                        savedProgress !== SaveData.getInstance().load("wataru", "{}"))) {
                    recordsLanguage = language;
                    refresh(data);
                }
                if (window.WSU_RECORDS && window.WSU_RECORDS.timedTravelersAnytime)
                    view.timedTravelersAnytime(window.WSU_RECORDS.timedTravelersAnytime(SaveData.getInstance()));
                requestMii();
                view.loading(false);
                acknowledgeDiscovery();
            }
            if (display !== "tv" || map) return;
            var root = view.getElement("tv");
            var element = root && root.querySelector("#play-menu-map");
            if (!element) return;
            try {
                map = new google.maps.Map(element, {
                    center: new google.maps.LatLng(center.lat, center.lng), zoom: 2,
                    mapTypeId: google.maps.MapTypeId.HYBRID, disableDefaultUI: true
                });
            } catch (error) {
                if (window.console) window.console.error(error);
            }
        };
        this._onHide = function (display) {
            if (display === "gp") {
                gamePadShown = false;
                visitRevision++;
            }
        };
        this._onDestroy = function () {
            gamePadShown = false;
            visitRevision++;
            if (userModel) userModel.removeEventListener("mii", receiveMii);
            userModel = null;
            if (map && map.dispose) map.dispose();
            map = null;
        };
        this.onClickClose = function () {
            var gamePad = view.getElement("gp");
            var title = gamePad && gamePad.ownerDocument.querySelector("#calibration-drc-view");
            if (title && title.getAttribute("data-wsu-records-origin") === "title") {
                title.removeAttribute("data-wsu-records-origin");
                view.requestReplaceView("#calibration-drc-view");
                return;
            }
            view.requestHideView("gp");
        };
        this.onClickItem = function (row) {
            if (!row.isChecked() || view._totalScrollAmount > 16) return;
            var revision = ++visitRevision;
            view._dispatchSoundEvent2("decide");
            view._dispatchSoundEvent2("jump-map");
            function go(panoId, latitude, longitude, yaw) {
                view._goToSv2({panoId: panoId, lat: latitude, lng: longitude,
                    yaw: yaw, name: "", scene: row.scene, se: null, zoom: null, maptype: null}, 20);
            }
            var lookup = window.WSU_ORIGINAL.meta;
            if (!row.fallback || typeof lookup !== "function") {
                go(row.panoid, row.lat, row.lng, row.yaw);
                return;
            }
            lookup("?panoid=" + encodeURIComponent(row.panoid), function (result) {
                if (!gamePadShown || revision !== visitRevision) return;
                var location = result && result.Location;
                if (location && location.panoId === row.fallback.panoid)
                    go(location.panoId, location.lat, location.lng, row.fallback.yaw);
                else
                    go(row.panoid, row.lat, row.lng, row.yaw);
            });
        };
        var catalog = null;
        var savedProgress = null;
        var recordsLanguage = null;
        function refresh(data) {
                catalog = data;
                var storage = SaveData.getInstance();
                savedProgress = storage.load("wataru", "{}");
                var rows = window.WSU_RECORDS.read(catalog, storage);
                view.odoValue((Number(storage.getOdometer()) / 1000).toFixed(1) + " km");
                view.maxAnswer(rows.length);
                view.answer(rows.filter(function (row) { return row.completed; }).length);
                var entries = rows.map(function (row) {
                    var record = row.record;
                    var point = record.latlng.split(",");
                    var hintType = Number(record.hintid);
                    return {
                        visible: true, num: record.num, date: row.date,
                        isChecked: ko.observable(row.completed),
                        clearText: row.completionText,
                        iconUrl: record.icon || "img/nazomenu/drc_img_nazomenu_1.png",
                        hintId: ko.observable(hintType <= 4 || hintType === 6 ? hintType : 0),
                        hintImage: record.hintimg ? "img/nazomenu/hint/" + record.hintimg : "",
                        hintText: row.hintText,
                        hintSvUrl0: ko.observable(),
                        hintSvUrl1: ko.observable(),
                        hintSatelliteMapUrl: ko.observable(),
                        hintMapPoint: record.hintmap ? point.map(Number) : null,
                        panoid: record.panoid, lat: Number(point[0]), lng: Number(point[1]),
                        yaw: Number(record.yaw), fallback: record.fallback, scene: Number(record.scene || 0)
                    };
                });
                view.data.data(entries);
                rows.forEach(function (row, index) {
                    var record = row.record;
                    if (Number(record.hintid) !== 4) return;
                    var entry = entries[index];
                    var preview = window.WSU_ORIGINAL.preview;
                    if (typeof preview !== "function") return;
                    preview({
                        panoidsv: entry.panoid, latsv: entry.lat, lngsv: entry.lng,
                        yawsv: Number(record.t1yaw), pitch: Number(record.t1pitch),
                        width: 220, height: 170, preferViewAngle: true,
                        fallbackCacheKey: "Traveler-" + ("0" + record.num).slice(-2)
                    }, function (source) {
                        if (source) entry.hintSvUrl0(source);
                    });
                });
                view.data.marker(entries.filter(function (entry) {
                    return entry.isChecked();
                }).map(function (entry) {
                    function northing(latitude) {
                        var sin = Math.sin(Math.max(-60, Math.min(85, latitude)) * Math.PI / 180);
                        return -1024 * Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
                    }
                    var longitude = ((entry.lng - center.lng + 180) % 360 + 360) % 360 - 180;
                    return {num: entry.num, visible: true, left: (640 + longitude * 1024 / 360) + "px",
                        top: (360 + northing(entry.lat) - northing(center.lat)) + "px"};
                }));
                view._maxScrollTop = -Math.max(0, rows.length * 286 - 110);
        }
        this.init = function () {
            view._initTouchScroll();
            view._dispatchReadyEvent();
            acknowledgeDiscovery();
        };
    }
    gm.views.RecordsViewModel = RecordsViewModel;
    return RecordsViewModel;
});
