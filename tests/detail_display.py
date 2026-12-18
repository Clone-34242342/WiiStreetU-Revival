"""Check complete level-three texture submissions before each display event."""
import re
import sys
from collections import Counter

def check(lines):
    current = decoded = None
    ready = {}
    previous = {}
    completed = Counter()
    for line in lines:
        if re.search(r'pano-(walk|area)-start| 1\.session', line):
            current = decoded = None
            ready.clear()
            if " 1.session" in line:
                previous.clear()
        arrival = re.search(r'pano-pano-displayed\.(\d+)\.',line)
        if arrival:
            current = arrival[1]
            decoded = None
        count = re.search(r'pano-tiles-ready\.(\d+)\.3\.(\d+)\.',line)
        if count:
            ready[count[1]] = int(count[2])
        decode = re.search(r'pano-detail-decoded\.(\d+)\.3\.',line)
        if decode:
            decoded = decode[1]
            uploads = Counter()
        texture = re.search(r'texture-out\.\d+\.3\.(\d+)\.(\d+)\.',line)
        if decoded and texture:
            uploads[tuple(map(int,texture.groups()))] += 1
        shown = re.search(r'pano-detail-displayed\.(\d+)\.3\.',line)
        if shown:
            if current != shown[1] or decoded != current:
                raise ValueError(('unexpected display',current,decoded,shown[1]))
            n = ready.get(current, previous.get(current))
            if n not in (28,32) or uploads != Counter((x,y) for x in range(n//4) for y in range(4)):
                raise ValueError(('incomplete trace or grid',current,n,len(uploads)))
            previous[current] = n
            completed[n]+=1
            decoded=None
            ready.clear()
    return completed

if __name__ == '__main__':
    for name in sys.argv[1:]:
        with open(name) as source:
            result = check(source)
            if not result:
                raise ValueError('No completed detail views')
            print(name,dict(result))
