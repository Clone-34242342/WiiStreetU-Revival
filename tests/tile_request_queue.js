const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../payload/streetview-direct.js'),'utf8');
function environment(previews, recommendations, stepPriority, recovered, menuSetting, verified, extra){
 let now=0,nextTimer=0;const timers=new Map(),jobs=new Map(),canceled=[];
 const window={WSU_ORIGINAL:{},WSUMaps:{},WSU_RECOMMENDATION_PREVIEWS:previews,WSU_RECOMMENDATION_CACHE:recommendations,WSU_RECOVERED_RECOMMENDATIONS:recovered};
 Object.assign(window,extra);
 const google={maps:{LatLng:function(lat,lng){this.lat=lat;this.lng=lng;}}};
 const head={appendChild(s){s.parentNode=head;const m=/\/(\w+)\.(wsud\d+)\.(\d+)\.(.*)\.js$/.exec(s.src);assert.ok(m,s.src);if(m[1]==='cancel'){canceled.push(m[2]);s.onload();return;}let j=jobs.get(m[2]);if(!j){j={callback:m[2],route:m[1],key:m[4].replace(/~/g,'/'),done:false};jobs.set(m[2],j);}j.script=s;s.job=j;},removeChild(s){s.parentNode=null;}};
 class XHR{open(method,url){this.url=url;}send(){if(verified&&/(verified-dots|link-graph)\.txt$/.test(this.url)){this.responseText="on";return;}if(this.url.endsWith('settings.original-menus.txt')){this.responseText=menuSetting||'';return;}this.responseText=(this.url.endsWith('settings.coverage.txt') || (stepPriority && this.url.endsWith('settings.step-priority.txt') || ['parallel','four','pipe'].includes(stepPriority) && this.url.endsWith('settings.parallel-detail.txt') || stepPriority==='pipe' && this.url.endsWith('settings.pipelined-detail.txt') || ['four','pipe'].includes(stepPriority) && this.url.endsWith('settings.four-detail.txt'))) ? 'on' : 'no';}}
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
 assert.equal(e.window.WSU_ORIGINAL.originalMenus,setting==='on');
 assert.equal(e.window.WSU_ORIGINAL.initialPanoramaDetail,2);
 assert.equal(e.window.WSU_ORIGINAL.sharpenPanoramaDetail,3);
 assert.equal(e.window.WSU_ORIGINAL.gradualSharpening,false);
}

{
 const e=environment();for(let x=0;x<32;x++)e.image('detail',3,x,0,()=>{});assert.equal(e.active().length,2);
 e.image('next',2,0,0,()=>{});e.image('next',2,1,0,()=>{});assert.equal(e.active().length,3);
 e.image('next',2,2,0,()=>{});e.complete(e.active().find(j=>j.key.startsWith('detail/')),'SlBFRw==');
 assert.ok(e.active().some(j=>j.key==='next/2/1/0'));assert.ok(e.active().length<=3);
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
{
 const e=environment();
 let result='waiting';
 e.window.WSU_ORIGINAL.meta('?panoid=road',value=>result=value);
 const job=e.active()[0];
 assert.equal(job.route,'meta');
 for(const delay of [...Array(12).fill(100),360,360]){
  const script=job.script;
  e.window[job.callback](false);
  e.advance(delay-1);assert.equal(job.script,script);
  e.advance(1);assert.notEqual(job.script,script);
 }
 assert.equal(result,'waiting');
 e.advance(12000);assert.equal(result,null);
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

{
 const fallback='recommendation-cache/previews/clue.jpg';
 const e=environment({clue:{src:fallback}});
 const spot={panoidsv:'clue',latsv:43.08,lngsv:-79.07,yawsv:184.73,pitch:-10,
   width:220,height:170,preferViewAngle:true};
 let result;
 e.window.WSU_ORIGINAL.preview(spot,image=>result=image);
 const exact=e.active()[0];
 assert.equal(exact.route,'thumb');
 assert.equal(exact.key,'clue/220/170/185/-10');
 e.complete(exact,'SlBFRw==');
 assert.equal(result,'data:image/jpeg;base64,SlBFRw==');
 e.window.WSU_ORIGINAL.preview({...spot,yawsv:77.18},image=>result=image);
 e.complete(e.active()[0],null);
 assert.equal(result,fallback);
 const jobs=e.jobs.size;
 e.window.WSU_ORIGINAL.preview({...spot,preferViewAngle:false},image=>result=image);
 e.advance(0);
 assert.equal(result,fallback);
 assert.equal(e.jobs.size,jobs);
 console.log('PASS: Records clue angles take priority, failed requests use the cached preview, and ordinary previews still use the cache first');
}

{
 const e=environment(undefined,{
   'Traveler-17':{original:'nearby-id',scene:{Location:{panoId:'nearby-id'},cacheKey:'Traveler-17'}}
 });
 let result;
 e.window.WSU_ORIGINAL.preview({
   panoidsv:'original-id',latsv:48.872278,lngsv:2.29528,yawsv:0,pitch:5,
   width:220,height:170,preferViewAngle:true,fallbackCacheKey:'Traveler-17'
 },image=>result=image);
 const request=e.active()[0];
 assert.equal(request.key,'original-id/220/170/0/5');
 assert.equal(result,undefined);
 e.complete(request,null);
 assert.equal(result,'recommendation-cache/tiles/Traveler-17/preview.jpg');
 console.log('PASS: Record 17 uses its curated fallback only after requesting the original panorama');
}

{
 const cache={
   S007:{original:'legacy',lat:35.659459,lng:139.700556,scene:{Location:{panoId:'cached'}}},
   S009:{original:'old-remote',lat:0,lng:0,scene:{Location:{panoId:'other-cache'}}},
   S010:{original:'older',lat:1,lng:2,scene:{Location:{panoId:'third-cache'}}}
 };
 const e=environment(undefined,cache,false,{
   S007:['recovered',35.659461,139.700516],
   S009:['moved',0,0.001],
   S010:['cached',1,2]
 });
 let result;
 e.window.WSU_ORIGINAL.meta('?panoid=recovered',value=>result=value);
 e.advance(0);
 assert.equal(result.Location.panoId,'cached');
 assert.equal(e.jobs.size,0);
 e.window.WSU_ORIGINAL.meta('?panoid=cached',value=>result=value);
 e.advance(0);
 assert.equal(result.Location.panoId,'cached');
 e.window.WSU_ORIGINAL.meta('?panoid=moved',()=>{});
 assert.equal(e.active()[0].key,'id/moved');
 console.log('PASS: close recovered recommendation IDs use offline scenes and moved entries request live metadata');
}

{
 const e=environment();
 e.window.WSU_ORIGINAL.walkingDestination='forward';
 let arrival;
 e.window.WSU_ORIGINAL.meta('?panoid=forward&ll=1,2', result=>arrival=result);
 const pano=[[1],[null,'forward'],[null,null,null,[[[[6656,13312]]],[512,512]]],
   null,null,[[null,[[null,null,1,2]]]]];
 e.complete(e.active()[0],Buffer.from(JSON.stringify([null,[pano]])).toString('base64'));
 assert.equal(arrival.Location.panoId,'forward');
 assert.equal(e.jobs.size,1);
 console.log('PASS: walking resolves the linked panorama directly');
}

{
 const e=environment(undefined, {
   S100:{original:'fragment-capture',lat:1,lng:2,scene:{Location:{panoId:'unrelated-capture'}}}
 });
 e.window.WSU_ORIGINAL.originalMenus=false;
 e.window.WSU_RECORDS_CATALOG={records:[],fragments:[{panoid:'fragment-capture'}]};
 let arrival;
 e.window.WSU_ORIGINAL.meta('?panoid=fragment-capture&ll=1,2', result=>arrival=result);
 const request=e.active()[0];
 assert.equal(request.key,'id/fragment-capture');
 const pano=[[1],[null,'fragment-capture'],[null,null,null,[[[[6656,13312]]],[512,512]]],
   null,null,[[null,[[null,null,1,2]]]]];
 e.complete(request,Buffer.from(JSON.stringify([null,[pano]])).toString('base64'));
 assert.equal(arrival.Location.panoId,'fragment-capture');
 console.log('PASS: Records fragment arrival prefers the exact panorama over a cached substitute');
}

for (const walking of [false, true]) {
 const e=environment();
 e.window.WSU_RECORDS_CATALOG={records:[{panoid:'missing-traveler'}],fragments:[]};
 if(walking)e.window.WSU_ORIGINAL.walkingDestination='missing-traveler';
 let arrival='pending';
 e.window.WSU_ORIGINAL.meta('?panoid=missing-traveler&ll=1,2', result=>arrival=result);
 e.complete(e.active()[0],null);
 if(walking){
  assert.equal(arrival,'pending');
  assert.equal(e.active()[0].key,'coords/1.000000/2.000000');
 }else{
  assert.equal(arrival,null);
  assert.equal(e.jobs.size,1);
 }
}

{
 const e=environment(undefined,{
  wrong:{original:'wrong',lat:1,lng:2,scene:{Location:{panoId:'wrong'}}},
  traveler:{original:'exact',lat:1.0000001,lng:2,scene:{Location:{panoId:'exact'}}}
 });
 e.window.WSU_RECORDS_CATALOG={records:[{panoid:'exact',latlng:'1.0000001, 2'}]};
 let arrival;
 e.window.WSU_ORIGINAL.meta('?ll=1,2',value=>arrival=value);
 e.advance(0);
 assert.equal(arrival.Location.panoId,'exact');
 assert.equal(e.jobs.size,0);
}
{
 const e=environment();
 e.window.WSU_RECORDS_CATALOG={records:[{panoid:'missing',latlng:'1, 2'}]};
 e.window.WSU_ORIGINAL.meta('?ll=1,2',()=>{});
 assert.equal(e.active()[0].key,'id/missing');
 e.complete(e.active()[0],null);
 assert.equal(e.active()[0].key,'coords/1.000000/2.000000');
}
{
 const e=environment(undefined,{
  nearby:{original:'nearby',lat:1,lng:2,scene:{Location:{panoId:'nearby'}}}
 });
 e.window.WSU_RECORDS_CATALOG={records:[{panoid:'missing',latlng:'1,2'}]};
 let arrival;
 e.window.WSU_ORIGINAL.meta('?ll=1,2',value=>arrival=value);
 assert.equal(e.active()[0].key,'id/missing');
 e.complete(e.active()[0],null);
 assert.equal(arrival.Location.panoId,'nearby');
 assert.equal(e.jobs.size,1);
}

{
 const e=environment(undefined,{
  S100:{original:'old-fragment',lat:1,lng:2,scene:{Location:{panoId:'verified-fragment'}}}
 });
 e.window.WSU_RECORDS_CATALOG={fragments:[{panoid:'old-fragment',fallback:{panoid:'verified-fragment'}}]};
 let arrival;
 e.window.WSU_ORIGINAL.meta('?panoid=old-fragment',value=>arrival=value);
 assert.equal(e.active()[0].key,'id/old-fragment');
 e.complete(e.active()[0],null);
 assert.equal(arrival.Location.panoId,'verified-fragment');
}

{
 const e=environment(undefined,undefined,true);
 for(let i=0;i<4;i++)e.image('background',2,i,0,()=>{});
 assert.equal(e.active().length,3);
 e.window.WSU_ORIGINAL.walkingDestination='forward';
 const received=[];
 for(let i=0;i<2;i++)e.image('forward',1,i,0,()=>received.push(i));
 const steps=e.active().filter(j=>j.route==='step');
 assert.equal(steps.length,2);
 assert.equal(e.active().length,5);
 e.complete(steps[1],'SlBFRw==');
 e.complete(steps[0],'SlBFRw==');
 assert.deepEqual(received,[1,0]);
 assert.equal(e.active().length,3);
 e.complete(e.active()[0],'SlBFRw==');
 assert.equal(e.active().length,3);
 console.log('PASS: both walking tiles admitted under load, reverse delivery and background recovery');
}
for(const mode of [true,'parallel']){
 const e=environment(undefined,undefined,mode);
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 const cancel=[0,1,2].map(x=>e.image('here',3,x,0,()=>{}));
 assert.equal(e.active().length,2);
 assert(e.active().every(j=>j.route===(mode==='parallel'?'detail':'tile')));
 e.image('neighbor',2,0,0,()=>{});
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let x=0;x<2;x++)e.image('next',1,x,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
 cancel.reverse().forEach(fn=>fn());
 e.advance(0);
 assert.equal(e.canceled.length,2);
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
}
{
 const e=environment(undefined,undefined,'four');
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 const cancel=Array.from({length:28},(_,i)=>e.image('here',3,i%7,Math.floor(i/7),()=>{}));
 assert.equal(e.active().length,1);
 e.complete(e.active()[0],'SlBFRw==');
 assert.equal(e.active().length,2);
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let x=0;x<2;x++)e.image('next',1,x,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
 cancel.reverse().forEach(fn=>fn());
 e.advance(0);
 assert.equal(e.canceled.length,2);
 for(const j of e.active().filter(j=>j.route==="detail"))e.complete(j,"SlBFRw==");
 assert.equal(e.active().length,2);
 console.log('PASS: staggered detail slots, two reserved walking slots and canceled queue');
}
{
 const e=environment(undefined,undefined,'four');
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 for(let i=0;i<8;i++)e.image('here',3,i,0,()=>{});
 e.complete(e.active()[0],'SlBFRw==');
 for(let i=0;i<8;i++)e.image('forward',2,i,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='tile').length,1);
 assert.equal(e.active().length,3);
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let i=0;i<2;i++)e.image('next',1,i,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
 assert.equal(e.active().length,5);
}
{
 const e=environment(undefined,undefined,'four');
 e.window.WSU_ORIGINAL.forwardPreview='next';
 e.image('next',2,0,0,()=>{});
 const job=e.active()[0],first=job.script;
 e.window[job.callback](false);e.advance(100);assert.notEqual(job.script,first);
 const second=job.script;
 e.window.WSU_ORIGINAL.forwardPreview='elsewhere';
 e.window[job.callback](false);e.advance(359);assert.equal(job.script,second);
 e.advance(1);assert.notEqual(job.script,second);
 console.log('PASS: short pickup only for current forward preview');
}
{
 const e=environment(undefined,undefined,'four');
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 for(let i=0;i<4;i++)e.image('here',3,i,0,()=>{});
 e.complete(e.active()[0],null);
 e.advance(499);assert.equal(e.active().length,0);
 e.advance(11);assert.equal(e.active().length,1);
 e.complete(e.active()[0],'SlBFRw==');assert.equal(e.active().length,2);
 console.log('PASS: cold failure backs off and ramps after success');
}
for(const mode of ['success','fail','move','timeout']){
 const e=environment(undefined,undefined,'four'),got=[];
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let x=0;x<2;x++)e.image('next',1,x,0,v=>got.push(!!v));
 e.complete(e.active()[0],'SlBFRw==');
 if(mode==='move') e.window.WSU_ORIGINAL.walkingDestination='other';
 if(mode==='timeout') e.advance(6100);
 e.complete(e.active()[0],null);
 if(mode==='fail'||mode==='success'){
  assert.equal(e.active().length,1);
  assert.equal(e.active()[0].key,'next/1/1/0');
  e.complete(e.active()[0],mode==='success'?'SlBFRw==':null);
 }
 assert.deepEqual(got,[true,mode==='success']);
 assert.equal(e.active().length,0);
}
console.log('PASS: retry only missing preview tile once on current walk');

{
 const e=environment(undefined,undefined,'pipe');
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 const cancel=Array.from({length:28},(_,i)=>e.image('here',3,i%7,Math.floor(i/7),()=>{}));
 assert.equal(e.active().length,1);
 e.complete(e.active()[0],'SlBFRw==');
 assert.equal(e.active().length,4);
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let x=0;x<2;x++)e.image('next',1,x,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
 cancel.reverse().forEach(fn=>fn());
 e.advance(0);
 assert.equal(e.canceled.length,4);
 for(const j of e.active().filter(j=>j.route==="detail"))e.complete(j,"SlBFRw==");
 assert.equal(e.active().length,2);
 console.log('PASS: pipelined detail slots, two reserved walking slots and canceled queue');
}
{
 const e=environment(undefined,undefined,'pipe');
 e.window.WSU_ORIGINAL.refiningPanorama='here';
 for(let i=0;i<8;i++)e.image('here',3,i,0,()=>{});
 e.complete(e.active()[0],'SlBFRw==');
 e.complete(e.active()[0],'SlBFRw==');
 assert.equal(e.active().filter(j=>j.route==='detail').length,4);
 for(let i=0;i<8;i++)e.image('forward',2,i,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='tile').length,1);
 assert.equal(e.active().length,5);
 e.window.WSU_ORIGINAL.walkingDestination='next';
 for(let i=0;i<2;i++)e.image('next',1,i,0,()=>{});
 assert.equal(e.active().filter(j=>j.route==='step').length,2);
 assert.equal(e.active().length,7);
}
{
 // Waikiki at z17. Never turn a lone point or non-road panorama into a road.
 const e=environment();
 let tile;
 e.window.WSU_ORIGINAL.guideTile(17,8074,57606,value=>tile=value,()=>true);
 const row=(type,lon,links)=>[[[type,'id'],null,[[null,null,21.273711,lon]]],links];
 const rows=[row(2,-157.82387,[1,2]),row(2,-157.82381,[0]),row(3,-157.8236,[0]),row(2,-157.8235,[])];
 e.complete(e.active()[0],Buffer.from(")]}'\n"+JSON.stringify([null,[null,rows]])).toString('base64'));
 assert.equal(tile.length,1);
 assert.ok(tile[0][2]>tile[0][0]);
 assert.equal(tile[0][1],tile[0][3]);
 console.log('PASS: Waikiki fallback draws one linked road, no duplicate, isolated or sphere markers');
}
for (const mode of ['cancel','denied','loaded']) {
 const e=environment(null,null,null,null,null,true), api=e.window.WSU_ORIGINAL;
 let active=true, dots=[];
 api.checkGuideDots(19,32296,230424,()=>active,v=>dots=v);
 e.complete(e.active()[0],Buffer.from('119 43 ').toString('base64'));
 if(mode==='cancel')active=false;
 const response=[[0],[]], p=response[1];
 p[1]=[10,'exact_id'];
 p[2]=[null,null,null,[[[[256,512]],[[512,1024]]],[512,512]]];
 p[5]=[[null,[[null,null,21.273910,-157.823776]]]];
 e.complete(e.active()[0],Buffer.from(JSON.stringify(response)).toString('base64'));
 if(active) {
   assert.deepEqual(e.active().map(j=>j.key),['ugc/exact_id/1/0/0','ugc/exact_id/1/1/0']);
   e.complete(e.active()[0],mode==='loaded'?'abc':null);
   assert.equal(dots.length,0);
   if(mode==='denied')e.complete(e.active()[0],'abc');
 }
 if(mode==='loaded'){
   assert.equal(e.active()[0].key,'ugc/exact_id/1/1/0');
   e.complete(e.active()[0],'abc');
   assert.equal(dots.length,1);
   api.selectGuideDot(dots[0].scene);
   let result;
   api.meta('?ll=21.273910,-157.823776',s=>result=s);
   e.advance(0);
   assert.equal(result.Location.panoId,'exact_id');
   api.preview({panoidsv:'exact_id',width:110,height:110},v=>result=v);
   assert.equal(e.active()[0].key,'ugc/exact_id/110/110/0/0');
   e.complete(e.active()[0],'a'.repeat(1024));
   assert.match(result,/^data:image/);
 }else assert.equal(dots.length,0);
 assert.equal(e.active().length,0);
 console.log('PASS: sphere '+mode);
}
{
 const e=environment(null,null,null,null,null,true),api=e.window.WSU_ORIGINAL;
 const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64');
 const results=[],lookup=()=>api.meta('?ll=21.273711,-157.82387&radius=10',s=>results.push(s));
 lookup();lookup();
 assert.equal(e.active().length,1);
 e.complete(e.active()[0],null);
 const row=(id,type,lat)=>[[[type,id],null,[[null,null,lat,-157.82387]]],[1]];
 const rows=[row('far',2,21.28),row('sphere',10,21.273711),row('road',2,21.27373)];
 for(const j of e.active()){
   assert.match(j.key,/^v\/17\//);
   e.complete(j,encode([null,[null,rows]]));
 }
 assert.equal(e.active()[0].key,'id/road');
 const pano=[[1],[2,'road'],[null,null,null,[[[[6656,13312]]],[512,512]]],
   null,null,[[null,[[null,null,21.27373,-157.82387]]]]];
 e.complete(e.active()[0],encode([null,[pano]]));
 lookup();e.advance(0);
 assert.equal(results.length,3);
 assert.ok(results.every(r=>r.Location.panoId==='road'));
 assert.notEqual(results[0],results[1]);
 assert.equal(e.active().length,0);
 console.log('PASS: coverage fallback, isolated sphere exclusion, coalesced previews and entry');
}
{
 const e=environment(null,null,null,null,null,true),api=e.window.WSU_ORIGINAL;
 const check=()=>api.checkGuideDots(19,32296,230424,()=>true,()=>{});
 api.guideTile(19,32296,230424,()=>{},()=>true);
 check();
 const rings=()=>e.active().find(j=>j.key==='h/19/32296/230424');
 assert.ok(rings(),'visible guide probes must not wait for the entire map');
 e.complete(rings(),Buffer.from('119 43 ').toString('base64'));
 e.complete(e.active().find(j=>j.key.startsWith('sphere/')),null);
 check();
 assert.ok(rings(),'transport failure must not cache an empty coverage result');
 console.log('PASS: photo verification overlaps map traffic and retries failed coverage');
}

{
 const e=environment(), api=e.window.WSU_ORIGINAL, results=[];
 const json=obj=>Buffer.from(JSON.stringify(obj)).toString('base64');
 api.weather(35,139,v=>results.push(v.temperature));
 api.weather(36,140,v=>results.push(v));
 api.elevation(35,139,v=>results.push(v));
 assert.equal(e.active().length,1);
 e.advance(8200);
 e.complete(e.active()[0],json({current:{temperature_2m:0,weather_code:0}}));
 assert.equal(e.active()[0].route,'elev');
 e.advance(8200);
 e.complete(e.active()[0],json({elevation:[0]}));
 assert.equal(e.active()[0].route,'weather');
 e.complete(e.active()[0],json({current:{temperature_2m:null}}));
 assert.deepEqual(results,[0,0,null]);
}
{
 const e=environment(null,null,null,null,null,true),api=e.window.WSU_ORIGINAL;
 for(let x=0;x<4;x++) api.checkGuideDots(19,x,1,()=>true,()=>{});
 assert.equal(e.active().length,2);
 while(e.active().length)e.complete(e.active()[0],Buffer.from(' ').toString('base64'));
 assert.equal(e.jobs.size,4);
}
if(process.argv[2]){
 const app=process.argv[2], extra={};
 for(const file of ['recommendation-cache/scenes.js','offline-reef/reef.js','location-metadata/metadata.js'])
  vm.runInNewContext(fs.readFileSync(path.join(app,file),'utf8'),{window:extra});
 const e=environment(null,extra.WSU_RECOMMENDATION_CACHE,null,null,null,true,extra),api=e.window.WSU_ORIGINAL;
 const origin=extra.WSU_RECOMMENDATION_CACHE.S049.scene;
 for(const link of origin.Links){
  const id=link.panoId;
  api.walkingDestination=id;
  let scene;
  api.meta('?panoid='+id,v=>scene=v);e.advance(0);
  assert.ok(scene.Links.some(l=>l.panoId===origin.Location.panoId));
  for(let z=2;z<=3;z++)for(let x=0;x<2**z;x++)for(let y=0;y<2**(z-1);y++){
   let src;e.image(id,z,x,y,v=>src=v);e.advance(0);
   assert.ok(fs.existsSync(path.join(app,src)),src);
  }
 }
 assert.equal(e.jobs.size,0);
 api.guideTile=()=>{};delete api.checkGuideDots;
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../payload/maps-compat.js'),'utf8'),{window:e.window});
 const maps=e.window.google.maps,map=Object.create(maps.Map.prototype);
 const el=()=>({style:{},appendChild(){},removeChild(){}});
 Object.assign(map,{div:{ownerDocument:{createElement:el}},pane:{insertBefore(){}},_guideVisible:true});
 function draw(scene,z){
  const p=scene.Location,w=256*2**z,r=p.lat*Math.PI/180;
  map._drawTileGrid('guide',z,(p.lng+180)*w/360-400,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)*w/2-200,800,400);
  assert.equal(map.guideTapPoint(new maps.Point(400,200)).scene.Location.panoId,p.panoId);
 }
 draw(origin,18);assert.equal(map._archiveLines.length,2);
 draw(extra.WSU_OFFLINE_REEF.scenes[extra.WSU_OFFLINE_REEF.dive],18);
 console.log('PASS Apo Island both neighbors, 80 local tiles, Apo and Heron guide hits');
}

{
 const e=environment(null,null,null,null,null,true),api=e.window.WSU_ORIGINAL;
 const calls=[],dots=[],wanted=()=>true;
 let center=120;
 wanted.priority=(x,y)=>x===undefined?0:(x-center)**2;
 api.isolatedGuideSphere=(lat,lng,cb)=>calls.push({lat,lng,cb});
 const encode=t=>Buffer.from(t).toString('base64');
 const check=x=>api.checkGuideDots(18,x,90166,wanted,v=>dots.push(v.length));
 check(132743);
 e.complete(e.active()[0],encode('10 45 225 45 121 45 110 45'));
 const pixel=i=>Math.round(((calls[i].lng+180)*2**18/360-132743)*256-.5);
 assert.equal(pixel(0),121);
 function respond(i,id){
   const {lat,lng,cb}=calls[i];
   cb(true,{Location:{panoId:id,lat,lng},Data:{max_tile_zoom:1}});
 }
 center=225;
 respond(0,'near');
 assert.equal(pixel(1),225);
 respond(1,'next');
 assert.equal(calls.length,2,'at most two previews in flight');
 assert.equal(dots.length,0);
 for(let k=0;k<2;k++)e.complete(e.active()[0],'a');
 assert.equal(pixel(2),110);
 respond(2,'near');
 assert.equal(pixel(3),10);
 calls[3].cb(null);
 while(e.active().length)e.complete(e.active()[0],'a');
 assert.deepEqual(dots,[1,2]);
 check(132743);
 assert.equal(calls.length,4);
 assert.equal(dots.at(-1),2);
 check(132744);
 e.complete(e.active()[0],encode('1 45'));
 respond(4,'near');
 assert.equal(e.active().length,0,'reuse decoded panorama ID');
 assert.equal(dots.at(-1),1);
 console.log('PASS dense tile: live center priority, overlap, two-preview bound, deduplication and reuse');
}
