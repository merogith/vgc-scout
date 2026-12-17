import json
from pathlib import Path
import subprocess
import unittest


class PolicyTests(unittest.TestCase):
    def test_tournament_scope_uses_only_completed_dates(self):
        from model65 import tournament_series
        from test_model55 import team
        s=[dict(mons=team("Heatran","Heat Wave")),dict(mons=team("Garchomp","Earthquake"))]
        days=[dict(id=str(n),date=f"2026-12-0{n}",rawFormat="M-D",sheets=s,matches=[[0,1]]*8) for n in range(1,5)]
        series=tournament_series({"events":days})
        self.assertEqual(len(series),4)
        self.assertEqual(series[:-1],tournament_series({"events":days[:-1]}))
        self.assertEqual(series,tournament_series({"events":days[::-1]}))
        self.assertEqual(series[-1]['pairs'],32)
        self.assertEqual(series[0]['weights'],[0]*8)
        self.assertGreater(sum(series[-1]['weights']),0)
        self.assertEqual(series,tournament_series({"events":days+[dict(days[0],id="ignore",rawFormat="M-B")]}))

    def test_holdout_has_no_effect_on_training(self):
        from model65 import train_policy
        c=dict(mon="heatran",fresh=True,opening=True,bench=True,low=False,previous=-1,last="",
               seen=[],ally="a",left="b",right="c")
        row=[c,"earthpower","a",0,[0,1,0,0,0,0,0,0]]
        games=[dict(id=str(n),time=n,rows=[row]*3) for n in range(20)]
        a=train_policy(games)
        games[-1]["rows"]=[[dict(c,mon="unseen"),"protect","self",1,[]]]
        b=train_policy(games)
        self.assertEqual(a["counts"],b["counts"])
        self.assertEqual(a["weights"],b["weights"])
        self.assertNotIn("m:unseen",b["counts"])
        self.assertEqual(b["actions"]["games"],17)
        self.assertEqual(b["counts"]["m:heatran"]["earthpower"],51)

    def test_daily_ingestion_and_service_outage(self):
        import replay_feed as feed
        sample=json.loads((Path(__file__).parent/"snapshot/example6.json").read_bytes())
        replay=dict(sample,uploadtime=1797530283)
        seen=feed.refresh({},lambda known:[replay])
        self.assertEqual(seen['state'],'current')
        self.assertIn(seen['added'],(0,1))
        second=feed.refresh(dict(replay65=seen),lambda known:[replay])
        self.assertEqual(second['added'],0)
        self.assertEqual(second['batch'],seen['batch'])
        def unavailable(known):
            raise TimeoutError()
        stale=feed.refresh(dict(replay65=second),unavailable)
        self.assertEqual(stale['state'],'deferred')
        self.assertEqual(stale['batch'],second['batch'])
        self.assertEqual(stale['checked'],second['checked'])

    def test_move_prediction(self):
        subprocess.run(["node","--test","test_65.cjs"],cwd=Path(__file__).parent,check=True,timeout=90)

    def test_replay_history_is_deduplicated_and_chronological(self):
        from replay_feed import merge, encode_games, decode_games
        games=[dict(id=str(n).zfill(24),sig=str(n).zfill(32),time=n,rows=[1,2,3]) for n in range(10)]
        same=dict(games[0],id="b"*24)
        combined=merge(games[:5],[same,*games[3:][::-1]])
        self.assertEqual(combined,games)
        self.assertEqual(decode_games(encode_games(combined)),games)
        self.assertEqual(merge(games,[],limit=2),games[-2:])
        with self.assertRaises(ValueError):
            decode_games("bad input")

    def test_collector_declines_private_and_duplicate_replays(self):
        from replay_feed import ids, safe
        fmt='gen9championsvgc2026regmd'
        key=fmt+'-1234567'
        self.assertEqual(ids([dict(id=key),dict(id=key),dict(id=key+'pw'),dict(id=fmt+'-8888888',private=1)],fmt),[key])
        x=dict(id=key,formatid=fmt,uploadtime=900,private=0,log='|gametype|doubles')
        self.assertTrue(safe(x,key))
        for change in (dict(id='other'),dict(private=1),dict(password='secret'),dict(formatid='gen9ou')):
            self.assertFalse(safe(dict(x,**change),key))

    def test_target_learner_favors_the_observed_direction(self):
        from model65 import fit_targets
        rows=[[0,1,0,0,0,0,0,0]]*40
        w=fit_targets(rows)
        self.assertGreater(w[1],0)
        self.assertEqual(w[0],0)
