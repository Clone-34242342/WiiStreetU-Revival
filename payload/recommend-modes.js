// Inside RecommendViewModel. The recovered templates share the stock scroll
// controller, but the second tab has one route (two previews) per row.
this.mode = ko.observable(0);
this.dialogText = ko.observable(null);
this.routes = ko.observableArray([]);
this.routeMarkers = ko.observableArray([]);
this.routeTop = ko.observable(0);
this.onClickClose = this.returnToPauseMenu;
this.onClickSpotItem = function (item, event) { _self.onClickItem(item, event); };
this.onClickRouteItem = function (item) {
    if (_self._totalScrollAmount > 16 || !_self.mode()) return;
    _self._dispatchSoundEvent2("decide");
    window.WSU_ROUTE_SEARCH.recommend(item.entry);
    _self.returnToPauseMenu();
};
function setupRoutes() {
    var markers = [];
    var cards = (window.WSU_RECOMMENDED_ROUTES || []).map(function (route, index) {
        var data = route.source;
        var pos = _self._model._getMarkerPosition(route.stops[0].lat, route.stops[0].lng);
        var labels = route.labels[LocalizationHandler.getInstance().getLanguageName()];
        var item = {entry:route, name:labels ? labels.text : route.name, num:index+1,
            visible:ko.observable(false), t1_preview:ko.observable(null), t2_preview:ko.observable(null),
            t1_copyright:"", t2_copyright:""};
        markers.push({num:item.num, name:item.name, up:Number(data.balloon)!==1,
            left:pos.x+"px", top:pos.y+"px", visible:ko.observable(false), preview:item.t1_preview});
        return item;
    });
    _self.routes(cards);
    _self.routeMarkers(markers);
}
function routePreview(card, key) {
    var preview = card[key+"_preview"], data = card.entry.source;
    if (preview() || preview.pending) return;
    var coords = data[key+"_latlng"].split(",");
    preview.pending = true;
    window.WSU_ORIGINAL.preview({panoidsv:"", latsv:+coords[0], lngsv:+coords[1],
        yawsv:+data[key+"_yaw"], pitch:+data[key+"_pitch"], radius:100}, function (src) {
        preview.pending = false;
        if (src) preview(src);
    });
}
function scrollRoutes(top) {
    var y = -top - _self._marginTop, cards = _self.routes();
    var first = Math.max(0, Math.floor(y / 220));
    var middle = Math.max(0, Math.min(cards.length-1, Math.floor((y+240)/220)));
    _self.routeTop(first*220-y);
    cards.forEach(function (card, i) {
        var visible = i >= first && i*220 < y+480;
        card.visible(visible);
        _self.routeMarkers()[i].visible(i===middle);
        if (visible) {
            routePreview(card,"t1");
            routePreview(card,"t2");
        }
    });
}
this.onClickChangeMode = function (_, event) {
    event.stopPropagation();
    var mode = Number(event.target.getAttribute("data-mode"));
    if (_self.mode() === mode) return;
    _self._dispatchSoundEvent2("switch");
    if (mode) setupRoutes();
    _self.mode(mode);
    _self._maxScrollTop = Math.min(0,195-220*(mode ? _self.routes().length : Math.ceil(_self.spot().length/3)));
    _self._setScrollTop(0);
};
