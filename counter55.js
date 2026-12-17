'use strict';
// Same feature order and shrinkage as model55.py. Historical rows come from
// the offline snapshot. Names or pastes entered by the user never leave the tab.
function createCounters(E){
  const prior=[85,55,45,80,16,40,12,8,85];
  const board=mons=>{
    const members=mons.map(([name,item,ability,nature,moves])=>[E.key(name),E.key(item),E.key(ability),E.key(nature),...moves.map(E.key).sort()])
      .sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
    const species=members.map(m=>m[0]),sets=members.map(m=>m.join('/'));
    return [species,members.map(m=>m[0]+'@'+m[1]),members.map(m=>m[0]+'~'+m[3]),
      members.flatMap(m=>m.slice(4).map(x=>m[0]+'/'+x)),sets,
      species.flatMap((s,i)=>species.slice(i+1).map(t=>s+'+'+t)),[species.join('|')],[sets.join('|')]];
  };
  function features(events){
    const history=prior.map(()=>new Map());
    const learn=(i,key,sign)=>{
      let cell=history[i].get(key);
      if(!cell){cell=[0,0];history[i].set(key,cell);}
      cell[0]+=sign;cell[1]++;
    };
    function observe(a,b,sign){
      a.forEach((g,i)=>g.forEach(k=>learn(i,k,sign)));
      for(const x of a[0])for(const y of b[0])if(x!==y)learn(8,x+'>'+y,sign);
    }
    for(const e of events){
      const teams=e.sheets.map(s=>board(s.mons));
      for(const [w,l] of e.matches){
        observe(teams[w],teams[l],1);
        observe(teams[l],teams[w],-1);
      }
    }
    function value(i,k){
      const c=history[i].get(k);
      return c?c[0]/(prior[i]+c[1]):0;
    }
    return (one,two)=>{
      const a=board(one),b=board(two);
      const scores=team=>team.map((g,i)=>g.reduce((s,k)=>s+value(i,k),0));
      const other=scores(b),diff=scores(a).map((v,i)=>v-other[i]);
      let counter=0;
      for(const x of a[0])for(const y of b[0])if(x!==y)counter+=value(8,x+'>'+y);
      return diff.concat(counter);
    };
  }
  function model(selected,before,trained,base){
    const past=selected.filter(e=>e.date.slice(0,10)<before&&E.regulation(e)!=='conflict');
    const latest=past.reduce((s,e)=>e.date.slice(0,10)>s?e.date.slice(0,10):s,'');
    const fit=trained.models.find(m=>m.through===latest&&m.pairs===base.count);
    // Filtered subsets retain a locally trained model. The first few days
    // have too little history to estimate the counter coefficients reliably.
    if(!fit||base.count<500||fit.weights.length!==prior.length)return base;
    const transform=features(past);
    function predict(a,b){
      const z=transform(a,b).reduce((s,x,i)=>s+x*fit.weights[i],0);
      const p=1/(1+Math.exp(-Math.max(-12,Math.min(12,z))));
      return .5*p+.5*base.predict(a,b);
    }
    return {...base,predict,through:fit.through,databricks:fit.databricks,counters:true};
  }
  function enhance(selected,before,trained,base){
    if(!base.counters)return base;
    const fit=trained.models.find(m=>m.through===base.through&&m.pairs===base.count);
    if(!fit||fit.weights.length!==8)return base;
    const history=fit.weights.map(()=>new Map());
    for(const e of selected){
      if(e.date.slice(0,10)>=before||E.regulation(e)==='conflict')continue;
      for(const s of e.sheets)board(s.mons).forEach((items,i)=>{
        const h=history[i];
        for(const v of items)h.set(v,(h.get(v)||0)+1);
      });
    }
    const score=team=>board(team).reduce((sum,group,i)=>sum+fit.weights[i]*
      group.reduce((s,v)=>s+Math.log1p(history[i].get(v)||0),0)/Math.sqrt(Math.max(1,group.length)),0);
    function predict(a,b){
      const p=1/(1+Math.exp(Math.max(-12,Math.min(12,score(b)-score(a)))));
      return .75*base.predict(a,b)+.25*p;
    }
    return {...base,context:true,databricks:fit.databricks&&base.databricks,predict};
  }
  // Per-event form gives one contribution to each submitted roster regardless of round count.
  function form(selected,before,trained,base){
    if(!base.context)return base;
    const fit=trained.models.find(m=>m.through===base.through&&m.pairs===base.count);
    if(!fit||fit.weights.length!==8)return base;
    const history=fit.weights.map(()=>new Map());
    for(const e of selected){
      if(e.date.slice(0,10)>=before||E.regulation(e)==='conflict')continue;
      const totals=e.sheets.map(()=>[0,0]);
      for(const [w,l] of e.matches){
        totals[w][0]++;totals[l][0]--;totals[w][1]++;totals[l][1]++;
      }
      for(const [j,s] of e.sheets.entries()){
        const [margin,n]=totals[j];
        if(!n)continue;
        board(s.mons).forEach((group,i)=>{
          for(const k of group){
            const h=history[i],r=h.get(k)||[0,0];
            r[0]+=margin/(n+2);r[1]++;h.set(k,r);
          }
        });
      }
    }
    function score(team){
      return board(team).reduce((sum,g,i)=>{
        const strength=g.reduce((v,k)=>{
          const [a,n]=history[i].get(k)||[0,0];
          return v+a/(n+(i<4?12:5));
        },0);
        return sum+fit.weights[i]*strength/Math.sqrt(Math.max(1,g.length));
      },0);
    }
    function predict(a,b){
      const p=1/(1+Math.exp(Math.max(-12,Math.min(12,score(b)-score(a)))));
      return .75*base.predict(a,b)+.25*p;
    }
    return {...base,form:true,databricks:fit.databricks&&base.databricks,predict};
  }
  return {features,model,enhance,form};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createCounters;
