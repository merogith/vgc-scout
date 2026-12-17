'use strict';
// node tournaments65.cjs additional-events.json results.json
const E=require('./engine')(require('./types.json'));
const C=require('./counter55')(E),base=require('./forecast')(E);
const fs=require('node:fs'),assert=require('node:assert/strict');
const events=require('./snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
const extra=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).events;
assert.equal(new Set(extra.map(e=>e.id)).size,extra.length);
assert.ok(extra.every(e=>E.regulation(e)!=='conflict'&&!events.some(t=>t.id===e.id)));
const cutoff='2026-12-12';
function train(day){
  const pair=C.model(events,day,require('./snapshot/models55.json'),base(events,day));
  const six=C.enhance(events,day,require('./snapshot/models6.json'),pair);
  const next=C.form(events,day,require('./snapshot/models65.json'),six);
  assert.ok(next.form&&next.through<day);
  return [six,next];
}
const fixed=train(cutoff),byDay=new Map([[cutoff,fixed]]),rows=[];
for(const e of [...events.filter(e=>e.date>=cutoff),...extra]){
  const day=e.date.slice(0,10);
  if(!byDay.has(day))byDay.set(day,train(day));
  for(const [w,l] of e.matches){
    const a=e.sheets[w].mons,b=e.sheets[l].mons;
    const [fixed6,fixed65,daily6,daily65]=[...fixed,...byDay.get(day)].map(m=>m.predict(a,b));
    rows.push({id:e.id,day,additional:extra.includes(e),valid:!E.sheetIssue(a)&&!E.sheetIssue(b),fixed6,fixed65,daily6,daily65});
  }
}
function score(records){
  const result={n:records.length};
  for(const k of ['fixed6','fixed65','daily6','daily65']){
    const credit=records.reduce((s,r)=>s+(r[k]>.5?1:r[k]===.5?.5:0),0);
    const brier=records.reduce((s,r)=>s+(1-r[k])**2,0)/records.length;
    result[k]={credit,agreement:credit/records.length,brier};
  }
  return result;
}
const groups={};
for(const [k,additional] of [['historical',false],['additional',true]]){
  const tests=rows.filter(r=>r.additional===additional);
  const all=score(tests),valid=score(tests.filter(x=>x.valid));
  const byEvent=[...new Set(tests.map(r=>r.id))].map(id=>({id,...score(tests.filter(r=>r.id===id))}));
  console.log(k);console.table(all);
  groups[k]={all,valid,byEvent};
}
fs.writeFileSync(process.argv[3],JSON.stringify(groups,null,2)+'\n');
