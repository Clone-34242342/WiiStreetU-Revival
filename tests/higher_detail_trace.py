"""Check complete high-detail binds, preserving levels across gradual steps."""
import re
import sys
from collections import Counter

def check(lines):
    counts, partial, decoded = {}, {}, {}
    completed = 0
    current = None
    for line in lines:
        if re.search(r'pano-(walk|area)-start| 1\.session', line):
            current = None
            partial.clear()
            decoded.clear()
            counts.clear()
        event = re.search(r'pano-(pano-displayed|tiles-ready|partial-ready|detail-decoded|detail-displayed)\.(\d+)\.(\d+)\.(.*)', line)
        if event:
            kind, pid, level, rest = event.groups()
            key = pid, level
            stamp = int(rest.strip().split('.')[-1])
            if kind == 'pano-displayed':
                current, arrival = pid, stamp
                continue
            if level not in ('1','2','3','4','5'):
                continue
            if kind == 'tiles-ready':
                counts[key] = int(rest.split('.')[0])
                continue
            if pid != current:
                raise ValueError(('unexpected panorama or incomplete trace', key, current))
            if kind == 'partial-ready':
                partial[key] = stamp - arrival
            elif kind == 'detail-decoded':
                decoded[key] = Counter()
            elif kind == 'detail-displayed':
                grid = decoded.pop(key)
                w = max(x for x,y in grid)+1
                h = max(y for x,y in grid)+1
                if counts.get(key) != w*h or grid != Counter((x,y) for x in range(w) for y in range(h)):
                    raise ValueError(('missing or duplicated tile, or incomplete log', key, counts.get(key), grid))
                print(pid, level, w*h, partial.pop(key,None), stamp-arrival)
                completed += 1
        tex = re.search(r'texture-out\.\d+\.([12345])\.(\d+)\.(\d+)\.',line)
        if tex and (current, tex[1]) in decoded:
            decoded[current, tex[1]][int(tex[2]),int(tex[3])] += 1
    if not completed:
        raise ValueError('No complete detail binds')

if __name__ == '__main__':
    with open(sys.argv[1]) as stream:
        check(stream)
