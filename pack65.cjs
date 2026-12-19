'use strict';
// A single local extraction pass. Raw logs and user names are never written by the daily job.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const ref=require('./reference.json'),E=require('./engine')(require('./types.json'));
const P=require('./policy65')(E,ref,require('./moveinfo65.json')),R=require('./replays')(ref);
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
function extract(x){
  if(x.private||x.password||!/^gen9championsvgc2026regmd(?:bo3)?-\d+$/.test(x.id))return null;
  let game;
  try{game=R.parse(x.log);}catch{return null;}
  if(game.turns.length<2||!game.winner)return null;
  const rows=P.examples(game);
  if(rows.length<4||rows.length>600)return null;
  const id=digest(x.id).slice(0,24),sig=digest(JSON.stringify(rows)).slice(0,32);
  const intel7=require('./pack7.cjs')(x);
  return {id,sig,time:x.time||x.uploadtime,rows,...(intel7?{intel7}:{})};
}
if(require.main===module){
  if(process.argv[2]){
    const folder=process.argv[2];
    for(const f of fs.readdirSync(folder).filter(n=>/^gen9championsvgc2026regmd(?:bo3)?-\d+\.json$/.test(n))){
      const obj=extract(JSON.parse(fs.readFileSync(path.join(folder,f),'utf8')));
      if(obj)process.stdout.write(JSON.stringify(obj)+'\n');
    }
  }else{
    const games=JSON.parse(fs.readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(games.map(extract).filter(Boolean)));
  }
}
module.exports=extract;
