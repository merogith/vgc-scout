'use strict';
// A field is drawn only from the sheets in the active tournament sample.
function createSeries(E,M){
  const identity=sheet=>sheet.mons.map(m=>E.formId(m[0])).sort().join('|');
  function select(sheets,mode,limit){
    const groups=new Map();
    const priority=(a,b)=>a.place-b.place||b.event.players-a.event.players||
      b.event.date.localeCompare(a.event.date)||a.event.id.localeCompare(b.event.id);
    for(const sheet of sheets){
      const {place,mons}=sheet;
      if(!Number.isInteger(place)||place<1||place>(mode==='winners'?1:8))continue;
      if(E.sheetIssue(mons))continue;
      const key=identity(sheet);
      if(!groups.has(key))groups.set(key,{sheet,appearances:0});
      const g=groups.get(key);
      g.appearances++;
      if(priority(sheet,g.sheet)<0)g.sheet=sheet;
    }
    return [...groups.values()].sort((a,b)=>
      (mode==='top8'?b.appearances-a.appearances:0)||priority(a.sheet,b.sheet)
    ).slice(0,limit);
  }
  function reserve(sheets,field,mode,limit=5){
    const used=new Set(field.map(x=>identity(x.sheet)));
    const others=select(sheets,mode,sheets.length).filter(x=>!used.has(identity(x.sheet)));
    return others.slice(0,limit);
  }
  // Yield between matchups so the page can repaint or cancel the entire test.
  function* run(team,field,count,seed=182){
    if(!field.length)throw Error('Choose at least one opponent.');
    const result={team,field,count,total:count*field.length,rows:[],wins:0,losses:0,draws:0,brought:Array(6).fill(0)};
    for(const entry of field){
      const report=M.analyze(team,entry.sheet.mons);
      const left=M.order(report.plans[0],0),right=M.order(report.rivals[0],0);
      const {wins,losses,draws}=M.simulate(report,left,right,count,seed);
      const edge=j=>Math.max(...left.map(i=>report.matrix[i][j].expected-.65*report.threats[j][i].expected));
      const threat=right.slice().sort((a,b)=>edge(a)-edge(b))[0];
      const active=left.map(i=>report.a[i]).concat(right.map(i=>report.b[i]));
      const omitted=[...new Set(active.flatMap(m=>m.skipped))];
      const estimated=[...new Set(active.flatMap(m=>m.estimated))];
      result.rows.push({...entry,left,right,wins,losses,draws,threat,omitted,estimated});
      for(const slot of left)result.brought[slot]++;
      result.wins+=wins;result.losses+=losses;result.draws+=draws;
      yield result.rows.length;
    }
    result.rows.sort((a,b)=>a.wins-b.wins||b.losses-a.losses);
    return result;
  }
  function candidates(model,team){
    const names=team.map(m=>m[0]),locked=new Map(team.map(m=>[m[0],m])),out=[];
    const moves=m=>m[4].map(E.key).sort().join('/');
    const distinct=sets=>{
      const items=sets.map(m=>E.key(m[1])).filter(Boolean);
      return items.length===new Set(items).size;
    };
    for(const [slot,name] of names.entries()){
      const options=model.options.get(name)||[];
      const alt=options.find(o=>moves(o.m)!==moves(team[slot])&&
        distinct(team.map((m,i)=>slot===i?o.m:m)));
      if(alt){
        const sets=team.slice();sets[slot]=alt.m;
        out.push({sets,slot,source:alt.source,note:alt.freq+' matching set'+(alt.freq===1?'':'s')+' in the sample'});
      }
      const swaps=E.suggest(model,names,'Balanced',name,locked);
      for(const b of swaps.filter(b=>distinct(b.sets)&&E.species(b.names[slot])[2]!==E.species(name)[2]).slice(0,2)){
        out.push({sets:b.sets,slot,source:b.sources[slot],note:b.notes[slot]});
      }
    }
    return out;
  }
  function* coach(model,base,holdout=[]){
    const {team,rows,field,count}=base,tough=rows[0];
    if(holdout.some(x=>field.some(y=>identity(x.sheet)===identity(y.sheet))))throw Error('Overlapping fields cannot validate a change.');
    // Small pools still require a fresh-seed repeat, explicitly labeled as such.
    const independent=holdout.length>0,checkField=independent?holdout:field;
    const minimum=Math.max(2,Math.ceil(base.total*.015),Math.ceil(Math.sqrt(base.total*.5)));
    function* verify(sets){
      const it=run(sets,checkField,Math.min(100,count),917);
      let step=it.next();
      while(!step.done){
        yield independent?'Checking additional opponents':'Repeating on a second seed';
        step=it.next();
      }
      return step.value;
    }
    const r=M.analyze(team,tough.sheet.mons);
    let lead={wins:tough.wins,order:tough.left,index:0};
    for(let i=1;i<6;i++){
      const order=M.order(r.plans[0],i);
      const {wins}=M.simulate(r,order,tough.right,count);
      if(wins>lead.wins)lead={wins,order,index:i};
      yield 'Comparing leads for the toughest matchup';
    }
    const options=candidates(model,team);
    // Screen on a different simulation stream. Replan both sides after each change.
    for(const [i,c] of options.entries()){
      const trials=run(c.sets,field,16,41791);
      let step=trials.next();
      while(!step.done){
        yield 'Screening change '+(i+1)+' of '+options.length;
        step=trials.next();
      }
      c.screen=step.value.wins;
    }
    const finalists=options.sort((a,b)=>b.screen-a.screen).slice(0,3);
    const validation=yield* verify(team);
    const suggestions=[],retests=[];
    for(const [i,c] of finalists.entries()){
      const trials=run(c.sets,field,count);
      let step=trials.next();
      while(!step.done){
        yield 'Retesting change '+(i+1)+' of '+finalists.length+' · opponent '+step.value+' of '+field.length;
        step=trials.next();
      }
      const delta=step.value.wins-base.wins;
      const validationDelta=(yield* verify(c.sets)).wins-validation.wins;
      const attempt={...c,delta,validationDelta};
      retests.push(attempt);
      if(delta<minimum||validationDelta<=0)continue;
      const changes=step.value.rows.map(({sheet,wins})=>({
        sheet,delta:wins-rows.find(row=>row.sheet===sheet).wins
      })).sort((a,b)=>b.delta-a.delta);
      const trade=E.trade(team.map(m=>m[0]),c.sets.map(m=>m[0]));
      const lost=[...new Set(team.flatMap(E.roles))].filter(role=>!c.sets.flatMap(E.roles).includes(role));
      suggestions.push(Object.assign(attempt,{changes,trade,lost}));
    }
    const overall=c=>c.delta/base.total+c.validationDelta/validation.total;
    suggestions.sort((a,b)=>overall(b)-overall(a));
    return {lead,screened:options.length,checked:finalists.length,suggestions,validation,independent,minimum,retests};
  }
  return {select,run,candidates,coach,reserve};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createSeries;
