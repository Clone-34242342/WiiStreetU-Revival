const fs=require('fs'), assert=require('assert/strict'),vm=require('vm');
for(const level of [1,2,3,4,5]){
const code=fs.readFileSync(process.argv[2],'utf8');
const begin=code.indexOf('var earlyDetail=null;');
const end=code.indexOf('_self._renderer.addImageToCache(e.tile);',begin);
assert(begin>=0 && end>begin);
const actions=[], sphere={},state={refiningPanorama:'a'};
const renderer={enableSphere:(n,on)=>{assert.equal(n,level);actions.push(on?'show':'hide')},releaseTileList:()=>actions.push('release'),setTile:()=>actions.push('tile')};
const model={_currentPanoId:'a',_processingPanoId:'a',_renderer:renderer,
 _displayedTileList:{zoomLevel:level-1,parent:sphere,panoId:'a'},traceBalancePanorama:()=>{}};
const ctx=vm.createContext({_self:model,window:{WSU_ORIGINAL:state}});
vm.runInContext(code.slice(begin,end)+'};',ctx);
function setup(){
 const list={zoomLevel:level,parent:sphere,panoId:'a',tiles:[]};
 const tile={parent:list,isCached:true,image:{}};
 list.tiles.push(tile);
 ctx._onProgressPrecache({tileList:list,tile});
 return [renderer.progressiveTile,tile];
}
const [callback,tile]=setup();
actions.length=0;
callback({...tile});
state.walkingDestination='b';callback(tile);state.walkingDestination=null;
model._displayedTileList.parent={};callback(tile);model._displayedTileList.parent=sphere;
assert.deepEqual(actions,[]);
callback(tile);ctx.discardEarlyDetail();callback(tile);
assert.deepEqual(actions,['tile','show','hide','release']);
assert.equal(renderer.progressiveTile,null);
const [retry,retryTile]=setup();
actions.length=0;
callback(tile);retry(tile);retry(retryTile);
assert.deepEqual(actions,['tile','show']);
console.log('PASS: stale callbacks, movement, fallback before release, same-location retry');
actions.length=0;
ctx.holdWalkDetail();
state.walkingDestination='b';
retry(retryTile);
ctx.discardEarlyDetail();
assert.deepEqual(actions,[]);
assert.equal(ctx.walkingDetail,retryTile.parent);
assert.equal(renderer.progressiveTile,null);
ctx.retireWalkDetail();ctx.retireWalkDetail();
assert.deepEqual(actions,['release']);
state.walkingDestination=null;
const [step,t]=setup();step(t);ctx.holdWalkDetail();
ctx._onProgressPrecache({tileList:t.parent,tile:t});
actions.length=0;
ctx.retireWalkDetail();
assert.deepEqual(actions,[]);
console.log('PASS: walking retains the outgoing layer, drops late callbacks and releases once after transition');
}
