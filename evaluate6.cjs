'use strict';
// node evaluate6.cjs path/to/Phase55 additional-events.json results.json
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const base=path.resolve(process.argv[2]);
assert.notEqual(fs.readFileSync(base+'/matchups.js','utf8'),fs.readFileSync(__dirname+'/matchups.js','utf8'));
const E=require('./engine')(require('./types.json'));
const events=require(base+'/snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
const extra=JSON.parse(fs.readFileSync(process.argv[3],'utf8')).events;
assert.ok(extra.every(e=>E.regulation(e)!=='conflict'&&!events.some(x=>x.id===e.id)));
const holdout=events.filter(e=>e.date>='2026-12-12');
const label=e=>extra.includes(e)?'additional':'historical';
let seed=1677;
const pairs=[...holdout,...extra].flatMap(e=>e.matches.map(([w,l])=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const left=seed<2147483648;
  const [a,b]=(left?[w,l]:[l,w]).map(i=>e.sheets[i].mons);
  return {a,b,left,event:e.id,date:e.date.slice(0,10),pool:label(e),valid:!E.sheetIssue(a)&&!E.sheetIssue(b)};
}));
function stats(rows){
  const n=rows.length,out={n};
  for(const key of ['sim55','sim6','fixed55','fixed6','daily55','daily6']){
    const v=rows.map(r=>r[key]);
    const credit=v.reduce((s,p)=>s+(p===.5?.5:+(p>.5)),0);
    out[key]={credit,agreement:credit/n,brier:v.reduce((s,p)=>s+(1-p)**2,0)/n,
      ties:v.filter(p=>p===.5).length,unanimousMisses:v.filter(p=>p===0).length};
  }
  return out;
}
if(isMainThread){
  const workers=3;
  const jobs=Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    new Worker(__filename,{workerData:{i,workers},argv:process.argv.slice(2)}).on('message',resolve).on('error',reject);
  }));
  const c=require('./counter55')(E),baseFit=require('./forecast')(E);
  const old=require('./snapshot/models55.json'),next=require('./snapshot/models6.json');
  function fit(day){
    const trained=c.model(events,day,old,baseFit(events,day));
    const improved=c.enhance(events,day,next,trained);
    assert.ok(improved.context&&improved.through<day);
    return [trained,improved];
  }
  const fixed=fit('2026-12-12');
  const each=new Map();
  const results=pairs.map(({a,b,left,...meta})=>{
    if(!each.has(meta.date))each.set(meta.date,fit(meta.date));
    const [fixed55,fixed6,daily55,daily6]=[...fixed,...each.get(meta.date)].map(m=>m.predict(left?a:b,left?b:a));
    return {...meta,fixed55,fixed6,daily55,daily6};
  });
  Promise.all(jobs).then(parts=>{
    const merged=parts.flat().sort((x,y)=>x.index-y.index);
    assert.equal(merged.length,results.length);
    merged.forEach(({index,...scores},i)=>{assert.equal(index,i);Object.assign(results[i],scores);});
    const historical=results.filter(r=>r.pool==='historical'),additional=results.filter(r=>r.pool==='additional');
    const summaries={historical:stats(historical),accepted:stats(historical.filter(r=>r.valid)),
      additional:stats(additional),latest:stats(additional.filter(r=>r.date>'2026-12-16')),
      byEvent:[...holdout,...extra].map(e=>({id:e.id,date:e.date,pool:label(e),...stats(results.filter(r=>r.event===e.id))}))};
    fs.writeFileSync(process.argv[4],JSON.stringify(summaries,null,2)+'\n');
    for(const k of ['historical','additional','latest'])console.table(summaries[k]);
  }).catch(e=>{console.error(e);process.exitCode=1;});
}else{
  const P=require(base+'/matchups')(require(base+'/engine')(require(base+'/types.json')),require(base+'/reference.json'));
  const M=require('./matchups')(E,require('./reference.json'));
  const out=[];
  for(const [index,{a,b,left}] of pairs.entries()){
    if(Math.floor(index/20)%workerData.workers!==workerData.i)continue;
    const r=M.analyze(a,b),l=M.order(r.plans[0],0),o=M.order(r.rivals[0],0);
    const p=P.analyze(a,b),old=P.simulate(p,P.order(p.plans[0],0),P.order(p.rivals[0],0),50,182);
    const v=M.simulate(r,l,o,50,182);
    if(index%40===0){
      const y=M.simulate({a:r.b,b:r.a},o,l,50,182);
      assert.deepEqual([v.wins,v.draws,v.losses],[y.losses,y.draws,y.wins]);
    }
    const prob=g=>((left?g.wins:g.losses)+g.draws/2)/50;
    out.push({index,sim55:prob(old),sim6:prob(v)});
  }
  parentPort.postMessage(out);
}
