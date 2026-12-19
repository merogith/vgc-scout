'use strict';
// State available before the turn. No knowledge of the selected move or end result.
function createIntel7(E){
  const id=name=>E.formId(name)||E.key(name);
  const pressure=new Map();
  function effectiveness(a,b){
    const key=a+'>'+b;
    if(!pressure.has(key)){
      if(pressure.size>=4096)pressure.clear();
      const types=E.species(a)?.[1]||[];
      pressure.set(key,Math.max(0,...types.map(t=>E.mult(t,b)??1)));
    }
    return pressure.get(key);
  }
  function mask(m,foes,n){
    const flags=foes.map(f=>[effectiveness(f.name,m.name),effectiveness(m.name,f.name),f.hp<=.35]);
    const danger=flags.filter(x=>x[0]>1).length;
    return [n===1,n>=4,m.hp<=.5,m.hp<=.25,m.hp===1,m.fresh,m.previous===1,
      m.previous===2,danger>0,danger===2,flags.some(x=>x[0]>=4),flags.some(x=>x[1]>1),
      flags.some(x=>x[2]),foes.length===1,flags.every(x=>x[1]<1),m.last==='fakeout']
      .reduce((a,b,i)=>b?a|(1<<i):a,0);
  }
  function probability(model,m,foes,n){
    if(!m.bench)return 0;
    return fromMask(model,id(m.name),mask(m,foes,n));
  }
  const combinations=new WeakMap();
  function fromMask(model,who,bits){
    let z=model.bias+(model.offsets[who]||0);
    for(let i=0;i<model.weights.length;i++)if(bits&(1<<i))z+=model.weights[i];
    if(model.interactions){
      if(!combinations.has(model))combinations.set(model,Object.entries(model.interactions).map(([k,v])=>{
        const [i,j]=k.split(',').map(Number);
        return [(1<<i)|(1<<j),v];
      }));
      for(const [required,w] of combinations.get(model))if((bits&required)===required)z+=w;
    }
    return 1/(1+Math.exp(-z));
  }
  function actions(base,p){
    const total=base[0]+base[1]+base[2];
    return base.slice(0,3).map(v=>(1-p)*(total?v/total:1/3)).concat(p);
  }
  const calibrated=(blend,raw,prior)=>.5+blend.sim*(raw-.5)+blend.prior*(prior-.5);
  // Phase 8 benchmark. One symmetric slope, fitted only on the 135 Dec 16 sets.
  function practice8(raw,date){
    if(!Number.isFinite(raw)||raw<0||raw>1||date&&date.slice(0,10)<='2026-12-16')return null;
    return .5+.16333279561219557*(raw-.5);
  }
  const logit=p=>Math.log(p/(1-p));
  function rank(table,team,opponent,size){
    const ids=team.map(id),foes=opponent.map(id).sort();
    const average=size/6,rows=[];
    const rates=ids.map(a=>{
      const [n,k]=table.species[a]||[0,0];
      const base=(k+average*36)/(n+36);
      let vs=0;
      for(const b of foes){
        const [seen,chosen]=table.vs[a+'>'+b]||[0,0];
        if(seen)vs+=logit((chosen+base*72)/(seen+72))-logit(base);
      }
      return {base,n,value:logit(base)-logit(average)+.42*vs};
    });
    for(let bits=1;bits<64;bits++){
      const slots=ids.map((_,i)=>i).filter(i=>bits&(1<<i));
      if(slots.length!==size)continue;
      let score=0,support=0;
      for(const i of slots){
        score+=rates[i].value;
        if(rates[i].n>=16)support++;
        for(const j of slots){
          if(j>=i)continue;
          const pair=table.pairs[[ids[i],ids[j]].sort().join('+')];
          if(!pair)continue;
          // Compare observed co-selection to a fixed-size draw with the same marginals.
          const expected=Math.min(.98,rates[i].base*rates[j].base*(size-1)*6/(size*5));
          const ratio=(pair[1]+48*expected)/((pair[0]+48)*expected);
          score+=Math.log(ratio)*(size===2?1.18:.7);
        }
      }
      rows.push({slots,score,support,key:slots.map(i=>ids[i]).sort().join('+')});
    }
    return rows.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
  }
  function advise(model,plans,team,foes){
    const names=team.map(x=>x.name),rivals=foes.map(x=>x.name);
    const evidence=(table,k)=>new Map(rank(table,names,rivals,k).map(r=>[r.slots.join(),r]));
    const leads=evidence(model.lead,2),fours=evidence(model.four,4);
    const bonus=r=>r.support?Math.max(-2,Math.min(2,r.score)):0;
    for(const plan of plans){
      const base=plan.pairs[0].score;
      for(const pair of plan.pairs){
        pair.score+=.24*bonus(leads.get([...pair.lead].sort().join()));
      }
      plan.pairs.sort((a,b)=>b.score-a.score);
      plan.score+=.21*bonus(fours.get([...plan.four].sort().join()))+.3*(plan.pairs[0].score-base);
    }
    plans.sort((a,b)=>b.score-a.score);
  }
  function selectPlan(plans,leads,fours,row){
    const same=(a,b)=>a.length===b.length&&a.every(i=>b.includes(i));
    const compatible=(a,b)=>a.slots.every(i=>b.slots.includes(i));
    const four=row.slots.length===4?row:fours.find(x=>compatible(row,x));
    const lead=row.slots.length===2?row:leads.find(x=>compatible(x,four));
    const i=plans.findIndex(p=>same(p.four,four.slots));
    return [i,plans[i].pairs.findIndex(p=>same(p.lead,lead.slots))];
  }
  function tendencies(policy){
    const weights={};
    for(const [key,counts] of Object.entries(policy.counts)){
      if(!key.startsWith('m:')&&!key.endsWith(':11'))continue;
      if(!key.startsWith('m:')&&!key.startsWith('f:'))continue;
      const n=Object.values(counts).reduce((a,b)=>a+b,0);
      if(n<16)continue;
      weights[key]=Object.fromEntries(Object.entries(counts).map(([m,k])=>
        [m,1+.13*Math.tanh(Math.log((k+4)/(n*.18+4)))*n/(n+40)]));
    }
    return {weights,bias:policy.targetBias||{}};
  }
  function moveWeight(t,name,move,opening){
    if(!t)return 1;
    const id=E.key(name);
    return (opening&&t.weights['f:'+id+':11']?.[move])||t.weights['m:'+id]?.[move]||1;
  }
  function landing(hits){
    // Both foes can attack. Reserve matchups can reverse their order of danger.
    return hits.length===1?hits[0]:Math.max(...hits)+.45*Math.min(...hits);
  }
  return {id,mask,probability,fromMask,actions,calibrated,practice8,rank,advise,selectPlan,tendencies,moveWeight,landing};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createIntel7;
