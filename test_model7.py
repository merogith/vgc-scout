import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).parent

def example(i):
    return {'id': f'{i:024x}', 'time': 1796600000+i, 'sig': f'{i:032x}',
            'sides': [{'six':list('abcdef'), 'picks':list('cdef')},
                      {'six':list('ghijkl'), 'picks':list('kg')}],
            'switches':[['a',0,0],['a',1,1],['b',1,1]]}

class BattleIntelligence(unittest.TestCase):
    def test_play_and_preview(self):
        subprocess.run(['node','--test','test_7.cjs'],cwd=ROOT,check=True,timeout=60)

    def test_repeated_games_and_missing_picks(self):
        from model7 import unique, fit
        games=[example(i) for i in range(50)]
        one=unique(games+[dict(example(1),id='c'*24),dict(example(4),sig='9'*32)])
        self.assertEqual(len(one),50)
        model=fit(one)
        self.assertEqual(model['games'],50)
        self.assertEqual(model['lead']['sides'],100)
        self.assertEqual(model['four']['sides'],50)
        self.assertEqual(model['lead']['pairs']['c+d'],[50,50])
        self.assertNotIn('g',model['four']['species'])
        self.assertEqual(model['four']['species']['c'],[50,50])
        self.assertEqual(model['four']['species']['a'],[50,0])
        self.assertGreater(model['switch']['weights'][0],0)
        self.assertEqual(model['switch']['decisions'],150)
        self.assertEqual(model['switch']['actual'],100)
        bad=example(8)
        bad['sides'][0]['picks']=['a','b','c','unknown']
        with self.assertRaises(ValueError):
            unique([bad])

    def test_later_games_and_repeated_roster_pair_are_excluded(self):
        from model7 import split,fit
        games=[example(i) for i in range(32)]
        games[-1]['sides'][0]['six']=['q','b','c','d','e','f']
        games[-1]['switches']=[['q',0,0]]
        games[-2]['sides'].reverse()
        before,later=split(games,games[-2]['time'])
        self.assertEqual(len(before),30)
        self.assertEqual(len(later),1)
        original=fit(before)
        games[-1]['sides'][0]['picks']=['q','f']
        self.assertEqual(original,fit(split(games,games[-2]['time'])[0]))

    def test_calibration_rejects_late_or_invalid_data(self):
        from model7 import calibrate
        rows=[{'date':'2026-12-12','samples':[[1,.56],[0,.54]]*100}]
        fit=calibrate(rows)
        self.assertLess(fit['sim'],.1)
        self.assertGreater(fit['prior'],.5)
        for day in [dict(rows[0],date='2026-12-17'),dict(rows[0],samples=[[1.5,.4]])]:
            with self.assertRaises(ValueError):
                calibrate([day])

    def test_release_scope_and_corruption(self):
        import json
        from hashlib import sha256
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        import model7 as m
        from replay_feed import compressed, encode_games
        with TemporaryDirectory() as d:
            root=Path(d)
            rows=[example(i) for i in range(10)]
            (root/'replaySeed7.gz').write_bytes(compressed(rows))
            (root/'calibration7.json').write_bytes((ROOT/'snapshot/calibration7.json').read_bytes())
            with self.assertRaisesRegex(ValueError,'10,000'):
                m.source({},root)
            seed=[example(i) for i in range(10000)]
            (root/'replaySeed7.gz').write_bytes(compressed(seed))
            daily={'replay65':{'batch':encode_games([{'intel7':seed[1]},{'intel7':example(10001)}])}}
            new,_,digest=m.source(daily,root)
            self.assertEqual(len(new),10001)
            self.assertNotEqual(digest,m.source({},root)[2])
            model=m.fit(rows)
            model.update(digest=digest)
            path=root/'models7.json'
            package={'model':model,'sha256':sha256(m.encode(model)).hexdigest()}
            path.write_bytes(m.encode(package))
            with patch.object(m,'source',return_value=(new,{},digest)):
                self.assertEqual(m.train(daily,root,use_export=True)['origin'],'Databricks')
                model['switch']['bias']=15
                path.write_bytes(m.encode(package))
                with self.assertRaisesRegex(ValueError,'Corrupt'):
                    m.train(daily,root,use_export=True)

    def test_public_training_records_have_no_log_or_player_fields(self):
        from model7 import unique
        for bad in (dict(example(1),player='example'),dict(example(2),log='chat'),
                    dict(example(3),switches=[['a',1<<16,0]])):
            with self.assertRaises(ValueError):
                unique([bad])
