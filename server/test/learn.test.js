/* Петля обучения Мармелада-2 (server/lib/agent/learn): приём событий поведения, ночной подбор параметров ученика (80/20, ворота, версии, откат),
   бандит стиля (Thompson, холдаут, propensity), майнинг в карантин, сводка владельцу. Без сети и платных вызовов. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const LAB=require('../../lk/lib/lab.js'), LABS=require('../lib/lab'), {club}=require('./helpers');
const {memoryStore}=require('../lib/store/memory');
const L=require('../lib/agent/learn'), TUNE=L.tune, STY=L.style;
const lidOf=i=>('s'+i+'abcdefghijklmnop').replace(/[^a-z0-9]/g,'a').slice(0,16);
const T0=Date.parse('2026-12-15T12:00:00Z');

test('события agfb/agq/agint/agsug/bhs: строгая валидация, без текста', ()=>{
  const c=LABS.clean;
  assert.deepEqual(c({e:'agfb',t:'rk3:perp:1',i:'hint',rid:'rab12',v:-1,r:'long'}),{e:'agfb',t:'rk3:perp:1',i:'hint',rid:'rab12',v:-1,r:'long'});
  assert.equal(c({e:'agfb',v:2}),null,'v только ±1'); assert.equal(c({e:'agfb',v:1,r:'ругань'}),null,'причина из списка');
  assert.deepEqual(c({e:'agfb',t:'ты кто такой?',i:'zzz',v:1}),{e:'agfb',v:1,r:''},'чужая ссылка и намерение отбрасываются, оценка остаётся');
  assert.deepEqual(c({e:'agq',t:'rk3:fig:2',n:12,ch:1,text:'секрет'}),{e:'agq',t:'rk3:fig:2',n:12,ch:1}); assert.equal(c({e:'agq',t:'x'}),null,'нужна длина');
  assert.equal(c({e:'agint',i:'why'}),null,'нужен reply_id'); assert.equal(c({e:'agint',i:'why',rid:'r1',st:'steps',sg:3}).sg,3);
  assert.equal(c({e:'agsug',rid:'r1'}).rid,'r1');
  const b=c({e:'bhs',t:'perp',sd:'a1',k:1,n:4,m:'try',hq:'12',rp:2,o:'leave',tf:7,s:30,q:'текст'}); assert.equal(b.o,'leave'); assert.equal(b.q,undefined);
  assert.equal(c({e:'bhs',t:'perp',sd:'a1',k:1,n:4,m:'try',hq:'9',o:'leave'}),null,'ступени подсказок 0–3'); assert.equal(c({e:'bhs',t:'perp',sd:'a1',k:4,n:4,m:'try',o:'adv'}),null,'k < n');
});

test('события доходят до сервера (и вне экспериментов), reveal/start вне окна — прежнее правило', async()=>{
  for(const e of ['agq','agfb','agint','agsug','bhs']){ assert.ok(LAB.EVENTS.includes(e),e); assert.ok(LAB.measuring(e,Date.parse('2027-02-01')),e+' принимается без срока'); }
  const c=club(), lid=lidOf(7); c.clock.t=Date.parse('2026-12-25T10:00:00Z');   /* эксперименты не идут */
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'agfb',t:'rk3:perp:1',i:'hint',rid:'r1',v:1,r:''},{e:'agq',t:'rk3:perp:1',n:9,ch:0},{e:'bhs',t:'perp',sd:'a1',k:0,n:3,m:'try',o:'adv'}]});
  assert.equal(r.status,200); const rows=await c.store.scan('lab'); assert.deepEqual(rows.map(x=>x.e).sort(),['agfb','agq','bhs']);
  rows.forEach(x=>{ assert.equal(x.ip,undefined); assert.equal(x.name,undefined); assert.equal(x.text,undefined); });
  /* /api/admin/insights — только владельцу, только агрегаты */
  assert.ok((await c.call('GET','/api/admin/insights')).status>=401); await c.owner();
  const I=await c.call('GET','/api/admin/insights',undefined,{as:'owner'}); assert.equal(I.status,200); assert.ok(I.data.funnel&&I.data.learner&&Array.isArray(I.data.bandit));
  assert.ok(!JSON.stringify(I.data).includes(lid),'lid в сводке нет'); assert.equal(I.data.intents.length,0,'группа из одного студента скрыта (k<5)');
});

/* синтетика: студенты со способностью th; параметры по умолчанию мало подходят (K, b) */
function synth(n,seed){ let s=seed||1; const R=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }, rows=[], tops=['perp','fig','apex','x1'];
  for(let i=0;i<n;i++){ const th=(R()*2-1)*1.4, lid=lidOf(i)+i; for(let j=0;j<14;j++){ const p=1/(1+Math.exp(-(th-1.2+0.1*j))); rows.push({e:'res',lid:lid.slice(0,16),ts:T0-40*864e5+j*864e5*1.3+i,t:tops[j%4],ok:R()<p?1:0,h:j%5===0?1:0}); } }
  return rows; }

test('подбор параметров: метрики, разбиение по студентам, ворота приёма', ()=>{
  const S=TUNE.sequences(synth(60,3)); assert.equal(S.size,60);
  const lids=[...S.keys()], a=TUNE.split(lids,TUNE.DEF), b=TUNE.split(lids,TUNE.DEF); assert.deepEqual(a,b,'разбиение стабильно');
  assert.ok(a.va.length>5&&a.va.length<25&&a.tr.length+a.va.length===60&&!a.tr.some(l=>a.va.includes(l)));
  const base={ll:0.60,ece:0.05};
  assert.equal(TUNE.decide(base,{ll:0.599,ece:0.04}).ok,false,'выигрыш без запаса'); assert.equal(TUNE.decide(base,{ll:0.55,ece:0.06}).ok,false,'ECE хуже');
  assert.equal(TUNE.decide(base,{ll:0.62,ece:0.01}).ok,false,'log-loss хуже'); assert.equal(TUNE.decide(base,{ll:0.55,ece:0.05}).ok,true);
  const m=TUNE.evalOn(null,[...S.values()].slice(0,10)); assert.ok(m.ll>0&&m.ece>=0&&m.n>0);
});

test('ночной подбор: мало данных — не трогаем; принятое версионируется, читается learner, откат', async()=>{
  const st=memoryStore(), few=await TUNE.nightly({store:st,now:T0,rows:synth(10,5)}); assert.equal(few.accepted,false); assert.equal(await TUNE.load(st),null);
  const rows=synth(90,11), opt={minVal:100,budget:120};
  const r=await TUNE.nightly({store:st,now:T0,rows,opt}); assert.ok(r.val_n>=100); assert.equal(typeof r.base.ll,'number');
  assert.equal(r.accepted,true,'на синтетике с неподходящими стартовыми параметрами подбор принимается');
  if(r.accepted){ assert.ok(r.cand.ll<r.base.ll&&r.cand.ece<=r.base.ece); assert.equal(r.version,1); const x=await TUNE.load(st); assert.equal(x.v,1); assert.ok(x.params.K>=0&&x.params.W.length===4);
    const LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg'), Lr=LR.create({store:st,qmatrix:KG.qmatrix,params:x.params}); assert.equal(Lr.params.K,x.params.K,'ученик читает принятые параметры');
    assert.equal((await TUNE.rollback(st,T0)).cur,0); assert.equal(await TUNE.load(st),null,'откат — на умолчание'); }
  else assert.equal(await TUNE.load(st),null,'не принято — параметры прежние');
  /* принуждённый приём: версии и откат по номерам */
  const s2=memoryStore(); await s2.put('ag_cfg',{id:TUNE.CFG_ID,cur:2,vers:[{v:1,at:1,params:{K:0.3},m:{}},{v:2,at:2,params:{K:0.4},m:{}}]});
  assert.equal((await TUNE.load(s2)).params.K,0.4); assert.equal((await TUNE.rollback(s2,T0)).cur,1); assert.equal((await TUNE.load(s2)).params.K,0.3);
  await assert.rejects(()=>TUNE.rollback(s2,T0,9)); assert.equal((await TUNE.rollback(s2,T0,0)).cur,0);
});

test('ворота не пропускают хуже: чемпион лучше любого кандидата — версия не добавляется', async()=>{
  const st=memoryStore(), rows=synth(90,21); const best=await TUNE.nightly({store:st,now:T0,rows,opt:{minVal:100,budget:200,minGain:0,relGain:0,eceSlack:1}});
  const before=(await TUNE.state(st)).versions.length;
  const again=await TUNE.nightly({store:st,now:T0+864e5,rows,opt:{minVal:100,budget:5,minGain:0.05}}); assert.equal(again.accepted,false); assert.equal((await TUNE.state(st)).versions.length,before);
  assert.ok(best&&again);
});

test('бандит стиля: холдаут ~10 %, propensity, стили только для переоформляемых намерений, награда из 👍/👎/повтора', async()=>{
  const st=memoryStore(); let t=T0; const y=STY.create({store:st,now:()=>t}); await y.refresh(true);
  const n={hold:0,bandit:0}, sty={}; for(let i=0;i<3000;i++){ const p=y.pick({intent:'explain',key:'k'+i}); n[p.arm]++; if(p.style) sty[p.style]=(sty[p.style]||0)+1; assert.ok(p.p>0&&p.p<=1); }
  assert.ok(n.hold>240&&n.hold<360,'холдаут '+n.hold); assert.equal(Object.keys(sty).length,4);
  assert.equal(y.pick({intent:'greet',key:'a'}),null,'приветствие не стилизуем'); assert.equal(y.pick({intent:'check',key:'a'}),null);
  /* стиль «steps» всегда 👍, «short» всегда 👎 → апостериор сдвигается */
  const fb=new Map(); for(let i=0;i<60;i++){ for(const s of ['steps','short']){ const rid='r'+s+i; await y.log({intent:'why',style:s,arm:'bandit',p:0.25,rid}); fb.set(rid,s==='steps'?1:-1); } }
  const out=await y.learn(fb); assert.equal(out.rewarded,120); assert.equal(out.bandit.r,60);
  const y2=STY.create({store:st,now:()=>t}); await y2.refresh(true); const c={}; for(let i=0;i<600;i++){ const p=y2.pick({intent:'why',key:'z'+i}); if(p.style) c[p.style]=(c[p.style]||0)+1; }
  assert.ok(c.steps>c.short*2,'бандит выбирает steps чаще: '+JSON.stringify(c));
  /* повторный вопрос — неудача; награда решения агента — успех; идемпотентно */
  await y2.log({intent:'explain',style:'analogy',arm:'bandit',p:0.3,rid:'rp1'}); await y2.repeat('rp1'); await y2.log({intent:'explain',style:'short',arm:'bandit',p:0.3,rid:'rd1'}); await y2.attach('rd1','dec9');
  await st.put('ag_dec',{id:'dec9',ts:t,r:1}); t+=7*36e5; const o2=await y2.learn(new Map()); assert.equal(o2.rewarded,2); assert.equal((await y2.learn(new Map())).rewarded,0);
  const rep=await y2.report(); assert.ok(rep.find(x=>x.i==='explain'&&x.style==='short'&&x.win_pct===100));
});

test('майнинг: частые 👎 по теме → кандидаты в карантин памяти; мало студентов — нет', async()=>{
  const KG=require('../lib/agent/kg'), X=require('../lib/agent/experience'), rows=[];
  for(let i=0;i<9;i++){ rows.push({e:'agfb',lid:lidOf(i),t:'rk3:perp:1',i:'hint',rid:'r'+i,v:-1,r:'unclear'}); rows.push({e:'agfb',lid:lidOf(i+20),t:'rk3:fig:1',i:'hint',rid:'q'+i,v:-1,r:'wrong'}); }
  rows.push({e:'agfb',lid:lidOf(50),t:'rk3:perp:1',v:1,r:''}); for(let i=0;i<6;i++) rows.push({e:'agfb',lid:lidOf(30+i),t:'rk3:perp:1',v:1,r:''});
  const c=L.mine.candidates(rows,KG.qmatrix); assert.ok(c.length>=1); assert.ok(c.every(x=>x.when.kc&&x.do.action&&x.students>=5)); assert.ok(!JSON.stringify(c).includes('текст'));
  assert.deepEqual(L.mine.candidates(rows.slice(0,6),KG.qmatrix),[]);
  const st=memoryStore(), mem=X.createMemory({store:st,now:()=>T0}), r=await L.mine.propose(mem,rows,KG.qmatrix); assert.equal(r.proposed,c.length);
  const all=await mem.list?await mem.list():[]; assert.ok(r.states.checked||r.states.rejected||r.states.quarantine,'ворота работают как есть');
});

test('ночной проход и сводка: только числа, флаг AGENT_LEARN=off', async()=>{
  const st=memoryStore(), rows=synth(50,9).concat([{e:'agq',lid:lidOf(1),ts:T0,t:'rk3:perp:1',n:10,ch:0}]);
  assert.deepEqual(await L.nightly({store:st,now:T0,rows,env:{AGENT_LEARN:'off'}}),{skipped:'flag'});
  const r=await L.nightly({store:st,now:T0,rows,env:{}}); const txt=L.text(r); assert.match(txt,/Петля обучения/); assert.ok(!/lid|[a-z0-9]{16}/.test(txt));
  const I=await L.insights({store:st,now:T0,rows}); assert.ok(I.night&&I.night.tune); assert.equal(typeof I.funnel.open,'number');
  /* история ночей копится (по строке на ночь), а не перезаписывается; в ней только числа */
  await L.nightly({store:st,now:T0+864e5,rows,env:{}}); const H=await L.history(st,T0+864e5,7);
  assert.equal(H.length,2); assert.equal(typeof H[0].tune.accepted,'boolean'); assert.ok(H[0].at<H[1].at); const hs=JSON.stringify(H); for(let i=0;i<50;i++) assert.ok(hs.indexOf(lidOf(i))<0);
  assert.equal((await L.insights({store:st,now:T0+864e5,rows})).nights.length,2);
});

test('сводка: воронка, где застревают, 👍/👎 по намерениям и стилям; группы <5 скрыты', ()=>{
  const rows=[]; for(let i=0;i<7;i++){ const lid=lidOf(i); rows.push({e:'visit',pg:'rk3',lid,ts:T0},{e:'bhs',t:'perp',sd:'a',k:1,n:4,m:'try',hq:'12',rp:1,o:i<5?'leave':'adv',s:40,tf:5,lid,ts:T0},{e:'start',t:'perp',lid,ts:T0},{e:'res',t:'perp',ok:1,h:i%2,lid,ts:T0},
    {e:'agfb',i:'why',rid:'r'+i,v:i<2?-1:1,r:i<2?'long':'',lid,ts:T0}); }
  rows.push({e:'bhs',t:'fig',sd:'a',k:0,n:4,m:'try',hq:'',rp:0,o:'leave',lid:lidOf(99),ts:T0});
  const a=L.stats.aggregate(rows,{styleOf:id=>'steps'}); assert.equal(a.funnel.open,7); assert.equal(a.funnel.solved,7); assert.equal(a.funnel.solved_clean,4);
  assert.equal(a.stuck.length,1,'тема fig из одного студента скрыта'); assert.equal(a.stuck[0].t,'perp'); assert.equal(a.stuck[0].leave,5); assert.equal(a.stuck[0].k,2);
  const w=a.intents.find(x=>x.i==='why'); assert.equal(w.up,5); assert.equal(w.down,2); assert.equal(a.styles[0].style,'steps'); assert.equal(a.reasons.length,0,'причина из 2 студентов скрыта (k<5)');
  assert.ok(!JSON.stringify(a).match(/[a-z0-9]{16}/),'lid не попадает в сводку');
});

test('ворота CV (19.12): каждый студент отложен один раз, бутстрэп-ДИ выигрыша по студентам; живой объём (~110 студентов, ~750 наблюдений) проходит порог; dry не пишет; holdout — прежний',async()=>{
  const lids=[...Array(110).keys()].map(i=>'l'+i), F=TUNE.folds(lids,TUNE.DEF); assert.equal(F.length,5); assert.equal(F.flat().length,110); assert.equal(new Set(F.flat()).size,110);
  assert.deepEqual(TUNE.folds(lids,TUNE.DEF),F,'фолды стабильны'); assert.ok(F.every(f=>f.length>=12));
  /* ДИ задевает 0 — не принимаем, даже если средний выигрыш велик */
  assert.equal(TUNE.decide({ll:0.7,ece:0.1},{ll:0.6,ece:0.05},{},[-0.01,0.2]).ok,false); assert.equal(TUNE.decide({ll:0.7,ece:0.1},{ll:0.6,ece:0.05},{},[0.02,0.2]).ok,true);
  const lb=[...Array(40).keys()].map(i=>({s:7+(i%3),n:10})), lc=lb.map(x=>({s:x.s-1,n:10})), ci=TUNE.bootGain(lb,lc,500,'t'); assert.ok(ci[0]>0.09&&ci[1]<0.11,'ДИ '+ci);
  const rows=synth(110,7).filter((r,i)=>i%2===0);   /* ~7 наблюдений на студента: как на живых данных */
  const st=memoryStore(), dry=await TUNE.nightly({store:st,now:T0,rows,opt:{budget:60},dry:true});
  assert.equal(dry.mode,'cv'); assert.equal(dry.val,110); assert.ok(dry.val_n>=150,'наблюдений вне фолда '+dry.val_n); assert.ok(Array.isArray(dry.ci)&&dry.ci[0]<=dry.ci[1]);
  assert.equal(dry.accepted,true,'неподходящие стартовые параметры: подбор принимается — '+dry.why+' '+JSON.stringify(dry.ci)); assert.equal(await TUNE.load(st),null,'dry — без записи');
  const wet=await TUNE.nightly({store:st,now:T0,rows,opt:{budget:60}}); assert.equal(wet.version,1); assert.equal((await TUNE.state(st)).versions[0].m.mode,'cv');
  const again=await TUNE.nightly({store:st,now:T0+864e5,rows,opt:{budget:60}}); assert.equal(again.from,1); assert.ok(!again.accepted||again.ci[0]>0,'от чемпиона — только с ДИ > 0');
  const ho=await TUNE.nightly({store:memoryStore(),now:T0,rows,opt:{mode:'holdout',budget:60}}); assert.equal(ho.mode,undefined); assert.ok(ho.val_n<dry.val_n);
});
