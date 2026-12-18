"use strict";
const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const source = fs.readFileSync(__dirname + "/../payload/streetview-direct.js","utf8");
function check(road, satellite, type, z, failures, expected) {
    const requests = [], api = {};
    const context = {
        global:{WSU_ORIGINAL:api},
        readSetting:k => k==="google-road"?road:satellite,
        mapImage(key, cb) {
            requests.push(key);
            cb(requests.length<=failures?null:{src:key});
        }
    };
    const slice=(start,end)=>source.slice(source.indexOf(start), source.indexOf(end,source.indexOf(start)));
    vm.runInNewContext(slice("var googleRoad =", "function pumpMap")+
        slice("global.WSU_ORIGINAL.roadTile =", "function readCoverage")+
        slice("function satelliteSources(", "global.WSU_ORIGINAL.map ="),context);
    const tile = api[type+"Tile"];
    tile(z,3,3,()=>assert.fail("cancelled"),()=>false);
    tile(z,3,3,data=>{
        assert.ok(data.credit);
        assert.equal(data.src,expected.at(-1));
    },()=>true);
    assert.deepEqual(requests,expected);
}
check("on","off","road",19,0,["r/19/3/3"]);
check("off","on","road",21,0,["o/19/0/0"]);
check("on","off","road",20,1,["r/20/3/3","o/19/1/1"]);
check("off","on","satellite",19,0,["s/19/3/3"]);
check("on","on","satellite",2,0,["e/2/3/3"]);
check("on","off","satellite",19,0,["e/14/0/0"]);
check(undefined,undefined,"road",19,0,["o/19/3/3"]);
console.log("PASS independent providers, archive, legacy plugin, fallback and cancellation");
