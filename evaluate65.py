"""Separate retrospective validation by upload time from production retraining."""
import json
from pathlib import Path
import subprocess
import sys
import replay_feed
import model65


def evaluate(model,games):
    request=json.dumps(dict(model=model,games=games),separators=(",",":")).encode()
    return json.loads(subprocess.check_output(["node","score65.cjs"],cwd=replay_feed.ROOT,input=request))


def scores(games,extra):
    cut=model65.split(games)
    validation=model65.train_policy(games)
    assert games[cut-1]["time"] < games[cut]["time"]
    out=dict(training=cut,trainThrough=games[cut-1]["time"],testStarts=games[cut]["time"],
             evaluation=evaluate(validation,games[cut:]))
    if extra:
        known={x["sig"] for x in games}
        extra=[g for g in extra if g["sig"] not in known and g["time"]>games[-1]["time"]]
        if extra:
            out["subsequent"]=evaluate(model65.train_policy(games,full=True),extra)
    return out


if __name__=="__main__":
    batch=json.loads(Path(sys.argv[1]).read_bytes()).get("replay65",{}).get("batch")
    result=scores(replay_feed.history({}),replay_feed.decode_games(batch) if batch else [])
    print(json.dumps(result,indent=2))
    Path(sys.argv[2]).write_bytes((json.dumps(result,indent=2)+"\n").encode())
