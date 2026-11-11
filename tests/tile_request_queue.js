const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../payload/streetview-direct.js'),'utf8');
function environment(){
 let now=0,nextTimer=0;const timers=new Map(),jobs=new Map();
 const window={WSU_ORIGINAL:{},WSUMaps:{}};
 const head={appendChild(s){s.parentNode=head;const m=/\/(\w+)\.(wsud\d+)\.(\d+)\.(.*)\.js$/.exec(s.src);assert.ok(m,s.src);let j=jobs.get(m[2]);if(!j){j={callback:m[2],route:m[1],key:m[4].replace(/~/g,'/'),done:false};jobs.set(m[2],j);}s.job=j;},removeChild(s){s.parentNode=null;}};
 class XHR{open(){}send(){this.responseText='no';}}
 const context={window,document:{createElement:()=>({}),getElementsByTagName:()=>[head]},XMLHttpRequest:XHR,atob:s=>Buffer.from(s,'base64').toString('binary'),setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{at:now+delay,fn});return id;},clearTimeout:id=>timers.delete(id),console:{log(){}},Date:{now:()=>now}};
 vm.createContext(context);vm.runInContext(source,context);
 function advance(delta){const end=now+delta;let count=0;while(true){let id,first;for(const [k,t] of timers)if(t.at<=end&&(!first||t.at<first.at)){first=t;id=k;}if(!first)break;assert.ok(++count<10000);now=first.at;timers.delete(id);first.fn();}now=end;}
 function image(id,z,x,y,cb){return window.WSU_ORIGINAL.image('?panoid='+id+'&zoom='+z+'&x='+x+'&y='+y,cb);}
 function complete(j,value){assert.equal(j.done,false);j.done=true;window[j.callback](value);advance(0);}
 return {image,complete,advance,jobs,window,active:()=>[...jobs.values()].filter(j=>!j.done)};
}
{
 const e=environment();for(let x=0;x<32;x++)e.image('detail',3,x,0,()=>{});assert.equal(e.active().length,1);
 e.image('next',2,0,0,()=>{});e.image('next',2,1,0,()=>{});assert.equal(e.active().length,3);
 e.image('next',2,2,0,()=>{});e.complete(e.active().find(j=>j.key.startsWith('detail/')),'SlBFRw==');
 assert.ok(e.active().some(j=>j.key==='next/2/2/0'));assert.ok(e.active().length<=3);
}
{
 const e=environment();let first=0,second=0;const cancel=e.image('shared',2,0,0,()=>first++);e.image('shared',2,0,0,()=>second++);assert.equal(e.jobs.size,1);cancel();e.complete(e.active()[0],'SlBFRw==');assert.equal(first,0);assert.equal(second,1);
}
{
 const e=environment();for(let x=0;x<3;x++)e.image('active',2,x,0,()=>{});let called=0;const cancel=e.image('abandoned',2,0,0,()=>called++);cancel();for(const j of e.active())e.complete(j,'SlBFRw==');assert.equal(e.jobs.size,3);assert.equal(called,0);
}
{
 const e=environment();let done=0;const cancel=e.image('reuse',2,0,0,()=>done++);cancel();e.complete(e.active()[0],'SlBFRw==');e.image('reuse',2,0,0,()=>done++);e.advance(0);assert.equal(done,1);assert.equal(e.jobs.size,1);
}
{
 const e=environment();let result='waiting';e.image('slow',2,0,0,x=>result=x);e.advance(16000);assert.equal(result,'waiting');e.complete(e.active()[0],'SlBFRw==');assert.equal(result,'data:image/jpeg;base64,SlBFRw==');
}
{
 const e=environment();let result='waiting';e.image('stuck',2,0,0,x=>result=x);e.advance(31000);assert.equal(result,null);
}
console.log('PASS: 3-request bound, 1-detail bound, initial priority, deduplication, queued cancellation, canceled-download reuse, 16-second success and bounded 30-second failure');
