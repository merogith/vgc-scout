'use strict';
// node evaluate7.cjs <frozen source> <frozen HTML> <evaluation input> <action priors> <event JSON> <result JSON> [regression]
const fs=require('node:fs'),path=require('node:path');
const read=f=>JSON.parse(fs.readFileSync(f));
const [dir,file,data,priorPath,eventPath,resultPath,mode]=process.argv.slice(2);
const root=path.resolve(dir);
const E=require('./engine')(require('./types.json')),intel=require('./intel7')(E);
const {model,games,excluded,previous}=read(data);
const counts={train:model.games,through:model.through,test:games.length,excluded,
  inputHash:require('node:crypto').createHash('sha256').update(fs.readFileSync(data)).digest('hex')};
const round=x=>+x.toFixed(7);
const output={counts,calibration:model.calibration};
const save=()=>fs.writeFileSync(resultPath,JSON.stringify(output,null,2)+'\n');
function previews(size){
  const table=size===2?model.lead:model.four;
  let n=0,supported=0;
  const score=()=>({top1:0,top3:0,correctMembers:0});
  const base=score(),learned=score();
  for(const g of games)for(const [i,s] of g.sides.entries()){
    if(s.picks.length<size)continue;
    const choices=intel.rank(table,s.six,g.sides[1-i].six,size);
    const chosen=new Set(s.picks.slice(0,size));
    function record(values,r){
      const overlap=row=>row.slots.filter(j=>chosen.has(s.six[j])).length;
      r.correctMembers+=overlap(values[0]);
      r.top1+=+(overlap(values[0])===size);
      r.top3+=+values.slice(0,3).some(x=>overlap(x)===size);
    }
    n++;supported+=+(choices[0].support===size);
    record(choices,learned);
    for(const x of choices){
      x.simple=x.slots.reduce((total,j)=>{
        const [seen,yes]=table.species[s.six[j]]||[0,0];
        const p=(yes+36*size/6)/(seen+36);
        return total+Math.log(p/(1-p));
      },0);
    }
    record(choices.sort((a,b)=>b.simple-a.simple||a.key.localeCompare(b.key)),base);
  }
  for(const r of [base,learned]){
    r.exact=round(r.top1/n);r.inTop3=round(r.top3/n);r.meanMembers=round(r.correctMembers/n);
  }
  return {n,supported,base,learned};
}
function switches(common=null){
  const m=model.switch;
  const score=()=>({brier:0,logLoss:0,calls:0,hits:0});
  const base=score(),learned=score();
  let n=0,k=0;
  for(const g of common?[{switches:common.rows}]:games)for(const [who,bits,y,earlier] of g.switches){
    n++;k+=y;
    const [seen,yes]=m.species[who]||[0,0];
    const p0=common?earlier:(yes+36*m.actual/m.decisions)/(seen+36);
    const p1=intel.fromMask(m,who,bits);
    for(const [p,r] of [[p0,base],[p1,learned]]){
      r.brier+=(p-y)**2;
      r.logLoss-=Math.log(y?p:1-p);
      if(p>=.2){r.calls++;r.hits+=y;}
    }
  }
  for(const r of [base,learned]){
    r.brier=round(r.brier/n);r.logLoss=round(r.logLoss/n);
    r.precision=r.calls?round(r.hits/r.calls):null;r.recall=round(r.hits/k);
  }
  return {n,actual:k,base,learned};
}
if(mode!=='regression'){
  output.lead=previews(2);output.four=previews(4);output.switch=switches();
  if(previous?.rows.length)output.vs65={matched:previous.matched,rejected:previous.rejected,...switches(previous)};
  save();
  console.log(JSON.stringify(output));
}
if(mode==='replay')process.exit(0);
const html=fs.readFileSync(file,'utf8');
const d=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0]);
const ev=d.events.filter(e=>E.regulation(e)!=='conflict');
const actions=read(priorPath)['2026-12-16'];
const old=require(root+'/matchups')(E,require(root+'/reference.json'),actions);
const current=require('./matchups')(E,require('./reference.json'),actions,model);
const C=require('./counter55')(E);
const events=mode==='regression'?ev.filter(e=>['6ad8edbe8a8383117e3f0baf','6b1c22d30b0fde77631db5f4'].includes(e.id)):read(eventPath).events;
const summarize=rows=>{
  const result={n:rows.length};
  for(const key of ['old','raw','roster','blend']){
    const v=rows.map(r=>r[key]);
    const hits=v.filter(x=>x>.5).length,ties=v.filter(x=>x===.5).length;
    result[key]={hits,ties,agreement:round((hits+ties*.5)/v.length),
      brier:round(v.reduce((sum,p)=>sum+(1-p)**2,0)/v.length)};
  }
  return result;
};
output.events=[];
const pooled=[];
for(const e of events){
  if(e.basis==='ambiguous')continue;
  if(mode!=='regression'&&d.events.some(x=>x.id===e.id))throw Error('Already in baseline');
  const date=e.date.slice(0,10),started=performance.now();
  if(date<=model.calibration.through||date<=model.through)throw Error('Bad evaluation window');
  const base=old.trainForecast(ev,date),prior=C.form(ev,date,d.policy65,C.enhance(ev,date,d.context6,C.model(ev,date,d.forecast55,base)));
  if(prior.through>=date)throw Error('Future event');
  const rows=[];
  for(const [w,l] of e.matches){
    const a=e.sheets[w].mons,b=e.sheets[l].mons;
    if(E.sheetIssue(a)||E.sheetIssue(b))continue;
    function simulate(M){
      const r=M.analyze(a,b),x=M.simulate(r,M.order(r.plans[0],0),M.order(r.rivals[0],0),50,182);
      return (x.wins+.5*x.draws)/50;
    }
    const before=simulate(old),raw=simulate(current),roster=prior.predict(a,b);
    rows.push({old:before,raw,roster,blend:intel.calibrated(model.calibration,raw,roster)});
  }
  const record={id:e.id,name:e.name,date,available:e.matches.length,priorSets:prior.count,ms:Math.round(performance.now()-started),...summarize(rows)};
  console.log(JSON.stringify(record));
  output.events.push(record);
  pooled.push(...rows);output.pooled=summarize(pooled);save();
}
