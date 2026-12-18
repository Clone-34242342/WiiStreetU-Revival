const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2],'utf8');
const start=src.indexOf('var imageWidth=data.Data.image_width;',src.indexOf('tileList.tileHeight'));
const end=src.indexOf('};this._getStartTileX=',start);
assert(start>=0&&end>start);
const script=new vm.Script('_self._getStartTileX='+src.slice(end+22,src.indexOf(';this._isTileListLoaded',end))+';'+src.slice(start,end));
for(const zoomLevel of [1,2,3,4,5]){
 const tiles=[],order=[],tileList={zoomLevel,tiles,panoId:'a',tileWidth:512,tileHeight:512};
 const ctx={tileList,data:{Data:{image_width:16384,image_height:8192},Projection:{pano_yaw_deg:90}},Debug:{log(){}},window:{WSU_ORIGINAL:{refiningPanorama:'a',detailYaw:0}},_self:{_tileLoader:{loadByPanoId(id,z,x,y){order.push([x,y]);return [x,y]}}}};
 script.runInNewContext(ctx);
 const h=2**(zoomLevel-1);
 assert.equal(order.length,2*h*h);
 assert.equal(order[0][0],h);
 assert.equal(order[0][1],Math.floor((h-1)/2));
 for(let i=0;i<order.length;i++)assert.deepEqual(tiles[i],[Math.floor(i/h),i%h]);
}
console.log('PASS center-first requests and stable grid indices at levels 1–5');
