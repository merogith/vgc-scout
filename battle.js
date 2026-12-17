const series=createSeries(E,M);
const battle={epoch:0,running:false,signature:'',field:[],prior:null};
const battleCount=()=>Number($('battleCount').value);
const battleNames=(sets,ids)=>ids.map(i=>esc(sets[i][0])).join(' + ');
const battleRecord=r=>r.wins+' W · '+r.losses+' L · '+r.draws+' D';
const battleBar=(r,total)=>'<div class="outcomes" aria-hidden="true"><span style="width:'+pct(r.wins,total)+'"></span><span style="width:'+pct(r.draws,total)+'"></span><span style="width:'+pct(r.losses,total)+'"></span></div>';

function battleBusy(value){
  battle.running=value;
  $('stopBattle').hidden=!value;
  $('runBattle').hidden=value;
  $('runBattle').disabled=value||!battle.field.length||lab.example||!!E.sheetIssue(lab.mine||[]);
  for(const id of ['battlePaste','battleBuilder','keepBattle','undoBattle'])$(id).disabled=value;
}
function clearBattle(){
  battle.epoch++;
  battle.result=null;
  battle.advice=null;
  battle.signature='';
  battleBusy(false);
  $('battleScore').textContent='';
  $('battleCoach').textContent='';
  $('advicePanel').hidden=true;
}
function enterBattle(){
  showSets('battleOwn',lab.mine);
  const items=lab.mine.map(m=>E.key(m[1])).filter(Boolean);
  $('battleOrigin').textContent=$('ownOrigin').textContent+
    (items.length!==new Set(items).size?' Duplicate held items. Edit your sets before competition.':'');
  if(battle.prior&&battle.prior.after!==lab.mine)battle.prior=null;
  $('undoBattle').hidden=!battle.prior;
  const signature=JSON.stringify([currentFilter,lab.mine,$('battlePool').value,$('battleLimit').value,battleCount()]);
  if(signature===battle.signature)return;
  clearBattle();
  battle.signature=signature;
  battle.field=series.select(sheets,$('battlePool').value,Number($('battleLimit').value));
  battleBusy(false);
  const n=battle.field.length;
  $('battleProgress').textContent=E.sheetIssue(lab.mine)||(lab.example?'Paste six or adjust your picks to test your own team.':
    !n?'No complete sheets with those finishes. Try Top 8 or broaden the event filters.':
    n+' opponent'+(n===1?'':'s')+' · '+n*battleCount()+' simulations, plus AI comparisons');
  renderField();
}
function renderField(){
  const result=battle.result;
  const rows=result?result.rows:battle.field;
  $('battleHeading').textContent=result?'Hardest matchups first':'The field';
  $('fieldSize').textContent=rows.length+' distinct '+(rows.length===1?'roster':'rosters');
  $('battleHint').textContent=result?'Win share in the model. Open a matchup to inspect the four and first turn log.':
    'Tournament finishes are from Limitless. Open the standings to see the original sheets.';
  $('battleList').innerHTML=rows.map(({sheet,appearances,left,right,threat,omitted,estimated,...score},i)=>{
    const event=sheet.event;
    const source='<a href="'+url(event)+'" target="_blank" rel="noopener">'+esc(event.name)+' ↗</a>';
    let detail='';
    if(result){
      detail='<div class="fieldResult"><div><strong>'+pct(score.wins,result.count)+'</strong> '+battleRecord(score)+
        battleBar(score,result.count)+'</div><button data-replay="'+i+'">Open matchup</button></div>'+
        '<details><summary>Lead '+battleNames(result.team,left.slice(0,2))+'</summary>'+
        '<p>In back · '+battleNames(result.team,left.slice(2))+'</p>'+
        '<p>Opposing leads · '+battleNames(sheet.mons,right.slice(0,2))+'<br>In back · '+battleNames(sheet.mons,right.slice(2))+'</p>'+
        '<p>Hardest target · '+esc(sheet.mons[threat][0])+'</p>'+
        (omitted.length?'<p>Moves omitted · '+esc(omitted.join(', '))+'</p>':'')+
        (estimated.length?'<p>Power estimated · '+esc(estimated.join(', '))+'</p>':'')+'</details>';
    }
    return '<article class="fieldEntry"><div class="placing">#'+sheet.place+'</div><div><small>'+shortDate(event.date)+' · '+
      event.players+' entrants · '+appearances+($('battlePool').value==='winners'?' event win':' Top 8 finish')+
      (appearances===1?'':$('battlePool').value==='winners'?'s':'es')+'</small><div>'+source+'</div>'+
      '<div class="fieldNames">'+sheet.mons.map(m=>esc(m[0])).join(' / ')+'</div>'+detail+'</div></article>';
  }).join('');
}
function renderScore(){
  const r=battle.result;
  $('battleScore').innerHTML='<div class="seriesScore"><div><h2>'+pct(r.wins,r.total)+' simulated wins</h2><p>'+
    r.total+' simulations across '+r.rows.length+' team'+(r.rows.length===1?'':'s')+'</p></div><div><div class="scoreline"><strong>'+
    r.wins+' wins</strong><span>'+r.draws+' draws</span><strong>'+r.losses+' losses</strong></div>'+battleBar(r,r.total)+'</div></div>'+
    '<div class="limits"><b>Practice estimate</b> · '+r.rows.filter(x=>x.omitted.length||x.estimated.length).length+' of '+r.rows.length+
    ' matchups omit moves or estimate power. Even a 100% score can miss the tournament winner. Expand each lead for details.</div>';
  $('advicePanel').hidden=false;
  $('battleCoach').textContent='Checking lead pairs and alternative sets…';
  renderField();
}
function describeValidation(sheet){
  return '<a href="'+url(sheet.event)+'" target="_blank" rel="noopener">'+esc(sheet.event.name)+' · #'+sheet.place+'</a><br>'+sheet.mons.map(m=>esc(m[0])).join(' / ');
}
function renderAdvice(){
  const r=battle.result,a=battle.advice,hard=r.rows[0],lead=a.lead;
  const line=lead.index?'Try '+battleNames(r.team,lead.order.slice(0,2))+' instead of '+battleNames(r.team,hard.left.slice(0,2))+
    '. Wins rose from '+hard.wins+' to '+lead.wins+' in '+r.count+' trials with the same four.':
    'Keep '+battleNames(r.team,hard.left.slice(0,2))+'. None of the other five lead pairs won more trials with this four.';
  const suggestions=a.suggestions.map((c,index)=>{
    const [name,item,ability,nature,moves]=c.sets[c.slot],prior=r.team[c.slot][0];
    const title=name===prior?'Change '+esc(name)+'’s set':esc(prior)+' → '+esc(name);
    const source=selected.find(e=>e.id===c.source);
    const gains=c.changes[0],cost=c.changes[c.changes.length-1];
    const describe=x=>'<a href="'+url(x.sheet.event)+'" target="_blank" rel="noopener">'+esc(x.sheet.event.name)+' (#'+x.sheet.place+')</a>';
    const effects=(c.trade.gained.length?'New cover for '+esc(c.trade.gained.join(', '))+'. ':'')+
      (c.trade.lost.length?'New gaps against '+esc(c.trade.lost.join(', '))+'. ':'')+
      (c.lost.length?'Loses '+esc(c.lost.join(', '))+'.':'');
    return '<article class="change"><h3>'+title+'</h3><div class="gain">'+pct(r.wins,r.total)+' → '+pct(r.wins+c.delta,r.total)+
      ' · +'+c.delta+' wins</div><p><b>Second test</b> · '+a.validation.wins+' → '+(a.validation.wins+c.validationDelta)+' wins in '+a.validation.total+
      ' trials</p><p>'+esc(c.note)+'</p><p>Biggest gain · +'+gains.delta+' wins against '+describe(gains)+'.</p>'+
      '<p>'+(cost.delta<0?'Trade-off · '+(-cost.delta)+' fewer wins against '+describe(cost)+'.':'No opponent cost wins in this test.')+
      ' '+effects+'</p><details><summary>Compare sets and results</summary><p>Current · '+esc(r.team[c.slot][4].join(' / '))+
      '</p><p>Suggested · '+esc([item,ability,nature].filter(Boolean).join(' · '))+'<br>'+esc(moves.join(' / '))+'</p>'+
      (source?'<a target="_blank" rel="noopener" href="'+url(source)+'">Set source ↗</a>':'')+
      '<p>Change in wins per '+r.count+' trials</p>'+c.changes.map(x=>'<div class="deltaRow"><span>'+esc(x.sheet.event.name)+' (#'+x.sheet.place+')</span><b>'+
        (x.delta>0?'+':'')+x.delta+'</b></div>').join('')+'</details><button data-change="'+index+'">Apply and retest</button></article>';
  }).join('');
  $('battleCoach').innerHTML='<p class="sub">'+a.screened+' changes screened · '+a.checked+' retested against the full field. Each option changes one slot.</p>'+
    '<div class="validation"><b>'+(a.independent?'Checked on '+a.validation.rows.length+' additional roster'+(a.validation.rows.length===1?'':'s'):'Limited evidence · same opponents, new seed')+
    '</b><p>Requires at least '+a.minimum+' extra wins here and a gain in the second test. This threshold is a screening rule.</p>'+
    '<details><summary>Second test opponents</summary>'+a.validation.rows.map(x=>'<p>'+describeValidation(x.sheet)+'</p>').join('')+'</details></div>'+
    (suggestions||'<p class="noGain">'+(a.checked?'No change cleared both checks. Keep your six and review the hardest matchup.':'No compatible change found. Check for duplicate items or broaden the filters.')+'</p>')+
    '<article class="change"><h3>Opening against '+esc(hard.sheet.event.name)+'</h3><p>'+line+'</p>'+
    '<p>Watch '+esc(hard.sheet.mons[hard.threat][0])+'. It has the strongest response to your four in the attack comparison.</p>'+
    '<button data-opening>Inspect this lead</button></article><article class="change"><h3>How often each pick made the four</h3>'+
    r.team.map((m,i)=>'<div class="useRow"><span>'+esc(m[0])+'</span><div class="pbar"><i style="width:'+pct(r.brought[i],r.rows.length)+
      '"></i></div><b>'+r.brought[i]+' / '+r.rows.length+'</b></div>').join('')+'</article>';
}

// Consume small chunks on the main thread. A change to the filters invalidates pending work.
async function processBattle(steps,epoch,label){
  while(battle.epoch===epoch){
    const until=performance.now()+30;
    do{
      const step=steps.next();
      if(step.done)return step.value;
      $('battleProgress').textContent=label?label+step.value+' of '+battle.field.length:step.value;
    }while(performance.now()<until);
    await new Promise(resolve=>setTimeout(resolve,12));
  }
}
async function runBattle(){
  if(battle.running||!battle.field.length||lab.example)return;
  const epoch=++battle.epoch;
  battleBusy(true);
  battle.result=null;battle.advice=null;
  $('battleScore').textContent='';$('advicePanel').hidden=true;
  $('battleCoach').textContent='';renderField();
  $('battleProgress').textContent='Choosing fours and leads…';
  try{
    await new Promise(resolve=>setTimeout(resolve,20));
    if(epoch!==battle.epoch)return;
    const result=await processBattle(series.run(lab.mine,battle.field,battleCount()),epoch,'Testing opponent ');
    if(epoch!==battle.epoch)return;
    battle.result=result;renderScore();
    const holdout=series.reserve(sheets,battle.field,$('battlePool').value);
    const advice=await processBattle(series.coach(fit(),result,holdout),epoch);
    if(epoch!==battle.epoch)return;
    battle.advice=advice;renderAdvice();
    $('battleProgress').textContent='Complete · '+result.total+' simulations and '+advice.checked+' full retests';
  }catch(e){
    if(epoch!==battle.epoch)return;
    $('battleProgress').textContent='Test interrupted. '+e.message;
    $('advicePanel').hidden=true;
  }finally{if(epoch===battle.epoch)battleBusy(false);}
}
function openBattle(row,opening){
  const rival=row.sheet;
  lab.rivalDate=rival.event.date;
  $('autoSwitch').checked=true;
  lab.theirs=rival.mons;lab.customRival=true;$('opponent').selectedIndex=-1;
  $('rivalOrigin').innerHTML='Battle test · #'+rival.place+' · <a target="_blank" rel="noopener" href="'+url(rival.event)+'">'+esc(rival.event.name)+' ↗</a>';
  $('trialCount').value=String(battle.result.count);
  refreshLab();
  $('ourLead').value=String(opening);previewPlan();
  location.hash='matchups';$('simulate').click();
}
function useBattleTeam(sets,origin){
  lab.mine=sets;lab.customOwn=true;lab.example=false;
  $('ownOrigin').textContent=origin;
  refreshLab();enterBattle();
}
$('battleList').onclick=e=>{
  const button=e.target.closest('[data-replay]');
  if(button)openBattle(battle.result.rows[Number(button.dataset.replay)],0);
};
$('battleCoach').onclick=e=>{
  if(!battle.advice)return;
  if(e.target.closest('[data-opening]'))return openBattle(battle.result.rows[0],battle.advice.lead.index);
  const button=e.target.closest('[data-change]');
  if(!button)return;
  const c=battle.advice.suggestions[Number(button.dataset.change)];
  battle.prior={sets:lab.mine,after:c.sets,origin:$('ownOrigin').textContent};
  useBattleTeam(c.sets,'AI change applied to your test team. Send to builder to keep it there.');
  $('battlePane').scrollIntoView();runBattle();
};
$('undoBattle').onclick=()=>{
  const {sets,origin}=battle.prior;
  useBattleTeam(sets,origin);runBattle();
};
$('battlePaste').onclick=()=>editLab('mine');
$('battleBuilder').onclick=()=>{loadOwn();refreshLab();enterBattle();};
$('keepBattle').onclick=()=>$('saveBuilder').click();
$('testTeam').onclick=()=>{lab.customOwn=false;lab.signature='';location.hash='battles';};
$('runBattle').onclick=runBattle;
$('stopBattle').onclick=()=>{clearBattle();enterBattle();$('battleProgress').textContent='Test stopped. Run again when ready.';};
for(const id of ['battleCount','battleLimit','battlePool'])$(id).onchange=enterBattle;
