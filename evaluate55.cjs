'use strict';
// node evaluate55.cjs [snapshot path] [checkpoint path]
const fs=require('node:fs'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json'));
const forecast=require('./forecast')(E),counter=require('./counter55')(E);
const snapshot=JSON.parse(fs.readFileSync(process.argv[2]||'snapshot/events.json','utf8'));
const trained=JSON.parse(fs.readFileSync(process.argv[3]||'snapshot/models55.json','utf8'));
const events=snapshot.events.filter(e=>E.regulation(e)!=='conflict');
const cutoff='2026-12-12';
const days=[...new Set(events.filter(e=>e.date>=cutoff).map(e=>e.date.slice(0,10)))];
const rows=[];
function before(day){
  const base=forecast(events,day),blend=counter.model(events,day,trained,base);
  if(!blend.counters)throw Error('Provide matching weights for '+day);
  assert.ok(blend.through<day);
  return [base,blend];
}
const fixed=before(cutoff);
for(const day of days){
  const rolling=before(day);
  for(const e of events.filter(e=>e.date.startsWith(day)))for(const [w,l] of e.matches){
    const a=e.sheets[w].mons,b=e.sheets[l].mons,valid=!(E.sheetIssue(a)||E.sheetIssue(b));
    const [prior,blend]=fixed.map(m=>m.predict(a,b)),[daily,dailyBlend]=rolling.map(m=>m.predict(a,b));
    assert.ok(Math.abs(dailyBlend+rolling[1].predict(b,a)-1)<1e-10);
    rows.push({day,valid,prior,blend,daily,dailyBlend});
  }
}
for(const data of [rows,rows.filter(r=>r.valid)]){
  console.log(data.length+' pairings');
  for(const k of ['prior','blend','daily','dailyBlend']){
    const credit=data.reduce((s,r)=>s+(r[k]>.5?1:r[k]===.5?.5:0),0);
    const brier=data.reduce((s,r)=>s+(1-r[k])**2,0)/data.length;
    console.log(k,{agreement:credit/data.length,brier});
  }
}
