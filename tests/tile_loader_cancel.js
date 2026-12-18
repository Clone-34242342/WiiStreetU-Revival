const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let Class;const downloads=[],events=[];let loader;
function EventDispatcher(){this.dispatchEvent=e=>events.push({...e});}
function ObjectPool(){this.init=()=>{};this.get=()=>({});}
function Tile(){this.isLoaded=false;this.image=null;}
function ImageLoader(){loader=this;this.init=()=>{};this.addEventListener=()=>{};this.cancel=()=>{};this.cancelAll=()=>{};this.load=()=>{};}
const WSU_ORIGINAL={image(url,callback){const job={url,callback,cancelled:false};downloads.push(job);return ()=>job.cancelled=true;}};
const context={gm:{data:{}},namespace(){},window:{},WSU_ORIGINAL,define(deps,factory){Class=factory(EventDispatcher,{StreetView:{TILE_BASE_URL:'https://example/tile?',CLIENT:'test'}},{log(){}},{roundZoomLevel:x=>x},ObjectPool,Tile,ImageLoader);}};
vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),context);const t=new Class();t.init();
const a=t.loadByPanoId('pano',2,0,0,null,'walk');const b=t.loadByPanoId('pano',2,1,0,null,'walk');downloads[0].callback('data:image/jpeg;base64,AAA');
t._onLoadImage({tag:{tile:a,key:a.loaderKey,generation:0},image:{width:512,height:512},url:a.url});assert.equal(a.isLoaded,true);t.cancel(b);assert.equal(downloads[1].cancelled,true);assert.equal(t.loadImage(a),true);assert.equal(downloads.length,2);
t.loadImage(b);assert.equal(downloads.length,3);const before=events.length;downloads[1].callback(null);assert.equal(events.length,before);downloads[2].callback('data:image/jpeg;base64,BBB');
const c=t.loadByPanoId('pano',3,0,0,null,'detail');const d=t.loadByPanoId('pano',3,1,0,null,'detail');t.cancelAll();assert.equal(downloads[3].cancelled,true);assert.equal(downloads[4].cancelled,true);const count=events.length;downloads[3].callback(null);downloads[4].callback(null);assert.equal(events.length,count);assert.equal(a.isLoaded,true);
console.log('PASS: successful decoded tiles retained, retry skips them, canceled callbacks ignored and cancelAll removes pending bridge requests');

// A catalog entry can survive an incomplete SD copy. Retry the same tile online.
let invalidated, decodeTag;
WSU_ORIGINAL.invalidateLocalTiles = url => { invalidated = url; };
loader.load = (data, mime, tag) => { decodeTag = tag; };
const missing = t.loadByPanoId('pano', 2, 1, 1, null, 'walk');
const localRequest = downloads.at(-1);
localRequest.callback('recommendation-cache/tiles/S007/2/1/1.jpg');
const localTag = decodeTag;
assert.equal(localTag.local, true);
t._onErrorImage({tag: localTag});
assert.equal(invalidated, localRequest.url);
const retry = downloads.at(-1);
assert.notEqual(retry, localRequest);
assert.equal(retry.url, localRequest.url);
retry.callback('data:image/jpeg;base64,AAA');
assert.equal(decodeTag.local, false);
t._onLoadImage({tag: decodeTag, image: {width:512, height:512}, url:retry.url});
assert.equal(missing.isLoaded, true);
const completed = downloads.length;
t._onErrorImage({tag: localTag});
assert.equal(downloads.length, completed);
console.log('PASS: missing SD tile retries online, stale decode ignored');
