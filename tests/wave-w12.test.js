/* Волна W1/W2 (e5-stuck, e6-gap): развилка в new/stuck.js и new/gap.js.
   node --test tests/wave-w12.test.js
   e5-stuck: строка видна только при LABC.on('e5-stuck')===true; иначе нет (сегодня её не видно). e6-gap: нет помощника / записи / ошибка — кнопка есть (как сегодня), off — нет. */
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
test('stuck: строка только при LABC.on(e5-stuck) === true; нет помощника / нет записи / ошибка / off → строки нет (как сегодня)', ()=>{
  const on=L=>load('stuck.js',L).STUCK.labOn('e5-stuck');
  assert.equal(on(),false,'нет LABC');
  assert.equal(on({}),false,'нет LABC.on');
  assert.equal(on(helper({'e5-stuck':'on'})),true,'ветвь on');
  assert.equal(on(helper({'e5-stuck':'off'})),false,'ветвь off');
  assert.equal(on({pick:()=>null,on:()=>false}),false,'нет записи (помощник регистратора: pick=null, on=false)');
  assert.equal(on({on(){ throw new Error('x'); }}),false,'помощник бросил ошибку');
  assert.equal(on({on:()=>1}),false,'не строго true');
  /* gap — наоборот: нет записи → кнопка есть, как сегодня */
  assert.equal(load('gap.js',{pick:()=>null,on:()=>false}).GAPUI.labOn('e6-gap'),true);
  assert.equal(load('gap.js',{pick:()=>'off',on:()=>false}).GAPUI.labOn('e6-gap'),false);
});
test('stuck: в ветви off и без помощника tick не читает контекст шага (строка и событие не появятся); в on — читает', ()=>{
  for(const [L,want] of [[helper({'e5-stuck':'off'}),0],[undefined,0],[helper({'e5-stuck':'on'}),1]]){ const sb=load('stuck.js',L); let n=0;
    sb.location.hash='#/ng/rk3/p/perp'; sb.RK3P={ tutorCtx(){ n++; return null; } }; sb.STUCK._tick(); assert.equal(n,want,JSON.stringify(L&&Object.keys(L))); }
});
test('stuck: класс строки не задет правилами new/index.html (там #stuck,.stuck{display:none!important})', ()=>{
  const s=src('stuck.js'), html=src('index.html'); assert.ok(!/['".]stuck\b(?!Css)/.test(s.replace(/TRACK\('stuck'|LABC\.ev\('stuck'|e5-stuck|stuck_off|stuck_at|self\.STUCK/g,'')),'в stuck.js остался класс .stuck');
  assert.match(s,/className='stk-line'/); assert.ok(!/stk-line/.test(html),'класс stk-line встречается в index.html');
});
test('события: stuck — {t, sd, k, sig, a:show} при показе и a:go по главной кнопке (сервер знает только show|go); gap — {t, sd, k}; sd — base36', ()=>{
  const st=src('stuck.js');
  assert.match(st,/LABC\.ev\('stuck',\{t:C\.id,sd:\(C\.seed>>>0\)\.toString\(36\),k:C\.k,sig:S\.sig,a\}\)/);
  assert.match(st,/lab\('show'\); return true;/); assert.match(st,/if\(a==='ok'\) lab\('go'\);/);
  assert.ok(!/lab\('(no|off)'\)/.test(st),'no/off не должны уходить в лабораторию');
  assert.match(src('gap.js'),/LABC\.ev\('gap',\{t:C\.id,sd:\(C\.seed>>>0\)\.toString\(36\),k\}\)/);
});
test('stuck: сигнал errors на сайте не показывается (момент H1) — две ошибки в LABC.sent не дают строки', ()=>{
  const st=src('stuck.js'); assert.match(st,/if\(!S\|\|S\.sig==='errors'\) return;/); assert.ok(!/log\.push\(\{[^}]*e:'err'/.test(st),'детектор не должен собирать ошибки сверки');
});
