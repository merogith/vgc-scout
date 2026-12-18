'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const M=require('./matchups')(E,ref),R=require('./replays')(ref);
const model=E.train([]);
test('a pasted team cannot quietly lose members when separators are missing',()=>{
  assert.throws(()=>M.parse('Heatran @ Lum Berry\n- Protect\nRillaboom',model,true),/blank line/);
  assert.throws(()=>M.parse('Heatran @ Lum Berry\n- Protect\nRillaboom @ Sitrus Berry',model,true),/blank line/);
  assert.equal(M.parse('Heatran\nLevel: 50\nShiny: Yes\n- Protect\n\nRillaboom\n- Fake Out',model,true).length,2);
});
test('repeated attributes do not overwrite or discard the supplied set',()=>{
  assert.throws(()=>M.parse('Heatran\nAbility: Flash Fire\nAbility: Flame Body\n- Protect',model,true),/ability/i);
  assert.throws(()=>M.parse('Heatran\nTimid Nature\nQuiet Nature\n- Protect',model,true),/nature/i);
});
function play(name,item,moves){
  const idle=n=>[n,'','','Serious',['Protect']];
  const left=[[name,item,'','Serious',moves],...['Torkoal','Blastoise','Pikachu','Sneasler','Charizard'].map(idle)];
  const right=['Umbreon','Tyranitar','Venusaur','Metagross','Espeon','Sneasler'].map(idle);
  return M.simulate(M.analyze(left,right),[0,1,2,3],[0,1,2,3],1,182,{switching:false})
    .trace.map(t=>t.notes.filter(l=>l.includes(name)).join(' '));
}
test('First Impression works on entry and cannot be spammed on later turns',()=>{
  const turns=play('Golisopod','',['First Impression']);
  assert.match(turns[0],/First Impression/);
  assert.doesNotMatch(turns.slice(1).join(),/First Impression/);
});
test('an Assault Vest user cannot set Tailwind',()=>{
  assert.match(play('Whimsicott','',['Tailwind'])[0],/Tailwind/);
  assert.doesNotMatch(play('Whimsicott','Assault Vest',['Tailwind']).join(),/Tailwind/);
});
test('a Choice item blocks changing moves until switching',()=>{
  const turns=play('Incineroar','Choice Scarf',['Fake Out','Flare Blitz']);
  assert.match(turns[0],/Fake Out/);
  assert.doesNotMatch(turns.slice(1).join(),/Flare Blitz/);
  assert.match(play('Incineroar','',['Fake Out','Flare Blitz']).slice(1).join(),/Flare Blitz/);
});
const opening=['|gametype|doubles','|switch|p1a: Ace|Incineroar, L50|100/100','|switch|p1b: A|Umbreon, L50|100/100',
  '|switch|p2a: B|Rillaboom, L50|100/100','|switch|p2b: C|Torkoal, L50|100/100','|turn|1'];
test('sethp changes the next pre-turn board without changing the prior snapshot',()=>{
  const game=R.parse([...opening,'|move|p1b: A|Pain Split|p2a: B','|-sethp|p1b: A|42/100|p2a: B|45/100','|turn|2'].join('\n'));
  assert.equal(game.turns[1].start.p1b.hp,.42);
  assert.equal(game.turns[1].start.p2a.hp,.45);
  assert.equal(game.turns[0].start.p1b.hp,1);
});
test('Ally Switch preserves each actor, recorded recipient and next turn slot',()=>{
  const game=R.parse([...opening,'|move|p1b: A|Ally Switch|p1b: A','|swap|p1b: A|0|[from] move: Ally Switch',
    '|move|p2a: B|Fake Out|p1a: A','|move|p1b: Ace|Flare Blitz|p2a: B','|turn|2'].join('\n'));
  assert.equal(game.turns[0].actions[1].target,'Umbreon');
  assert.equal(game.turns[0].actions[2]?.id,'p1a');
  assert.equal(game.turns[1].start.p1b.name,'Incineroar');
  assert.equal(game.turns[1].start.p1b.last,'flareblitz');
});
test('equivalent field settings reuse a damage calculation, relevant changes recompute it',()=>{
  const a=M.member(['Garchomp','','','',['Earthquake']]);
  const b=M.member(['Heatran','','','',['Protect']]);
  const hit=f=>M.damage(a,b,a.moves[0],f);
  assert.equal(hit({}),hit({sourceHP:1,targetHP:1,weather:'',terrain:'',atk:0,help:false,spread:true}));
  assert.ok(hit({spread:false}).min>hit({}).max);
  assert.ok(hit({targetHP:.2}).ko>0);
  assert.ok(hit({screen:true}).max<hit({}).min);
});
test('all opposing lead pairs are tested against each of our six, with both reserve orders honored',()=>{
  const orders=Array.from({length:6},(_,i)=>[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]][i])
    .map(pair=>[...pair,...[3,2,1,0].filter(n=>!pair.includes(n))]);
  const team=['Garchomp','Heatran','Tyranitar','Blastoise','Umbreon','Metagross'].map(n=>[n,'','','',['Protect']]);
  const it=require('./jobs')(E,M,{type:'grid',team,rival:team,left:orders,right:orders,count:50,switching:false});
  let step;
  do{step=it.next();}while(!step.done);
  assert.equal(step.value.length,36);
  assert.equal(new Set(step.value.map(x=>[x.i,x.j].join('/'))).size,36);
  for(const row of step.value)assert.equal(row.draws,50);
  assert.deepEqual(step.value.find(x=>x.i===0&&x.j===5).ours,[0,1,3,2]);
  assert.deepEqual(step.value.find(x=>x.i===0&&x.j===5).theirs,[2,3,1,0]);
});
