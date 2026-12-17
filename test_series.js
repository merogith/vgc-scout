'use strict';
const assert=require('assert').strict;
const E=require('./engine')(require('./types.json'));
const M=require('./matchups')(E,require('./reference.json'));
const S=require('./series')(E,M);
const events=require('./snapshot/events.json').events;
const sheets=events.flatMap(event=>event.sheets.map(s=>({...s,event})));
const model=E.train(sheets);
const sets=names=>names.map(name=>model.options.get(name)[0].m);
const own=sets(['Heatran','Rillaboom','Regieleki','Froslass','Primarina','Sneasler']);
const enemy=M.parse('Whimsicott, Regidrago, Garchomp, Salamence, Incineroar, Farigiraf',model);
const team=sets(['Garchomp','Sneasler','Rillaboom','Talonflame','Regieleki','Incineroar']);
const row=(id,players,place,mons)=>({event:{id,date:'2026-12-10',players},place,mons});
const fixture=[
  row('unknown',1000,null,own),row('late',1000,9,own),row('zero',1000,0,own),
  row('small',16,1,enemy),row('large',120,1,enemy.slice().reverse()),
  row('middle',55,1,team),row('top',200,8,own),row('again',25,2,own),row('third',25,4,own),
  row('broken',900,1,enemy.slice(1)),row('same',800,1,enemy.map(()=>enemy[1]))
];
// Exclude unplaced rows, incomplete sheets and duplicate species. Keep the actual winning sets.
const winners=S.select(fixture,'winners',5);
assert.deepEqual(winners.map(x=>x.sheet.event.id),['large','middle']);
assert.deepEqual(winners[0].sheet.mons,enemy.slice().reverse());
assert.equal(winners[0].appearances,2);
assert.deepEqual(S.select(fixture,'top8',2).map(x=>x.sheet.event.id),['again','large']);
assert.deepEqual(S.select([row('eighth',50,8,own)],'winners',5),[]);
assert.equal(S.select(fixture,'winners',1).length,1);
assert.ok(S.select(sheets,'winners',20).length>0);
console.log('PASS Limitless finish selection, unique rosters and representative sheets');

// Preserve all six input sets. Matchups must replay the exact four and seed in each row.
function finish(iterator){
  let step;
  do{step=iterator.next();}while(!step.done);
  return step.value;
}
const before=JSON.stringify(own);
const baseline=finish(S.run(own,winners,50));
assert.equal(baseline.total,100);
assert.equal(baseline.rows.length,2);
assert.equal(baseline.wins+baseline.losses+baseline.draws,100);
assert.equal(baseline.brought.reduce((a,b)=>a+b),8);
assert.ok(baseline.rows[0].wins<=baseline.rows[1].wins);
for(const line of baseline.rows){
  const r=M.analyze(own,line.sheet.mons);
  const a=M.order(r.plans[0],0),b=M.order(r.rivals[0],0);
  assert.deepEqual(line.left,a);
  assert.deepEqual(line.right,b);
  const replay=M.simulate(r,a,b,50);
  assert.equal(line.wins,replay.wins);
  assert.equal(line.losses,replay.losses);
  assert.equal(line.draws,replay.draws);
  assert.ok(b.includes(line.threat));
}
assert.deepEqual(finish(S.run(own,winners,50)),baseline);
assert.throws(()=>finish(S.run(own,[],50)),/opponent/i);
const passive=own.map(m=>[...m.slice(0,4),['Protect']]);
const draw=finish(S.run(passive,[{sheet:row('mirror',24,1,passive)}],50));
assert.equal(draw.draws,50);
assert.equal(draw.wins,0);
console.log('PASS autoplay, faithful replays, draws, counters and hardest match first');

// Guard against suggestions that change a second set, reuse an item or overstate a win gain.
const changes=S.candidates(model,own);
assert.ok(changes.some(c=>c.sets[c.slot][0]===own[c.slot][0]));
assert.ok(changes.some(c=>c.sets[c.slot][0]!==own[c.slot][0]));
for(const c of changes){
  const items=c.sets.map(m=>E.key(m[1])).filter(Boolean);
  assert.equal(new Set(items).size,items.length);
  assert.equal(new Set(c.sets.map(m=>E.species(m[0])[2])).size,6);
  assert.ok(sheets.some(s=>s.event.id===c.source&&s.mons.includes(c.sets[c.slot])));
  for(let i=0;i<6;i++)if(i!==c.slot)assert.deepEqual(c.sets[i],own[i]);
}
const report=finish(S.coach(model,baseline));
assert.equal(report.screened,changes.length);
assert.equal(report.checked,3);
assert.ok(report.lead.wins>=baseline.rows[0].wins);
const weak=M.analyze(own,baseline.rows[0].sheet.mons);
assert.equal(report.lead.wins,M.simulate(weak,report.lead.order,baseline.rows[0].right,50).wins);
assert.deepEqual(JSON.stringify(own),before);
// A team of passive sets can benefit from at least one attack against a passive rival.
const assisted=finish(S.coach(model,draw));
assert.ok(assisted.suggestions.length>0);
for(const [base,advice] of [[baseline,report],[draw,assisted]]){
  for(const s of advice.suggestions){
    const checked=finish(S.run(s.sets,base.field,base.count));
    assert.equal(s.delta,checked.wins-base.wins);
    assert.ok(s.delta>0);
    assert.equal(s.changes.reduce((a,b)=>a+b.delta,0),s.delta);
    assert.deepEqual(s.changes.map(c=>c.sheet.event.id).sort(),base.field.map(x=>x.sheet.event.id).sort());
    for(const c of s.changes){
      assert.equal(c.delta,checked.rows.find(r=>r.sheet===c.sheet).wins-base.rows.find(r=>r.sheet===c.sheet).wins);
    }
  }
}
const noOptions=finish(S.coach(E.train([]),baseline));
assert.deepEqual(noOptions.suggestions,[]);
assert.equal(noOptions.checked,0);
console.log('PASS AI set and species changes, pinned slots, source, full retest, lead advice and no-fix case');
