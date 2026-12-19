'use strict';
// node calibrate7.cjs <December 18 baseline source> <baseline HTML> <output JSON> <earlier action priors>
const fs=require('node:fs'),root=require('node:path').resolve(process.argv[2]);
const E=require(root+'/engine')(require(root+'/types.json')),actions=JSON.parse(fs.readFileSync(process.argv[5]));
const C=require(root+'/counter55')(E);
const html=fs.readFileSync(process.argv[3],'utf8');
const d=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0]);
const ev=d.events.filter(e=>E.regulation(e)!=='conflict');
const out={seed:182,trials:50,version:'119ad31',days:[]};
for(const day of ['12','13','14','15','16']){
  const date='2026-12-'+day;
  const M=require(root+'/matchups')(E,require(root+'/reference.json'),actions[date]);
  const base=M.trainForecast(ev,date),prior=C.form(ev,date,d.policy65,C.enhance(ev,date,d.context6,C.model(ev,date,d.forecast55,base)));
  const matches=ev.filter(e=>e.date.slice(0,10)===date).flatMap(e=>e.matches.map(([w,l])=>[e.sheets[w].mons,e.sheets[l].mons]))
    .filter(([a,b])=>!E.sheetIssue(a)&&!E.sheetIssue(b));
  const n=Math.min(matches.length,120),samples=[];
  for(let i=0;i<n;++i){
    const [a,b]=matches[Math.floor((i+.5)*matches.length/n)];
    const r=M.analyze(a,b),x=M.simulate(r,M.order(r.plans[0],0),M.order(r.rivals[0],0),out.trials,out.seed);
    samples.push([(x.wins+.5*x.draws)/out.trials,Number(prior.predict(a,b).toFixed(7))]);
  }
  out.days.push({date,samples});console.log(date,n,prior.count);
  fs.writeFileSync(process.argv[4],JSON.stringify(out)+'\n');
}
