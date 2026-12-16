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
TITLE = re.compile(r"\bM[- /]?D\b", re.I)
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
    return (e.get("game") == "VGC" and e.get("players", 0) >= 16
            and e.get("date","") >= "2026-12-02"
            and "no restrictions" not in e["name"].casefold()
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


def collect(fetch=request_json, previous=(), limit=12, recheck=0, pending=(), start_page=2):
    """Fetch recent events, cycle through older pages and rotate deferred IDs."""
    events = {e["id"]: e for e in previous}
    catalog = fetch("tournaments?game=VGC&limit=250")
    if not isinstance(catalog, list) or not catalog:
        raise RuntimeError("Empty tournament catalog. Keep the last snapshot.")
    next_page = 2
    if len(catalog) == 250 and min(e["date"] for e in catalog) >= "2026-12-02":
        for page in range(max(2,start_page),max(2,start_page)+3):
            older = fetch(f"tournaments?game=VGC&limit=250&page={page}")
            if not isinstance(older,list):
                raise RuntimeError("Invalid history page")
            catalog.extend(older)
            if len(older)<250 or min(e["date"] for e in older)<"2026-12-02":
                break
        else:
            next_page=page+1
    eligible = {e["id"]: e for e in catalog if candidate(e)}
    by_date = sorted(eligible.values(), key=lambda e: e["date"], reverse=True)
    latest = [e["id"] for e in by_date if e["id"] in events][:recheck]
    backlog = list(dict.fromkeys(i for i in pending if re.fullmatch("[0-9a-f]{24}",i) and i not in events))
    new = [e["id"] for e in by_date if e["id"] not in events and e["id"] not in backlog]
    # Reserve room for new arrivals and advance past rejected details on every run.
    queue = new[:4] + backlog + new[4:]
    checked, retry = set(), []
    budget = 3*limit
    for eid in latest + queue:
        if budget < 3 or len(checked)>=limit:
            break
        base = "tournaments/" + eid + "/"
        d = fetch(base + "details")
        budget -= 1
        if (d["id"] != eid or not candidate(d) or not d.get("decklists")
                or not d.get("isPublic") or not d.get("isOnline")):
            if eid not in events:
                retry.append(eid)
            continue
        event = entry(d, fetch(base + "standings"), fetch(base + "pairings"))
        budget -= 2
        checked.add(eid)
        if event["sheets"]:
            events[event["id"]] = event
        elif eid not in events:
            retry.append(eid)
    if not events:
        raise RuntimeError("No matching events. Review format filters before replacing the snapshot.")
    deferred = [i for i in queue if i not in events and i not in retry]+retry
    return {"version": 1, "pending": deferred, "nextPage": next_page,
            "events": sorted(events.values(),key=lambda e:(e["date"],e["id"]),reverse=True)}


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def report(data, dest):
    template = (ROOT / "template.html").read_text(encoding="utf-8")
    for token, name in (("ENGINE", "engine.js"), ("TYPES", "types.json"),
                        ("STUDIO", "studio.js"), ("CHART", "charts.js"), ("DESIGN", "studio.css"),
                        ("MATCH", "matchups.js"), ("LABJS", "lab.js"), ("REFERENCE", "reference.json"),
                        ("LABHTML", "lab.html"), ("LABCSS", "lab.css"),
                        ("SERIES", "series.js"), ("BATTLEJS", "battle.js"),
                        ("BATTLEHTML", "battle.html"), ("BATTLECSS", "battle.css"),
                        ("LICENSE", "SHOWDOWN-LICENSE.txt")):
        template = template.replace("__SCOUT_" + token + "__", (ROOT / name).read_text(encoding="utf-8"))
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
    data = collect(previous=(saved or {}).get("events", []), recheck=2,
                   pending=(saved or {}).get("pending", []),
                   start_page=(saved or {}).get("nextPage", 2)) if args.refresh else saved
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
