"""Verify the latest successful training run before updating the two aggregate models."""
import argparse
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import time

ROOT = Path(__file__).resolve().parent
SNAP = ROOT / "snapshot"
JOB = 396115277214252
REMOTE = "https://github.com/merogith/vgc-scout"
FILES = ["snapshot/models65.json", "snapshot/models7.json"]


def check_run(run):
    tasks = run.get("tasks", [])
    task = tasks[0] if len(tasks) == 1 else {}
    source = task.get("git_source") or {}
    notebook = task.get("notebook_task") or {}
    if (run.get("job_id") != JOB or run.get("state", {}).get("result_state") != "SUCCESS"
            or source.get("git_url") not in (REMOTE, REMOTE + ".git")
            or source.get("git_branch") != "main" or notebook.get("notebook_path") != "VGC_Scout.py"
            or notebook.get("source") != "GIT" or task.get("state", {}).get("result_state") != "SUCCESS"):
        raise ValueError("Expected the successful main-branch VGC Scout training job")
    return task["run_id"]


def unpack(info):
    body = gzip.decompress(base64.b64decode(info["payload"], validate=True))
    if sha256(body).hexdigest() != info["digest"]:
        raise ValueError("Damaged Databricks model export")
    return json.loads(body)


def validate_inputs(meta, events, seed):
    if (meta["version"] != 1 or meta["events_sha256"] != sha256(events.replace(b"\r\n", b"\n")).hexdigest()
            or meta["seed_sha256"] != sha256(seed).hexdigest()):
        raise ValueError("Training snapshot is stale or incompatible")


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), sort_keys=True, allow_nan=False).encode()


def verify(policy, battle):
    import model65
    import model7
    from replay_feed import history
    data = json.loads((SNAP / "events.json").read_bytes())
    # Regenerate from this exact snapshot. A matching checksum on an untrusted
    # payload alone does not establish that its contents are safe to publish.
    games = history(data)
    if encode(model65.train65(data, games)) != encode(policy):
        raise ValueError("Move or target parameters differ from the independent fit")
    if policy["policy"]["targetGames"] < 10000:
        raise ValueError("Insufficient games containing genuine two-foe target choices")
    del games
    if encode(model7.train(data)) != encode(battle):
        raise ValueError("Switch or preview parameters differ from the independent fit")
    print("Verified", policy["policy"]["actions"]["games"], "move histories,",
          policy["policy"]["targetGames"], "target histories and", battle["games"], "previews", flush=True)


def get_result(run_id=None):
    from databricks.sdk import WorkspaceClient
    workspace = WorkspaceClient(profile="vgc-scout")
    if run_id is None:
        run_id = next(iter(workspace.jobs.list_runs(job_id=JOB, limit=1))).run_id
    run = workspace.jobs.get_run(run_id=run_id)
    task = check_run(run.as_dict())
    output = workspace.jobs.get_run_output(run_id=task).notebook_output
    if not output or output.truncated or not output.result:
        raise ValueError("Incomplete notebook result")
    return task, json.loads(output.result), run.tasks[0].git_source.git_snapshot.used_commit


def git(*args):
    return subprocess.check_output(["git", "-c", "credential.helper=", "-c",
        "credential.helper=!gh auth git-credential", *args], cwd=ROOT, text=True).strip()


def recent_runs():
    return json.loads(subprocess.check_output([
        "gh","run","list","-R","merogith/vgc-scout","--branch","main",
        "--workflow","scout.yml","--limit","10","--json","headSha,conclusion,status"],text=True))


def wait_for_refresh(read=recent_runs, pause=time.sleep, attempts=31):
    """Avoid racing the scheduled job's snapshot commit, including during a long fit."""
    for i in range(attempts):
        if all(r["status"]=="completed" for r in read()):
            return i>0
        if i+1 < attempts:
            if not i:
                print("Waiting for the current GitHub refresh",flush=True)
            pause(30)
    raise TimeoutError("GitHub refresh still active. No model files were changed.")


def promote(run_id=None):
    if (git("remote", "get-url", "--all", "origin") != REMOTE+".git"
            or git("remote", "get-url", "--push", "--all", "origin") != REMOTE+".git"
            or git("branch", "--show-current") != "main" or git("status", "--porcelain")):
        raise ValueError("Requires a clean production checkout on main")
    wait_for_refresh()
    git("pull", "--ff-only", "origin", "main")
    head = git("rev-parse", "HEAD")
    if head != git("rev-parse", "origin/main"):
        raise ValueError("Local-only commits cannot be promoted")
    task, result, revision = get_result(run_id)
    if not revision or git("rev-parse",revision)!=revision:
        raise ValueError("Invalid training revision")
    git("merge-base","--is-ancestor",revision,head)
    validate_inputs(result["release75"], (SNAP/"events.json").read_bytes(),
                    (SNAP/"replaySeed75.gz").read_bytes())
    policy = unpack(result["replay65"])
    battle = unpack(result["intel7"])
    verify(policy, battle)
    wait_for_refresh()
    if git("ls-remote", "--exit-code", "origin", "refs/heads/main").split()[0] != head:
        raise ValueError("Production advanced during verification. Check the latest training snapshot.")
    export = {"model": battle, "sha256": sha256(encode(battle)).hexdigest()}
    changes = {name: encode(obj)+b"\n" for name, obj in zip(FILES, (policy, export))
               if json.loads((ROOT/name).read_bytes()) != obj}
    print("Verified task",task,"on",head,flush=True)
    if changes:
        if git("status","--porcelain") or head != git("rev-parse","HEAD"):
            raise ValueError("Checkout changed during verification")
        for name, raw in changes.items():
            dest=ROOT/name
            tmp=dest.with_suffix(".tmp")
            tmp.write_bytes(raw)
            tmp.replace(dest)
        git("add", "--", *changes)
        if set(git("diff","--cached","--name-only").splitlines()) != set(changes):
            raise ValueError("Unexpected files staged")
        git("commit","-m",f"Promote verified Databricks VGC models from run {task}","--",*changes)
        git("push","origin","HEAD:main")
    else:
        print("Models already match. Checking for a completed deployment.")
        runs=recent_runs()
        if any(r["headSha"]==head and (r["conclusion"]=="success" or r["status"]!="completed") for r in runs):
            return
    subprocess.run(["gh","workflow","run","scout.yml","-R","merogith/vgc-scout",
                    "--ref","main"],check=True)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    mode=p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--verify",action="store_true")
    mode.add_argument("--publish",action="store_true")
    p.add_argument("--run",type=int)
    args=p.parse_args()
    if args.verify:
        export=json.loads((SNAP/"models7.json").read_bytes())
        if export["sha256"] != sha256(encode(export["model"])).hexdigest():
            raise ValueError("Invalid preview bundle")
        verify(json.loads((SNAP/"models65.json").read_bytes()), export["model"])
    else:
        promote(args.run)
