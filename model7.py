"""Anonymous M-D preview, voluntary switch and result models. Standard library only."""
import gzip
import json
import math
import re
from collections import defaultdict
from datetime import date, datetime, timezone
from hashlib import sha256
from itertools import combinations
from pathlib import Path

VERSION = "md-7.5"
ROOT = Path(__file__).parent / "snapshot"


def encode(value):
    return json.dumps(value, separators=(",", ":"), sort_keys=True, allow_nan=False).encode()


def unique(games):
    ids, traces, clean = set(), set(), []
    for g in sorted(games, key=lambda x: (x["time"], x["id"])):
        if (set(g) != {"time", "id", "sig", "sides", "switches"}
                or not re.fullmatch("[a-f0-9]{24}", g["id"])
                or not re.fullmatch("[a-f0-9]{32}", g["sig"])
                or type(g["time"]) is not int or len(g["sides"]) != 2):
            raise ValueError("Invalid M-D preview record")
        offered = set()
        for side in g["sides"]:
            six, picks = side["six"], side["picks"]
            if (set(side) != {"six", "picks"} or len(six) != 6 or len(set(six)) != 6
                    or any(not re.fullmatch("[a-z0-9]{1,48}", m) for m in six)
                    or not 2 <= len(picks) <= 4 or len(picks) != len(set(picks))
                    or not set(picks).issubset(six)):
                raise ValueError("Invalid revealed members")
            offered.update(six)
        for who, mask, label in g["switches"]:
            if (who not in offered or type(mask) is not int or not 0 <= mask < 65536
                    or type(label) is not int or label not in (0, 1)):
                raise ValueError("Invalid switch feature")
        if g["id"] not in ids and g["sig"] not in traces:
            clean.append(g)
        ids.add(g["id"])
        traces.add(g["sig"])
    return clean


def split(games, cutoff):
    def matchup(g):
        return tuple(sorted(tuple(sorted(s["six"])) for s in g["sides"]))
    rows = unique(games)
    train = [g for g in rows if g["time"] < cutoff]
    seen = {matchup(g) for g in train}
    return train, [g for g in rows if g["time"] >= cutoff and matchup(g) not in seen]


def preview(rows, size):
    counts, pairs, versus = (defaultdict(lambda: [0, 0]) for _ in range(3))
    total = 0
    for g in rows:
        for i, side in enumerate(g["sides"]):
            if len(side["picks"]) < size:
                continue
            total += 1
            chosen = set(side["picks"][:size])
            for a in side["six"]:
                yes = int(a in chosen)
                counts[a][0] += 1
                counts[a][1] += yes
                for b in g["sides"][1-i]["six"]:
                    row = versus[a + ">" + b]
                    row[0] += 1
                    row[1] += yes
            for a, b in combinations(sorted(side["six"]), 2):
                row = pairs[a + "+" + b]
                row[0] += 1
                row[1] += int(a in chosen and b in chosen)
    return dict(sides=total, species=dict(counts),
                pairs={k: v for k, v in pairs.items() if v[0] >= 16},
                vs={k: v for k, v in versus.items() if v[0] >= 32})


def switches(rows):
    # Penalized logistic regression on identical board states grouped by count.
    data, freq = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0])
    for g in rows:
        for who, mask, switch in g["switches"]:
            for row in (data[who, mask], freq[who]):
                row[0] += 1
                row[1] += switch
    n = sum(v[0] for v in freq.values())
    k = sum(v[1] for v in freq.values())
    index = {x: 17+i for i, x in enumerate(sorted(x for x, v in freq.items() if v[0] >= 24))}
    pairs = [(i,j) for i in [0,1,2,4,5,6,7,8,11,15] for j in [2,3,5,6,8,9,10,11,12,14,15] if i<j]
    start = 17 + len(index)
    w = [math.log((k+1)/(n-k+1))] + [0.] * (16+len(index)+len(pairs))
    # Sparse columns support coordinate updates without a dense matrix or a library dependency.
    columns = [[] for _ in w]
    logits = []
    for (who, bits), (count, yes) in sorted(data.items()):
        features = [0] + [i+1 for i in range(16) if bits & (1 << i)]
        if who in index:
            features.append(index[who])
        features.extend(start+j for j,(a,b) in enumerate(pairs) if bits & (1<<a) and bits & (1<<b))
        idx=len(logits)
        logits.append(w[0])
        for f in features:
            columns[f].append((idx,count,yes))
    penalty=[.01]+[3.]*16+[6.]*len(index)+[22.]*len(pairs)
    for _ in range(9):
        for i,col in enumerate(columns):
            grad,curv=-penalty[i]*w[i],penalty[i]
            for idx,count,yes in col:
                p=1/(1+math.exp(-logits[idx]))
                grad+=yes-count*p
                curv+=count*p*(1-p)
            step=max(-1.,min(1.,grad/curv))
            w[i]+=step
            for idx,_,_ in col:
                logits[idx]+=step
    return dict(decisions=n, actual=k, bias=round(w[0], 7),
                weights=[round(x, 7) for x in w[1:17]],
                interactions={f"{a},{b}":round(w[start+j],7) for j,(a,b) in enumerate(pairs)},
                offsets={m: round(w[i], 7) for m, i in index.items()}, species=dict(freq))


def fit(rows):
    def day(t):
        return datetime.fromtimestamp(t, timezone.utc).date().isoformat()
    return dict(version=VERSION, games=len(rows), fromDay=day(rows[0]["time"]),
                through=day(rows[-1]["time"]), lead=preview(rows, 2), four=preview(rows, 4),
                switch=switches(rows))


def calibrate(days):
    # All rows are winner-oriented. Symmetry gives the same squared error for each loser.
    samples = []
    for day in days:
        if date.fromisoformat(day["date"]) >= date(2026, 12, 17):
            raise ValueError("Evaluation date cannot be used to calibrate")
        for raw, prior in day["samples"]:
            if not (0 <= raw <= 1 and 0 <= prior <= 1):
                raise ValueError("Invalid input score")
            samples.append((raw-.5, prior-.5))
    if not samples:
        raise ValueError("No calibration sets")
    aa = sum(a*a for a, b in samples) + 2
    ab = sum(a*b for a, b in samples)
    bb = sum(b*b for a, b in samples) + 3
    ay = sum(a*.5 for a, b in samples)
    by = sum(b*.5 for a, b in samples) + 3
    def loss(a, b):
        return aa*a*a + 2*ab*a*b + bb*b*b - 2*ay*a - 2*by*b
    a, b = min(((i/100, j/100) for i in range(101) for j in range(101-i)),
               key=lambda x: loss(*x))
    return dict(n=len(samples), through=max(d["date"] for d in days), sim=a, prior=b)


def source(snapshot, root=ROOT):
    from replay_feed import decode_games
    rows = json.loads(gzip.decompress((root / "replaySeed7.gz").read_bytes()))
    batch = snapshot.get("replay65", {}).get("batch")
    if batch:
        rows.extend(x["intel7"] for x in decode_games(batch) if "intel7" in x)
    rows = unique(rows)
    if len(rows) < 10000:
        raise ValueError("Phase 7 needs at least 10,000 distinct games")
    calibration = json.loads((root / "calibration7.json").read_bytes())
    fingerprint = sha256(encode([VERSION, rows, calibration])).hexdigest()
    return rows, calibration, fingerprint


def validation(rows, calibration):
    cutoff = datetime(2026, 12, 16, tzinfo=timezone.utc)
    earlier, later = split(rows, cutoff.timestamp())
    if not earlier or not later or earlier[-1]["time"] >= later[0]["time"]:
        raise ValueError("Invalid training and validation window")
    model = fit(earlier)
    model["calibration"] = calibrate(calibration["days"])
    return dict(model=model, games=later, excluded=len(rows)-len(earlier)-len(later))


def train(snapshot, root=ROOT, use_export=False):
    rows, calibration, fingerprint = source(snapshot, root)
    path = root / "models7.json"
    if use_export and path.is_file():
        bundle = json.loads(path.read_bytes())
        if bundle["model"]["digest"] == fingerprint:
            if sha256(encode(bundle["model"])).hexdigest() != bundle["sha256"]:
                raise ValueError("Corrupt Databricks model export")
            return dict(bundle["model"], origin="Databricks")
    model = fit(rows)
    model.update(calibration=calibrate(calibration["days"]), digest=fingerprint)
    return dict(model, origin="Daily refresh") if use_export else model
