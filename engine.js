'use strict';
// A browser-local recommender. Fit frequencies from the current tournament selection.
function createEngine({dex,chart},rules=require('./regulation.json')) {
  const key=s=>String(s||'').toLowerCase().replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');
  const lookup=new Map();
  function species(n){
    if(lookup.has(n))return lookup.get(n);
    let id=key(String(n).replace(/\\u2019/g,''));
    if(id==='floette')id='floetteeternal';
    for(const [a,b] of Object.entries({alolan:'alola',hisuian:'hisui',galarian:'galar'}))
      if(id.startsWith(a))id=id.slice(a.length)+b;
    if(id.endsWith('rotom')&&id!=='rotom')id='rotom'+id.slice(0,-5);
    if(id.startsWith('tatsugiri'))id=id.replace(/form$/,'');
    id=({eternalflowerfloette:'floetteeternal',paldeantaurosblazebreed:'taurospaldeablaze',
      paldeantaurosaquabreed:'taurospaldeaaqua',
      paldeantauroscombatbreed:'taurospaldeacombat',lycanrocmidday:'lycanroc',
      lowkeytoxtricity:'toxtricitylowkey',basculegionm:'basculegion',indeedeem:'indeedee'})[id]||id;
    let value=Object.hasOwnProperty.call(dex,id)?dex[id]:null;
    if(value&&value[0].includes('\\u2019'))value=[value[0].replace(/\\u2019/g,'’'),value[1],value[2]];
    lookup.set(n,value);
    return value;
  }
  const types=Object.keys(chart);
  function regulation(event){
    const raw=(event.rawFormat||'').trim().toUpperCase();
    return raw==='M-D'?'confirmed':['','UNSPECIFIED','CUSTOM'].includes(raw)?'title':'conflict';
  }
  function trade(before,after){
    const gaps=team=>defense(team).filter(r=>r.weak.length&&!r.safe.length).map(r=>r.type);
    const a=gaps(before),b=gaps(after);
    return {before:a.length,after:b.length,lost:b.filter(t=>!a.includes(t)),gained:a.filter(t=>!b.includes(t))};
  }
  function mult(type,n){
    const s=species(n);
    return !s?null:s[1].reduce((x,t)=>x*(chart[t][type]??1),1);
  }
  const defensive=new Map();
  function matchup(n){
    if(!defensive.has(n))defensive.set(n,types.map(t=>mult(t,n)));
    return defensive.get(n);
  }
  function defense(names){
    return types.map((type,i)=>{
      const weak=names.filter(n=>matchup(n)[i]>1);
      const safe=names.filter(n=>matchup(n)[i]!=null&&matchup(n)[i]<1);
      const double=weak.filter(n=>matchup(n)[i]===4);
      return {type,weak,safe,double,risk:weak.length+double.length*.5-(safe.length ? .75:0)};
    }).sort((a,b)=>b.risk-a.risk||b.weak.length-a.weak.length||a.type.localeCompare(b.type));
  }
  function days(events){
    const group=new Map();
    for(const e of events){
      const day=e.date.slice(0,10);
      if(!group.has(day))group.set(day,{day,teams:0,events:0,counts:new Map()});
      const g=group.get(day);
      g.teams+=e.sheets.length;g.events++;
      for(const row of e.sheets)for(const m of row.mons)g.counts.set(m[0],(g.counts.get(m[0])||0)+1);
    }
    const dates=[...group.keys()].sort(),result=[];
    if(!dates.length)return result;
    for(let d=Date.parse(dates[0]);d<=Date.parse(dates[dates.length-1]);d+=86400000){
      const day=new Date(d).toISOString().slice(0,10);
      result.push(group.get(day)||{day,teams:0,events:0,counts:new Map()});
    }
    return result;
  }
  const share=(day,n)=>day.teams?100*(day.counts.get(n)||0)/day.teams:null;
  function aggregate(list){
    const g={counts:new Map(),teams:0,events:0};
    for(const d of list){
      g.teams+=d.teams;g.events+=d.events;
      d.counts.forEach((v,k)=>g.counts.set(k,(g.counts.get(k)||0)+v));
    }
    return g;
  }
  function movers(list){
    const span=Math.floor(list.length/2);
    if(!span)return [];
    const before=aggregate(list.slice(0,span)),after=aggregate(list.slice(-span));
    if(!before.teams||!after.teams)return [];
    return [...new Set([...before.counts.keys(),...after.counts.keys()])].map(name=>{
      const prior=share(before,name),recent=share(after,name);
      return {name,prior,recent,delta:recent-prior};
    }).sort((a,b)=>b.delta-a.delta||a.name.localeCompare(b.name));
  }
  function roles(m){
    const r=[],moves=(m[4]||[]).map(key);
    const has=(...opts)=>opts.some(k=>moves.includes(k));
    if(has('tailwind'))r.push('Tailwind');
    if(has('trickroom'))r.push('Trick Room');
    if(has('icywind','electroweb','thunderwave','bulldoze','stringshot','scaryface','nuzzle'))r.push('Speed control');
    if(has('fakeout'))r.push('Fake Out');
    if(has('ragepowder','followme'))r.push('Redirection');
    if(key(m[2])==='intimidate')r.push('Intimidate');
    if(has('wideguard'))r.push('Wide Guard');
    if(has('taunt','encore'))r.push('Disruption');
    if(has('partingshot','uturn','voltswitch','flipturn'))r.push('Pivot');
    if(has('haze','clearsmog'))r.push('Stat reset');
    if(has('helpinghand'))r.push('Helping Hand');
    return r;
  }
  const formId=n=>key(species(n)?.[0]);
  const natures=new Set('Hardy Lonely Brave Adamant Naughty Bold Docile Relaxed Impish Lax Timid Hasty Serious Jolly Naive Modest Mild Quiet Bashful Rash Calm Gentle Sassy Careful Quirky'.toLowerCase().split(' '));
  const items=new Set(rules.items);
  function invalid([name,item,ability,nature,moves]){
    const form=rules.forms[formId(name)];
    if(!form)return name+' is outside the M-D roster.';
    if(item&&!items.has(key(item)))return 'Unknown or ineligible M-D item · '+item;
    if(ability&&!form[0].includes(key(ability)))return 'Invalid ability for '+name+' · '+ability;
    if(nature&&!natures.has(nature.toLowerCase()))return 'Invalid nature · '+nature;
    if(!moves.length||moves.length>4)return 'Choose one to four moves for '+name+'.';
    const ids=moves.map(key);
    if(new Set(ids).size!==ids.length)return 'Duplicate move on '+name+'.';
    const bad=ids.findIndex(m=>!form[1].includes(m));
    if(bad!==-1)return name+' cannot use '+moves[bad]+' in the Champions reference.';
    return '';
  }
  function provisional(n){
    const data=rules.defaults[formId(n)];
    return data?[n,'',data[0],'Serious',data[1]]:null;
  }
  function sheetIssue(sets){
    if(sets.length!==6)return 'Choose a full six to test.';
    const speciesIds=new Set(),held=new Set();
    for(const m of sets){
      const problem=invalid(m);
      if(problem)return problem;
      const id=species(m[0])[2],item=key(m[1]);
      if(speciesIds.has(id))return 'Duplicate species · '+m[0];
      if(item&&held.has(item))return 'Duplicate held item · '+m[1];
      speciesIds.add(id);held.add(item);
    }
    return '';
  }
  function train(sheets){
    const counts=new Map(),pairs=new Map(),sets=new Map(),rosters=[];
    for(const t of sheets){
      const roster=t.mons.map(m=>m[0]);
      rosters.push(roster);
      for(const m of t.mons){
        const n=m[0];
        counts.set(n,(counts.get(n)||0)+1);
        if(!pairs.has(n)){pairs.set(n,new Map());sets.set(n,new Map());}
        const row=pairs.get(n);
        for(const other of roster)if(other!==n)row.set(other,(row.get(other)||0)+1);
        if(!m[2]||!m[3]||!m[4]?.length||invalid(m))continue;
        const moves=m[4].map(key);
        const transform=key(n)==='ditto'&&moves.length===1&&moves[0]==='transform';
        if(!transform&&(moves.length!==4||new Set(moves.filter(Boolean)).size!==4))continue;
        const id=[key(m[1]),key(m[2]),key(m[3]),...m[4].map(key).sort()].join('/');
        const examples=sets.get(n);
        if(!examples.has(id))examples.set(id,{m,roles:roles(m),freq:0,source:t.event?.id});
        examples.get(id).freq++;
      }
    }
    const options=new Map([...sets].map(([n,s])=>[n,[...s.values()].sort((a,b)=>b.freq-a.freq)]));
    const total=sheets.length;
    const pair=(a,b)=>pairs.get(a)?.get(b)||0;
    // Count neighbors once per distinct core. Larger overlaps provide stronger evidence.
    const neighbors=new Map();
    function overlap(core){
      if(core.length<2)return null;
      const id=core.join('|');
      if(neighbors.has(id))return neighbors.get(id);
      const score=new Map(),locked=new Set(core);
      for(const row of rosters){
        let hits=0;
        for(const member of row)if(locked.has(member))hits++;
        if(hits<2)continue;
        const weight=6**(hits-2);
        for(const member of row)if(!locked.has(member))score.set(member,(score.get(member)||0)+weight);
      }
      if(neighbors.size>=96)neighbors.delete(neighbors.keys().next().value);
      neighbors.set(id,score);
      return score;
    }
    // Combine a smoothed naive Bayes score with overlapping registrations.
    // The global rate is the prior mean for 12 pseudo-observations per candidate.
    function rank(core){
      const observed=core.filter(x=>counts.has(x)).sort(),scores=overlap(observed);
      return n=>{
      const count=counts.get(n)||0;
      if(!count||core.includes(n))return -Infinity;
      let evidence=0;
      for(const x of observed){
        const base=counts.get(x)/total;
        evidence+=Math.log((pair(n,x)+12*base)/((count+12)*base));
      }
      const strength=observed.length>=4?1.15:.85;
      return Math.log(count/total)+strength*evidence+Math.log1p((scores?.get(n)||0)/6);
      };
    }
    return {total,counts,pair,options,rank,predict:(core,n)=>rank(core)(n)};
  }
  function build(model,core,mode='Balanced',excluded='',pinned=new Map()){
    const style=['Tailwind','Trick Room'].includes(mode)?mode:null;
    const numbers=core.map(n=>species(n)?.[2]);
    if(core.length>6||numbers.includes(undefined)||new Set(numbers).size!==core.length)return [];
    const pool=[...model.counts.keys()].filter(n=>species(n)&&n!==excluded&&model.options.get(n)?.length);
    // Keep distinct held items while looking for an observed set for each locked species.
    const empty={names:[],sets:[],items:new Set(),tools:new Set(),sources:[],score:0,notes:[]};
    function options(n){
      const supplied=pinned.get(n);
      if(supplied)return [{m:supplied,roles:roles(supplied),freq:1,source:null}];
      const observed=model.options.get(n)||[];
      if(observed.length)return observed;
      const m=provisional(n);
      return m?[{m,roles:roles(m),freq:1,source:null,provisional:true}]:[];
    }
    function add(b,n,o,score,note){
      const items=new Set(b.items);if(key(o.m[1]))items.add(key(o.m[1]));
      return {names:[...b.names,n],sets:[...b.sets,o.m],sources:[...b.sources,o.source],items,
        tools:new Set([...b.tools,...o.roles]),score:b.score+score,notes:[...b.notes,note]};
    }
    let beam=[empty];
    for(const name of core){
      const next=[];
      for(const b of beam){
        const seen=new Set();
        for(const o of options(name)){
          const item=key(o.m[1]);
          const plan=style&&o.roles.includes(style)&&!b.tools.has(style);
          const id=item+(plan?'#style':'');
          if(b.items.has(item)||seen.has(id))continue;
          seen.add(id);
          next.push(add(b,name,o,Math.log(o.freq)*.12+(plan?4:0),pinned.has(name)?'Set kept':
            o.provisional?'Provisional set · no observed set, check ability, item and moves':'Species kept · suggested set'));
        }
      }
      beam=next.sort((a,b)=>b.score-a.score).slice(0,16);
    }
    if(!beam.length)return [];
    // Beam search over species, balancing predictive evidence against uncovered weaknesses.
    for(let i=core.length;i<6;i++){
      const next=new Map();
      const ranks=new Map();
      for(const b of beam){
        const names=b.names.join('|');
        if(!ranks.has(names)){
          const rank=model.rank(b.names);
          ranks.set(names,new Map(pool.map(n=>[n,rank(n)])));
        }
        const used=new Set(b.names.map(n=>species(n)[2]));
        const profile=defense(b.names).filter(x=>x.weak.length);
        const speed=['Speed control','Tailwind','Trick Room'].some(r=>b.tools.has(r));
        for(const n of pool){
          if(used.has(species(n)[2]))continue;
          const missing=style&&!b.tools.has(style);
          let chosen=null,best=-Infinity;
          const sets=model.options.get(n);
          for(const o of sets){
            if(b.items.has(key(o.m[1])))continue;
            const plan=missing&&o.roles.includes(style);
            if(missing&&i===5&&!plan)continue;
            let bonus=.23*Math.log(o.freq/sets[0].freq)+(plan?4.5:0);
            for(const r of o.roles)
              if(!b.tools.has(r))bonus+=['Speed control','Tailwind','Trick Room'].includes(r)&&!speed ? .85:.19;
            if(bonus>best){chosen=o;best=bonus;}
          }
          if(!chosen)continue;
          let support=0,cover=[];
          const defWeight=mode==='Defensive'?1.7:1;
          for(const row of profile){
            const x=mult(row.type,n);
            if(x<1&&!row.safe.length){support+=.27*Math.min(3,row.weak.length)+(x===0 ? .12:0);cover.push(row.type);}
            if(x>1)support-=(row.safe.length ? .11:.32)*Math.min(3,row.weak.length);
          }
          const score=ranks.get(names).get(n)+best+support*defWeight;
          const strongest=b.names.map(x=>[x,model.pair(x,n)]).sort((a,b)=>b[1]-a[1])[0];
          const why=[];
          if(cover.length)why.push('Covers '+cover.slice(0,2).join(' and '));
          const tool=chosen.roles.find(r=>!b.tools.has(r));
          if(tool)why.push('Adds '+tool);
          if(strongest?.[1])why.push(strongest[1]+' teams with '+strongest[0]);
          if(!why.length)why.push(model.counts.get(n)+' tournament teams');
          const cand=add(b,n,chosen,score,why.join(' · '));
          const id=cand.names.slice().sort().join('/')+'#'+Number(cand.tools.has(style));
          if(!next.has(id)||cand.score>next.get(id).score)next.set(id,cand);
        }
      }
      const ordered=[...next.values()].sort((a,b)=>b.score-a.score);
      if(excluded&&i===5){
        const old=[...core,excluded];
        for(const b of ordered)b.trade=trade(old,b.names);
        const cost=b=>Math.max(0,b.trade.after-b.trade.before);
        ordered.sort((a,b)=>cost(a)-cost(b)||a.trade.lost.length-b.trade.lost.length||b.score-a.score);
        // Keep the strongest defensive alternative visible even when its usage is low.
        const defensive=ordered.slice().sort((a,b)=>a.trade.after-b.trade.after||a.trade.lost.length-b.trade.lost.length||b.score-a.score)[0];
        if(defensive&&ordered.indexOf(defensive)>2)ordered.splice(2,0,...ordered.splice(ordered.indexOf(defensive),1));
      }
      beam=ordered.slice(0,12);
    }
    const distinct=new Set();
    return beam.filter(b=>{
      const id=b.names.slice().sort().join('/');
      if(distinct.has(id)||(style&&!b.tools.has(style)))return false;
      distinct.add(id);return true;
    }).slice(0,3);
  }
  function suggest(model,roster,mode,replace='',current=new Map()){
    const slot=roster.indexOf(replace);
    if(slot<0)return build(model,roster,mode,'',roster.length<6?current:new Map());
    const kept=roster.filter(n=>n!==replace);
    const results=build(model,kept,mode,replace,current);
    for(const result of results){
      for(const field of ['names','sets','sources','notes']){
        const values=result[field];
        values.splice(slot,0,values.pop());
      }
    }
    return results;
  }
  function exportText(sets){
    return sets.map(([n,item,ability,nature,moves,points])=>[
      (species(n)?.[0]||n)+(item?' @ '+item:''),ability?'Ability: '+ability:'',
      points?.line||'',
      nature?nature+' Nature':'',...moves.filter(Boolean).map(m=>'- '+m)
    ].filter(Boolean).join('\n')).join('\n\n');
  }
  return {key,species,mult,defense,types,days,share,aggregate,movers,roles,train,build,suggest,exportText,trade,regulation,
    rules,invalid,provisional,formId,sheetIssue};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createEngine;
