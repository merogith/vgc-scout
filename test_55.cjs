'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json'));
const M=require('./matchups')(E,require('./reference.json'));
const unit=(name,move='Protect',ability='',item='')=>[name,item,ability,'Serious',[move]];
const order=[0,1,2,3];
function fixture(a,b,partner=unit('Whimsicott'),back=unit('Salamence'),other=unit('Umbreon')){
  const own=[a,partner,back,unit('Primarina'),unit('Froslass'),unit('Scizor')];
  const foe=[b,other,unit('Blastoise'),unit('Abomasnow'),unit('Gengar'),unit('Froslass')];
  for(const s of [own,foe])assert.equal(E.sheetIssue(s),'');
  return M.analyze(own,foe);
}
function run(r,switching=true){
  return M.simulate(r,order,order,1,182,{switching}).trace.map(t=>t.notes.join('|'));
}
test('a tactical switch cannot also use the Mega action',()=>{
  const r=fixture(unit('Heatran','Earth Power','Flash Fire','Heatranite'),unit('Garchomp','Stomping Tantrum'));
  assert.match(run(r)[0],/Heatran switched to Salamence/);
  assert.doesNotMatch(run(r)[0],/Heatran-Mega/);
  assert.match(run(r,false)[0],/Heatran-Mega/);
});
test('Parting Shot preserves the first action and triggers Grassy Surge once',()=>{
  const t=run(fixture(unit('Incineroar','Parting Shot'),unit('Torkoal'),undefined,unit('Rillaboom','Fake Out','Grassy Surge')));
  assert.match(t[0],/Parting Shot.*Rillaboom/);
  assert.match(t[1],/Rillaboom · Fake Out/);
  assert.doesNotMatch(t[1],/Grass terrain/);
  assert.doesNotMatch(t[2],/Fake Out/);
});
for(const [name,move] of [['Rillaboom','U-turn'],['Regieleki','Volt Switch'],['Basculegion','Flip Turn']]){
  test(move+' switches only after landing and keeps the replacement out of the action queue',()=>{
    const t=run(fixture(unit(name,move),unit('Torkoal')),false);
    assert.ok(t[0].includes(move+' →'));
    assert.match(t[0],/pivoted to/);
    assert.ok(!t[1].includes(name+' · '+move));
  });
}
test('a Volt Switch user cannot pivot through Ground immunities',()=>{
  const t=run(fixture(unit('Regieleki','Volt Switch'),unit('Garchomp'),undefined,undefined,unit('Excadrill')),false);
  assert.doesNotMatch(t[0],/pivoted/);
});
test('Earthquake hits a grounded ally but misses a Flying ally and Rock Slide only hits foes',()=>{
  const quake=unit('Garchomp','Earthquake'),target=unit('Torkoal');
  const hits=(m,p)=>run(fixture(m,target,p,unit('Rillaboom')),false)[0];
  assert.match(hits(quake,unit('Heatran')),/Earthquake → Heatran · −100% · out/);
  assert.match(hits(quake,unit('Salamence')),/Earthquake → Salamence · −0%/);
  assert.doesNotMatch(hits(unit('Garchomp','Rock Slide'),unit('Heatran')),/Rock Slide → Heatran/);
});
test('Tailwind considers a slower partner and reorders pending actions in the same turn',()=>{
  const t=run(fixture(unit('Rillaboom','Wood Hammer'),unit('Torkoal'),unit('Whimsicott','Tailwind'),undefined,unit('Garchomp','Dragon Claw')),false);
  assert.match(t[0],/Tailwind.*Wood Hammer.*Dragon Claw/);
});
test('opening recommendations cover rival lead alternatives with a single projected Mega',()=>{
  const r=fixture(unit('Heatran','Earth Power','Flash Fire','Heatranite'),unit('Garchomp','Stomping Tantrum'),unit('Whimsicott','Tailwind'));
  for(const choices of [r.plans,r.rivals])for(const plan of choices){
    assert.equal(plan.pairs.length,6);
    assert.equal(plan.pairs[0].openings.length,3);
    assert.equal(new Set(plan.pairs[0].openings.map(o=>o.lead.join())).size,3);
    assert.ok(plan.pairs.every(p=>Number.isFinite(p.score)&&p.megas.length<=1));
  }
});
test('point search handles faster, bulkier and offensive unknown rivals and Trick Room',()=>{
  const a=unit('Garchomp','Dragon Claw'),b=unit('Salamence','Dragon Claw');
  const x=M.optimize(a,b,'dragonclaw','dragonclaw',{stress:true},'speed');
  assert.equal(x.cases.length,4);
  assert.ok(x.cases.every(c=>x.after.speed>c.target));
  assert.equal(Object.values(x.set[5].values).reduce((a,b)=>a+b),66);
  const y=M.optimize(a,[...b,{line:'SPs: 32 HP',values:{hp:32}}],'dragonclaw','dragonclaw',{room:true},'speed');
  assert.equal(y.canPass,false);
  const z=M.optimize(a,[...b,{line:'SPs: 32 Spe',values:{spe:32}}],'dragonclaw','dragonclaw',{stress:true,room:true},'speed');
  assert.equal(z.cases.length,1);
  assert.ok(z.after.speed<z.after.target);
});
test('recovery, guarding and setup moves are recognized and applied',()=>{
  const p=M.member(['Garchomp','','','',['Spiky Shield','Iron Defense','Dragon Dance','Roost']]);
  assert.equal(p.skipped.length,0);
  assert.ok(p.guard);
  assert.match(run(fixture(unit('Salamence','Dragon Dance'),unit('Torkoal'),undefined,unit('Garchomp')))[0],/Dragon Dance/);
});
test('opponent model uses only eligible history before the UTC cutoff and falls back for single-event filters',()=>{
  const c=require('./counter55')(E),published=require('./snapshot/models55.json');
  const sample=require('./snapshot/events.json').events;
  const cutoff='2026-12-12',past=sample.filter(e=>e.date<cutoff&&E.regulation(e)!=='conflict');
  if(past.length<2)return;
  const base=M.trainForecast(sample,cutoff);
  const last=past.map(e=>e.date.slice(0,10)).sort().at(-1);
  const checkpoint=published.models.find(m=>m.through===last&&m.pairs===base.count);
  const trained=c.model(sample,cutoff,published,base);
  assert.equal(!!trained.counters,!!checkpoint&&base.count>=500);
  const [a,b]=past.flatMap(e=>e.sheets).slice(0,2).map(s=>s.mons);
  assert.ok(Math.abs(trained.predict(a,b)+trained.predict(b,a)-1)<1e-10);
  assert.equal(trained.predict(a,a.slice().reverse()),.5);
  assert.equal(trained.predict(a,b),c.model(past,cutoff,published,base).predict(a,b));
  const one=M.trainForecast([past[0]],cutoff);
  assert.equal(c.model([past[0]],cutoff,published,one),one);
});
test('a hard switch preserves Fake Out on the first action and avoids repeating Intimidate',()=>{
  const t=run(fixture(unit('Sneasler','Close Combat'),unit('Espeon','Psychic'),
    unit('Whimsicott'),unit('Incineroar','Fake Out','Intimidate')));
  assert.match(t[0],/Incineroar used Intimidate/);
  assert.match(t[1],/Incineroar · Fake Out/);
  assert.doesNotMatch(t[1],/used Intimidate/);
});
