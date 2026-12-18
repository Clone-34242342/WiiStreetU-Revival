"use strict";

const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { runInNewContext } = require("node:vm");

const window = {};
const google = { maps: { LatLng: function (lat, lng) { this.lat = lat; this.lng = lng; } } };
const pending = [];
let simulatedTime;
class RuntimeDate extends Date {
    constructor(...args) {
        super(...(args.length || simulatedTime === undefined ? args : [simulatedTime]));
    }
}
runInNewContext(readFileSync(join(__dirname, "../payload/records.js"), "utf8"), {
    window, google, Date: RuntimeDate, setTimeout(callback, delay) { pending.push({ callback, delay }); }
});
const records = window.WSU_RECORDS;
const markerPosition = (yaw, pitch, roll) => records.visibleEncounter(
    { panoid: "projection", yaw: 90, len: 1000, posY: 0 },
    "projection", { yaw, pitch, roll }, 30, 854, 480);
assert.ok(Math.abs(markerPosition(0.75, 0, 0).x - 427) < 1e-8);
assert.ok(markerPosition(0.8, 0, 0).x > 427);
assert.ok(markerPosition(0.7, 0, 0).x < 427);
assert.ok(markerPosition(0.75, 0.05, 0).y > 240);
assert.ok(markerPosition(0.75, -0.05, 0).y < 240);
assert.ok(markerPosition(0.8, 0, 0.1).y < 240);
const catalog = {
    records: [{ id: "001", panoid: "first" }, { id: "002", panoid: "second" }],
    date_format: "【Month】/【Day】/【Year】 【Hour】:【Minute】"
};
const discoveryDate = new Date(2026, 0, 2, 3, 4);
let saved = '{"002":{"getFlag":"4096","date":"2015/04/15 12:30"}}';
const storage = {
    load(key, fallback) {
        if (key === "wsu-timed-travelers-anytime") return fallback;
        assert.equal(key, "wataru");
        return saved;
    },
    save() {
        throw new Error("Storage is full");
    }
};

assert.equal(records.discover(catalog, storage, "001", "first", discoveryDate), false);
assert.equal(records.read(catalog, storage)[0].completed, false);
assert.equal(records.read(catalog, storage)[1].date, "04/15/2015 12:30");

let writes = 0;
storage.save = (key, value) => {
    assert.equal(key, "wataru");
    saved = value;
    writes++;
};
assert.equal(records.discover(catalog, storage, "001", "second", discoveryDate), false);
assert.equal(records.discover(catalog, storage, "001", "first", discoveryDate), true);
assert.equal(records.discover(catalog, storage, "001", "first", new Date()), false);
assert.equal(writes, 1);
assert.equal(records.read(catalog, storage)[0].date, "01/02/2026 03:04");
assert.equal(records.read(catalog, storage)[1].date, "04/15/2015 12:30");

console.log("PASS: Records preserves progress and dates across write failures, retries and duplicate taps");

{
    const localizedCatalog = { ...catalog, records: [
        {...catalog.records[0], hinttext: "English clue"},
        {...catalog.records[1], cleartext: "English completion", translations: {
            US_French: { hinttext: "Indice", cleartext: "Découvert" },
            US_Spanish: { hinttext: "Pista", cleartext: "Descubierto" }
        }}
    ], labels: {
        US_French: { date_format: "【Day】-【Month】-【Year】 【Hour】:【Minute】" },
        US_Spanish: { date_format: "【Day】/【Month】/【Year】 【Hour】:【Minute】" }
    } };
    let locale = "US_French";
    window.gm = { util: { LocalizationHandler: {
        getInstance: () => ({ getLanguageName: () => locale })
    } } };
    assert.equal(records.read(localizedCatalog, storage)[1].date, "15-04-2015 12:30");
    assert.equal(records.read(localizedCatalog, storage)[1].hintText, "Indice");
    assert.equal(records.read(localizedCatalog, storage)[1].completionText, "Découvert");
    assert.equal(records.read(localizedCatalog, storage)[0].hintText, "English clue");
    locale = "US_Spanish";
    assert.equal(records.read(localizedCatalog, storage)[1].date, "15/04/2015 12:30");
    assert.equal(records.read(localizedCatalog, storage)[1].hintText, "Pista");
    assert.equal(records.read(localizedCatalog, storage)[1].completionText, "Descubierto");
    locale = "US_English";
    assert.equal(records.read(localizedCatalog, storage)[1].date, "04/15/2015 12:30");
    assert.equal(JSON.parse(saved)["002"].date, "2015/04/15 12:30");
    delete window.gm;
    console.log("PASS: North American date formats preserve original saved dates");
}

{
    let legacy = "";
    const legacyStorage = { load: () => legacy, save: (key, value) => { legacy = value; } };
    assert.equal(records.discover(catalog, legacyStorage, "001", "first", discoveryDate), true);
    assert.equal(records.read(catalog, legacyStorage)[0].completed, true);
    legacy = "{truncated";
    assert.equal(records.discover(catalog, legacyStorage, "001", "first", discoveryDate), false);
    assert.equal(legacy, "{truncated");
    console.log("PASS: empty legacy Records can initialize and damaged data is preserved");
}

for (const [range, hour, minute, expected] of [
    ["17:00-23:00", 16, 59, false],
    ["17:00-23:00", 17, 0, true],
    ["17:00-23:00", 23, 0, true],
    ["17:00-23:00", 23, 1, false],
    ["23:00-02:00", 0, 30, true],
    ["23:00-02:00", 12, 0, false]
]) {
    const timed = { records: [{ id: "018", panoid: "timed", active: range }] };
    const timedStorage = { load: () => "{}", save() {} };
    assert.equal(records.discover(timed, timedStorage, "018", "timed",
        new Date(2026, 0, 2, hour, minute)), expected);
}

console.log("PASS: timed Records discoveries follow inclusive local-clock windows");

{
    const values = {};
    const storage = {
        load: (key, fallback) => values[key] || fallback,
        save: (key, value) => { values[key] = value; }
    };
    const catalog = { records: [{ id: "018", panoid: "timed", active: "17:00-23:00" }] };
    const outsideHours = new Date(2026, 0, 2, 12, 0);
    records.prepare(catalog, storage);
    assert.equal(records.discover(catalog, storage, "018", "timed", outsideHours), false);
    assert.equal(records.setTimedTravelersAnytime(storage, true), true);
    records.prepare(catalog, storage);
    assert.equal(records.discover(catalog, storage, "018", "wrong", outsideHours), false);
    assert.equal(records.discover(catalog, storage, "018", "timed", outsideHours), true);
    assert.equal(records.discover(catalog, storage, "018", "timed", outsideHours), false);
    assert.equal(records.setTimedTravelersAnytime(storage, false), false);
    assert.equal(records.read(catalog, storage)[0].completed, true);
    console.log("PASS: optional anytime setting preserves location checks and progress");
}


window.WSU_ORIGINAL = { originalMenus: false };
const encounterCatalog = {
    records: [{ id: "003", panoid: "third", yaw: 0, len: 1000, posY: 0, scaleX: 0.5, scaleY: 0.25, icon: "fixture.png" }]
};
let marker;
const container = {
    ownerDocument: { createElement: () => ({
        style: {}, children: [], getAttribute() {}, setAttribute() {},
        appendChild(node) { this.children.push(node); }
    }) },
    appendChild(node) { marker = node; node.parentNode = this; }
};
let visible = true;
const view = {
    views: { gp: { visible: () => visible } },
    getElement: () => ({ querySelector: () => container }),
    _model: { getLookAt: () => ({ yaw: 0, pitch: 0 }), getFov: () => 45 },
    _dispatchSoundEvent2() {}
};
records.prepare(encounterCatalog, storage);
records.panorama("third");
records.update(view);
assert.equal(marker.style.display, "block");
assert.equal(marker.children[1].children[4].textContent, "Touch!");
assert.equal(marker.children[1].style.display, "block");
assert.ok(Math.abs(parseFloat(marker.style.width) - 24) < 1e-8);
assert.ok(Math.abs(parseFloat(marker.style.height) - 12) < 1e-8);
view._model.getLookAt = () => ({ yaw: 0, pitch: 0, roll: 0.25 });
records.update(view);
assert.equal(marker.children[0].style.webkitTransform, "rotate(-1.5707963267948966rad)");
assert.equal(records.touch(510, 240, storage, view), false);
view._model.getLookAt = () => ({ yaw: 0, pitch: 0 });
visible = false;
assert.equal(records.touch(427, 240, storage, view), false);
visible = true;
view._uiFlag = 1;
assert.equal(records.touch(427, 240, storage, view), false);
view._uiFlag = 0;
assert.equal(records.touch(NaN, 240, storage, view), false);
view._model.getLookAt = () => ({ yaw: 0.5, pitch: 0 });
assert.equal(records.touch(427, 240, storage, view), false);
view._model.getLookAt = () => ({ yaw: 0, pitch: 0 });
assert.equal(writes, 1);
assert.equal(records.touch(465, 240, storage, view), true);
assert.equal(writes, 2);

console.log("PASS: hidden views, active overlays and invalid coordinates reject stale discovery taps");

const fragment = { id: "004-01", link: "004", panoid: "origin",
    yaw: 0, len: 20, posY: 0, scaleX: 0.01, icon: "fixture.png" };
records.prepare({
    records: [{ id: "004", panoid: "destination", latlng: "12,34" }],
    fragments: [fragment]
}, storage);
let transitions = 0;
view.goToByPanoIdAndLatLng = (id, point) => {
    assert.equal(id, "destination");
    assert.equal(point.lat, 12);
    assert.equal(point.lng, 34);
    transitions++;
};
records.panorama("origin");
records.update(view);
window.WSU_ORIGINAL.originalMenus = true;
assert.equal(records.touch(427, 240, storage, view), false);
records.update(view);
assert.equal(marker.style.display, "none");
window.WSU_ORIGINAL.originalMenus = false;
records.update(view);
assert.equal(marker.children[1].style.display, "block");
assert.equal(records.touch(427, 240, storage, view), true);
assert.equal(transitions, 0);
assert.equal(pending[0].delay, 600);
pending.shift().callback();
records.update(view);
assert.equal(records.touch(427, 240, storage, view), false);
assert.equal(transitions, 1);
assert.equal(writes, 2);
records.panorama("other");
records.panorama("origin");
records.update(view);
assert.equal(records.touch(427, 240, storage, view), true);
records.panorama("other");
records.panorama("origin");
pending.shift().callback();
assert.equal(transitions, 1);

console.log("PASS: a linked fragment opens its destination once per visit and leaves Records progress intact");

assert.equal(records.unread(storage), true);
const previousRecords = JSON.parse(saved);
records.acknowledge(storage);
assert.equal(records.unread(storage), false);
assert.deepEqual(JSON.parse(saved), {
    ...previousRecords, head: { ...previousRecords.head, getFlag: 0 }
});
records.acknowledge(storage);
assert.equal(writes, 3);
console.log("PASS: opening Records clears the notice and preserves every discovery");

// Optional inputs exercise the actual prepared catalog against the recovered save.
if (process.argv.length === 4) {
    const recovered = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const prepared = JSON.parse(readFileSync(process.argv[3], "utf8"));
    const app = dirname(dirname(process.argv[3]));
    const sources = [recovered.lab_kun, recovered.nazo_obj];
    const groups = [prepared.records, prepared.fragments];
    let serialized = "{}";
    let saves = 0;
    const disk = {
        load: () => serialized,
        save: (key, value) => {
            assert.equal(key, "wataru");
            serialized = value;
            saves++;
        }
    };
    groups.forEach((entries, group) => {
        const expected = sources[group].filter(row => String(row.flag) !== "1");
        assert.equal(entries.length, group === 0 ? 28 : 8);
        assert.deepEqual(entries.map(row => row.id).sort(), expected.map(row => row.id).sort());
        assert.equal(new Set(entries.map(row => row.id)).size, entries.length);
        entries.forEach(entry => {
            const original = expected.find(row => row.id === entry.id);
            for (const field of ["panoid", "latlng", "yaw", "len", "posY", "active", "link", "chrdata",
                "scaleX", "scaleY", "rotZ", "hintid", "hintimg", "hintmap", "t1yaw", "t1pitch"]) {
                assert.equal(entry[field], original[field], entry.id + " " + field);
            }
            const camera = {
                yaw: -Number(entry.yaw) / 360,
                pitch: Math.atan2(Number(entry.posY), Number(entry.len)) / (2 * Math.PI),
                roll: 0
            };
            const point = records.visibleEncounter(entry, entry.panoid, camera, 30, 854, 480);
            assert.ok(point && Math.abs(point.x - 427) < 0.001 && Math.abs(point.y - 240) < 0.001, entry.id);
            assert.equal(records.visibleEncounter(entry, "__unrelated__", camera, 30, 854, 480), null, entry.id);
            assert.ok(entry.icon && existsSync(join(app, entry.icon)), entry.id + " sprite");
            if (entry.fallback) {
                const fallback = entry.fallback;
                const fallbackCamera = {
                    yaw: -Number(fallback.yaw) / 360,
                    pitch: Math.atan2(Number(entry.posY), Number(fallback.len)) / (2 * Math.PI),
                    roll: 0
                };
                const adjusted = records.visibleEncounter(entry, fallback.panoid, fallbackCamera, 30, 854, 480);
                assert.ok(adjusted && Math.abs(adjusted.x - 427) < 0.001 &&
                    Math.abs(adjusted.y - 240) < 0.001, entry.id + " fallback projection");
                let fallbackSaved = "{}";
                const fallbackDisk = {load: () => fallbackSaved, save: (_, value) => { fallbackSaved = value; }};
                records.prepare(prepared, fallbackDisk);
                records.panorama(fallback.panoid);
                view._model.getLookAt = () => fallbackCamera;
                view._model.getFov = () => 30;
                assert.equal(records.touch(427, 240, fallbackDisk, view), group === 0 || !!entry.link, entry.id + " fallback tap");
                assert.equal(records.touch(427, 240, fallbackDisk, view), false, entry.id + " repeated fallback tap");
            }

            view._model.getLookAt = () => camera;
            view._model.getFov = () => 30;
            records.prepare(prepared, disk);
            records.panorama("test-reset");
            records.panorama(entry.panoid);
            pending.length = 0;
            if (group === 0) {
                const start = /^(\d{1,2}):(\d{2})-/.exec(entry.active || "");
                const time = new Date(2026, 0, 2, start ? Number(start[1]) : 12, start ? Number(start[2]) : 0);
                simulatedTime = time.getTime();
                for (const field of ["hinttext", "cleartext"]) {
                    const message = recovered.hexagon_nazo[original[field]];
                    if (!message) continue;
                    for (const locale of ["US_English", "US_French", "US_Spanish"]) {
                        if (!message[locale]) continue;
                        const actual = locale === "US_English" ? entry[field] : entry.translations[locale][field];
                        assert.equal(actual, message[locale].text.replace(/\\n/g, "\n"), entry.id + " " + field + " " + locale);
                    }
                }
                if (entry.hintimg) {
                    assert.ok(existsSync(join(app, "img/nazomenu/hint", entry.hintimg)), entry.id + " clue image");
                }
                assert.equal(records.touch(427, 240, disk, view), true, entry.id);
                assert.equal(records.touch(427, 240, disk, view), false, entry.id);
                assert.equal(JSON.parse(serialized)[entry.id]?.getFlag, 4096, entry.id);
                assert.equal(marker.children[3].style.display, "block");
                assert.equal(marker.children[3].children[0].textContent,
                    prepared.capture_label.replace("【mystery_number】", entry.num));
                records.panorama("away");
                records.panorama(entry.panoid);
                records.update(view);
                assert.equal(marker.children[3].style.display, "none");
                assert.equal(marker.children[2].style.display, "block");
                assert.equal(marker.children[2].textContent, String(entry.num));
                assert.equal(records.touch(427, 240, disk, view), false);
            } else {
                const destination = prepared.records.find(row => row.id === entry.link);
                let jumps = 0;
                view.goToByPanoIdAndLatLng = (id, coordinates) => {
                    assert.equal(id, destination.panoid, entry.id);
                    assert.deepEqual([coordinates.lat, coordinates.lng], destination.latlng.split(",").map(Number));
                    jumps++;
                };
                assert.equal(records.touch(427, 240, disk, view), !!destination, entry.id);
                assert.equal(records.touch(427, 240, disk, view), false, entry.id);
                for (const task of pending.splice(0)) task.callback();
                assert.equal(jumps, destination ? 1 : 0, entry.id);
            }
            console.log("PASS:", group === 0 ? "Traveler" : "fragment", entry.id);
        });
    });
    assert.equal(saves, 28);
    assert.ok(records.read(prepared, { load: () => serialized }).every(entry => entry.completed));
}

// Discovery with actual dialog roots, independently of any saved game.
{
    const events = [], notices = [];
    const root = {
        ownerDocument: container.ownerDocument, querySelector: () => container,
        appendChild(n) { notices.push(n); n.parentNode = this; },
        removeChild(n) { notices.splice(notices.indexOf(n), 1); }
    };
    const v = {...view, getElement: key => key === "gp" ? root : null,
        _model: {getLookAt: () => ({yaw:0,pitch:0}), getFov: () => 45},
        _dispatchSoundEvent2: e => events.push(e),
        _enumXFlag:{NO_SV:1}, _enumUiFlag:{NO_SV:1},
        _setXFlag(){this._xFlag=1;}, _removeXFlag(){this._xFlag=0;},
        _setUiFlag(){this._uiFlag=1;}, _removeUiFlag(){this._uiFlag=0;}
    };
    let data = "{}";
    const disk = {load:(k,d)=>k==="wataru"?data:d, save:(k,x)=>{data=x;}};
    pending.length=0;
    records.prepare({...encounterCatalog, "742":"Stamp message"},disk);
    records.panorama("third");
    records.update(v);
    const start=parseFloat(marker.style.top);
    for(let i=0;i<60;i++) records.update(v);
    assert.ok(parseFloat(marker.style.top)>start);
    assert.equal(records.touch(427,240,disk,v),true);
    assert.deepEqual(events,["treasure-announce","treasure-get"]);
    assert.equal(pending[0].delay,2000);
    pending.shift().callback();
    assert.equal(notices[0].children[0].textContent,"Stamp message");
    assert.equal(pending[0].delay,3000);
    records.panorama("away");
    assert.equal(notices.length,0);
    assert.equal(v._xFlag|v._uiFlag,0);
    pending.shift().callback();
    console.log("PASS: bob, one announcement, discovery jingle, stamp timing and departure cleanup");
}
