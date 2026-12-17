'use strict';
// A single date split, with no features derived from held-out events.
const path=require('node:path');
const root=path.resolve(process.argv[2]||'.');
const E=require(root+'/engine')(require(root+'/types.json'));
const M=require(root+'/matchups')(E,require(root+'/reference.json'));
const events=require('./snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
const cutoff='2026-12-12';
const later=events.filter(e=>e.date>=cutoff);
const model=M.trainForecast?.(events,cutoff);
let seed=1677;
function metric(){
  let n=0,correct=0,ties=0,brier=0,wrongUnanimous=0;
  return {add(p){
    n++;correct+=p>.5;ties+=p===.5;brier+=(1-p)**2;wrongUnanimous+=p===0;
  },result(){return {n,correct,ties,accuracy:correct/(n-ties),tieAdjusted:(correct+.5*ties)/n,brier:brier/n,wrongUnanimous};}};
}
const sim=metric(),forecast=metric();
let switches=0;
for(const e of later)for(const [win,loss] of e.matches){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const left=seed<2147483648;
  const a=e.sheets[left?win:loss].mons,b=e.sheets[left?loss:win].mons;
  if(model){
    const p=model.predict(a,b);
    forecast.add(left?p:1-p);
  }
  if(!process.env.FORECAST_ONLY){
    const r=M.analyze(a,b);
    const x=M.simulate(r,M.order(r.plans[0],0),M.order(r.rivals[0],0),50);
    switches+=x.switches||0;
    sim.add(((left?x.wins:x.losses)+x.draws/2)/50);
  }
}
console.log(JSON.stringify({cutoff,train:events.length-later.length,test:later.length,pairs:model?.count,sim:sim.result(),switches,forecast:forecast.result()},null,2));
