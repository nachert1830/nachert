/* new/lab-ui.js (волна 07.12, docs/PREREG-2026-12-07.md): сократовский вопрос не выдаёт ответ, варианты «что дальше», .ics, разделы visit.
   node --test tests/lab-ui.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
function load(store){ const ls=store||{}, sent=[];
  const ctx={self:{}, location:{hash:'#/',origin:'https://nachert1830.ru',pathname:'/new/'}, localStorage:{getItem:k=>k in ls?ls[k]:null,setItem:(k,v)=>{ ls[k]=String(v); },removeItem:k=>{ delete ls[k]; }},
    document:{readyState:'complete',addEventListener(){},getElementById:()=>null,head:{appendChild(){}},createElement:()=>({})}, addEventListener(){}, setTimeout:()=>0, Date, Math, JSON, encodeURIComponent, String, Number, RegExp, Set, Object, Array };
  ctx.self.LAB=require('../lk/lib/lab.js'); ctx.self.LABC={ev:(e,o)=>sent.push(Object.assign({e},o)),arm:id=>ls['force_'+id]||ctx.self.LAB.byId(id).control};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','lab-ui.js'),'utf8'),ctx); return {U:ctx.self.LABUI,sent,ls}; }
const step=(t,x)=>({t,x});
const Q={ans:34.5,steps:[step('Через A — горизонталь h. Потому что…'),step('Через a — посредник Σ. Так проще.'),step('Точка D на пересечении. Это основание.',{chk:'D лежит на a',err:'взять не ту линию связи'}),step('Натуральная величина |AD|. Треугольник.',{chk:'Гипотенуза 34,5 мм длиннее проекций',err:'взять Δy вместо Δz'})]};
test('H1: вопрос Мармелада — из «Проверь себя» и «Частая ошибка» шага k*, без искомого числа', ()=>{
  const {U}=load(); let C={sq:Q,hint:{}};
  let s=U._.socratic(C); assert.equal(s.k,3); assert.equal(s.src,'kb'); assert.ok(!/34[,.]5/.test(s.text),'ответ в тексте: '+s.text);
  C={sq:Q,hint:{2:1}}; s=U._.socratic(C); assert.equal(s.k,2,'k* — последний шаг с подсказкой'); assert.match(s.text,/D лежит на a/); assert.match(s.text,/не ту линию связи/);
  assert.equal(U._.leaks('ответ 34,5 мм',34.5),true); assert.equal(U._.leaks('шаг 3, точка 1',34.5),false); assert.equal(U._.leaks('отрезок 45',45),true); assert.equal(U._.leaks('отрезок 145',45),false);
});
test('H1: повтор того же варианта — retry, не res; после «Показать решение» ничего не пишется', ()=>{
  const {U,sent}=load({'force_e2-socratic':'socratic'}); const C={sq:Q,hint:{},seed:12345};
  assert.equal(U.onFin(C,'perp',false,'num',null,null),false,'первая ошибка — обычная сверка (res пишет index.html)');
  assert.deepEqual(sent.filter(x=>x.e==='fail').map(x=>[x.kind,x.fb,x.src,x.sd]),[['num','socratic','kb',(12345).toString(36)]]);
  C.self=false; assert.ok(U.failOn(C)); assert.match(U.failHTML(C),/Попробовать ещё раз[\s\S]*Показать решение/); assert.ok(!/34[,.]5/.test(U.failHTML(C)));
  assert.equal(U.onFin(C,'perp',true,'num',null,null),true); assert.deepEqual(sent.filter(x=>x.e==='retry').map(x=>[x.ok,x.n]),[[1,1]]);
  C.lab.revealed=1; const n=sent.length; assert.equal(U.onFin(C,'perp',true,'num',null,null),true); assert.equal(sent.length,n);
  const P=load(); const C2={sq:Q,hint:{},seed:1}; P.U.onFin(C2,'perp',false,'self',null,null); C2.self=false; assert.ok(!/Мармелад/.test(P.U.failHTML(C2)),'контроль — без вопроса');
});
test('H3: три разных варианта, верный — первая фраза шага; H2: .ics на завтра; visit по разделам', ()=>{
  const {U}=load(); for(const k of [1,3]){ const o=U._.options(Q,k,777); assert.equal(o.o.length,3); assert.equal(new Set(o.o).size,3); assert.match(o.o[o.c],new RegExp('^'+Q.steps[k].t.split('.')[0])); }
  assert.equal(U._.options({steps:[step('А.'),step('Б.')]},1,1),null,'мало шагов — без вопроса');
  const ics=U._.ics({t:'perp',name:'Перпендикуляр',w:1},new Date(2026,11,8,22,0)); assert.match(ics,/DTSTART:20261209T090000/); assert.match(ics,/DURATION:PT10M/); assert.match(ics,/#\/ng\/rk3\/p\/perp/);
  assert.deepEqual(['#/ng/rk3/p/perp','#/dz/ng','#/ng4/13','#/ng/tasks/5','#/ig/rk3','','#/','#/about'].map(U._.pgOf),['rk3','dz','dz','ng','ig','home','home','x']);
});
test('детектор застревания: две ошибки за 10 мин, два отката за 60 с, три подсказки за 60 с; старое — не считается', ()=>{
  const ctx={self:{},localStorage:{getItem:()=>null,setItem(){}},setInterval:()=>0,location:{hash:''},document:{},Date,Math,JSON,String,WeakSet,Object,Array};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','stuck.js'),'utf8'),ctx); const D=ctx.self.STUCK.detect, t=1e9, M=60e3;
  assert.equal(D([{t:t-5*M,e:'err'},{t:t-M,e:'err'}],t).sig,'errors'); assert.equal(D([{t:t-11*M,e:'err'},{t:t-M,e:'err'}],t),null);
  assert.deepEqual(JSON.parse(JSON.stringify(D([3,2,3,2,3].map((k,i)=>({t:t-50e3+i*5e3,e:'nav',k})),t))),{sig:'back',k:3});
  assert.equal(D([3,2,3].map((k,i)=>({t:t-50e3+i*5e3,e:'nav',k})),t),null,'один откат — нормально');
  assert.equal(D([1,2,3].map(i=>({t:t-i*10e3,e:'hint'})),t).sig,'gaming'); assert.equal(D([1,2].map(i=>({t:t-i*10e3,e:'hint'})),t),null);
});
