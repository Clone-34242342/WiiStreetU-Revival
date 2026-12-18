// Run with a prepared js/gm/util/PlaceName.js.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
let PlaceName;
const context = {
    gm: {util: {}},
    namespace() {},
    google: {maps: {Geocoder: function () {}, ElevationService: function () {}}},
    define(deps, factory) { PlaceName = factory(function () {}); }
};
vm.runInNewContext(fs.readFileSync(process.argv[2], "utf8"), context);
const loader = new PlaceName();
let lookups = 0;
loader._geocode = () => { lookups++; };
function lookup(country, region, description) {
    return loader._checkMetaInfo({
        Location: {country, region, description, panoId: "current", lat: 1, lng: 2},
        Projection: {}, Data: {}
    });
}
assert.equal(lookup("", "", "Shibuya").description, "Shibuya");
assert.equal(lookup("", "Tokyo", "").region, "Tokyo");
assert.equal(lookup("Japan", "", "").country, "Japan");
assert.equal(lookup("Japan", "Tokyo", "Shibuya").description, "Shibuya");
assert.equal(loader._getPlaceName("", "", "Shibuya", false), "Shibuya");
assert.equal(lookups, 0);
assert.equal(lookup(null, "", " "), null);
assert.equal(lookups, 1);
console.log("PASS: partial and full labels retained, blank metadata uses fallback");
