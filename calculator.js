'use strict';
const calculator={undo:null,proposal:null,models:new Map()};
const counters=createCounters(E);
function forecastFor(day){
  if(calculator.filter!==currentFilter){
    calculator.filter=currentFilter;
    calculator.models.clear();
  }
  const cutoff=day?.slice(0,10)||'9999-12-31';
  if(!calculator.models.has(cutoff)){
    const base=M.trainForecast(selected,cutoff);
    const paired=counters.model(selected,cutoff,data.forecast55,base);
    const familiar=counters.enhance(selected,cutoff,data.context6,paired);
    calculator.models.set(cutoff,counters.form(selected,cutoff,data.policy65,familiar));
  }
  return calculator.models.get(cutoff);
}
function calibratedLine(result,count){
  const date=lab.rivalDate?.slice(0,10),blend=data.intel7.calibration;
  if(date&&date<=blend.through)return '<small>Calibration is unavailable for dates in or before its training window.</small>';
  const model=forecastFor(date);
  if(model.count<100)return '<small>Calibration needs at least 100 earlier pairings.</small>';
  const raw=(result.wins+.5*result.draws)/count;
  const p=intel.calibrated(blend,raw,model.predict(lab.mine,lab.theirs));
  return '<p id="calibrated7"><b>Experimental estimate · '+(100*p).toFixed(1)+'% for you</b><br>'+
    'Fitted on '+blend.n+' earlier sets. '+Math.round(blend.prior*100)+'% roster forecast and '+
    Math.round(blend.sim*100)+'% simulated score, counting draws as half. The counts above are practice results.</p>'+
    '<details><summary>Simulation alone, adjusted for overconfidence</summary><p>'+ (100*raw).toFixed(1)+'% raw practice score becomes <b>'+
    (100*intel.practice8(raw,date)).toFixed(1)+'%</b> with a correction fitted on 135 sets from two events. Tested on one further event. This experimental estimate excludes the roster forecast.</p></details>';
}
function showForecast(){
  const date=lab.rivalDate?.slice(0,10);
  const model=forecastFor(date);
  const p=model.predict(lab.mine,lab.theirs);
  const scope=date?' before '+date+' UTC':' in the selected history';
  const enough=model.count>=100;
  const title=enough?(100*p).toFixed(1)+'% for you':'Limited history';
  const band=Math.abs(p-.5)<.05?'Too close to call':(p>.5?'Your team':'Opponent')+
    (Math.abs(p-.5)<.1?' · small edge':' · favored');
  const source=model.counters?(model.databricks?'Databricks + roster model':'Daily matchup + roster model'):'Local roster model';
  const description=enough?'Based on '+model.count.toLocaleString('en-US')+' pairings'+scope+
    '. The model uses both rosters, moves, abilities and items. It cannot see player skill, chosen leads or point spreads. Treat close calls as even.':
    'Fewer than 100 pairings'+scope+'. Broaden the filters or choose a more recent opponent.';
  $('rosterForecast').innerHTML='<div><small>Roster forecast</small><br><strong>'+esc(title)+'</strong>'+
    (enough?'<span class="callBand">'+esc(band)+'</span>':'')+'</div><p><b data-source="'+(model.databricks?'databricks':model.counters?'daily':'local')+'">'+
    esc(source)+(model.through?' · through '+esc(model.through):'')+'</b><br>'+esc(description)+
    (model.form?' This forecast combines roster and matchup results with the prior form of submitted teams.':
      model.context?' The forecast also compares opposing species and the frequency of previously submitted sets.':
      model.counters?' The matchup model also compares opposing species.':'')+'</p>';
}
const duel=()=>[lab.mine[+$('calcOwn').value],lab.theirs[+$('calcRival').value]];
function refreshCalculator(keep=false){
  showForecast();
  if(calculator.undo?.after!==lab.mine)calculator.undo=null;
  $('undoSP').hidden=!calculator.undo;
  for(const [id,team] of [['calcOwn',lab.mine],['calcRival',lab.theirs]]){
    const select=$(id),prior=select.value;
    select.replaceChildren(...team.map(([name],i)=>new Option(name,String(i))));
    if(keep)select.value=prior;
    else select.selectedIndex=Math.max(0,team.findIndex(m=>M.member(m).moves.length));
  }
  setAttacks(keep);
}
function setAttacks(keep=false){
  const [ours,theirs]=duel();
  const a=M.member(ours),b=M.member(theirs);
  for(const [id,toggle,p,q] of [['calcMove','calcMega',a,b],['calcCounter','rivalMega',b,a]]){
    $(toggle).parentElement.hidden=!p.evolved;
    if(!keep||!p.evolved)$(toggle).checked=false;
    const select=$(id),prior=select.value;
    select.replaceChildren(...p.moves.map(m=>new Option(m.label,m.id)));
    select.disabled=!p.moves.length;
    if(!p.moves.length)select.add(new Option('No attack',''));
    else select.value=keep&&p.moves.some(m=>m.id===prior)?prior:M.strongest(p,q).move.id;
  }
  showDamage();
}
function calcOptions(){
  const stage=Number($('calcStage').value);
  return {mega:$('calcMega').checked,rivalMega:$('rivalMega').checked,
    weather:$('calcWeather').value,terrain:$('calcTerrain').value,spread:$('calcSpread').checked,
    atk:stage,spa:stage,critical:$('calcCrit').checked,screen:$('calcScreen').checked,
    help:$('calcHelp').checked,burn:$('calcBurn').checked};
}
const calcInput=()=>[...duel(),$('calcMove').value,$('calcCounter').value,calcOptions()];
function clearSpread(){
  $('spreadResult').textContent='';
  $('spreadActions').hidden=$('applySP').hidden=true;
  calculator.proposal=null;
}
const rangeText=hit=>hit.min+'–'+hit.max+' HP';
function damageCard(p,target,hit,speed){
  const name='<p>'+esc(p.form)+' · '+p.hp+' HP · '+speed+' Speed</p>';
  if(!hit||hit.unsupported)return name+'<strong>No modeled attack</strong>';
  const low=100*hit.min/target.hp,high=100*hit.max/target.hp;
  const bar=n=>'<i style="width:'+Math.min(100,n)+'%"></i>';
  const rolls=hit.hits>1?'Combined damage over '+hit.hits+' hits':hit.rolls.length===1?'Fixed damage':'All 16 damage rolls';
  const values=hit.lists.map(row=>row.join(' · ')).join('<br>');
  const ko=hit.ko===1?'KO on every roll':hit.ko===0?'No KO at full HP':hit.ko<.001?'<0.1% KO roll':hit.ko>.999?'>99.9% KO roll':(100*hit.ko).toFixed(1)+'% KO roll';
  return name+'<div class="row"><strong>'+rangeText(hit)+'</strong><b>'+low.toFixed(1)+'–'+high.toFixed(1)+'%</b></div>'+
    '<div class="rangeLine" aria-hidden="true">'+bar(high)+bar(low)+'</div><p>'+ko+' · '+target.hp+' target HP</p>'+
    '<details><summary>'+rolls+'</summary><p>'+values+'</p></details>';
}
function showDamage(){
  clearSpread();
  $('optimizeSP').disabled=true;
  try{
    const x=M.compare(...calcInput());
    $('damageOut').innerHTML=damageCard(x.a,x.b,x.out,x.speed);
    $('damageBack').innerHTML=damageCard(x.b,x.a,x.incoming,x.target);
    $('optimizeSP').disabled=!x.out||!x.incoming||!!x.out.unsupported||!!x.incoming.unsupported;
  }catch(e){
    $('damageOut').textContent='Calculation unavailable for this combination.';
    $('damageBack').textContent='';
  }
}
function proposeSpread(){
  clearSpread();
  try{
    const goal=$('calcGoal').value;
    const [set,rival,move,counter,field]=calcInput(),room=$('roomSP').checked;
    const x=M.optimize(set,rival,move,counter,{...field,room,stress:$('stressSP').checked},goal);
    const {before,after}=x;
    const ahead=x.cases.filter(c=>c.first).length,survive=x.cases.filter(c=>c.survives).length;
    const speed=(room?'In Trick Room, moves':'Moves')+' first at equal priority in '+ahead+' of '+x.cases.length+' scenarios.';
    const warning=!x.canPass&&goal==='speed'?' No legal allocation moves first against every profile.':'';
    const results=x.cases.map(c=>'<li><b>'+esc(c.name)+'</b><span>'+c.target+' Speed · '+
      (c.first?'You first':c.target===after.speed?'Tie':'Rival first')+'</span><span>Deal '+rangeText(c.out)+'</span><span>Take '+rangeText(c.incoming)+'</span></li>').join('');
    const line=sample=>sample.a.hp+' HP · '+sample.speed+' Speed · deals '+rangeText(sample.out)+' · takes '+rangeText(sample.incoming);
    $('spreadResult').innerHTML='<strong>'+esc(x.set[0])+' · '+esc(x.set[5].line)+'</strong>'+
      '<p><b>Current</b> · '+line(before)+'</p><p><b>Proposed</b> · '+line(after)+'</p>'+
      '<p>'+speed+warning+' Survives every return roll in '+survive+' of '+x.cases.length+'.</p>'+
      '<ul class="scenarioList">'+results+'</ul>'+
      '<small>'+x.checked.toLocaleString('en-US')+' spreads tested for these attacks. Apply to update this team and reset the battle results.</small>';
    calculator.proposal=x.set;
    $('spreadActions').hidden=$('applySP').hidden=false;
  }catch(e){$('spreadResult').textContent=e.message;}
}
for(let n=-6;n<=6;n++)$('calcStage').add(new Option((n>0?'+':'')+n,String(n),false,n===0));
for(const id of ['calcOwn','calcRival'])$(id).onchange=()=>setAttacks();
for(const id of ['calcMove','calcCounter','calcMega','rivalMega','calcWeather','calcTerrain','calcStage','calcSpread',
  'calcBurn','calcCrit','calcScreen','calcHelp'])$(id).onchange=showDamage;
for(const id of ['calcGoal','stressSP','roomSP'])$(id).onchange=clearSpread;
$('optimizeSP').onclick=proposeSpread;
$('discardSP').onclick=clearSpread;
$('applySP').onclick=()=>{
  const set=calculator.proposal;
  if(!set)return;
  const after=lab.mine.map((m,i)=>i===+$('calcOwn').value?set:m);
  calculator.undo={after,team:lab.mine,origin:$('ownOrigin').textContent,example:lab.example,custom:lab.customOwn};
  lab.mine=after;lab.customOwn=true;lab.example=false;
  $('ownOrigin').textContent=set[0]+' updated. Use Send to builder to export your team.';
  clearBattle();refreshLab(true);
  $('spreadResult').textContent='Applied to '+set[0]+' · '+set[5].line;
};
$('undoSP').onclick=()=>{
  const undo=calculator.undo;
  if(!undo||lab.mine!==undo.after)return;
  lab.mine=undo.team;lab.customOwn=undo.custom;lab.example=undo.example;
  $('ownOrigin').textContent=undo.origin;
  calculator.undo=null;clearBattle();refreshLab(true);
  $('spreadResult').textContent='Previous spread restored.';
};
