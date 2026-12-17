import ast
import json
import re
import sqlite3
import subprocess
from pathlib import Path
import tempfile
import unittest

from lakehouse_rows import event_rows
from scout import SNAPSHOT, candidate, collect, entry, report


def event():
    return dict(id="a"*24, name="Test Reg M-D Cup", players=35, date="2026-12-10T00:00:00Z",
                format="M-C", game="VGC", isPublic=True, isOnline=True, decklists=True,
                phases=[{"mode":"BO3"}])


def team(player, n=6):
    return {"player":player,"name":"Private contestant","placing":None,
            "decklist":[{"name":"Pick"+str(i)} for i in range(n)]}


class TestScout(unittest.TestCase):
    def test_daily_view_includes_absent_species_and_pools_events(self):
        source = Path(__file__).with_name("VGC_Scout.py").read_text(encoding="utf-8")
        statements = [n.value for n in ast.walk(ast.parse(source))
                      if isinstance(n, ast.Constant) and isinstance(n.value, str)
                      and "CREATE OR REPLACE VIEW vgc_scout.daily_usage" in n.value]
        self.assertEqual(len(statements), 1)
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript("""
            ATTACH DATABASE ':memory:' AS vgc_scout;
            CREATE TABLE vgc_scout.events_v1(start_utc TEXT, valid_sheets INT,event_id INT);
            CREATE TABLE vgc_scout.active_ids(event_id INT);
            INSERT INTO vgc_scout.active_ids VALUES (1),(2),(3);
            CREATE TABLE vgc_scout.team_usage(start_utc TEXT, species TEXT, sheets INT, top8_sheets INT);
            INSERT INTO vgc_scout.events_v1 VALUES ('2026-12-01T10:00Z', 20,1),
                ('2026-12-01T18:00Z', 80,2), ('2026-12-02T03:00Z', 30,3),
                ('2026-12-01T13:00Z', 300,4);
            INSERT INTO vgc_scout.team_usage VALUES ('2026-12-01T10:00Z', 'Heatran', 12, 4),
                ('2026-12-01T18:00Z', 'Heatran', 8, 2), ('2026-12-02T03:00Z', 'Rotom', 6, 2);
        """)
        active = next(n.value for n in ast.walk(ast.parse(source)) if isinstance(n,ast.Constant)
                      and isinstance(n.value,str) and 'CREATE OR REPLACE VIEW vgc_scout.active_events' in n.value)
        db.execute(active.replace("CREATE OR REPLACE VIEW", "CREATE VIEW"))
        db.execute(statements[0].replace("CREATE OR REPLACE VIEW", "CREATE VIEW"))
        rows = db.execute("""SELECT event_day, events, teams, appearances, top8_sheets, usage_pct
                            FROM vgc_scout.daily_usage WHERE species='Heatran' ORDER BY event_day""")
        self.assertEqual(rows.fetchall(), [("2026-12-01", 2, 100, 20, 6, 20),
                                            ("2026-12-02", 1, 30, 0, 0, 0)])

    def test_published_engine(self):
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as d:
            page = Path(d) / 'index.html'
            report(json.loads(SNAPSHOT.read_bytes()),page)
            html = page.read_text(encoding="utf-8")
            self.assertTrue('rel="icon" href="data:image/svg+xml' in html, "The offline page needs its own icon")
            scripts = re.findall(r'<script>(.*?)</script>',html,re.S)
            self.assertTrue(scripts)
            for js in scripts:
                subprocess.run(['node','--check'], input=js, encoding='utf-8', check=True)
            self.assertGreaterEqual(len(scripts),2)
            run = subprocess.run(['node'],input=scripts[0]+'\nconsole.log(E.mult("Ground","Heatran"));',
                encoding='utf-8',capture_output=True,check=True)
            self.assertEqual(run.stdout.strip(),'4')
        subprocess.run(["node","test_engine.js"],cwd=root,check=True)
    def test_title_recovery(self):
        e = event()
        self.assertTrue(candidate(e))
        self.assertTrue(candidate(dict(e, name="M/D Open", format="CUSTOM")))
        self.assertTrue(candidate(dict(e, name="Friendly MD")))
        self.assertFalse(candidate(dict(e, name="Friendly M-C", format="M-C")))
        self.assertFalse(candidate(dict(e, name="No restrictions M-D")))
        self.assertFalse(candidate(dict(e, date="2026-11-25T00:00:00Z")))
        self.assertTrue(candidate(dict(e, players=24)))
        self.assertFalse(candidate(dict(e, players=15)))
        self.assertFalse(candidate(dict(e, game="PTCG")))
        self.assertTrue(candidate(dict(e, name="Cup", format="M-D")))

    def test_decisions_only(self):
        standing = [team("alice"), team("bob"), team("no_sheet", 5)]
        pairs = [{"player1":"alice", "player2":"bob", "winner":winner}
                 for winner in ("alice", "bob", 0, -1, None)]
        pairs += [{"player1":"alice","winner":"alice"},
                  {"player1":"bob","player2":"no_sheet","winner":"bob"}]
        parsed = entry(event(), standing, pairs)
        self.assertEqual(len(parsed["sheets"]), 2)
        self.assertEqual(parsed["matches"], [[0, 1],[1, 0]])
        self.assertEqual(parsed["basis"], "title")
        for value in ("alice","bob","Private contestant"):
            self.assertNotIn(value, json.dumps(parsed))

    def test_mixed_format(self):
        e = event()
        e["phases"].insert(0, {"mode":"BO1"})
        self.assertEqual(entry(e,[],[])["mode"],"BO1 / BO3")

    def test_duplicate_listing(self):
        def fake(url):
            if url.startswith("tournaments?"):
                return [event(), event()]
            return {"details":event(),"standings":[team("anon")],"pairings":[]}[url.split("/")[-1]]
        self.assertEqual(len(collect(fake)["events"]), 1)

    def test_empty_refresh(self):
        with self.assertRaises(RuntimeError):
            collect(lambda _: [])

    def test_retains_older_events_and_adds_new(self):
        old = entry(dict(event(), id="b"*24, date="2026-12-03T00:00:00Z"), [team("alice")], [])
        def fake(url):
            if url.startswith("tournaments?"):
                return [event(),event()]
            return {"details":event(),"standings":[team("anon")],"pairings":[]}[url.split("/")[-1]]
        result = collect(fake, previous=[old])
        self.assertEqual([x["id"] for x in result["events"]], ["a"*24,"b"*24])

    def test_old_sheets_are_not_refetched_when_backfilling(self):
        old = [entry(dict(event(), id=("%024x" % i)), [team("old")], []) for i in range(10)]
        def fake(url):
            if url.startswith("tournaments?"):
                return [dict(event(),id="%024x" % i) for i in range(11)]
            return {"details":dict(event(),id="00000000000000000000000a"),
                    "standings":[team("new")],"pairings":[]}[url.split("/")[-1]]
        self.assertEqual(len(collect(fake, previous=old)["events"]),11)

    def test_inline_escaping(self):
        with tempfile.TemporaryDirectory() as d:
            html = Path(d) / "index.html"
            report({"name":"</script><script>window.oops()</script>"}, html)
            self.assertNotIn("<script>window.oops()", html.read_text(encoding="utf-8"))

    def test_snapshot_integrity(self):
        data = json.loads(SNAPSHOT.read_bytes())
        rows = event_rows(data)
        self.assertTrue(rows)
        self.assertEqual(len({r[0] for r in rows}),len(rows))
        for e in data["events"]:
            self.assertTrue(e["players"] >= len(e["sheets"]))
            self.assertGreaterEqual(e["pairingRows"], len(e["matches"]))
            for s in e["sheets"]:
                self.assertEqual(len({m[0].lower() for m in s["mons"]}), 6)
                self.assertTrue(all(isinstance(m[4],list) for m in s["mons"]))


if __name__ == "__main__":
    unittest.main()
