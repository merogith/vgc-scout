'use strict';
// node benchmark55.cjs path/to/Phase5 results.json [workers]
// Use the snapshot in the supplied baseline for both systems.
const fs=require('node:fs'),path=require('node:path');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
if(!process.argv[2])throw Error('Provide a Phase 5 project directory');
const base=path.resolve(process.argv[2]);
if(fs.readFileSync(base+'/matchups.js','utf8')===fs.readFileSync(__dirname+'/matchups.js','utf8'))
  throw Error('The previous and current engines must be different');
const plansOnly=process.argv.includes('--plans-only');
const seeds=[182,917,3407,8891,41791];
const workers=Math.max(1,Math.min(4,Number(process.argv[4])||2));
const E=require('./engine')(require('./types.json'));
const events=require(base+'/snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
const future=events.filter(e=>e.date>='2026-12-12');
function summarize(rows){
  const summary={};
  for(const key of ['prior','samePlan','withSwitch',...(plansOnly?[]:['noSwitch','reversed',...seeds.map(x=>'seed'+x),'pooled'])]){
    let correct=0,ties=0,brier=0,unanimous=0,wrong=0;
    for(const row of rows){
      const p=row[key];correct+=p>.5;ties+=p===.5;brier+=(1-p)**2;
      unanimous+=p===1||p===0;wrong+=p===0;
    }
    const n=rows.length;
    summary[key]={n,correct,ties,agreement:(correct+ties*.5)/n,brier:brier/n,unanimous,wrong};
  }
  return summary;
}
if(isMainThread){
  Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    new Worker(__filename,{workerData:i,argv:process.argv.slice(2)}).on('message',resolve).on('error',reject);
  }))).then(parts=>{
    const rows=parts.flat().sort((a,b)=>a.index-b.index);
    if(rows.length!==future.reduce((n,e)=>n+e.matches.length,0)||rows.some((r,i)=>r.index!==i))throw Error('Missing pairs');
    const result={all:summarize(rows),eligible:summarize(rows.filter(r=>r.valid)),rows};
    fs.writeFileSync(process.argv[3]||'results.json',JSON.stringify(result));
    console.table(result.all);
  }).catch(e=>{console.error(e);process.exitCode=1;});
}else{
  const P=require(base+'/matchups')(require(base+'/engine')(require(base+'/types.json')),require(base+'/reference.json'));
  const M=require('./matchups')(E,require('./reference.json'));
  const order=(api,r)=>[api.order(r.plans[0],0),api.order(r.rivals[0],0)];
  let seed=1677,index=-1;
  const rows=[];
  for(const [event,e] of future.entries())for(const [w,l] of e.matches){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    if(Math.floor(++index/30)%workers!==workerData)continue;
    const left=seed<2147483648;
    const a=e.sheets[left?w:l].mons,b=e.sheets[left?l:w].mons;
    const prev=P.analyze(a,b),now=M.analyze(a,b),old=order(P,prev),current=order(M,now);
    const fraction=(r,side=left)=>((side?r.wins:r.losses)+r.draws/2)/50;
    const focus={a:now.b,b:now.a};
    const row={index,event,valid:!E.sheetIssue(a)&&!E.sheetIssue(b),changed:old.flat().join()!==current.flat().join(),
      prior:fraction(P.simulate(prev,...old,50,182)),withSwitch:fraction(M.simulate(now,...current,50,182))};
    if(!plansOnly){
      row.noSwitch=fraction(M.simulate(now,...current,50,182,{switching:false}));
      row.reversed=fraction(M.simulate(focus,current[1],current[0],50,182),!left);
      for(const s of seeds)row['seed'+s]=s===182?row.withSwitch:fraction(M.simulate(now,...current,50,s));
      row.pooled=Math.round(seeds.reduce((sum,s)=>sum+row['seed'+s]*100,0))/(100*seeds.length);
    }
    row.samePlan=row.changed?fraction(M.simulate(now,...old,50,182)):row.withSwitch;
    rows.push(row);
    if(rows.length%100===0)console.log('worker',workerData,rows.length);
  }
  parentPort.postMessage(rows);
}
