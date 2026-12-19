'use strict';
function createReplays(reference){
  const key=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const shields=new Set(['protect','detect','spikyshield','banefulbunker','silktrap','burningbulwark','kingsshield','obstruct']);
  const labels=['Attack','Protect','Support','Switch'];
  function publicId(s){
    return /^(?:https:\/\/replay\.pokemonshowdown\.com\/)?([a-z0-9]+-\d{4,15})(?:\.json|\.log)?\/?$/.exec(s.trim())?.[1]||null;
  }
  function parse(input){
    if(typeof input!=='string'||input.length>1000000)throw Error('Use a log up to 1 million characters.');
    let log=input.trim();
    if(log.startsWith('{')){
      try{log=JSON.parse(log).log;}catch{throw Error('The replay JSON is incomplete.');}
    }
    if(typeof log!=='string')throw Error('The replay needs a log field.');
    const game={turns:[],winner:'',tier:'Doubles',seen:[[],[]]},players={},active={},lost=[0,0],memory=new Map();
    const hp=s=>{const [a,b]=String(s).split(' ')[0].split('/').map(Number);return a===0?0:b>0?Math.min(1,Math.max(0,a/b)):1;};
    let turn,acted,voluntary=false,actors={},lastMove;
    const reserves={p1:new Map(),p2:new Map()},forms=new Map();
    const field={terrain:'',weather:'',tailwind:{p1:false,p2:false},room:false};
    const slot=s=>/^p[12][ab](?::|$)/.test(s)?s.slice(0,3):'';
    for(const line of log.split(/\r?\n/)){
      if(line[0]!=='|')continue;
      const [,kind,a='',b='',c='',...rest]=line.split('|');
      const id=slot(a),side=Number(id[1])-1,mon=active[id];
      if(kind==='gametype'&&a!=='doubles')throw Error('Choose a doubles replay.');
      if(kind==='tier')game.tier=a.slice(0,70);
      if(kind==='player'&&/^p[12]$/.test(a)&&b)players[a]=b;
      if(kind==='-weather'&&a)field.weather=({sunnyday:'sun',raindance:'rain',sandstorm:'sand',snow:'snow'})[key(a)]||'';
      if(kind==='-fieldstart'||kind==='-fieldend'){
        const k=key(a.replace(/^move: /,''));
        const terrain=({grassyterrain:'Grass',psychicterrain:'Psychic',electricterrain:'Electric',mistyterrain:'Fairy'})[k];
        if(terrain)field.terrain=kind==='-fieldstart'?terrain:'';
        if(k==='trickroom')field.room=kind==='-fieldstart';
      }
      if((kind==='-sidestart'||kind==='-sideend')&&/^p[12]/.test(a)&&/Tailwind$/.test(b))
        field.tailwind[a.slice(0,2)]=kind==='-sidestart';
      if(kind==='turn'){
        if(+a!==game.turns.length+1||game.turns.length>=250)throw Error('Use a complete sequence starting at turn 1, up to 250 turns.');
        if(!turn&&Object.keys(active).length!==4)throw Error('Include both opening pairs in the doubles log.');
        turn={n:+a,start:{},actions:[],faints:[],events:[],outcomes:[],
          field:{...field,tailwind:{...field.tailwind}},lost:{p1:lost[0],p2:lost[1]},
          reserves:{p1:[...reserves.p1.values()],p2:[...reserves.p2.values()]}};
        acted=new Set();voluntary=true;lastMove=null;
        for(const [k,v] of Object.entries(active)){
          actors[k]=k;
          turn.start[k]={...v,seen:[...v.seen],bench:lost[+k[1]-1]<2};
          v.previous=-1;v.last='';v.fresh=false;
        }
        game.turns.push(turn);
      }
      if(kind==='win')game.winner=['p1','p2'].find(k=>players[k]===a)||(!players.p1&&/^p[12]$/.test(a)?a:'');
      if(kind==='tie')game.winner='tie';
      if(!id)continue;
      if(turn&&lastMove){
        if(kind==='-immune'&&id[1]!==lastMove.id[1]&&lastMove.slot===id)
          turn.outcomes.push({kind:'immune',action:lastMove,on:mon?.name});
        if(kind==='-fail'&&id===lastMove.id)
          turn.outcomes.push({kind:'failed',action:lastMove});
        if(['-block','-activate'].includes(kind)&&/Protect|Detect|Spiky Shield|Baneful Bunker/.test(b)&&id[1]!==lastMove.id[1])
          turn.outcomes.push({kind:'guard',action:lastMove,on:mon?.name});
      }
      if(kind==='swap'&&mon){
        const other=/^[01]$/.test(b)?id.slice(0,2)+(b==='0'?'a':'b'):slot(b);
        if(other&&other[1]===id[1]&&active[other]&&other!==id){
          [active[id],active[other]]=[active[other],mon];
          [actors[id],actors[other]]=[actors[other],actors[id]];
          if(turn)turn.events.push({id,detail:mon.name+' swapped positions with '+active[id].name});
        }
        continue;
      }
      if(['switch','drag','replace'].includes(kind)){
        const form=b.split(',')[0].trim().slice(0,48);
        const base=form.replace(/-Mega(?:-[XYZ])?$/i,'');
        const name=game.seen[side].includes(base)?base:form;
        if(!name)continue;
        if(!game.seen[side].includes(name))game.seen[side].push(name);
        if(turn){
          if(kind==='switch'&&voluntary&&mon&&!acted.has(id)&&turn.start[id]&&!rest.some(x=>x.startsWith('[from]'))){
            turn.actions.push({id,type:3,move:'Switch to '+name,target:''});acted.add(id);
          }else turn.events.push({id,detail:name+(kind==='replace'?' revealed':' entered')});
        }
        const who=id[1]+'|'+key(name);
        const bench=reserves[id.slice(0,2)];
        if(mon&&kind!=='replace'&&mon.hp>0&&bench.size<6)
          bench.set(key(mon.name),{name:mon.name,hp:mon.hp,mega:mon.mega});
        bench.delete(key(name));
        if(!memory.has(who))memory.set(who,new Set());
        active[id]={name,hp:hp(c),previous:-1,last:'',fresh:true,seen:memory.get(who)};
        if(forms.has(who))active[id].mega=forms.get(who);
        continue;
      }
      if(!mon)continue;
      if(kind==='-damage'||kind==='-heal'){
        mon.hp=hp(b);
        const cause=lastMove&&reference.moves[key(lastMove.move)];
        if(kind==='-damage'&&!mon.hp&&!c&&lastMove&&lastMove.id[1]!==id[1]&&
           (lastMove.slot===id||cause?.[5]))mon.finisher=lastMove.move;
        else delete mon.finisher;
      }
      if(kind==='-sethp'){
        mon.hp=hp(b);
        if(active[slot(c)]&&rest[0])active[slot(c)].hp=hp(rest[0]);
      }
      if(kind==='faint'){
        if(turn){
          turn.faints.push(mon.name);turn.events.push({id,detail:mon.name+' fainted'});
          const actor=actors[id];
          if(turn.start[actor]?.name===mon.name){
            const move=turn.actions.find(a=>a.id===actor);
            if(!acted.has(actor))turn.outcomes.push({kind:'before',action:{id:actor,move:''},hit:mon.finisher});
            else if(move&&move.type!==3)turn.outcomes.push({kind:'trade',action:move,hit:mon.finisher});
          }
        }
        lost[side]++;delete active[id];continue;
      }
      if(!turn)continue;
      if(kind==='-mega'||kind==='detailschange'){
        const form=b.split(',')[0];
        if(kind==='-mega')turn.events.push({id,detail:mon.name+' used Mega Evolution'});
        if(/-Mega(?:-[XYZ])?$/.test(form)||kind==='-mega'){
          mon.mega=/-Mega(?:-[XYZ])?$/.test(form)?form:mon.mega||mon.name+'-Mega';
          forms.set(id[1]+'|'+key(mon.name),mon.mega);
        }
      }
      if(kind==='cant'){acted.add(actors[id]);lastMove=null;}
      if(kind==='move')lastMove=null;
      if(kind==='move'||kind==='cant')voluntary=false;
      const actor=actors[id];
      if(kind==='move'&&!acted.has(actor)&&turn.start[actor]&&!rest.some(x=>x.startsWith('[from]'))){
        const move=key(b),entry=reference.moves[move];
        const type=shields.has(move)?1:!Array.isArray(entry)?-1:entry[1]==='Status'?2:0;
        const t=slot(c);
        turn.actions.push({id:actor,type,slot:t,move:b.slice(0,50),target:t&&t!==id?active[t]?.name||'':''});
        lastMove=turn.actions.at(-1);
        acted.add(actor);mon.previous=type;mon.last=move;if(type>=0)mon.seen.add(move);
      }
    }
    if(!game.turns.some(t=>t.actions.length))throw Error('Paste a Showdown doubles log with opening switches, turns and moves.');
    return game;
  }
  function row(mon,n,type){
    return [key(mon.name),+(n===1),+(mon.hp<=.5),mon.previous,+mon.bench,type];
  }
  function rows(game){
    return game.turns.flatMap(t=>t.actions.filter(a=>a.type>=0).map(a=>row(t.start[a.id],t.n,a.type)));
  }
  function predict(model,mon,n){
    const [name,first,low,previous,bench]=row(mon,n,0);
    const total=x=>x.reduce((s,v)=>s+v,0);
    let p=model.total.map(x=>x/total(model.total));
    for(const [tag,k] of [['state:'+first+low+bench,30],['previous:'+previous,120],['mon:'+name,12],['opening:'+name+':'+first,10]]){
      const counts=model.groups[tag];
      if(counts)p=p.map((v,i)=>(counts[i]+k*v)/(k+total(counts)));
    }
    if(!bench)p[3]=0;
    const z=total(p);
    return z?p.map(v=>v/z):[1,0,0,0];
  }
  return {parse,rows,predict,publicId,labels};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createReplays;
