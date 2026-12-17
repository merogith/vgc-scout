'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json'));
const ref=require('./reference.json'),M=require('./matchups')(E,ref);
const api=()=>require('./replays')(ref);
const sample=[
 '|gametype|doubles','|player|p1|First','|player|p2|Second',
 '|switch|p1a: Ace|Heatran, L50|100/100','|switch|p1b: A|Umbreon, L50|100/100',
 '|switch|p2a: B|Rillaboom, L50|100/100','|switch|p2b: C|Torkoal, L50|100/100',
 '|turn|1','|switch|p1b: D|Garchomp, L50|100/100','|move|p1a: Ace|Protect|p1a: Ace',
 '|move|p2a: B|U-turn|p1b: D','|switch|p2a: X|Gengar, L50|100/100',
 '|move|p2b: C|Heat Wave|p1b: D','|-damage|p1b: D|30/100',
 '|turn|2','|move|p2a: X|Shadow Ball|p1b: D','|faint|p1b: D',
 '|switch|p1b: A|Umbreon, L50|100/100','|turn|3','|move|p1a: Ace|Earth Power|p2b: C','|win|First'
].join('\n');
test('replays keep the pre-turn state, forced entries and pivots separate from switches',()=>{
  const game=api().parse(sample);
  assert.equal(game.winner,'p1');
  assert.equal(game.turns.length,3);
  const [a,b,c]=game.turns;
  assert.equal(a.start.p1b.name,'Umbreon');
  assert.deepEqual(a.actions.map(x=>x.type),[3,1,0,0]);
  assert.equal(b.start.p1b.hp,.3);
  assert.equal(b.start.p1a.previous,1);
  assert.equal(b.start.p2a.name,'Gengar');
  assert.equal(c.start.p1b.name,'Umbreon');
  assert.equal(b.actions.length,1);
  assert.equal(b.faints[0],'Garchomp');
  assert.deepEqual(api().parse(sample.split('|move|p1a: Ace|Earth')[0]).turns[2].start,c.start);
  assert.ok(!JSON.stringify(game).includes('First'));
});
test('replay links allow only public Showdown IDs and plain text rejects invalid battles',()=>{
  const r=api(),id='gen9championsvgc2026regmd-1234567';
  assert.equal(r.publicId('https://replay.pokemonshowdown.com/'+id+'.json'),id);
  for(const s of ['https://evil.example/'+id,id+'-privatepw','https://replay.pokemonshowdown.com.evil/'+id])assert.equal(r.publicId(s),null);
  assert.throws(()=>r.parse('hello'));
  assert.throws(()=>r.parse(sample.replace('doubles','singles')));
  assert.throws(()=>r.parse('x'.repeat(1000001)));
});
test('replay tendencies use prior states and mask an impossible switch',()=>{
  const r=api(),model={total:[70,10,10,10],groups:{'mon:heatran':[1,40,0,3]}};
  const p=r.predict(model,{name:'Heatran',hp:1,previous:-1,bench:false},1);
  assert.equal(p[3],0);assert.ok(p[1]>p[0]);
  assert.ok(Math.abs(p.reduce((a,b)=>a+b)-1)<1e-10);
  assert.ok(Math.abs(r.predict(model,{name:'Unknown',hp:1,bench:true},1)[0]-.7)<1e-10);
});
test('even trial counts give complementary results after reversing sides',()=>{
  const [a,b]=require('./snapshot/events.json').events.flatMap(e=>e.sheets).filter(s=>!E.sheetIssue(s.mons)).slice(0,2).map(s=>s.mons);
  const r=M.analyze(a,b),l=M.order(r.plans[0],0),o=M.order(r.rivals[0],0);
  const x=M.simulate(r,l,o,24,319),y=M.simulate({a:r.b,b:r.a},o,l,24,319);
  assert.deepEqual([x.wins,x.losses,x.draws,x.turns],[y.losses,y.wins,y.draws,y.turns]);
});
test('a healthy opening can use Protect under pressure',()=>{
  const units=['Garchomp','Salamence','Incineroar','Torkoal','Whimsicott','Froslass'].map(n=>[n,'','','Serious',['Protect','Dragon Claw']]);
  const r=M.analyze(units,units),ids=[0,1,2,3];
  assert.ok(Array.from({length:24},(_,i)=>M.simulate(r,ids,ids,1,1000*i+7).trace[0].notes).flat().some(x=>x.endsWith(' guarded')));
});
test('familiarity forecast is symmetric and ignores all future results',()=>{
  const C=require('./counter55')(E),data=require('./snapshot/events.json'),through='2026-12-12';
  const base=M.trainForecast(data.events,through);
  const old=C.model(data.events,through,require('./snapshot/models55.json'),base);
  const fit=require('./snapshot/models6.json'),score=C.enhance(data.events,through,fit,old);
  assert.ok(score.context);
  const [a,b]=data.events[0].sheets.slice(0,2).map(s=>s.mons);
  const limited=C.enhance(data.events.filter(e=>e.date<through),through,fit,old);
  assert.ok(Math.abs(score.predict(a,b)+score.predict(b,a)-1)<1e-10);
  assert.equal(score.predict(a,b),limited.predict(a,b));
  assert.equal(C.enhance([],through,fit,base),base);
});
test('priority-blocked Fake Out is passed over for a legal attack',()=>{
  const set=(n,m,ab='')=>[n,'',ab,'Serious',m],fill=['Whimsicott','Garchomp','Salamence','Gengar','Umbreon'].map(n=>set(n,['Protect']));
  const one=[set('Incineroar',['Fake Out','Low Kick']),...fill];
  const two=[set('Farigiraf',['Protect'],'Armor Tail'),...fill];
  const ids=[0,1,2,3],game=M.simulate(M.analyze(one,two),ids,ids,1,182,{switching:false});
  assert.match(game.trace[0].notes.join(' '),/Incineroar · Low Kick/);
});
