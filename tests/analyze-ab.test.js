/* Проверка tools/analyze-ab.js — разбора A/B по предрегистрации docs/PREREG-2026-12-07.md.
   node --test tests/analyze-ab.test.js   (без браузера и сети, ≈ 5 с)
   Статистика сверена с опубликованными/эталонными значениями; метрики — на ручных последовательностях событий;
   весь разбор — на синтетических данных с известным эффектом (находит), без эффекта (не находит чаще α) и с перекосом ветвей (SRM). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('path'), {execFileSync}=require('child_process');
const AB=require('../tools/analyze-ab.js'), S=AB.stat, LAB=require('../lk/lib/lab.js');
const near=(a,b,e,msg)=>assert.ok(Math.abs(a-b)<=e,(msg||'')+' '+a+' ≠ '+b);

test('статистика: эталонные значения', ()=>{
  near(S.normInv(0.975),1.959964,1e-6,'z 0,975');
  near(S.normCdf(1.959964),0.975,1e-6,'Φ');
  near(S.fisher(3,1,1,3),0.4857143,1e-6,'Фишер, «дама пробует чай»');
  near(S.fisher(1,9,11,3),0.002759,2e-6,'Фишер, пример R fisher.test (таблица 1,9 / 11,3)');
  /* R: t.test(1:5, c(2,4,6,8,10)) → t = -1.8974, df = 5.8824, p = 0.1075, ДИ [-6.8877; 0.8877] */
  const w=S.welch([1,2,3,4,5],[2,4,6,8,10]); near(w.p,0.1075,5e-4,'Уэлч p'); near(w.df,5.8824,1e-3,'Уэлч df'); near(w.lo,-6.8877,2e-3,'Уэлч ДИ');
  /* Newcombe 1998, табл. II (a): 56/70 против 48/80 → 0,2000 [0,0524; 0,3339] */
  const d=S.newcombe(56,70,48,80); near(d.lo,0.0524,5e-4); near(d.hi,0.3339,5e-4);
  assert.deepEqual(S.holm([0.01,0.04,0.03,0.005]).map(x=>+x.toFixed(4)),[0.03,0.06,0.06,0.02],'Холм');
  assert.equal(S.nPerArm(0.5,0.6,0.05,0.8),388,'50 % → 60 %, α = 0,05, мощность 0,8: 388 на ветвь (классическая формула)');
  near(S.mde(0.5,388,0.05,0.8),0.1,0.002,'МДЭ обратна размеру выборки');
  near(S.srm([500,500]).p,1,1e-9); assert.ok(S.srm([560,440]).p<0.001,'перекос 56/44 на 1000 — тревога');
});

const lid='abcdefghij012345', ar={'e2-socratic':'plain'}, T=Date.parse('2026-12-09T09:00:00Z'), M=60e3, H=3600e3;
const ev=(e,dt,f)=>Object.assign({lid,e,ts:T+dt,arms:ar,t:'perp',sd:'s1'},f||{});
const F=ev('fail',0,{kind:'num'}), far=T+10*24*H;

test('метрики e2: дорешал, «Показать решение», 30 минут, следующий вариант', ()=>{
  const fix=L=>AB.METRICS.fix.f(L,F,far);
  assert.equal(fix([F,ev('retry',5*M,{ok:1})]),1,'верный повтор за 5 мин');
  assert.equal(fix([F,ev('reveal',2*M),ev('retry',5*M,{ok:1})]),0,'после «Показать решение» — не сам');
  assert.equal(fix([F,ev('retry',31*M,{ok:1})]),0,'позже 30 мин — не считается');
  assert.equal(fix([F,ev('retry',5*M,{ok:1,sd:'s2'})]),0,'другой вариант — не «тот же»');
  assert.equal(AB.METRICS.fix.f([F],F,T+10*M),null,'окно не закрыто к срезу — нет наблюдения');
  const nx=L=>AB.METRICS.next.f(L,F,far);
  assert.equal(nx([F,ev('res',5*H,{sd:'s2',ok:1,h:0})]),1);
  assert.equal(nx([F,ev('res',5*H,{sd:'s2',ok:1,h:1})]),0,'с подсказкой — не сам');
  assert.equal(nx([F,ev('res',5*H,{sd:'s1',ok:1,h:0})]),null,'тот же вариант — не следующий');
  assert.equal(nx([F,ev('res',49*H,{sd:'s2',ok:1,h:0})]),null,'позже 48 ч');
  assert.equal(AB.METRICS.abandon.f([F,ev('plan',1000)],F,far),1,'показ карточки сайтом — не действие студента');
  assert.equal(AB.METRICS.abandon.f([F,ev('retry',2*M,{ok:0})],F,far),0);
});

test('метрики e3: D1 — по календарю Москвы', ()=>{
  const R=Object.assign(ev('res',0),{ts:Date.parse('2026-12-09T20:30:00Z')});   /* 23:30 МСК 09.12 */
  const v=iso=>({lid,e:'visit',ts:Date.parse(iso)});
  assert.equal(AB.METRICS.d1.f([R,v('2026-12-09T21:30:00Z')],R,far),1,'00:30 МСК 10.12 — уже следующий день');
  assert.equal(AB.METRICS.d1.f([R,v('2026-12-09T20:50:00Z')],R,far),0,'23:50 МСК того же дня — не D1');
  assert.equal(AB.METRICS.d1.f([R],R,Date.parse('2026-12-10T12:00:00Z')),null,'следующий день ещё не кончился');
});

test('разбор: известный эффект находится, ДИ не включает 0; Холм применён', ()=>{
  const R=AB.analyzeAll(AB.synth({students:3000,seed:11}));
  const get=(id,m)=>R.exps.find(x=>x.id===id).metrics.find(x=>x.metric===m);
  for(const [id,m] of [['e2-socratic','fix'],['e3-plan','d1']]){ const r=get(id,m); assert.ok(r.diff.lo>0,id+'.'+m+': '+JSON.stringify(r.diff)); assert.ok(r.pHolm<0.05&&r.pHolm>=r.p); }
  assert.ok(R.exps.every(x=>!x.srm.alarm),'ветви поровну');
  assert.equal(R.exps[0].armMismatch,0);
});

test('разбор: без эффекта ложные «находки» — не чаще α (150 повторов)', ()=>{
  const z={fix:[.35,.35],next:[.45,.45],d1:[.25,.25],solo:[.2,.2]}; let fp=0, cover=0; const N=150;
  for(let s=1;s<=N;s++){ const R=AB.analyzeAll(AB.synth({students:500,seed:1000+s,eff:z}),{exp:'e2-socratic'}); const r=R.exps[0].metrics.find(x=>x.metric==='fix');
    if(r.p<0.05) fp++; if(r.diff.lo<=0&&r.diff.hi>=0) cover++; }
  assert.ok(fp/N<=0.09,'доля p < 0,05 без эффекта: '+fp/N);
  assert.ok(cover/N>=0.91,'95 % ДИ накрывает 0: '+cover/N);
});

test('SRM: потеря части одной ветви поднимает тревогу; чужая ветвь в записи отбрасывается', ()=>{
  const R=AB.analyzeAll(AB.synth({students:2000,seed:21,skew:0.2}),{exp:'e2-socratic'}); assert.equal(R.exps[0].srm.alarm,true);
  const rows=AB.synth({students:200,seed:22}); const x=AB.EXPS.find(e=>e.id==='e2-socratic');
  const bad=rows.map(r=>Object.assign({},r,{arms:Object.assign({},r.arms,{'e2-socratic':x.arms.find(a=>a!==AB.armOf(r.lid,x))})}));
  const R2=AB.analyzeAll(bad,{exp:'e2-socratic'}); assert.equal(R2.exps[0].armMismatch,bad.length); assert.equal(R2.exps[0].students.plain+R2.exps[0].students.socratic,0);
});

test('ветви: формула совпадает с сервером при регистрации; эксперименты независимы между собой', ()=>{
  const ids=AB.EXPS.map(x=>x.id); let agree=0, n=0;
  for(let i=0;i<3000;i++){ const l=AB.synth({students:1,seed:i+1})[0].lid; const a=AB.EXPS.map(x=>x.arms.indexOf(AB.armOf(l,x)));
    agree+=a[0]===a[1]?1:0; n++; assert.equal(AB.armOf(l,AB.EXPS[0]),AB.EXPS[0].arms[LAB.fmix(LAB.hash(l+'|'+ids[0]))%2]); }
  assert.ok(Math.abs(agree/n-0.5)<0.05,'совпадение ветвей e2 и e3: '+agree/n);
});

test('слепой срез: только численность ветвей; CLI работает', ()=>{
  const R=AB.analyzeAll(AB.synth({students:300,seed:31}),{blind:true}); assert.ok(R.exps.every(x=>x.metrics.length===0));
  assert.match(AB.markdown(R),/Слепой срез/);
  const out=execFileSync(process.execPath,[path.join(__dirname,'..','tools','analyze-ab.js'),'--power','--p0=0.3','--n=200','--alpha=0.05'],{encoding:'utf8'});
  assert.match(out,/\+13,5 п\. п\./,'МДЭ при 30 % и 200 на ветвь');
});
