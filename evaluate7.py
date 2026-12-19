"""Time-safe evaluation inputs, run from the project root (see ROADMAP.md)."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from model6 import groups, action_prob
from model65 import category
from model7 import encode, source, validation, ROOT
from hashlib import sha256
from replay_feed import history


def action_priors(snapshot, path):
    games = history(snapshot)
    before = {}
    for d in range(12, 17):
        cutoff = datetime(2026, 12, d, tzinfo=timezone.utc)
        counts = dict(total=[0]*4, groups={}, games=0)
        for g in games:
            if g["time"] >= cutoff.timestamp():
                break
            counts["games"] += 1
            for c, _, _, y, _ in g["rows"]:
                counts["total"][y] += 1
                for tag, _ in groups(category(c, y)):
                    counts["groups"].setdefault(tag, [0]*4)[y] += 1
        before[cutoff.date().isoformat()] = counts
    path.write_bytes(encode(before))


def compare_switches(bundle, snapshot, previous):
    """Align the same observed choices with the pre-cutoff 6.5 action model."""
    later = {g["id"]: g["switches"] for g in bundle["games"]}
    earlier = json.loads(previous.read_bytes())["2026-12-16"]
    matched, rejected, rows = 0, 0, []
    for game in history(snapshot):
        labels = later.get(game["id"])
        if not labels:
            continue
        old = [(c, y) for c, _, _, y, _ in game["rows"] if c["bench"]]
        if len(labels) != len(old) or any(
                who != c["mon"] or int(y == 3) != label or bool(bits & 1) != c["opening"]
                or bool(bits & 4) != c["low"]
                for (who, bits, label), (c, y) in zip(labels, old)):
            rejected += 1
            continue
        matched += 1
        rows.extend([*new, action_prob(earlier, category(c, y))[3]]
                    for new, (c, y) in zip(labels, old))
    return dict(matched=matched, rejected=rejected, rows=rows)


def evaluate(games, calibration, path, snapshot, previous):
    bundle = validation(games, calibration)
    if previous:
        bundle["previous"] = compare_switches(bundle, snapshot, previous)
    print("Trained on", bundle["model"]["games"], "tested on", len(bundle["games"]),
          "excluded", bundle["excluded"], "digest", sha256(encode(bundle["model"])).hexdigest())
    path.write_bytes(encode(bundle))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("out", type=Path)
    p.add_argument("--actions", action="store_true")
    p.add_argument("--compare", type=Path)
    args = p.parse_args()
    snapshot = json.loads((ROOT / "events.json").read_bytes())
    if args.actions:
        action_priors(snapshot, args.out)
    else:
        evaluate(*source({})[:2], args.out, snapshot, args.compare)
