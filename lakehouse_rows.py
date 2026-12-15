"""Shape a small Git snapshot for Databricks. No player accounts are retained."""

SCHEMA = """
event_id STRING, start_utc STRING, event_name STRING, api_format STRING,
regulation_basis STRING, platform STRING, match_format STRING, players INT,
valid_sheets INT, captured_at STRING,
teams ARRAY<STRUCT<sheet_id:INT,placing:INT,roster:ARRAY<STRUCT<
  species:STRING,item:STRING,ability:STRING,nature:STRING,moves:ARRAY<STRING>>>>>,
sets ARRAY<STRUCT<winner_sheet:INT,loser_sheet:INT>>
"""


def event_rows(snapshot):
    if snapshot.get("version") != 1 or not snapshot.get("events"):
        raise ValueError("Expected a non-empty snapshot version 1")
    rows = []
    for e in snapshot["events"]:
        teams = [(i, s["place"], [tuple(m) for m in s["mons"]]) for i, s in enumerate(e["sheets"])]
        results = [tuple(p) for p in e["matches"]]
        if not teams or any(len(t[2]) != 6 for t in teams):
            raise ValueError("Expected six picks per team")
        if any(not (0 <= w < len(teams) and 0 <= l < len(teams) and w != l) for w, l in results):
            raise ValueError("A result points at an invalid sheet")
        rows.append((e["id"], e["date"], e["name"], e["rawFormat"], e["basis"],
                     e["platform"], e["mode"], e["players"], len(teams), snapshot["capturedAt"],
                     teams, results))
    if len(set(r[0] for r in rows)) != len(rows):
        raise ValueError("Duplicate event")
    return rows
