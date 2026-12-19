'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const Replay=require('./replays')(ref),P=require('./policy65')(E,ref,require('./moveinfo65.json'));
const policy=require('./snapshot/models65.json').policy,model=require('./snapshot/models7.json').model;
const M=require('./matchups')(E,ref,policy.actions,model),intel=require('./intel7')(E);
const log=require('./snapshot/example6.json').log,g=Replay.parse(log);
const coach=()=>require('node:fs').existsSync('./coach8.js')?require('./coach8')(E,ref,P,policy,M,intel,model.switch):null;
test('simulation-only calibration shrinks extreme scores symmetrically and rejects early dates',()=>{
  assert.equal(typeof intel.practice8,'function');
  assert.equal(intel.practice8(.5),.5);
  assert.equal(intel.practice8(.8,'2026-12-16'),null);
  assert.equal(intel.practice8(.8,'2026-12-19').toFixed(3),'0.549');
  assert.ok(Math.abs(intel.practice8(.3)+intel.practice8(.7)-1)<1e-10);
  assert.equal(intel.practice8(NaN),null);
});
test('one target versus spread and defensive plays get priority over a cosmetic alternative',()=>{
  const c=coach(),plans=c.plan(g.turns[0],'p1').plans;
  assert.notDeepEqual(plans[0].actions.map(x=>x.target),plans[1].actions.map(x=>x.target));
  assert.equal(c.plan(g.turns[0],'p1').threats.find(x=>x.move==='Hyper Voice').spread,true);
});
test('redirection never sits beside an already guarded partner',()=>{
  for(const p of coach().plan(g.turns[6],'p1').plans){
    const ids=p.actions.map(a=>a.id);
    assert.ok(!(ids.includes('protect')&&ids.includes('followme')));
  }
});
test('a trade after acting is reviewed separately from a lost action',()=>{
  const c=coach();
  assert.ok(c.report(g,'p1',3).flags.some(x=>x.kind==='trade'&&x.turn===3&&x.name==='Regidrago'));
  assert.equal(c.report(g,'p1',2).flags.length,0);
  assert.ok(!c.report(g,'p1',3).flags.some(x=>x.kind==='before'));
});
test('team notes link the recorded hit to a teammate only after the teammate appears',()=>{
  const c=coach();
  const before=c.report(g,'p1',3);
  assert.ok(!JSON.stringify(before).includes('Indeedee'));
  const suggestion=c.report(g,'p1',8).tips.find(x=>x.name==='Regidrago');
  assert.match(suggestion.text,/Last Respects/);
  assert.match(suggestion.text,/Indeedee-F/);
  const recoil=Replay.parse(log.replace('|-damage|p1b|0 fnt','|-damage|p1b|0 fnt|[from] Recoil'));
  assert.ok(!c.report(recoil,'p1',8).tips.some(x=>x.text.includes('Last Respects')));
});
test('a solo actor cannot redirect and a partner immune to Earthquake is safe',()=>{
  const c=coach(),t=structuredClone(g.turns[3]);
  delete t.start.p1a;
  const r=c.plan(t,'p1',{sets:[['Indeedee-F','','','',['Follow Me']]]});
  assert.equal(r.plans.length,0);
  const both=c.plan(g.turns[0],'p1',{sets:[['Talonflame','','','',['Heat Wave']],['Regidrago','','','',['Earthquake']]]});
  assert.ok(!both.plans.some(p=>p.actions.some(x=>x.allyRisk)));
});
test('builder sets can include an attacker not in the replay sample',()=>{
  const x=coach().plan(g.turns[0],'p1',{sets:[['Regidrago','','','',['Dragon Claw']]]});
  assert.ok(x.plans[0].actions.some(x=>x.id==='dragonclaw'&&!x.assumed));
});
const sets=[['Talonflame','','','',['Tailwind','Flare Blitz','Protect']],['Regidrago','','','',['Dragon Energy','Protect']]];
test('pre-turn field and revealed form snapshots never advance early',()=>{
  assert.equal(g.turns[0].field.terrain,'Grass');
  assert.equal(g.turns[0].start.p2a.mega,undefined);
  assert.equal(g.turns[1].start.p2a.mega,'Salamence-Mega');
  assert.equal(g.turns[1].field.tailwind.p1,false);
  assert.equal(g.turns[2].field.tailwind.p1,true);
  assert.equal(g.turns[3].field.terrain,'Psychic');
  assert.equal(g.turns[2].lost.p2,1);
});
test('recommendations are invariant to current and future actions and the result',()=>{
  const C=coach();assert.ok(C);
  const x=Replay.parse(log.split('|turn|2')[0]+'|turn|2\n|move|p2a|Protect|p2a\n|win|p2');
  const a=C.plan(g.turns[1],'p1'),b=C.plan(x.turns[1],'p1');
  assert.deepEqual(a,b);assert.equal(a.plans.length,2);
  assert.equal(a.plans[0].actions.length,2);
  assert.ok(a.plans[0].actions.every(r=>!r.assumed||r.support>0));
  assert.notDeepEqual(a.plans[0].actions,a.plans[1].actions);
});
test('builder moves are a hard limit and a protected slot receives no projected damage',()=>{
  const C=coach();assert.ok(C);
  const input={sets:[sets[0].slice(0,4).concat([['Flare Blitz']]),sets[1].slice(0,4).concat([['Dragon Energy']])]};
  const a=C.plan(g.turns[0],'p1',input);
  assert.deepEqual(a.plans[0].actions.map(r=>r.id),['flareblitz','dragonenergy']);
  assert.ok(a.plans[0].damage.p2b>0);
  const b=C.plan(g.turns[0],'p1',{...input,guard:'p2b'});
  assert.equal(b.plans[0].damage.p2b,0);
  assert.ok(b.plans[0].damage.p2a>0);
  assert.ok(b.plans[0].actions.every(r=>!r.assumed));
});
test('reserves must already have been revealed, alive and off the field',()=>{
  const C=coach();assert.ok(C);
  const fixture=log.split('|turn|1')[0]+'|turn|1\n|switch|p1a|Heatran, L50|100/100\n|turn|2\n|move|p1a|Protect|p1a\n|faint|p1a\n|switch|p1a|Talonflame, L50|90/100\n|turn|3\n';
  const w=Replay.parse(fixture);
  assert.deepEqual(C.plan(w.turns[0],'p1').reserves,[]);
  assert.deepEqual(C.plan(w.turns[1],'p1').reserves.map(x=>x.name),['Talonflame']);
  assert.deepEqual(C.plan(w.turns[2],'p1').reserves,[]);
});
test('entry-only attacks, Psychic Terrain and known choice locks constrain plans',()=>{
  const C=coach();assert.ok(C);
  const one=(name,moves,item='')=>[name,item,'','',moves];
  const turn=structuredClone(g.turns[1]);
  turn.start.p2b.last='woodhammer';
  const a=C.plan(turn,'p2',{sets:[one('Rillaboom',['Fake Out','Wood Hammer','Knock Off'],'Choice Band')]});
  assert.ok(a.plans.length>0&&a.plans.every(p=>p.actions.find(m=>m.slot==='p2b')?.id==='woodhammer'));
  const b=C.plan(g.turns[3],'p2',{sets:[one('Basculegion',['Aqua Jet'])]});
  assert.ok(b.plans.length&&b.plans.every(p=>p.actions.find(m=>m.id==='aquajet').target==='p1a'));
});
test('review reports confirmed immunities and lost actions only after reveal',()=>{
  const C=coach();assert.ok(C);
  const log2=log.split('|turn|1')[0]+'|turn|1\n|move|p2b|Earth Power|p1a\n|-immune|p1a\n|turn|2\n|move|p1a|Flare Blitz|p2b\n|faint|p2b\n|win|p1';
  const match=Replay.parse(log2);
  assert.equal(C.report(match,'p2',0).flags.length,0);
  const first=C.report(match,'p2',1);
  assert.ok(first.flags.some(x=>x.kind==='immune'&&x.name==='Rillaboom'));
  assert.ok(first.flags.every(x=>x.turn===1));
  assert.ok(!C.report(match,'p1',1).flags.some(x=>x.kind==='immune'));
  const all=C.report(match,'p2',2);
  assert.ok(all.flags.some(x=>x.kind==='before'&&x.name==='Rillaboom'));
  assert.ok(all.tips.some(x=>x.name==='Rillaboom'&&x.count>=1));
});
test('BO3 weights use earlier opponents only, preserve normalization and ignore duplicates',()=>{
  const C=coach();assert.ok(C);
  const games=C.append([],g);
  assert.throws(()=>C.append(games,Replay.parse(log)),/already/i);
  const next=Replay.parse(log.replace('|move|p2b|Fake Out','|move|p2b|Protect'));
  assert.throws(()=>C.append([g,next,g],next),/three/i);
  const prior=C.profile([g],['p2']);
  const moves=[{id:'fakeout',value:.5},{id:'protect',value:.5}];
  const adapted=C.adjust(moves,'Rillaboom',true,prior);
  assert.ok(adapted[0].id==='fakeout'&&adapted[0].value>.5&&adapted[0].value<.8);
  assert.equal(moves[0].value,.5);
  assert.ok(Math.abs(adapted.reduce((n,x)=>n+x.value,0)-1)<1e-10);
  assert.deepEqual(C.adjust(moves,'Rillaboom',true,C.profile([g],['p1'])),moves);
  assert.deepEqual(C.adjust(moves,'Rillaboom',true,C.profile([],[])),moves);
});
test('an unidentified actor gets no invented actions',()=>{
  const C=coach();assert.ok(C);
  const game=Replay.parse(log.replaceAll('Regidrago','Unknown').replaceAll('Talonflame','Unknown2'));
  assert.equal(C.plan(game.turns[0],'p1').plans.length,0);
});
