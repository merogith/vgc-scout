'use strict';
// Score observed choices. Moves exclude switches. Abstentions count as misses.
const fs=require('node:fs'),E=require('./engine')(require('./types.json'));
const ref=require('./reference.json'),R=require('./replays')(ref);
const P=require('./policy65')(E,ref,require('./moveinfo65.json'));
const old=require('./snapshot/models6.json').actions;
function score(model,games){
  const summary={games:games.length,decisions:0,oldCorrect:0,correct:0,oldError:0,error:0,
    moves:0,available:0,common:0,exact:0,top3:0,jointN:0,joint:0,twoFoes:0,
    left:0,targetHits:0,targetTies:0,jointTwo:0,unknown:0};
  const credit=(d,hit)=>d+(hit?1:0);
  for(const game of games)for(const [c,id,slot,y,x] of game.rows){
    const s=summary;
    const m={name:c.mon,hp:c.hp,bench:c.bench,previous:c.previous};
    const [a,b]=[old,model.actions].map(r=>R.predict(r,m,c.opening?1:2));
    s.decisions++;
    s.oldCorrect=credit(s.oldCorrect,a.indexOf(Math.max(...a))===y);
    s.correct=credit(s.correct,b.indexOf(Math.max(...b))===y);
    for(let i=0;i<4;i++){s.oldError+=(a[i]-(i===y))**2;s.error+=(b[i]-(i===y))**2;}
    if(y===3)continue;
    s.moves++;
    const usual=Object.entries(model.counts['m:'+c.mon]||{}).filter(([k])=>k!=='switch').sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
    s.common+=+(usual[0]?.[0]===id);
    const moves=P.predict(model,c).moves.filter(m=>m.id!=='switch'),first=moves[0];
    s.available+=+(moves.length>0);
    s.exact+=+(first?.id===id);
    s.top3+=+moves.slice(0,3).some(m=>m.id===id);
    if(slot!=='unknown'&&slot!=='random'){
      s.jointN++;
      s.joint+=+(first?.id===id&&first.target===slot);
    }else s.unknown++;
    if(x.length){
      const pred=P.targetPrediction(model,c,id);
      s.twoFoes++;
      s.left+=+(slot==='a');
      s.targetHits+=+(pred.target===slot);
      s.targetTies+=+(pred.targetProb===.5);
      s.jointTwo+=+(first?.id===id&&first.target===slot);
    }
  }
  summary.oldError/=summary.decisions;
  summary.error/=summary.decisions;
  return summary;
}
if(require.main===module){
  const {model,games}=JSON.parse(fs.readFileSync(0,'utf8'));
  console.log(JSON.stringify(score(model,games)));
}
module.exports=score;
