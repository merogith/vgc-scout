"""Daily deployment checks. The workflow runs discovery before and after collection."""
import gzip
import os
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import secrets
from http.server import BaseHTTPRequestHandler, HTTPServer
import unittest
from scout import SNAPSHOT, collect, report, candidate
from test_scout import event,team

ROOT = Path(__file__).parent.resolve()


class BrowserCheck(BaseHTTPRequestHandler):
    """Serve the generated HTML only, and accept one test status on loopback."""
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path != self.server.path:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Encoding","gzip")
        self.send_header("Content-Length", str(len(self.server.page)))
        self.send_header("Content-Type","text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(self.server.page)

    def do_POST(self):
        if self.path != self.server.path:
            return self.send_error(404)
        self.server.result = self.rfile.read(min(3000,int(self.headers["Content-Length"]))).decode()
        self.send_response(204)
        self.end_headers()


class Quality(unittest.TestCase):
    def test_usage_monitor(self):
        from monitor import measure
        class NoBilling:
            def sql(self,sql):
                raise PermissionError()
        self.assertEqual(measure(NoBilling())["status"],"unavailable")
        class Source:
            def sql(self,sql):
                self.statement=sql
                return self
            def first(self):
                return {"records":3,"units":0.1567,"through":"2026-12-16"}
        source=Source()
        self.assertEqual(measure(source)["dbu"],0.1567)
        self.assertIn("usage_metadata.job_id",source.statement)
        self.assertIn("usage_unit = 'DBU'",source.statement)

    def test_collection_does_not_starve(self):
        def ev(i):
            return dict(event(), id="%024x" % i)
        ids = list(range(1, 52))
        def fake(url):
            if url.startswith("tournaments?"):
                return [ev(i) for i in ids]
            i = int(url.split("/")[1],16)
            return {"details":dict(ev(i), isOnline=i in [1,13,51]),
                    "standings":[team("anon")], "pairings":[]}[url.split("/")[-1]]
        snapshot = collect(fake)
        self.assertIn(ev(13)["id"],[e["id"] for e in snapshot["events"]])
        for _ in range(3):
            snapshot=collect(fake, previous=snapshot["events"], pending=snapshot.get("pending",[]))
        self.assertEqual(len(snapshot["events"]),3)
        self.assertEqual(len(set(snapshot["pending"])),len(snapshot["pending"]))

    def test_more_history(self):
        self.assertTrue(candidate(dict(event(),players=16)))
        self.assertFalse(candidate(dict(event(),players=15)))
        def fake(url):
            if "page=2" in url:
                return [event()]
            if url.startswith("tournaments?"):
                return [dict(event(),game="PTCG")]*250
            return {"details":event(),"standings":[team("anon")],"pairings":[]}[url.split("/")[-1]]
        self.assertEqual(len(collect(fake)["events"]),1)

    def test_quality(self):
        subprocess.run(["node","quality.js"],cwd=ROOT,check=True,timeout=180)

    def test_matchups(self):
        subprocess.run(["node","test_matchups.js"],cwd=ROOT,check=True,timeout=40)

    def test_series(self):
        subprocess.run(["node","test_series.js"],cwd=ROOT,check=True,timeout=60)

    def test_browser(self):
        candidates = [shutil.which(n) for n in ("google-chrome","chromium","msedge")]
        candidates.append(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
        binary=next((x for x in candidates if x and Path(x).exists()),None)
        if not binary:
            if os.environ.get("GITHUB_ACTIONS"):
                self.fail("A Chromium browser is required for daily QA")
            self.skipTest("Browser unavailable locally")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if os.sys.version_info >= (3,10) else tempfile.TemporaryDirectory() as d:
            base=Path(d)
            page=base/"index.html"
            report(json.loads(SNAPSHOT.read_bytes()),page)
            smoke=(ROOT/"smoke.js").read_text(encoding="utf-8")
            # Headless virtual time can expire while a worker is still running.
            # Use a real deadline and wait for the actual smoke script to finish.
            html=page.read_text(encoding="utf-8").replace("</body>","<script>"+smoke.rstrip().removesuffix(";")+
                ".then(()=>fetch(location.pathname,{method:'POST',body:document.documentElement.dataset.qa==='pass'?'pass':document.body.textContent.slice(0,2000)}))</script></body>")
            with HTTPServer(("127.0.0.1",0),BrowserCheck) as server:
                server.timeout=.5
                # Serve the complete self-contained page with the same encoding at both widths.
                server.page=gzip.compress(html.encode(),compresslevel=1)
                for width in (320,1280):
                    server.result=None
                    server.path="/"+secrets.token_hex(16)
                    url=f"http://127.0.0.1:{server.server_port}{server.path}"
                    if os.name=="nt":
                        # Exercise the offline release directly in Edge. Only the test
                        # result goes to the one-use loopback URL for this viewport.
                        offline=html.replace("fetch(location.pathname,{method:",
                            "fetch('"+url+"',{mode:'no-cors',method:")
                        page.write_text(offline,encoding="utf-8")
                        url=page.as_uri()
                    with subprocess.Popen([binary,"--headless=new","--disable-gpu","--no-first-run",
                            "--disable-background-networking","--disable-extensions","--disable-dev-shm-usage",
                            "--user-data-dir="+str(base/("profile"+str(width))),"--window-size="+str(width)+",920",
                            url],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as browser:
                        try:
                            end=time.monotonic()+90
                            while server.result is None and browser.poll() is None and time.monotonic()<end:
                                server.handle_request()
                            self.assertEqual(server.result,"pass",f"Browser QA at {width}px · {server.result}")
                        finally:
                            if browser.poll() is None:
                                browser.terminate()
                                try:
                                    browser.wait(timeout=5)
                                except subprocess.TimeoutExpired:
                                    browser.kill()
