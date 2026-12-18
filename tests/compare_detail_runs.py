"""Compare two single-launch Cemu logs for the same three-step route."""
from pathlib import Path
import re
import statistics
import sys
from street_session import level_three


def read(path, slots):
    text = Path(path).read_text(errors='replace')
    assert text.count('[WSU Trace] 1.session') == 1
    assert f'tile-queue-settings.{slots + 1}.{slots}.' in text
    assert 'request-timeout' not in text
    events = list(level_three(text))
    assert len(events) == 4
    moves = re.findall(r'pano-walk-start\.(\d+)\.-1\.(\d+)', text)
    assert [m[0] for m in moves] == [e[0] for e in events[1:]]
    walks = []
    for target, start in moves:
        arrival = re.search(r'pano-pano-displayed\.'+target+r'\.\d+\.\d+\.(\d+)', text)
        walks.append(int(arrival[1])-int(start))
        assert f'pano-tiles-ready.{target}.3.28.' in text
    workers = re.findall(r'route=detail priority=1 .*?fetch=(\d+)ms .*?ok=1 .*?worker=(\d+)', text)
    assert len(workers) == 84 and len(set(w for _,w in workers)) == slots
    assert min(int(t) for t,_ in workers) >= 465
    assert set(re.findall(r'route=step priority=0 .*?worker=(\d+)', text)) <= {'2','3'}
    detail = [e[-1] for e in events[1:]]
    print(slots, 'slots, walk ms', walks, 'detail ms', detail, 'median', statistics.median(detail))
    return [e[0] for e in events], detail


if __name__ == '__main__':
    a, before = read(sys.argv[1], 2)
    b, after = read(sys.argv[2], 4)
    assert a == b
    print('Matched savings in ms', [x-y for x,y in zip(before,after)])
