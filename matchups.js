'use strict';
// An original statistical practice model. No simulator runtime or remote service.
function createMatchups(E,reference){
  const key=E.key;
  const support=new Set(['tailwind','trickroom','protect','detect','followme','ragepowder','helpinghand',
    'calmmind','nastyplot','swordsdance','haze','wideguard','auroraveil','reflect','lightscreen',
    'encore','partingshot','raindance','sunnyday','snowscape','sandstorm','substitute']);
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
        if(support.has(id))tools.push(id);
        else skipped.push(label);
        continue;
      }
      if(!power)estimated.push(label);
      if(type==='Normal'&&['pixilate','aerilate','refrigerate','galvanize'].includes(trait)){
        type={pixilate:'Fairy',aerilate:'Flying',refrigerate:'Ice',galvanize:'Electric'}[trait];power*=1.2;
      }
      if(trait==='liquidvoice'&&['hypervoice','round','echoedvoice'].includes(id))type='Water';
      moves.push({id,label,type,physical:category==='Physical',power:power||65,accuracy:accuracy/100,priority,spread});
    }
    const ids=moves.map(m=>m.id);
    const stone=E.rules.megas[held];
    const evolved=!mega&&stone&&E.species(stone[0])?.[2]===form[2]?member(m,stone):null;
    return {name,item,ability,nature,held,trait,evolved,form:form[0],types:form[1],hp:hp+75+sp('hp'),
      atk:stat(atk,'atk',0)*(held==='choiceband'?1.5:1)*(['hugepower','purepower'].includes(trait)?2:1),
      def:stat(def,'def',1),spa:stat(spa,'spa',3)*(held==='choicespecs'?1.5:1),
      spd:stat(spd,'spd',4)*(held==='assaultvest'?1.5:1),speed:stat(spe,'spe',2)*(held==='choicescarf'?1.5:1),
      moves,tools,skipped,estimated,control:tools.includes('tailwind')||tools.includes('trickroom')||ids.some(i=>['icywind','electroweb'].includes(i)),
      fake:ids.includes('fakeout'),guard:tools.includes('protect')||tools.includes('detect'),
      redirect:tools.includes('followme')||tools.includes('ragepowder')};
  }
  function strike(a,b,move){
    const immune=immunity[b.trait]===move.type&&!['moldbreaker','teravolt','turboblaze'].includes(a.trait);
    const mult=immune?0:E.mult(move.type,b.form);
    const ratio=move.physical?a.atk/b.def:a.spa/b.spd;
    const same=a.types.includes(move.type)?(a.trait==='adaptability'?2:1.5):1;
    // Normalized pressure as a share of the defender's modeled durability.
    const bonus=(a.held==='lifeorb'?1.3:1)*(a.trait==='technician'&&move.power<=60?1.5:1)*
      (a.trait==='dragonsmaw'&&move.type==='Dragon'?1.5:1)*(a.trait==='transistor'&&move.type==='Electric'?1.3:1);
    const impact=(.44*move.power*ratio+2)*same*mult*bonus/b.hp;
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
  function analyze(left,right){
    validate(left);validate(right);
    const a=left.map(m=>member(m)),b=right.map(m=>member(m));
    const matrix=a.map(u=>b.map(v=>strongest(u,v)));
    const threats=b.map(v=>a.map(u=>strongest(v,u)));
    return {a,b,matrix,threats,plans:plans(a,b,matrix,threats),rivals:plans(b,a,threats,matrix)};
  }
  function order(plan,i){
    const {lead}=plan.pairs[i];
    return lead.concat((plan.reserve||plan.four).filter(n=>!lead.includes(n)));
  }
  function simulate(report,left,right,count,seed=182){
    if(!Number.isInteger(count)||count<1||count>1000)throw Error('Trial count must be between 1 and 1000.');
    for(const side of [left,right])if(side.length!==4||new Set(side).size!==4||side.some(i=>!Number.isInteger(i)||i<0||i>5))throw Error('Select four distinct slots.');
    let state=seed>>>0;
    const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
    const result={wins:0,losses:0,draws:0,trace:[],turns:0,seed};
    const parties=[left.map(i=>report.a[i]),right.map(i=>report.b[i])];
    const table=new Map();
    const stage=x=>x>=0?(2+x)/2:2/(2-x);
    const change=(x,n)=>Math.max(-6,Math.min(6,x+n));
    const setup={calmmind:'Calm Mind',nastyplot:'Nasty Plot',swordsdance:'Swords Dance'};
    const grounded=p=>!p.types.includes('Flying')&&p.trait!=='levitate';
    const fresh=p=>({p,hp:1,fresh:true,slow:1,lastGuard:false,atk:0,spa:0,spd:0,decoy:0,used:false,encore:0,last:''});
    for(let trial=0;trial<count;trial++){
      const squads=parties.map(row=>row.map(fresh));
      const wind=[0,0],mega=[false,false],screens=[{atk:0,spa:0},{atk:0,spa:0}];
      let room=0,weather='',terrain='',weatherEnd=0,terrainEnd=0;
      function pressure(side,source,target,move){
        const p=source.p,t=target.p;
        if(!table.has(move))table.set(move,new Map());
        const cache=table.get(move);
        if(!cache.has(t))cache.set(t,strike(p,t,move).impact);
        let value=cache.get(t)*stage(move.physical?source.atk:source.spa)/(move.physical?1:stage(target.spd));
        if(screens[1-side][move.physical?'atk':'spa'])value*=2/3;
        if(weather==='rain'||weather==='sun'){
          if(move.type==='Water')value*=weather==='rain'?1.5:.5;
          if(move.type==='Fire')value*=weather==='sun'?1.5:.5;
        }
        if(weather==='snow'&&move.physical&&t.types.includes('Ice'))value/=1.5;
        if(weather==='sand'&&!move.physical&&t.types.includes('Rock'))value/=1.5;
        if(terrain&&terrain!=='Fairy'&&move.type===terrain&&grounded(p))value*=1.3;
        if(terrain==='Grass'&&move.id==='earthquake'&&grounded(t))value*=.5;
        if(terrain==='Fairy'&&move.type==='Dragon'&&grounded(t))value*=.5;
        if(move.id==='waterspout'||move.id==='eruption'||move.id==='dragonenergy')value*=source.hp;
        if(move.id==='lastrespects')value*=50*(1+squads[side].filter(x=>x.hp<=0).length)/move.power;
        if(t.trait==='multiscale'&&target.hp===1)value*=.5;
        return value;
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
          const ability=mon.p.trait;
          if(weatherByAbility[ability]){weather=weatherByAbility[ability];weatherEnd=turn+4;log(side,'Weather · '+weather);}
          if(terrainByAbility[ability]){terrain=terrainByAbility[ability];terrainEnd=turn+4;log(side,terrain+' terrain');}
          if(ability==='intimidate'){
            for(const t of active[1-side])if(!['clearbody','innerfocus','owntempo','oblivious'].includes(t.p.trait))
              t.atk=change(t.atk,t.p.trait==='defiant'?1:-1);
            log(side,mon.p.name+' used Intimidate');
          }
        }
        const arrivals=active.flatMap((row,side)=>row.filter(m=>m.fresh).map(m=>({side,m})));
        for(const {side,m} of arrivals.sort((a,b)=>b.m.p.speed-a.m.p.speed))enter(side,m);
        for(const side of [0,1]){
          const activeMega=active[side].find(m=>m.p.evolved);
          if(!mega[side]&&activeMega){
            mega[side]=true;const prior=activeMega.p.trait;
            activeMega.p=activeMega.p.evolved;log(side,activeMega.p.form+' entered its Mega form');
            if(prior!==activeMega.p.trait)enter(side,activeMega);
          }
        }
        for(const side of [0,1]){
          const enemies=active[1-side];
          for(const mon of active[side]){
            const p=mon.p;
            mon.protected=false;mon.redirect=false;mon.skip=false;mon.help=1;
            const speed=p.speed*mon.slow*(wind[side]?2:1)*(weatherSpeed[p.trait]===weather?2:1);
            let best={score:0,kind:'wait',priority:0};
            const option=(kind,priority,score,extras={})=>{
              if(mon.encore&&(extras.move?.id||kind)!==mon.last)return;
              const jitter=score*(.82+.36*random());
              if(jitter>best.score)best={score:jitter,kind,priority,...extras};
            };
            for(const move of p.moves){
              if(move.id==='fakeout'&&!mon.fresh)continue;
              for(const target of enemies){
                const expected=pressure(side,mon,target,move)*move.accuracy;
                if(expected<=0)continue;
                let score=Math.min(expected,target.hp)+.25*(expected>=target.hp);
                if(move.id==='fakeout')score+=.54;
                if(move.spread&&enemies.length>1)score+=.22;
                option('attack',move.id==='grassyglide'&&terrain==='Grass'?1:move.priority,score,{target,move});
              }
            }
            if(p.guard&&!mon.lastGuard&&mon.hp<.48&&active[side].length===2&&random()<.34)option('guard',4,1.8);
            if(p.tools.includes('tailwind')&&!wind[side]&&!room&&enemies.some(t=>t.p.speed>=speed))option('wind',0,.76);
            if(p.tools.includes('trickroom')&&!room&&active[side].some(m=>enemies.some(t=>t.p.speed>m.p.speed)))option('room',-7,.63);
            if(p.redirect&&active[side].length===2&&random()<.42)option('redirect',2,.74);
            if(p.tools.includes('helpinghand')&&active[side].length===2)option('help',5,.28);
            for(const tool of p.tools){
              if(setup[tool]&&mon.hp>.55&&(tool==='swordsdance'?mon.atk:mon.spa)<1)option(tool,0,.49);
              if(tool==='haze'&&enemies.some(t=>t.spa>0||t.atk>0||t.spd>0))option(tool,0,.95);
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
            actions.push({...best,side,mon,rank:(room?-speed:speed)+random()*.01});
          }
        }
        actions.sort((a,b)=>b.priority-a.priority||b.rank-a.rank);
        for(const {side,mon,kind,target,move} of actions){
          if(mon.hp<=0||mon.skip)continue;
          const name=mon.p.name;
          mon.lastGuard=kind==='guard'||kind==='wideguard';
          if(mon.encore)mon.encore--;
          if(kind!=='wait')mon.last=move?.id||kind;
          if(setup[kind]){
            if(kind==='swordsdance')mon.atk=change(mon.atk,2);
            else mon.spa=change(mon.spa,kind==='calmmind'?1:2);
            if(kind==='calmmind')mon.spd=change(mon.spd,1);
            log(side,name+' used '+setup[kind]);continue;
          }
          if(kind==='haze'){
            for(const t of active.flat()){t.atk=t.spa=t.spd=0;t.slow=1;}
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
            const team=squads[side],incoming=team.find(x=>x.hp>0&&!active[side].includes(x));
            if(!incoming)continue;
            target.atk=change(target.atk,-1);target.spa=change(target.spa,-1);
            team.splice(team.indexOf(mon),1);
            team.push({...fresh(mon.p),hp:mon.hp,used:mon.used});
            active[side][active[side].indexOf(mon)]=incoming;
            enter(side,incoming);mon.hp=0;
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
          const targets=move.spread?enemies:[enemies.find(t=>t.redirect)||(target.hp>0?target:enemies[0])];
          for(const t of targets){
            const prefix=name+' · '+move.label+' → '+t.p.name;
            if(move.spread&&wide[1-side]){log(side,prefix+' blocked by Wide Guard');continue;}
            if((move.priority>0||(move.id==='grassyglide'&&terrain==='Grass'))&&
              ((terrain==='Psychic'&&grounded(t.p))||enemies.some(x=>x.p.trait==='armortail'))){log(side,prefix+' priority blocked');continue;}
            if(t.protected){log(side,prefix+' guarded');continue;}
            const assured=mon.p.trait==='noguard'||t.p.trait==='noguard'||(move.id==='blizzard'&&weather==='snow');
            if(!assured&&random()>move.accuracy){log(side,prefix+' missed');continue;}
            let amount=pressure(side,mon,t,move)*(.85+.15*random())*mon.help*(targets.length>1?.75:1);
            if(t.decoy){t.decoy=Math.max(0,t.decoy-amount);log(side,prefix+' hit Substitute');continue;}
            if(amount>=1&&t.hp===1&&((t.p.held==='focussash'&&!t.used)||t.p.trait==='sturdy')){
              amount=1-1/t.p.hp;t.used=true;log(side,t.p.name+' endured the hit');
            }
            const removed=Math.min(t.hp,amount);
            t.hp=Math.max(0,t.hp-amount);
            if(t.hp>0&&t.hp<=.5&&t.p.held==='sitrusberry'&&!t.used){t.hp+=.25;t.used=true;log(1-side,t.p.name+' ate Sitrus Berry');}
            if(amount>0&&move.id==='fakeout'&&t.p.trait!=='innerfocus')t.skip=true;
            if(amount>0&&['icywind','electroweb'].includes(move.id))t.slow=Math.max(.4,t.slow*.67);
            log(side,prefix+' · −'+Math.round(removed*100)+'%'+(t.hp<=0?' · out':''));
          }
        }
        for(const row of active)for(const m of row){
          m.fresh=false;
          if(m.hp>0)m.hp=Math.min(1,m.hp+(m.p.held==='leftovers'?1/16:0)+(terrain==='Grass'&&grounded(m.p)?1/16:0));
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
  function tryLead(report,plan,index,opponent,reverse=false){
    const four=order(plan,index);
    if(reverse)[four[2],four[3]]=[four[3],four[2]];
    const {wins,losses,draws}=simulate(report,four,opponent,100,182);
    return {lead:four.slice(0,2),index,wins,losses,draws};
  }
  return {member,strongest,parse,analyze,order,simulate,tryLead};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createMatchups;
