'use strict';
// A single pre-turn feature extractor for public imports, offline logs and matchups.
function createPolicy65(E,ref,info){
  const key=E.key;
  const mode=id=>{
    if(id==='switch')return 'reserve';
    const target=info[id]?.[1];
    return ({self:'self',allAdjacentFoes:'foes',allAdjacent:'all',all:'field',allySide:'team',
      allies:'team',allyTeam:'team',foeSide:'theirteam',adjacentAlly:'ally',
      adjacentAllyOrSelf:'self',randomNormal:'random',scripted:'random'})[target]||'one';
  };
  const names={self:'Self',foes:'Both foes',all:'All adjacent',field:'Whole field',team:'Own side',
    theirteam:'Opposing side',ally:'Partner',reserve:'Reserve',random:'Variable target',unknown:'Unclear target'};
  const name=id=>id==='switch'?'Switch':info[id]?.[0]||id;
  function context(turn,slot){
    const board=turn.start,m=board[slot],other=slot[1]==='1'?'p2':'p1';
    const l=board[other+'a'],r=board[other+'b'],partner=board[slot.slice(0,2)+(slot[2]==='a'?'b':'a')];
    return {mon:key(m.name),opening:turn.n===1,hp:m.hp,low:m.hp<=.5,previous:m.previous,
      bench:!!m.bench,fresh:!!m.fresh,last:m.last||'',seen:m.seen||[],ally:key(partner?.name),
      left:key(l?.name),right:key(r?.name),hpL:l?.hp||0,hpR:r?.hp||0,
      guardL:l?.previous===1,guardR:r?.previous===1};
  }
  function features(c,id){
    const [type,category]=ref.moves[id]||[];
    function values(s,hp,guard){
      const effect=category==='Status'?1:E.mult(type,s)??1;
      const species=E.species(s),stats=ref.stats[species?.[0]];
      const danger=Math.max(0,...(species?.[1]||[]).map(t=>E.mult(t,c.mon)??1));
      const bulk=stats?((stats[0]+75)*(stats[category==='Physical'?2:4]+20)):17500;
      return [1-hp,+(effect>1),+(effect===0),+(effect<1),+!!guard,+(danger>1),Math.min(3,17500/bulk),+(hp<=.3)];
    }
    const a=values(c.left,c.hpL,c.guardL),b=values(c.right,c.hpR,c.guardR);
    return a.map((v,i)=>Math.round((v-b[i])*1000)/1000);
  }
  function examples(game){
    const rows=[];
    for(const t of game.turns)for(const action of t.actions){
      if(action.type<0)continue;
      const c=context(t,action.id),id=action.type===3?'switch':key(action.move);
      if(!c.mon||(!Object.hasOwn(info,id)&&id!=='switch'))continue;
      let target=mode(id);
      if(target==='one'){
        const slot=action.slot;
        target=!slot?'unknown':slot[1]===action.id[1]?(slot===action.id?'self':'ally'):slot[2];
      }
      const x=['a','b'].includes(target)&&c.left&&c.right?features(c,id):[];
      rows.push([c,id,target,action.type,x]);
    }
    return rows;
  }
  function targetPrediction(model,c,id){
    const tag=mode(id);
    if(tag!=='one')return {target:tag,targetProb:1};
    if(!c.left||!c.right)return {target:c.left?'a':c.right?'b':'unknown',targetProb:1};
    const b=model.targetBias||{};
    const prior=foe=>.85*(b[foe]||0)+.65*(b[id+':'+foe]||0);
    const z=features(c,id).reduce((s,v,i)=>s+v*(model.weights[i]||0),0)+prior(c.left)-prior(c.right);
    return {target:z>=0?'a':'b',targetProb:1/(1+Math.exp(-Math.abs(z)))};
  }
  function predict(model,c,set){
    const groups=['m:'+c.mon,'f:'+c.mon+':'+(+c.fresh)+(+c.opening),
      'h:'+c.mon+':'+(+c.low)+(+c.bench),'p:'+c.mon+':'+c.last,
      'v:'+c.mon+':'+c.left,'v:'+c.mon+':'+c.right,'a:'+c.mon+':'+c.ally].map(k=>model.counts[k]);
    const base=groups[0]||{};
    const total=Object.values(base).reduce((s,v)=>s+v,0);
    const supplied=set?.length?new Set(set.map(key)):null;
    const legal=(id)=>id==='switch'?c.bench:!!info[id]&&(!supplied||supplied.has(id))&&
      (c.fresh||!['fakeout','firstimpression'].includes(id))&&(mode(id)!=='ally'||c.ally)&&
      (c.seen.length<4||c.seen.includes(id));
    const moves=Object.keys(base).filter(legal).map(id=>({id,value:base[id]}));
    if(!moves.length)return {total,moves:[]};
    function normalize(){
      const z=moves.reduce((s,m)=>s+m.value,0);
      for(const m of moves)m.value/=z;
    }
    normalize();
    for(const [i,k] of [[4,55],[5,55],[6,55],[2,50],[1,14],[3,12]]){
      const group=groups[i];
      if(!group)continue;
      for(const m of moves)m.value=k*m.value+(group[m.id]||0);
      normalize();
    }
    for(const m of moves){
      if(!supplied&&c.seen.includes(m.id))m.value*=1.33;
      if(c.previous===1&&['protect','detect','spikyshield','banefulbunker'].includes(m.id))m.value*=.22;
    }
    normalize();
    moves.sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id));
    return {total,moves:moves.map(m=>({...m,...targetPrediction(model,c,m.id)}))};
  }
  return {context,mode,examples,predict,targetPrediction,features,name,names};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createPolicy65;
