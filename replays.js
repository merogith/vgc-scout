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
    let turn,acted,voluntary=false,actors={};
    const slot=s=>/^p[12][ab](?::|$)/.test(s)?s.slice(0,3):'';
    for(const line of log.split(/\r?\n/)){
      if(line[0]!=='|')continue;
      const [,kind,a='',b='',c='',...rest]=line.split('|');
      const id=slot(a),side=Number(id[1])-1,mon=active[id];
      if(kind==='gametype'&&a!=='doubles')throw Error('Choose a doubles replay.');
      if(kind==='tier')game.tier=a.slice(0,70);
      if(kind==='player'&&/^p[12]$/.test(a)&&b)players[a]=b;
      if(kind==='turn'){
        if(+a!==game.turns.length+1||game.turns.length>=250)throw Error('Use a complete sequence starting at turn 1, up to 250 turns.');
        if(!turn&&Object.keys(active).length!==4)throw Error('Include both opening pairs in the doubles log.');
        turn={n:+a,start:{},actions:[],faints:[],events:[]};acted=new Set();voluntary=true;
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
        if(!memory.has(who))memory.set(who,new Set());
        active[id]={name,hp:hp(c),previous:-1,last:'',fresh:true,seen:memory.get(who)};
      }
      if(!mon)continue;
      if(kind==='-damage'||kind==='-heal')mon.hp=hp(b);
      if(kind==='-sethp'){
        mon.hp=hp(b);
        if(active[slot(c)]&&rest[0])active[slot(c)].hp=hp(rest[0]);
      }
      if(kind==='faint'){
        if(turn){turn.faints.push(mon.name);turn.events.push({id,detail:mon.name+' fainted'});}
        lost[side]++;delete active[id];continue;
      }
      if(!turn)continue;
      if(kind==='-mega')turn.events.push({id,detail:mon.name+' used Mega Evolution'});
      if(kind==='move'||kind==='cant')voluntary=false;
      const actor=actors[id];
      if(kind==='move'&&!acted.has(actor)&&turn.start[actor]&&!rest.some(x=>x.startsWith('[from]'))){
        const move=key(b),entry=reference.moves[move];
        const type=shields.has(move)?1:!Array.isArray(entry)?-1:entry[1]==='Status'?2:0;
        const t=slot(c);
        turn.actions.push({id:actor,type,slot:t,move:b.slice(0,50),target:t&&t!==id?active[t]?.name||'':''});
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
