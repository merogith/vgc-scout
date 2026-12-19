'use strict';
// A single computation path for background workers, offline fallback and Node checks.
function* calculateJob(E,M,job){
  const {team,rival,left,right,count,switching,type}=job;
  if(type==='field'){
    const series=(typeof module==='object'?require('./series'):createSeries)(E,M);
    const it=series.run(team,job.field,count);
    let step;
    while(!(step=it.next()).done)yield {status:'Testing opponent '+step.value+' of '+job.field.length};
    const base=step.value;
    yield {base};
    const advice=series.coach(E.train(job.sheets),base,job.holdout);
    while(!(step=advice.next()).done)yield {status:step.value};
    return step.value;
  }
  const members=sets=>sets.map(m=>M.member(m));
  const report={a:members(team),b:members(rival)};
  const run=(a,b)=>M.simulate(report,a,b,count,182,{switching});
  if(type==='single')return run(left[0],right[0]);
  const rows=[];
  for(const [i,ours] of left.entries())for(const [j,theirs] of right.entries()){
    yield {status:'Testing opening '+(rows.length+1)+' of '+left.length*right.length+'…'};
    const {wins,losses,draws}=run(ours,theirs);
    rows.push({i,j,ours,theirs,wins,losses,draws});
  }
  return rows;
}
if(typeof module!=='undefined'&&module.exports)module.exports=calculateJob;
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  let simulator;
  self.onmessage=({data:{job,reference,actions,intelligence,tendencies}})=>{
    try{
      simulator??=createMatchups(E,reference,actions,intelligence,tendencies);
      const it=calculateJob(E,simulator,job);
      let step;
      while(!(step=it.next()).done)self.postMessage(step.value);
      self.postMessage({done:true,value:step.value});
    }catch(error){self.postMessage({error:error.message});}
  };
}
