'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./engine')(require('./types.json'));
const M=require('./matchups')(E,require('./reference.json'));
const set=(name,move,ability='',values={},nature='Serious',item='')=>[name,item,ability,nature,[move],{values}];
const ground=set('Garchomp','Earthquake','Rough Skin',{atk:32},'Adamant');
const fire=set('Heatran','Earth Power','Flash Fire',{hp:32,def:2});
const hit=(x,y,field={})=>{const a=M.member(x);return M.damage(a,M.member(y),a.moves[0],field);};
test('level 50 reference rolls, two targets, single target, critical and immunity',()=>{
  const x=hit(ground,fire);
  assert.deepEqual(x.rolls,[264,264,268,268,276,276,280,280,288,288,292,292,300,300,304,312]);
  assert.equal(x.ko,1);
  assert.deepEqual(hit(ground,fire,{spread:false}).rolls,[352,360,360,364,372,376,376,384,388,388,396,400,400,408,412,420]);
  assert.equal(hit(ground,set('Rotom-Wash','Thunderbolt','Levitate')).max,0);
  assert.ok(hit(ground,fire,{burn:true}).max<x.min);
  assert.ok(hit(ground,fire,{critical:true,atk:-2}).min>x.max);
  assert.ok(hit(ground,fire,{screen:true}).max<x.min);
});
test('weather, stages, terrain, health and multi-hit distributions',()=>{
  const water=set('Primarina','Hyper Voice','Liquid Voice');
  assert.ok(hit(water,fire,{weather:'rain'}).min>hit(water,fire).max);
  assert.ok(hit(water,fire,{spa:-1}).max<hit(water,fire).min);
  assert.ok(hit(ground,fire,{terrain:'Grass'}).max<hit(ground,fire).min);
  const eruption=set('Torkoal','Eruption');
  assert.ok(hit(eruption,ground,{sourceHP:.5}).max<hit(eruption,ground).min);
  const multi=hit(set('Dragapult','Dragon Darts'),ground,{spread:false});
  assert.ok(multi.hits>=2&&multi.min>0&&multi.mean>=multi.min&&multi.mean<=multi.max);
});
test('optimizer returns a full legal spread, respects nature and a reachable speed target',()=>{
  const a=set('Garchomp','Dragon Claw','Rough Skin',{hp:32,def:32,atk:2},'Jolly');
  const b=set('Garchomp','Dragon Claw','Rough Skin',{spe:32});
  const old=JSON.stringify(a);
  const x=M.optimize(a,b,'dragonclaw','dragonclaw',{},'speed');
  assert.equal(JSON.stringify(a),old);
  assert.ok(x.after.speed>M.member(b).speed);
  assert.ok(x.after.out.min>x.before.out.min);
  const points=x.set[5];
  assert.equal(Object.values(points.values).reduce((a,b)=>a+b),66);
  assert.ok(Object.values(points.values).every(v=>Number.isInteger(v)&&v>=0&&v<=32));
  assert.deepEqual(M.parse(E.exportText([x.set]),E.train([]),true)[0][5],points);
  assert.ok(x.checked>500);
  assert.equal(M.optimize(fire,set('Regieleki','Thunderbolt'),'earthpower','thunderbolt',{},'speed').canPass,false);
});
test('survival and power priorities distinguish spreads even when both survive',()=>{
  const a=set('Heatran','Flash Cannon','Flash Fire',{},'Modest');
  const b=set('Garchomp','Dragon Claw','Rough Skin',{},'Adamant');
  const run=goal=>M.optimize(a,b,'flashcannon','dragonclaw',{},goal).after;
  const bulk=run('bulk'),power=run('power');
  assert.ok(bulk.incoming.max/bulk.a.hp<power.incoming.max/power.a.hp);
  assert.ok(power.out.mean>bulk.out.mean);
});
test('switches preserve slots, block trapped exits, allow an opt-out and keep a faster KO',()=>{
  const fill=['Whimsicott','Salamence','Incineroar','Torkoal','Froslass'].map(n=>set(n,'Protect'));
  const mine=[fire,...fill],theirs=[set('Garchomp','Stomping Tantrum'),...fill];
  const order=[0,1,2,3],run=(opts={})=>M.simulate(M.analyze(mine,theirs),order,order,1,182,opts);
  const x=run(),log=x.trace[0].notes.join(' ');
  assert.match(log,/Heatran switched to Salamence/);
  assert.match(log,/Stomping Tantrum → Salamence · −0%/);
  assert.ok(x.switches>0&&x.switches<=8);
  assert.equal(run({switching:false}).switches,0);
  theirs[1]=set('Gothitelle','Protect','Shadow Tag');
  assert.doesNotMatch(run().trace[0].notes.join(' '),/Heatran switched/);
  theirs[1]=fill[0];
  mine[0]=set('Weavile','Ice Punch','',{atk:32,spe:32},'Adamant');
  theirs[0]=set('Garchomp','Brick Break');
  mine[2]=set('Gengar','Protect');
  assert.ok(hit(theirs[0],mine[0]).min>=M.member(mine[0]).hp);
  assert.ok(hit(mine[0],theirs[0]).min>=M.member(theirs[0]).hp);
  assert.doesNotMatch(run().trace[0].notes.join(' '),/Weavile switched/);
});
test('roster forecasts exclude same-day and future results, preserve symmetry and ignore placing',()=>{
  const a=[ground,...['Torkoal','Heatran','Primarina','Whimsicott','Gengar'].map(n=>set(n,'Protect'))];
  const b=[set('Salamence','Dragon Claw'),...a.slice(1)];
  const ev={sheets:[{mons:a,place:55},{mons:b,place:1}],date:'2026-12-01T10:00:00Z',matches:Array(20).fill([0,1])};
  const future={...ev,date:'2026-12-02T00:00:00Z',matches:Array(100).fill([1,0])};
  const model=M.trainForecast([ev,future],'2026-12-02');
  assert.equal(model.count,20);
  assert.ok(model.predict(a,b)>.5&&model.predict(a,b)<1);
  assert.ok(Math.abs(model.predict(a,b)+model.predict(b,a)-1)<1e-10);
  assert.equal(model.predict(a,a.slice().reverse()),.5);
  assert.equal(M.trainForecast([ev],'2026-12-01').predict(a,b),.5);
});
test('all eligible attacking learnsets produce finite, ordered distributions',()=>{
  const rival=M.member(ground),seen=new Set();
  let count=0;
  for(const [id,[abilities,moves]] of Object.entries(E.rules.forms)){
    const p=M.member([E.species(id)[0],'',abilities[0],'Serious',moves]);
    for(const move of p.moves){
      const x=M.damage(p,rival,move);
      assert.ok(!x.unsupported&&0<=x.min&&x.min<=x.mean&&x.mean<=x.max&&x.ko>=0&&x.ko<=1,id+' '+move.id);
      seen.add(move.id);count++;
    }
  }
  console.log('Checked',count,'attacker and move combinations across',seen.size,'attacking moves');
  assert.ok(count>1000&&seen.size>100);
});
test('daily forecast check on the most recent third of tournament days',()=>{
  const events=require('./snapshot/events.json').events.filter(e=>E.regulation(e)!=='conflict');
  const days=[...new Set(events.map(e=>e.date.slice(0,10)))].sort();
  const cutoff=days[Math.floor(days.length*2/3)];
  const fit=M.trainForecast(events,cutoff);
  assert.equal(fit.count,events.filter(e=>e.date<cutoff).reduce((n,e)=>n+e.matches.length,0));
  let n=0,credit=0,error=0;
  for(const e of events)if(e.date>=cutoff)for(const [w,l] of e.matches){
    const a=e.sheets[w].mons,b=e.sheets[l].mons;
    const p=fit.predict(a,b);
    assert.ok(p>0&&p<1&&Math.abs(p+fit.predict(b,a)-1)<1e-10);
    error+=(1-p)**2;credit+=p>.5?1:p===.5?.5:0;n++;
  }
  console.log('Forecast cutoff',cutoff,'training pairs',fit.count,'later pairs',n,
    n?{agreement:credit/n,brier:error/n}:'No later pairings');
});
