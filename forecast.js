'use strict';
// A symmetric paired logistic model. Winner minus loser, no intercept, no
// player identifiers, event ranks or results from the prediction day.
function createForecast(E){
  function features(sets){
    const members=sets.map(([name,item,ability,,moves])=>{
      const species=E.key(E.species(name)?.[0]||name);
      return {species,item:E.key(item),ability:E.key(ability),moves:moves.map(E.key).sort()};
    }).sort((a,b)=>a.species.localeCompare(b.species));
    const vector=new Map();
    function add(k,value){vector.set(k,(vector.get(k)||0)+value);}
    for(const [i,m] of members.entries()){
      const n=m.species;
      add(n,1);
      add(n+'@'+m.item,.6);
      add(n+':'+m.ability,.35);
      for(const move of m.moves){
        add(n+'/'+move,.4);
        add('/'+move,.3);
      }
      for(const p of members.slice(0,i))add(p.species+'+'+n,.42);
    }
    add(members.map(m=>m.species).join('|'),1);
    return vector;
  }
  return function trainForecast(events,before='9999-12-31'){
    const index=new Map(),rows=[];
    const prior=events.filter(e=>e.date.slice(0,10)<before.slice(0,10)&&E.regulation(e)!=='conflict');
    for(const e of prior){
      const team=e.sheets.map(s=>features(s.mons));
      for(const [win,loss] of e.matches){
        const diff=new Map(team[win]);
        for(const [k,v] of team[loss])diff.set(k,(diff.get(k)||0)-v);
        const row=[];
        for(const [k,v] of diff)if(v){
          if(!index.has(k))index.set(k,index.size);
          row.push(index.get(k),v);
        }
        rows.push(row);
      }
    }
    const weights=new Float64Array(index.size),gradient=new Float64Array(index.size);
    // L2 shrinkage keeps small samples near even odds. Fit on sparse rows.
    const penalty=150;
    let step=1/penalty,previous=Infinity;
    const old=weights.slice(),oldGradient=weights.slice();
    for(let i=0;i<20;i++){
      gradient.fill(0);
      let loss=0;
      for(const r of rows){
        let s=0;
        for(let j=0;j<r.length;j+=2)s+=weights[r[j]]*r[j+1];
        const residual=1/(1+Math.exp(s));
        loss+=Math.log1p(Math.exp(-s));
        for(let j=0;j<r.length;j+=2)gradient[r[j]]+=r[j+1]*residual;
      }
      for(let j=0;j<weights.length;j++){
        loss+=.5*penalty*weights[j]**2;
        gradient[j]-=penalty*weights[j];
      }
      // Repeated cores make features correlated. Backtrack instead of
      // letting a fixed learning rate oscillate on a concentrated field.
      if(loss>previous)step*=.5;
      else{
        if(previous-loss<1e-5)break;
        previous=loss;
        old.set(weights);oldGradient.set(gradient);
      }
      if(i<19)for(let j=0;j<weights.length;j++)weights[j]=old[j]+step*oldGradient[j];
      else if(loss>previous)weights.set(old);
    }
    function score(team){
      let sum=0;
      for(const [k,x] of features(team))sum+=x*(weights[index.get(k)]||0);
      return sum;
    }
    function predict(a,b){return 1/(1+Math.exp(score(b)-score(a)));}
    return {predict,count:rows.length,events:prior.length};
  };
}
if(typeof module!=='undefined'&&module.exports)module.exports=createForecast;
