const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../payload/streetview-direct.js'),'utf8');
function environment(){
 let now=0,nextTimer=0;const timers=new Map(),jobs=new Map();
 const window={WSU_ORIGINAL:{},WSUMaps:{}};
 const google={maps:{LatLng:function(lat,lng){this.lat=lat;this.lng=lng;}}};
 const head={appendChild(s){s.parentNode=head;const m=/\/(\w+)\.(wsud\d+)\.(\d+)\.(.*)\.js$/.exec(s.src);assert.ok(m,s.src);let j=jobs.get(m[2]);if(!j){j={callback:m[2],route:m[1],key:m[4].replace(/~/g,'/'),done:false};jobs.set(m[2],j);}j.script=s;s.job=j;},removeChild(s){s.parentNode=null;}};
 class XHR{open(method,url){this.url=url;}send(){this.responseText=this.url.endsWith('settings.coverage.txt')?'on':'no';}}
 class Image{set src(value){this._src=value;this.width=this.height=256;this.onload();}get src(){return this._src;}}
 const context={window,google,document:{createElement:()=>({}),getElementsByTagName:()=>[head]},XMLHttpRequest:XHR,Image,atob:s=>Buffer.from(s,'base64').toString('binary'),setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{at:now+delay,fn});return id;},clearTimeout:id=>timers.delete(id),console:{log(){}},Date:{now:()=>now}};
 vm.createContext(context);vm.runInContext(source,context);
 function advance(delta){const end=now+delta;let count=0;while(true){let id,first;for(const [k,t] of timers)if(t.at<=end&&(!first||t.at<first.at)){first=t;id=k;}if(!first)break;assert.ok(++count<10000);now=first.at;timers.delete(id);first.fn();}now=end;}
 function image(id,z,x,y,cb){return window.WSU_ORIGINAL.image('?panoid='+id+'&zoom='+z+'&x='+x+'&y='+y,cb);}
 function complete(j,value,rings){assert.equal(j.done,false);j.done=true;window[j.callback](value,rings);advance(0);}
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
 const e=environment();const results=[];
 const lookup=cb=>e.window.WSU_ORIGINAL.meta('?panoid=road',cb);
 lookup(scene=>{scene.Data.scene=42;results.push(scene);});
 lookup(scene=>results.push(scene));
 assert.equal(e.jobs.size,1);
 const pano=[[1],[null,'road'],[null,null,null,[[[[6656,13312]]],[512,512]]],
   null,null,[[null,[[null,null,1,2]]]]];
 const response=Buffer.from(JSON.stringify([null,[pano]])).toString('base64');
 e.complete(e.active()[0],response);
 assert.equal(results.length,2);
 assert.equal(results[1].Data.scene,0);
 lookup(scene=>results.push(scene));
 e.advance(0);
 assert.equal(e.jobs.size,1);
 assert.equal(results[2].Data.scene,0);
 e.advance(60001);
 lookup(scene=>results.push(scene));
 assert.equal(e.jobs.size,2);
}
{
 const e=environment();let delivered=0;
 e.image('cached',2,0,0,()=>{});
 e.complete(e.active()[0],'SlBFRw==');
 e.image('cached',2,0,0,()=>delivered++)();
 e.advance(0);
 assert.equal(delivered,0);
 assert.equal(e.jobs.size,1);
}
{
 const e=environment(), stops=[{lat:37.7765,lng:-122.4207},{lat:37.7779,lng:-122.4241}];
 let result;
 const deliver=(route,error)=>{result={route,error};};
 e.window.WSU_ORIGINAL.directions('walking',stops,deliver);
 const job=e.active()[0];
 assert.equal(job.route,'route');
 assert.equal(job.key,'f/37.776500,-122.420700/37.777900,-122.424100');
 e.complete(job,Buffer.from(JSON.stringify({code:'Ok',routes:[{
   geometry:{coordinates:[[-122.4207,37.7765],[-122.4241,37.7779]]},distance:478.4,duration:350
 }]})).toString('base64'));
 assert.equal(result.error,null);
 assert.equal(result.route.mode,'walking');
 assert.equal(result.route.meters,478.4);
 assert.equal(result.route.path[0].lat,37.7765);
 assert.equal(result.route.path[1].lng,-122.4241);

 e.window.WSU_ORIGINAL.directions('driving',stops,deliver);
 e.complete(e.active()[0],Buffer.from('{"code":"NoRoute"}').toString('base64'));
 assert.deepEqual(result,{route:null,error:'no-route'});

 e.window.WSU_ORIGINAL.directions('driving',[stops[0],{lat:91,lng:0}],deliver);
 assert.deepEqual(result,{route:null,error:'invalid-stops'});
 assert.equal(e.active().length,0);
}
{
 const e=environment();
 e.window.WSU_ORIGINAL.meta('?ll=42.207409,276.365780&radius=20',()=>{});
 let sphere;
 e.window.WSU_ORIGINAL.isolatedGuideSphere(42.207409,-443.634220,value=>sphere=value);
 assert.deepEqual(e.active().map(job=>job.key),[
   'coords/42.207409/-83.634220/20',
   'sphere/42.207409/-83.634220/3'
 ]);
 const response=[[0],[]];
 response[1][1]=[10];
 response[1][5]=[[null,[[null,null,42.207409,-83.634220]]]];
 e.complete(e.active().find(job=>job.key.startsWith('sphere/')),Buffer.from(JSON.stringify(response)).toString('base64'));
 assert.equal(sphere.lat,42.207409);
 assert.equal(sphere.lng,-83.634220);
}
{
 const e=environment();
 let tile;
 e.window.WSU_ORIGINAL.guideTile(19,465597,206492,value=>tile=value,()=>true);
 const job=e.active()[0];
 assert.equal(job.key,'g/19/465597/206492');
 e.complete(job,'iVBO','214 91 201 215 ');
 assert.equal(tile.src,'data:image/png;base64,iVBO');
 assert.equal(Array.from(tile.rings).join(','),'214,91,201,215');
 e.window.WSU_ORIGINAL.guideTile(19,465597,206492,value=>tile=value,()=>true);
 e.advance(0);
 assert.equal(e.jobs.size,1);
 assert.equal(Array.from(tile.rings).join(','),'214,91,201,215');
}
console.log('PASS: tile queue, deadlines, cancellation, poll backoff, metadata reuse and directions responses');
