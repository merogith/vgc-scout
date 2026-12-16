'use strict';
const base=process.cwd();
const E=require(base+'/engine.js')(require(base+'/types.json'));
const ev=require(base+'/snapshot/events.json').events;
const train=ev.filter(e=>e.date<'2026-12-12').flatMap(e=>e.sheets);
const test=ev.filter(e=>e.date>='2026-12-12').flatMap(e=>e.sheets);
const names=s=>s.mons.map(m=>m[0]);
const roster=s=>names(s).sort().join('|');
const seen=new Set(train.map(roster)),model=E.train(train);
const cache=new Map(),ranked=[...model.counts.keys()].sort((a,b)=>a.localeCompare(b)).sort((a,b)=>model.counts.get(b)-model.counts.get(a));
const row=()=>({n:0,top1:0,top3:0,pop3:0,empty:0,lessThan3:0,unknownCore:0,unknownTarget:0});
const stats={all:row(),seen:row(),unseen:row(),uniqueUnseen:row()};
const first=new Set(),then=Date.now();
let completed=0;
for(const t of test){
  const key=roster(t), group=seen.has(key)?'seen':'unseen';
  const lines=[stats.all,stats[group]];
  if(group==='unseen'&&!first.has(key))lines.push(stats.uniqueUnseen);
  first.add(key);
  for(const hidden of names(t)){
    const c=names(t).filter(n=>n!==hidden),id=c.join('|');
    if(!cache.has(id)){
      cache.set(id,E.suggest(model,c,'Balanced').map(b=>b.names[5]));
    }
    const choices=cache.get(id);
    const popular=ranked.filter(n=>!c.includes(n)).slice(0,3);
    for(const s of lines){
      s.n++;s.top1+=choices[0]===hidden;s.top3+=choices.includes(hidden);
      s.pop3+=popular.includes(hidden);s.empty+=choices.length===0;s.lessThan3+=choices.length<3;
      s.unknownCore+=c.some(n=>!model.counts.has(n));s.unknownTarget+=!model.counts.has(hidden);
    }
  }
  if(++completed%200===0)console.log(completed,cache.size,(Date.now()-then)/1000);
}
console.log(JSON.stringify(stats,null,2));
console.log("Distinct 5-member inputs",cache.size,"elapsed seconds",(Date.now()-then)/1000);
