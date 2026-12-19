'use strict';
const Coach8=createCoach8(E,reference6,Policy,decisionModel,M,intel,data.intel7.switch);
function coachRender8(t,foe){
  const us=foe==='p1'?'p2':'p1',name=k=>t.start[k]?.name||'';
  const sets=$('builder8').checked?[...chosenSets.values()]:[];
  const result=Coach8.plan(t,us,{sets,guard:review.guard,profile:review.history});
  const {plans,threats,guard,foes}=result;
  const target=x=>x.id==='switch'?x.target:name(x.target)||Policy.names[x.target]||'';
  const pct=x=>Math.round(x*100)+'%';
  const games=review.series;
  $('series8').innerHTML=games.length>1?games.map((g,i)=>'<button data-game="'+i+'" aria-pressed="'+(i===review.index)+'">Game '+(i+1)+'</button>').join(''):'';
  $('clearSeries8').hidden=games.length<2;
  $('nextGame8').disabled=games.length>=3;
  const history=review.history.openings;
  $('seriesRead').innerHTML=history.length?'<b>Earlier openings</b> '+history.map((p,i)=>'<p>Game '+(i+1)+' · '+p.map(x=>esc(x.name)+' used '+esc(x.move||'an unrecorded action')).join(' / ')+'</p>').join('')+
    '<small>Earlier moves have extra weight in the opponent forecast. Check the opponent side for each game if players swapped places.</small>':'';
  $('coachTitle8').textContent='Turn coach · Side '+us[1];
  $('guard8').innerHTML='<option value="">Normal play</option>'+foes.map(k=>'<option value="'+k+'">'+esc(name(k))+' protects</option>').join('');
  $('guard8').value=guard;
  const risk=threats[0],change=result.reserves.find(m=>risk&&
    E.mult(risk.type,m.mega||m.name)!=null&&E.mult(risk.type,m.mega||m.name)<E.mult(risk.type,name(risk.to)));
  const notes=[guard?name(guard)+' protects in this scenario.':'',
    risk?'Watch for '+name(risk.from)+' using '+risk.move+(risk.spread&&Object.keys(t.start).filter(k=>k.startsWith(us)).length>1?' against both slots.':' into '+name(risk.to)+'.'):'',
    change?change.name+' takes less from '+risk.type+' attacks by typing.':'',
    t.field.room?'Trick Room is active.':'',
    t.field.tailwind[us]?'Your Tailwind is active.':'',
    t.field.tailwind[foe]?'Their Tailwind is active.':'',
    t.field.terrain?({Grass:'Grassy',Fairy:'Misty',Psychic:'Psychic',Electric:'Electric'})[t.field.terrain]+' Terrain.':''];
  $('coachRead').textContent=notes.filter(Boolean).join(' ');
  const matched=Object.keys(t.start).filter(k=>k.startsWith(us)&&sets.some(x=>E.key(x[0])===E.key(name(k)))).length;
  $('coachBasis').textContent=($('builder8').checked?(matched?matched+' active builder set'+(matched===1?'':'s')+' matched. ':'No active builder sets matched. '):'')+
    'Likely moves are inferred. Damage assumes a hit against the current target.'+
    (result.missing.length?' No supported move for '+result.missing.map(name).join(' or ')+'.':'');
  if(!plans[review.line])review.line=0;
  const current=plans[review.line];
  const move=x=>'<span class="route8"><b>'+esc(name(x.slot))+'</b><span>'+esc(x.move)+(x.assumed?' <em>likely</em>':'')+
    '</span><span class="recipient8">→ '+esc(target(x))+'</span></span>';
  $('coachPlans').innerHTML=plans.map((p,i)=>'<button type="button" data-line="'+i+'" aria-pressed="'+(i===review.line)+'"><span class="lineTitle8">'+
    (i?'Alternative':'Suggested play')+'</span>'+p.actions.map(move).join('')+'</button>').join('')||
    '<p>No supported action fits this scenario. Try normal play or supply matching sets in Team builder.</p>';
  const chart=k=>{
    const v=current.damage[k],hp=t.start[k].hp;
    return '<div class="damage8"><b>'+esc(name(k))+'</b><span class="bar8"><i style="width:'+pct(v)+'"></i><i style="width:'+pct(Math.max(0,hp-v))+'"></i></span>'+
      '<span>'+(guard===k?'Protect':pct(hp)+' → '+pct(Math.max(0,hp-v)))+'</span></div>';
  };
  const explain=x=>{
    const hits=x.hits.map(h=>esc(name(h.slot))+' '+pct(h.min)+'–'+pct(h.max)).join(', ');
    return '<li><b>'+esc(x.move)+'</b> '+(hits?'· '+hits+'. ':'')+esc(x.reason)+'</li>';
  };
  $('coachImpact').innerHTML=current?'<div><h4>Estimated HP after hits</h4>'+foes.map(chart).join('')+
    '</div><ul>'+current.actions.map(explain).join('')+'</ul>':'';
  const full=Coach8.report(review.game,us,review.game.turns.length);
  const flags=full.flags.map(f=>'<button data-review-turn="'+(f.turn-1)+'"><b>Turn '+f.turn+' · '+esc(f.name)+'</b><span>'+esc(f.text)+'</span></button>').join('');
  const tips=full.tips.slice(0,4).map(x=>'<p><b>'+esc(x.name)+' · '+x.count+(x.count===1?' flag':' flags')+'</b> '+esc(x.text)+'</p>').join('');
  $('coachReport').innerHTML='<h3>Side '+us[1]+' · Turns to revisit</h3>'+(flags?'<p>Check these plays in context. A blocked move can still be a good decision.</p>'+flags+
    '<h3>Practice with this team</h3>'+tips+'<p><a href="#builder">Edit your team</a> or <a href="#matchups">compare a matchup</a>. Your current builder team stays in place.</p>':
    '<p>No clear warning signs were recorded. Compare your choices with the alternatives above.</p>');
  const feedback=$('coachFeedback');
  feedback.replaceChildren();
  if(review.revealed){
    const recorded=t.actions.filter(a=>a.id.startsWith(us));
    const comparison=recorded.map(a=>{
      const pick=current?.actions.find(x=>x.slot===a.id);
      const label=a.type===3?'':Policy.mode(E.key(a.move))==='one'?a.target:Policy.names[Policy.mode(E.key(a.move))];
      return '<p><b>'+esc(name(a.id))+'</b> used '+esc(a.move)+(label?' → '+esc(label):'')+
        (pick?'. Selected plan · '+esc(pick.move)+' → '+esc(target(pick)):'')+'</p>';
    }).join('');
    const warnings=full.flags.filter(f=>f.turn===t.n).map(f=>'<p class="flag8"><b>'+esc(f.name)+'</b> '+esc(f.text)+'</p>').join('');
    feedback.innerHTML='<h3>Review your play</h3>'+(comparison||'<p>No move recorded for this side.</p>')+warnings;
  }
}
$('coachPlans').onclick=e=>{
  const button=e.target.closest('button[data-line]');
  if(!button)return;
  review.line=+button.dataset.line;
  coachRender8(review.game.turns[review.step],$('focusReplay').value);
  $('coachPlans').children[review.line]?.focus({preventScroll:true});
};
$('guard8').onchange=()=>{
  review.guard=$('guard8').value;review.line=0;
  coachRender8(review.game.turns[review.step],$('focusReplay').value);
};
$('builder8').onchange=()=>{review.line=0;coachRender8(review.game.turns[review.step],$('focusReplay').value);};
$('coachReport').onclick=e=>{
  const b=e.target.closest('button[data-review-turn]');
  if(!b)return;
  goTurn(+b.dataset.reviewTurn);review.revealed=true;renderReview();
  $('turnTitle').scrollIntoView({block:'start'});
  $('turnStrip').children[review.step]?.focus({preventScroll:true});
};
$('series8').onclick=e=>{
  const button=e.target.closest('button[data-game]');
  if(!button)return;
  ++review.request;showGame8(+button.dataset.game);
  $('series8').children[review.index]?.focus({preventScroll:true});
};
$('clearSeries8').onclick=defaultRecord;
