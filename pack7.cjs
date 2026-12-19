'use strict';
// No input logs, players, nicknames or replay links in training rows.
const crypto=require('node:crypto'),fs=require('node:fs');
const E=require('./engine')(require('./types.json')),ref=require('./reference.json');
const R=require('./replays')(ref),intel=require('./intel7')(E);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function extract(x){
  if(x.private||x.password||!/^gen9championsvgc2026regmd(?:bo3)?-\d+$/.test(x.id)||
     typeof x.log!=='string'||!x.log.includes('|gametype|doubles'))return null;
  const time=x.time||x.uploadtime;
  if(!Number.isInteger(time))return null;
  let game;
  try{game=R.parse(x.log);}catch{return null;}
  if(game.turns.length<2||!['p1','p2'].includes(game.winner))return null;
  const preview=x.log.split('|turn|1')[0];
  const sides=[0,1].map(i=>{
    const six=preview.split(/\r?\n/).filter(l=>l.startsWith('|poke|p'+(i+1)+'|'))
      .map(l=>E.formId(l.split('|')[3].split(',')[0].trim())).sort();
    const picks=game.seen[i].map(E.formId);
    return {six,picks};
  });
  if(sides.some(s=>s.six.length!==6||s.six.some(k=>!k)||new Set(s.six).size!==6||
      s.picks.length<2||s.picks.length>4||new Set(s.picks).size!==s.picks.length||
      s.picks.some(k=>!s.six.includes(k))))return null;
  const switches=[],trace=[[],[]];
  for(const t of game.turns)for(const a of t.actions){
    const m=t.start[a.id],side=+a.id[1]-1;
    const who=E.formId(m.name);
    if(!who||!sides[side].six.includes(who))return null;
    trace[side].push([t.n,who,E.key(a.move),a.slot?.slice(-1)||'',Math.round(m.hp*100)]);
    if(a.type<0||!m.bench)continue;
    const foes=Object.entries(t.start).filter(([k])=>k[1]!==a.id[1]).map(([,v])=>v);
    if(foes.length)switches.push([who,intel.mask(m,foes,t.n),+(a.type===3)]);
  }
  if(trace[0].length+trace[1].length<4)return null;
  const sig=hash(trace.map(t=>JSON.stringify(t)).sort().join('|')).slice(0,32);
  return {id:hash(x.id).slice(0,24),time,sig,sides,switches};
}
if(require.main===module){
  const batch=JSON.parse(fs.readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(batch.map(extract).filter(Boolean)));
}
module.exports=extract;
