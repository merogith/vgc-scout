'use strict';
// An original statistical practice model. No simulator runtime or remote service.
function createMatchups(E,reference){
  const key=E.key;
  const support=new Set(['tailwind','trickroom','protect','detect','followme','ragepowder','helpinghand']);
  const pick=(a,k)=>k===0?[[]]:a.flatMap((v,i)=>pick(a.slice(i+1),k-1).map(rest=>[v,...rest]));
  const fours=pick([0,1,2,3,4,5],4);
  function member(m){
    const [name,item,ability,nature,names]=m,form=E.species(name);
    const stats=form&&reference.stats[form[0]];
    if(!stats)throw Error('Missing base stats for '+name);
    const [hp,atk,def,spa,spd,spe]=stats;
    const moves=[],tools=[],skipped=[],estimated=[];
    for(const label of names){
      const id=key(label),entry=reference.moves[id];
      if(!Array.isArray(entry)){skipped.push(label);continue;}
      const [type,category,power,accuracy,priority,spread]=entry;
      if(category==='Status'){
        if(support.has(id))tools.push(id);
        else skipped.push(label);
        continue;
      }
      if(power===0)estimated.push(label);
      moves.push({id,label,type,physical:category==='Physical',power:power||65,accuracy:accuracy/100,priority,spread});
    }
    const ids=moves.map(m=>m.id);
    return {name,item,ability,nature,types:form[1],hp:hp+90,atk:atk+35,def:def+35,spa:spa+35,spd:spd+35,speed:spe+35,
      moves,tools,skipped,estimated,control:tools.includes('tailwind')||tools.includes('trickroom')||ids.some(i=>['icywind','electroweb'].includes(i)),
      fake:ids.includes('fakeout'),guard:tools.includes('protect')||tools.includes('detect'),
      redirect:tools.includes('followme')||tools.includes('ragepowder')};
  }
  function strike(a,b,move){
    const mult=E.mult(move.type,b.name);
    const ratio=move.physical?a.atk/b.def:a.spa/b.spd;
    const same=a.types.includes(move.type)?1.5:1;
    // Normalized pressure as a share of the defender's modeled durability.
    const impact=(.34*move.power*ratio+2)*same*mult/b.hp;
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
  function parse(text,model){
    const s=text.trim().replace(/\r/g,'').replace(/^===.*===\s*/,'');
    const blocks=s.includes('@')||/\n\s*\n|\n- /.test(s)?s.split(/\n\s*\n/):s.split(/[,\n]+/);
    if(blocks.length!==6)throw Error('Enter six species, or six Showdown sets separated by blank lines.');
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
      const moves=lines.filter(l=>l.startsWith('-')).map(l=>l.slice(1).trim());
      if(moves.length>4)throw Error('At most four moves per member.');
      for(const move of moves)if(!Array.isArray(reference.moves[key(move)]))throw Error('Unknown move · '+move);
      if(!moves.length){
        const sample=model.options.get(resolved)?.[0]?.m;
        if(!sample)throw Error('Add moves for '+n+' or broaden the event filter.');
        return sample;
      }
      const ability=lines.find(l=>/^Ability:/i.test(l))?.split(':')[1]?.trim()||'';
      const nature=lines.find(l=>/ Nature$/i.test(l))?.split(' ')[0]||'';
      return [resolved,item||'',ability,nature,moves];
    });
    validate(sets);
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
      let value=0;
      for(let j=0;j<6;j++){
        const options=ids.map(i=>edge(i,j)).sort((a,b)=>b-a);
        value+=options[0]+.28*options[1];
      }
      if(ids.some(i=>team[i].control))value+=.22;
      if(ids.some(i=>team[i].fake))value+=.15;
      if(ids.some(i=>team[i].redirect))value+=.10;
      return value;
    };
    return fours.map(four=>{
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
      return {four,score:grade(four)+.15*pairs[0].score,pairs,weak};
    }).sort((a,b)=>b.score-a.score);
  }
  function analyze(left,right){
    validate(left);validate(right);
    const a=left.map(member),b=right.map(member);
    const matrix=a.map(u=>b.map(v=>strongest(u,v)));
    const threats=b.map(v=>a.map(u=>strongest(v,u)));
    return {a,b,matrix,threats,plans:plans(a,b,matrix,threats),rivals:plans(b,a,threats,matrix)};
  }
  function order(plan,i){
    const {lead}=plan.pairs[i];
    return lead.concat(plan.four.filter(n=>!lead.includes(n)));
  }
  function simulate(report,left,right,count,seed=182){
    if(!Number.isInteger(count)||count<1||count>1000)throw Error('Trial count must be between 1 and 1000.');
    for(const side of [left,right])if(side.length!==4||new Set(side).size!==4||side.some(i=>!Number.isInteger(i)||i<0||i>5))throw Error('Select four distinct slots.');
    let state=seed>>>0;
    const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
    const result={wins:0,losses:0,draws:0,trace:[],turns:0,seed};
    const parties=[left.map(i=>report.a[i]),right.map(i=>report.b[i])];
    for(let trial=0;trial<count;trial++){
      const squads=parties.map(row=>row.map(p=>({p,hp:1,fresh:true,slow:1,lastGuard:false})));
      const wind=[0,0];
      let room=0;
      for(let turn=1;turn<=12;turn++){
        const active=squads.map(team=>team.filter(x=>x.hp>0).slice(0,2));
        if(!active[0].length||!active[1].length)break;
        result.turns++;
        const actions=[],notes=[];
        const log=(side,line)=>{if(trial===0)notes.push((side?'Rival · ':'You · ')+line);};
        for(const side of [0,1]){
          const enemies=active[1-side];
          for(const mon of active[side]){
            const p=mon.p;
            mon.protected=false;mon.redirect=false;mon.skip=false;mon.help=1;
            const speed=p.speed*mon.slow*(wind[side]?2:1);
            let best={score:0,kind:'wait',priority:0};
            const option=(kind,priority,score,extras={})=>{
              const jitter=score*(.82+.36*random());
              if(jitter>best.score)best={score:jitter,kind,priority,...extras};
            };
            for(const move of p.moves){
              if(move.id==='fakeout'&&!mon.fresh)continue;
              for(const target of enemies){
                const hit=strike(p,target.p,move);
                if(hit.impact<=0)continue;
                let score=Math.min(hit.expected,target.hp)+.25*(hit.expected>=target.hp);
                if(move.id==='fakeout')score+=.54;
                if(move.spread&&enemies.length>1)score+=.22;
                option('attack',move.priority,score,{target,move});
              }
            }
            if(p.guard&&!mon.lastGuard&&mon.hp<.48&&active[side].length===2&&random()<.34)option('guard',4,1.8);
            if(p.tools.includes('tailwind')&&!wind[side]&&!room&&enemies.some(t=>t.p.speed>=speed))option('wind',0,.76);
            if(p.tools.includes('trickroom')&&!room&&active[side].some(m=>enemies.some(t=>t.p.speed>m.p.speed)))option('room',-7,.63);
            if(p.redirect&&active[side].length===2&&random()<.42)option('redirect',2,.74);
            if(p.tools.includes('helpinghand')&&active[side].length===2)option('help',5,.28);
            actions.push({...best,side,mon,rank:(room?-speed:speed)+random()*.01});
          }
        }
        actions.sort((a,b)=>b.priority-a.priority||b.rank-a.rank);
        for(const {side,mon,kind,target,move} of actions){
          if(mon.hp<=0||mon.skip)continue;
          const name=mon.p.name;
          mon.lastGuard=kind==='guard';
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
            if(t.protected){log(side,prefix+' guarded');continue;}
            if(random()>move.accuracy){log(side,prefix+' missed');continue;}
            const amount=strike(mon.p,t.p,move).impact*(.84+.16*random())*mon.help*(targets.length>1?.75:1);
            const removed=Math.min(t.hp,amount);
            t.hp=Math.max(0,t.hp-amount);
            if(amount>0&&move.id==='fakeout')t.skip=true;
            if(amount>0&&['icywind','electroweb'].includes(move.id))t.slow=Math.max(.4,t.slow*.67);
            log(side,prefix+' · −'+Math.round(removed*100)+'%'+(t.hp<=0?' · out':''));
          }
        }
        for(const row of active)for(const m of row)m.fresh=false;
        for(const i of [0,1])wind[i]=Math.max(0,wind[i]-1);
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
  function tryLead(report,plan,index,opponent){
    const four=order(plan,index);
    const {wins,losses,draws}=simulate(report,four,opponent,100,182);
    return {lead:four.slice(0,2),index,wins,losses,draws};
  }
  return {member,strongest,parse,analyze,order,simulate,tryLead};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createMatchups;
