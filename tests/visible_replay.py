"""Compare tile orders assuming fixed service times and a central 3x2 viewport.
This estimates availability only. No native partial sphere display is assumed.
"""
import heapq
import re
import sys
from statistics import median

def batches(lines):
    active = None
    for line in lines:
        if re.search(r'pano-(walk|area)-start| 1\.session', line):
            active = None
        arrival = re.search(r'pano-pano-displayed\.(\d+)\.', line)
        if arrival:
            active = arrival[1]
            tiles = {}
        if not active:
            continue
        tile = re.search(r'tile z/x/y=3/(\d+)/(\d+) ok=1 .*elapsed=(\d+)ms', line)
        if tile:
            x,y,ms = map(int,tile.groups())
            tiles[x,y] = ms
        if 'pano-detail-displayed.' + active + '.' in line and tiles:
            width = max(x for x,y in tiles)+1
            if width in (7,8) and len(tiles)==4*width and max(y for x,y in tiles)==3:
                yield width,tiles
            active = None

def replay(tiles, visible, workers, prioritize):
    order = sorted(tiles,key=lambda pos:(prioritize and pos not in visible,pos))
    # Cold start waits for the first tile before parallel requests.
    free = [tiles[order[0]]]*workers
    ready = free[0]
    for pos in order[1:]:
        end = free[0]+tiles[pos]
        heapq.heapreplace(free,end)
        if pos in visible:
            ready = max(ready,end)
    return ready,max(free)

if __name__=='__main__':
    with open(sys.argv[1]) as source:
        data=list(batches(source))
    for n in (2,3):
        for first in (False,True):
            rows=[replay(t,{((h+i)%w,y) for i in (-1,0,1) for y in (1,2)},n,first)
                  for w,t in data for h in range(w)]
            if rows:
                print(len(data),'views',n,'workers',first,'visible first, viewport and total ms',list(map(median,zip(*rows))))
