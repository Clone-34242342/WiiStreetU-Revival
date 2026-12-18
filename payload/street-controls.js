// Shared by the map on the GamePad and Street View on the TV.
(function (w) {
    function current() { return w.WSU_ORIGINAL && w.WSU_ORIGINAL.originalMenus === false; }
    var state;
    function bind(vm, ko) {
        if (!state) {
            var enabled = ko.observable(false), remaining = ko.observable(5), deck = [];
            function reset() { enabled(false); remaining(5); deck = []; }
            state = {
                enabled: enabled, remaining: remaining, reset: reset,
                toggle: function () {
                    if (enabled()) { reset(); return; }
                    deck = (w.WSU_SLIDESHOW_SPOTS || []).slice();
                    for (var i = deck.length - 1; i > 0; --i) {
                        var j = Math.floor(Math.random() * (i + 1));
                        var temp = deck[i]; deck[i] = deck[j]; deck[j] = temp;
                    }
                    enabled(deck.length > 0);
                },
                moved: function (view) {
                    if (current() && enabled() && view._isTrainingMode) remaining(remaining()-1);
                },
                step: function (view) {
                    if (!current() || !enabled() || !view._isTrainingMode) return false;
                    if (remaining() > 1) {
                        return false;
                    } else {
                        var spot = deck.shift();
                        deck.push(spot);
                        remaining(5);
                        view._alignYawDegValue = spot.yawsv;
                        view.goToByPanoIdAndLatLng(spot.panoidsv,
                            new google.maps.LatLng(spot.latsv, spot.lngsv), 100);
                    }
                    view._jogResult -= 100;
                    view._cachedPanoListIndex = 0;
                    for (var k=0; k<view._cachedPanoList.length; k++) view._cachedPanoList[k]="";
                    return true;
                }
            };
        }
        vm.recoveredWalk = state;
        vm.usesLaterStreetControls = current;
        vm.toggleWalk = function () {
            if (!current() || !vm.isTrainingMode() || vm.isActiveTrainingMap()) return;
            state.toggle();
            vm._dispatchSoundEvent2("switch");
        };
    }
    // Inverse of the later GamePad template's rotated 500 x 120 touch area.
    function hit(view, x, y) {
        if (!current() || view._isTrainingMode || view._uiFlag || view._xFlag ||
                view._cameraMode || !view.views.gp.visible() || x<0 || x>=854 || y<0 || y>=480 ||
                (y<96 && (x<94 || x>=760)) || (x>=785 && y>=210 && y<270)) return -1;
        var model=view._model, arrow=model.getFrontArrow();
        if (!arrow) return -1;
        var camera=model.getLookAt(), h=model.getFov()/300;
        if (!camera || !(h>0)) return -1;
        var roll=(camera.roll||0)*2*Math.PI, c=Math.cos(roll), s=Math.sin(roll);
        var delta=camera.yaw+arrow.yaw/360;
        var u=(delta-Math.round(delta))/(h*(1+Math.abs(c)*7/18));
        var v=(camera.pitch-0.002)/(h*(1+Math.abs(s)*7/18));
        var dx=x-427*(1+c*u+s*v), dy=y-240*(1+c*v-s*u);
        var localY=s*dx+c*dy;
        return Math.abs(c*dx-s*dy)<=250 && localY>=0 && localY<120 ? arrow.index : -1;
    }
    w.WSU_STREET_CONTROLS={bind:bind, hit:hit};
}(window));
