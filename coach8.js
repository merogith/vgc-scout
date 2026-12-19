'use strict';
// A turn is a snapshot. Recommendation code never takes a game, action log or result.
function createCoach8(E,ref,P,policy,M,intel,switchModel){
  const key=E.key,other=s=>s==='p1'?'p2':'p1',belongs=(slot,s)=>slot.startsWith(s);
  const slots=(t,s)=>[s+'a',s+'b'].filter(i=>t.start[i]);
  const guards=new Set(['protect','detect','spikyshield','banefulbunker','silktrap','burningbulwark','kingsshield','obstruct']);
  function append(games,g){
    if(games.length>=3)throw Error('A set holds three games. Analyze a replay to start a new set.');
    if(games.length&&!games.at(-1).winner)throw Error('Finish the previous game before adding another.');
    const signature=x=>JSON.stringify(x.turns.map(t=>[Object.values(t.start).map(m=>[m.name,m.hp]),t.actions.map(a=>[a.id,a.move,a.slot])]));
    const sig=signature(g);
    if(games.some(x=>signature(x)===sig))throw Error('This game is already in the set.');
    return [...games,g];
  }
  function profile(games,sides){
    const members=new Map(),openings=[];
    for(const [i,g] of games.entries()){
      const s=sides[i];
      if(!['p1','p2'].includes(s))continue;
      const t=g.turns[0];
      const first=slots(t,s).map(k=>({name:t.start[k].name,move:t.actions.find(a=>a.id===k)?.move||''}));
      openings.push(first);
      for(const turn of g.turns)for(const a of turn.actions){
        if(!belongs(a.id,s)||a.type<0)continue;
        const id=key(turn.start[a.id].name);
        if(!members.has(id))members.set(id,{all:new Map(),first:new Map()});
        const entry=members.get(id),m=a.type===3?'switch':key(a.move);
        for(const table of turn.n===1?[entry.all,entry.first]:[entry.all])table.set(m,(table.get(m)||0)+1);
      }
    }
    return {members,openings};
  }
  function adjust(moves,name,opening,profile){
    const entry=profile?.members.get(key(name));
    if(!entry)return moves;
    const updated=moves.map(m=>{
      const bonus=.18*Math.min(2,entry.all.get(m.id)||0)+(opening ? .32*Math.min(2,entry.first.get(m.id)||0) : 0);
      return {...m,value:m.value*(1+bonus)};
    });
    const sum=updated.reduce((s,m)=>s+m.value,0);
    return sum?updated.map(m=>({...m,value:m.value/sum})).sort((a,b)=>b.value-a.value):moves;
  }
  function report(game,s,through){
    const flags=[],results=new Map(),revealed=new Set();
    for(const t of game.turns.slice(0,through)){
      for(const slot of slots(t,s))revealed.add(t.start[slot].name);
      for(const entry of t.outcomes){
        const {action:a,kind,on}=entry;
        if(!belongs(a.id,s))continue;
        const name=t.start[a.id].name;
        const text=kind==='before'?'Fainted before a recorded action. Check turn order or an earlier switch.':
          kind==='trade'?'Fainted after using '+a.move+'. Compare the value of that action with preserving this slot.':
          kind==='immune'?a.move+' had no effect on '+on+'. Check the target’s typing and ability.':
          kind==='guard'?on+' blocked '+a.move+'. Compare a different target or a setup move.':
          a.move+' failed. Check its conditions before committing that slot.';
        flags.push({turn:t.n,name,kind,text,hit:entry.hit});
      }
      for(const a of t.actions){
        if(!belongs(a.id,s))continue;
        const m=t.start[a.id];
        if(m.previous===1&&a.type===1&&!flags.some(f=>f.turn===t.n&&f.name===m.name&&f.kind==='failed'))
          flags.push({turn:t.n,name:m.name,kind:'repeat',text:'Used consecutive guards. Compare switching or using the partner to cover this slot.'});
      }
    }
    for(const f of flags){
      const k=f.name+'|'+f.kind;
      if(!results.has(k))results.set(k,{name:f.name,kind:f.kind,count:0,turn:f.turn,hit:f.hit});
      results.get(k).count++;
    }
    const tips=[...results.values()].sort((a,b)=>b.count-a.count).map(x=>({...x,text:{
      before:'Test a faster partner or a bulkier spread in Matchups. Compare the speed order and survival roll.',
      trade:'Test a second option for the endgame. Compare this turn with a defensive switch or partner support.',
      immune:'Check for a second attacking type or a partner that pressures the immune target.',
      guard:'Try pairing this attacker with speed control or a setup option to use guarded turns.',
      repeat:'Test a safer reserve that resists the incoming attack so you can reset Protect.',
      failed:'Review the move’s activation conditions and test an alternative for this slot.'
    }[x.kind]}));
    for(const tip of tips){
      const move=ref.moves[key(tip.hit)];
      if(!move||!tip.hit)continue;
      const type=move[0],mult=name=>E.mult(type,name)??1;
      const partner=[...revealed].filter(n=>n!==tip.name&&mult(n)<1&&mult(n)<mult(tip.name))
        .sort((a,b)=>mult(a)-mult(b))[0];
      tip.text='Against '+tip.hit+', '+(partner?
        'test '+partner+' as cover for '+tip.name+'. Its typing takes '+mult(partner)+'× from '+type+' before abilities or type changes.':
        'compare a survival spread for '+tip.name+' with bringing a '+type+' resistance. Check the damage range in Matchups.');
    }
    return {flags,tips};
  }
  function plan(t,s,opts={}){
    const {start,field}=t,foe=other(s),us=slots(t,s),them=slots(t,foe);
    const sets=opts.sets||[],setFor=m=>sets.find(x=>key(x[0])===key(m.name));
    const reserves=t.reserves[s].filter(m=>m.hp>0&&!us.some(k=>start[k].name===m.name));
    const guard=them.includes(opts.guard)?opts.guard:'';
    const out={plans:[],reserves,foes:them,threats:[],missing:[],guard};
    if(!them.length||!us.length)return out;
    const members={};
    function build(m,sheet,ids=[]){
      const name=m.mega&&E.species(m.mega)?m.mega:m.name;
      if(!E.species(name))return null;
      const form=m.mega&&Object.values(E.rules.megas).find(x=>x[1]===m.mega);
      try{return M.member([name,form?'':sheet?.[1]||'',form?.[2]||sheet?.[2]||'',sheet?.[3]||'Serious',ids.map(P.name),sheet?.[5]]);}
      catch{return null;}
    }
    const pools={};
    for(const slot of [...us,...them]){
      const m=start[slot],c=P.context(t,slot),sheet=belongs(slot,s)?setFor(m):null;
      const prior=belongs(slot,foe)?opts.profile:null;
      const pool=adjust(P.predict(policy,c,sheet?.[4]).moves,m.name,t.n===1,prior);
      const known=new Set(m.seen);
      const ids=sheet?sheet[4].map(key):[...new Set([...m.seen,...pool.filter(x=>x.id!=='switch').slice(0,7).map(x=>x.id)])];
      const held=key(sheet?.[1]);
      const allowed=ids.filter(id=>Array.isArray(ref.moves[id])&&
        (!['fakeout','firstimpression'].includes(id)||m.fresh)&&
        (!held.startsWith('choice')||!m.last||m.last===id)&&
        (held!=='assaultvest'||ref.moves[id][1]!=='Status')&&
        (!['ally'].includes(P.mode(id))||c.ally));
      members[slot]=build(m,sheet,allowed);
      pools[slot]={allowed,sheet,pool,known,c};
    }
    const danger=Object.fromEntries(us.map(k=>[k,0]));
    const risk={};
    for(const slot of them){
      const x=start[slot],{pool}=pools[slot],sw=intel.probability(switchModel,x,us.map(k=>start[k]),t.n);
      const mass=pool.reduce((a,m)=>a+(m.id==='switch'?0:m.value),0)||1;
      const stay=pool.filter(x=>x.id!=='switch');
      risk[slot]={sw,protect:stay.reduce((a,m)=>a+(guards.has(m.id)?m.value/mass:0),0)};
      for(const m of stay){
        const move=ref.moves[m.id];
        if(!move||move[1]==='Status')continue;
        const chance=m.value/mass*(1-sw);
        for(const k of us){
          const share=['all','foes'].includes(P.mode(m.id))?1:m.target===k[2]?m.targetProb:1-m.targetProb;
          const pressure=chance*share*Math.min(2,E.mult(move[0],start[k].name)??1);
          danger[k]+=pressure;
          if(pressure>0)out.threats.push({from:slot,to:k,move:P.name(m.id),type:move[0],pressure,spread:!!move[5]});
        }
      }
    }
    out.threats.sort((a,b)=>b.pressure-a.pressure);
    function options(slot){
      const m=start[slot],mon=members[slot],{allowed,sheet,pool,known}=pools[slot],rows=[];
      if(!mon)return rows;
      const partner=us.find(k=>k!==slot);
      const add=(id,target,score,reason,hits=[],extra={})=>{
        const assumed=!sheet&&!known.has(id);
        const support=policy.counts['m:'+key(m.name)]?.[id]||0;
        if(assumed&&support<1)return;
        const trust=assumed ? .82 : 1;
        const prior=pool.find(x=>x.id===id)?.value||0;
        rows.push({slot,id,move:P.name(id),target,score:trust*score+.12*prior,reason,hits,assumed,support,...extra});
      };
      for(const id of allowed){
        const mode=P.mode(id);
        if(guards.has(id)){
          if(m.previous!==1)add(id,'self',Math.min(.83,danger[slot]*(m.hp<.45?1.2:.67)),'Covers the predicted attack while your partner acts.');
        }else if(id==='tailwind'&&!field.tailwind[s]&&!field.room){
          const changes=them.some(x=>members[x]&&us.some(k=>members[k]&&members[k].speed<=members[x].speed*(field.tailwind[foe]?2:1)&&members[k].speed*2>members[x].speed*(field.tailwind[foe]?2:1)));
          add(id,'team',changes ? .69 : .21,changes?'Could move your side ahead on the estimated speed order.':'Doubles your side’s speed for later turns.');
        }else if(id==='helpinghand'&&partner)add(id,partner,.26,'Boosts your partner’s next attack.');
        else if(['followme','ragepowder'].includes(id)&&partner)
          add(id,'self',Math.min(.7,danger[partner]*.58),'Draws eligible single-target attacks away from your partner.');
        const move=mon.moves.find(x=>x.id===id);
        if(!move||!['one','foes','all'].includes(mode))continue;
        const groups=mode==='one'?them.map(k=>[k]):[them];
        for(const group of groups){
          const hits=[];
          for(const k of group){
            const target=members[k];
            if(!target||k===guard)continue;
            if(field.terrain==='Psychic'&&move.priority>0&&!target.types.includes('Flying')&&target.trait!=='levitate')continue;
            try{
              const r=M.damage(mon,target,move,{sourceHP:m.hp,targetHP:start[k].hp,terrain:field.terrain,
                weather:field.weather,spread:group.length>1||mode==='all'&&!!partner,fainted:t.lost[s]});
              if(r.unsupported||!r.max)continue;
              const hit=Math.min(1,move.accuracy||1);
              const chance=hit*(1-risk[k].sw)*(1-(guard?0:risk[k].protect));
              hits.push({slot:k,min:r.min/target.hp,max:r.max/target.hp,mean:r.mean/target.hp,chance,ko:r.ko});
            }catch{continue;}
          }
          if(!hits.length)continue;
          const allyRisk=mode==='all'&&partner&&(E.mult(move.type,start[partner].name)??1)>0;
          const score=hits.reduce((z,h)=>z+(Math.min(h.mean,start[h.slot].hp)+.55*h.ko)*h.chance,0);
          const note=allyRisk?'Also hits your partner. Pair with a guard.':id==='fakeout'?'Can interrupt an eligible target on entry.':
            hits.length>1?'Pressures both slots.':risk[hits[0].slot].sw>=.2?'Watch for a switch into this slot.':
            hits[0].ko>0?'A knockout is possible if it connects.':'Applies damage before the next turn.';
          add(id,mode==='one'?group[0]:mode,score+(id==='fakeout' ? .28 : 0),note,hits,{allyRisk});
        }
      }
      for(const reserve of reserves){
        const threat=out.threats.find(x=>x.to===slot);
        if(!threat)continue;
        const into=E.mult(threat.type,reserve.mega||reserve.name),now=E.mult(threat.type,mon.form);
        if(into==null||now==null||into>=now)continue;
        rows.push({slot,id:'switch',move:'Switch',target:reserve.name,reason:'Reduces '+threat.type+' pressure from '+threat.move+'. Check the other opposing slot.',
          score:Math.min(.98,danger[slot]*.82*(1-into/now)*reserve.hp),hits:[],assumed:false});
      }
      return rows;
    }
    const choices=us.map(k=>{
      const list=options(k);
      if(!list.length)out.missing.push(k);
      return list;
    }).filter(x=>x.length);
    if(!choices.length)return out;
    const plans=[];
    for(const a of choices[0])for(const b of choices[1]||[null]){
      const actions=[a,b].filter(Boolean);
      if(b&&a.id==='switch'&&b.id==='switch'&&a.target===b.target)continue;
      if(actions.some(x=>x.id==='helpinghand'&&!actions.some(y=>y!==x&&y.hits.length)))continue;
      if(b&&a.id===b.id&&['tailwind','followme','ragepowder'].includes(a.id))continue;
      if(actions.some(x=>['followme','ragepowder'].includes(x.id))&&actions.some(y=>guards.has(y.id)))continue;
      if(actions.some(x=>x.allyRisk&&!actions.some(y=>guards.has(y.id))))continue;
      let score=actions.reduce((z,x)=>z+x.score,0);
      if(actions.every(x=>guards.has(x.id)))score*=.25;
      const damage=Object.fromEntries(them.map(k=>[k,0]));
      for(const x of actions)for(const h of x.hits){
        const hp=start[h.slot].hp;
        if(damage[h.slot]>0){
          if(damage[h.slot]>=hp||h.mean>=hp)score-=.48;
          else if(damage[h.slot]+h.mean>=hp)score+=.25;
        }
        damage[h.slot]=Math.min(hp,damage[h.slot]+h.mean);
      }
      plans.push({actions,score,damage});
    }
    plans.sort((a,b)=>b.score-a.score);
    if(plans.length){
      out.plans.push(plans[0]);
      const alternative=plans.slice(1).find(p=>p.actions.some((x,i)=>x.target!==plans[0].actions[i].target));
      if(plans.length>1)out.plans.push(alternative||plans[1]);
    }
    return out;
  }
  return {plan,report,append,profile,adjust};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createCoach8;
