const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const dir = __dirname + "/../payload/";
const src = fs.readFileSync(dir+"streetview-direct.js","utf8");
for (const mode of ["ok","missing","small","timeout"]) {
    const requests = [];
    let count = 0;
    const context = {
        request(type,key,done) { requests.push(key); done(null); },
        Image: class {
            set src(path) {
                assert(fs.existsSync(dir+path));
                this.width = this.height = 256;
                if (path.endsWith("/1-2.jpg")) {
                    if (mode==="missing") return this.onerror();
                    if (mode==="small") this.width=1;
                    if (mode==="timeout") context.timer();
                }
                this.onload();
            }
        },
        setTimeout(fn) { context.timer=fn; }, clearTimeout() {}
    };
    vm.runInNewContext(src.slice(src.indexOf("var mapCache ="),src.indexOf("global.WSU_ORIGINAL.roadTile =")),context);
    for(let x=0;x<4;x++) for(let y=0;y<4;y++)
        context.mapImage("e/2/"+x+"/"+y,()=>count++);
    assert.equal(count,16);
    assert.deepEqual(requests,mode==="ok"?[]:["e/2/1/2"]);
    context.mapImage("e/3/1/2",()=>{});
    assert.equal(requests.at(-1),"e/3/1/2");
    console.log("PASS",mode);
}
