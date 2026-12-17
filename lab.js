const reference6=__SCOUT_REFERENCE__;
const Replay=createReplays(reference6);
const M=createMatchups(E,reference6,data.context6.actions);
const lab={mine:null,theirs:null,report:null,presets:[],signature:'',editing:'',epoch:0,round:0};
const rosterKey=sets=>sets.map(m=>m[0]).sort().join('|');
function showSets(id,sets){
  $(id).innerHTML='<div class="roster">'+sets.map(m=>'<span>'+esc(m[0])+'</span>').join('')+'</div>'+
    '<details><summary>Inspect sets</summary>'+sets.map(([n,item,ability,nature,moves,points])=>
    '<p><b>'+esc(n)+'</b> · '+esc([item,ability,nature,points?.line].filter(Boolean).join(' · '))+'<br>'+esc(moves.join(' / '))+'</p>').join('')+'</details>';
}
function tournamentOpponents(){
  const groups=new Map();
  for(const s of sheets){
    if(E.sheetIssue(s.mons))continue;
    const id=rosterKey(s.mons);
    if(!groups.has(id))groups.set(id,{s,count:0});
    const group=groups.get(id);group.count++;
    if((s.place||99999)<(group.s.place||99999))group.s=s;
  }
  lab.presets=[...groups.values()].sort((a,b)=>b.count-a.count||(a.s.place||99999)-(b.s.place||99999)).slice(0,40);
  const el=$('opponent');
  el.replaceChildren();
  lab.presets.forEach(({s,count},i)=>el.add(new Option((i+1)+' · '+count+(count===1?' sheet':' sheets')+' · '+s.names.join(' / '),String(i))));
  const different=lab.presets.findIndex(p=>rosterKey(p.s.mons)!==rosterKey(lab.mine));
  el.value=String(Math.max(different,0));loadOpponent();
}
function loadOpponent(){
  const p=lab.presets[Number($('opponent').value)];
  if(!p){lab.theirs=[];$('rivalOrigin').textContent='No valid sheet. Paste an opponent or broaden the filters.';return;}
  lab.theirs=p.s.mons;
  lab.rivalDate=p.s.event.date;
  $('rivalOrigin').innerHTML='One submitted set of six · <a target="_blank" rel="noopener" href="'+url(p.s.event)+'">'+esc(shortDate(p.s.event.date))+' standings ↗</a>';
}
function loadOwn(){
  lab.customOwn=false;
  lab.example=false;
  const locked=core.map(n=>chosenSets.get(n)).filter(Boolean);
  if(locked.length===6){
    lab.mine=locked;$('ownOrigin').textContent='Your six and their current sets from the builder.';
    return;
  }
  const b=E.build(fit(),core,$('strategy').value,'',chosenSets)[0];
  if(b){
    lab.mine=b.sets;
    const tentative=b.notes.filter(note=>note.includes('Provisional')).length;
    $('ownOrigin').textContent=core.length+' builder picks kept · '+(6-locked.length)+' suggested sets for this test.'+
      (tentative?' Check '+tentative+' provisional sets without tournament examples.':'');
  }else{
    lab.example=true;
    lab.mine=sheets[0].mons;
    $('ownOrigin').textContent='Example sheet. Your current picks could not be completed with this filter.';
  }
}
function enterLab(){
  const builder=JSON.stringify([core,[...chosenSets.values()],$('strategy').value]);
  const signature=JSON.stringify([currentFilter,builder]);
  if(lab.signature===signature&&lab.report)return;
  const saved=lab.customRival?lab.theirs:null,savedDate=lab.rivalDate;
  if(!lab.customOwn||lab.builder!==builder)loadOwn();
  lab.builder=builder;
  lab.signature=signature;
  tournamentOpponents();
  if(saved){
    lab.theirs=saved;lab.rivalDate=savedDate;$('opponent').selectedIndex=-1;
    $('rivalOrigin').textContent='Pasted opponent · previous sets kept.';
  }
  refreshLab();
}
function refreshLab(keepCalc=false){
  showSets('ownSet',lab.mine);showSets('rivalSet',lab.theirs);
  lab.report=null;$('labStatus').textContent='';
  try{
    const reason=E.sheetIssue(lab.mine)||E.sheetIssue(lab.theirs);
    if(reason)throw Error(reason+' Paste a corrected team to continue.');
    lab.report=M.analyze(lab.mine,lab.theirs);
  }
  catch(e){$('labStatus').textContent=e.message;$('tested').hidden=true;return;}
  $('tested').hidden=false;
  for(const side of ['our','their']){
    const {team,plans}=sideInfo(side);
    const el=$(side+'Four');el.replaceChildren();
    plans.forEach((p,i)=>el.add(new Option((i+1)+' · '+p.four.map(n=>team[n].name).join(' / '),String(i))));
    updateLeads(side);
  }
  drawPressure();previewPlan();refreshCalculator(keepCalc);
}
function sideInfo(side){
  const r=lab.report,ours=side==='our';
  const team=ours?r.a:r.b,plans=ours?r.plans:r.rivals;
  const plan=plans[Number($(side+'Four').value)||0];
  const ordered=M.order(plan,Number($(side+'Lead').value)||0);
  const reversed=$(side+'Back').getAttribute('aria-pressed')==='true';
  if(reversed)[ordered[2],ordered[3]]=[ordered[3],ordered[2]];
  return {team,plans,plan,ordered,reversed};
}
function updateLeads(side){
  $(side+'Back').setAttribute('aria-pressed','false');
  const {team,plan}=sideInfo(side),el=$(side+'Lead');
  el.replaceChildren();
  plan.pairs.forEach((p,i)=>el.add(new Option(p.lead.map(n=>team[n].name).join(' + '),String(i))));
}
function previewPlan(){
  lab.epoch++;$('trials').textContent='';$('simulate').disabled=false;
  lab.round++;$('leadResults').textContent='';$('compareLeads').disabled=false;
  const r=lab.report,omitted=[],passive=[];
  for(const side of ['our','their']){
    const {team,ordered}=sideInfo(side);
    const chosen=ordered.map(i=>team[i]);
    const line=(name,rows)=>'<div class="pickLine"><span>'+name+'</span><b>'+rows.map(p=>esc(p.name)).join(' + ')+'</b></div>';
    $(side+'Picks').innerHTML=line('Lead',chosen.slice(0,2))+line('Reserves · first to last',chosen.slice(2));
    for(const p of chosen){
      omitted.push(...p.skipped);
      if(!p.moves.length)passive.push(p.name);
    }
  }
  const names=a=>[...new Set(a)].join(', ');
  const flags=['Base forms in the matrix. Trials use one eligible Mega per side, selected abilities and items, natures and supplied spreads. Missing spreads assume 11 points per stat.'];
  if(omitted.length)flags.push('Moves omitted · '+names(omitted)+'.');
  if(passive.length)flags.push('No modeled attack · '+names(passive)+'.');
  $('modelWarning').textContent=flags.join(' ');
  const own=sideInfo('our'),other=sideInfo('their'),answers=[];
  studyOpening(other.ordered.slice(0,2).map(i=>other.team[i]));
  for(const j of other.ordered){
    const picks=own.ordered.map(i=>({i,attack:r.matrix[i][j],risk:r.threats[j][i]}));
    picks.sort((a,b)=>(b.attack.expected-.65*b.risk.expected)-(a.attack.expected-.65*a.risk.expected));
    const top=picks[0];answers.push({...top,j,edge:top.attack.expected-.65*top.risk.expected});
  }
  answers.sort((a,b)=>a.edge-b.edge);
  const tough=answers[0],best=answers[3];
  const pair=own.plan.pairs[Number($('ourLead').value)||0];
  const pairName=ids=>ids.map(i=>esc(r.b[i].name)).join(' + ');
  $('leadCoverage').innerHTML='<h3>How your leads match up</h3><small>Three possible opposing openings · estimates before switches</small>'+
    '<ul>'+pair.openings.map(o=>'<li><span>'+pairName(o.lead)+'</span><b class="'+(o.edge<-.2?'danger':o.edge>.2?'good':'')+'">'+
      (o.edge<-.2?'Under pressure':o.edge>.2?'Favorable':'Even')+'</b></li>').join('')+'</ul>'+
    (pair.megas.length?'<small>Projected Mega · '+esc(own.team[pair.megas[0]].evolved.form)+'</small>':'');
  const explain=x=>x.attack.expected?esc(r.a[x.i].name)+' can pressure '+esc(r.b[x.j].name)+' with '+esc(x.attack.move.label)+' ('+x.attack.mult+'×).':'None of your four has a modeled hit into '+esc(r.b[x.j].name)+'.';
  const support=own.ordered.slice(0,2).map(i=>r.a[i]).flatMap(p=>p.tools.concat(p.fake?['fakeout']:[]));
  const tools=names(support.map(t=>({tailwind:'Tailwind',trickroom:'Trick Room',fakeout:'Fake Out',followme:'Follow Me',ragepowder:'Rage Powder',helpinghand:'Helping Hand',protect:'Protect',detect:'Detect'})[t]));
  $('keyThreat').innerHTML='<strong>Hardest target · '+esc(r.b[tough.j].name)+'</strong><p>'+explain(tough)+' '+explain(best)+'</p>'+
    (tools?'<p>Opening tools · '+esc(tools)+'</p>':'<p>No modeled opening support on this pair. Check the speed matchup.</p>');
}
function drawPressure(){
  const {a,b,matrix,threats}=lab.report;
  $('pressure').innerHTML='<thead><tr><th>Attacker</th>'+b.map(p=>'<th>'+esc(p.name)+'</th>').join('')+'</tr></thead><tbody>'+
    a.map((p,i)=>'<tr><td>'+esc(p.name)+'</td>'+matrix[i].map((hit,j)=>{
      const x=hit.mult,cls=x===null?'':x===0?'immune':x<1?'resist':x===4?'double':x>1?'weak':'';
      const label=hit.move?hit.move.label+' · '+x+'×':'No attack';
      return '<td class="'+cls+'"><button data-cell="'+i+','+j+'" title="'+esc(label)+'" aria-label="'+esc(p.name+' into '+b[j].name+' · '+label)+'">'+(x===null?'—':x+'×')+'</button></td>';
    }).join('')+'</tr>').join('')+'</tbody>';
  const buttons=$('pressure').querySelectorAll('button');
  for(const button of buttons)button.onclick=()=>{
    for(const el of buttons)el.setAttribute('aria-pressed',el===button?'true':'false');
    const [i,j]=button.dataset.cell.split(',').map(Number);
    const line=(p,q,hit)=>'<strong>'+esc(p.name)+'</strong> → '+esc(q.name)+' · '+(hit.move?esc(hit.move.label)+' ('+esc(hit.move.type)+', '+hit.mult+'×)':'No modeled attack');
    $('comparison').innerHTML=line(a[i],b[j],matrix[i][j])+'<br>'+line(b[j],a[i],threats[j][i]);
  };
  buttons[0].click();
}
for(const side of ['our','their']){
  $(side+'Four').onchange=()=>{updateLeads(side);previewPlan();};
  $(side+'Lead').onchange=previewPlan;
  $(side+'Back').onclick=()=>{
    const button=$(side+'Back');
    button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
    previewPlan();
  };
}
$('opponent').onchange=()=>{lab.customRival=false;loadOpponent();refreshLab();};
$('trialCount').onchange=previewPlan;
$('autoSwitch').onchange=previewPlan;
$('fromBuilder').onclick=()=>{loadOwn();refreshLab();};
$('saveBuilder').onclick=()=>{
  applyRoster(lab.mine.map(m=>m[0]),lab.mine,'Matchup team');
  location.hash='builder';
};
function editLab(side){
  lab.editing=side;
  $('labPasteTitle').textContent=side==='mine'?'Your team':'Opponent’s team';
  $('labPaste').value=E.exportText(lab[side]);$('labError').textContent='';
  $('labModal').showModal();$('labPaste').focus();$('labPaste').select();
}
$('pasteOwn').onclick=()=>editLab('mine');
$('pasteRival').onclick=()=>editLab('theirs');
$('labApply').onclick=()=>{
  try{
    const edited=M.parse($('labPaste').value,fit());
    lab[lab.editing]=edited;
    if(lab.editing==='mine'){lab.customOwn=true;lab.example=false;}
    if(lab.editing==='theirs'){lab.rivalDate=null;lab.customRival=true;$('opponent').selectedIndex=-1;}
    $(lab.editing==='mine'?'ownOrigin':'rivalOrigin').textContent='Pasted roster · missing moves filled from the selected sample.';
    $('labModal').close();refreshLab();
    if(location.hash==='#battles')enterBattle();
  }catch(e){$('labError').textContent=e.message;}
};
$('simulate').onclick=()=>{
  const epoch=++lab.epoch,box=$('trials'),count=Number($('trialCount').value);
  $('simulate').disabled=true;box.textContent='Testing both plans…';
  setTimeout(()=>{
    if(epoch!==lab.epoch)return;
    try{
      const r=M.simulate(lab.report,sideInfo('our').ordered,sideInfo('their').ordered,count,182,{switching:$('autoSwitch').checked});
      const pct=n=>(100*n/count).toFixed(1)+'%';
      box.innerHTML='<div class="scoreline"><strong>You · '+r.wins+' wins ('+pct(r.wins)+')</strong><span>'+r.draws+' draws</span><strong>Opponent · '+r.losses+' wins ('+pct(r.losses)+')</strong></div>'+
        '<div class="outcomes"><span style="width:'+pct(r.wins)+'"></span><span style="width:'+pct(r.draws)+'"></span><span style="width:'+pct(r.losses)+'"></span></div>'+
        '<small>'+count+' trials · '+(r.turns/count).toFixed(1)+' turns on average · '+r.switches+' tactical switches in total · seed '+r.seed+'</small>'+
        '<details><summary>First simulation · turn log</summary><ol>'+r.trace.map(t=>'<li>Turn '+t.turn+' · '+t.remaining.join(' vs ')+' left'+t.notes.map(n=>'<small>'+esc(n)+'</small>').join('')+'</li>').join('')+'</ol></details>';
    }catch(e){box.textContent=e.message;}
    finally{$('simulate').disabled=false;}
  },35);
};
$('compareLeads').onclick=async()=>{
  const id=++lab.round,box=$('leadResults'),own=sideInfo('our'),other=sideInfo('their'),rows=[];
  $('compareLeads').disabled=true;
  try{
    for(let i=0;i<6;i++){
      box.textContent='Comparing lead pair '+(i+1)+' of 6…';
      await new Promise(resolve=>setTimeout(resolve,12));
      if(id!==lab.round)return;
      rows.push(M.tryLead(lab.report,own.plan,i,other.ordered,own.reversed,{switching:$('autoSwitch').checked}));
    }
    rows.sort((a,b)=>b.wins-a.wins||a.losses-b.losses);
    box.innerHTML='<h3>Lead comparison</h3><p>100 trials per pair against the same opponent plan. Results show wins, losses and draws. Small gaps can be random. Select a pair to use it.</p>'+
      rows.map(row=>'<button data-pair="'+row.index+'" aria-pressed="'+(String(row.index)===$('ourLead').value)+'"><span>'+row.lead.map(i=>esc(own.team[i].name)).join(' + ')+'</span><b>'+row.wins+' W · '+row.losses+' L · '+row.draws+' D</b><i style="width:'+row.wins+'%"></i></button>').join('');
    for(const button of box.querySelectorAll('button'))button.onclick=()=>{
      $('ourLead').value=button.dataset.pair;previewPlan();$('simulate').click();
    };
  }catch(e){box.textContent=e.message;}
  finally{if(id===lab.round)$('compareLeads').disabled=false;}
};
