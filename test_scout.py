import json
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
    def test_title_recovery(self):
        e = event()
        self.assertTrue(candidate(e))
        self.assertTrue(candidate(dict(e, name="M/D Open", format="CUSTOM")))
        self.assertFalse(candidate(dict(e, name="Friendly MD")))
        self.assertFalse(candidate(dict(e, players=29)))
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

    def test_inline_escaping(self):
        with tempfile.TemporaryDirectory() as d:
            html = Path(d) / "index.html"
            report({"name":"</script><script>window.oops()</script>"}, html)
            self.assertNotIn("<script>window.oops()", html.read_text(encoding="utf-8"))

    def test_snapshot_integrity(self):
        data = json.loads(SNAPSHOT.read_bytes())
        rows = event_rows(data)
        self.assertTrue(1 <= len(rows) <= 8)
        for e in data["events"]:
            self.assertTrue(e["players"] >= len(e["sheets"]))
            self.assertGreaterEqual(e["pairingRows"], len(e["matches"]))
            for s in e["sheets"]:
                self.assertEqual(len({m[0].lower() for m in s["mons"]}), 6)
                self.assertTrue(all(isinstance(m[4],list) for m in s["mons"]))


if __name__ == "__main__":
    unittest.main()
