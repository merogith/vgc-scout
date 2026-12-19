'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const teams=[['Incineroar','Torkoal','Whimsicott','Primarina','Garchomp','Salamence'],
 ['Rillaboom','Heatran','Froslass','Gengar','Regidrago','Sneasler']];
const log=['|gametype|doubles',...teams.flatMap((team,i)=>team.map(n=>'|poke|p'+(i+1)+'|'+n+', L50')),
  '|player|p1|privateName','|player|p2|otherName','|switch|p1a: Ace|Incineroar, L50|100/100','|switch|p1b: A|Torkoal, L50|100/100',
  '|switch|p2a: B|Rillaboom, L50|100/100','|switch|p2b: C|Heatran, L50|100/100','|turn|1',
  '|switch|p1b: Q|Whimsicott, L50|100/100','|move|p1a: Ace|Fake Out|p2a: B',
  '|move|p2b: C|Heat Wave|p1b: Q','|faint|p1b: Q','|switch|p1b: J|Garchomp, L50|100/100',
  '|turn|2','|move|p1a: Ace|U-turn|p2a: B','|switch|p1a: A|Torkoal, L50|100/100|[from] U-turn',
  '|move|p2a: B|Protect|p2a: B','|win|privateName'].join('\n');
const sample={id:'gen9championsvgc2026regmd-98237463',time:1797355555,log};
const extract=x=>require('./pack7.cjs')(x);
test('extract public preview, lead and observed members without leaking player information',()=>{
  const g=extract(sample);
  assert.deepEqual(g.sides[0].six,teams[0].map(E.key).sort());
  assert.deepEqual(g.sides[0].picks,['incineroar','torkoal','whimsicott','garchomp']);
  assert.deepEqual(g.sides[1].picks,['rillaboom','heatran']);
  assert.equal(g.switches.filter(row=>row[2]).length,1);
  assert.equal(g.switches.length,5);
  assert.doesNotMatch(JSON.stringify(g),/privateName|otherName|Ace|98237463/);
  assert.equal(extract({...sample,id:'gen9championsvgc2026regmdbo3-934565223'}).sig,g.sig);
  for(const change of [{private:1},{password:'pw'},{id:'gen9ou-98349582'},{log:log.replace('|poke|p1|Salamence','|poke|p1|Garchomp')},{log:log.replace('|win|','|unknown|')}])
    assert.equal(extract({...sample,...change}),null);
});
test('switch features only see the board before a decision and exclude mandatory replacements',()=>{
  const a=extract(sample),b=extract({...sample,log:log.replace('Fake Out','Protect')});
  assert.deepEqual(a.switches.slice(0,3),b.switches.slice(0,3));
  assert.equal(a.switches[0][0],'torkoal');
  assert.equal(a.switches[0][2],1);
  const api=require('./intel7')(E);
  assert.equal(api.probability({bias:3,weights:[],offsets:{}},{name:'Heatran',hp:1,bench:false},[],1),0);
});
test('Choice lock after Fake Out finds a live reserve unless trapped or switches disabled',()=>{
  const M=require('./matchups')(E,ref),unit=(n,move='Protect',trait='',item='')=>[n,item,trait,'Serious',[move]];
  const run=(ability,enabled)=>{
    const a=teams[0].map(n=>unit(n)),b=teams[1].map(n=>unit(n));
    a[0]=unit('Incineroar','Fake Out','','Choice Scarf');b[0]=unit('Gothitelle','Protect',ability);
    const order=[0,1,2,3];
    return M.simulate(M.analyze(a,b),order,order,1,182,{switching:enabled}).trace.map(t=>t.notes.join('|'));
  };
  assert.match(run('',true)[1],/Incineroar switched to/);
  assert.doesNotMatch(run('Shadow Tag',true).join(),/Incineroar switched to/);
  assert.doesNotMatch(run('',false).join(),/Incineroar switched to/);
});
test('a returning Mega is not counted as a fifth Pokémon or a new training species',()=>{
  const edited=sample.log.replace('Torkoal, L50|100/100|[from]','Torkoal-Mega, L50|100/100|[from]')
    .replaceAll('Torkoal','Salamence').replace('|poke|p1|Salamence, L50\n|poke|p2','|poke|p1|Torkoal, L50\n|poke|p2');
  const g=extract({...sample,log:edited});
  assert.deepEqual(g?.sides[0].picks,['incineroar','salamence','whimsicott','garchomp']);
});
test('daily feature pack includes only the approved preview projection',()=>{
  const g=require('./pack65.cjs')(sample);
  assert.deepEqual(g.intel7,extract(sample));
});
test('preview rankings use matchup evidence, provide legal fallback and ignore slot order',()=>{
  const api=require('./intel7')(E),[a,b]=teams;
  const model={species:{incineroar:[90,22],torkoal:[80,20]},pairs:{'incineroar+torkoal':[120,80]},vs:{'incineroar>heatran':[80,60]}};
  const get=team=>api.rank(model,team,b,2);
  assert.equal(get(a).length,15);
  assert.deepEqual(get(a)[0].slots,[0,1]);
  assert.equal(get(a)[0].support,2);
  const names=team=>get(team)[0].slots.map(i=>team[i]).sort();
  assert.deepEqual(names(a),names([...a].reverse()));
  const r=api.rank({species:{},pairs:{},vs:{}},a,b,4);
  assert.equal(r.length,15);
  assert.ok(r.every(x=>x.score===0&&x.support===0&&new Set(x.slots).size===4));
});
test('learned switches conserve action probabilities and calibration is seat symmetric',()=>{
  const api=require('./intel7')(E);
  const p=api.actions([.45,.18,.27,.1],.2);
  assert.ok(Math.abs(p[0]-.4)<1e-10);
  assert.equal(p[3],.2);
  assert.ok(Math.abs(p.reduce((a,b)=>a+b)-1)<1e-10);
  const blend={prior:.9,sim:.1};
  assert.ok(Math.abs(api.calibrated(blend,.8,.55)-.575)<1e-10);
  assert.ok(Math.abs(api.calibrated(blend,.2,.45)-.425)<1e-10);
});
test('one-click preview choices select a compatible four and lead even if the top picks conflict',()=>{
  const api=require('./intel7')(E);
  const plans=[{four:[1,3,4,5],pairs:[{lead:[1,3]},{lead:[3,5]}]},
    {four:[0,1,2,3],pairs:[{lead:[1,2]},{lead:[2,0]}]}];
  const leads=[{slots:[0,2]},{slots:[3,5]}],fours=[{slots:[1,3,4,5]},{slots:[0,1,2,3]}];
  assert.deepEqual(api.selectPlan(plans,leads,fours,leads[0]),[1,1]);
  assert.deepEqual(api.selectPlan(plans,leads,fours,fours[0]),[0,1]);
});
