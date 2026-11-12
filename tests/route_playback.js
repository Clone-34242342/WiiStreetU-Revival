const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let now = 0;
let nextTimer = 0;
const timers = new Map();
const lookups = [];
const visits = [];
const prefetched = [];
const status = {
    getAttribute(name) { return name.slice(5); },
    textContent: ''
};
const window = { WSU_ORIGINAL: {
    routePanorama(point, radius, callback) { lookups.push({point, radius, callback}); }
} };
const context = {
    window,
    google: {maps: {LatLng: function (lat, lng) { this.lat = lat; this.lng = lng; }}},
    Date: {now: () => now},
    setTimeout(fn, delay) {
        const id = ++nextTimer;
        timers.set(id, {at: now + delay, fn});
        return id;
    },
    clearTimeout(id) { timers.delete(id); }
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../payload/route-playback.js'), 'utf8'), context);

function advance(ms) {
    const end = now + ms;
    while (timers.size) {
        const [id, timer] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (timer.at > end) break;
        timers.delete(id);
        now = timer.at;
        timer.fn();
    }
    now = end;
}

function respond(panoId, offset = 0) {
    const {point, callback} = lookups.shift();
    callback(panoId ? {lat: point.lat + offset, lng: point.lng, panoId} : null);
}

let moving = false;
let uiHidden = false;
const settings = {ROUTE_MODE_SEARCH_RADIUS: 30, ROUTE_MODE_SEARCH_RADIUS_FIRST: 26,
    ROUTE_MODE_SEARCH_RADIUS_LAST: 28, ROUTE_MODE_WAIT: 1000};
const menu = {routeSettings: settings, routeStart: spot => visits.push(spot.panoId)};
const tv = [];
const view = {
    _enumUiFlag: {ROUTE: 4096},
    _enumXFlag: {SV_MOVING: 1},
    _setUiFlag() { uiHidden = true; },
    _removeUiFlag() { uiHidden = false; },
    _isSetXFlag() { return moving; },
    getElement() {
        return {classList: {add() {}, remove() {}}, querySelector: () => status};
    },
    requestReplaceView(data, event, id, display) { tv.push([id, display]); },
    isDisplaySv() {},
    prefetchRoutePanorama(spot) { prefetched.push(spot.panoId); },
    goToRoutePanorama(spot, heading) {
        assert.equal(heading, 0);
        visits.push(spot.panoId);
    }
};
const route = window.WSU_ROUTE_PLAYBACK;
const pathToPlay = {path: [{lat: 37.7, lng: -122.4}, {lat: 37.702, lng: -122.4}]};
let started;
route.start(pathToPlay, menu, found => { started = found; });
assert.equal(lookups[0].radius, 26);
respond(null);
advance(0);
respond('first');
assert.equal(started, true);
assert.deepEqual(visits, ['first']);
route.show(view, 'gp');
advance(0);
assert.deepEqual(tv, []);
assert.equal(uiHidden, true);
route.displayed(view);
assert.equal(lookups[0].radius, 30);
respond('first');
advance(0);
respond('off-route', 0.01);
advance(0);
respond('second');
assert.deepEqual(prefetched, ['second']);
advance(1000);
route.cached(view, 'unrelated');
assert.deepEqual(visits, ['first']);
route.toggle();
route.cached(view, 'second');
advance(3000);
assert.equal(status.textContent, 'paused');
assert.deepEqual(visits, ['first']);
moving = true;
route.toggle();
advance(400);
assert.deepEqual(visits, ['first']);
moving = false;
advance(200);
assert.deepEqual(visits, ['first', 'second']);
route.displayed(view);
route.stop();
assert.deepEqual(tv, []);
assert.equal(uiHidden, false);
respond('stale');
advance(2000);
assert.deepEqual(visits, ['first', 'second']);

route.start(pathToPlay, menu, () => {});
respond('start-fallback');
route.show(view, 'gp');
route.displayed(view);
respond('prefetch-fallback');
advance(1800);
assert.equal(visits.at(-1), 'start-fallback');
advance(200);
assert.equal(visits.at(-1), 'prefetch-fallback');
route.stop();
route.cached(view, 'prefetch-fallback');

// A route selected through the restored menus holds the first panorama
// while both screens show the starting location.
const introEvents = [];
const routeButton = {};
const summaryPanel = {
    style: {},
    querySelector(selector) {
        return selector === '.route-play-button' ? routeButton : {style: {}};
    },
    querySelectorAll(selector) {
        return selector.includes('img') ? [
            {removeAttribute() {}}, {removeAttribute() {}}
        ] : [{}, {}];
    }
};
window.document = {querySelector: () => null};
window.WSU_ORIGINAL.preview = () => {};
view.getElement = () => ({
    classList: {add() {}, remove() {}},
    querySelector: selector => selector === '.wsu-route-summary' ? summaryPanel : null
});
view._dispatchSoundEvent = view._dispatchSoundEvent2 = () => {};
view.imageDate = () => '2014';
view.elevation = () => 15;
view.telop = data => introEvents.push(data.description);
view._dispatchDialogEvent = name => introEvents.push(name);
view._hideTelop = () => introEvents.push('cleared');
route.start({...pathToPlay, presentSummary:true, meters:222,
    stops:[{name:'Start of route'}, {name:'End of route'}]}, menu, () => {});
respond('intro-start');
route.show(view, 'gp');
route.displayed(view);
respond(null); // Destination thumbnail lookup.
respond('intro-next');
route.cached(view, 'intro-next');
routeButton.onclick();
assert.deepEqual(introEvents, ['Start of route', 'telop']);
advance(2599);
assert.equal(visits.at(-1), 'intro-start');
advance(1);
assert.deepEqual(introEvents, ['Start of route', 'telop', 'hide_telop', 'cleared']);
advance(1000);
assert.equal(visits.at(-1), 'intro-next');
route.stop();

const crossed = route.sample([{lat: 0, lng: 179.999}, {lat: 0, lng: -179.999}], 30);
assert.ok(crossed.length > 2);
assert.ok(crossed.every(point => Math.abs(point.lng) > 179.99));
assert.equal(route.sample([{lat: 0, lng: 0}, {lat: 10, lng: 10}], 30).length, 120);
console.log('PASS: route sampling, coverage gaps, duplicate and off-route panoramas, pause, bounded prefetch, TV map preservation and stale lookup cancellation');
