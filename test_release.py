import unittest
from pathlib import Path
import subprocess
from scout import collect,entry
from test_scout import event,team

class Release(unittest.TestCase):
    def test_audit(self):
        subprocess.run(["node","--test","test_audit.cjs"],cwd=Path(__file__).parent,check=True,timeout=90)

    def test_imports_and_simulation(self):
        subprocess.run(["node","--test","test_release.cjs"],cwd=Path(__file__).parent,check=True,timeout=90)

    def test_phase5(self):
        subprocess.run(["node","--test","test_phase5.cjs"],cwd=Path(__file__).parent,check=True,timeout=90)

    def test_phase55(self):
        subprocess.run(["node","--test","test_55.cjs"],cwd=Path(__file__).parent,check=True,timeout=90)

    def test_recheck_excludes_withdrawn_and_changed_events(self):
        d=dict(event(),format="M-D")
        old=entry(d,[team("anon")],[])
        other=dict(old,id="b"*24)
        for change in (dict(isPublic=False),dict(decklists=False),dict(format="M-C"),
                       dict(name="Reg M-C",format="M-C"),dict(isOnline=False)):
            def lookup(url):
                return [d] if url.startswith("tournaments?") else {**d,**change}
            result=collect(lookup,previous=[old,other],recheck=1)
            self.assertEqual([x["id"] for x in result["events"]],[other["id"]])
            self.assertIn(d["id"],result["withdrawn"])

    def test_rotation_checks_older_events_and_handles_missing_details(self):
        from urllib.error import HTTPError
        old=[entry(dict(event(),id="%024x"%i),[team("anon")],[]) for i in range(12)]
        def lookup(url):
            if url.startswith("tournaments?"):
                return [dict(event(),game="PTCG")]
            raise HTTPError(url,404,"missing",None,None)
        result=collect(lookup,previous=old,rotate=3)
        self.assertEqual(len(result["events"]),9)
        self.assertEqual(len(result["withdrawn"]),3)
        def outage(url):
            if url.startswith("tournaments?"):
                return [dict(event(),game="PTCG")]
            raise HTTPError(url,503,"outage",None,None)
        with self.assertRaises(HTTPError):
            collect(outage,previous=old,rotate=2)
