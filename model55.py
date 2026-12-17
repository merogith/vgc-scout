"""Small, portable chronological model for the Databricks notebook and static builds."""
import hashlib
import json
import math
import re
from collections import defaultdict
from itertools import combinations

CHANNELS = ("species", "items", "nature", "techniques", "sets", "partners", "roster", "six_sets", "counters")
PRIOR = (85, 55, 45, 80, 16, 40, 12, 8, 85)


def key(value):
    return re.sub("[^a-z0-9]", "", (value or "").lower().replace("♀", "f").replace("♂", "m"))


def board(mons):
    members = sorted((key(m[0]), key(m[1]), key(m[2]), key(m[3]), sorted(map(key, m[4]))) for m in mons)
    species = [m[0] for m in members]
    sets = ["/".join([s, item, ability, nature, *moves]) for s,item,ability,nature,moves in members]
    return (species, [m[0]+"@"+m[1] for m in members], [m[0]+"~"+m[3] for m in members],
            [s+"/"+move for s,_,_,_,moves in members for move in moves], sets,
            [a+"+"+b for a,b in combinations(species,2)], ["|".join(species)], ["|".join(sets)])


def learn(history, a, b):
    for team, other, sign in ((a,b,1),(b,a,-1)):
        for i, group in enumerate(team):
            for token in group:
                cell=history.setdefault((i,token),[0,0])
                cell[0]+=sign
                cell[1]+=1
        for x in team[0]:
            for y in other[0]:
                if x!=y:
                    cell=history.setdefault((8,x,y),[0,0])
                    cell[0]+=sign
                    cell[1]+=1


def channels(history, a, b):
    def value(k):
        margin,n=history.get(k,(0,0))
        return margin/(n+PRIOR[k[0]])
    diff=[sum(value((i,t)) for t in a[i])-sum(value((i,t)) for t in b[i]) for i in range(8)]
    diff.append(sum(value((8,x,y)) for x in a[0] for y in b[0] if x!=y))
    return diff


def predict(x, weights):
    logit=sum(v*w for v,w in zip(x,weights))
    return 1/(1+math.exp(-max(-12,min(12,logit))))


def fit(rows):
    # The label is encoded by winner minus loser. Ridge logistic regression
    # without an intercept gives complementary forecasts when sides reverse.
    n=len(CHANNELS)
    weights=[0.0]*n
    penalty=14
    step=1/(penalty+.25*sum(sum(x*x for x in r) for r in rows))
    for _ in range(24):
        grad=[-penalty*w for w in weights]
        for x in rows:
            error=1-predict(x,weights)
            for i,v in enumerate(x):
                grad[i]+=error*v
        weights=[w+step*g for w,g in zip(weights,grad)]
    return [round(w,8) for w in weights]


def train(snapshot, published=None):
    days=defaultdict(list)
    for event in snapshot.get("events",[]):
        if (event.get("rawFormat") or "").strip().upper() in ("","UNSPECIFIED","CUSTOM","M-D"):
            days[event["date"][:10]].append(event)
    history,examples,models={},[],[]
    weights=[0.0]*len(CHANNELS)
    cached={m["digest"]:m for m in (published or {}).get("models",[]) if published.get("version")==1}
    digest=hashlib.sha256(b"vgc-55-v1")
    for day,events in sorted(days.items()):
        entries=[]
        for event in sorted(events,key=lambda e:e["id"]):
            teams=[board(s["mons"]) for s in event["sheets"]]
            digest.update(json.dumps([day,event["id"],teams,event["matches"]],separators=(",",":")).encode())
            entries.extend((teams[w],teams[l]) for w,l in event["matches"])
        # Freeze the entire UTC day before adding even the first result.
        batch=[channels(history,a,b) for a,b in entries]
        probs=[predict(x,weights) for x in batch]
        examples.extend(batch)
        for a,b in entries:
            learn(history,a,b)
        fingerprint=digest.hexdigest()
        previous=cached.get(fingerprint)
        if previous and previous["through"]==day and previous["pairs"]==len(examples):
            weights=previous["weights"]
            if len(weights)!=len(CHANNELS) or not all(math.isfinite(x) for x in weights):
                raise ValueError("Invalid Databricks coefficients")
        else:
            weights=fit(examples)
        models.append(dict(through=day,pairs=len(examples),weights=weights,digest=fingerprint,
                           tested=len(probs),credit=sum(1 if p>.5 else .5 if p==.5 else 0 for p in probs),
                           squared=round(sum((1-p)**2 for p in probs),8)))
    return {"version":1,"models":models}


def portable(snapshot, path):
    with path.open(encoding="utf-8") as f:
        published=json.load(f)
    output=train(snapshot,published)
    source={m["digest"] for m in published["models"]}
    for m in output["models"]:
        m["databricks"]=m["digest"] in source and published["version"]==output["version"]
    return output
