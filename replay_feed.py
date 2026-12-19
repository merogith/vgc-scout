"""Daily public VGC replay collection. Keep only anonymous, pre-turn features and labels."""
import base64
import gzip
import hashlib
import http.client
import json
from pathlib import Path
import re
import subprocess
import time
from datetime import datetime, timezone

ROOT=Path(__file__).parent
SEED=ROOT/"snapshot"/"replaySeed75.gz"
FORMATS=("gen9championsvgc2026regmd","gen9championsvgc2026regmdbo3")


def merge(previous,new,limit=8000):
    games=[]
    ids_seen=set()
    signatures=set()
    for g in sorted([*previous,*new],key=lambda x:(x["time"],x["id"])):
        if g["id"] in ids_seen or g["sig"] in signatures:
            continue
        if not (re.fullmatch("[a-f0-9]{24}",g["id"]) and re.fullmatch("[a-f0-9]{32}",g["sig"])
                and isinstance(g["time"],int) and isinstance(g["rows"],list) and g["rows"]):
            raise ValueError("Invalid replay metadata")
        ids_seen.add(g["id"])
        signatures.add(g["sig"])
        games.append(g)
    return games[-limit:]


def compressed(games):
    return gzip.compress(json.dumps(games,separators=(",",":"),sort_keys=True,allow_nan=False).encode(),compresslevel=5,mtime=0)


def encode_games(games):
    return base64.b64encode(compressed(games)).decode("ascii")


def decode_games(value):
    try:
        return json.loads(gzip.decompress(base64.b64decode(value,validate=True)))
    except (ValueError,OSError,EOFError) as err:
        raise ValueError("Damaged replay batch") from err


def expand75(row):
    identity,signature,stamp,packed=row
    rows=[]
    for mon,ally,left,right,bits,previous,last,seen,move,slot,y,x,hp,hpL,hpR in packed:
        if not (type(bits) is int and 0<=bits<64 and y in range(4)
                and len(x) in (0,8) and all(0<=v<=1 for v in (hp,hpL,hpR))):
            raise ValueError("Invalid compact battle decision")
        context=dict(mon=mon,ally=ally,left=left,right=right,
                     opening=bool(bits&1),low=bool(bits&2),bench=bool(bits&4),
                     fresh=bool(bits&8),guardL=bool(bits&16),guardR=bool(bits&32),
                     previous=previous,last=last,seen=seen,hp=hp,hpL=hpL,hpR=hpR)
        rows.append([context,move,slot,y,x])
    return dict(id=identity,sig=signature,time=stamp,rows=rows)


def history(snapshot):
    packed=json.loads(gzip.decompress(SEED.read_bytes()))
    base=[expand75(row) for row in packed]
    del packed
    batch=snapshot.get("replay65",{}).get("batch")
    games=merge(base,decode_games(batch) if batch else [],limit=22000)
    if len(games)<10000 or sum(any(row[4] for row in g["rows"]) for g in games)<10000:
        raise ValueError("Need 10,000 distinct games with two-foe target examples")
    return games


def ids(entries,fmt):
    return list(dict.fromkeys(e["id"] for e in entries if not e.get("private") and not e.get("password")
                and re.fullmatch(re.escape(fmt)+r"-\d+",e.get("id",""))))


def safe(x,key):
    return bool(isinstance(x,dict) and x.get("id")==key and x.get("formatid") in FORMATS
                and x["formatid"]==key.split("-")[0] and not x.get("private") and not x.get("password")
                and isinstance(x.get("uploadtime"),int) and isinstance(x.get("log"),str)
                and len(x["log"])<=1000000 and "|gametype|doubles" in x["log"])


def download(known,per_format=25):
    """Bound each run to two searches and up to 50 sequential public downloads."""
    client=http.client.HTTPSConnection("replay.pokemonshowdown.com",timeout=10)
    deadline=time.monotonic()+145
    def read(path):
        if time.monotonic()>deadline:
            raise TimeoutError("Replay budget exhausted")
        time.sleep(.5)
        client.request("GET","/"+path,headers={"User-Agent":"VGC-Scout/0.65 (+https://github.com/merogith/vgc-scout)"})
        r=client.getresponse()
        data=r.read(1500000)
        if r.status in (404,410) and not path.startswith("search"):
            return None
        if r.status!=200 or len(data)>=1500000:
            raise OSError("Replay service unavailable")
        return json.loads(data.decode().lstrip("]"))
    try:
        groups=[]
        for fmt in FORMATS:
            items=read("search.json?format="+fmt)
            if not isinstance(items,list) or not items:
                raise ValueError("Replay catalog unavailable")
            group=ids(items,fmt)
            groups.append([k for k in group if hashlib.sha256(k.encode()).hexdigest()[:24] not in known][:per_format])
        batch=[]
        for i in range(per_format):
            for group in groups:
                if i<len(group):
                    key=group[i]
                    x=read(key+".json")
                    if safe(x,key):
                        batch.append({k:x[k] for k in ("id","log","uploadtime")})
        return batch
    finally:
        client.close()


def refresh(previous,fetch=download):
    old=previous.get("replay65",{})
    existing=history(previous)
    daily=decode_games(old["batch"]) if old.get("batch") else []
    now=datetime.now(timezone.utc).isoformat(timespec="seconds")
    try:
        batch=fetch({x["id"] for x in existing})
    except (OSError,ValueError,http.client.HTTPException) as exc:
        print("::warning::Keeping prior replay training data.",type(exc).__name__)
        return dict(old,attempted=now,state="deferred",added=0)
    parsed=json.loads(subprocess.check_output(["node","pack65.cjs"],cwd=ROOT,
                 input=json.dumps(batch).encode(),timeout=60))
    if batch and not parsed:
        raise ValueError("No replay could be parsed. Check the public log schema.")
    known={g["sig"] for g in existing}
    fresh=merge([], [g for g in parsed if g["sig"] not in known])
    daily=merge(daily,fresh)
    print("Public replays added",len(fresh),"retained daily games",len(daily))
    return dict(batch=encode_games(daily),attempted=now,checked=now,state="current",added=len(fresh))


def seed_from_folder(folder,destination):
    """Bootstrap once from locally cached public logs, without copying names or raw logs."""
    p=subprocess.Popen(["node","pack65.cjs",str(Path(folder).resolve())],cwd=ROOT,stdout=subprocess.PIPE)
    with p.stdout as stream:
        games=merge([], [json.loads(line) for line in stream])
    if p.wait()!=0 or not games:
        raise RuntimeError("Seed extraction failed")
    Path(destination).write_bytes(compressed(games))
    print("Distinct battles",len(games),"decisions",sum(len(g["rows"]) for g in games))
