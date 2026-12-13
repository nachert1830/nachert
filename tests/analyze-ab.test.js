/* Проверка tools/analyze-ab.js — разбора A/B по предрегистрации docs/PREREG-2026-12-07.md.
   node --test tests/analyze-ab.test.js   (без браузера и сети, ≈ 5 с)
   Статистика сверена с опубликованными/эталонными значениями; метрики — на ручных последовательностях событий;
   весь разбор — на синтетических данных с известным эффектом (находит), без эффекта (не находит чаще α) и с перекосом ветвей (SRM). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('path'), {execFileSync}=require('child_process');
const AB=require('../tools/analyze-ab.js'), S=AB.stat, LAB=require('../lk/lib/lab.js');
const near=(a,b,e,msg)=>assert.ok(Math.abs(a-b)<=e,(msg||'')+' '+a+' ≠ '+b);
/* волна 2 отложена решением владельца 08.12 (hold, stop = start): механизмы её разбора проверяем, временно «снимая» отсрочку (и в копиях AB.EXPS) */
const W2IDS=['e11-fade','e12-explain','e7-next','e10-aar','e13-conf','e14-first'];
function unhold(f){ const xs=W2IDS.map(id=>LAB.byId(id)).concat(AB.EXPS.filter(x=>W2IDS.indexOf(x.id)>=0)), keep=xs.map(x=>({x,stop:x.stop,hold:x.hold,go:x.go}));
  xs.forEach(x=>{ x.stop='2026-12-12'; x.go='2026-12-08T00:00:00Z'; delete x.hold; }); try{ return f(); } finally{ keep.forEach(k=>{ k.x.stop=k.stop; k.x.hold=k.hold; k.x.go=k.go; }); } }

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

/* ── волна W1–W6 (07.12, вечер; docs/HYPOTHESES-2026-12-07.md §2, lk/lib/lab.js e5…e10) ── */
const W=(e,dt,f)=>Object.assign({lid,e,ts:T+dt,arms:{}},f||{});
test('W1 e5-stuck: done2h — верная сверка того же варианта за 2 ч, подсказки разрешены', ()=>{
  const F=W('start',0,{t:'perp',sd:'7'}), f=(L,a)=>AB.METRICS.done2h.f([F].concat(L),F,a||far);
  assert.equal(f([W('res',H,{t:'perp',sd:'7',ok:1,h:2})]),1,'верно с подсказками за 1 ч — 1');
  assert.equal(f([W('res',3*H,{t:'perp',sd:'7',ok:1,h:0})]),0,'позже 2 ч — 0');
  assert.equal(f([W('res',10*M,{t:'perp',sd:'8',ok:1,h:0})]),0,'другой вариант — 0');
  assert.equal(f([W('res',10*M,{t:'perp',sd:'7',ok:0,h:0})]),0,'неверная сверка — 0');
  assert.equal(f([],T+H),null,'окно 2 ч не закрылось к срезу — нет наблюдения');
  assert.ok(AB.TRIGGER['e5-stuck']({e:'start'})&&!AB.TRIGGER['e5-stuck']({e:'watch'}));
  assert.ok(AB.TRIGGER['e6-gap']({e:'start'})&&AB.TRIGGER['e6-gap']({e:'watch'})&&!AB.TRIGGER['e6-gap']({e:'res'}));
});
test('W5 e9-bank: clean72 — чисто новый вариант той же темы за 72 ч после первой ошибки', ()=>{
  const F=W('fail',0,{t:'perp',sd:'s1',kind:'num'}), f=(L,a)=>AB.METRICS.clean72.f([F].concat(L),F,a||far);
  assert.equal(f([W('res',60*H,{t:'perp',sd:'s2',ok:1,h:0})]),1,'через 60 ч, другой вариант, чисто — 1');
  assert.equal(f([W('res',73*H,{t:'perp',sd:'s2',ok:1,h:0})]),0,'позже 72 ч — 0');
  assert.equal(f([W('res',H,{t:'perp',sd:'s2',ok:1,h:1})]),0,'с подсказкой — 0');
  assert.equal(f([W('res',H,{t:'perp',sd:'s1',ok:1,h:0})]),0,'тот же вариант — 0');
  assert.equal(f([W('res',H,{t:'par',sd:'s2',ok:1,h:0})]),0,'другая тема — 0');
  assert.equal(f([],T+48*H),null,'окно 72 ч не закрылось — нет наблюдения');
  assert.ok(AB.TRIGGER['e9-bank']({e:'fail',kind:'self'})&&!AB.TRIGGER['e9-bank']({e:'res',ok:0}));
});
test('topics72 (была W3 e7-next, исключена до старта): число разных тем без подсказок за 72 ч (Уэлч)', ()=>{
  const F=W('visit',0,{pg:'rk3'}), f=(L,a)=>AB.METRICS.topics72.f([F].concat(L),F,a||far);
  assert.equal(AB.METRICS.topics72.type,'num');
  assert.equal(f([W('res',H,{t:'perp',sd:'1',ok:1,h:0}),W('res',2*H,{t:'perp',sd:'2',ok:1,h:0}),W('res',3*H,{t:'par',sd:'3',ok:1,h:0}),
    W('res',4*H,{t:'tang',sd:'4',ok:1,h:1}),W('res',5*H,{t:'cone',sd:'5',ok:0,h:0}),W('res',80*H,{t:'sec',sd:'6',ok:1,h:0}),W('res',-H,{t:'sph',sd:'7',ok:1,h:0})]),2,
    'perp дважды — одна тема; с подсказкой, неверно, позже 72 ч и до триггера — не в счёт');
  assert.equal(f([]),0,'ничего не решил — 0 (ITT)'); assert.equal(f([],T+71*H),null);
});
test('W4 e8-back: триггер — первая верная сверка «Решу сам», не пробный РК3; solo48 — прежнее определение', ()=>{
  const X=AB.TRIGGER['e8-back']; assert.ok(X({e:'res',ok:1,h:2})&&X({e:'res',ok:1,src:1})); assert.ok(!X({e:'res',ok:0})&&!X({e:'res',ok:1,src:2}));
  const F=W('res',0,{t:'perp',sd:'s1',ok:1,h:0}); assert.equal(AB.METRICS.solo48.f([F,W('res',5*H,{t:'perp',sd:'s2',ok:1,h:0})],F,far),1);
  assert.equal(AB.EXPS.find(x=>x.id==='e8-back').primary,'solo48');
});
test('mockfix72 (была W6 e10-aar, исключена до старта): чисто решил тему, проваленную в пробном РК3', ()=>{
  const F=W('res',0,{t:'perp',ok:1,h:0,src:2}), bill=[F,W('res',3*M,{t:'par',ok:0,h:0,src:2}),W('res',6*M,{t:'tang',ok:0,h:0,src:2})];
  const f=(L,a)=>AB.METRICS.mockfix72.f(bill.concat(L),F,a||far);
  assert.equal(f([W('res',20*M,{t:'par',sd:'a',ok:1,h:0})]),1,'через 20 мин решил проваленную par чисто — 1');
  assert.equal(f([W('res',20*M,{t:'perp',sd:'a',ok:1,h:0})]),0,'perp в билете сошлась — не проваленная тема');
  assert.equal(f([W('res',H,{t:'tang',sd:'a',ok:1,h:1})]),0,'с подсказкой — 0');
  assert.equal(f([W('res',73*H,{t:'tang',sd:'a',ok:1,h:0})]),0,'позже 72 ч — 0');
  assert.equal(f([W('res',10*M,{t:'par',ok:1,h:0,src:2})]),0,'та же задача того же билета (src=2 в первые 60 мин) — не починка');
  assert.equal(f([W('res',30*H,{t:'par',ok:1,h:0,src:2})]),1,'следующий пробный билет через 30 ч — починка');
  assert.equal(AB.METRICS.mockfix72.f([F,W('res',3*M,{t:'par',ok:1,h:0,src:2})],F,far),null,'в билете всё сошлось — нет наблюдения');
  assert.equal(AB.METRICS.mockfix72.f(bill,F,T+H),null,'окно 72 ч не закрылось');
});
test('волна W1–W6: показ приёма сайтом — не действие для abandon; нажатие и открытие цепочки — действие', ()=>{
  const F=W('start',0,{t:'perp',sd:'s1'}), ab=L=>AB.METRICS.abandon.f([F].concat(L),F,far);
  for(const e of ['stuck','back','bank','aar']) assert.equal(ab([W(e,M,{t:'perp',a:'show'})]),1,e+' show — не действие');
  assert.equal(ab([W('bank',M,{n:2})]),1,'без a — показ'); assert.equal(ab([W('aar',M,{a:'go',t:'par'})]),0,'нажатие — действие');
  for(const e of ['stuck','back','bank','aar']) for(const a of ['go','no','off']) assert.equal(ab([W(e,M,{t:'perp',a})]),0,e+' a='+a+' — нажатие студента, действие');
  assert.equal(ab([W('stuck',M,{t:'perp',sig:'back'})]),1,'stuck без a (с sig) — показ');
  assert.equal(ab([W('gap',M,{t:'perp',sd:'s1',k:1})]),0,'открыл «Почему так?» — действие');
  assert.equal(AB.METRICS.abandon.f([F,W('fail',M,{kind:'num'}),W('visit',2*M,{pg:'rk3'})],F,far),1,'прежние автособытия — как раньше');
});
test('волна W1–W6: записи, своё семейство Холма из 6, H1–H3 не задеты; ветви независимы от e2 (≈ 50 %)', ()=>{
  const ids=['e5-stuck','e6-gap','e8-back','e9-bank'];
  /* e7-next и e10-aar волны 1 исключены до старта 08.12; с 09.12 под теми же id — записи волны 2 (семейство WAVE3, не WAVE2) */
  for(const id of ['e7-next','e10-aar']){ assert.equal(LAB.byId(id).start,'2026-12-08',id+' — волна 2 (старт перенесён на 08.12)'); assert.ok(!AB.WAVE2.some(f=>f[0]===id)); assert.ok(AB.WAVE3.some(f=>f[0]===id)); }
  for(const id of ids){ const x=LAB.byId(id); assert.ok(x,id); assert.equal(x.start,'2026-12-08'); assert.equal(x.stop,'2026-12-12'); assert.equal(x.hash,'fmix');
    assert.equal(x.ext,'tools/analyze-ab.js'); assert.equal(x.minN,50); assert.ok(x.arms.indexOf(x.was)>=0,id+': was — одна из ветвей');
    assert.match(x.decision,/нижняя граница разницы abandon[\s\S]*\+10 п\. п\./,id+': правило вреда'); assert.match(x.decision,/≥ 30/);
    assert.ok(AB.METRICS[x.primary]&&x.secondary.every(m=>AB.METRICS[m]),id+': все метрики определены'); assert.ok(LAB.METRICS[x.primary]);
    assert.equal(typeof AB.TRIGGER[id],'function'); assert.deepEqual(AB.EXPS.find(y=>y.id===id).guard,['abandon']); }
  assert.deepEqual(ids.map(id=>LAB.byId(id).was),['off','off','off','off'],'после стопа: e6 выключен (срез 13.12: вред); e5 (строку прятал CSS), e8, e9 — не было');
  for(const e of ['stuck','gap','back','bank','aar']) assert.ok(LAB.EVENTS.indexOf(e)>=0,'событие '+e);
  assert.deepEqual(AB.FAMILY.map(f=>f.join('.')),['e2-socratic.fix','e2-socratic.next','e3-plan.d1','e4-predict.solo48'],'семейство H1–H3 прежнее');
  assert.deepEqual(AB.WAVE2.map(f=>f.join('.')),['e5-stuck.done2h','e6-gap.solo48','e8-back.solo48','e9-bank.clean72']);
  /* Холм по каждому семейству отдельно: независимый пересчёт (черновик ждал, что больший p из двух не меняется, — неверно, когда 2·p_min > p_max) */
  const R=AB.analyzeAll(AB.synth({students:600,seed:5,mock:true}),{asof:Date.parse('2026-12-14T00:00:00Z')});
  const cell=([id,m])=>R.exps.find(x=>x.id===id).metrics.find(z=>z.metric===m);
  for(const FM of [AB.FAMILY,AB.WAVE2]){ const C=FM.map(cell); assert.ok(C.every(c=>c&&c.p!=null),'все первичные посчитаны');
    const ps=C.map(c=>c.p), ord=ps.map((p,i)=>i).sort((a,b)=>ps[a]-ps[b]); let run=0; const exp=[];
    ord.forEach((i,j)=>{ run=Math.max(run,Math.min(1,(ps.length-j)*ps[i])); exp[i]=run; });
    C.forEach((c,i)=>near(c.pHolm,exp[i],1e-12,FM[i].join('.'))); }
  const x2=AB.EXPS.find(x=>x.id==='e2-socratic'), N=4000, L=[]; for(let i=0;i<N;i++) L.push(AB.synth({students:1,seed:i+7})[0].lid);
  for(const id of ids){ const x=AB.EXPS.find(y=>y.id===id); let same=0;
    for(const l of L) same+=x2.arms.indexOf(AB.armOf(l,x2))===x.arms.indexOf(AB.armOf(l,x))?1:0;
    assert.ok(Math.abs(same/N-0.5)<0.03,'независимость ветвей e2 и '+id+': '+same/N); }
});
test('LABC (new/lab.js): pick/on — lab_force_ всегда; вне окна, служебный заход, отказ — «как до волны»; нет записи — выкл', ()=>{
  const fs=require('fs'), vm=require('vm');
  function load(store,o){ o=o||{}; const ls=store||{}, now=o.now||Date.parse('2026-12-07T12:00:00Z');
    class D extends Date{ constructor(...a){ if(a.length) super(...a); else super(now); } static now(){ return now; } }
    const ctx={self:{LAB},window:o.win||{},navigator:{webdriver:!!o.wd},location:{protocol:'https:',hostname:o.host||'nachert1830.ru',hash:''},
      localStorage:{getItem:k=>k in ls?ls[k]:null,setItem:(k,v)=>{ ls[k]=String(v); }},document:{addEventListener(){}},addEventListener(){},setInterval(){},setTimeout(){},
      crypto:{getRandomValues:a=>a},Date:D,Math,JSON,Array,Object,String,Uint8Array};
    Object.assign(ctx,o.win||{});   /* в браузере window — глобальный объект: FLAGS виден и так */
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','lab.js'),'utf8'),ctx); return ctx.self.LABC; }
  const ids=['e5-stuck','e6-gap','e8-back','e9-bank'], was=id=>LAB.byId(id).was, IN=Date.parse('2026-12-09T10:00:00Z');
  const C=load(); for(const id of ids){ assert.equal(C.pick(id),was(id),id+' вне окна (07.12)'); assert.equal(C.on(id),was(id)!==LAB.byId(id).control); }
  assert.equal(C.on('e5-stuck'),false,'e5 до волны не был виден'); assert.equal(C.on('e6-gap'),false); assert.equal(C.on('e8-back'),false);
  assert.equal(C.pick('e7-next'),'engine','e7-next (волна 2) до старта — как сайт сейчас: движок'); assert.equal(C.on('e10-aar'),false);
  assert.equal(C.on('нет-такого'),false); assert.equal(C.pick('нет-такого'),null);
  assert.equal(load({},{now:Date.parse('2026-12-13T10:00:00Z')}).pick('e5-stuck'),'off','после стопа — как до волны'); assert.equal(load({},{now:Date.parse('2026-12-13T10:00:00Z')}).pick('e6-gap'),'off','13.12: после среза e6 выключен у всех');
  for(const o of [{wd:true},{host:'localhost'},{win:{FLAGS:{owner:()=>true}}}]){ const Q=load({lab_id:'abcdefghij012345'},Object.assign({now:IN},o));
    for(const id of ids) assert.equal(Q.pick(id),was(id),id+' служебный заход '+JSON.stringify(Object.keys(o))); }
  assert.equal(load({lab_id:'abcdefghij012345',lab_ok:'0'},{now:IN}).pick('e6-gap'),'off','отказ от статистики — как до волны');
  const F=load({'lab_force_e5-stuck':'on','lab_force_e8-back':'on','lab_force_e7-next':'engine','lab_force_e9-bank':'чужое'},{wd:true,now:IN});
  assert.equal(F.on('e5-stuck'),true,'lab_force_ — всегда, даже для служебного захода'); assert.equal(F.on('e8-back'),true); assert.equal(F.pick('e7-next'),'engine','lab_force_ — ветвь записи волны 2');
  assert.equal(load({'lab_force_нет-такого':'on'},{now:IN}).pick('нет-такого'),null,'lab_force_ без записи — не принуждение'); assert.equal(F.on('e9-bank'),false,'чужое имя ветви — не принуждение');
  let k=0; for(let i=0;i<400;i++){ const l=AB.synth({students:1,seed:i+3})[0].lid, Q=load({lab_id:l},{now:IN});
    for(const id of ids){ assert.equal(Q.pick(id),LAB.arm(l,id),'в окне — ветвь по формуле сервера'); } k+=Q.on('e8-back')?1:0; }
  assert.ok(k>150&&k<250,'в окне ветви ≈ поровну: '+k);
  assert.equal(C.arm('e2-socratic'),'plain','arm e1–e4 прежний');
});
test('LABC: ошибка внутри — «как до волны» (e5-stuck → выкл, e6-gap → выкл после среза 13.12)', ()=>{
  const fs=require('fs'), vm=require('vm'), now=Date.parse('2026-12-09T10:00:00Z');
  class D extends Date{ constructor(...a){ if(a.length) super(...a); else super(now); } static now(){ return now; } }
  const bad={getItem(){ throw new Error('нет доступа'); },setItem(){ throw new Error('нет доступа'); }};
  const L2=Object.assign({},LAB,{arm(){ throw new Error('сбой'); },stepArm(){ throw new Error('сбой'); }});
  const ctx={self:{LAB:L2},window:{},navigator:{},location:{protocol:'https:',hostname:'nachert1830.ru',hash:''},localStorage:bad,document:{addEventListener(){}},addEventListener(){},setInterval(){},setTimeout(){},
    crypto:{getRandomValues:a=>a},Date:D,Math,JSON,Array,Object,String,Uint8Array};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','lab.js'),'utf8'),ctx); const C=ctx.self.LABC;
  assert.equal(C.pick('e5-stuck'),'off'); assert.equal(C.on('e5-stuck'),false); assert.equal(C.on('e6-gap'),false); assert.equal(C.pick('e7-next'),'engine'); assert.equal(C.on('e10-aar'),false);
  assert.equal(C.stepPick('e12-explain','perp','a1',1),'off','ошибка внутри — ветвь шага «как сейчас»'); assert.equal(C.stepOn('e12-explain','perp','a1',1),false);
});

/* ── волна 2 (08.12; docs/lab/WAVE2-SPEC.md, PREREG §8) ── */
test('волна 2: topics48 и mockfix48 — окна 48 ч; mockfail — провал в билете; триггеры', ()=>{
  const F=W('visit',0,{pg:'rk3'}), f=(L,a)=>AB.METRICS.topics48.f([F].concat(L),F,a||far);
  assert.equal(f([W('res',H,{t:'perp',sd:'1',ok:1,h:0}),W('res',47*H,{t:'par',sd:'2',ok:1,h:0}),W('res',49*H,{t:'tang',sd:'3',ok:1,h:0}),W('res',2*H,{t:'cone',sd:'4',ok:1,h:1})]),2,'позже 48 ч и с подсказкой — не в счёт');
  assert.equal(f([],T+47*H),null,'окно не закрылось');
  const G=W('res',0,{t:'perp',ok:1,h:0,src:2}), bill=[G,W('res',3*M,{t:'par',ok:0,h:0,src:2})], g=(L,a)=>AB.METRICS.mockfix48.f(bill.concat(L),G,a||far);
  assert.equal(g([W('res',47*H,{t:'par',sd:'a',ok:1,h:0})]),1); assert.equal(g([W('res',49*H,{t:'par',sd:'a',ok:1,h:0})]),0,'позже 48 ч — 0');
  assert.equal(g([W('res',10*M,{t:'par',ok:1,h:0,src:2})]),0,'тот же билет — не починка'); assert.equal(g([],T+47*H),null);
  assert.equal(AB.METRICS.mockfix48.f([G],G,far),null,'всё сошлось — нет наблюдения');
  assert.equal(AB.METRICS.mockfail.f(bill,G,far),1); assert.equal(AB.METRICS.mockfail.f([G],G,far),0); assert.equal(AB.METRICS.mockfail.f(bill,G,T+30*M),null);
  assert.ok(AB.TRIGGER['e11-fade']({e:'watch',t:'perp'})&&AB.TRIGGER['e11-fade']({e:'start',t:'perp'})&&!AB.TRIGGER['e11-fade']({e:'res',t:'perp'}));
  assert.ok(AB.TRIGGER['e7-next']({e:'visit',pg:'rk3'})&&!AB.TRIGGER['e7-next']({e:'visit',pg:'ig'}));
  for(const id of ['e10-aar','e13-conf']) assert.ok(AB.TRIGGER[id]({e:'res',src:2})&&!AB.TRIGGER[id]({e:'res',src:1}));
  /* «Пример с пропусками»: сверка с показанными шагами пишется с h = подсказки + k — solo48 её не засчитывает (определение прежнее) */
  const S0=W('watch',0,{t:'perp',sd:'w'}); assert.equal(AB.METRICS.solo48.f([S0,W('res',5*H,{t:'perp',sd:'f',ok:1,h:2,fd:2})],S0,far),0);
  /* показ кнопки fade — не действие для abandon, начало режима — действие */
  const A0=W('start',0,{t:'perp',sd:'s'}); assert.equal(AB.METRICS.abandon.f([A0,W('fade',M,{t:'perp',a:'show'})],A0,far),1); assert.equal(AB.METRICS.abandon.f([A0,W('fade',M,{t:'perp',a:'go',k:3})],A0,far),0);
});
test('волна 2: записи, семейство WAVE3 из 6 (внешние p — консервативно 1), FAMILY и WAVE2 прежние; ветви независимы от e2', ()=>{
  assert.deepEqual(AB.WAVE3.map(f=>f.join('.')),['e11-fade.solo48','e12-explain.nx1','e7-next.topics48','e10-aar.mockfix48','e13-conf.mockfix48','e14-first.out30']);
  assert.deepEqual(AB.WAVE2.map(f=>f.join('.')),['e5-stuck.done2h','e6-gap.solo48','e8-back.solo48','e9-bank.clean72'],'волна 1 прежняя');
  assert.deepEqual(AB.FAMILY.map(f=>f.join('.')),['e2-socratic.fix','e2-socratic.next','e3-plan.d1','e4-predict.solo48']);
  for(const id of ['e11-fade','e7-next','e10-aar','e13-conf']){ const x=AB.EXPS.find(y=>y.id===id); assert.ok(x,id); assert.deepEqual(x.guard,['abandon']);
    assert.ok(AB.METRICS[x.primary]&&x.secondary.every(m=>AB.METRICS[m]),id+': метрики определены'); }
  for(const id of ['e12-explain','e14-first']) assert.equal(AB.EXPS.find(y=>y.id===id),undefined,id+' — своим скриптом');
  for(const e of ['rk3res','fade','stp','chk','expl','conf','rkg_start','rkg_done','ig_nk','dzc','use','svy']) assert.ok(LAB.EVENTS.indexOf(e)>=0,'событие '+e);
  const rows=AB.synth({students:600,seed:5,mock:true,w2:true}), asof=Date.parse('2026-12-14T00:00:00Z');
  const R=AB.analyzeAll(rows,{asof}), R2=AB.analyzeAll(rows,{asof,extP:{'e12-explain.nx1':0.001,'e14-first.out30':0.04}});
  const cells=RR=>AB.WAVE3.map(([id,m])=>{ const r=RR.exps.find(x=>x.id===id); return r?r.metrics.find(z=>z.metric===m):RR.wave3ext[id+'.'+m]; });
  const C=cells(R); assert.ok(C.every(c=>c&&c.pHolm!=null),'все 6 в поправке');
  assert.equal(R.wave3ext['e12-explain.nx1'].p,null); assert.equal(R.wave3ext['e12-explain.nx1'].pHolm,1,'нет внешнего p — 1');
  const ps=[C[0].p,0.001,C[2].p,C[3].p,C[4].p,0.04], ord=ps.map((p,i)=>i).sort((a,b)=>ps[a]-ps[b]); let run=0; const exp=[]; ord.forEach((i,j)=>{ run=Math.max(run,Math.min(1,(6-j)*ps[i])); exp[i]=run; });
  cells(R2).forEach((c,i)=>near(c.pHolm,exp[i],1e-12,AB.WAVE3[i].join('.')));
  /* волна 2 в синтетике не меняет разбор H1–H3 и волны 1, кроме лишних студентов: при w2:false данные прежние */
  assert.deepEqual(AB.synth({students:200,seed:9,mock:true}),AB.synth({students:200,seed:9,mock:true,w2:false}));
  const x2=AB.EXPS.find(x=>x.id==='e2-socratic'), N=4000, L=[]; for(let i=0;i<N;i++) L.push(AB.synth({students:1,seed:i+7})[0].lid);
  for(const id of ['e11-fade','e7-next','e10-aar','e13-conf']){ const x=AB.EXPS.find(y=>y.id===id); let same=0;
    for(const l of L) same+=x2.arms.indexOf(AB.armOf(l,x2))===x.arms.indexOf(AB.armOf(l,x))?1:0;
    assert.ok(Math.abs(same/N-0.5)<0.03,'независимость ветвей e2 и '+id+': '+same/N); }
  const out=execFileSync(process.execPath,[path.join(__dirname,'..','tools','analyze-ab.js'),'--synth='+path.join(require('os').tmpdir(),'w2s.jsonl'),'--students=300'],{encoding:'utf8'}); assert.match(out,/записано событий/);
  const md=execFileSync(process.execPath,[path.join(__dirname,'..','tools','analyze-ab.js'),path.join(require('os').tmpdir(),'w2s.jsonl'),'--asof=2026-12-14T00:00:00Z'],{encoding:'utf8'});
  for(const id of ['e11-fade','e7-next','e10-aar','e13-conf']) assert.match(md,new RegExp('## '+id),'--synth видит '+id); assert.match(md,/WAVE3 \(m = 6\)/);
});
test('волна 2: разбор по шагу (V5) и по аккаунту (V4) — эффект находится, без эффекта — не чаще α; ветвь не по формуле отбрасывается', ()=>unhold(()=>{
  const SA=require('../tools/lab/step-ab.js'), TA=require('../tools/lab/tutor-ab.js'), asof=Date.parse('2026-12-14T00:00:00Z');
  const R=SA.analyze(SA.synth({students:1500,seed:3,p:[0.4,0.6]}),{asof,B:1000}), m=R.metrics.find(x=>x.metric==='nx1');
  assert.ok(m.boot.lo>0,'V5: эффект +20 п. п. находится: '+m.boot.lo); near(m.boot.d,0.2,0.06,'V5 d');
  let fp=0; for(let s=1;s<=40;s++){ const r=SA.analyze(SA.synth({students:200,seed:500+s,p:[0.5,0.5]}),{asof,B:400}).metrics.find(x=>x.metric==='nx1'); if(r.boot.p<0.05) fp++; }
  assert.ok(fp<=6,'V5 без эффекта — ложных находок '+fp+' из 40');
  const rows=SA.synth({students:50,seed:4}); const ks=rows.find(x=>x.e==='stp'&&x.ks); ks.sa=ks.sa==='on'?'off':'on';
  assert.equal(SA.analyze(rows,{asof,B:200}).armMismatch,1,'чужая ветвь шага — отброшена');
  const B=SA.analyze(rows,{asof,blind:true}); assert.equal(B.metrics.length,0,'слепой срез — без исходов');
  const T2=TA.analyze(TA.synth({accounts:1500,seed:3,p:[0.3,0.5]}),{asof,B:1000}), o=T2.metrics.find(x=>x.metric==='out30');
  assert.ok(o.boot.lo>0,'V4: эффект находится'); assert.equal(TA.analyze(TA.synth({accounts:60,seed:2}),{asof,guard:true}).metrics.map(x=>x.metric).join(),'down','--guard — только 👎');
  const J=TA.synth({accounts:20,seed:5}); J.push(Object.assign({},J[0],{x14:J[0].x14==='on'?'off':'on',ts:J[0].ts+1000}));
  assert.equal(TA.analyze(J,{asof,blind:true}).accountsDropped,1,'аккаунт с двумя ветвями — отброшен');
}));
test('LABC (new/lab.js), волна 2: stepPick/stepOn — по формуле сервера в окне; lab_force_; вне окна — «как сейчас»; события измерения после стопа', ()=>unhold(()=>{
  const fs=require('fs'), vm=require('vm');
  function load(store,o){ o=o||{}; const ls=store||{}, now=o.now; const sent=[];
    class D extends Date{ constructor(...a){ if(a.length) super(...a); else super(now); } static now(){ return now; } }
    const ctx={self:{LAB,CLUB_API:'https://api.x'},window:{},navigator:{webdriver:false},location:{protocol:'https:',hostname:'nachert1830.ru',hash:''},
      localStorage:{getItem:k=>k in ls?ls[k]:null,setItem:(k,v)=>{ ls[k]=String(v); }},document:{addEventListener(){},visibilityState:'visible'},addEventListener(){},setInterval(){},setTimeout(f){ return 1; },
      fetch:(u,b)=>{ sent.push(JSON.parse(b.body)); return Promise.resolve(); },crypto:{getRandomValues:a=>a},Date:D,Math,JSON,Array,Object,String,Uint8Array};
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','new','lab.js'),'utf8'),ctx); ctx.self.LABC._sent=sent; return ctx.self.LABC; }
  const IN=Date.parse('2026-12-10T10:00:00Z'), lid='abcdefghij012345';
  const C=load({lab_id:lid},{now:IN}); let on=0;
  for(let k=0;k<200;k++){ const a=C.stepPick('e12-explain','perp','s'+k,k%5); assert.equal(a,LAB.stepArm(lid,'e12-explain','perp','s'+k,k%5)); on+=a==='on'?1:0; }
  assert.ok(on>70&&on<130,'шаги ≈ поровну: '+on); assert.equal(C.pick('e12-explain'),'off','pick по шагу не считает — was'); assert.equal(C.pick('e14-first'),'off','аккаунт — на сервере');
  assert.equal(load({lab_id:lid},{now:Date.parse('2026-12-13T10:00:00Z')}).stepOn('e12-explain','perp','s1',1),false,'после стопа — как сейчас');
  assert.equal(load({lab_id:lid,'lab_force_e12-explain':'on'},{now:Date.parse('2026-12-13T10:00:00Z')}).stepOn('e12-explain','perp','s1',1),true,'lab_force_ — всегда');
  assert.equal(load({lab_id:lid,lab_ok:'0'},{now:IN}).stepOn('e12-explain','perp','s1',1),false,'отказ — как сейчас');
  assert.equal(C.pick('e11-fade'),LAB.arm(lid,'e11-fade')); assert.equal(C.pick('e7-next'),LAB.arm(lid,'e7-next'));
}));

/* ── тетради и ДЗ (08.12; docs/lab/WAVE2-SPEC.md «Тетради и ДЗ») ── */
test('тетради и ДЗ: события wbs, wbr, dzs, dzchk не меняют разбор экспериментов со стартом до 10.12 (H1–H3, волна 1, волна 2)', ()=>{
  const W4EV=require('../lk/lib/ab.js').W4EV; assert.deepEqual(W4EV,['wbs','wbr','dzs','dzchk']);
  for(const e of W4EV) assert.ok(LAB.EVENTS.indexOf(e)>=0,'событие '+e);
  assert.ok(!LAB.EXPS.some(x=>/^e2[1-9]/.test(x.id)),'экспериментов на тетрадях и ДЗ не записано (BETS e15–e17 — hold; e18-think, e20-why, i2-guess — весь сайт с 09.12, свой разбор tools/lab/guess-ab.js)');
  const asof=Date.parse('2026-12-14T00:00:00Z'), rows=AB.synth({students:500,seed:12,mock:true,w2:true}), add=[];
  rows.forEach((x,i)=>{ if(i%3) return; const y=k=>Object.assign({},x,{ts:x.ts+(k+1)*60e3}); delete y(0).t;
    add.push(Object.assign(y(0),{e:'wbs',c:'ng',n:85,m:'try',t:undefined,sd:undefined,ok:undefined,h:undefined}),Object.assign(y(1),{e:'wbr',c:'ng',n:85,r:2,h:0,t:undefined,sd:undefined,ok:undefined}),
      Object.assign(y(2),{e:'dzs',d:'ng4',n:13,m:'watch',t:undefined,sd:undefined,ok:undefined,h:undefined}),Object.assign(y(3),{e:'dzchk',d:'ng2',n:4,ok:1,m:'11',t:undefined,sd:undefined,h:undefined}),
      Object.assign(y(4),{e:'wbs',c:'ng',n:86,m:'watch',t:undefined,sd:undefined,ok:undefined,h:undefined,ts:x.ts+DAYMS}));
  });
  const strip=R=>JSON.stringify({exps:R.exps.filter(x=>!/^e1[89]/.test(x.id)),e1:R.e1&&Object.assign({},R.e1,{at:0}),w:R.wave3ext});
  const A=AB.analyzeAll(rows,{asof}), B=AB.analyzeAll(rows.concat(add),{asof});
  assert.ok(add.length>200); assert.equal(strip(B),strip(A),'разбор e1–e14 тот же');
});
const DAYMS=864e5;

test('подача через наставника: свечение (a=show) — не действие в abandon волны 2, нажатие, отказ и ответ — действие', ()=>unhold(()=>{
  const x=AB.EXPS.find(y=>y.id==='e13-conf'), lid='aaaaaaaaaaaaaaaa', arm=AB.armOf(lid,x), T0=Date.parse('2026-12-10T10:00:00Z'), asof=Date.parse('2026-12-14T00:00:00Z');
  const run=extra=>{ const rows=[{lid,e:'res',t:'perp',sd:'q1',ok:0,h:0,src:2,ts:T0}].concat(extra.map((o,i)=>Object.assign({lid,ts:T0+(i+1)*60e3},o))).map(r=>Object.assign({arms:{'e13-conf':arm}},r));
    const r=AB.analyzeExp(x,AB.normalize(rows),{asof}).metrics.find(m=>m.metric==='abandon'); return r.arms[arm].k; };
  assert.equal(run([{e:'conf',a:'show'},{e:'aar',a:'show',n:1},{e:'fade',t:'perp',a:'show'},{e:'expl',t:'perp',sd:'q1',k:1,a:'show'}]),1,'одни свечения — ушёл');
  for(const o of [{e:'conf',a:'go'},{e:'conf',a:'no'},{e:'conf',t:'perp',L:'a',c:2},{e:'expl',t:'perp',sd:'q1',k:1,ok:1},{e:'fade',t:'perp',a:'no'}]) assert.equal(run([o]),0,JSON.stringify(o));
}));

/* ── 08.12: старт волны 2 перенесён на 08.12, фактический старт — go (время выпуска) ── */
test('волна 2 с 08.12: окно разбора — с go; события волны 2 у волны 1 по-прежнему не учитываются (по списку WAVE3, не по дате)', ()=>{
  const x=Object.assign({},AB.EXPS.find(y=>y.id==='e13-conf')), lid='bbbbbbbbbbbbbbbb', arm=AB.armOf(lid,x), asof=Date.parse('2026-12-14T00:00:00Z');
  const rows=[{lid,e:'res',t:'perp',sd:'q1',ok:0,h:0,src:2,ts:Date.parse('2026-12-08T05:00:00Z'),arms:{'e13-conf':arm}}];
  assert.equal(AB.analyzeExp(x,AB.normalize(rows),{asof}).triggered[arm],1,'go нет — окно с 00:00 08.12');
  x.go='2026-12-08T20:00:00Z'; assert.equal(AB.analyzeExp(x,AB.normalize(rows),{asof}).triggered[arm],0,'до выпуска — не триггер');
  assert.equal(require('../lk/lib/ab.js').t0Of({start:'2026-12-08',go:null}),Date.parse('2026-12-08T00:00:00Z'));
  /* волна 1 (e5-stuck, старт тоже 08.12) не видит conf, хотя дата старта та же */
  const x5=AB.EXPS.find(y=>y.id==='e5-stuck'), a5=AB.armOf(lid,x5), T=Date.parse('2026-12-09T10:00:00Z');
  const r5=[{lid,e:'start',t:'perp',sd:'q1',ts:T,arms:{'e5-stuck':a5}},{lid,e:'conf',t:'perp',L:'a',c:2,ts:T+60e3,arms:{'e5-stuck':a5}}];
  assert.equal(AB.analyzeExp(x5,AB.normalize(r5),{asof}).metrics.find(m=>m.metric==='abandon').arms[a5].k,1,'conf волне 1 — не действие (не виден)');
});
test('замок: в день старта запись с пустым go перезаписывается, с наступившим go — нет; запись без поля go — нет', ()=>{
  const fs=require('fs'), os=require('os'), src=fs.readFileSync(path.join(__dirname,'..','tools','lab','lock.js'),'utf8');
  const m=/const begun=([^\n]+);/.exec(src); assert.ok(m,'правило begun в lock.js');
  const mk=today=>new Function('today','return '+m[1])(today);
  const b=mk('2026-12-08');
  assert.equal(b({start:'2026-12-08',go:null}),false,'go пусто — до выпуска'); assert.equal(b({start:'2026-12-08',go:'2026-12-08T00:00:01Z'}),true,'выпуск был');
  assert.equal(b({start:'2026-12-08',go:'2099-01-01T00:00:00Z'}),false); assert.equal(b({start:'2026-12-08'}),true,'без go — день старта = начался');
  assert.equal(mk('2026-12-09')({start:'2026-12-08',go:null}),true,'на следующий день — начался в любом случае'); assert.equal(b({start:'2026-12-09'}),false);
});
