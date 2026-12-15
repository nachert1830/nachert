/* Движок подготовки к РК3 (lk/lib/rk3engine.js): «истории» модели памяти, готовность, выбор хода и подгонка по всем студентам */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../../lk/lib/rk3engine.js');
const MA=require('../lib/rk3/mastery.js');
const GEN=require('../lib/rk3/gen.js');

const D=20400;
const one=(id,r,extra)=>({t:{[id]:Object.assign({r},extra||{})}});
const p=(s,id,T,x)=>E.pOf(E.student(s,{}),id,T,x||0);

test('шаги и части билета совпадают с генератором',()=>{
  assert.deepEqual(E.IDS,GEN.MAIN.map(T=>T.id));
  GEN.MAIN.forEach(T=>assert.equal(E.GROUP[T.id],T.g,T.id)); });

test('частоты — из реальных билетов (mastery.js → TICKETS), со сглаживанием',()=>{
  const F=MA.freq();
  ['A','B','V'].forEach(P=>{ Object.keys(F[P]).forEach(id=>assert.ok(E.FREQ[P][id]>0,P+' '+id));
    const s=Object.values(E.FREQ[P]).reduce((a,b)=>a+b,0); assert.ok(Math.abs(s-1)<1e-9,P+' сумма '+s);
    /* порядок частот тот же, что в билетах */
    const ids=Object.keys(F[P]); ids.forEach(a=>ids.forEach(b=>{ if(F[P][a]>F[P][b]) assert.ok(E.FREQ[P][a]>E.FREQ[P][b],a+'>'+b); })); });
  /* полные билеты T9 — ровно билеты с тремя частями */
  const full=MA.TICKETS.filter(t=>t.A&&t.B&&t.V).map(t=>[t.A[0],t.B[0],t.V[0]].join());
  assert.deepEqual(E.T9.map(x=>x.join()).sort(),full.sort()); });

test('память: забывание, интервалы, подсказки, трудность',()=>{
  const s=one('tcone',[[D,1,0]]);
  assert.ok(p({t:{}},'tcone',D)<0.15,'не начат — низко');
  assert.ok(p(s,'tcone',D+1)>p(s,'tcone',D+7)&&p(s,'tcone',D+7)>p(s,'tcone',D+14),'забывается со временем');
  assert.ok(p(one('tcone',[[D,1,2]]),'tcone',D+1)<p(s,'tcone',D+1),'с подсказкой — слабее');
  assert.ok(p(one('tcone',[[D,0,0]]),'tcone',D)<0.3,'не сошлось — низко');
  const spaced=one('tcone',[[D,1,0],[D+2,1,0],[D+6,1,0]]), massed=one('tcone',[[D,1,0],[D,1,0],[D,1,0]]);
  assert.ok(p(spaced,'tcone',D+13)>p(massed,'tcone',D+13)+0.05,'эффект интервалов: врозь держится лучше, чем подряд');
  assert.ok(p(s,'tcone',D+1,1)<p(s,'tcone',D+1,0),'трудная задача труднее');
  /* старые записи без источника и пройденные до журнала читаются */
  assert.ok(p({t:{fig:{ok:D-3}}},'fig',D)>0.3,'пройден до журнала — засчитан'); });

test('Эло: сильный студент — выше шанс на нетронутом шаге, чем слабый',()=>{
  const strong={t:{}}, weak={t:{}};
  ['perp','fig','apex','tsph','proj'].forEach(id=>{ strong.t[id]={r:[[D,1,0],[D+2,1,0]]}; weak.t[id]={r:[[D,0,0],[D+2,0,1]]}; });
  assert.ok(p(strong,'ttor',D+3)>p(weak,'ttor',D+3)*2); });

test('опора: фигура держится на перпендикуляре',()=>{
  const S=E.student(one('fig',[[D,1,0]]),{});
  assert.ok(E.pOf(S,'perp',D+1,0)>0.3,'успех на фигуре — след и перпендикуляру'); });

test('готовность: 0 без решений, растёт с решениями, падает со сроком',()=>{
  assert.equal(E.readiness({t:{}},{today:D,exam:D+5}).pct,0);
  const all={t:{}}; E.IDS.forEach(id=>{ all.t[id]={r:[[D,1,0],[D+3,1,0]]}; });
  const near=E.readiness(all,{today:D+4,exam:D+5}), far=E.readiness(all,{today:D+4,exam:D+15});
  assert.ok(near.pct>=70&&near.pct<=97,'всё решено дважды — высоко, но не 100: '+near.pct);
  assert.ok(far.pct<near.pct,'к далёкой дате — ниже');
  const half={t:{}}; ['perp','fig','apex'].forEach(id=>{ half.t[id]={r:[[D,1,0]]}; });
  const h=E.readiness(half,{today:D+1,exam:D+3}); assert.ok(h.pct>5&&h.pct<45,'только задача А — треть с небольшим: '+h.pct);
  assert.ok(h.parts.A>h.parts.B); });

test('ход: правила и расчёт',()=>{
  const nx=(s,o)=>E.next(s,Object.assign({today:D,exam:D+7},o||{}));
  /* 14.12: самостоятельная работа — тему студент проходил на лекции и семинаре: новичку сразу «реши сам», тема — по пользе для билета,
     но только с начатыми опорами (fig / apex / figx — после perp); прежнее «с нуля, сначала разбор» — opt.teach */
  const n0=nx({t:{}}); assert.deepEqual([n0.id,n0.mode],['perp','try'],'новичок — шаг 1, сразу сам (совпадает со снимком страницы)');
  const n1=nx({t:{perp:{r:[[D,1,0]],ok:D}}},{today:D+1}); assert.equal(n1.mode,'try'); assert.notEqual(n1.id,'perp','дальше — по пользе для билета, не обязательно по порядку');
  const n2=nx({t:{tsph:{r:[[D,1,0]],ok:D}}},{today:D+1}); assert.ok(!['fig','apex','figx'].includes(n2.id),'без опоры perp — не фигура: '+n2.id);
  assert.deepEqual([nx({t:{}},{teach:1}).id,nx({t:{}},{teach:1}).mode],['perp','watch'],'режим преподавателя — шаг 1, разбор');
  const w=nx({t:{perp:{w:D,sol:1}}}); assert.equal(w.id,'perp'); assert.equal(w.mode,'try','досмотрел — сразу сам');
  const re=nx({t:{perp:{r:[[D-2,1,0]],ok:D-2},fig:{w:D-1,r:[[D,0,0]]}}}); assert.equal(re.id,'fig'); assert.equal(re.mode,'try','не сошлось — ещё раз');
  const re3=nx({t:{perp:{r:[[D-2,1,0]],ok:D-2},fig:{w:D-1,r:[[D,0,0],[D,0,0],[D,0,0]]}}}); assert.notEqual(re3.id+re3.mode,'figtry','после трёх неудач подряд — не долбить тот же шаг');
  /* правило «любой билет»: проваленная частая тема — раньше повторов */
  const s3={t:{}}; E.IDS.forEach(id=>{ s3.t[id]={w:D-5,r:[[D-5,1,0]],ok:D-5}; }); s3.t.ttor={w:D-5,r:[[D-5,0,0],[D-4,0,1]]};
  assert.equal(nx(s3).id,'ttor');
  /* всё решено — пробный РК3; без даты экзамена — нет */
  const all={t:{}}; E.IDS.forEach(id=>{ all.t[id]={w:D-5,r:[[D-5,1,0],[D-2,1,0]],ok:D-5}; });
  assert.equal(nx(all).kind,'exam'); assert.equal(nx(all,{exam:null}).kind,'step'); assert.equal(nx(all,{examOpen:false}).kind,'step');
  /* пробный был вчера — не снова */
  assert.equal(nx(Object.assign({x:{best:2,h:[{d:D-1,s:2}]}},all)).kind,'step');
  /* закрытые шаги не предлагаются */
  const r=nx({t:{}},{open:id=>id!=='perp'}); assert.notEqual(r.id,'perp');
  assert.equal(nx({t:{}},{open:()=>false}),null);
  /* сегодня уже чисто решён — не повторять сегодня */
  const one_=nx(all,{exam:null}); const after=JSON.parse(JSON.stringify(all)); after.t[one_.id].r.push([D,1,0]);
  assert.notEqual(nx(after,{exam:null}).id,one_.id); });

test('ход стабилен при перерисовке (встряска Томпсона детерминирована)',()=>{
  const s={t:{}}; ['perp','fig','apex','tsph','tcone'].forEach(id=>{ s.t[id]={w:D-4,r:[[D-4,1,0]],ok:D-4}; });
  const a=E.next(s,{today:D,exam:D+6}), b=E.next(s,{today:D,exam:D+6});
  assert.deepEqual(a,b); });

test('трудная задача — когда шанс на ней не ниже 60 %',()=>{
  assert.equal(E.hardFor({t:{}},'fig',{today:D}),0);
  const s=one('tcone',[[D-6,1,0],[D-3,1,0],[D-1,1,0]],{w:D-6}); assert.equal(E.hardFor(s,'tcone',{today:D}),1); });

test('подгонка: мало данных — стартовые; синтетические студенты с трудным тором — тор труднее',()=>{
  assert.equal(E.fit([]).params,null);
  /* генерируем студентов по модели, где тор и сферы с постоянным центром заметно труднее, чем в стартовых параметрах */
  let a=7; const r=()=>{ a=(a*1103515245+12345)>>>0; return a/4294967296; };
  const IDS11=E.IDS.filter(id=>id!=='monge');   /* 09.12: сценарий — те же 11 шагов, что до шага «Теорема Монжа» (тот же ряд случайных чисел) */
  const TRUE=E.params({beta:Object.assign({},E.DEF.beta,{ttor:-1.6,csph:-1.4})}), ev=[];
  /* история — по 11 прежним шагам (как до 09.12): новые шаги в движке есть, но в синтетике не нужны — их β остаются стартовыми */
  const POOL=E.IDS.filter(id=>!['figx','tocyl','lsx','monge'].includes(id));
  for(let u=0;u<90;u++){ const lid=('s'+u+'xxxxxxxxxxxxxxxx').slice(0,16), list=[];
    for(let d=0;d<10;d++) for(let k=0;k<4;k++){ const id=POOL[Math.floor(r()*POOL.length)], ts=(D+d)*864e5+k*1000;
      const st={t:{}}; list.forEach(e=>{ (st.t[e.t]=st.t[e.t]||{r:[]}).r.push([Math.floor(e.ts/864e5),e.ok,e.h,0,null,1]); });
      const S=E.student(st,{params:TRUE}), pr=E.pOf(S,id,D+d,0), ok=r()<pr?1:0, e={lid,e:'res',t:id,ok,h:0,x:0,src:1,ts};
      list.push(e); ev.push(e); } }
  const f=E.fit(ev,{minRows:500,minStudents:30,iters:250});
  assert.ok(f.params,'подгонка принята: '+f.why+' '+JSON.stringify(f.loss));
  assert.ok(f.params.beta.ttor<E.DEF.beta.ttor-0.3,'тор стал труднее: '+f.params.beta.ttor);
  assert.ok(f.loss.fit<f.loss.def); });

test('сервер: события «res» хранят трудность, секунды и способ сверки; /api/lab/rk3fit отдаёт параметры или null',async()=>{
  const {club}=require('./helpers'), LABS=require('../lib/lab'), LAB=require('../../lk/lib/lab.js');
  assert.deepEqual(LABS.clean({e:'res',t:'fig',ok:1,h:0,x:1,s:640,src:1,name:'Аня'}),{e:'res',t:'fig',ok:1,h:0,x:1,s:640,src:1});
  assert.deepEqual(LABS.clean({e:'res',t:'fig',ok:0,h:1,x:0,s:99999,src:7}),{e:'res',t:'fig',ok:0,h:1,x:0,s:7200,src:2});
  assert.deepEqual(LABS.clean({e:'start',t:'fig',x:1,s:5}),{e:'start',t:'fig'},'у начала — без лишних полей');
  const c=club(); c.clock.t=Date.parse(LAB.EXPS[0].start+'T12:00:00Z');
  await c.call('POST','/api/lab/ev',{lid:'abcdefghij012345',ev:[{e:'res',t:'perp',ok:1,h:0,x:1,s:300,src:1}]});
  const row=(await c.store.scan('lab')).find(x=>x.e==='res'); assert.equal(row.x,1); assert.equal(row.s,300); assert.equal(row.src,1);
  const r=await c.call('GET','/api/lab/rk3fit'); assert.equal(r.status,200); assert.equal(r.data.params,null); assert.equal(r.data.n,1); });

test('проверка на всех: пороги записаны 06.12 до данных и не меняются',()=>{
  assert.equal(JSON.stringify(E.CHECK),'{"date":"2026-12-06","minAttempts":1000,"minStudents":60,"auc":0.65,"ece":0.1,"examMin":60,"bias":0.1}');
  assert.ok(Object.isFrozen(E.CHECK)); });

test('проверка на всех: журнал «до дня РК3», прогноз до попытки, разбор check()',()=>{
  /* журнал до дня E: попытки с дня E убраны */
  const s={t:{fig:{ok:D+5,w:D,sol:1,r:[[D,1,0],[D+5,0,0]]},ttor:{w:D+5,sol:1}}};
  const b=E.before(s,D+5); assert.deepEqual(b.t.fig.r,[[D,1,0]]); assert.equal(b.t.fig.ok,undefined); assert.equal(b.t.ttor.w,undefined); assert.equal(b.t.ttor.sol,undefined);
  const f=E.examForecast(s,D+5,{}); ['pa','pb','pv','rd'].forEach(k=>assert.ok(f[k]>=0&&f[k]<=100,k));
  assert.ok(E.predict(s,'fig',{today:D+1})>E.predict({t:{}},'fig',{today:D+1}));
  /* мало данных — «идёт набор» */
  assert.match(E.check([]).attempts.verdict,/данных нет/);
  /* честный прогноз (исход выпадает с той вероятностью, что предсказана) проходит; перевёрнутый — нет */
  let a=11; const r=()=>{ a=(a*1103515245+12345)>>>0; return a/4294967296; };
  const good=[], bad=[];
  for(let u=0;u<80;u++) for(let k=0;k<15;k++){ const p=0.05+0.9*r(), y=r()<p?1:0, base={lid:'u'+u,e:'res',t:'fig',ok:y,h:0,ts:k};
    good.push(Object.assign({pp:Math.round(p*100)},base)); bad.push(Object.assign({pp:Math.round((1-p)*100)},base)); }
  for(let u=0;u<70;u++){ const p=[0.2+0.7*r(),0.1+0.8*r(),0.1+0.8*r()], y=p.map(x=>r()<x?1:0);
    good.push({lid:'u'+u,e:'rk3',a:y[0],b:y[1],v:y[2],pa:Math.round(p[0]*100),pb:Math.round(p[1]*100),pv:Math.round(p[2]*100),rd:50,ts:99}); }
  const G=E.check(good), B=E.check(bad);
  assert.ok(G.attempts.ready); assert.match(G.attempts.verdict,/сбывается/); assert.ok(G.attempts.auc>0.7,'AUC '+G.attempts.auc);
  assert.match(B.attempts.verdict,/не сбывается/);
  assert.ok(G.exam.ready&&G.exam.n===70); assert.match(G.exam.verdict,/сбывается/,JSON.stringify(G.exam));
  assert.ok(E.checkReport(G).includes('Движок РК3')); });

test('сервер: событие rk3 и прогноз в res; /api/admin/rk3check',async()=>{
  const LABS=require('../lib/lab');
  assert.deepEqual(LABS.clean({e:'rk3',a:1,b:0,v:'1',pa:80,pb:40.4,pv:130,rd:55,name:'x'}),{e:'rk3',a:1,b:0,v:1,pa:80,pb:40,pv:100,rd:55});
  assert.equal(LABS.clean({e:'rk3',a:1}),null,'без прогноза — не берём');
  assert.deepEqual(LABS.clean({e:'res',t:'fig',ok:1,h:0,pp:63,rd:41,pk:1}),{e:'res',t:'fig',ok:1,h:0,pp:63,rd:41,pk:1});
  const {club}=require('./helpers'), LAB=require('../../lk/lib/lab.js'), c=club(); c.clock.t=Date.parse(LAB.EXPS[0].start+'T12:00:00Z');
  await c.call('POST','/api/lab/ev',{lid:'abcdefghij012345',ev:[{e:'res',t:'fig',ok:1,h:0,pp:63,rd:41},{e:'rk3',a:1,b:1,v:0,pa:70,pb:50,pv:30,rd:50}]});
  assert.ok((await c.call('GET','/api/admin/rk3check')).status>=401,'только владельцу');
  await c.owner(); const R=(await c.call('GET','/api/admin/rk3check',undefined,{as:'owner'})).data;
  assert.equal(R.attempts.n,1); assert.equal(R.exam.n,1); assert.match(R.exam.verdict,/идёт набор/);
  const A=(await c.call('GET','/api/admin/lab',undefined,{as:'owner'})).data; assert.equal(A.rk3.exam.n,1); });

test('rk3fit: итог подгонки — в config на всех; свежий итог там — таблица lab не читается (каждый экземпляр функции не делает полный Scan)',async()=>{
  const {club}=require('./helpers'); const c=club(); c.clock.t=Date.parse('2026-12-11T12:00:00Z');
  let scans=0; const sc=c.store.scan.bind(c.store); c.store.scan=(t,f)=>{ if(t==='lab') scans++; return sc(t,f); };
  await c.store.put('config',{id:'lab_rk3fit',at:c.clock.t-3600e3,body:{v:1,at:c.clock.t-3600e3,params:null,n:42,students:7,why:'из config'}});
  let r=await c.call('GET','/api/lab/rk3fit'); assert.equal(r.status,200); assert.equal(r.data.n,42); assert.equal(scans,0,'свежий итог из config — без Scan');
  const c2=club(); c2.clock.t=Date.parse('2026-12-11T12:00:00Z'); let s2=0; const sc2=c2.store.scan.bind(c2.store); c2.store.scan=(t,f)=>{ if(t==='lab') s2++; return sc2(t,f); };
  r=await c2.call('GET','/api/lab/rk3fit'); assert.equal(r.status,200); assert.equal(s2,1,'итога нет — один Scan');
  const row=await c2.store.get('config','lab_rk3fit'); assert.ok(row&&row.body&&row.at===c2.clock.t,'итог записан для других экземпляров'); });

/* ── «Дверь»: today / whyText / know ── */
test('today: n ходов, без повторов шага, s не меняется, пробный РК3 заканчивает план',()=>{
  const s={t:{perp:{r:[[D-3,1,0,0,null,1]]}},x:{best:0,h:[]}}, copy=JSON.stringify(s);
  const T=E.today(s,3,{today:D,exam:D+7});
  assert.equal(T.length,3); assert.equal(new Set(T.map(x=>x.id)).size,3,'три разных шага');
  assert.ok(T.every(x=>x.kind==='step'&&typeof x.why==='string'));
  assert.equal(JSON.stringify(s),copy,'входное состояние не тронуто');
  assert.equal(T[0].id,E.next(s,{today:D,exam:D+7}).id,'первый ход — как у главной кнопки');
  assert.deepEqual(E.today(s,0,{today:D}),[]); });

test('whyText: факты — билеты, «вчера не сошлось», «пора повторить»',()=>{
  const fig=E.whyText({kind:'step',id:'fig',why:'x'},{t:{}},{today:D});
  assert.match(fig,/в 6 из 9 билетов/i); assert.match(fig,/ещё не начат/);
  const bad=E.whyText({kind:'step',id:'tcone',why:'x'},{t:{tcone:{r:[[D-1,0,0]]}}},{today:D});
  assert.match(bad,/^Вчера не сошлось на шаге 5/);
  const old=E.whyText({kind:'step',id:'proj',why:'x'},{t:{proj:{r:[[D-5,1,0]]}}},{today:D});
  assert.match(old,/ешал 5 дней назад — пора повторить/);
  assert.equal(E.whyText({kind:'step',id:'monge',why:'свой'},{t:{monge:{r:[[D,1,0]]}}},{today:D}),'свой','нет факта — прежний why');
  assert.equal(E.whyText(null,{}),''); });

test('know: освоено / в процессе / дыра / не начат, забывание, готовность',()=>{
  const s={t:{perp:{r:[[D-2,1,0],[D-1,1,0]]},tcone:{r:[[D-1,0,0]]},tsph:{r:[[D,1,1]]}},x:{best:0,h:[]}};
  const K=E.know(s,{today:D,exam:D+7}), by=Object.fromEntries(K.steps.map(x=>[x.id,x]));
  assert.equal(by.perp.state,'ok'); assert.ok(by.perp.forget>=1,'начнёт забывать через N дней');
  assert.equal(by.tcone.state,'gap'); assert.equal(by.tcone.fails,1);
  assert.equal(by.tsph.state,'mid'); assert.equal(by.tsph.hints,1);
  assert.equal(by.monge.state,'none'); assert.equal(by.monge.forget,null);
  assert.equal(K.steps.length,E.IDS.length); assert.ok(K.any);
  assert.equal(E.know({t:{}},{today:D}).any,false); });

test('whyText: подпись частоты настраивается (на плане слова «билет» нет)',()=>{
  assert.match(E.whyText({kind:'step',id:'fig',why:'x'},{t:{}},{today:D,noun:'прошлых РК'}),/в 6 из 9 прошлых РК/i); });
