function drawHistory(){
  chartDays=E.days(selected);
  const windowSize=Number($('period').value);
  if(windowSize)chartDays=chartDays.slice(-windowSize);
  const total=E.aggregate(chartDays);
  const popular=[...total.counts].sort((a,b)=>b[1]-a[1]).map(v=>v[0]);
  if(!lineNames.length)lineNames=popular.slice(0,3);
  const choices=[...new Set([...popular,...lineNames])].sort();
  $('compare').innerHTML=lineNames.map((name,i)=>'<label style="--series:'+colours[i]+'"><select aria-label="Compare Pokémon '+(i+1)+'">'+choices.map(n=>'<option '+(name===n?'selected':lineNames.includes(n)?'disabled':'')+'>'+esc(n)+'</option>').join('')+'</select></label>').join('');
  [...$('compare').querySelectorAll('select')].forEach((el,i)=>el.onchange=()=>{lineNames[i]=el.value;drawHistory();});
  const first=chartDays[0].day,last=chartDays[chartDays.length-1].day;
  $('tally').textContent='M-D sample · '+(first===last?date(last):shortDate(first)+' – '+date(last))+' · '+total.teams+' teams · '+total.events+(total.events===1?' event':' events');
  const provisional=selected.filter(e=>e.basis==='title'&&e.date.slice(0,10)>=first).length;
  $('how').textContent=provisional?provisional+(provisional===1?' event tagged':' events tagged')+' M-D by title only ⓘ':'How the sample was selected';
  $('chartNote').textContent=chartDays.length===1?'One event day selected. Choose all tournaments to compare dates.':'Lines show the share of team sheets. Bars show team counts. Select a day for exact figures. Gaps indicate missing days.';
  if(activeDay<0||activeDay>=chartDays.length)activeDay=chartDays.length-1;
  chart();
  $('daily').innerHTML='<thead><tr><th>Day, UTC</th><th>Events</th><th>Teams</th>'+lineNames.map(n=>'<th>'+esc(n)+'</th>').join('')+'</tr></thead><tbody>'+
    chartDays.map(d=>'<tr><td>'+shortDate(d.day)+'</td><td>'+d.events+'</td><td>'+d.teams+'</td>'+lineNames.map(n=>'<td>'+(d.teams?(d.counts.get(n)||0)+' · '+pct(d.counts.get(n)||0,d.teams):'—')+'</td>').join('')+'</tr>').join('')+'</tbody>';
  const span=Math.floor(chartDays.length/2),moves=E.movers(chartDays);
  if(!moves.length){$('changeNote').textContent='Choose a sample with events in both time periods to compare usage.';$('shifts').innerHTML='';return;}
  const older=chartDays.slice(0,span),newer=chartDays.slice(-span);
  const label=rows=>shortDate(rows[0].day)+(rows.length>1?'–'+shortDate(rows[rows.length-1].day):'')+' ('+E.aggregate(rows).teams+' teams)';
  $('changeNote').textContent=label(older)+' vs '+label(newer)+'. Change in percentage points, weighted by entries.'+(chartDays.length%2?' The middle day is excluded for equal windows.':'');
  const peak=Math.max(1,...moves.map(m=>Math.abs(m.delta)));
  $('shifts').innerHTML=[1,-1].map(dir=>{
    const list=moves.filter(m=>m.delta*dir>0).sort((a,b)=>dir*(b.delta-a.delta)).slice(0,6);
    return '<div class="mover '+(dir<0?'down':'')+'"><h3>'+(dir>0?'Rising':'Falling')+'</h3>'+list.map(m=>'<button data-plot="'+esc(m.name)+'" title="Chart '+esc(m.name)+'"><span>'+esc(m.name)+'</span><small>'+m.prior.toFixed(1)+'% → '+m.recent.toFixed(1)+'%</small><b>'+(m.delta>0?'+':'')+m.delta.toFixed(1)+' pp</b><i style="width:'+Math.abs(m.delta)/peak*100+'%"></i></button>').join('')+'</div>';
  }).join('');
  for(const b of $('shifts').querySelectorAll('button'))b.onclick=()=>{
    const n=b.dataset.plot;lineNames=[n,...lineNames.filter(x=>x!==n)].slice(0,3);
    drawHistory();$('history').scrollIntoView({block:'start'});
  };
}
function inspectDay(i){
  activeDay=i;
  const d=chartDays[i];if(!d)return;
  $('readout').innerHTML='<div><strong>'+date(d.day)+'</strong><small>'+d.events+(d.events===1?' event':' events')+' · '+d.teams+' teams</small></div>'+
    lineNames.map((n,j)=>'<div style="border-color:'+colours[j]+'"><strong>'+esc(n)+'</strong><small>'+pct(d.counts.get(n)||0,d.teams)+' · '+(d.counts.get(n)||0)+' teams</small></div>').join('');
  const marker=$('pointerDay'),band=$('day'+i);if(marker&&band){
    marker.setAttribute('x1',band.dataset.x);marker.setAttribute('x2',band.dataset.x);
  }
}
function chart(){
  const width=Math.max(250,$('plot').clientWidth),simple=width<520;
  const left=37,right=width-24,top=18,base=simple?202:235,h=base+98;
  const count=chartDays.length,dx=(right-left)/Math.max(1,count-1);
  const x=i=>count>1?left+i*dx:(left+right)/2;
  const peak=Math.max(20,...chartDays.flatMap(d=>lineNames.map(n=>E.share(d,n)||0)));
  const ceiling=Math.ceil(peak/20)*20,high=Math.max(1,...chartDays.map(d=>d.teams));
  const y=p=>base-p/ceiling*(base-top);
  const fmt=d=>shortDate(d.day);
  let svg='<svg role="group" aria-label="Daily registration share and team counts" viewBox="0 0 '+width+' '+h+'">';
  for(let p=0;p<=ceiling;p+=ceiling/4)svg+='<path stroke="#dbe5f4" d="M'+left+' '+y(p)+'H'+right+'"/><text x="0" y="'+(y(p)+4)+'">'+p+'%</text>';
  svg+='<line id="pointerDay" stroke="#859bbd" stroke-dasharray="4 4" y1="'+top+'" y2="'+(h-28)+'"/>';
  chartDays.forEach((d,i)=>{
    const xx=x(i),bar=Math.min(32,.58*dx),bh=48*d.teams/high;
    svg+='<rect fill="#b9cff6" rx="2" x="'+(xx-bar/2)+'" width="'+bar+'" y="'+(h-30-bh)+'" height="'+bh+'"/>';
    const every=Math.max(1,Math.ceil(63/dx));
    if(i===count-1||(i%every===0&&(count-1-i)*dx>55))svg+='<text x="'+xx+'" y="'+(h-8)+'" text-anchor="middle">'+fmt(d)+'</text>';
  });
  svg+='<text x="0" y="'+(h-49)+'">N</text>';
  lineNames.forEach((name,j)=>{
    let path='',dots='',start=true;
    chartDays.forEach((d,i)=>{
      const p=E.share(d,name);
      if(p===null){start=true;return;}
      path+=(start?'M':'L')+x(i)+' '+y(p)+' ';start=false;
      dots+='<circle cx="'+x(i)+'" cy="'+y(p)+'" r="'+(dx<12?1.8:3.5)+'" fill="'+colours[j]+'" stroke="white" stroke-width="1"/>';
    });
    svg+='<path d="'+path+'" stroke="'+colours[j]+'" fill="none" stroke-width="2.6" stroke-linejoin="round"/>'+dots;
  });
  chartDays.forEach((d,i)=>{
    const xx=x(i);
    svg+='<rect role="button" aria-label="Inspect '+date(d.day)+'" tabindex="0" fill="transparent" id="day'+i+'" data-i="'+i+'" data-x="'+xx+'" x="'+(xx-dx/2)+'" y="0" height="'+h+'" width="'+dx+'"/>';
  });
  $('plot').innerHTML=svg+'</svg>';
  for(const b of $('plot').querySelectorAll('[data-i]')){
    const update=()=>inspectDay(Number(b.dataset.i));
    b.onpointerenter=update;b.onclick=update;b.onfocus=update;
    b.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();update();}};
  }
  inspectDay(activeDay);
}
let chartTimer;
window.addEventListener('resize',()=>{clearTimeout(chartTimer);chartTimer=setTimeout(()=>{if(historyMode()&&chartDays.length)chart();},100);});
