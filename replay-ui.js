'use strict';
const review={game:null,step:0,revealed:false,source:'',request:0};
const replayPct=v=>v>0&&v<.005?'&lt;1%':v<1&&v>.995?'&gt;99%':Math.round(v*100)+'%';
function actionRow(mon,n){
  const model=data.context6.actions;
  const count=model.groups['mon:'+E.key(mon.name)]?.reduce((a,b)=>a+b,0)||0;
  const p=Replay.predict(model,mon,n);
  const title=count?count+' recorded actions':'General estimate';
  const ranges=p.map((v,i)=>'<i class="chance c'+i+'" style="width:'+(v*100)+'%"></i>').join('');
  const key=p.map((v,i)=>'<span class="chance c'+i+'"><i></i>'+Replay.labels[i]+' <b>'+replayPct(v)+'</b></span>').join('');
  return '<div class="actionRow"><div class="row"><b>'+esc(mon.name)+'</b><small>'+title+'</small></div>'+
    '<div class="actionTrack" aria-hidden="true">'+ranges+'</div><div class="oddsKey">'+key+'</div></div>';
}
function studyOpening(lead){
  $('openingOdds').innerHTML='<div class="row"><h3>Opponent’s first turn</h3><a href="#replays">Review replays</a></div>'+
    '<div class="studyGrid">'+lead.map(x=>actionRow({name:x.name,hp:1,previous:-1,bench:true},1)).join('')+'</div>'+
    '<p>Based on '+data.context6.actions.games+' public M-D training replays. These are species tendencies. The exact moves, rival team and player may differ.</p>';
}
function renderReview(){
  const {game,step,revealed}=review;
  const t=game.turns[step],focus=$('focusReplay').value;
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
  $('actionOdds').innerHTML=slots.filter(selected).map(k=>actionRow(t.start[k],t.n)).join('');
  $('showActions').setAttribute('aria-expanded',String(revealed));
  $('showActions').textContent=revealed?'Hide actions':'Reveal actions';
  $('turnEvents').hidden=!revealed;
  $('turnEvents').replaceChildren();
  if(revealed){
    const events=t.actions.map(a=>{
      const mon=t.start[a.id],p=Replay.predict(data.context6.actions,mon,t.n);
      const note=selected(a.id)&&a.type>=0?'<small>'+Replay.labels[a.type]+' · '+replayPct(p[a.type])+' estimated</small>':'';
      return '<li><b class="'+(a.id[1]==='2'?'rightSide':'')+'">'+a.id[1]+' · '+esc(mon.name)+'</b><span>'+esc(a.move)+(a.target?' → '+esc(a.target):'')+'</span>'+note+'</li>';
    });
    $('turnEvents').innerHTML='<ol>'+events.join('')+'</ol><p>'+esc(t.events.map(x=>'Side '+x.id[1]+' · '+x.detail).join(' / '))+'</p>';
    if(!events.length&&!t.events.length)$('turnEvents').textContent='No recorded action this turn.';
  }
}
function goTurn(n){
  if(!review.game?.turns[n])return;
  review.step=n;review.revealed=false;$('fullRecord').open=false;renderReview();
}
function loadRecord(log,source,id){
  const game=Replay.parse(log);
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
  const m=data.context6.actions;
  $('replayMethod').textContent='Databricks learned from '+m.games+' public M-D doubles replays sampled on '+data.context6.date+
    '. The model uses species, opening turn, HP band, possible reserves and the previous action. A switch means a direct substitution. Pivots count as moves. Forced replacements and unknown actions are excluded. '+
    'On '+m.heldOut+' later uploads it classified '+m.hits[1]+' of '+m.tested+' observed actions correctly. Always choosing attack gave '+m.hits[0]+'. '+
    'These estimates are less reliable in other formats. They do not model hidden moves, exact speed, player identity or opponent intentions.';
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
$('focusReplay').onchange=renderReview;
$('showActions').onclick=()=>{review.revealed=!review.revealed;renderReview();};
$('turnStrip').onclick=e=>{
  if(e.target.dataset.turn===undefined)return;
  goTurn(+e.target.dataset.turn);
  $('turnStrip').children[review.step].focus({preventScroll:true});
};
async function readRecord(file){
  const req=++review.request;
  try{
    let log=$('replayInput').value.trim(),origin='Pasted log',id;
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
    if(review.request===req)loadRecord(log,origin,id);
  }catch(error){if(review.request===req)$('replayStatus').textContent=error.message;}
}
$('readReplay').onclick=()=>readRecord();
$('replayFile').onchange=()=>{
  const file=$('replayFile').files[0];
  if(file)readRecord(file);
  $('replayFile').value='';
};
