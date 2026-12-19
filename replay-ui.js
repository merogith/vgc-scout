'use strict';
const review={game:null,step:0,revealed:false,source:'',request:0,series:[],index:0,line:0,guard:''};
const replayPct=v=>v>0&&v<.005?'&lt;1%':v<1&&v>.995?'&gt;99%':Math.round(v*100)+'%';
const Policy=createPolicy65(E,reference6,__SCOUT_MOVEINFO__);
const policyData=data.policy65, decisionModel=policyData.policy;
function turnForecast(turn,slot,set){
  const c=Policy.context(turn,slot);
  const prior=review.game?.turns[review.step]===turn&&slot.startsWith($('focusReplay').value)?review.history:null;
  const choices=Coach8.adjust(Policy.predict(decisionModel,c,set).moves,c.mon,c.opening,prior).filter(m=>m.id!=='switch');
  const mass=choices.reduce((s,m)=>s+m.value,0);
  const other=slot[1]==='1'?'p2':'p1';
  return choices.slice(0,3).map(m=>{
    const recipient=turn.start[other+m.target];
    const label=recipient?recipient.name:Policy.names[m.target];
    return {...m,move:Policy.name(m.id),chance:m.value/mass,label,chosen:!!recipient&&!!c.left&&!!c.right};
  });
}
function forecastRows(turn,slot,set){
  const choices=turnForecast(turn,slot,set);
  if(!choices.length)return '<p class="thinSample">No recorded move fits this position.</p>';
  const line=m=>'<div class="predLine"><span><strong>'+esc(m.move)+'</strong> <b>'+replayPct(m.chance)+'</b></span>'+
    '<span class="arrow65">→</span><span>'+esc(m.label)+(m.chosen?' <b>'+replayPct(m.targetProb)+'</b>':'')+'</span></div>';
  return '<div class="moveCall"><div class="predLine predHead"><span>Move if staying in</span><span></span><span>Target given move</span></div>'+
    line(choices[0])+(choices.length>1?'<details><summary>Other likely moves</summary>'+choices.slice(1).map(line).join('')+'</details>':'')+'</div>';
}
function actionChances(turn,slot){
  const mon=turn.start[slot];
  const foes=Object.entries(turn.start).filter(([k])=>k[1]!==slot[1]).map(([,v])=>v);
  const base=Replay.predict(decisionModel.actions,mon,turn.n);
  return intel.actions(base,intel.probability(data.intel7.switch,mon,foes,turn.n));
}
function actionRow(turn,slot,set){
  const mon=turn.start[slot],model=decisionModel.actions;
  const count=model.groups['mon:'+E.key(mon.name)]?.reduce((a,b)=>a+b,0)||0;
  const p=actionChances(turn,slot);
  const title=count?count.toLocaleString('en-US')+' recorded actions':'General estimate';
  const ranges=p.map((v,i)=>'<i class="chance c'+i+'" style="width:'+(v*100)+'%"></i>').join('');
  const key=p.map((v,i)=>'<span class="chance c'+i+'"><i></i>'+Replay.labels[i]+' <b>'+replayPct(v)+'</b></span>').join('');
  return '<div class="actionRow"><div class="row"><b>'+esc(mon.name)+'</b><small>'+title+'</small></div>'+
    '<div class="actionTrack" aria-hidden="true">'+ranges+'</div><div class="oddsKey">'+key+'</div>'+
    forecastRows(turn,slot,set)+'</div>';
}
function likelyOpening(own,other){
  const model=data.intel7;
  const rivals=other.team.map(m=>m.name),ours=own.team.map(m=>m.name);
  const lead=intel.rank(model.lead,rivals,ours,2);
  const four=intel.rank(model.four,rivals,ours,4);
  const line=(label,rows,table)=>{
    const count=rivals.filter(n=>table.species[intel.id(n)]?.[0]>=16).length;
    const options=rows.slice(0,3).map((row,idx)=>{
      if(!row.support)return '';
      const [a,b]=intel.selectPlan(other.plans,lead,four,row);
      const active=a===Number($('theirFour').value)&&b===Number($('theirLead').value);
      const names=row.slots.map(i=>esc(rivals[i])).join(' + ');
      return '<button type="button" class="pick7" data-plan="'+a+','+b+'" aria-pressed="'+active+'">'+
        '<span>'+(idx+1)+'</span><b>'+names+'</b><span>'+(active?'In use':'Use')+'</span></button>';
    }).join('');
    return '<h4>'+label+'</h4>'+(options||'<p>Insufficient history</p>')+
      '<small>'+count+'/6 species seen at least 16 times · '+table.sides.toLocaleString('en-US')+' team previews</small>';
  };
  return '<div id="preview7"><div class="row"><h3>Likely opponent picks</h3><small>'+
    esc(model.origin)+' · '+model.games.toLocaleString('en-US')+' M-D battles · through '+esc(model.through)+'</small></div>'+
    '<div class="studyGrid"><div>'+line('Lead pair',lead,model.lead)+'</div><div>'+line('Bring four',four,model.four)+'</div></div>'+
    '<p>Select a prediction to load it with the highest-ranked compatible picks. The rankings use both rosters. Only fully revealed fours count toward bring-four estimates. The default plan also considers damage and safe switches.</p></div>';
}
function studyOpening(own,other){
  const turn={n:1,start:{}};
  for(const [side,team] of [['p1',own],['p2',other]]){
    team.ordered.slice(0,2).forEach((i,j)=>{
      turn.start[side+(j?'b':'a')]={name:team.team[i].name,hp:1,fresh:true,previous:-1,bench:true};
    });
  }
  $('openingOdds').innerHTML=likelyOpening(own,other)+'<div class="row"><h3>Opponent’s first turn</h3><a href="#replays">Review replays</a></div>'+
    '<div class="studyGrid">'+other.ordered.slice(0,2).map((i,j)=>actionRow(turn,j?'p2b':'p2a',lab.theirs[i][4])).join('')+'</div>'+
    '<p>For the selected leads. Moves use '+decisionModel.actions.games.toLocaleString('en-US')+' public M-D replays. Target estimates use '+decisionModel.targets.toLocaleString('en-US')+' choices from '+decisionModel.targetGames.toLocaleString('en-US')+' games with two opposing targets. Direct switches use '+data.intel7.switch.decisions.toLocaleString('en-US')+' decisions with a reserve.</p>';
  const buttons=$('preview7').querySelectorAll('button[data-plan]');
  buttons.forEach((button,index)=>{
    button.onclick=()=>{
      const [a,b]=button.dataset.plan.split(',');
      $('theirFour').value=a;updateLeads('their');$('theirLead').value=b;
      previewPlan();
      $('preview7').querySelectorAll('button[data-plan]')[index]?.focus({preventScroll:true});
    };
  });
}
function renderReview(){
  const {game,step,revealed}=review;
  const t=game.turns[step],focus=$('focusReplay').value;
  const before=review.series.slice(0,review.index);
  review.history=Coach8.profile(before.map(x=>x.game),before.map(x=>x.focus));
  $('turnTitle').textContent='Turn '+t.n+' of '+game.turns.length;
  $('prevTurn').disabled=step===0;
  $('nextTurn').disabled=step===game.turns.length-1;
  $('focusTitle').textContent='Side '+focus[1]+' · predicted actions';
  const side=k=>k.slice(0,2);
  const selected=k=>side(k)===focus;
  const slots=Object.keys(t.start).sort();
  const strip=$('turnStrip');
  strip.innerHTML=game.turns.map((turn,i)=>'<button data-turn="'+i+'" aria-label="Turn '+turn.n+'" aria-current="'+(i===step?'step':'false')+'">'+turn.n+'</button>').join('');
  const current=strip.children[step];
  strip.scrollLeft+=current.getBoundingClientRect().left-strip.getBoundingClientRect().left-strip.clientWidth/2+current.clientWidth/2;
  $('turnBoard').innerHTML=['p1','p2'].map(k=>'<div>'+['a','b'].map((slot,i)=>{
    const x=t.start[k+slot];
    const hp=x?Math.round(x.hp*100):0;
    return '<div><small>Side '+k[1]+' · '+(i?'right':'left')+'</small><div class="position"><b>'+esc(x?.name||'Empty slot')+
      '</b><span>'+(x?hp+'%':'')+'</span></div><div class="hpTrack"><i style="width:'+hp+'%"></i></div></div>';
  }).join('')+'</div>').join('');
  $('actionOdds').innerHTML=slots.filter(selected).map(k=>actionRow(t,k)).join('');
  coachRender8(t,focus);
  $('showActions').setAttribute('aria-expanded',String(revealed));
  $('showActions').textContent=revealed?'Hide actions':'Reveal actions';
  $('turnEvents').hidden=!revealed;
  $('turnEvents').replaceChildren();
  if(revealed){
    const events=t.actions.map(a=>{
      const mon=t.start[a.id],p=actionChances(t,a.id);
      const guess=turnForecast(t,a.id)[0];
      const check=selected(a.id)&&a.type!==3&&guess?'<small>Predicted '+esc(guess.move)+' → '+esc(guess.label)+'</small>':'';
      const target=Policy.mode(E.key(a.move));
      const actual=a.type===3?'':target==='one'?a.target:Policy.names[target];
      const note=selected(a.id)&&a.type>=0?'<small>'+Replay.labels[a.type]+' · '+replayPct(p[a.type])+' estimated</small>':'';
      return '<li><b class="'+(a.id[1]==='2'?'rightSide':'')+'">'+a.id[1]+' · '+esc(mon.name)+'</b><span>'+esc(a.move)+(actual?' → '+esc(actual):'')+'</span>'+note+check+'</li>';
    });
    $('turnEvents').innerHTML='<ol>'+events.join('')+'</ol><p>'+esc(t.events.map(x=>'Side '+x.id[1]+' · '+x.detail).join(' / '))+'</p>';
    if(!events.length&&!t.events.length)$('turnEvents').textContent='No recorded action this turn.';
  }
}
function goTurn(n){
  if(!review.game?.turns[n])return;
  review.step=n;review.revealed=false;review.line=0;review.guard='';$('fullRecord').open=false;renderReview();
}
function loadRecord(log,source,id,append=false){
  const game=Replay.parse(log);
  if(append)Coach8.append(review.series.map(x=>x.game),game);
  const focus=$('focusReplay').value;
  if(!append){review.series=[];$('builder8').checked=false;}
  review.series.push({game,source,id,focus});
  $('replayInput').value='';
  showGame8(review.series.length-1);
}
function showGame8(index){
  if(!review.series[index])return;
  review.index=index;
  const {game,source,id,focus}=review.series[index];
  $('focusReplay').value=focus;
  review.game=game;
  $('replayStatus').textContent='';
  $('replaySource').textContent=game.tier+' · '+source;
  if(id&&Replay.publicId(id)){
    const a=document.createElement('a');
    a.href='https://replay.pokemonshowdown.com/'+Replay.publicId(id);
    a.target='_blank';a.rel='noopener noreferrer';a.textContent='Original replay ↗';
    $('replaySource').append(' · ',a);
  }
  const outcome=game.winner==='tie'?'Draw':game.winner?'Side '+game.winner[1]+' won':'Result unavailable';
  const totals=['p1','p2'].map((k,i)=>{
    const plays=game.turns.flatMap(t=>t.actions.filter(a=>a.id.startsWith(k)));
    const counts=Replay.labels.map((label,j)=>label+' '+plays.filter(a=>a.type===j).length);
    return '<p><b>Side '+(i+1)+'</b> · '+esc(game.seen[i].join(', '))+'<br>'+counts.join(' · ')+'</p>';
  });
  const drops=game.turns.filter(t=>t.faints.length).map(t=>'Turn '+t.n+' · '+t.faints.join(' and '));
  $('replaySummary').innerHTML='<p><b>'+outcome+'</b> · '+game.turns.length+' turns</p>'+totals.join('')+
    (drops.length?'<p><b>Knockouts</b><br>'+drops.map(esc).join('<br>')+'</p>':'');
  const m=decisionModel.actions,feed=policyData.feed;
  const sourceLabel=policyData.exported?'Databricks':'Daily model';
  $('replaySample').textContent=sourceLabel+' · '+m.games.toLocaleString('en-US')+' replays · through '+policyData.through+
    (feed.state==='deferred'?' · Last collection deferred':'');
  $('replayMethod').textContent='The model uses '+m.games.toLocaleString('en-US')+' public M-D replays from '+policyData.fromDay+' through '+policyData.through+
    '. Switch rates use '+data.intel7.games.toLocaleString('en-US')+' public M-D battles, including HP, reserves, opposing types and previous actions. Pivots count as moves. Switch means a direct substitution. '+
    'Move rankings use the starting board and moves revealed so far. The target model learned from '+decisionModel.targets.toLocaleString('en-US')+' choices across '+decisionModel.targetGames.toLocaleString('en-US')+' battles. Target percentages assume the specified move. A slot can change occupant. Automatic spread and self targets follow the move. '+
    'Hidden sets, speed, redirection and player intent can change the result. Unrecognized actions are excluded. Public replays can also appear in training. Local imports stay in this tab.';
  goTurn(0);
}
function defaultRecord(){
  ++review.request;
  $('replayInput').value='';
  loadRecord(data.example6.log,'Public example',data.example6.id);
}
$('sampleReplay').onclick=defaultRecord;
$('prevTurn').onclick=()=>goTurn(review.step-1);
$('nextTurn').onclick=()=>goTurn(review.step+1);
$('focusReplay').onchange=()=>{
  review.series[review.index].focus=$('focusReplay').value;
  goTurn(review.step);
};
$('showActions').onclick=()=>{review.revealed=!review.revealed;renderReview();};
$('turnStrip').onclick=e=>{
  if(e.target.dataset.turn===undefined)return;
  goTurn(+e.target.dataset.turn);
  $('turnStrip').children[review.step].focus({preventScroll:true});
};
async function readRecord(file,append=false){
  const req=++review.request;
  try{
    let log=$('replayInput').value.trim(),origin='Pasted log',id;
    if(append&&!log)throw Error('Paste the next replay link, log or JSON above, then choose Add next game.');
    if(file){
      if(file.size>1000000)throw Error('Choose a file up to 1 MB.');
      log=await file.text();origin='Local file';
    }else if((id=Replay.publicId(log))){
      $('replayStatus').textContent='Loading public replay…';
      try{
        const res=await fetch('https://replay.pokemonshowdown.com/'+id+'.json',
          {credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(15000)});
        if(!res.ok||Number(res.headers.get('Content-Length'))>1000000)throw Error();
        const json=await res.json();
        if(json.private||json.password||json.id!==id)throw Error();
        log=json.log;origin='Public replay';
      }catch{throw Error('Could not load this public replay. Paste the battle log or open a saved file instead.');}
    }else if(/^https?:/i.test(log))throw Error('Use a public replay.pokemonshowdown.com link or paste the log.');
    if(review.request===req)loadRecord(log,origin,id,append);
  }catch(error){if(review.request===req)$('replayStatus').textContent=error.message;}
}
$('readReplay').onclick=()=>readRecord();
$('nextGame8').onclick=()=>readRecord(null,true);
$('replayFile').onchange=()=>{
  const file=$('replayFile').files[0];
  if(file)readRecord(file);
  $('replayFile').value='';
};
