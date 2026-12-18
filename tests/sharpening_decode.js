const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const prepare = fs.readFileSync(path.join(__dirname, "../prepare.py"), "utf8");
function patchStartingWith(prefix) {
    const start = prepare.indexOf(prefix, prepare.indexOf("def install_panorama_detail_settings("));
    assert.notEqual(start, -1);
    return prepare.slice(start, prepare.indexOf("'''", start));
}

const startEarly = patchStartingWith("var earlyDetail=null;");
const tilesReady = patchStartingWith("if(tileList===earlyDetail){");
const decoded = patchStartingWith('if(e.tag==="prewarm"||!e.tileList.isLoaded)return;');

function exercise({reject = false, completeEarly = false, cancel = false} = {}) {
    const tiles = [{}, {}];
    const tileList = {panoId: "test", zoomLevel: 3, tiles, tileCount: 2, cachedCount: 0, isLoaded: false};
    const state = {renders: 0, batches: 0};
    const renderer = {
        releaseTileList(list) {
            for (const tile of list.tiles) {
                tile.isCached = false;
                tile._wsuDecodeQueued = false;
            }
            list.cachedCount = 0;
        },
        addImageToCache(tile) {
            if (reject && tile === tiles[0]) return;
            tile._wsuDecodeQueued = true;
        },
    };
    const model = {_renderer: renderer, _processingPanoId: "test"};
    const context = vm.createContext({
        _self: model,
        window: {WSU_ORIGINAL: {refiningPanorama: "test"}},
        tileList,
        state,
    });
    vm.runInContext(startEarly.replace("this._onProgressPrecache", "_self._onProgressPrecache") + `
        _self._onLoadPrecache=function(){ ${tilesReady} state.batches++; };
        _self._onDecompressedTileList=function(e){ ${decoded} state.renders++; };
    `, context);
    for (const tile of tiles) model._onProgressPrecache({tileList, tile});
    if (cancel) {
        vm.runInContext("discardEarlyDetail()", context);
        assert.equal(tiles.some(tile => tile._wsuDecodeQueued), false);
        assert.equal(tileList.cachedCount, 0);
        return;
    }
    if (completeEarly) {
        tileList.cachedCount = 2;
        model._onDecompressedTileList({tileList});
        assert.equal(state.renders, 0);
    }
    tileList.isLoaded = true;
    model._onLoadPrecache();
    assert.equal(state.batches, reject ? 1 : 0);
    assert.equal(state.renders, completeEarly ? 1 : 0);
    if (reject) assert.equal(tiles.some(tile => tile._wsuDecodeQueued), false);
}

exercise();
exercise({completeEarly: true});
exercise({reject: true});
exercise({cancel: true});
console.log("PASS: early sharpening completion, batch fallback, and cancellation");
