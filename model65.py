"""Reproducible public replay priors, target choice and tournament form."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from hashlib import sha256
import json
import math

from model6 import groups, action_prob
from model55 import board, predict


def fit_targets(rows,penalty=25):
    """Paired ridge logistic regression. Target rows point toward the observed choice."""
    w=[0.0]*8
    if not rows:
        return w
    step=1/(penalty+.25*sum(sum(a*a for a in row) for row in rows))
    for _ in range(24):
        grad=[-penalty*v for v in w]
        for x in rows:
            error=1-predict(x,w)
            for i,v in enumerate(x):
                grad[i]+=v*error
        w=[a+step*b for a,b in zip(w,grad)]
    return [round(v,8) for v in w]


def category(c,y):
    return [c["mon"],int(c["opening"]),int(c["low"]),c["previous"],int(c["bench"]),y]


def tags(c):
    s=c["mon"]+":"
    return ["m:"+c["mon"],"f:"+s+str(int(c["fresh"]))+str(int(c["opening"])),
            "h:"+s+str(int(c["low"]))+str(int(c["bench"])),"p:"+s+c["last"],
            "a:"+s+c["ally"],"v:"+s+c["left"],"v:"+s+c["right"]]


def split(games):
    cut=int(len(games)*.85)
    while cut>0 and games[cut-1]["time"]==games[cut]["time"]:
        cut-=1
    if cut<1:
        raise ValueError("Too few distinct replay times")
    return cut


def train_policy(games,full=False):
    cut=len(games) if full else split(games)
    actions=dict(games=cut,heldOut=len(games)-cut,total=[0]*4,groups={})
    table=defaultdict(Counter)
    examples=[]
    for game in games[:cut]:
        for c,move,slot,y,x in game["rows"]:
            if y not in range(4) or not move.isalnum():
                raise ValueError("Malformed decision")
            for tag in tags(c):
                table[tag][move]+=1
            actions["total"][y]+=1
            for k,_ in groups(category(c,y)):
                actions["groups"].setdefault(k,[0]*4)[y]+=1
            if x:
                if slot not in ("a","b") or len(x)!=8 or not all(abs(v)<=4 for v in x):
                    raise ValueError("Invalid target vector")
                examples.append(x if slot=="a" else [-v for v in x])
    counts={tag:dict(t) for tag,t in table.items() if tag.startswith("m:") or sum(t.values())>=8}
    w=fit_targets(examples)
    hits=[0,0]
    scores=[0.,0.]
    tested=0
    base=[v/sum(actions["total"]) for v in actions["total"]]
    for g in games[cut:]:
        for c,_,_,y,_ in g["rows"]:
            for i,p in enumerate((base,action_prob(actions,category(c,y)))):
                hits[i]+=p.index(max(p))==y
                scores[i]+=sum((v-(j==y))**2 for j,v in enumerate(p))
            tested+=1
    actions.update(tested=tested,hits=hits,brier=[round(x/max(1,tested),8) for x in scores])
    # Learn residual preference for a foe after accounting for HP, type and guard history.
    # Contributions are paired, so reversing the two targets negates the logit.
    residual=defaultdict(lambda:[0,0.,0.])
    for game in games[:cut]:
        for c,move,slot,_,x in game["rows"]:
            if not x or c["left"]==c["right"]:
                continue
            p=predict(x,w)
            for foe,direction in [(c["left"],1),(c["right"],-1)]:
                for tag in [foe,move+":"+foe]:
                    cell=residual[tag]
                    cell[0]+=1
                    cell[1]+=direction*((slot=="a")-p)
                    cell[2]+=p*(1-p)
    bias={tag:round(s/(v+20),7) for tag,(n,s,v) in residual.items() if n>=32}
    return dict(counts=counts,weights=w,actions=actions,targets=len(examples),targetBias=bias,
                targetGames=sum(any(row[4] for row in g["rows"]) for g in games[:cut]))


def form(team,history):
    result=[]
    for i,group in enumerate(team):
        def strength(k):
            a,n=history[i].get(k,(0,0))
            return a/(n+(12 if i<4 else 5))
        result.append(sum(strength(k) for k in group)/math.sqrt(max(1,len(group))))
    return result


def tournament_series(snapshot,cached=()):
    days=defaultdict(list)
    for e in snapshot.get("events",[]):
        if (e.get("rawFormat") or "").strip().upper() in ("","CUSTOM","UNSPECIFIED","M-D"):
            days[e["date"][:10]].append(e)
    cache={m["digest"]:m for m in cached}
    history=[{} for _ in range(8)]
    rows=[]
    series=[]
    digest=sha256(b"vgc-65-form-v1")
    for day,events in sorted(days.items()):
        submissions=[]
        for e in sorted(events,key=lambda e:e["id"]):
            teams=[board(s["mons"]) for s in e["sheets"]]
            digest.update(json.dumps([day,e["id"],teams,e["matches"]],separators=(",",":")).encode())
            values=[form(t,history) for t in teams]
            wins=Counter()
            played=Counter()
            for a,b in e["matches"]:
                rows.append([x-y for x,y in zip(values[a],values[b])])
                wins[a]+=1
                played[a]+=1
                played[b]+=1
            for j,t in enumerate(teams):
                if played[j]:
                    submissions.append((t,(2*wins[j]-played[j])/(played[j]+2)))
        for t,margin in submissions:
            for i,group in enumerate(t):
                for k in group:
                    cell=history[i].setdefault(k,[0.,0])
                    cell[0]+=margin
                    cell[1]+=1
        sig=digest.hexdigest()
        w=cache[sig]["weights"] if sig in cache else fit_targets(rows,14)
        if len(w)!=8 or not all(math.isfinite(x) for x in w):
            raise ValueError("Invalid tournament form weights")
        series.append(dict(through=day,digest=sig,pairs=len(rows),weights=w))
    return series


def fingerprint(games):
    h=sha256(b"[")
    for i in range(0,len(games),256):
        if i: h.update(b",")
        h.update(json.dumps(games[i:i+256],separators=(",",":"),sort_keys=True,allow_nan=False).encode()[1:-1])
    h.update(b"]")
    return h.hexdigest()


def train65(snapshot,games,published=None):
    if len(games)<10000:
        raise ValueError("Missing replay history")
    model=published or {}
    digest=fingerprint(games)
    valid=model.get("version")==2
    if valid and model.get("digest")==digest:
        policy=model["policy"]
    else:
        policy=train_policy(games,full=True)
    date=lambda g:datetime.fromtimestamp(g["time"],timezone.utc).date().isoformat()
    return dict(version=2,digest=digest,policy=policy,fromDay=date(games[0]),through=date(games[-1]),
                models=tournament_series(snapshot,model.get("models",[]) if valid else []))


def portable65(snapshot,root):
    from replay_feed import history
    published=json.loads((root/"snapshot"/"models65.json").read_bytes())
    games=history(snapshot)
    out=train65(snapshot,games,published)
    out["exported"]=out["digest"]==published["digest"]
    known={m["digest"] for m in published["models"]}
    for m in out["models"]:
        m["databricks"]=m["digest"] in known
    out["feed"]={k:v for k,v in snapshot.get("replay65",{}).items() if k in ("checked","added","state")}
    return out
