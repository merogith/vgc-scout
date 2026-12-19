'use strict';
// Preserve only pre-turn state, observed choices and numeric target features.
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
function compact(g){
  return [g.id,g.sig,g.time,g.rows.map(([c,move,slot,y,x])=>[
    c.mon,c.ally,c.left,c.right,+c.opening|c.low<<1|c.bench<<2|c.fresh<<3|c.guardL<<4|c.guardR<<5,
    c.previous,c.last,c.seen,move,slot,y,x,c.hp,c.hpL,c.hpR])];
}
module.exports=compact;
if(require.main===module){
  const extract=require('./pack65.cjs');
  const pages=process.argv[2],output=process.argv[3];
  const seed=JSON.parse(z.gunzipSync(fs.readFileSync('snapshot/replaySeed7.gz')));
  const expected=new Map(seed.map(g=>[g.id,g.sig])),games=[],known=new Set(),dupes=new Set();
  for(const name of fs.readdirSync(pages).filter(n=>n.endsWith('.gz')).sort()){
    const data=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(pages,name))));
    for(const x of data.games){
      const game=extract(x);
      if(!game?.intel7||expected.get(game.id)!==game.intel7.sig||known.has(game.id)||dupes.has(game.sig))continue;
      games.push(compact(game));known.add(game.id);dupes.add(game.sig);
    }
  }
  games.sort((a,b)=>a[2]-b[2]||a[0].localeCompare(b[0]));
  if(games.length<10000)throw Error('Insufficient validated public battle histories');
  console.log('distinct games',games.length,'decisions',games.reduce((t,g)=>t+g[3].length,0));
  fs.writeFileSync(output,z.gzipSync(JSON.stringify(games),{level:6}));
}
