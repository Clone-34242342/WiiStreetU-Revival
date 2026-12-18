const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
for(const level of [1,2,3,4,5]){
const src=fs.readFileSync(process.argv[2],'utf8');
const start=src.indexOf('var detailRetries='),end=src.indexOf('function arrivalZoom',start);
const guard=src.indexOf('if(e.tileList.zoomLevel>=1');
assert(start>0&&end>start&&guard>0);
const callbacks=new Map(),shown={panoId:'abc',zoomLevel:level-1,parent:{}},settings={refiningPanorama:'abc',sharpenPanoramaDetail:level};
let n=0,loads=0;
const ctx={window:{WSU_ORIGINAL:settings},_self:{_displayedTileList:shown,_currentPanoId:'abc',_processingPanoId:'abc',
 traceBalancePanorama(){},_svPrecache:{loadMoreTileList(s,z){assert.equal(s,shown.parent);assert.equal(z,level);loads++}}},
 setTimeout(fn,delay){callbacks.set(++n,{fn,delay});return n},clearTimeout(id){callbacks.delete(id)}};
vm.runInNewContext(src.slice(start,src.indexOf('\n}',src.indexOf('detailRetryTimer=timer;',start))+2)+
 '\nfunction fail(shown,e){'+src.slice(guard,src.indexOf('refinementCeiling=',guard))+'return "fallback"}',ctx);
function fail(){return ctx.fail(shown,{tileList:{zoomLevel:level}})}
fail();fail();assert.equal(n,1);assert.equal(callbacks.get(n).delay,750);callbacks.get(n).fn();assert.equal(loads,1);
fail();assert.equal(callbacks.get(n).delay,2500);callbacks.get(n).fn();assert.equal(loads,2);
assert.equal(fail(),'fallback');
ctx.resetDetailRetry();fail();let stale=callbacks.get(n).fn;ctx.resetDetailRetry();stale();assert.equal(loads,2);
fail();settings.sharpenPanoramaDetail=level-1;callbacks.get(n).fn();assert.equal(loads,2);
assert.equal(settings.refiningPanorama,null);
console.log('PASS: two bounded retries, deduplication, fallback, move cancellation and setting change');
}
