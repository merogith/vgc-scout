'use strict';
// Time split for the species ranker, independent of move selection and beam search.
const E=require('./engine.js')(require('./types.json'));

function evaluate(events,cutoff){
  const train=events.filter(e=>e.date.slice(0,10)<cutoff).flatMap(e=>e.sheets);
  const test=events.filter(e=>e.date.slice(0,10)>=cutoff).flatMap(e=>e.sheets);
  if(!train.length||!test.length)throw Error('Choose a UTC day inside the sample, after its first day');
  const model=E.train(train);
  const candidates=[...model.counts.keys()].sort((a,b)=>a.localeCompare(b));
  const score={cutoff,trainTeams:train.length,testTeams:test.length,total:0,
    modelTop1:0,popularityTop1:0,modelTop3:0,popularityTop3:0};
  for(const sheet of test){
    const roster=sheet.mons.map(m=>m[0]);
    for(const hidden of roster){
      const core=roster.filter(n=>n!==hidden);
      const predict=model.rank(core);
      const ranks=candidates.filter(n=>!core.includes(n)).map(name=>({
        name,model:predict(name),popularity:model.counts.get(name)
      }));
      score.total++;
      for(const field of ['model','popularity']){
        const order=ranks.slice().sort((a,b)=>b[field]-a[field]);
        if(order[0]?.name===hidden)score[field+'Top1']++;
        if(order.slice(0,3).some(r=>r.name===hidden))score[field+'Top3']++;
      }
    }
  }
  return score;
}

if(require.main===module){
  const events=require('./snapshot/events.json').events;
  const days=E.days(events).filter(d=>d.teams);
  const cutoff=process.argv[2]||days[Math.floor(days.length*.8)].day;
  console.log(JSON.stringify(evaluate(events,cutoff),null,2));
}
module.exports=evaluate;
