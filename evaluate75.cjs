'use strict';
// node evaluate75.cjs BASE_DIR MODEL_DIR EVENTS OUTPUT
// Fits and holdouts are frozen before the first tournament is scored.
const fs=require('node:fs'),path=require('node:path');
const [base,models,input,dest]=process.argv.slice(2);
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
const get=file=>read(path.join(models,file+'.json'));
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const prior=get('previousPolicy'),current=get('currentPolicy');
const old=require(path.resolve(base,'matchups.js'))(E,ref,prior.actions,get('validation7').model);
const live=require('./matchups')(E,ref,current.actions,get('validation75').model,require('./intel7')(E).tendencies(current));
const frozen=new Set(get('cutoff').ids),encountered=new Set();
function evaluate(rows){
  const n=rows.length,out={n};
  for(const key of ['old','new']){
    const values=rows.map(r=>r[key]);
    const correct=values.filter(x=>x>.5).length,ties=values.filter(x=>x===.5).length;
    out[key]={correct,ties,accuracy:(correct+ties/2)/n,brier:values.reduce((s,p)=>s+(1-p)**2,0)/n};
  }
  out.improved=rows.filter(r=>r.new>.5&&r.old<=.5).length;
  out.declined=rows.filter(r=>r.new<=.5&&r.old>.5).length;
  return out;
}
const all=[],report={events:[],trials:50,seed:182};
for(const e of read(input).events){
  if(e.date.slice(0,10)<'2026-12-16'||encountered.has(e.id)||frozen.has(e.id)||
     E.regulation(e)==='conflict'||e.basis!=='organizer'||e.players<16)throw Error('Unqualified event');
  encountered.add(e.id);
  const event=[];
  for(const [w,l] of e.matches){
    const a=e.sheets[w].mons,b=e.sheets[l].mons;
    if(E.sheetIssue(a)||E.sheetIssue(b))continue;
    function run(M){
      const r=M.analyze(a,b);
      const x=M.simulate(r,M.order(r.plans[0],0),M.order(r.rivals[0],0),50,182);
      return (x.wins+.5*x.draws)/50;
    }
    const row={old:run(old),new:run(live)};
    event.push(row);all.push(row);
    if(all.length%50===0)console.log(all.length,'sets evaluated');
  }
  if(!event.length)throw Error('No eligible pairings');
  report.events.push({id:e.id,name:e.name,date:e.date,available:e.matches.length,...evaluate(event)});
  report.pooled=evaluate(all);
  fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
  console.log(e.id,JSON.stringify(report.pooled));
}
