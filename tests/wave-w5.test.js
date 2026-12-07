/* Волна W5 (e9-bank «Копилка ошибок»): new/bank.js.
   node --test tests/wave-w5.test.js
   Копилка: неверная сверка копится; чистое решение НОВОГО варианта той же темы снимает тему; тот же вариант чисто или с подсказкой — нет;
   пробный РК3 (src=2) не считается; N — число тем. Блок — только при LABC.on('e9-bank')===true, нет ошибок — нет блока. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'..','new','bank.js'),'utf8');
function load(LABC,store){ store=store||{}; const sb={ localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{ store[k]=String(v); }},
    addEventListener(){}, document:{ addEventListener(){}, getElementById:()=>({}), head:{appendChild(){}} }, location:{hash:'#/ng/rk3'} };
  sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; vm.createContext(sb); vm.runInContext(SRC,sb); sb._store=store; return sb; }
const J=x=>JSON.parse(JSON.stringify(x));
const N=sb=>sb.BANK._.list(sb.BANK._.load()).length;

test('ошибка копится; чистое решение нового варианта той же темы снимает тему', ()=>{
  const sb=load(), B=sb.BANK;
  B.res('perp',false,0,{sd:'a1'}); assert.equal(N(sb),1);
  B.res('perp',false,2,{sd:'a1'}); assert.equal(N(sb),1,'вторая ошибка той же темы — та же тема');
  assert.equal(B._.list(B._.load())[0].n,2);
  B.res('tan',false,0,{sd:'b1'}); assert.equal(N(sb),2,'N — число тем');
  B.res('perp',true,0,{sd:'a1'}); assert.equal(N(sb),2,'тот же вариант чисто (повтор после H1) — тема остаётся');
  B.res('perp',true,1,{sd:'a2'}); assert.equal(N(sb),2,'новый вариант с подсказкой — не чисто, тема остаётся');
  B.res('perp',true,0,{sd:'a3'}); assert.equal(N(sb),1,'новый вариант чисто — тема снята');
  assert.deepEqual(J(B._.list(B._.load()).map(x=>x.t)),['tan']);
  B.res('tan',true,0,{sd:'b2'}); assert.equal(N(sb),0);
});

test('пробный РК3 (src=2) не копится и не снимает; верная сверка без ошибки ничего не создаёт', ()=>{
  const sb=load(), B=sb.BANK;
  B.res('perp',false,0,{src:2}); assert.equal(N(sb),0);
  B.res('perp',true,0,{sd:'x'}); assert.equal(N(sb),0);
  B.res('perp',false,0,{sd:'y',src:1}); B.res('perp',true,0,{src:2}); assert.equal(N(sb),1);
});

test('первый запуск: из журнала rk3p — темы, где последняя сверка «Решу сам» неверная', ()=>{
  const rk3p={t:{perp:{r:[[20000,1,0],[20001,0,0]]},tan:{r:[[20000,0,0],[20001,1,0]]},sq:{r:[[20000,1,0],[20002,0,0,0,null,2]]}},x:{}};
  const sb=load(undefined,{rk3p:JSON.stringify(rk3p)}), B=sb.BANK;
  assert.deepEqual(J(B._.list(B._.load()).map(x=>x.t)),[],'до первого обращения ничего не записано');
  B.res('cone',false,0,{sd:'c'});
  assert.deepEqual(J(B._.list(B._.load()).map(x=>x.t).sort()),['cone','perp']);
  B.res('perp',true,0,{sd:'p1'}); assert.deepEqual(J(B._.list(B._.load()).map(x=>x.t)),['cone'],'ошибка без варианта снимается любым чистым решением');
});

test('блок: только ветвь on; нет ошибок — нет блока; текст и N', ()=>{
  const now=Date.UTC(2026,11,9,12);
  const html=(sb,L)=>sb.BANK._.html(L,{perp:{num:1,t:'Перпендикуляр к прямой'},tan:{num:6,t:'Касательная плоскость к сфере'}},now);
  const sb=load(); const L=[{t:'perp',n:2,at:now-3600e3},{t:'tan',n:1,at:now-864e5},{t:'gone',n:1,at:now}];
  const h=html(sb,L);
  assert.match(h,/Твои ошибки: 2</); assert.match(h,/Шаг 1\. Перпендикуляр к прямой/); assert.match(h,/Не сошлось 2 раза, последний — сегодня/);
  assert.match(h,/Не сошлось вчера/); assert.equal((h.match(/data-bnk-t=/g)||[]).length,2); assert.match(h,/href="#\/ng\/rk3\/p\/perp"/);
  assert.equal(html(sb,[]),'');
  assert.equal(sb.BANK._.tries(5),'5 раз'); assert.equal(sb.BANK._.tries(3),'3 раза'); assert.equal(sb.BANK._.tries(12),'12 раз');
  /* развилка */
  for(const [L2,want] of [[undefined,false],[{},false],[{on:()=>false},false],[{on:()=>'on'},false],[{on(){ throw new Error('x'); }},false],[{on:id=>id==='e9-bank'},true]])
    assert.equal(load(L2).BANK.labOn(),want,JSON.stringify(L2));
  /* hub в ветви off не трогает страницу */
  let touched=false; const v={querySelector(){ touched=true; return null; }};
  load({on:()=>false}).BANK.hub(v,()=>{}); assert.equal(touched,false);
});
