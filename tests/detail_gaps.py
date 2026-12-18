"""Measure per-worker idle gaps in complete Wii U level 3 batches."""
import re
import statistics
import sys

def report(path):
    transfers, gaps = [], []
    current = None
    for line in open(path, errors="replace"):
        match = re.match(r'(\d+);(\d+);(\d+);(\d+):', line)
        if not match:
            continue
        h, m, s, ms = map(int, match.groups())
        now = ((h * 60 + m) * 60 + s) * 1000 + ms
        if 'pano-walk-start.' in line or 'pano-area-start.' in line or ' 1.session' in line:
            current = None
        start = re.search(r'pano-pano-displayed\.(\d+)\.', line)
        if start:
            current = start[1]
            arrival = now
            transfers.clear()
            expected = None
        ready = re.search(r'pano-tiles-ready\.(\d+)\.3\.(\d+)\.', line)
        if ready and current == ready[1]:
            expected = int(ready[2])
        tile = re.search(r'request route=detail .*fetch=(\d+)ms encode=(\d+)ms ok=1 .*worker=(\d+)', line)
        if tile and current:
            fetch, encode, worker = map(int, tile.groups())
            transfers.append((worker, now, fetch + encode))
        end = re.search(r'pano-detail-displayed\.(\d+)\.', line)
        if end and current == end[1]:
            if not expected or len(transfers) != expected:
                print(current, 'excluded, timestamped transfers', len(transfers))
                continue
            last, batch = {}, []
            for worker, finish, duration in transfers:
                if worker in last:
                    batch.append(finish - duration - last[worker])
                last[worker] = finish
            gaps.extend(batch)
            print(current, expected, "tiles, first fetch ms", min(t-d for _,t,d in transfers)-arrival, "total ms", now-arrival, 'median gap ms', statistics.median(batch))
    if gaps:
        print(path, len(gaps), 'gaps, median ms', statistics.median(gaps))

if __name__ == '__main__':
    for path in sys.argv[1:]:
        report(path)
