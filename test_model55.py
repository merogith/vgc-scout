import json
import unittest
from pathlib import Path
import subprocess
from model55 import train, channels, learn, board, predict


def team(name, move):
    return [[name, "Life Orb", "Test", "Bold", [move]]] + [
        [n, "", "", "Serious", ["Protect"]] for n in ("Froslass","Heatran","Torkoal","Primarina","Scizor")]


class ForecastQuality(unittest.TestCase):
    def setUp(self):
        self.a, self.b = team("Garchomp", "Earthquake"), team("Salamence", "Tailwind")
        self.days = [dict(id=str(n), date=f"2026-12-{n:02d}T00:00:00Z", rawFormat="M-D",
                          sheets=[dict(mons=self.a),dict(mons=self.b)], matches=[[0,1]]*65)
                     for n in range(1,6)]

    def test_strict_day_and_reversed_counter_features(self):
        history={}
        learn(history,board(self.a),board(self.b))
        left=channels(history,board(self.a),board(self.b))
        right=channels(history,board(self.b),board(self.a))
        self.assertTrue(any(left))
        self.assertNotEqual(left[-1],0)
        for x,y in zip(left,right):
            self.assertAlmostEqual(x,-y)
        x=train({"events":self.days})
        early=train({"events":self.days[:3]})
        self.assertEqual(early["models"][-1],x["models"][2])
        self.assertEqual(x["models"][2]["pairs"],195)
        self.assertGreater(predict(left,x["models"][-1]["weights"]),.5)
        conflict=dict(self.days[1],rawFormat="M-C",id="bad")
        self.assertEqual(x,train({"events":[*self.days,conflict]}))

    def test_no_same_day_leakage_and_order_invariance(self):
        x=train({"events":self.days})
        y=train({"events":list(reversed(self.days))})
        self.assertEqual(x,y)
        extra=dict(self.days[-1],id="extra",matches=[[1,0]]*300)
        z=train({"events":[*self.days,extra]})
        self.assertEqual(x["models"][:-1],z["models"][:-1])
        self.assertEqual(z["models"][-1]["pairs"],625)

    def test_browser_scoring_parity(self):
        h={}
        for _ in range(65):
            learn(h,board(self.a),board(self.b))
        expected=channels(h,board(self.a),board(self.b))
        root=Path(__file__).parent
        program="""const E=require('./engine')(require('./types.json'));
const api=require('./counter55')(E);
const [a,b,e]=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(api.features([e])(a,b)));"""
        output=subprocess.run(["node","-e",program],input=json.dumps([self.a,self.b,self.days[0]]),
                              cwd=root,capture_output=True,text=True,check=True)
        for x,y in zip(expected,json.loads(output.stdout),strict=True):
            self.assertAlmostEqual(x,y,places=9)
