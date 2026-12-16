(async()=>{
  function check(condition,message){if(!condition)throw Error(message);}
  function select(id,v){$(id).value=v;$(id).dispatchEvent(new Event('change'));}
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  try{
    check(selected.every(e=>E.regulation(e)!=='conflict'),'conflicts in default');
    select('confidence','all');
    check(selected.length===events.length,'all events');
    select('confidence','confirmed');
    check(events.some(e=>e.rawFormat==='M-D')||!$('emptyScope').hidden,'empty regulation');
    select('confidence','all');
    select('size','24');
    check(selected.every(e=>e.players>=24),'minimum size');
    select('size','16');
    $('clear').click();
    document.querySelector('#results [data-pick]').click();
    check(core.length===1,'manual pick');$('undo').click();
    check(core.length===0,'undo manual');
    $('demo').click();
    $('generate').click();await wait(180);
    $('acceptBuild').click();
    check(core.length===6&&chosenSets.size===6,'builder');
    const old=core.slice();
    select('replaceSlot',old[2]);
    check($('swapLabel').textContent.includes(old[2]),'full label');
    $('generate').click();await wait(180);
    check($('buildResult').textContent.includes('Coverage'),'trade-offs');
    $('acceptBuild').click();$('undo').click();
    check(old.join()===core.join(),'undo replacement');
    $('trendsLink').click();await wait(100);
    check($('plot').querySelectorAll('[data-i]').length===E.days(events).length,'chart');
    select('period','7');
    check(chartDays.length<=7,'period');
    check(document.documentElement.scrollWidth<=innerWidth+1,'chart overflow');
    $('teamLink').click();await wait(100);
    check(document.documentElement.scrollWidth<=innerWidth+1,'team overflow');
    document.documentElement.dataset.qa='pass';
  }catch(error){document.body.textContent=error.stack;document.documentElement.dataset.qa='fail';}
})();
