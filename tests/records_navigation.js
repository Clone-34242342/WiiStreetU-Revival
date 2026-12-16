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
const window = { WSU_ORIGINAL: { meta(query, callback) { requests.push({ query, callback }); } } };
const ko = { bindingHandlers: {}, observable, observableArray: observable, computed: callback => callback };
function ViewModelBase() {
    this._totalScrollAmount = 0;
    this._dispatchSoundEvent2 = () => {};
    this._goToSv2 = ({ panoId, lat, lng, yaw }) => trips.push([panoId, lat, lng, yaw]);
}

const gm = { views: {} };
const source = process.argv[2] || join(__dirname, "../payload/RecordsViewModel.js");
runInNewContext(readFileSync(source, "utf8"), {
    window, gm, define: (dependencies, factory) => factory(ko, ViewModelBase, {})
});

const view = new gm.views.RecordsViewModel();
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
