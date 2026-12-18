'use strict';
function createDamage(E,member){
  const calc=(typeof module==='object'?require('./calc-vendor'):loadDamageLibrary)();
  const gen=calc.Generations.get(0),later=calc.Generations.get(9);
  const stats=['hp','atk','def','spa','spd','spe'],labels=['HP','Atk','Def','SpA','SpD','Spe'];
  const names=(table,id)=>gen[table].get(id)||later[table].get(id);
  const weather={sun:'Sun',rain:'Rain',sand:'Sand',snow:'Snow'};
  const terrain={Grass:'Grassy',Psychic:'Psychic',Electric:'Electric',Fairy:'Misty'};
  const variable=new Set(['beatup','counter','mirrorcoat','metalburst','bide','comeuppance','fissure','guillotine','horndrill','sheercold']);
  const health=(p,f)=>Math.max(1,Math.round(p.hp*(f??1)));
  function combatant(p,fraction,boosts,burn,used,fainted){
    const id=E.key(p.form),data=names('species',id==='aegislash'?'aegislashshield':id);
    const overrides={types:p.types,baseStats:p.bases,weightkg:data?.weightkg||1};
    const ability=names('abilities',p.trait)?.name||'No Ability';
    return new calc.Pokemon(gen,p.form,{overrides,ability,boosts,originalCurHP:health(p,fraction),
      status:burn?'brn':'',alliesFainted:fainted||0,evs:p.points,nature:names('natures',E.key(p.nature))?.name||'Serious',
      item:used?'':names('items',p.held)?.name||p.item});
  }
  function distribution(value,hp){
    // Multi-hit moves roll independently. Convolve counts without building 16^n arrays.
    const lists=typeof value==='number'?[[value]]:Array.isArray(value[0])?value:[value];
    const rolls=lists[0];
    if(!rolls?.length||lists.some(row=>row.some(x=>!Number.isFinite(x)||x<0)))throw Error('Unsupported damage result');
    if(lists.length===1){
      const chance=limit=>rolls.reduce((n,x)=>n+(x>=limit),0)/rolls.length;
      return {rolls,hits:1,lists,min:Math.min(...rolls),max:Math.max(...rolls),
        mean:rolls.reduce((a,b)=>a+b,0)/rolls.length,ko:chance(hp),chance};
    }
    let mass=new Map([[0,1]]);
    for(const row of lists){
      const combined=new Map();
      for(const [total,prob] of mass)for(const d of row)combined.set(total+d,(combined.get(total+d)||0)+prob/row.length);
      mass=combined;
    }
    const outcomes=[...mass].sort((a,b)=>a[0]-b[0]);
    const mean=outcomes.reduce((s,[x,p])=>s+x*p,0);
    const chance=limit=>outcomes.reduce((s,[x,p])=>s+(x>=limit?p:0),0);
    return {rolls:lists.length===1?rolls:null,hits:lists.length,lists,min:outcomes[0][0],max:outcomes.at(-1)[0],mean,ko:chance(hp),chance};
  }
  // Bounded reuse across repeated opponents, lead comparisons and coach retests.
  const identities=new WeakMap();
  let memo=new Map(),previous=new Map();
  function identity(p){
    if(!identities.has(p))identities.set(p,JSON.stringify([p.form,p.held,p.trait,p.nature,p.points]));
    return identities.get(p);
  }
  function damage(a,b,move,f={}){
    // Two generations keep hot ranges available when the active map rolls over.
    // Encode only inputs consumed by calculate, with their actual defaults.
    const key=identity(a)+'|'+identity(b)+'|'+move.id+'|'+[
      f.weather,f.terrain,f.atk||0,f.spa||0,f.sourceDef||0,f.def||0,f.spd||0,f.targetAtk||0,
      f.sourceHP??1,f.targetHP??1,f.fainted||0,+(f.spread===false),+!!f.sourceUsed,+!!f.targetUsed,
      +!!f.critical,+!!f.burn,+!!f.help,+!!f.screen].join('/');
    if(memo.has(key))return memo.get(key);
    const hit=previous.get(key)||calculate(a,b,move,f);
    if(memo.size>=16384){previous=memo;memo=new Map();}
    memo.set(key,hit);
    return hit;
  }
  function calculate(a,b,move,f){
    const {id}=move,base=names('moves',id),hp=health(b,f.targetHP);
    if(variable.has(id)||!base)return {...distribution(0,hp),unsupported:true};
    const attacker=combatant(a,f.sourceHP,{atk:f.atk||0,spa:f.spa||0,def:f.sourceDef||0},f.burn,f.sourceUsed,f.fainted);
    const defender=combatant(b,f.targetHP,{def:f.def||0,spd:f.spd||0,atk:f.targetAtk||0},false,f.targetUsed);
    const overrides={...base,basePower:E.rules.powers[id]??base.basePower};
    if(f.spread===false)overrides.target='normal';
    if(id==='lastrespects')overrides.basePower=50*(1+(f.fainted||0));
    if(id==='dragonenergy')overrides.basePower=Math.max(1,Math.floor(150*attacker.curHP()/a.hp));
    if(id==='crushgrip')overrides.basePower=Math.max(1,Math.floor(120*hp/b.hp));
    const attack=new calc.Move(gen,base.name,{overrides,ability:attacker.ability,item:attacker.item,isCrit:!!f.critical,
      hits:id==='dragondarts'&&f.spread!==false?1:undefined});
    const field=new calc.Field({gameType:'Doubles',weather:weather[f.weather],terrain:terrain[f.terrain],
      attackerSide:{isHelpingHand:!!f.help},defenderSide:{isReflect:!!f.screen,isLightScreen:!!f.screen}});
    const output=calc.calculate(gen,attacker,defender,attack,field);
    return distribution(output.damage,hp);
  }
  const boosts={swiftswim:'rain',chlorophyll:'sun',slushrush:'snow',sandrush:'sand'};
  const speed=(p,f)=>p.speed*(boosts[p.trait]&&boosts[p.trait]===f.weather?2:1);
  function points(values){
    const pairs=stats.map((s,i)=>[s,values[s],labels[i]]).filter(x=>x[1]);
    return {line:'SPs: '+pairs.map(([,n,label])=>n+' '+label).join(' / '),
      values:Object.fromEntries(pairs.map(([k,n])=>[k,n]))};
  }
  const form=(m,mega)=>mega&&m.evolved?m.evolved:m;
  function compare(set,rival,move,counter,f={}){
    const a=form(member(set),f.mega),b=form(member(rival),f.rivalMega);
    const out=a.moves.find(m=>m.id===move),back=b.moves.find(m=>m.id===counter);
    return {a,b,speed:speed(a,f),target:speed(b,f),
      out:out?damage(a,b,out,f):null,
      incoming:back?damage(b,a,back,{weather:f.weather,terrain:f.terrain,spread:f.spread}):null};
  }
  function optimize(set,rival,move,counter,f={},goal='balanced'){
    const view=s=>compare(s,rival,move,counter,f);
    const before=view(set),{a,b}=before;
    if(!before.out||!before.incoming||before.out.unsupported||before.incoming.unsupported)
      throw Error('Select a supported attack on both sides to optimize.');
    const attack=a.moves.find(m=>m.id===move),back=b.moves.find(m=>m.id===counter);
    const offense=move==='bodypress'?'def':attack.physical?'atk':'spa';
    const defense=back.physical||['psyshock','psystrike','secretsword'].includes(counter)?'def':'spd';
    if(['gyroball','electroball','foulplay','finalgambit','endeavor','superfang','naturesmadness','ruination'].some(id=>id===move||id===counter))
      throw Error('Choose a different attack. This move couples damage to HP, Speed or the opposing Attack stat.');
    const make=values=>[...set.slice(0,5),points(values)];
    // Factor the search by stat. Full-health outgoing rolls depend on one
    // attacking stat, returning rolls on one defense. Re-evaluate the winner.
    const profiles=[{name:rival[5]?'Supplied spread':'Even spread',team:rival}];
    if(f.stress&&!rival[5]){
      const opposing=counter==='bodypress'?'def':back.physical?'atk':'spa';
      const wall=attack.physical||['psyshock','psystrike','secretsword'].includes(move)?'def':'spd';
      const add=(name,values)=>profiles.push({name,team:[...rival.slice(0,5),points(values)]});
      add('Fast',{spe:32,[opposing]:32,hp:2});
      add('Defensive',{hp:32,[wall]:32,spe:2});
      add('Offensive',{hp:32,[opposing]:32,spe:2});
    }
    const cases=profiles.map(({name,team})=>{
      const get=s=>compare(s,team,move,counter,f);
      const probe=Array.from({length:33},(_,n)=>get(make({[offense]:n,[defense]:n,spe:n})));
      return {name,get,probe,target:probe[0].target};
    });
    const first=(speed,other)=>f.room?speed<other:speed>other;
    const canPass=cases.every(c=>first(c.probe[f.room?0:32].speed,c.target)),baseHP=cases[0].probe[0].a.hp;
    let best=-Infinity,winner,checked=0;
    const allocations=[...new Set(['hp',offense,defense,'spe'])];
    if(allocations.length===3)allocations.push(defense==='def'?'spd':'def');
    for(let i=0;i<=32;i++)for(let j=0;j<=32;j++)for(let k=Math.max(0,34-i-j);k<=Math.min(32,66-i-j);k++){
      const values={hp:i,[allocations[1]]:j,[allocations[2]]:k,[allocations[3]]:66-i-j-k};
      const hp=baseHP+i;
      let total=0,worst=Infinity,ahead=true;
      for(const {probe,target} of cases){
        const d=probe[values[defense]].incoming,x=probe[j].out;
        const fast=first(probe[values.spe].speed,target);
        if(!fast)ahead=false;
        const power=x.ko+Math.min(x.mean/probe[j].b.hp,1.3)*.65;
        const bulk=1-d.chance(hp)+1/(1+d.max/hp);
        const value=(fast?.7:0)+power*(goal==='power'?6:1)+bulk*(goal==='bulk'?6:1);
        total+=value;worst=Math.min(worst,value);
      }
      const score=.7*total/cases.length+.3*worst+(ahead&&goal==='speed'&&canPass?20:0)
        +.0001*(i+values[defense]+j)+.00002*i;
      checked++;
      if(score>best){best=score;winner=values;}
    }
    const next=make(winner);
    return {before,after:view(next),set:next,checked,canPass,cases:cases.map(({name,get,target})=>{
      const x=get(next);
      return {name,target,first:first(x.speed,target),survives:x.incoming.max<x.a.hp,out:x.out,incoming:x.incoming};
    })};
  }
  return {damage,compare,optimize,speed,variable,meta:id=>names('moves',id)};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createDamage;
