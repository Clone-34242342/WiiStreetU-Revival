"""Replay completed 28-tile hardware batches with bounded worker counts."""
import heapq
import re
import statistics
import sys


def batches(lines):
    target = None
    for line in lines:
        if 'pano-walk-start.' in line or 'pano-area-start.' in line:
            target = None
        match = re.search(r'pano-pano-displayed\.(\d+)\.', line)
        if match:
            target = match[1]
            tiles = []
            ready = None
        if not target:
            continue
        tile = re.search(r'route=detail priority=1 .*fetch=(\d+)ms .*ok=1 new_connections=(\d+)', line)
        if tile:
            tiles.append(tuple(map(int, tile.groups())))
        if f'pano-tiles-ready.{target}.3.28.' in line:
            ready = int(line.strip().split('.')[-1])
        if f'pano-detail-displayed.{target}.3.' in line and ready and len(tiles)==28:
            yield target, tiles, int(line.strip().split('.')[-1])-ready
            target = None


def replay(tiles, finish, workers, delay, saturated, cpu_scale):
    # Delay is effective stationary time. Model 73 ms pickup and serialized
    # 30 ms image handling. Finish includes measured decode and presentation.
    warm = statistics.median(ms for ms, cold in tiles if not cold)
    slots = [0]*workers
    cpu = 0
    for i, (ms, cold) in enumerate(tiles):
        start = heapq.heappop(slots)
        if i < workers and i >= 2:
            ms += 1600  # penalize extra cold connections
        if saturated:
            ms += min(ms, warm)*(workers/2-1)
        end = start + ms + 73
        cpu = max(cpu, end) + 30*cpu_scale
        heapq.heappush(slots, end)
    return round(delay + max(cpu, max(slots)) + finish*cpu_scale)


if __name__ == '__main__':
    with open(sys.argv[1]) as f:
        cases = list(batches(f))
    assert cases, 'no complete batches'
    for saturated, scale in [(False,1),(True,1),(True,2)]:
        for delay in (500,250):
            print('shared bandwidth', saturated, 'CPU/render scale', scale, 'delay',delay,
                  {n: [replay(t,f,n,delay,saturated,scale) for _,t,f in cases] for n in (2,3,4)})
