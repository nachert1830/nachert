/* B0 — замер на всём сайте (решение владельца 08.12): new/b0.js (раздел и id по адресу, open / next) и сервер clean (без текста).
   node --test tests/b0.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
function load(){ const sent=[]; let now=Date.parse('2026-12-09T10:00:00Z'), hs=[];
  const D=class extends Date{ constructor(...a){ super(...(a.length?a:[now])); } static now(){ return now; } };
  const ctx={self:{},location:{hash:'#/'},document:{readyState:'complete',addEventListener(){}},addEventListener:(t,f)=>{ if(t==='hashchange') hs.push(f); },setTimeout:f=>f(),Date:D,String,Object,RegExp};
  ctx.self.LAB=require('../lk/lib/lab.js'); ctx.self.LABC={ev:(e,o)=>sent.push(Object.assign({e},o))};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','b0.js'),'utf8'),ctx);
  return {B:ctx.self.B0,sent,go:(h,dt)=>{ now+=(dt||1)*1000; ctx.location.hash=h; hs.forEach(f=>f()); }}; }
test('раздел и id по адресу: все разделы волны 2', ()=>{
  const {B}=load(), W=h=>JSON.stringify(B.where(h));
  assert.equal(W('#/ng/tasks/12'),'{"sec":"tasks","id":"12"}'); assert.equal(W('#/ng/path/t7'),'{"sec":"tasks","id":"7"}');
  assert.equal(W('#/ng/rk2/p/proj/3'),'{"sec":"rk2","id":"p/proj/3"}'); assert.equal(W('#/ng/surf/cone'),'{"sec":"surf","id":"cone"}');
  assert.equal(W('#/ng/check/quiz'),'{"sec":"check","id":"quiz"}'); assert.equal(W('#/ng4/13'),'{"sec":"dz","id":"ng4/13"}'); assert.equal(W('#/ig3/7'),'{"sec":"dz","id":"ig3/7"}');
  assert.equal(W('#/prep/ng1/l7'),'{"sec":"prep","id":"ng1:l7"}'); assert.equal(W('#/prep/ng1/go'),'null'); assert.equal(W('#/ng/rk3/p/perp'),'{"sec":"rk3","id":"perp"}');
  assert.equal(W('#/ig/wb/1'),'{"sec":"ig","id":"wb/1"}'); assert.equal(W('#/ig/rk3'),'null'); assert.equal(W('#/'),'null'); assert.equal(W('#/ng/tasks'),'null','список — не задача');
});
test('open при каждом открытии, next — другая задача того же раздела ≤ 30 мин; перерисовка того же — не пишется', ()=>{
  const {sent,go}=load(); go('#/ng/tasks/5'); go('#/ng/tasks/5/2'); go('#/ng/tasks/6',60); go('#/ng/surf/cone',60); go('#/ng/tasks/7',3600);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)).map(x=>x.e+':'+x.sec+':'+x.id),['open:tasks:5','next:tasks:6','open:tasks:6','open:surf:cone','open:tasks:7']);
});
test('сервер: open / next / reveal / self — только раздел, id и ok; reveal без раздела — прежний H1; B0 пишется у всех', ()=>{
  const {clean}=require('../server/lib/lab'), LAB=require('../lk/lib/lab.js');
  assert.deepEqual(clean({e:'open',sec:'tasks',id:'12',text:'Иван'}),{e:'open',sec:'tasks',id:'12'}); assert.deepEqual(clean({e:'self',sec:'check',id:'quiz',ok:true}),{e:'self',sec:'check',id:'quiz',ok:1});
  assert.deepEqual(clean({e:'reveal',sec:'dz',id:'ng4/13'}),{e:'reveal',sec:'dz',id:'ng4/13'}); assert.deepEqual(clean({e:'reveal',t:'perp',sd:'a1'}),{e:'reveal',t:'perp',sd:'a1'});
  assert.equal(clean({e:'open',sec:'zz',id:'1'}),null); assert.equal(clean({e:'next',sec:'tasks',id:'<b>'}),null);
  for(const e of ['open','next','self','reveal']) assert.ok(LAB.measuring(e,Date.parse('2026-12-15T10:00:00Z')),e);
});

test('таблица охвата: эксперимент × раздел × студентов в ветвях, без исходов', ()=>{
  const Q=require('../tools/lab/quality.js'), LAB=require('../lk/lib/lab.js'), rows=[];
  for(let i=0;i<20;i++){ const lid=('aaaaaaaaaaaaaaa'+i.toString(36)).slice(-16), arms={'e18-think':LAB.arm(lid,'e18-think'),'e16-dzq':'none'};
    rows.push({lid,e:'open',sec:i%2?'tasks':'dz',id:'1',ts:1,arms},{lid,e:'self',sec:'tasks',id:'1',ok:1,ts:2,arms}); }
  const S=Q.sections(rows), all=S.find(r=>r.id==='e18-think'&&r.sec==='всего'); assert.equal(all.n.off+all.n.on,20);
  assert.ok(S.some(r=>r.id==='e18-think'&&r.sec==='dz')); assert.ok(!S.some(r=>r.id==='e16-dzq'),'по шагу — не в таблице студентов'); assert.ok(all.low);
  assert.match(Q.table(rows),/\| `e18-think` \| tasks \|/); assert.ok(!/ok|верн/.test(JSON.stringify(S)));
});
