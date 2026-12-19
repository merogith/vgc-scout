'use strict';
// An original statistical practice model. No simulator runtime or remote service.
function createMatchups(E,reference,actionModel,intelligence=null,tendencies=null){
  const coach=intelligence&&(typeof module==='object'?require('./intel7'):createIntel7)(E);
  const replay=(typeof module==='object'?require('./replays'):createReplays)(reference);
  if(!actionModel&&typeof module==='object')actionModel=require('./snapshot/models65.json').policy.actions;
  const guardCache=new Map();
  function guardRate(mon,turn,bench){
    const opening=turn===1,low=mon.hp<=.5;
    const k=mon.p.name+'|'+[+opening,+low,+bench].join('');
    if(!guardCache.has(k)){
      const p=replay.predict(actionModel,{name:mon.p.name,hp:mon.hp,previous:-1,bench},turn);
      guardCache.set(k,Math.min(.38,p[1]*(low?1.4:1)));
    }
    return guardCache.get(k);
  }
  const key=E.key;
  const {damage,compare,optimize,speed:effectiveSpeed,variable,meta}=(typeof module==='object'?require('./damage'):createDamage)(E,member);
  const trainForecast=(typeof module==='object'?require('./forecast'):createForecast)(E);
  const support=new Set(['tailwind','trickroom','protect','detect','followme','ragepowder','helpinghand',
    'calmmind','nastyplot','swordsdance','haze','wideguard','auroraveil','reflect','lightscreen',
    'encore','partingshot','raindance','sunnyday','snowscape','sandstorm','substitute','spikyshield','banefulbunker',
    'recover','roost','slackoff','lifedew','irondefense','dragondance','bulkup','taunt','willowisp']);
  const pivots=new Set(['uturn','voltswitch','flipturn']);
  const choiceItems=new Set(['choiceband','choicespecs','choicescarf']);
  const entryOnly=id=>id==='fakeout'||id==='firstimpression';
  const allowed=(m,id)=>(m.fresh||!entryOnly(id))&&(!m.lock||m.lock===id);
  const heals=new Set(['roost','recover','slackoff','lifedew']);
  const natures='hardy lonely brave adamant naughty bold docile relaxed impish lax timid hasty serious jolly naive modest mild quiet bashful rash calm gentle sassy careful quirky'.split(' ');
  const immunity={levitate:'Ground',flashfire:'Fire',wellbakedbody:'Fire',waterabsorb:'Water',stormdrain:'Water',
    dryskin:'Water',sapsipper:'Grass',lightningrod:'Electric',voltabsorb:'Electric',motordrive:'Electric'};
  const weatherByAbility={snowwarning:'snow',drizzle:'rain',drought:'sun',sandstream:'sand'};
  const weatherByMove={raindance:'rain',sunnyday:'sun',snowscape:'snow',sandstorm:'sand'};
  const weatherSpeed={swiftswim:'rain',chlorophyll:'sun',slushrush:'snow',sandrush:'sand'};
  const terrainByAbility={grassysurge:'Grass',psychicsurge:'Psychic',electricsurge:'Electric',mistysurge:'Fairy'};
  const pick=(a,k)=>k===0?[[]]:a.flatMap((v,i)=>pick(a.slice(i+1),k-1).map(rest=>[v,...rest]));
  const fours=pick([0,1,2,3,4,5],4);
  function member(m,mega=null){
    const [name,item,ability,nature,names,points]=m,form=E.species(mega?.[1]||name);
    const stats=form&&(reference.stats[form[0]]||reference.stats[form[0].replace(/’/g,'\\u2019')]);
    if(!stats)throw Error('Missing base stats for '+name);
    const [hp,atk,def,spa,spd,spe]=stats,trait=mega?.[2]||key(ability),held=key(item);
    const sp=k=>points?(points.values[k]||0):11;
    const nat=natures.indexOf(key(nature));
    const stat=(base,k,i)=>Math.floor((base+20+sp(k))*(10+(nat>=0&&Math.floor(nat/5)===i?1:0)-(nat>=0&&nat%5===i?1:0))/10);
    const moves=[],tools=[],skipped=[],estimated=[];
    for(const label of names){
      const id=key(label),entry=reference.moves[id];
      if(!Array.isArray(entry)){skipped.push(label);continue;}
      let [type,category,power,accuracy,priority,spread]=entry;
      power=E.rules.powers[id]??power;
      if(category==='Status'){
        if(held==='assaultvest'){skipped.push(label);continue;}
        if(support.has(id))tools.push(id);
        else skipped.push(label);
        continue;
      }
      if(variable.has(id)){skipped.push(label);continue;}
      if(type==='Normal'&&['pixilate','aerilate','refrigerate','galvanize'].includes(trait)){
        type={pixilate:'Fairy',aerilate:'Flying',refrigerate:'Ice',galvanize:'Electric'}[trait];power*=1.2;
      }
      if(trait==='liquidvoice'&&['hypervoice','round','echoedvoice'].includes(id))type='Water';
      const details=meta(id);
      moves.push({id,label,type,ally:details?.target==='allAdjacent',recoil:details?.recoil,physical:category==='Physical',power,accuracy:accuracy/100,priority,spread,
        first:coach?.moveWeight(tendencies,name,id,true)??1,usual:coach?.moveWeight(tendencies,name,id,false)??1});
    }
    const ids=moves.map(m=>m.id);
    const stone=E.rules.megas[held];
    const evolved=!mega&&stone&&E.species(stone[0])?.[2]===form[2]?member(m,stone):null;
    return {name,identity:key(name),item,ability,nature,held,trait,evolved,form:form[0],types:form[1],hp:hp+75+sp('hp'),
      bases:{hp,atk,def,spa,spd,spe},points:Object.fromEntries(['hp','atk','def','spa','spd','spe'].map(k=>[k,sp(k)])),
      atk:stat(atk,'atk',0)*(held==='choiceband'?1.5:1)*(['hugepower','purepower'].includes(trait)?2:1),
      def:stat(def,'def',1),spa:stat(spa,'spa',3)*(held==='choicespecs'?1.5:1),
      spd:stat(spd,'spd',4)*(held==='assaultvest'?1.5:1),speed:Math.floor(stat(spe,'spe',2)*(held==='choicescarf'?1.5:1)),
      moves,tools,skipped,estimated,control:tools.includes('tailwind')||tools.includes('trickroom')||ids.some(i=>['icywind','electroweb'].includes(i)),
      fake:ids.includes('fakeout'),guard:tools.some(t=>['protect','detect','spikyshield','banefulbunker'].includes(t)),
      redirect:tools.includes('followme')||tools.includes('ragepowder')};
  }
  function strike(a,b,move){
    const immune=immunity[b.trait]===move.type&&!['moldbreaker','teravolt','turboblaze'].includes(a.trait);
    const mult=immune?0:E.mult(move.type,b.form);
    const impact=damage(a,b,move).mean/b.hp;
    return {move,mult,impact,expected:impact*move.accuracy};
  }
  function strongest(a,b){
    let best={impact:0,mult:null,expected:0,move:null};
    for(const move of a.moves){
      const hit=strike(a,b,move);
      if(!best.move||hit.expected>best.expected)best=hit;
    }
    return best;
  }
  function spread(lines){
    const found=lines.filter(l=>/^(?:SPs?|EVs?|Stat Points):/i.test(l));
    if(!found.length)return null;
    if(found.length>1)throw Error('Use one SP or EV spread per set.');
    const line=found[0],ev=/^EV/i.test(line),values={},max=ev?252:32,budget=ev?510:66;
    let total=0;
    for(const part of line.slice(line.indexOf(':')+1).split('/')){
      const m=part.trim().match(/^(\d+)\s+(HP|Atk|Def|SpA|SpD|Spe)$/i);
      if(!m||m[2].toLowerCase() in values)throw Error('Use one number per stat, for example 32 SpA / 32 Spe / 2 HP.');
      const n=Number(m[1]);
      if(n>max)throw Error('Maximum per stat is '+max+'.');
      total+=n;
      values[m[2].toLowerCase()]=ev?Math.floor((n+4)/8):n;
    }
    if(total>budget)throw Error('Spread total exceeds '+budget+'.');
    return {line,values};
  }
  function parse(text,model,partial=false){
    const s=text.trim().replace(/\r/g,'').replace(/^===.*===\s*/,'');
    const blocks=s.includes('@')||/\n\s*\n|\n\s*(?:- |Ability:|SPs?:|EVs?:|Stat Points:|\w+ Nature)/i.test(s)?s.split(/\n\s*\n/):s.split(/[,\n]+/);
    if(blocks.length>6||(!partial&&blocks.length!==6))throw Error('Enter six species, or six Showdown sets separated by blank lines.');
    const used=new Set();
    for(const block of blocks){
      const held=key(block.trim().split('\n')[0].split('@')[1]);
      if(held&&used.has(held))throw Error('Duplicate held item. Each item must be unique.');
      if(held)used.add(held);
    }
    const aliases=new Map();
    for(const n of model.counts.keys()){
      aliases.set(key(n),n);
      if(E.species(n))aliases.set(key(E.species(n)[0]),n);
    }
    const sets=blocks.map(block=>{
      const lines=block.trim().split('\n').map(l=>l.trim());
      for(const line of lines.slice(1)){
        if(!/^(?:-\s*.+|[^:@]+:.*|\w+ Nature)$/i.test(line)||line.includes('@'))
          throw Error('Unrecognized line · '+line+'. Put a blank line between Pokémon.');
      }
      if(lines.filter(l=>/^Ability:/i.test(l)).length>1)throw Error('Use one ability per set.');
      if(lines.filter(l=>/ Nature$/i.test(l)).length>1)throw Error('Use one nature per set.');
      const [label,item]=lines[0].split(/\s*@\s*/);
      const n=label.trim().replace(/\s+\([MF]\)$/i,'').replace(/^.*\(([^)]+)\)$/,'$1').trim();
      const resolved=aliases.get(key(n))||E.species(n)?.[0];
      if(!resolved)throw Error('Unknown species or form · '+n);
      if(!E.rules.forms[E.formId(resolved)])throw Error(n+' is outside the M-D roster.');
      const moves=lines.filter(l=>l.startsWith('-')).map(l=>l.slice(1).trim());
      if(moves.length>4)throw Error('At most four moves per member.');
      for(const move of moves)if(!Array.isArray(reference.moves[key(move)]))throw Error('Unknown move · '+move);
      const ability=lines.find(l=>/^Ability:/i.test(l))?.split(':')[1]?.trim()||'';
      const nature=lines.find(l=>/ Nature$/i.test(l))?.split(' ')[0]||'';
      const points=spread(lines);
      const m=[resolved,item?.trim()||'',ability,nature,moves];
      if(!moves.length){
        const options=model.options.get(resolved)||[];
        const sample=options.find(o=>m[1]||!used.has(key(o.m[1])))?.m||options[0]?.m||E.provisional(resolved);
        if(!sample)throw Error('Add moves for '+n+' or broaden the event filter.');
        m[4]=sample[4].slice();
        if(!m[1]&&!used.has(key(sample[1]))){m[1]=sample[1];used.add(key(sample[1]));}
        m[2]||=sample[2];m[3]||=sample[3];
      }
      if(points)m.push(points);
      const problem=E.invalid(m);
      if(problem)throw Error(problem);
      return m;
    });
    if(partial&&sets.length<6){
      if(new Set(sets.map(m=>E.species(m[0])[2])).size!==sets.length)throw Error('Choose distinct species.');
    }else validate(sets);
    return sets;
  }
  function validate(sets){
    if(sets.length!==6)throw Error('Choose a full six to test.');
    if(new Set(sets.map(m=>E.species(m[0])?.[2])).size!==6)throw Error('Each roster needs six distinct species.');
  }
  function plans(team,foes,hits,threats){
    const edge=(i,j)=>Math.min(1.25,hits[i][j].expected)-.65*Math.min(1.25,threats[j][i].expected);
    const opportunity=(ids,j)=>Math.max(...ids.map(i=>edge(i,j)));
    const grade=ids=>{
      const scores=[];
      for(let j=0;j<6;j++){
        const options=ids.map(i=>edge(i,j)).sort((a,b)=>b-a);
        scores.push(options[0]+.28*(options[1]||0));
      }
      let value=scores.sort((a,b)=>a-b).reduce((a,b)=>a+b,0);
      if(ids.some(i=>team[i].control))value+=.22;
      if(ids.some(i=>team[i].fake))value+=.15;
      if(ids.some(i=>team[i].redirect))value+=.10;
      return value;
    };
    // Enumerate in canonical form order, with deterministic tie breaking on both sides.
    const slots=team.map((_,i)=>i).sort((a,b)=>E.formId(team[a].name).localeCompare(E.formId(team[b].name)));
    return fours.map(indices=>{
      const four=indices.map(i=>slots[i]);
      const pairs=pick(four,2).map(lead=>{
        let score=grade(lead);
        for(const i of lead){
          const speed=foes.filter(f=>team[i].speed>f.speed).length;
          score+=.035*speed;
          if(team[i].fake)score+=.16;
          if(team[i].tools.includes('tailwind')||team[i].tools.includes('trickroom'))score+=.17;
        }
        return {lead,score};
      }).sort((a,b)=>b.score-a.score);
      const weak=foes.map((f,j)=>({j,value:opportunity(four,j)})).sort((a,b)=>a.value-b.value)[0].j;
      const reserve=four.slice().sort((a,b)=>grade([b])-grade([a]));
      return {four,reserve,score:grade(four)+.15*pairs[0].score,pairs,weak};
    }).sort((a,b)=>b.score-a.score);
  }
  // Evaluate three distinct rival pairs from the first-pass six-vs-six board.
  // This is a second pass on both sides, independent of evaluation order.
  function openings(plans){
    const unique=new Map();
    for(const plan of plans)for(const p of plan.pairs){
      const k=p.lead.join();
      if(!unique.has(k))unique.set(k,p);
    }
    return [...unique.values()].sort((a,b)=>b.score-a.score).slice(0,3).map(p=>p.lead);
  }
  function refine(plans,team,foes,alternatives,threats){
    const projected=(row,ids)=>{
      const mega=ids.find(i=>row[i].evolved);
      return ids.map(i=>i===mega?row[i].evolved:row[i]);
    };
    const seen=new Map();
    function matchup(lead,other){
      const a=projected(team,lead),b=projected(foes,other);
      const field={};
      for(const m of a.concat(b).sort((x,y)=>y.speed-x.speed||x.form.localeCompare(y.form))){
        field.weather=weatherByAbility[m.trait]||field.weather;
        field.terrain=terrainByAbility[m.trait]||field.terrain;
      }
      function value(side,rival){
        const speed=m=>m.speed*(field.weather&&weatherSpeed[m.trait]===field.weather?2:1);
        const intimidated=rival.some(m=>m.trait==='intimidate');
        let score=0;
        for(const [i,p] of side.entries()){
          const ally=side[1-i];
          const atk=intimidated&&!['clearbody','innerfocus','scrappy','hypercutter'].includes(p.trait)&&p.held!=='clearamulet'?
            (p.trait==='defiant'?1:-1):0;
          let best=0;
          for(const move of p.moves){
            const f=atk?{...field,atk}:field;
            const hits=rival.map(t=>{
              if(move.priority>0&&(rival.some(x=>x.trait==='armortail')||
                (field.terrain==='Psychic'&&!t.types.includes('Flying')&&t.trait!=='levitate')))return 0;
              const hit=damage(p,t,move,f);
              const early=move.priority>0||speed(p)>speed(t);
              return move.accuracy*(Math.min(1,hit.mean/t.hp)+(early?.22:.06)*hit.ko);
            });
            const cost=move.ally?.65*Math.min(1,damage(p,ally,move,f).mean/ally.hp):0;
            best=Math.max(best,(move.spread?hits[0]+hits[1]:Math.max(...hits))-cost);
          }
          score+=best;
          if(p.fake&&rival.some(t=>!t.types.includes('Ghost')&&t.trait!=='innerfocus'))score+=.16;
          if(p.tools.includes('tailwind')&&rival.some(t=>speed(ally)<=speed(t)&&speed(ally)*2>speed(t)))score+=.24;
          if(p.tools.includes('trickroom')&&rival.every(t=>speed(ally)<speed(t)))score+=.21;
          if(p.redirect&&ally.moves.length)score+=.1;
          if(p.tools.includes('wideguard')&&rival.some(t=>t.moves.some(m=>m.spread)))score+=.16;
        }
        return score;
      }
      return {lead:other,edge:value(a,b)-value(b,a)};
    }
    for(const plan of plans){
      const original=plan.pairs[0].score;
      for(const p of plan.pairs){
        const id=p.lead.join();
        if(!seen.has(id))seen.set(id,alternatives.map(other=>matchup(p.lead,other)));
        p.openings=seen.get(id);
        const edges=p.openings.map(o=>o.edge);
        p.megas=p.lead.filter(i=>team[i].evolved).slice(0,1);
        p.score+=.55*(edges.reduce((a,b)=>a+b)/edges.length)+.2*Math.min(...edges);
      }
      plan.pairs.sort((a,b)=>b.score-a.score);
      // Reward a second workable opening and a reserve that can absorb pressure.
      const first=plan.pairs[0],backs=plan.reserve.filter(i=>!first.lead.includes(i));
      const safety=alternatives.reduce((s,ids)=>s+Math.max(...backs.map(i=>
        Math.min(...ids.map(j=>1-Math.min(1,threats[j][i].expected))))),0)/alternatives.length;
      plan.score+=.32*(first.score-original)+.08*(plan.pairs[1].score-original)+.23*safety;
    }
    plans.sort((a,b)=>b.score-a.score);
  }
  function analyze(left,right){
    validate(left);validate(right);
    const a=left.map(m=>member(m)),b=right.map(m=>member(m));
    const matrix=a.map(u=>b.map(v=>strongest(u,v)));
    const threats=b.map(v=>a.map(u=>strongest(v,u)));
    const own=plans(a,b,matrix,threats),rivals=plans(b,a,threats,matrix);
    const leftLeads=openings(own),rightLeads=openings(rivals);
    refine(own,a,b,rightLeads,threats);
    refine(rivals,b,a,leftLeads,matrix);
    if(coach){
      coach.advise(intelligence,own,a,b);
      coach.advise(intelligence,rivals,b,a);
    }
    return {a,b,matrix,threats,plans:own,rivals};
  }
  function order(plan,i){
    const {lead}=plan.pairs[i];
    return lead.concat((plan.reserve||plan.four).filter(n=>!lead.includes(n)));
  }
  const hpPower=new Set(['waterspout','eruption','dragonenergy','finalgambit','flail','reversal','endeavor']);
  const hpTarget=new Set(['crushgrip','hardpress','wringout','superfang','brine','endeavor','naturesmadness','ruination']);
  function simulate(report,left,right,count,seed=182,{switching=true}={}){
    if(!Number.isInteger(count)||count<1||count>1000)throw Error('Trial count must be between 1 and 1000.');
    for(const side of [left,right])if(side.length!==4||new Set(side).size!==4||side.some(i=>!Number.isInteger(i)||i<0||i>5))throw Error('Select four distinct slots.');
    // Pair each batch with the same random stream from the opposite seat.
    if(count>1){
      const size=Math.floor(count/2),opts={switching};
      const a=batch(report,left,right,count-size,seed,opts);
      const b=batch({a:report.b,b:report.a},right,left,size,seed,opts);
      return {...a,wins:a.wins+b.losses,losses:a.losses+b.wins,draws:a.draws+b.draws,
        turns:a.turns+b.turns,switches:a.switches+b.switches};
    }
    return batch(report,left,right,count,seed,{switching});
  }
  function batch(report,left,right,count,seed,{switching}){
    let state=seed>>>0;
    const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
    const result={wins:0,losses:0,draws:0,trace:[],turns:0,switches:0,seed};
    const parties=[left.map(i=>report.a[i]),right.map(i=>report.b[i])];
    const table=new Map();
    const change=(x,n)=>Math.max(-6,Math.min(6,x+n));
    const setup={calmmind:'Calm Mind',nastyplot:'Nasty Plot',swordsdance:'Swords Dance',dragondance:'Dragon Dance',irondefense:'Iron Defense',bulkup:'Bulk Up'};
    const grounded=p=>!p.types.includes('Flying')&&p.trait!=='levitate';
    const fresh=p=>({p,hp:1,fresh:true,entered:false,swift:0,burn:false,def:0,taunt:0,lastGuard:false,atk:0,spa:0,spd:0,decoy:0,used:false,encore:0,last:''});
    for(let trial=0;trial<count;trial++){
      const squads=parties.map(row=>row.map(fresh));
      const wind=[0,0],mega=[false,false],screens=[{atk:0,spa:0},{atk:0,spa:0}];
      let room=0,weather='',terrain='',weatherEnd=0,terrainEnd=0;
      const switched=[-2,-2],switchCount=[0,0];
      function rolls(side,source,target,move,multiple,help=false,defending=1-side){
        const p=source.p,t=target.p;
        if(!table.has(move))table.set(move,new Map());
        const byTarget=table.get(move);
        if(!byTarget.has(t))byTarget.set(t,new Map());
        const cache=byTarget.get(t),screen=!!screens[defending][move.physical?'atk':'spa'];
        const spread=!!(multiple&&(move.spread||move.id==='dragondarts'));
        const sourceHP=hpPower.has(move.id)?source.hp:source.hp<=1/3&&['torrent','overgrow','swarm','blaze'].includes(p.trait)?.25:1;
        const targetHP=hpTarget.has(move.id)?target.hp:target.hp!==1&&['multiscale','shadowshield'].includes(t.trait)?.75:1;
        const fainted=move.id==='lastrespects'?squads[side].filter(x=>x.hp<=0).length:0;
        // Encode six stages in base 13, then the faint count and six binary flags.
        // Common full-power positions avoid allocating a 17-field string on every hit.
        let state=source.atk+6;
        state=state*13+source.spa+6;state=state*13+source.def+6;
        state=state*13+target.spd+6;state=state*13+target.atk+6;state=state*13+target.def+6;
        const code=(state*5+fainted)*64+(+source.burn|screen<<1|spread<<2|help<<3|target.used<<4|source.used<<5);
        const id=sourceHP===1&&targetHP===1&&!weather&&!terrain?code:
          code+'/'+weather+'/'+terrain+'/'+sourceHP+'/'+targetHP;
        if(!cache.has(id)){
          cache.set(id,damage(p,t,move,{atk:source.atk,spa:source.spa,spd:target.spd,targetAtk:target.atk,
            sourceDef:source.def,def:target.def,burn:source.burn,
            weather,terrain,screen,spread,help,sourceHP,targetHP,fainted,sourceUsed:source.used,targetUsed:target.used}));
        }
        return cache.get(id);
      }
      const pace=(m,side)=>Math.floor(m.p.speed*(m.swift>=0?(2+m.swift)/2:2/(2-m.swift)))*(wind[side]?2:1)*(weatherSpeed[m.p.trait]===weather?2:1);
      const pressure=(side,m,t,move,multiple)=>rolls(side,m,t,move,multiple).mean/t.p.hp;
      // Consider the likely reply as well as the expected switch-in hit.
      function response(side,candidate,foes){
        let threat=0,reply=0;
        for(const foe of foes){
          if(foe.hp<=0)continue;
          for(const move of foe.p.moves){
            if(!allowed(foe,move.id))continue;
            threat=Math.max(threat,pressure(1-side,foe,candidate,move,true)*move.accuracy);
          }
          const fast=room?pace(candidate,side)<pace(foe,1-side):pace(candidate,side)>pace(foe,1-side);
          for(const move of candidate.p.moves){
            const x=pressure(side,candidate,foe,move,foes.length>1)*move.accuracy;
            reply=Math.max(reply,Math.min(x,foe.hp)*(fast||move.priority>0?1:.6));
          }
        }
        return reply*.4-Math.min(1.5,threat/candidate.hp)*.6+.2*candidate.hp;
      }
      function bestReserve(side,active){
        const reserves=squads[side].filter(x=>x.hp>0&&!active[side].includes(x));
        return reserves.map(m=>({m,score:response(side,m,active[1-side])}))
          .sort((a,b)=>b.score-a.score)[0]?.m;
      }
      function chooseSwitch(side,active,turn){
        if(!switching||switched[side]+1>=turn||switchCount[side]>=4)return null;
        const field=active[side],foes=active[1-side];
        const bench=squads[side].filter(m=>m.hp>0&&!field.includes(m));
        if(!bench.length)return null;
        let choice=null;
        for(const m of field){
          const p=m.p;
          if(!p.types.includes('Ghost')&&p.held!=='shedshell'&&foes.some(t=>
              (t.p.trait==='shadowtag'&&p.trait!=='shadowtag')||(t.p.trait==='arenatrap'&&grounded(p))||
              (t.p.trait==='magnetpull'&&p.types.includes('Steel'))))continue;
          if(m.lock&&entryOnly(m.lock)&&!m.fresh){
            const incoming=bestReserve(side,active);
            if(incoming)return {mon:m,incoming,reason:'Choice lock on an entry-only move'};
          }
          if(m.decoy||(!m.taunt&&!m.lock&&(p.tools.includes('partingshot')||p.tools.includes('wideguard'))))continue;
          const risks=[];
          let immediate=false;
          for(const foe of foes){
            let risk=0,attack=null;
            for(const move of foe.p.moves){
              if(!allowed(foe,move.id))continue;
              const hit=pressure(1-side,foe,m,move,field.length>1)*move.accuracy;
              if(hit>risk){risk=hit;attack=move;}
            }
            if(!attack)continue;
            risks.push({foe,attack,risk});
            const first=room?pace(m,side)<pace(foe,1-side):pace(m,side)>pace(foe,1-side);
            if(p.moves.some(move=>allowed(m,move.id)&&move.accuracy>=.85&&
              (move.priority>attack.priority||(move.priority===attack.priority&&first))&&
              rolls(side,m,foe,move,foes.length>1).min>=Math.round(foe.hp*foe.p.hp)))immediate=true;
          }
          if(immediate||!risks.length)continue;
          risks.sort((x,y)=>y.risk-x.risk);
          const danger=risks[0].risk+.30*(risks[1]?.risk||0);
          // A substitution must still have a safe landing and cannot forfeit a certain KO.
          const chance=coach?coach.probability(intelligence.switch,
            {name:p.name,hp:m.hp,bench:true,last:m.last,fresh:m.fresh,
              previous:m.lastGuard?1:m.last&&!m.p.moves.some(x=>x.id===m.last)?2:-1},
            foes.map(x=>({name:x.p.name,hp:x.hp})),turn):0;
          const adjustment=coach?Math.max(-.06,Math.min(.15,.85*(chance-.09))):0;
          if(danger<Math.max(.35,m.hp*(.8-adjustment)))continue;
          for(const incoming of bench){
            const hits=risks.map(({foe,attack})=>pressure(1-side,foe,incoming,attack,field.length>1)*attack.accuracy);
            const cost=coach?coach.landing(hits):Math.max(...hits)+.45*(hits.length>1?Math.min(...hits):0);
            if(cost>=incoming.hp*.58)continue;
            const pivot=incoming.p.trait==='intimidate'&&risks[0].attack.physical?.08:0;
            const gain=Math.min(m.hp,danger)-cost+pivot-.08*Math.max(m.atk,m.spa,0)
              +.23*response(side,incoming,foes)+adjustment;
            if(gain>.34&&(!choice||gain>choice.gain))
              choice={mon:m,incoming,gain,reason:risks[0].attack.label+' · '+Math.round(100*risks[0].risk)+'% → '+Math.round(100*hits[0])+'%'};
          }
        }
        return choice;
      }
      for(let turn=1;turn<=12;turn++){
        const active=squads.map(team=>team.filter(x=>x.hp>0).slice(0,2));
        if(!active[0].length||!active[1].length)break;
        result.turns++;
        const actions=[],notes=[];
        const log=(side,line)=>{if(trial===0)notes.push((side?'Rival · ':'You · ')+line);};
        const wide=[false,false];
        if(turn>weatherEnd)weather='';
        if(turn>terrainEnd)terrain='';
        function enter(side,mon){
          mon.entered=true;
          const ability=mon.p.trait;
          if(weatherByAbility[ability]){weather=weatherByAbility[ability];weatherEnd=turn+4;log(side,'Weather · '+weather);}
          if(terrainByAbility[ability]){terrain=terrainByAbility[ability];terrainEnd=turn+4;log(side,terrain+' terrain');}
          if(ability==='intimidate'){
            for(const t of active[1-side])if(t.p.held!=='clearamulet'&&!['clearbody','innerfocus','owntempo','oblivious','scrappy','whitesmoke','hypercutter'].includes(t.p.trait)){
              t.atk=change(t.atk,['defiant','contrary','guarddog'].includes(t.p.trait)?1:-1);
              if(t.p.trait==='competitive')t.spa=change(t.spa,2);
            }
            log(side,mon.p.name+' used Intimidate');
          }
        }
        function swap(side,mon,incoming){
          const team=squads[side],index=team.indexOf(mon);
          const hp=mon.p.trait==='regenerator'?Math.min(1,mon.hp+Math.floor(mon.p.hp/3)/mon.p.hp):mon.hp;
          team[team.indexOf(incoming)]={...fresh(mon.p),hp,used:mon.used,burn:mon.burn};
          team[index]=incoming;
          active[side][active[side].indexOf(mon)]=incoming;
          enter(side,incoming);
          switched[side]=turn;
        }
        const arrivals=active.flatMap((row,side)=>row.filter(m=>!m.entered).map(m=>({side,m})));
        for(const {side,m} of arrivals.sort((a,b)=>b.m.p.speed-a.m.p.speed))enter(side,m);
        // Decide against the original slots. Switches precede Mega selection.
        const opening=active.map(row=>row.slice());
        const changes=[0,1].map(side=>({side,choice:chooseSwitch(side,active,turn)}))
          .filter(x=>x.choice).sort((a,b)=>pace(b.choice.mon,b.side)-pace(a.choice.mon,a.side));
        for(const {side,choice:{mon,incoming,reason}} of changes){
          log(side,mon.p.name+' switched to '+incoming.p.name+' · '+reason);
          swap(side,mon,incoming);switchCount[side]++;result.switches++;
        }
        const actors=opening.map((row,side)=>row.filter(m=>active[side].includes(m)));
        for(const side of [0,1]){
          const activeMega=actors[side].find(m=>m.p.evolved);
          if(!mega[side]&&activeMega){
            mega[side]=true;const prior=activeMega.p.trait;
            activeMega.p=activeMega.p.evolved;log(side,activeMega.p.form+' entered its Mega form');
            if(prior!==activeMega.p.trait)enter(side,activeMega);
          }
        }
        for(const side of [0,1]){
          const enemies=opening[1-side];
          for(const mon of actors[side]){
            const p=mon.p;
            mon.protected=false;mon.redirect=false;mon.skip=false;mon.help=1;
            let best={score:0,kind:'wait',priority:0};
            const option=(kind,priority,score,extras={})=>{
              if(mon.lock&&mon.lock!==(extras.move?.id||kind))return;
              if(mon.taunt&&kind!=='attack')return;
              if(mon.encore&&(extras.move?.id||kind)!==mon.last)return;
              const jitter=score*(.82+.36*random());
              if(jitter>best.score)best={score:jitter,kind,priority,...extras};
            };
            for(const move of p.moves){
              if(!allowed(mon,move.id))continue;
              const priority=move.id==='grassyglide'&&terrain==='Grass'?1:move.priority;
              if(priority>0&&enemies.some(t=>t.p.trait==='armortail'))continue;
              for(const target of enemies){
                if(priority>0&&terrain==='Psychic'&&grounded(target.p))continue;
                const expected=pressure(side,mon,target,move,enemies.length>1)*move.accuracy;
                if(expected<=0)continue;
                let score=Math.min(expected,target.hp)+.25*(expected>=target.hp);
                if(move.id==='fakeout')score+=.54;
                if(move.spread&&enemies.length>1)score+=.22;
                const partner=move.ally&&active[side].find(t=>t!==mon);
                if(partner)score=Math.max(.02,score-.7*Math.min(partner.hp,pressure(side,mon,partner,move,true)));
                if(pivots.has(move.id)&&mon.hp<.55&&squads[side].filter(t=>t.hp>0).length>2)score+=.14;
                if(tendencies){
                  score*=turn===1?move.first:move.usual;
                  if(!move.spread&&enemies.length===2){
                    const id=target.p.identity,b=tendencies.bias;
                    score*=1+.09*Math.tanh((b[id]||0)+.65*(b[move.id+':'+id]||0));
                  }
                }
                option('attack',priority,score,{target,move});
              }
            }
            if(p.guard&&!mon.lastGuard&&p.moves.length&&active[side].length===2){
              const bench=squads[side].some(t=>t.hp>0&&!active[side].includes(t));
              if(random()<guardRate(mon,turn,bench))option('guard',4,1.8);
            }
            if(p.tools.includes('tailwind')&&!wind[side]&&!room&&active[side].some(m=>enemies.some(t=>
              pace(t,1-side)>=pace(m,side)&&pace(t,1-side)<2*pace(m,side))))option('wind',p.trait==='prankster'?1:0,.88);
            if(p.tools.includes('trickroom')&&!room&&active[side].some(m=>enemies.some(t=>t.p.speed>m.p.speed)))option('room',-7,.63);
            if(p.redirect&&active[side].length===2&&random()<.42)option('redirect',2,.74);
            if(p.tools.includes('helpinghand')&&active[side].length===2)option('help',5,.28);
            for(const tool of p.tools){
              if(heals.has(tool)&&(tool==='lifedew'?active[side].some(t=>t.hp<.7):mon.hp<=.55))option(tool,0,.8);
              if(tool==='taunt'||tool==='willowisp'){
                const target=enemies.find(t=>tool==='taunt'?!t.taunt&&t.p.tools.length:
                  !t.burn&&!t.p.types.includes('Fire')&&t.p.moves.some(m=>m.physical));
                if(target)option(tool,p.trait==='prankster'?1:0,.61,{target});
              }
              if(setup[tool]&&mon.hp>.55&&(tool==='irondefense'?mon.def:
                ['swordsdance','dragondance','bulkup'].includes(tool)?mon.atk:mon.spa)<1)option(tool,0,.49);
              if(tool==='haze'&&enemies.some(t=>t.spa>0||t.atk>0||t.spd>0||t.def>0||t.swift>0))option(tool,0,.95);
              if(tool==='wideguard'&&enemies.some(t=>t.p.moves.some(m=>m.spread))&&!mon.lastGuard)option(tool,3,.8);
              if(tool==='auroraveil'&&weather==='snow'&&!screens[side].spa)option(tool,0,.86);
              if(tool==='reflect'&&!screens[side].atk)option(tool,0,.53);
              if(tool==='lightscreen'&&!screens[side].spa)option(tool,0,.53);
              if(tool==='partingshot'&&squads[side].some(x=>x.hp>0&&!active[side].includes(x)))option(tool,0,.54,{target:enemies[0]});
              if(tool==='substitute'&&!mon.decoy&&mon.hp>.65)option(tool,0,.4);
              if(tool==='encore'){
                const target=enemies.find(t=>t.last&&!t.encore&&!t.p.moves.some(m=>m.id===t.last));
                if(target)option(tool,0,.82,{target});
              }
              if(weatherByMove[tool]&&weather!==weatherByMove[tool])option(tool,0,.64);
            }
            actions.push({...best,slot:enemies.indexOf(best.target),side,mon,tie:random()*.01});
          }
        }
        // A mid-turn speed change can reorder the remaining actions.
        while(actions.length){
          actions.sort((a,b)=>b.priority-a.priority||
            (room?-1:1)*(pace(b.mon,b.side)-pace(a.mon,a.side))||b.tie-a.tie);
          const {side,mon,kind,slot,move}=actions.shift();
          mon.fresh=false;
          if(mon.hp<=0||mon.skip||!active[side].includes(mon))continue;
          if(mon.taunt&&kind!=='attack'&&kind!=='wait'){log(side,mon.p.name+' was taunted');continue;}
          const target=active[1-side][slot];
          const name=mon.p.name;
          mon.lastGuard=kind==='guard'||kind==='wideguard';
          if(mon.encore)mon.encore--;
          if(kind!=='wait')mon.last=move?.id||kind;
          if(kind!=='wait'&&choiceItems.has(mon.p.held))mon.lock=mon.last;
          if(heals.has(kind)){
            for(const ally of active[side])if(ally.hp>0&&(ally===mon||kind==='lifedew'))
              ally.hp=Math.min(1,ally.hp+Math.floor(ally.p.hp/(kind==='lifedew'?4:2))/ally.p.hp);
            log(side,name+' recovered HP');continue;
          }
          if(kind==='taunt'||kind==='willowisp'){
            if(!target||target.protected||target.decoy||target.hp<=0||
              (mon.p.trait==='prankster'&&target.p.types.includes('Dark')))continue;
            if(kind==='taunt'){target.taunt=3;log(side,name+' taunted '+target.p.name);}
            else if(!target.p.types.includes('Fire')&&random()<.85){
              target.burn=true;log(side,name+' burned '+target.p.name);
            }
            continue;
          }
          if(setup[kind]){
            if(kind==='swordsdance')mon.atk=change(mon.atk,2);
            else if(kind==='irondefense')mon.def=change(mon.def,2);
            else if(kind==='dragondance'||kind==='bulkup'){
              mon.atk=change(mon.atk,1);
              if(kind==='dragondance')mon.swift=change(mon.swift,1);
              else mon.def=change(mon.def,1);
            }else mon.spa=change(mon.spa,kind==='calmmind'?1:2);
            if(kind==='calmmind')mon.spd=change(mon.spd,1);
            log(side,name+' used '+setup[kind]);continue;
          }
          if(kind==='haze'){
            for(const t of active.flat()){t.atk=t.spa=t.spd=t.def=t.swift=0;}
            log(side,name+' used Haze');continue;
          }
          if(kind==='wideguard'){wide[side]=true;log(side,name+' used Wide Guard');continue;}
          if(kind==='auroraveil'||kind==='reflect'||kind==='lightscreen'){
            if(kind!=='reflect')screens[side].spa=5;
            if(kind!=='lightscreen')screens[side].atk=5;
            log(side,name+' set '+({auroraveil:'Aurora Veil',reflect:'Reflect',lightscreen:'Light Screen'})[kind]);continue;
          }
          if(weatherByMove[kind]){weather=weatherByMove[kind];weatherEnd=turn+4;log(side,'Weather · '+weather);continue;}
          if(kind==='substitute'){
            if(mon.hp>.25){mon.hp-=.25;mon.decoy=.25;log(side,name+' used Substitute');}
            else log(side,name+' had too little HP for Substitute');
            continue;
          }
          if(kind==='encore'||kind==='partingshot'){
            if(!target||target.protected||target.decoy||target.hp<=0)continue;
            if(kind==='encore'){target.encore=2;log(side,name+' used Encore on '+target.p.name);continue;}
            const incoming=bestReserve(side,active);
            if(!incoming)continue;
            target.atk=change(target.atk,-1);target.spa=change(target.spa,-1);
            swap(side,mon,incoming);
            log(side,name+' used Parting Shot · switched to '+incoming.p.name);continue;
          }
          if(kind==='guard'){mon.protected=true;log(side,name+' guarded');continue;}
          if(kind==='wind'){wind[side]=4;log(side,name+' set Tailwind');continue;}
          if(kind==='room'){room=5;log(side,name+' set Trick Room');continue;}
          if(kind==='redirect'){mon.redirect=true;log(side,name+' redirected');continue;}
          if(kind==='help'){for(const partner of active[side])if(partner!==mon)partner.help=1.5;log(side,name+' helped');continue;}
          if(kind==='wait'){log(side,name+' had no modeled move');continue;}
          const enemies=active[1-side].filter(t=>t.hp>0);
          if(!enemies.length)break;
          const targets=move.spread||move.id==='dragondarts'?enemies:[enemies.find(t=>t.redirect)||(target.hp>0?target:enemies[0])];
          const partner=move.ally&&active[side].find(t=>t!==mon&&t.hp>0);
          if(partner)targets.push(partner);
          let dealt=0,connected=false;
          for(const t of targets){
            const defending=t===partner?side:1-side;
            const prefix=name+' · '+move.label+' → '+t.p.name;
            if(move.spread&&wide[defending]){log(side,prefix+' blocked by Wide Guard');continue;}
            if((move.priority>0||(move.id==='grassyglide'&&terrain==='Grass'))&&
              ((terrain==='Psychic'&&grounded(t.p))||enemies.some(x=>x.p.trait==='armortail'))){log(side,prefix+' priority blocked');continue;}
            if(t.protected){log(side,prefix+' guarded');continue;}
            const assured=mon.p.trait==='noguard'||t.p.trait==='noguard'||(move.id==='blizzard'&&weather==='snow');
            if(!assured&&random()>move.accuracy){log(side,prefix+' missed');continue;}
            const hit=rolls(side,mon,t,move,targets.length>1,mon.help>1,defending);
            let amount=hit.lists.reduce((n,list)=>n+list[Math.floor(random()*list.length)],0)/t.p.hp;
            if(amount>0)connected=true;
            if(t.decoy){dealt+=Math.round(Math.min(amount,t.decoy)*t.p.hp);t.decoy=Math.max(0,t.decoy-amount);log(side,prefix+' hit Substitute');continue;}
            if(hit.hits===1&&amount>=1&&t.hp===1&&((t.p.held==='focussash'&&!t.used)||t.p.trait==='sturdy')){
              amount=1-1/t.p.hp;t.used=true;log(side,t.p.name+' endured the hit');
            }
            const removed=Math.min(t.hp,amount);
            dealt+=Math.round(removed*t.p.hp);
            t.hp=Math.max(0,Math.round((t.hp-amount)*t.p.hp)/t.p.hp);
            if(t.hp>0&&t.hp<=.5&&t.p.held==='sitrusberry'&&!t.used){t.hp+=Math.floor(t.p.hp/4)/t.p.hp;t.used=true;log(defending,t.p.name+' ate Sitrus Berry');}
            if(amount>0&&move.id==='fakeout'&&!['innerfocus','shielddust'].includes(t.p.trait)&&t.p.held!=='covertcloak')t.skip=true;
            if(amount>0&&!['clearbody','whitesmoke','shielddust'].includes(t.p.trait)&&
              !['covertcloak','clearamulet'].includes(t.p.held)){
              const drop=t.p.trait==='contrary'?1:-1;
              if(['icywind','electroweb','bulldoze'].includes(move.id))t.swift=change(t.swift,drop);
              if(['snarl','strugglebug'].includes(move.id))t.spa=change(t.spa,drop);
              if(move.id==='breakingswipe')t.atk=change(t.atk,drop);
            }
            log(side,prefix+' · −'+Math.round(removed*100)+'%'+(t.hp<=0?' · out':''));
          }
          if(connected){
            if(move.recoil&&!['rockhead','magicguard'].includes(mon.p.trait))
              mon.hp=Math.max(0,mon.hp-Math.max(1,Math.round(dealt*move.recoil[0]/move.recoil[1]))/mon.p.hp);
            if(mon.p.held==='lifeorb'&&mon.p.trait!=='magicguard')
              mon.hp=Math.max(0,mon.hp-Math.floor(mon.p.hp/10)/mon.p.hp);
            if(['dracometeor','overheat','leafstorm','makeitrain'].includes(move.id))
              mon.spa=change(mon.spa,(move.id==='makeitrain'?1:2)*(mon.p.trait==='contrary'?1:-1));
          }
          if(['explosion','selfdestruct','mistyexplosion'].includes(move.id))mon.hp=0;
          if(connected&&mon.hp>0&&pivots.has(move.id)&&squads[1-side].some(t=>t.hp>0)){
            const incoming=bestReserve(side,active);
            if(incoming){swap(side,mon,incoming);log(side,name+' pivoted to '+incoming.p.name);}
          }
        }
        for(const row of active)for(const m of row){
          if(m.taunt)m.taunt--;
          if(m.burn&&m.p.trait!=='magicguard')m.hp=Math.max(0,m.hp-Math.floor(m.p.hp/16)/m.p.hp);
          if(m.hp>0)m.hp=Math.min(1,m.hp+Math.floor(m.p.hp/16)/m.p.hp*((m.p.held==='leftovers'?1:0)+(terrain==='Grass'&&grounded(m.p)?1:0)));
        }
        for(const i of [0,1]){
          wind[i]=Math.max(0,wind[i]-1);
          for(const k of ['atk','spa'])screens[i][k]=Math.max(0,screens[i][k]-1);
        }
        room=Math.max(0,room-1);
        if(!trial)result.trace.push({turn,notes,remaining:squads.map(s=>s.filter(m=>m.hp>0).length)});
      }
      const alive=squads.map(s=>s.some(m=>m.hp>0));
      if(alive[0]===alive[1])result.draws++;
      else if(alive[0])result.wins++;
      else result.losses++;
    }
    return result;
  }
  function tryLead(report,plan,index,opponent,reverse=false,options={}){
    const four=order(plan,index);
    if(reverse)[four[2],four[3]]=[four[3],four[2]];
    const {wins,losses,draws}=simulate(report,four,opponent,100,182,options);
    return {lead:four.slice(0,2),index,wins,losses,draws};
  }
  return {member,strongest,parse,analyze,order,simulate,tryLead,damage,compare,optimize,effectiveSpeed,trainForecast};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createMatchups;
