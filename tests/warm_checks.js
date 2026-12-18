const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(process.argv[2],'utf8');
const a=source.indexOf('if(candidate.wsuCheckedFor==='),b=source.indexOf('renderer.releaseTileList(candidate)',a);
assert(a>0&&b>a);
let checks=0;
const ctx={candidate:{cachedCount:0},panoId:'A',now:0,_self:{_isTileListCachedInNative(){checks++;return true}}};
vm.runInNewContext('function tick(){do{'+source.slice(a,b)+'}while(false)}',ctx);
for(let i=0;i<12;i++){ctx.tick();ctx.now+=250;}
assert.equal(checks,1);ctx.tick();assert.equal(checks,2);
ctx.panoId='B';ctx.tick();assert.equal(checks,3);
ctx.candidate.cachedCount=1;ctx.tick();assert.equal(checks,4);
assert(source.includes('if(_self._isTileListCachedInNative(tileList))'));
console.log('PASS: repeated speculative checks reduced, revalidate on count, target or expiry');
