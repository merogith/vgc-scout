'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json'));
const M=require('./matchups')(E,require('./reference.json')),S=require('./series')(E,M);
const events=require('./snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
const sheets=events.flatMap(event=>event.sheets.map(s=>({...s,event}))),fit=E.train(sheets);
const own=E.build(fit,['Heatran','Rillaboom'])[0].sets;
const field=S.select(sheets,'winners',10);
const finish=it=>{let s;do{s=it.next();}while(!s.done);return s.value;};
const paste=E.exportText(own);
test('reject duplicate moves, impossible combinations, unlisted items and forms',()=>{
  const replace=(regex,to)=>M.parse(paste.replace(regex,to),fit);
  assert.throws(()=>replace(/^- .+\n- .+/m,'- Protect\n- Protect'),/duplicate/i);
  assert.throws(()=>replace(/^- .+$/m,'- Spore'),/Spore/);
  assert.throws(()=>replace(/@ .*$/m,'@ MyInventedItem'),/item/i);
  assert.throws(()=>replace(/Ability: .*$/m,'Ability: MadeUp'),/ability/i);
  assert.throws(()=>replace(/Ability: .*$/m,'Ability: Drizzle'),/ability/i);
  assert.throws(()=>replace(/@ .*$/m,'@ '+own[1][1]),/duplicate/i);
  assert.throws(()=>replace(/^Heatran/,'Kyogre'),/M-D/);
  assert.throws(()=>replace(/^\w+ Nature$/m,'Sleepy Nature'),/nature/i);
});
test('invalid sheets cannot enter the battle pool and held-out opponents never repeat a six',()=>{
  const broken=own.map(m=>m.slice());broken[0][1]=broken[1][1];
  assert.equal(S.select([{sheet:null,event:events[0],place:1,mons:broken}],'winners',1).length,0);
  const check=S.reserve(sheets,field,'winners',5);
  assert.equal(check.length,5);
  const group=({sheet})=>sheet.mons.map(m=>m[0]).sort().join();
  assert.ok(check.every(c=>!field.some(f=>group(c)===group(f))));
  const base=finish(S.run(own,field.slice(0,2),50));
  const result=finish(S.coach(fit,base,check));
  assert.equal(result.validation.total,250);
  assert.equal(result.validation.wins,finish(S.run(own,check,50,917)).wins);
  assert.equal(result.retests.length,result.checked);
  for(const s of result.retests){
    const checked=finish(S.run(s.sets,check,50,917));
    assert.equal(s.validationDelta,checked.wins-result.validation.wins);
    assert.equal(result.suggestions.includes(s),s.delta>=result.minimum&&s.validationDelta>0);
  }
  assert.throws(()=>finish(S.coach(fit,base,base.field)),/overlap/i);
});
test('Substitute fails safely if a faster attack leaves too little HP',()=>{
  const a=['Torkoal','Whimsicott','Sneasler','Heatran','Garchomp','Froslass'].map(n=>unit(n,['Protect']));
  const b=a.slice();a[0]=unit('Torkoal',['Substitute']);b[0]=unit('Basculegion',['Hydro Pump']);
  const order=[0,1,2,3], x=M.simulate(M.analyze(a,b),order,order,50);
  assert.equal(x.wins+x.losses+x.draws,50);
});
test('all eligible forms have stats and exportable provisional sets',()=>{
  for(const id of Object.keys(E.rules.forms)){
    const set=E.provisional(E.species(id)[0]);
    assert.ok(set,id);
    assert.ok(M.member(set).speed>0,id);
    assert.equal(E.invalid(set),'',id);
    assert.deepEqual(M.parse(E.exportText([set]),fit,true)[0].slice(1),set.slice(1),id);
  }
});
const unit=(n,moves,a='',item='',nature='Serious')=>[n,item,a,nature,moves];
test('pressure respects immunities, level 50 nature, points and defensive item',()=>{
  const ground=M.member(unit('Garchomp',['Earthquake']));
  const rotom=M.member(unit('Rotom-Wash',['Hydro Pump'],'Levitate'));
  assert.equal(M.strongest(ground,rotom).impact,0);
  const a=unit('Heatran',['Earth Power'],'Flash Fire');
  const unboosted=M.member(a);
  const boosted=M.member([...a.slice(0,3),'Modest',a[4],{values:{spa:32}}]);
  assert.ok(boosted.spa>unboosted.spa+32);
  const vest=M.member(unit('Rillaboom',['Wood Hammer'],'Grassy Surge','Assault Vest'));
  assert.ok(vest.spd>M.member(unit('Rillaboom',['Wood Hammer'])).spd);
  assert.equal(M.strongest(M.member(unit('Torkoal',['Heat Wave'])),boosted).impact,0);
});
test('one Mega per side, Snow enables Aurora Veil and Calm Mind can boost',()=>{
  const side=[unit('Froslass',['Aurora Veil'],'Cursed Body','Froslassite'),
    unit('Heatran',['Calm Mind'],'Flash Fire','Heatranite'),...own.filter(m=>!['Froslass','Heatran'].includes(m[0]))];
  const passive=own.map(m=>[...m.slice(0,4),['Protect']]);
  const x=M.simulate(M.analyze(side,passive),[0,1,2,3],[0,1,2,3],1).trace.flatMap(t=>t.notes).join(' ');
  assert.match(x,/Froslass-Mega/);assert.doesNotMatch(x,/Heatran-Mega/);
  assert.match(x,/Aurora Veil/);assert.match(x,/Calm Mind/);
});
test('Parting Shot switches out, Wide Guard blocks spread attacks, Haze clears boosts',()=>{
  const order=[0,1,2,3],passive=own.map(m=>[...m.slice(0,4),['Protect']]);
  const a=passive.slice(),b=passive.slice();
  a[0]=unit('Incineroar',['Parting Shot']);a[1]=unit('Hitmontop',['Wide Guard']);
  b[0]=unit('Garchomp',['Earthquake']);
  const log=()=>M.simulate(M.analyze(a,b),order,order,1).trace.flatMap(t=>t.notes).join(' ');
  assert.match(log(),/Parting Shot/);assert.match(log(),/Wide Guard/);
  a[0]=unit('Torkoal',['Haze']);b[0]=unit('Heatran',['Nasty Plot']);
  assert.match(log(),/Haze/);
});
test('builder can keep an eligible unfamiliar member without borrowing an incompatible set',()=>{
  const training=E.train(sheets.filter(s=>!s.mons.some(m=>m[0]==='Heatran')));
  const b=E.build(training,['Heatran','Rillaboom'])[0];
  assert.ok(b);
  assert.match(b.notes[0],/provisional/i);
  assert.equal(b.sources[0],null);
  assert.ok(b.sets[0][4].length>=1);
  assert.doesNotThrow(()=>M.parse(E.exportText(b.sets),training));
  const corrupted=own.map(m=>m.slice());corrupted[0][2]='MadeUp';
  assert.equal(E.train([{mons:corrupted}]).options.get('Heatran').length,0);
});
test('preserve fields and supply just the missing moves on input without attacks',()=>{
  const parts=paste.split('\n\n');
  parts[0]='Heatran @ Lum Berry\nAbility: Flame Body\nTimid Nature\nSPs: 32 SpA / 32 Spe / 2 HP';
  const sets=M.parse(parts.join('\n\n'),fit);
  assert.deepEqual(sets[0].slice(0,4),['Heatran','Lum Berry','Flame Body','Timid']);
  assert.equal(sets[0][4].length,4);
  assert.match(E.exportText(sets),/32 Spe/);
  assert.deepEqual(M.parse(E.exportText(sets),fit),sets);
  assert.throws(()=>M.parse(parts.join('\n\n').replace('32 Spe','33 Spe'),fit),/32/);
  assert.throws(()=>M.parse(parts.join('\n\n').replace('2 HP','3 HP'),fit),/66/);
});
test('automatic leads, reserves and fixed-seed scores are independent of paste order',()=>{
  const rev=own.slice().reverse();
  for(const {sheet:{mons}} of field){
    const game=M.analyze(own,mons),r=M.analyze(rev,mons.slice().reverse());
    function plan(rep){
      const a=M.order(rep.plans[0],0),b=M.order(rep.rivals[0],0);
      return [a.map(i=>rep.a[i].name),b.map(i=>rep.b[i].name),M.simulate(rep,a,b,50)];
    }
    assert.deepEqual(plan(game),plan(r));
  }
});
