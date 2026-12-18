const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../payload/streetview-direct.js','utf8');
const pending=new Set(), timers=new Map(), global={}, scripts=[];
let id=0;
class XHR{
 constructor(){this.onload=null;}
 open(method,url){this.url=url;}
 send(){pending.add(this);}
 abort(){pending.delete(this);}
 answer(body){
  pending.delete(this);
  const name=this.url.match(/\.(wsud\d+)\./)[1];
  this.responseText=name+'('+body+');';
  this.onload();
  assert.equal(this.onload,null);assert.equal(this.onerror,null);
 }
}
const ctx={global,XMLHttpRequest:XHR,service:'file:///',nextRequest:0,detailSlots:4,
 document:{createElement(){return {};},getElementsByTagName(){return [{appendChild(s){scripts.push(s);}}];}},
 setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(key){timers.delete(key);}};
vm.runInNewContext(src.slice(src.indexOf('    function ignoreLateResponse'),src.indexOf('    var tileRequests')),ctx);
function tick(ms){for(const [k,t] of timers)if(t.ms===ms){timers.delete(k);t.fn();}}
const first=()=>pending.values().next().value;
const body='"'+'A'.repeat(98304)+'"';
for(let i=0;i<5000;i++){
 let results=[];
 const cancel=ctx.request('detail','pano/4/1/1',v=>results.push(v));
 first().answer('false');tick(100);
 const old=first(),late=old.onload;
 if(i%5===0){cancel();first().answer('null');late.call(old);assert.deepEqual(results,[null]);}
 else if(i%5===1){tick(30000);late.call(old);assert.deepEqual(results,[null]);}
 else {old.answer(body);assert.equal(results[0].length,98304);}
 assert.equal(pending.size,0);assert.equal(timers.size,0);
}
assert.equal(Object.keys(global).length,0);assert.equal(scripts.length,0);
console.log('PASS 5000 requests, including 1000 cancellations and 1000 timeouts, no live handles or script nodes');
