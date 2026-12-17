'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const R=require('./replays')(ref);
const api=()=>require('./policy65')(E,ref,require('./moveinfo65.json'));
const log=[
 '|gametype|doubles','|player|p1|hideMe','|player|p2|secretName',
 '|switch|p1a: Ace|Incineroar, L50|100/100','|switch|p1b: A|Umbreon, L50|100/100',
 '|switch|p2a: B|Rillaboom, L50|100/100','|switch|p2b: C|Torkoal, L50|100/100',
 '|turn|1','|move|p1a: Ace|Fake Out|p2b: C','|move|p2a: B|Protect|p2a: B',
 '|move|p1b: A|Helping Hand|p1a: Ace','|move|p2b: C|Heat Wave|p1b: A|[spread] p1a,p1b',
 '|turn|2','|move|p1a: Ace|Flare Blitz|p2a: B','|faint|p2a: B','|switch|p2a: X|Gengar, L50|100/100',
 '|turn|3','|move|p2a: X|Shadow Ball|p1b: A','|win|hideMe'
].join('\n');
test('tournament form scores are symmetric and exclude later events',()=>{
  const C=require('./counter55')(E),events=require('./snapshot/events.json').events;
  const before='2026-12-12';
  const base=C.enhance(events,before,require('./snapshot/models6.json'),C.model(events,before,
    require('./snapshot/models55.json'),require('./forecast')(E)(events,before)));
  const current=require('./snapshot/models65.json');
  const fit=C.form(events,before,current,base),old=C.form(events.filter(e=>e.date<before),before,current,base);
  const a=events[0].sheets[0].mons,b=events[0].sheets[1].mons;
  assert.ok(fit.form);
  assert.equal(fit.predict(a,b),old.predict(a,b));
  assert.ok(Math.abs(fit.predict(a,b)+fit.predict(b,a)-1)<1e-10);
  assert.equal(C.form(events,before,{models:[]},base),base);
});
test('slot, partner, spread and self labels preserve the battle target',()=>{
  const game=R.parse(log);
  assert.equal(game.turns[0].actions[0].slot,'p2b');
  assert.equal(game.turns[0].start.p1a.last,'');
  assert.equal(game.turns[1].start.p1a.last,'fakeout');
  assert.equal(game.turns[2].start.p2a.fresh,true);
  assert.deepEqual(game.turns[1].start.p1a.seen,['fakeout']);
  assert.deepEqual(game.turns[0].start.p1a.seen,[]);
  const rows=api().examples(game);
  assert.deepEqual(rows.map(x=>x[2]),['b','self','ally','foes','a','b']);
  assert.equal(rows[0][0].left,'rillaboom');
  assert.equal(rows[4][0].guardL,true);
  assert.doesNotMatch(JSON.stringify(rows),/hideMe|secretName|Ace/);
});
test('later turns cannot reveal the move to the predictor',()=>{
  const a=api().examples(R.parse(log)),b=api().examples(R.parse(log.replace('Flare Blitz','Crunch')));
  assert.deepEqual(a[4][0],b[4][0]);
  assert.equal(a[4][0].fresh,false);
  assert.equal(a[0][0].fresh,true);
});
test('known sets mask other moves and single-target odds reverse with defender order',()=>{
  const P=api(),[ctx]=P.examples(R.parse(log))[0];
  const model={counts:{'m:incineroar':{fakeout:80,flareblitz:50,'switch':4}},weights:[0,1,0,0,0,0,0,0]};
  assert.ok(P.predict(model,ctx,['Flare Blitz']).moves.some(m=>m.id==='switch'));
  const a=P.predict(model,{...ctx,bench:false},['Flare Blitz']);
  assert.equal(a.moves.length,1);assert.equal(a.moves[0].id,'flareblitz');
  assert.ok(a.moves[0].target==='a');
  const b=P.predict(model,{...ctx,left:ctx.right,right:ctx.left},['Flare Blitz']);
  assert.equal(b.moves[0].target,'b');
  assert.equal(P.predict(model,{...ctx,fresh:false},['Fake Out','Flare Blitz']).moves[0].id,'flareblitz');
  assert.equal(P.predict(model,{...ctx,right:''},['Flare Blitz']).moves[0].targetProb,1);
  assert.equal(P.predict(model,{...ctx,mon:'unseen'}).moves.length,0);
});
test('unavailable reserves and team-wide moves do not get opponent slot labels',()=>{
  const P=api(),[ctx]=P.examples(R.parse(log))[0];
  assert.equal(P.mode('trickroom'),'field');
  assert.equal(P.mode('earthquake'),'all');
  assert.equal(P.mode('tailwind'),'team');
  assert.equal(P.mode('protect'),'self');
  assert.equal(P.predict({counts:{'m:incineroar':{switch:99,protect:20}},weights:[]},{...ctx,bench:false}).moves[0].id,'protect');
});
