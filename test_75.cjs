'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('attack preferences use training support and shrink sparse options',()=>{
  const api=require('./intel7')({key:s=>s.toLowerCase()});
  const t=api.tendencies({counts:{'m:test':{hit:42,other:8},'v:test:ignored':{other:50}},targetBias:{}});
  assert.ok(api.moveWeight(t,'Test','hit',true)>api.moveWeight(t,'Test','other',true));
  assert.equal(api.moveWeight(t,'Rare','other',true),1);
  assert.equal(api.moveWeight(t,'Test','unknown',false),1);
  assert.ok(api.moveWeight(t,'Test','other',false)>.8);
});
test('incoming cost always respects the strongest hit on the reserve',()=>{
  const api=require('./intel7')({});
  assert.equal(api.landing([.1,.9]),api.landing([.9,.1]));
  assert.ok(api.landing([.1,.9])>=.9);
  assert.equal(api.landing([.4]),.4);
});
test('switch interactions require both flags and preserve legacy scores',()=>{
  const intel=require('./intel7')({}),base={weights:[],offsets:{},bias:0};
  const m={...base,interactions:{'0,8':-2}};
  assert.equal(intel.fromMask(base,'x',257),.5);
  assert.equal(intel.fromMask(m,'x',256),.5);
  assert.ok(intel.fromMask(m,'x',257)<.15);
});
test('target priors follow the foe when opposing positions are reversed',()=>{
  const E=require('./engine')(require('./types.json'));
  const p=require('./policy65')(E,require('./reference.json'),require('./moveinfo65.json'));
  const c={mon:'incineroar',left:'rillaboom',right:'sneasler',hpL:1,hpR:1};
  const m={weights:[],targetBias:{'fakeout:rillaboom':.9}};
  const a=p.targetPrediction(m,c,'fakeout'),b=p.targetPrediction(m,{...c,left:c.right,right:c.left},'fakeout');
  assert.equal(a.target,'a');assert.equal(b.target,'b');assert.equal(a.targetProb,b.targetProb);
});
test('compact public move history round trips all available decision fields',()=>{
  const record=require('./snapshot/example6.json');
  const g=require('./pack65.cjs')({log:record.log,id:'gen9championsvgc2026regmd-92348191',time:1798000000});
  const compact=require('./pack75.cjs');
  const row=compact(g);
  assert.equal(row.length,4);assert.equal(row[3].length,g.rows.length);
  assert.equal(row[0],g.id);
  assert.doesNotMatch(JSON.stringify(row),/\|player\||\|turn\||92348191|https?:/);
  const c=g.rows[0][0];
  assert.deepEqual(row[3][0].slice(0,4),[c.mon,c.ally,c.left,c.right]);
});
