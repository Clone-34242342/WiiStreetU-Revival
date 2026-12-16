const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../payload/streetview-direct.js'),'utf8');
function environment(previews, recommendations, stepPriority, recovered, menuSetting){
 let now=0,nextTimer=0;const timers=new Map(),jobs=new Map(),canceled=[];
 const window={WSU_ORIGINAL:{},WSUMaps:{},WSU_RECOMMENDATION_PREVIEWS:previews,WSU_RECOMMENDATION_CACHE:recommendations,WSU_RECOVERED_RECOMMENDATIONS:recovered};
 const google={maps:{LatLng:function(lat,lng){this.lat=lat;this.lng=lng;}}};
 const head={appendChild(s){s.parentNode=head;const m=/\/(\w+)\.(wsud\d+)\.(\d+)\.(.*)\.js$/.exec(s.src);assert.ok(m,s.src);if(m[1]==='cancel'){canceled.push(m[2]);s.onload();return;}let j=jobs.get(m[2]);if(!j){j={callback:m[2],route:m[1],key:m[4].replace(/~/g,'/'),done:false};jobs.set(m[2],j);}j.script=s;s.job=j;},removeChild(s){s.parentNode=null;}};
 class XHR{open(method,url){this.url=url;}send(){if(this.url.endsWith('settings.original-menus.txt')){this.responseText=menuSetting||'';return;}this.responseText=(this.url.endsWith('settings.coverage.txt') || (stepPriority && this.url.endsWith('settings.step-priority.txt'))) ? 'on' : 'no';}}
 class Image{set src(value){this._src=value;this.width=this.height=256;this.onload();}get src(){return this._src;}}
 const context={window,google,document:{createElement:()=>({}),getElementsByTagName:()=>[head]},XMLHttpRequest:XHR,Image,atob:s=>Buffer.from(s,'base64').toString('binary'),setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{at:now+delay,fn});return id;},clearTimeout:id=>timers.delete(id),console:{log(){}},Date:{now:()=>now}};
 vm.createContext(context);vm.runInContext(source,context);
 function advance(delta){const end=now+delta;let count=0;while(true){let id,first;for(const [k,t] of timers)if(t.at<=end&&(!first||t.at<first.at)){first=t;id=k;}if(!first)break;assert.ok(++count<10000);now=first.at;timers.delete(id);first.fn();}now=end;}
 function image(id,z,x,y,cb){return window.WSU_ORIGINAL.image('?panoid='+id+'&zoom='+z+'&x='+x+'&y='+y,cb);}
 function complete(j,value,rings){assert.equal(j.done,false);j.done=true;window[j.callback](value,rings);advance(0);}
 return {image,complete,advance,jobs,window,canceled,active:()=>[...jobs.values()].filter(j=>!j.done)};
}
for (const setting of [undefined,'on','no']){
 const e=environment(undefined,undefined,false,undefined,setting);
 assert.equal(e.window.WSU_ORIGINAL.originalMenus,setting!=='no');
 assert.equal(e.window.WSU_ORIGINAL.initialPanoramaDetail,2);
 assert.equal(e.window.WSU_ORIGINAL.sharpenPanoramaDetail,3);
 assert.equal(e.window.WSU_ORIGINAL.gradualSharpening,false);
}

{
 const e=environment();for(let x=0;x<32;x++)e.image('detail',3,x,0,()=>{});assert.equal(e.active().length,1);
 e.image('next',2,0,0,()=>{});e.image('next',2,1,0,()=>{});assert.equal(e.active().length,3);
 e.image('next',2,2,0,()=>{});e.complete(e.active().find(j=>j.key.startsWith('detail/')),'SlBFRw==');
 assert.ok(e.active().some(j=>j.key==='next/2/2/0'));assert.ok(e.active().length<=3);
}
{
 const e=environment();let abandoned=0;
 const cancelFirst=e.image('old',3,0,0,()=>abandoned++);
 const cancelSecond=e.image('old',3,0,0,()=>abandoned++);
 const old=e.active()[0];
 e.image('next-detail',3,0,0,()=>{});
 cancelFirst();
 assert.deepEqual(e.canceled,[]);
 cancelSecond();
 assert.deepEqual(e.canceled,[old.callback]);
 e.advance(0);
 assert.ok(e.active().some(j=>j.key==='next-detail/3/0/0'));
 e.complete(old,'SlBFRw==');
 assert.equal(abandoned,0);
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
{
 const e=environment();let result='waiting';e.image('poll',2,0,0,x=>result=x);
 const job=e.active()[0],first=job.script;
 e.window[job.callback](false);e.advance(179);assert.equal(job.script,first);
 e.advance(1);const second=job.script;assert.notEqual(second,first);
 first.onerror();assert.equal(result,'waiting');
 e.window[job.callback](false);e.advance(359);assert.equal(job.script,second);
 e.advance(1);assert.notEqual(job.script,second);
 e.complete(job,'SlBFRw==');assert.equal(result,'data:image/jpeg;base64,SlBFRw==');
}
{
 const e=environment(undefined,undefined,true);
 e.window.WSU_ORIGINAL.walkingDestination='next';
 let result='waiting';
 e.image('next',2,0,0,value=>result=value);
 const job=e.active()[0];
 assert.equal(job.route,'step');
 for(const delay of [...Array(12).fill(100),360,360]){
  const script=job.script;
  e.window[job.callback](false);
  e.advance(delay-1);assert.equal(job.script,script);
  e.advance(1);assert.notEqual(job.script,script);
 }
 assert.equal(e.jobs.size,1);
 e.advance(14000);assert.equal(result,'waiting');
 e.complete(job,'SlBFRw==');assert.equal(result,'data:image/jpeg;base64,SlBFRw==');
}
{
 const e=environment(undefined,undefined,true);
 e.window.WSU_ORIGINAL.walkingDestination='timeout';
 let result='waiting';
 e.image('timeout',2,0,0,value=>result=value);
 const job=e.active()[0];
 let polls=1;
 for(let elapsed=0; elapsed<30000;){
  const delay=polls<=12 ? 100 : 360;
  e.window[job.callback](false);
  e.advance(delay);
  elapsed+=delay;
  if(result==='waiting') polls++;
 }
 assert.equal(result,null);
 assert.equal(polls,92);
 assert.equal(e.jobs.size,1);
}
