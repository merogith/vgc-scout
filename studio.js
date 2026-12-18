let chosenSets=new Map(),historyState=null,currentFilter=null,model=null,setOrigin='',alternative=0;
let lineNames=[],activeDay=-1,chartDays=[];
const colours=['#1946ca','#007f6d','#ba481b'];
const historyMode=()=>location.hash==='#trends';
const displayName=n=>esc(E.species(n)?.[1].join(' / ')||'Unknown type');
const fit=()=>model||(model=E.train(sheets));
function applyRoster(names,sets,origin){
  historyState={names:core.slice(),sets:new Map(chosenSets),origin:setOrigin};
  core=names.slice();chosenSets=new Map(sets.map(m=>[m[0],m]));setOrigin=origin;
  $('search').value='';page=0;redraw();
}
$('undo').onclick=()=>{
  if(!historyState)return;
  core=historyState.names;chosenSets=historyState.sets;setOrigin=historyState.origin;
  historyState=null;redraw();
};
$('export').onclick=()=>{
  $('setText').value=E.exportText(core.map(n=>chosenSets.get(n)).filter(Boolean));
  $('setInfo').textContent='';$('exportBox').showModal();
};
$('copySet').onclick=async()=>{
  $('setText').select();
  try{await navigator.clipboard.writeText($('setText').value);$('setInfo').textContent='Copied';}
  catch{$('setInfo').textContent='Use your device’s Copy command.';}
};
function analyze(){
  const view=$('analysis');
  if(!core.length){
    view.innerHTML='<h2>Start your team</h2><p class="sub">Pick a favorite below or choose a strategy and build a full six with AI. The builder learns from the selected tournament sheets.</p>';
    return;
  }
  const stat=fit();
  const problems=E.defense(core),rows=problems.filter(x=>x.weak.length);
  const numberOfWeak=rows.filter(x=>x.weak.length>=2).length;
  const weakLabel=(row,n)=>esc(n)+(E.mult(row.type,n)===4?' ×4':'');
  const top=rows.filter(r=>!r.safe.length||r.weak.length>1).slice(0,3);
  const risks=top.map(r=>'<div class="risk"><b>'+r.type+'</b><div><span>'+r.weak.map(n=>weakLabel(r,n)).join(', ')+'</span><small>'+(r.safe.length?'Covered by '+r.safe.map(esc).join(', '):'No resistance or immunity')+'</small></div></div>').join('');
  const combos=[];
  for(const [i,n] of core.entries())for(const other of core.slice(i+1)){
    const count=stat.pair(n,other),base=stat.counts.get(n)*stat.counts.get(other)/sheets.length;
    combos.push({n,other,count,lift:base?count/base:null});
  }
  combos.sort((a,b)=>b.count-a.count);
  const combo=combos[0];
  const covering=rows.filter(r=>r.safe.length);
  const aids=core.map(n=>[n,covering.filter(r=>r.safe.includes(n)).map(r=>r.type)]).sort((a,b)=>b[1].length-a[1].length)[0];
  const tools=[...new Set([...chosenSets.values()].flatMap(E.roles))];
  const source=chosenSets.size===core.length;
  const conflict=new Set(core.map(n=>E.species(n)?.[2]||n)).size<core.length;
  const unknown=core.filter(n=>!E.species(n));
  const duo=combo&&combo.count?'<strong>'+esc(combo.n)+' + '+esc(combo.other)+'</strong> appeared together on '+combo.count+' of '+sheets.length+' sheets. '+(combo.lift&&combo.count>=5?'That’s '+combo.lift.toFixed(2)+'× the frequency expected from their individual usage.':'The sample is small.'):(combo?'No selected pair appears together in this sample.':'Add another pick to see which partners cover each other.');
  const cells=problems.map(r=>'<tr><td>'+r.type+'</td>'+core.map(n=>{
    const x=E.mult(r.type,n),c=x===null?'':x===0?'immune':x<1?'resist':x===4?'double':x>1?'weak':'';
    return '<td class="'+c+'">'+(x===null?'?':x+'×')+'</td>';
  }).join('')+'</tr>').join('');
  const full='<details id="matrix"><summary>All 18 defensive matchups</summary><div class="tableWrap"><table class="matrix"><thead><tr><th>Incoming</th>'+core.map(n=>'<th>'+esc(n)+'<small>'+displayName(n)+'</small></th>').join('')+'</tr></thead><tbody>'+cells+'</tbody></table></div></details>';
  const notes=source?'<p class="skills">'+esc(setOrigin)+' · '+(tools.length?tools.map(esc).join(' · '):'No tracked support moves')+'</p>'+
    (tools.some(r=>['Tailwind','Trick Room','Speed control'].includes(r))?'':'<p class="warn">Check your speed plan. No tracked speed-control move appears in these sets.</p>'):'';
  const keep=$('matrix')?.open;
  view.innerHTML='<div class="analysisGrid"><div><div class="row"><h2>Weaknesses</h2><small>'+numberOfWeak+' shared</small></div>'+
    (risks||'<p class="sub">No uncovered or shared weaknesses found among known types.</p>')+
    '</div><div><h2>Team synergy</h2><p class="duo">'+duo+'</p>'+
    (aids[1].length?'<p class="duo"><strong>'+esc(aids[0])+'</strong> resists or is immune to '+aids[1].join(', ')+', covering teammates weak to those types.</p>':'')+notes+'</div></div>'+
    (unknown.length?'<p class="warn">Missing type data for '+unknown.map(esc).join(', ')+'. Remove these picks to generate a team.</p>':'')+
    (conflict?'<p class="warn">Two picks are forms of the same species. Remove one before building.</p>':'')+
    full+'<small class="fine">Base types only, before Mega Evolution. Abilities, held items, weather and field effects can change damage.</small>';
  if(keep)$('matrix').open=true;
}
function showVariants(builds,keep,excluded){
  const area=$('buildResult');
  if(!builds.length){
    area.innerHTML='<p>No matching combination of distinct species, held items and complete sets was found. Try a wider event filter, another strategy or fewer locked picks.</p>';
    return;
  }
  const b=builds[alternative];
  const active=E.defense(b.names).filter(r=>r.weak.length>=2);
  const matches=sheets.filter(t=>b.names.every(n=>t.names.includes(n))).length;
  const facts=active.length?'Shared weaknesses include '+active.slice(0,3).map(r=>r.type+' ('+r.weak.length+')').join(', ')+'.':'No type hits multiple members super effectively.';
  const notes=matches?'This six appears on '+matches+(matches===1?' sheet.':' sheets.'):'This is a new combination in this sample.';
  let compare='';
  if(excluded){
    const t=b.trade,slot=core.indexOf(excluded),tools=E.roles(b.sets[slot]);
    const oldRoles=[...new Set([...chosenSets.values()].flatMap(E.roles))];
    const added=tools.filter(r=>!oldRoles.includes(r));
    const lostRoles=oldRoles.filter(r=>!b.tools.has(r));
    const best=Math.min(...builds.map(x=>x.trade.after));
    compare='<div class="trade"><strong>'+esc(excluded)+' → '+esc(b.names[slot])+'</strong> · Coverage'+
      (t.after===best?' · Fewest uncovered types among options':'')+
      '<div>Shared weaknesses '+E.defense(core).filter(r=>r.weak.length>=2).length+' → '+active.length+' · Uncovered '+t.before+' → '+t.after+'</div>'+
      (t.gained.length?'<div class="gain">No longer exposed to '+t.gained.join(', ')+'</div>':'')+
      (t.lost.length?'<div class="warn">Newly exposed to '+t.lost.join(', ')+'</div>':'')+
      (added.length?'<div>New support · '+added.join(', ')+'</div>':'')+
      (lostRoles.length?'<div class="warn">Lost support · '+lostRoles.join(', ')+'</div>':'')+'</div>';
  }
  area.innerHTML='<p>'+esc($('strategy').value)+' · '+keep.length+' kept · '+sheets.length+' training teams'+(excluded?' · replacing '+esc(excluded):'')+'</p>'+
   '<div class="group">'+builds.map((_,i)=>'<button data-variant="'+i+'" aria-pressed="'+(i===alternative)+'">Option '+(i+1)+'</button>').join('')+'</div>'+
   compare+'<div class="suggestions">'+b.sets.map(([n,item,ability,nature,moves],i)=>{
     const event=events.find(e=>e.id===b.sources[i]);
     return '<div class="proposal"><div class="row"><b>'+esc(n)+'</b><small>'+esc(item||'No item')+'</small></div><div class="reason">'+esc(b.notes[i])+'</div><details><summary>View set</summary><small>'+esc([ability,nature].filter(Boolean).join(' · '))+'</small><p>'+esc(moves.join(' / '))+'</p>'+(event?'<a target="_blank" rel="noopener" href="'+url(event)+'">Source team sheet ↗</a>':'')+'</details></div>';
   }).join('')+'</div><p>'+facts+' '+notes+'</p><div class="row"><button id="acceptBuild" class="primary">Use this team</button><small>Check legality and assign Stat Points.</small></div>'+
   '<details><summary>How the AI chooses</summary><p>A naïve Bayes model learns which Pokémon occur together in the selected sheets. It also weighs sheets that match several of your picks. For replacements, it prioritizes options that avoid opening defensive gaps. It ranks candidates for your core, then searches combinations for type coverage and support moves. Defensive mode increases the weight of coverage. Tailwind and Trick Room require the chosen move. Sets are drawn from individual tournament entries and may come from different teams. The ranking does not predict wins.</p></details>';
  for(const el of area.querySelectorAll('[data-variant]'))el.onclick=()=>{
    alternative=Number(el.dataset.variant);showVariants(builds,keep,excluded);
  };
  $('acceptBuild').onclick=()=>{$('buildBox').close();applyRoster(b.names,b.sets,'AI suggestion');};
}
$('generate').onclick=()=>{
  const replace=core.length===6?$('replaceSlot').value:'';
  const kept=core.filter(n=>n!==replace);
  $('buildResult').innerHTML='<p role="status">Comparing partners and checking type coverage…</p>';
  $('buildBox').showModal();alternative=0;
  setTimeout(()=>{
    if(!$('buildBox').open)return;
    const builds=E.suggest(fit(),core,$('strategy').value,replace,chosenSets);
    showVariants(builds,kept,replace);
  },35);
};
function labelSwap(){
  const n=$('replaceSlot').value;
  $('swapLabel').hidden=core.length!==6;
  $('swapLabel').textContent=n?'Replacing '+n:'Keep all six and suggest sets';
}
$('replaceSlot').onchange=labelSwap;
function updateStudio(){
  const trends=historyMode(),testing=location.hash==='#matchups',battles=location.hash==='#battles';
  $('battlePane').hidden=!battles;
  $('battleLink').setAttribute('aria-current',battles?'page':'false');
  $('labPane').hidden=!testing;
  $('labLink').setAttribute('aria-current',testing?'page':'false');
  document.title=battles?'VGC Scout · Battle tests':testing?'VGC Scout · Matchups':trends?'VGC Scout · Meta trends':'VGC Scout · Team builder';
  for(const id of ['court','teamView'])$(id).hidden=trends||testing||battles;
  for(const id of ['history','historyHead'])$(id).hidden=!trends;
  $('teamLink').setAttribute('aria-current',trends||testing||battles?'false':'page');
  $('trendsLink').setAttribute('aria-current',trends?'page':'false');
  $('undo').hidden=!historyState;$('export').hidden=!chosenSets.size||chosenSets.size!==core.length;
  $('replaceSlot').hidden=core.length!==6;
  $('generate').textContent=core.length===6?'Get AI suggestions':'Build with AI';
  if(core.length===6){
    $('replaceSlot').innerHTML='<option value="">Suggest sets for six</option>'+core.map(n=>'<option value="'+esc(n)+'">Replace '+esc(n)+'</option>').join('');
  }
  labelSwap();
  if(!battles&&battle.running)clearBattle();
  if(battles){enterLab();enterBattle();}
  else if(testing)enterLab();
  else if(trends)drawHistory();
  else analyze();
}
window.addEventListener('hashchange',()=>{activeDay=-1;redraw();window.scrollTo(0,0);});
$('period').onchange=()=>{activeDay=-1;redraw();};

// Only explicit saves are persisted. Parse each stored set through the normal importer.
const shelfKey='vgc-scout:champions-md:teams-v1';
function openShelf(change){
  const note=$('versionNote'),list=$('versionList');
  list.replaceChildren();$('saveVersion').disabled=true;
  try{
    const original=localStorage.getItem(shelfKey);
    const entries=JSON.parse(original||'[]');
    if(!Array.isArray(entries)||!entries.every(x=>typeof x.name==='string'&&Array.isArray(x.members)&&x.members.length>0&&x.members.length<=6&&x.members.every(m=>typeof m.name==='string'&&typeof m.set==='string')))throw Error();
    if(change){
      change(entries);
      if(entries.length)localStorage.setItem(shelfKey,JSON.stringify(entries));
      else localStorage.removeItem(shelfKey);
    }
    const saved=localStorage.getItem(shelfKey);
    note.textContent=entries.length>=12?'All 12 slots are full. Delete a version to save another.':
      !core.length?'Pick a Pokémon to save a team.':entries.length?entries.length+' of 12 saved':'No saved teams yet.';
    $('saveVersion').disabled=!core.length||entries.length>=12;
    entries.forEach(({name,members,strategy},i)=>{
      const row=document.createElement('article');
      row.innerHTML='<div class="row"><strong>'+esc(name)+'</strong><div class="group"><button data-load>Load</button><button data-remove>Delete</button></div></div>'+
        '<small>'+members.map(m=>esc(m.name)).join(' / ')+'</small>';
      row.querySelector('[data-load]').onclick=()=>{
        try{
          const sets=[],names=members.map(({name,set})=>{
            if(set){
              const parsed=M.parse(set,fit(),true);
              if(parsed.length!==1||E.formId(parsed[0][0])!==E.formId(name))throw Error();
              sets.push(parsed[0]);return parsed[0][0];
            }
            if(!E.rules.forms[E.formId(name)])throw Error();
            return aliases.get(letters(name))||E.species(name)[0];
          });
          if(new Set(names.map(n=>E.species(n)[2])).size!==names.length)throw Error();
          if([...$('strategy').options].some(o=>o.value===strategy))$('strategy').value=strategy;
          $('versionBox').close();applyRoster(names,sets,'Saved team');
        }catch{note.textContent='This version could not be loaded under M-D rules. Your team is unchanged.';}
      };
      const remove=row.querySelector('[data-remove]');
      remove.onclick=()=>{
        if(!remove.dataset.confirm){remove.dataset.confirm='yes';remove.textContent='Confirm delete';return;}
        if(localStorage.getItem(shelfKey)!==saved){openShelf();return;}
        openShelf(items=>items.splice(i,1));
      };
      list.append(row);
    });
  }catch{note.textContent='Saved teams are unavailable. Use View sets & export to keep a copy.';}
}
$('versions').onclick=()=>{
  $('versionName').value='';openShelf();$('versionBox').showModal();
};
$('saveVersion').onclick=()=>{
  const name=$('versionName').value.trim()||core.slice(0,2).join(' + ');
  const members=core.map(n=>({name:n,set:chosenSets.has(n)?E.exportText([chosenSets.get(n)]):''}));
  openShelf(items=>{if(items.length<12)items.unshift({name,members,strategy:$('strategy').value});});
  $('versionName').value='';
};
