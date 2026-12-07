/* Волна W1/W2 (e5-stuck, e6-gap): развилка в new/stuck.js и new/gap.js.
   node --test tests/wave-w12.test.js
   Ветвь on и «нет помощника LABC.on / он бросил ошибку» — как сегодняшний сайт (строка/кнопка есть); ветвь off — без них. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const src=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');

/* браузерный файл в песочнице: window=self, LABC — по желанию теста */
function load(file,LABC){ const sb={ localStorage:{getItem:()=>null,setItem(){}}, setInterval:()=>0, setTimeout:()=>0,
    document:{ addEventListener(){}, getElementById:()=>({}), head:{appendChild(){}} }, location:{hash:''} };
  sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; vm.createContext(sb); vm.runInContext(src(file),sb); return sb; }
const helper=arm=>({ on:id=>arm[id]!=='off', pick:id=>arm[id]||'on', ev(){} });
const CUR={ sq:{steps:[{},{},{}]}, seed:123, id:'perp' };

test('gap: кнопка есть без помощника, в ветви on и при ошибке помощника; нет в ветви off', ()=>{
  const cases=[[undefined,true],[{},true],[{ev(){}},true],[helper({'e6-gap':'on'}),true],[helper({'e6-gap':'off'}),false],
    [{on(){ throw new Error('сломался'); }},true],[helper({'e5-stuck':'off'}),true]];
  for(const [L,want] of cases){ const sb=load('gap.js',L); sb.GAP={plan:()=>({points:[],seq:[]})};
    const h=sb.GAPUI.btn(CUR,1); assert.equal(/Почему так\? Подробнее/.test(h),want,JSON.stringify(L&&Object.keys(L))+' → '+h); }
});
test('gap: ветвь on даёт ровно ту же разметку, что без помощника (сегодняшний сайт)', ()=>{
  const a=load('gap.js'), b=load('gap.js',helper({'e6-gap':'on'})); a.GAP=b.GAP={plan:()=>({points:[],seq:[]})};
  assert.equal(b.GAPUI.btn(CUR,1),a.GAPUI.btn(CUR,1));
});
test('stuck: labOn — нет помощника/on/ошибка → вкл; off → выкл; чужой эксперимент не влияет', ()=>{
  assert.equal(load('stuck.js').STUCK.labOn('e5-stuck'),true);
  assert.equal(load('stuck.js',helper({'e5-stuck':'on'})).STUCK.labOn('e5-stuck'),true);
  assert.equal(load('stuck.js',helper({'e5-stuck':'off'})).STUCK.labOn('e5-stuck'),false);
  assert.equal(load('stuck.js',helper({'e6-gap':'off'})).STUCK.labOn('e5-stuck'),true);
  assert.equal(load('stuck.js',{on(){ throw new Error('x'); }}).STUCK.labOn('e5-stuck'),true);
  /* помощник регистратора: нет записи → pick=null, on=false; для W1/W2 это «как сегодня» — вкл */
  assert.equal(load('stuck.js',{pick:()=>null,on:()=>false}).STUCK.labOn('e5-stuck'),true);
  assert.equal(load('gap.js',{pick:()=>null,on:()=>false}).GAPUI.labOn('e6-gap'),true);
  assert.equal(load('gap.js',{pick:()=>'off',on:()=>false}).GAPUI.labOn('e6-gap'),false);
});
test('stuck: в ветви off tick не читает контекст шага (строка не появится); в on — читает', ()=>{
  for(const [arm,want] of [['off',0],['on',1]]){ const sb=load('stuck.js',helper({'e5-stuck':arm})); let n=0;
    sb.location.hash='#/ng/rk3/p/perp'; sb.RK3P={ tutorCtx(){ n++; return null; } }; sb.STUCK._tick(); assert.equal(n,want,arm); }
});
test('события показа: stuck и gap уходят в LABC.ev с {t, sd, k}; sd — как у start (base36)', ()=>{
  assert.match(src('stuck.js'),/LABC\.ev\('stuck',\{t:C\.id,sd:\(C\.seed>>>0\)\.toString\(36\),k:C\.k\}\)/);
  assert.match(src('gap.js'),/LABC\.ev\('gap',\{t:C\.id,sd:\(C\.seed>>>0\)\.toString\(36\),k\}\)/);
});
