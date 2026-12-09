/* РК3: покрытие билетов, диагностика (server/lib/rk3/mastery.js) и модель готовности, плана, затухающих примеров (new/rk3m-core.js) */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const M=require('../lib/rk3/mastery');
const C=require('../../new/rk3m-core.js');
const GEN=require('../lib/rk3/gen');

test('покрытие: каждый тип задачи из 9 билетов генерируется своим шагом и видом', ()=>{
  const rows=M.coverage(12);
  assert.strictEqual(rows.length,23);   /* 9 задач А + 7 Б + 7 В */
  rows.forEach(r=>{ assert.ok(r.made>=10,`билет ${r.n}, ${r.P}: ${r.id}/${r.kind} — составлено ${r.made} из ${r.of}`);
    assert.strictEqual(r.ok,r.made,`билет ${r.n}, ${r.P}: вид ${r.kind} не совпал (${r.ok}/${r.made})`); });
});

test('частоты: по каждой части билета сумма = 1, шаги — из генератора', ()=>{
  const f=M.freq();
  ['A','B','V'].forEach(P=>{ const s=Object.values(f[P]).reduce((a,b)=>a+b,0); assert.ok(Math.abs(s-1)<1e-9,P+': '+s);
    Object.keys(f[P]).forEach(id=>assert.ok(GEN.TOP(id),id)); });
});

test('диагностика: по 2 вопроса на каждый основной шаг, укладывается в 10 минут', ()=>{
  const d=M.diag(17), D=GEN.MAIN.filter(T=>!T.of);   /* шаги по билетам кафедры (of — вариант основного шага) — без диагностики */
  assert.deepStrictEqual(GEN.MAIN.filter(T=>T.of).map(T=>T.id),['figx','tocyl','lsx','monge']);   /* 09.12: «Теорема Монжа» — вариант способа сфер (of: csph) */
  assert.strictEqual(d.items.length,D.length*2);
  D.forEach(T=>assert.strictEqual(d.items.filter(x=>x.id===T.id).length,2,T.id));
  d.items.forEach(x=>{ assert.ok(x.q.length>10&&x.o.length>=2&&x.e.length>5,x.id+'/'+x.key); assert.ok(!/undefined|NaN|\[object/.test(x.q+x.o.join()+x.e),x.id); });
  assert.ok(d.min<=10,'минут: '+d.min);
  assert.deepStrictEqual(M.diag(17).items.map(x=>x.q),d.items.map(x=>x.q),'одна и та же диагностика по номеру');
});

const F=M.freq(), MAIN=GEN.MAIN.map(T=>({id:T.id,g:T.g}));
const D0=20000;

test('готовность: без решённых задач — 0 %, диагностика одна не даёт «готов»', ()=>{
  assert.strictEqual(C.readiness({t:{}},{},F,MAIN,D0,D0+7).pct,0);
  const diag={}; MAIN.forEach(T=>diag[T.id]=2);
  const r=C.readiness({t:{}},diag,F,MAIN,D0,D0+7); assert.ok(r.pct<=10,'только диагностика: '+r.pct);
});

test('готовность растёт с чистыми решениями и падает от забывания к дате РК3', ()=>{
  const s={t:{}}; MAIN.forEach(T=>s.t[T.id]={ok:1,r:[[D0-6,1,0],[D0-3,1,0],[D0,1,0]]});
  const near=C.readiness(s,{},F,MAIN,D0,D0+2).pct, far=C.readiness(s,{},F,MAIN,D0,D0+40).pct;
  assert.ok(near>=85,'три чистых решения каждого шага, РК3 через 2 дня: '+near);
  assert.ok(far<near,'забывание: '+far+' < '+near);
  const one={t:{}}; MAIN.forEach(T=>one.t[T.id]={ok:1,r:[[D0,1,0]]});
  assert.ok(C.readiness(one,{},F,MAIN,D0,D0+2).pct<near,'одно решение — меньше, чем три');
  const hint={t:{}}; MAIN.forEach(T=>hint.t[T.id]={r:[[D0,1,3]]});
  assert.ok(C.readiness(hint,{},F,MAIN,D0,D0+2).pct<C.readiness(one,{},F,MAIN,D0,D0+2).pct,'с подсказками — меньше, чем сам');
});

test('готовность: «не сошлось» снижает оценку шага', ()=>{
  const a=C.know({r:[[D0,1,0],[D0+1,1,0]]},0), b=C.know({r:[[D0,1,0],[D0+1,1,0],[D0+2,0,0]]},0);
  assert.ok(b<a,b+' < '+a);
});

test('затухающие примеры: разбор → половина шагов показана → сам', ()=>{
  assert.strictEqual(C.fade({},6),0,'нет ничего — разбор целиком (режим «смотреть», затухания нет)');
  assert.strictEqual(C.fade({sol:1},6),3,'досмотрел разбор — первые 3 из 6 шагов показаны');
  assert.strictEqual(C.fade({sol:1,r:[[D0,1,1]]},6),2,'решил с показанными шагами — показываем меньше');
  assert.strictEqual(C.fade({sol:1,r:[[D0,1,1],[D0+1,1,1]]},6),1);
  assert.strictEqual(C.fade({ok:1,r:[[D0,1,0]]},6),0,'решил сам — без показанных шагов');
  assert.strictEqual(C.fade({sol:1,r:[[D0,0,0]]},6),3,'не сошлось — не убираем опору');
});

test('план до РК3: все шаги до последнего дня, последний день — пробный РК3, повторы вперемешку', ()=>{
  const s={t:{perp:{ok:1,r:[[D0-10,1,0]]}}}, diag={fig:0,apex:0,tsph:2};
  const P=C.plan(s,diag,F,MAIN,D0,D0+6);
  assert.strictEqual(P.days.length,6); assert.ok(P.days[P.days.length-1].exam,'последний день — пробный РК3');
  const all=P.days.flatMap(d=>d.items.filter(x=>x.k==='new').map(x=>x.id));
  MAIN.filter(T=>T.id!=='perp').forEach(T=>assert.ok(all.includes(T.id),'в плане нет '+T.id));
  assert.ok(P.days.some(d=>d.items.some(x=>x.k==='rev'&&x.id==='perp')),'пройденный давно шаг — в повторе');
  assert.ok(all.indexOf('fig')<all.indexOf('tsph'),'пробел из диагностики раньше знакомого');
  const P1=C.plan({t:{}},{},F,MAIN,D0,D0); assert.strictEqual(P1.days.length,1); assert.ok(P1.days[0].exam);
});

test('уровни шага для карты пробелов', ()=>{
  assert.strictEqual(C.level({},null,D0,D0+5).k,'none');
  assert.strictEqual(C.level({},2,D0,D0+5).k,'idea');
  assert.strictEqual(C.level({sol:1},0,D0,D0+5).k,'seen');
  assert.strictEqual(C.level({r:[[D0,1,2]]},0,D0,D0+5).k,'help');
  assert.strictEqual(C.level({ok:1,r:[[D0,1,0],[D0+1,1,0]]},0,D0+1,D0+5).k,'own');
});
