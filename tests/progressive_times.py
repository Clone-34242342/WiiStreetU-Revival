"""Compare first submitted level 3 tile with completed sphere. Neither measures scanout."""
import re
import sys
from statistics import median

def analyze(lines):
    current = partial = None
    complete, first = [], []
    for line in lines:
        if re.search(r'pano-(walk|area)-start| 1\.session',line):
            current = partial = None
        event = re.search(r'pano-(pano-displayed|partial-ready|detail-displayed)\.(\d+)\.(\d+)\..*?(\d+)\s*$',line)
        if not event:
            continue
        kind, target, level, stamp = event.groups()
        now = int(stamp)
        if kind == 'pano-displayed':
            current, arrival, partial = target,now,None
        elif level=='3':
            if target!=current:
                raise ValueError(('stale or incomplete trace',target,current))
            if kind=='partial-ready':
                if partial is None:
                    partial=now-arrival
            else:
                complete.append(now-arrival)
                if partial is not None:
                    first.append(partial)
                print(target,partial,now-arrival)
                current = partial = None
    print('first tile ms',len(first),median(first) if first else '-', 'full ms',len(complete),median(complete) if complete else '-')

if __name__=='__main__':
    for path in sys.argv[1:]:
        with open(path) as source:
            analyze(source)
