'use strict';
const check=require('assert').strict,E=require('./engine.js')(require('./types.json'));
const snap=require('./snapshot/events.json'), events=snap.events, all=events.flatMap(e=>e.sheets);
check.equal(E.regulation({rawFormat:'M-C'}),'conflict');
check.equal(E.regulation({rawFormat:'CUSTOM'}),'title');
check.equal(E.regulation({rawFormat:'M-D'}),'confirmed');
check.equal(E.regulation({rawFormat:'M-E'}),'conflict');
check.equal(E.defense(['Heatran','Incineroar']).find(t=>t.type==='Ground').safe.length,0);
const cov=E.trade(['Heatran','Salamence'],['Heatran','Incineroar']);
check.ok(cov.lost.includes('Ground'));
const model=E.train(all);
check.equal(model.predict(['Heatran','Rillaboom'],'Sneasler'),model.predict(['Rillaboom','Heatran'],'Sneasler'));
const days=E.days(events),sum=E.aggregate(days);
check.equal(sum.teams,all.length);
check.equal(sum.events,events.length);
check.equal([...sum.counts.values()].reduce((a,b)=>a+b,0),6*all.length);
for(const [n,c] of model.counts){
  check.equal(sum.counts.get(n),c);
  if(E.species(n))for(const type of E.types)check.ok([0,.25,.5,1,2,4].includes(E.mult(type,n)));
}
let prompts=0,proposals=0;
for(const event of events){
  const fit=E.train(event.sheets);
  for(const mode of ['Balanced','Defensive','Trick Room','Tailwind']){
    const b=E.suggest(fit,[],mode);prompts++;
    const style=['Trick Room','Tailwind'].includes(mode);
    if(!style)check.ok(b.length,'Cannot construct a roster for '+event.id);
    for(const result of b){
      check.equal(result.sets.length,6);
      check.equal(new Set(result.names.map(n=>E.species(n)[2])).size,6);
      check.equal(result.items.size,result.sets.filter(m=>E.key(m[1])).length);
      check.ok(result.sets.every(m=>fit.options.get(m[0]).some(o=>o.m===m)));
      if(style)check.ok(result.tools.has(mode));
      proposals++;
    }
  }
}
let swaps=0;
for(const core of [[],['Heatran','Rillaboom'],['Dondozo','Tatsugiri'],['Regidrago','Whimsicott']]){
  for(const mode of ['Balanced','Defensive','Trick Room','Tailwind']){
    const b=E.suggest(model,core,mode)[0];
    check.ok(b);
    for(const [i,n] of b.names.entries()){
      const pinned=new Map(b.sets.map(m=>[m[0],m]));
      const list=E.suggest(model,b.names,mode,n,pinned);
      check.ok(list.length);
      const delta=E.trade(b.names,list[0].names);
      if(delta.after>delta.before)check.ok(list.every(v=>E.trade(b.names,v.names).after>delta.before));
      for(const row of list){
        check.ok(!row.names.includes(n));
        b.names.forEach((v,j)=>{if(j!==i)check.deepEqual(row.sets[j],b.sets[j]);});
      }
      swaps++;
    }
  }
}
console.log('PASS daily QA', {prompts,proposals,swaps});
