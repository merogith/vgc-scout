"""Build a VGC report from the public Limitless Play API. Requires Python 3.9+."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
API = "https://play.limitlesstcg.com/api/"
TITLE = re.compile(r"\bM[- /]D\b", re.I)
SNAPSHOT = ROOT / "snapshot" / "events.json"


def request_json(endpoint):
    request = Request(API + endpoint, headers={"User-Agent": "VGC-Scout/0.1 (public tournament statistics)"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=30) as response:
                remaining = re.search(r"\br=(\d+)", response.headers.get("RateLimit", ""))
                if remaining and int(remaining[1]) < 2:
                    raise RuntimeError("Near the API limit. Try again after the rate window resets.")
                result = json.load(response)
            time.sleep(0.45)
            return result
        except HTTPError as exc:
            if exc.code == 429:
                raise RuntimeError("Limitless rate limit reached. Retry later.") from exc
            if exc.code < 500 or attempt == 2:
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(2 ** (attempt + 1))


def candidate(e):
    return (e.get("game") == "VGC" and e.get("players", 0) >= 30
            and (e.get("format") == "M-D" or TITLE.search(e["name"]) is not None)
            and re.fullmatch("[0-9a-f]{24}", e["id"]) is not None)


def entry(d, standings, pairings):
    """Strip player identifiers. A match references two event-local sheet offsets."""
    sheets, indices = [], {}
    for row in standings:
        team = row.get("decklist")
        if not isinstance(team, list) or len(team) != 6 or not row.get("player"):
            continue
        if not all(isinstance(m, dict) and isinstance(m.get("name"), str)
                   and m["name"].strip() for m in team):
            continue
        mons = sorted([[m["name"].strip(), m.get("item") or "", m.get("ability") or "",
                        m.get("nature") or "", m.get("attacks") or []] for m in team],
                      key=lambda m: m[0])
        if len(set(m[0].casefold() for m in mons)) < 6:
            continue
        if row["player"] in indices:
            raise ValueError("Duplicate player in an event")
        indices[row["player"]] = len(sheets)
        sheets.append({"place": row.get("placing"), "mons": mons})
    matches = []
    for p in pairings:
        a, b, winner = p.get("player1"), p.get("player2"), p.get("winner")
        if a not in indices or b not in indices or a == b or winner not in (a, b):
            continue
        matches.append([indices[winner], indices[b if winner == a else a]])
    phases = list(dict.fromkeys(p.get("mode") or "?" for p in d.get("phases", [])))
    return {"id": d["id"], "name": d["name"], "date": d["date"],
            "players": d["players"], "rawFormat": d.get("format") or "Unspecified",
            "basis": "format" if d.get("format") == "M-D" else "title",
            "platform": d.get("platform") or "Unknown", "mode": " / ".join(phases) or "?",
            "sheets": sheets, "matches": matches, "pairingRows": len(pairings)}


def collect(fetch=request_json):
    events, seen = [], set()
    catalog = fetch("tournaments?game=VGC&limit=100")
    for e in sorted(catalog, key=lambda x: x["date"], reverse=True):
        if not candidate(e) or e["id"] in seen:
            continue
        if len(events) >= 8 or len(seen) >= 12:
            break
        seen.add(e["id"])
        base = "tournaments/" + e["id"] + "/"
        d = fetch(base + "details")
        if (d["id"] != e["id"] or not candidate(d) or not d.get("decklists")
                or not d.get("isPublic") or not d.get("isOnline")):
            continue
        event = entry(d, fetch(base + "standings"), fetch(base + "pairings"))
        if event["sheets"]:
            events.append(event)
    if not events:
        raise RuntimeError("No matching events. Review format filters before replacing the snapshot.")
    return {"version": 1, "events": events}


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def report(data, dest):
    template = (ROOT / "template.html").read_text(encoding="utf-8")
    if template.count("__SCOUT_DATA__") != 1:
        raise ValueError("Expected one data insertion point")
    inline = encode(data).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(template.replace("__SCOUT_DATA__", inline), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Fetch a new sample and replace the saved one")
    parser.add_argument("--output", type=Path, default=ROOT / "site" / "index.html")
    args = parser.parse_args()
    saved = json.loads(SNAPSHOT.read_bytes()) if SNAPSHOT.exists() else None
    data = collect() if args.refresh else saved
    if not data:
        sys.exit("Run python scout.py --refresh to create a snapshot.")
    if args.refresh:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        unchanged = saved and saved.get("events") == data["events"]
        data["capturedAt"] = saved["capturedAt"] if unchanged else now
        data["checkedAt"] = now
    report(data, args.output)
    if args.refresh and saved != data:
        SNAPSHOT.parent.mkdir(exist_ok=True)
        tmp = SNAPSHOT.with_suffix(".tmp")
        tmp.write_text(encode(data) + "\n", encoding="utf-8")
        tmp.replace(SNAPSHOT)
    events = data["events"]
    print(len(events), "events,", sum(len(e["sheets"]) for e in events), "sheets,",
          sum(len(e["matches"]) for e in events), "decisive pairings.")
    print("Report written to", args.output)


if __name__ == "__main__":
    main()
