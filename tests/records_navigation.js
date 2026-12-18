"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

function observable(value) {
    return function (next) {
        if (arguments.length) value = next;
        return value;
    };
}

const requests = [];
const trips = [];
const previews = [];
const catalog = { records: [
    { num: 17, latlng: "48.872278, 2.29528", hintid: "4", panoid: "photo", t1yaw: "0", t1pitch: "5" },
    { num: 25, latlng: "37.801934,-122.418669", hintid: "6", panoid: "map", hintmap: "37.801934,-122.418669" }
] };
const window = { WSU_ORIGINAL: {
    meta(query, callback) { requests.push({ query, callback }); },
    preview(options, callback) { previews.push(options); callback("preview.jpg"); }
} };
const storage = { load: () => "{}", getOdometer: () => 0 };
const ko = { bindingHandlers: {}, observable, observableArray: observable, computed: callback => callback };
function ViewModelBase() {
    this._totalScrollAmount = 0;
    this._setScrollTop = top => this._onScroll(top);
    this._dispatchSoundEvent2 = () => {};
    this._goToSv2 = ({ panoId, lat, lng, yaw }) => trips.push([panoId, lat, lng, yaw]);
}

let receiveMii;
let miiRequests = 0;
function UserModel() {
    this.addEventListener = (type, callback) => { receiveMii = callback; };
    this.removeEventListener = (type, callback) => { assert.equal(callback, receiveMii); receiveMii = null; };
    this.getMii = (...args) => { assert.deepEqual(args, [1, 80, 80]); miiRequests++; };
}
UserModel.MiiExpression = { NORMAL: 1 };
const gm = { views: {} };
const source = process.argv[2] || join(__dirname, "../payload/RecordsViewModel.js");
runInNewContext(readFileSync(source, "utf8"), {
    window, gm, define: (dependencies, factory) => factory(ko, ViewModelBase, { getInstance: () => storage }, UserModel)
});

const view = new gm.views.RecordsViewModel();
const music = [];
view._dispatchSoundEvent2 = (id,bgm) => { if(bgm) music.push(id); };
view._onShow("gp");
const original = { isChecked: () => true, panoid: "original", lat: 1, lng: 2, yaw: 90 };
const alternate = { ...original, fallback: { panoid: "alternate", yaw: 135 } };
view.onClickItem(alternate);
view.onClickItem({ ...original, panoid: "newer" });
requests.shift().callback({ Location: { panoId: "alternate", lat: 3, lng: 4 } });
assert.deepEqual(trips.splice(0), [["newer", 1, 2, 90]]);

view.onClickItem(alternate);
const request = requests.shift();
assert.equal(request.query, "?panoid=original");
request.callback({ Location: { panoId: "alternate", lat: 3, lng: 4 } });
assert.deepEqual(trips.splice(0), [["alternate", 3, 4, 135]]);

view.onClickItem(alternate);
requests.shift().callback({ Location: { panoId: "unrelated", lat: 3, lng: 4 } });
assert.deepEqual(trips.splice(0), [["original", 1, 2, 90]]);

view.onClickItem(alternate);
view._onHide("gp");
requests.shift().callback({ Location: { panoId: "alternate", lat: 3, lng: 4 } });
assert.deepEqual(trips, []);
console.log("PASS: Records destination selection, alternate pose, and stale lookup cancellation");


window.WSU_RECORDS_CATALOG = catalog;
let anytime = false;
window.WSU_RECORDS = {
    timedTravelersAnytime: () => anytime,
    setTimedTravelersAnytime: (store, enabled) => {
        assert.equal(store, storage);
        anytime = enabled;
        return anytime;
    },
    localizedLabels: () => ({"710": "【user_name】's Records"}),
    read: () => catalog.records.map(record => ({ record, completed: false })),
    acknowledge: () => {}
};
view._onShow("gp");
const [photo, map] = view.data.data();
assert.equal(photo.hintId(), 4);
assert.equal(photo.hintSvUrl0(), "preview.jpg");
assert.equal(previews.length, 1);
assert.equal(previews[0].yawsv, 0);
assert.equal(previews[0].pitch, 5);
assert.equal(previews[0].fallbackCacheKey, "Traveler-17");
assert.equal(map.hintId(), 6);
assert.deepEqual(Array.from(map.hintMapPoint), [37.801934, -122.418669]);
console.log("PASS: Records presents the recovered photo and map clue coordinates");
assert.equal(view.timedTravelersAnytime(), false);
view.toggleTimedTravelersAnytime();
assert.equal(view.timedTravelersAnytime(), true);
view._onHide("gp");
view._onShow("gp");
assert.equal(view.timedTravelersAnytime(), true);
view.toggleTimedTravelersAnytime();
assert.equal(view.timedTravelersAnytime(), false);
console.log("PASS: Records toggles the anytime setting and restores the saved value on reopen");
const portrait = {};
assert.equal(view.miiIcon(), null);
assert.equal(view.miiname(), "Records");
receiveMii({ icon: portrait, name: "Alex" });
assert.equal(view.miiname(), "Alex's Records");
assert.equal(view.miiIcon(), portrait);
assert.equal(miiRequests, 1);
view._onDestroy();
assert.equal(receiveMii, null);
console.log("PASS: Records requests, displays, and releases the active Mii portrait");

let fromTitle = true;
view.getElement = () => ({ownerDocument:{querySelector:()=>({
    getAttribute:()=>fromTitle?"title":null, removeAttribute:()=>{fromTitle=false;}
})}});
view.requestReplaceView = id => assert.equal(id,"#calibration-drc-view");
view.requestHideView = display => assert.equal(display,undefined);
assert.equal(music[0],"treasure-record");
view.onClickClose();
assert.equal(music.pop(),"init");
view.onClickClose();
assert.equal(music.pop(),"main");
console.log("PASS Records music and both return paths");
const cards=Array.from({length:28},()=>({visible:observable(false)}));
view.data.data(cards);
view._onScroll(110-28*286);
assert.deepEqual(cards.map((r,i)=>r.visible()?i+1:null).filter(Boolean),[27,28]);
assert.equal(view.tops(),-352);
view.goToPageTop();
assert.equal(view.tops(),110);
assert.equal(cards[0].visible(),true);
console.log("PASS Records scroll through card 28 and return to top");
