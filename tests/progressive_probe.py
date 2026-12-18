"""Instrument a disposable Cemu overlay only."""
from pathlib import Path
import sys
gm = Path(sys.argv[1]).resolve().parents[1]
assert 'wsu-records-validation' in gm.parts
def change(file,old,new):
    p = gm/file
    data = p.read_bytes()
    assert data.count(old.encode())==1,old
    backup=p.with_suffix('.preprobe')
    if not backup.exists(): backup.write_bytes(data)
    p.write_bytes(data.replace(old.encode(),new.encode()))

change('models/SvModel.js','window.WSU_ORIGINAL.refiningPanorama=shown.panoId;', '''
window.WSU_ORIGINAL.refiningPanorama=shown.panoId;
window.WSU_ORIGINAL.probeYaw=_self._renderer.getCameraYaw();
window.WSU_ORIGINAL.probeBase=shown;
''')
change('data/TileListLoader.js','var startTileX=0;for(var x=0;x<widthInTiles;x++){for(var y=0;y<heightInTiles;y++){var tile=_self._tileLoader.loadByPanoId(tileList.panoId,tileList.zoomLevel,x,y,tileList);tileList.tiles.push(tile)}', '''
var state=window.WSU_ORIGINAL, order=[], focus=tileList.zoomLevel===3&&tileList.panoId===state.refiningPanorama&&isFinite(state.probeYaw)&&data.Projection&&isFinite(data.Projection.pano_yaw_deg);
var center=focus?_self._getStartTileX(+data.Projection.pano_yaw_deg,state.probeYaw,widthInTiles):0;
for(var x=0;x<widthInTiles;x++)for(var y=0;y<heightInTiles;y++){
 var dx=Math.abs(x-center)%widthInTiles;
 order.push({x:x,y:y,score:Math.min(dx,widthInTiles-dx)+2*Math.abs(y-(heightInTiles-1)/2)});
}
if(focus)order.sort(function(a,b){return a.score-b.score||a.x-b.x||a.y-b.y;});
for(var k=0;k<order.length;k++){var pos=order[k];
tileList.tiles[pos.x*heightInTiles+pos.y]=_self._tileLoader.loadByPanoId(tileList.panoId,tileList.zoomLevel,pos.x,pos.y,tileList);
''')
change('io/Renderer.js','tile.isCached=true;_self._dispatchDecompressedEvent', '''tile.isCached=true;
var probe=window.WSU_ORIGINAL, base=probe.probeBase, list3=tile.parent;
if(list3&&base&&list3.zoomLevel===3&&base.zoomLevel<3&&base.parent===list3.parent&&
   list3.panoId===probe.refiningPanorama&&!probe.walkingDestination&&tile.tag!=="prewarm"){
 _self.setTile(tile);
 if(!list3.probeActive){
  list3.probeActive=true;
  var result=_self.enableSphere(3,true);
  window.WSU_TRACE.event("probe-layer",[tile.x,tile.y,result?1:0]);
 }
}
_self._dispatchDecompressedEvent''')
change('models/SvModel.js','var pending=earlyDetail;', '''var pending=earlyDetail;
if(pending.probeActive){_self._renderer.enableSphere(3,false);pending.probeActive=false;}''')
