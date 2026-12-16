'use strict';
const assert=require('assert').strict;
const fs=require('fs');
assert.ok(fs.existsSync('./engine.js'),'Tournament analytics module must be available to the page');
const E=require('./engine.js')(require('./types.json'));
const real=require('./snapshot/events.json').events;
const test=(title,fn)=>{try {fn();console.log('PASS',title);}catch(e){console.error(title);throw e;}};
test('Defensive multipliers respect dual types, immunity and form aliases',()=>{
  assert.equal(E.mult('Ground','Heatran'),4);
  assert.equal(E.mult('Ground','Salamence'),0);
  assert.equal(E.mult('Rock','Garchomp'),0.5);
  assert.equal(E.mult('Water','Alolan Raichu'),1);
  assert.equal(E.mult('Fire','Alolan Ninetales'),2);
  assert.equal(E.mult('Dragon','Primarina'),0);
  assert.equal(E.mult('Grass','Heatran'),0.25);
  assert.equal(E.mult('Water','Unknown'),null);
  assert.equal(E.mult('Ground','Low Key Toxtricity'),4);
  const missing=[...new Set(real.flatMap(e=>e.sheets.flatMap(s=>s.mons.map(m=>m[0]))))].filter(n=>!E.species(n));
  if(missing.length)console.warn('Unmapped names excluded from type analysis and AI generation',missing);
});
test('Analysis flags stacks, identifies a switch and finds uncovered threats',()=>{
  const roster=['Heatran','Incineroar','Salamence'];
  let g=E.defense(roster).find(x=>x.type==='Ground');
  assert.deepEqual(g.weak,['Heatran','Incineroar']);
  assert.deepEqual(g.safe,['Salamence']);
  assert.equal(E.defense(['Heatran','Incineroar']).find(x=>x.type==='Ground').safe.length,0);
});
test('Daily usage pools entrants, includes zero appearances and distinguishes no event days',()=>{
  const event=(day,rows)=>({date:'2026-12-0'+day+'T00:00:00Z',sheets:rows.map(n=>({mons:[[n]]}))});
  let d=E.days([event(4,['Heatran','Heatran','Rillaboom']),event(1,['Heatran']),event(1,['Rillaboom','Rillaboom','Rillaboom']),event(2,['Rillaboom'])]);
  assert.equal(d.length,4);assert.equal(d[0].teams,4);assert.equal(d[0].events,2);
  assert.equal(E.share(d[0],'Heatran'),25);assert.equal(E.share(d[1],'Heatran'),0);
  assert.equal(E.share(d[2],'Heatran'),null);
  let move=E.movers(d).find(x=>x.name==='Heatran');
  assert.equal(move.prior,20);assert.ok(Math.abs(move.recent-66.66667)<0.001);
  assert.equal(E.movers(d.slice(0,1)).length,0);
});
test('Changing the training rosters changes partner ranking even when popularity ties',()=>{
  const make=(a,b)=>({mons:[[a],[b]]});
  const fit=(a,b)=>E.train([make('Heatran',a),make('Heatran',a),make('Gyarados',b),make('Gyarados',b)]);
  for(const [a,b] of [['Sneasler','Rillaboom'],['Rillaboom','Sneasler']]){
    let m=fit(a,b);
    assert.ok(m.predict([ 'Heatran' ],a)>m.predict(['Heatran'],b));
    assert.equal(m.pair('Heatran',a),2);
    assert.equal(m.pair(a,'Heatran'),2);
  }
});
test('Time split excludes evaluation teams from training and scores all hidden picks',()=>{
  const evaluate=require('./evaluate.js');
  const sample=(day,tag)=>({date:'2026-12-0'+day+'T00:00:00Z',
    sheets:[{mons:['Heatran','Rillaboom','Sneasler','Garchomp','Froslass',tag].map(n=>[n])}]});
  const score=evaluate([sample(1,'Primarina'),sample(2,'Primarina'),sample(3,'Eevee')],'2026-12-02');
  assert.equal(score.trainTeams,1);
  assert.equal(score.testTeams,2);
  assert.equal(score.total,12);
  assert.equal(score.modelTop3,11);
  assert.equal(score.popularityTop3,11);
});
test('When pairs tie, favor the candidate registered with multiple kept partners together',()=>{
  const rows=[['Heatran','Rillaboom','Raichu'],['Raichu','Sneasler'],['Heatran','Garchomp'],['Rillaboom','Garchomp']];
  const fit=E.train(rows.map(names=>({mons:names.map(n=>[n])})));
  const core=['Heatran','Rillaboom'];
  assert.ok(fit.predict(core,'Raichu')>fit.predict(core,'Garchomp'));
});
test('Incomplete sets contribute to usage without being suggested, except single-move Ditto',()=>{
  const m=E.train([{mons:[
    ['Sneasler','Grassy Seed','Unburden','Adamant',['Close Combat','Gunk Shot','Protect']],
    ['Ditto','Choice Scarf','Imposter','Relaxed',['Transform']]
  ]}]);
  assert.equal(m.counts.get('Sneasler'),1);
  assert.equal(m.options.get('Sneasler').length,0);
  assert.equal(m.options.get('Ditto').length,1);
});
test('Swapping a slot preserves the other five sets and the position of the replacement',()=>{
  const model=E.train(real.flatMap(e=>e.sheets));
  const first=E.build(model,['Heatran','Rillaboom'])[0];
  const locked=new Map(first.sets.map(m=>[m[0],m]));
  const swaps=E.suggest(model,first.names,'Balanced',first.names[2],locked);
  assert.ok(swaps.length);
  for(const s of swaps){
    assert.ok(!s.names.includes(first.names[2]));
    for(let i=0;i<6;i++)if(i!==2)assert.deepEqual(s.sets[i],first.sets[i]);
  }
});
test('Suggestions complete empty and partial cores, keep picks, sets and species distinct',()=>{
  const model=E.train(real.flatMap(e=>e.sheets));
  for (const core of [[],['Heatran','Rillaboom'],['Sneasler','Regieleki','Garchomp','Froslass','Primarina']]){
    const builds=E.build(model,core,'Balanced');
    assert.ok(builds.length,'no candidate team');
    for (const b of builds) {
      assert.deepEqual(b.names.slice(0,core.length),core);
      assert.equal(new Set(b.names.map(n=>E.species(n)[2])).size,6);
      assert.equal(b.sets.length,6);
      const items=b.sets.map(m=>E.key(m[1])).filter(Boolean);
      assert.equal(items.length,new Set(items).size);
      for(const set of b.sets)assert.ok(set[4].length>0 && set[2]);
    }
  }
  for(const mode of ['Tailwind','Trick Room']){
    const b=E.build(model,['Rillaboom'],mode)[0];
    assert.ok(b.sets.some(s=>s[4].includes(mode)));
  }
  assert.equal(E.build(model,['Raichu','Alolan Raichu'],'Balanced').length,0);
  const six=['Heatran','Rillaboom','Sneasler','Primarina','Garchomp','Raichu'];
  const swap=E.build(model,six.slice(0,-1),'Balanced','Raichu')[0];
  assert.ok(!swap.names.includes('Raichu'));
});
