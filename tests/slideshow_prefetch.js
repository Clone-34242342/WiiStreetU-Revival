// Run against the generated js/gm/models/SvModel.js.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(process.argv[2], "utf8");
const code = source.slice(source.indexOf("var slideWarm=null"), source.indexOf("this.cachePanorama=function"));

function exercise(detail, cancelAt, busyUntil) {
    let now = 0;
    let timer;
    let queued = 0;
    let requested;
    const target = {
        tileCount: 28,
        tiles: Array.from({length: 28}, () => ({})),
        get isLoaded() { return now >= 8500; }
    };
    const sphere = {tileLists: {1: {isLoaded: true}}};
    const model = {
        _displayedTileList: {panoId: "current", zoomLevel: detail - 1, parent: {}},
        _processingPanoId: "current",
        _svPrecache: {
            getSphere() { return sphere; },
            loadMoreTileList(scene, level) {
                requested = level;
                scene.tileLists[level] = target;
            }
        },
        _renderer: {
            releaseTileList() {},
            hasPendingTileDecode() { return now < busyUntil; },
            addImageToCache(tile, tag) {
                assert.equal(tag, "prewarm");
                assert.ok(now >= busyUntil);
                tile.isCached = true;
                target.cachedCount = ++queued;
            }
        },
        _checkMetaFormat() { return true; },
        traceBalancePanorama() {},
        _downloadPanoramaDataByJSON(data, base) { assert.equal(base, 1); }
    };
    const context = {
        _self: model,
        window: {WSU_ORIGINAL: {
            initialPanoramaDetail: 2,
            sharpenPanoramaDetail: detail,
            meta(query, callback) { callback({Location: {panoId: "next"}}); }
        }},
        supportedDetail: (data, level) => level,
        offlinePanorama: () => false,
        refinementCeiling: 5,
        Date: {now: () => now},
        setTimeout(callback, delay) { timer = {callback, delay}; return timer; },
        clearTimeout(handle) { if (handle === timer) timer = null; }
    };
    vm.runInNewContext(code, context);
    const spot = {};
    assert.equal(context.prefetchSlideshowPanorama(spot), false);
    model._displayedTileList.zoomLevel = detail;
    assert.equal(context.prefetchSlideshowPanorama(spot), true);
    while (timer) {
        const {callback, delay} = timer;
        timer = null;
        now += delay;
        assert.ok(now <= 21000);
        callback();
        if (now === cancelAt) context.stopSlideshowPrefetch();
    }
    assert.equal(requested, detail);
    return queued;
}

assert.equal(exercise(3, null, 0), 28);
assert.equal(exercise(2, null, 9500), 28);
assert.equal(exercise(3, 9000, 0), 5);
assert.equal(exercise(3, null, Infinity), 0);
console.log("PASS: foreground priority, detail ceiling, slow download, cancellation and busy decoder");
