'use strict';
const calculator={undo:null,proposal:null,models:new Map()};
function forecastFor(day){
  if(calculator.filter!==currentFilter){
    calculator.filter=currentFilter;
    calculator.models.clear();
  }
  const cutoff=day?.slice(0,10)||'9999-12-31';
  if(!calculator.models.has(cutoff))calculator.models.set(cutoff,M.trainForecast(selected,cutoff));
  return calculator.models.get(cutoff);
}
function showForecast(){
  const date=lab.rivalDate?.slice(0,10);
  const model=forecastFor(date);
  const p=model.predict(lab.mine,lab.theirs);
  const scope=date?' before '+date+' UTC':' in the selected history';
  const enough=model.count>=100;
  const title=enough?(100*p).toFixed(1)+'% for you':'Limited history';
  const description=enough?'Based on '+model.count.toLocaleString('en-US')+' pairings'+scope+
    '. The model uses both rosters, moves, abilities and items. It cannot see player skill, chosen leads or point spreads. Treat close calls as even.':
    'Fewer than 100 pairings'+scope+'. Broaden the filters or choose a more recent opponent.';
  $('rosterForecast').innerHTML='<div><small>Roster forecast</small><br><strong>'+esc(title)+'</strong></div><p>'+esc(description)+'</p>';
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
    const x=M.optimize(...calcInput(),goal);
    const {before,after}=x;
    const speed=after.speed>after.target?'Moves first at equal priority':after.speed===after.target?'Speed tie':'Moves second at equal priority';
    const warning=!x.canPass&&goal==='speed'?' Even 32 Speed points cannot pass this target. The optimizer balanced damage and bulk.':'';
    const line=sample=>sample.a.hp+' HP · '+sample.speed+' Speed · deals '+rangeText(sample.out)+' · takes '+rangeText(sample.incoming);
    $('spreadResult').innerHTML='<strong>'+esc(x.set[0])+' · '+esc(x.set[5].line)+'</strong>'+
      '<p><b>Current</b> · '+line(before)+'</p><p><b>Proposed</b> · '+line(after)+'</p>'+
      '<p>'+speed+' against '+after.target+' Speed.'+warning+'</p>'+
      '<small>'+x.checked.toLocaleString('en-US')+' spreads tested for these attacks. Apply to update this team and reset the battle results.</small>';
    calculator.proposal=x.set;
    $('spreadActions').hidden=$('applySP').hidden=false;
  }catch(e){$('spreadResult').textContent=e.message;}
}
for(let n=-6;n<=6;n++)$('calcStage').add(new Option((n>0?'+':'')+n,String(n),false,n===0));
for(const id of ['calcOwn','calcRival'])$(id).onchange=()=>setAttacks();
for(const id of ['calcMove','calcCounter','calcMega','rivalMega','calcWeather','calcTerrain','calcStage','calcSpread',
  'calcBurn','calcCrit','calcScreen','calcHelp'])$(id).onchange=showDamage;
$('calcGoal').onchange=clearSpread;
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
