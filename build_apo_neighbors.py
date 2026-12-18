"""Extend a location-metadata pack with Apo Island's two linked underwater views."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from urllib.request import urlopen
from PIL import Image
from build_heron_reef import render_tiles
from tempfile import TemporaryDirectory

def tile(job):
    pid,x,y=job
    url=f'https://lh3.ggpht.com/jsapi2/a/b/c/x{x}-y{y}-z3-t/{pid}'
    with urlopen(url,timeout=15) as f:
        im=Image.open(BytesIO(f.read())).convert('RGB')
    if im.size!=(512,512) or not im.getbbox():
        raise ValueError(url)
    return x,y,im

def build(pack):
    path=pack/'metadata.json'
    data=json.loads(path.read_text())
    scenes=data['scenes']
    origin='LlWBCazw4YZXBkEB7WXVqw'
    for link in scenes[origin]['Links']:
        pid=link['panoId']
        scene=scenes[pid]
        assert scene['sourcePhoto']['id']==pid and pid.isalnum()
        dest=pack/'tiles'/pid
        if dest.exists() and scene.get('offlineTiles'):continue
        image=Image.new('RGB',(3328,1664))
        with ThreadPoolExecutor(4) as pool:
            for x,y,im in pool.map(tile,[(pid,x,y) for x in range(7) for y in range(4)]):
                image.paste(im,(512*x,512*y))
        with TemporaryDirectory(dir=pack) as tmp:
            folder=Path(tmp)/pid
            render_tiles(image,folder,dict(id=pid,view=link['yawDeg'],pitch=0,heading=scene['Projection']['pano_yaw_deg']))
            dest.parent.mkdir(exist_ok=True)
            folder.rename(dest)
        scene.update(offlineTiles=True,previewTV=True)
        scene['Data'].update(image_width=4096,image_height=2048,max_tile_zoom=3,scene=1)
        for back in scene['Links']:
            pt=scene['NeighborPositions'][back['panoId']]
            loc=scenes[origin]['Location']
            if abs(pt[2]-loc['lat'])+abs(pt[3]-loc['lng'])<1e-6:
                back['panoId']=origin
                back['scene']=1
        path.write_text(json.dumps(data,indent=2))
        print('Archived',pid)
if __name__=='__main__':
    import sys
    build(Path(sys.argv[1]))
