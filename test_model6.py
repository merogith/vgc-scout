import unittest
import subprocess
from pathlib import Path


class Phase6(unittest.TestCase):
    def test_databricks_artifact_and_browser_action_parity(self):
        import json
        from model6 import actions, action_prob
        root=Path(__file__).parent
        games=json.loads((root/"snapshot/turns6.json").read_bytes())["games"]
        published=json.loads((root/"snapshot/models6.json").read_bytes())["actions"]
        self.assertEqual(published,actions(games))
        rows=[row for game in games[published["games"]:] for row in game]
        script="""const R=require('./replays')(require('./reference.json'));
const model=require('./snapshot/models6.json').actions;
const rows=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(rows.map(([name,first,low,previous,bench])=>
  R.predict(model,{name,hp:low?.4:1,previous,bench},first?1:2))));"""
        values=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(rows),
            cwd=root,text=True,timeout=30))
        self.assertEqual(len(values),published["tested"])
        for row,v in zip(rows,values,strict=True):
            for a,b in zip(action_prob(published,row),v,strict=True):
                self.assertAlmostEqual(a,b,places=10)

    def test_replays_and_simulation(self):
        subprocess.run(["node","--test","test_6.cjs"],check=True,cwd=Path(__file__).parent,timeout=90)

    def test_action_learning_excludes_heldout_and_unknown_actions(self):
        from model6 import actions
        games=[[["heatran", 1, 0, -1, 1, 1]] for _ in range(10)]
        games[-1]=[["torkoal", 1, 0, -1, 1, 0]]
        model=actions(games)
        self.assertEqual(model["total"],[0,8,0,0])
        self.assertEqual(model["tested"],2)
        self.assertNotIn("mon:torkoal",model["groups"])
        self.assertEqual(model["groups"]["mon:heatran"],[0,8,0,0])
        with self.assertRaises(ValueError):
            actions([[["test",1,0,-1,1,8]]]*10)

    def test_model_only_learns_after_a_whole_utc_day(self):
        from model6 import train6
        from test_model55 import team
        s=[dict(mons=team("Heatran","Heat Wave")),dict(mons=team("Garchomp","Earthquake"))]
        days=[dict(id=str(n),date=f"2026-12-0{n}",rawFormat="M-D",sheets=s,matches=[[0,1]]*8) for n in range(1,5)]
        series=train6(dict(events=days))
        self.assertEqual(len(series),4)
        self.assertEqual(series[:-1],train6(dict(events=days[:-1])))
        self.assertEqual(series,train6(dict(events=list(reversed(days)))))
        self.assertEqual(series[-1]['pairs'],32)
        self.assertEqual(series,train6(dict(events=days+[dict(days[0],id="ignore",rawFormat="M-B")])))
        self.assertEqual(series[0]['weights'],[0]*8)
