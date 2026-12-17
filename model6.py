"""Anonymous replay priors and a paired forecast of roster familiarity."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
import math
from model55 import board, predict


def groups(row):
    name,first,low,previous,bench,_=row
    return (("state:"+str(first)+str(low)+str(bench),30),
            ("previous:"+str(previous),120), ("mon:"+name,12),
            ("opening:"+name+":"+str(first),10))


def action_prob(model, row):
    p=[v/sum(model["total"]) for v in model["total"]]
    for key,k in groups(row):
        counts=model["groups"].get(key)
        if counts:
            p=[(x+k*v)/(sum(counts)+k) for v,x in zip(p,counts)]
    if not row[4]:
        p[3]=0
    return [v/sum(p) for v in p] if sum(p) else [1,0,0,0]


def actions(games):
    cut=len(games)*4//5
    if not cut:
        raise ValueError("Need replay training and evaluation games")
    model=dict(games=cut,heldOut=len(games)-cut,total=[0]*4,groups={})
    for i,game in enumerate(games):
        for row in game:
            y=row[-1]
            if y not in range(4):
                raise ValueError("Unrecognized action")
            if i>=cut:
                continue
            model["total"][y]+=1
            for key,_ in groups(row):
                model["groups"].setdefault(key,[0]*4)[y]+=1
    baseline=[v/sum(model["total"]) for v in model["total"]]
    scores=[0.,0.]
    hits=[0,0]
    n=0
    for game in games[cut:]:
        for row in game:
            y=row[-1]
            for i,p in enumerate((baseline,action_prob(model,row))):
                hits[i]+=p.index(max(p))==y
                scores[i]+=sum((v-(j==y))**2 for j,v in enumerate(p))
            n+=1
    return dict(model,tested=n,hits=hits,brier=[round(s/n,8) for s in scores])


def exposure(team,history):
    # Count distinct team submissions, independent of how many rounds they won.
    return [sum(math.log1p(history[i][v]) for v in values)/math.sqrt(max(1,len(values)))
            for i,values in enumerate(team)]


def fit(rows):
    w=[0.]*8
    for _ in range(9):
        # Coordinate Newton updates for regularized logistic regression.
        for j in range(8):
            gradient=-55*w[j]
            curvature=55
            for row in rows:
                p=predict(row,w)
                gradient+=(1-p)*row[j]
                curvature+=p*(1-p)*row[j]**2
            w[j]+=gradient/curvature
    return [round(x,8) for x in w]


def train6(snapshot,published=()):
    days=defaultdict(list)
    for e in snapshot.get("events",[]):
        if (e.get("rawFormat") or "").strip().upper() in ("","CUSTOM","UNSPECIFIED","M-D"):
            days[e["date"][:10]].append(e)
    cached={m["digest"]:m for m in published}
    h=sha256(b"vgc-6-exposure-1")
    history=[Counter() for _ in range(8)]
    rows=[]
    out=[]
    for day,events in sorted(days.items()):
        submissions=[]
        for e in sorted(events,key=lambda e:e["id"]):
            teams=[board(s["mons"]) for s in e["sheets"]]
            h.update(json.dumps([day,e["id"],teams,e["matches"]],separators=(",",":")).encode())
            values=[exposure(t,history) for t in teams]
            rows.extend([[a-b for a,b in zip(values[w],values[l])] for w,l in e["matches"]])
            submissions.extend(teams)
        for t in submissions:
            for i,group in enumerate(t):
                history[i].update(group)
        digest=h.hexdigest()
        match=cached.get(digest)
        weights=match["weights"] if match else fit(rows)
        if len(weights)!=8 or not all(math.isfinite(x) for x in weights):
            raise ValueError("Invalid familiarity weights")
        out.append(dict(digest=digest,through=day,pairs=len(rows),weights=weights))
    return out


def train_release(snapshot,source):
    return dict(version=1,actions=actions(source["games"]),date=source["date"],models=train6(snapshot))


def portable6(snapshot, path):
    with path.open(encoding="utf-8") as file:
        published=json.load(file)
    series=train6(snapshot,published["models"])
    ids={m["digest"] for m in published["models"]}
    for m in series:
        m["databricks"]=m["digest"] in ids
    return dict(published,models=series)
