import json
from pathlib import Path
import subprocess
import unittest

ROOT=Path(__file__).parent

class Phase75(unittest.TestCase):
    def test_publisher_waits_for_daily_collection_and_blocks_on_timeout(self):
        from promote75 import wait_for_refresh
        from unittest.mock import Mock
        pause=Mock()
        runs=Mock(side_effect=[[{"status":"in_progress"}],[{"status":"queued"}],[{"status":"completed"}]])
        self.assertTrue(wait_for_refresh(runs,pause,3))
        self.assertEqual(pause.call_count,2)
        self.assertFalse(wait_for_refresh(lambda:[],pause,1))
        with self.assertRaises(TimeoutError):
            wait_for_refresh(lambda:[{"status":"pending"}],pause,2)

    def test_promotion_rejects_mismatched_training_or_damaged_exports(self):
        import base64,gzip,hashlib
        from promote75 import unpack,validate_inputs
        body=b'{"version":2}'
        obj=dict(payload=base64.b64encode(gzip.compress(body)).decode(),digest=hashlib.sha256(body).hexdigest())
        self.assertEqual(unpack(obj),dict(version=2))
        with self.assertRaises(ValueError):unpack(dict(obj,digest="0"*64))
        meta={'version':1,'events_sha256':hashlib.sha256(b'events\n').hexdigest(),
              'seed_sha256':hashlib.sha256(b'seed').hexdigest()}
        validate_inputs(meta,b'events\r\n',b'seed')
        with self.assertRaises(ValueError):validate_inputs(meta,b'different',b'seed')
        with self.assertRaises(ValueError):validate_inputs(meta,b'events\n',b'bad')

    def test_promotion_refuses_wrong_job_or_source(self):
        from promote75 import check_run, JOB, REMOTE
        run=dict(job_id=JOB,state={'result_state':'SUCCESS'},
                 tasks=[{'run_id':74,'state':{'result_state':'SUCCESS'},
                         'git_source':{'git_url':REMOTE,'git_branch':'main'},
                         'notebook_task':{'source':'GIT','notebook_path':'VGC_Scout.py'}}])
        self.assertEqual(check_run(run),74)
        for bad in [dict(run,job_id=1),dict(run,tasks=[dict(run["tasks"][0],git_source={'git_url':'other'})]),
                    dict(run,tasks=[]),dict(run,state={'result_state':'FAILED'})]:
            with self.assertRaises(ValueError):check_run(bad)

    def test_javascript(self):
        subprocess.run(["node","--test","test_75.cjs"],cwd=ROOT,check=True,timeout=60)

    def test_compact_seed_and_features(self):
        import replay_feed as rf
        meta=json.loads((ROOT/'snapshot/example6.json').read_bytes())
        payload=dict(log=meta['log'],id='gen9championsvgc2026regmd-92348191',time=1798000000)
        code="const g=require('./pack65.cjs')(JSON.parse(require('fs').readFileSync(0,'utf8'))); console.log(JSON.stringify([require('./pack75.cjs')(g),g.rows]))"
        row,labels=json.loads(subprocess.check_output(['node','-e',code],input=json.dumps(payload).encode(),cwd=ROOT))
        self.assertEqual(rf.expand75(row)['rows'],labels)
        row[3][0][4]=64
        with self.assertRaises(ValueError): rf.expand75(row)

    def test_phase75_window(self):
        from replay_feed import history
        from model65 import fingerprint
        import hashlib
        sample=history({})
        self.assertGreaterEqual(len(sample),10000)
        self.assertGreaterEqual(sum(any(r[4] for r in g['rows']) for g in sample),10000)
        self.assertEqual(len(sample),len({g["id"] for g in sample}))
        self.assertEqual(len(sample),len({g["sig"] for g in sample}))
        for rows in [[],sample[:1],sample[:263]]:
            self.assertEqual(fingerprint(rows),hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(',',':')).encode()).hexdigest())

    def test_interactions_and_rare_states(self):
        from model7 import switches
        rows=[{'switches':[['a',0,0],['a',1,1],['a',256,1],['a',257,0],['b',0,0]]} for _ in range(90)]
        fit=switches(rows)
        self.assertEqual(fit['decisions'],450)
        self.assertEqual(fit['actual'],180)
        self.assertLess(fit['interactions']['0,8'],0)
