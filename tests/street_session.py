"""Summarize WSU console logs, separating launches and interrupted steps."""
import re
import statistics
import sys
from collections import Counter


def summary(values):
    if not values:
        return "none"
    return (f"{len(values)} samples, median {statistics.median(values):g} ms, "
            f"max {max(values)} ms, over 3 s {sum(v > 3000 for v in values)}")


def level_three(session):
    """Pair each refinement with its visible arrival, excluding interrupted moves."""
    current = start = None
    for line in session.splitlines():
        if "[WSU Trace]" not in line:
            continue
        if "pano-walk-start." in line or "pano-area-start." in line:
            current = start = None
        event = re.search(r"pano-(pano-displayed|detail-started|detail-displayed)\.(\d+)\.(\d+)\..*?(\d+)\s*$", line)
        if not event:
            continue
        kind, target, level, stamp = event.groups()
        stamp = int(stamp)
        if kind == "pano-displayed":
            current, arrival, start = target, stamp, None
        elif current == target and level == "3":
            if kind == "detail-started":
                start = stamp
            elif start is not None and arrival <= start <= stamp:
                yield target, start - arrival, stamp - start, stamp - arrival
                current = start = None


def report(session):
    # HOME suspends script polling while native transfers can still finish.
    # Only count the uninterrupted foreground portion of a launch.
    session = re.split(r"DRC HOME Button Pressed!|Received Background Switch request", session, 1)[0]
    pending = None
    durations = []
    by_cancel = {True: [], False: []}
    canceled = False
    interrupted = 0
    events = Counter()
    for line in session.splitlines():
        if "[WSU Trace]" not in line:
            continue
        if pending and "discarded detail worker=" in line:
            canceled = True
        match = re.search(r'\d+\.(pano-walk-start|pano-pano-displayed|pano-area-start)\.(\d+)\..*\.(\d+)\s*$', line)
        if match:
            event, target, time = match.groups()
            if pending:
                if event == "pano-pano-displayed" and target == pending[0]:
                    durations.append(int(time) - pending[1])
                    by_cancel[canceled].append(durations[-1])
                else:
                    interrupted += 1
            canceled = False
            pending = (target, int(time)) if event == "pano-walk-start" else None
        for name in ("walk-tile-retry", "pano-detail-retry", "pano-detail-fallback", "walk-skip-prefetch", "request-timeout", "arrival-banner-request",
                     "arrival-banner-open", "street-guide-visible", "canceled active panorama tile"):
            if name in line:
                events[name] += 1
    print("Walk", summary(durations), "unmatched", interrupted + int(bool(pending)))
    if by_cancel[True]:
        print("Walk with detail discarded before display", summary(by_cancel[True]))
        print("Walk without recorded discard", summary(by_cancel[False]))
    details = list(level_three(session))
    for label, index in (("Arrival to detail marker", 1), ("Detail marker to display", 2), ("Total to level 3", 3)):
        print(label, summary([row[index] for row in details]))
    print("Detail transfers by worker", dict(Counter(re.findall(
        r"request route=detail .*?ok=1 .*?worker=(\d+)", session))))
    steps = re.findall(r"request route=step priority=0 queue=(\d+)ms fetch=(\d+)ms .*?ok=1 new_connections=(\d+)", session)
    if steps:
        print("Walking tile queue", summary([int(row[0]) for row in steps]))
        print("Walking tile fetch", summary([int(row[1]) for row in steps]))
        print("Reused connections", sum(row[2] == "0" for row in steps), "of", len(steps))
    # Only associate a cancellation with the next step on that same worker.
    pending_discard = set()
    after_cancel = []
    for line in session.splitlines():
        drop = re.search(r"discarded detail worker=(\d+) finished=0", line)
        if drop:
            pending_discard.add(drop[1])
        req = re.search(r"request route=step .*?fetch=(\d+)ms .*?ok=(\d+) new_connections=(-?\d+) worker=(\d+)", line)
        if req and req[4] in pending_discard:
            pending_discard.remove(req[4])
            after_cancel.append(tuple(map(int, req.groups()[:3])))
    if after_cancel:
        print("First walking tile per worker after abort", summary([t for t, ok, _ in after_cancel if ok]),
              "new connections", sum(n > 0 for _, _, n in after_cancel),
              "failed", sum(not ok for _, ok, _ in after_cancel))
    discarded = re.findall(r"discarded detail worker=\d+ finished=(\d+) wait=(\d+)ms", session)
    if discarded:
        print("Discarded transfers drained", sum(row[0] == "1" for row in discarded),
              "of", len(discarded), summary([int(row[1]) for row in discarded]))
    for route in ("meta", "step", "detail", "tile"):
        waits = re.findall(r"request delivery route=" + route + r" wait=(\d+)ms", session)
        print(route, "delivery", summary(list(map(int, waits))))
    print(dict(events))


if __name__ == "__main__":
    for path in sys.argv[1:]:
        with open(path, errors="replace") as log:
            for i, session in enumerate(re.split(r"\[WSU Trace\] 1\.session\b", log.read())):
                if i and "[WSU Trace]" in session:
                    print(path, "session", i)
                    report(session)
