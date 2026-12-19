"""Time-split comparison against a frozen Phase 7 checkout. Run from the application root."""
from pathlib import Path
import datetime
import gzip
import hashlib
import json
import math
import subprocess
import sys
import model7
import model65
import replay_feed as feed

base=Path(sys.argv[1]).resolve()
src=Path(sys.argv[2]).resolve()
src.mkdir(exist_ok=True,parents=True)
subprocess.run([sys.executable,'evaluate7.py',str(src/'validation7.json')],cwd=base,check=True)
snapshot=json.loads((base/'snapshot/events.json').read_bytes())
games=feed.history({})
preview,cal,_=model7.source({})
cut=int(datetime.datetime(2026,12,16,tzinfo=datetime.timezone.utc).timestamp())
earlier,later=model7.split(preview,cut)
ids={g['id'] for g in later}
train=[g for g in games if g['time']<cut]
test=[g for g in games if g['id'] in ids]
assert len(test)==len(later) and len(train)>=10000
old=feed.merge(json.loads(gzip.decompress(Path('snapshot/replaySeed65.gz').read_bytes())),feed.decode_games(snapshot["replay65"]["batch"]),limit=12000)
old=[g for g in old if g['time']<cut]
print('split',len(old),len(train),len(test),flush=True)
out={}
for name,rows in [('previous',old),('current',train)]:
 model=model65.train_policy(rows,True)
 if name=='previous':model.pop('targetBias')
 (src/(name+'Policy.json')).write_bytes(model7.encode(model))
 d=model7.encode(dict(model=model,games=test))
 stats=json.loads(subprocess.check_output(['node','score65.cjs'],input=d))
 stats['train']=len(rows)
 stats['trainingTargets']=model['targets']
 stats['targetGames']=model['targetGames']
 out[name]=stats
 print(name,stats,flush=True)
 (src/'moves.json').write_bytes(model7.encode(out))

del train,old,test,games
v=json.loads((src/'validation7.json').read_bytes())
games,cal,_=model7.source({})
m=model7.validation(games,cal)
assert {x['id'] for x in m['games']}=={x['id'] for x in v['games']}
def score(s):
 n=k=c=h=0
 brier=loss=0
 interactions=[(sum(1<<int(b) for b in a.split(',')),v) for a,v in s.get('interactions',{}).items()]
 for g in m['games']:
  for who,bits,y in g['switches']:
   z=s['bias']+s['offsets'].get(who,0)+sum(w for i,w in enumerate(s['weights']) if bits&(1<<i))+sum(w for mask,w in interactions if mask&bits==mask)
   p=1/(1+math.exp(-z))
   n+=1;k+=y;brier+=(p-y)**2;loss-=math.log(p if y else 1-p)
   if p>=.2:c+=1;h+=y
 return dict(n=n,actual=k,brier=brier/n,logloss=loss/n,recall=h/k,precision=h/c)
x={'before':score(v['model']['switch']),'after':score(m['model']['switch']),'validationDigest':hashlib.sha256(model7.encode(m['model'])).hexdigest()}
print(x)
(src/'switches.json').write_bytes(model7.encode(x))
(src/'validation75.json').write_bytes(model7.encode(m))
