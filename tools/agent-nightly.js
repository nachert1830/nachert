#!/usr/bin/env node
/* Мармелад-2, слой 5: ночной проход агента. По расписанию — .github/workflows/agent-nightly.yml (--live, раз в сутки).
   node tools/agent-nightly.js --live — YDB функции (YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET), только при AGENT_V2; иначе тихий выход.
   node tools/agent-nightly.js --snapshot snap.json [--memory mem.json] [--lab lab.json] [--apply] [--json] [--now ISO]
     snap.json — {ag_dec:[…], ag_dlink:[…], ag_ev:[…], ag_rw?:[…], lab?:[…]} (выгрузка таблиц; в git не класть);
     mem.json  — файл памяти опыта {ag_mem:[…], ag_mem_log:[…]}; без него память берётся из снимка;
     --apply   — перед отчётом пройти задачу награды (reward.run) и ворота памяти (curate); изменения пишутся только в mem.json.
   Вывод — текст (или JSON с --json). */
'use strict';
const fs=require('fs');
const {memoryStore}=require('../server/lib/store/memory');
const {createPolicy}=require('../server/lib/agent/policy');
const KG=require('../server/lib/agent/kg');
const X=require('../server/lib/agent/experience');
const RP=require('../server/lib/agent/experience/report');
const AS=require('../server/lib/agent/store');

/* ночной проход по хранилищу: честная награда (reward.run) → ворота памяти (curate). Тот же код зовёт цифровой двойник класса (server/lib/agent/sim).
   o: {store, now (мс), name?, policy? (экземпляр слоя 3; иначе — createPolicy по store), memory? (опции createMemory), reward? (варианты reward.judge)} → {reward, memory:[изменения]} */
async function night(o){ const store=o.store, now=o.now, name=o.name||'main';
  const pol=o.policy||createPolicy({store, name, now:()=>now});
  const rw=await X.reward.run(Object.assign({},o.reward||{},{store, policy:pol, now:()=>now, qmatrix:KG.qmatrix, name}));
  const mem=X.createMemory(Object.assign({store, now:()=>now},o.memory||{})), cur=await mem.curate();
  /* чёрный ящик (safety/blackbox.js; только при o.blackbox): сводка инцидентов за прошедшие сутки — разработчику, без текста и ПДн */
  let incidents; if(o.blackbox){ const BB=require('../server/lib/agent/safety/blackbox'); incidents=await BB.create({store}).summary(now-864e5,now); }
  return incidents?{reward:rw, memory:cur.changes, incidents}:{reward:rw, memory:cur.changes}; }

/* снимки свёртки модели ученика для активных вчера и сегодня (дневная нагрузка — O(хвост)), затем срок хранения */
async function longMemory(o){ const store=o.store, now=o.now, LR=require('../server/lib/agent/learner'), PV=require('../server/lib/agent/privacy');
  const L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
  const sids=new Set(); for(const d of AS.days(now-AS.DAY,now)) for(const x of await store.query(AS.IX,'lact|'+d)) sids.add(x.r);
  /* события шторки старше окна признаков (features DEF.win.ttl, 30 суток) — удаляются у активных: иначе 'ui|ученик' копится годами и /api/agent/ev читает всю историю */
  const FE=require('../server/lib/agent/features').create({store, now:()=>now});
  let compacted=0, pruned=0; for(const sid of sids){ try{ const r=await L.compact(sid); if(r.wrote) compacted++; }catch(e){} try{ pruned+=await FE.prune(sid); }catch(e){} }
  const days=o.days!=null&&+o.days>0?+o.days:PV.DEF.days, r=await PV.retain(store,{now, days});
  return {compacted, pruned, forgot:r.forgot, lact:r.lact}; }

/* выключатель вреда (B22; safety/breaker.js): за каждые прошедшие сутки (до 3 назад, отметка 'brkd|agent' — без повторного счёта) у активных
   учеников честный исход дня (honestY) → плечо (route.armPure: контроль — вне AGENT_SHARE и holdout AGENT_HOLD) → observe; check → при вреде
   выключатель срабатывает сам: доля агента 0 (route.js → armOf), инцидент breaker_trip в чёрном ящике. Включить снова — только штампом
   чек-листа STAMPS.agent (safety/index.js; пишет tools/agent/preflight.js), новее срабатывания. o: {store, now, cfg (route.fromEnv), P?} */
async function breakerNight(o){ const store=o.store, now=o.now, cfg=o.cfg||{}, R=require('../server/lib/agent/route'), SF=require('../server/lib/agent/safety');
  if(!cfg.on||!cfg.safety||!cfg.safety.breaker) return {skipped:'off'};
  const LR=require('../server/lib/agent/learner'), L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
  const BB=SF.blackbox.create({store, now:()=>now, salt:cfg.salt}), K=SF.breaker.create({store, now:()=>now, blackbox:BB, P:Object.assign({hold:(cfg.hold==null?10:cfg.hold)/100, minN:60},o.P||{})});   /* minN — учеников в плече (было 200 ученико-дней) */
  const out={days:0, obs:{on:0, hold:0}, reset:false};
  /* сброс — только штампом чек-листа (пересчёт gate внутри reset; штамп старше срабатывания — отказ) */
  const st0=await K.check(R.ARM); if(st0.tripped&&SF.STAMPS.agent&&!SF.bound(SF.STAMPS.agent,o.env||process.env)) out.reset_error='штамп снят с другого кода или флагов — не действует';
  else if(st0.tripped&&SF.STAMPS.agent){ try{ await K.reset(R.ARM,SF.STAMPS.agent); out.reset=true; }catch(e){ out.reset_error=String(e.message).slice(0,160); } }
  /* 15.12 (аудит): единица анализа — УЧЕНИК, а не «ученик-день». Окно — последние 14 полных суток; у каждого активного ученика исходы дней (honestY) усредняются
     в один исход ученика → плечо → суммы n / Σy / Σy² по ученикам заменяют счётчики (K.window). Раньше один ученик входил в Уэлча десятком зависимых строк и
     интервал был слишком узким. Одна пересчётная проверка за ночь (метка brkw|ДЕНЬ), порог z — с поправкой на число ночных взглядов (breaker.zSeq) */
  const day0=Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate()), WIN=14, tag=new Date(day0).toISOString().slice(0,10).replace(/-/g,'');
  if(await store.put(AS.IX,{h:'brkd|'+R.ARM, r:'w'+tag, t:now},{ifNotExists:true})){
    out.days=1; const days=AS.days(day0-WIN*AS.DAY,day0-AS.DAY).filter(d=>Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8))+AS.DAY<=now), sids=new Set();
    for(const d of days) for(const x of await store.query(AS.IX,'lact|'+d)) sids.add(String(x.r));
    const acc={on:{n:0,s:0,q:0}, hold:{n:0,s:0,q:0}}, sub=[], w0=Date.UTC(+days[0].slice(0,4),+days[0].slice(4,6)-1,+days[0].slice(6,8));
    for(const sid of sids){ const arm=R.armPure(sid,cfg)==='on'?'on':'hold', ev=await L.events(sid,null,null,{since:w0-8*AS.DAY}), ys=[];
      for(const d of days){ const from=Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8)), y=SF.breaker.honestY(ev,from,from+AS.DAY,KG.qmatrix); if(y!=null) ys.push(y); }
      if(!ys.length) continue; const m=ys.reduce((x,y)=>x+y,0)/ys.length; acc[arm].n++; acc[arm].s+=m; acc[arm].q+=m*m; out.obs[arm]++;
      /* уровень ученика: первые 20 самостоятельных серверных сверок; исход — средний по дням после выжигания */
      const EVm=require('../server/lib/agent/learner/events'), first=ev.filter(e=>EVm.measuredServer(e)&&!(e.assist|0)).sort((a,b)=>a.t-b.t).slice(0,20);
      if(first.length>=5){ const until=first[first.length-1].t, ya=[]; for(const d of days){ const from=Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8)); if(from<=until) continue;
          const y=SF.breaker.honestY(ev,from,from+AS.DAY,KG.qmatrix); if(y!=null) ya.push(y); }
        if(ya.length) sub.push({arm, acc:first.reduce((s,e)=>s+(e.ok?1:0),0)/first.length, y:ya.reduce((x,y)=>x+y,0)/ya.length}); } }
    if(out.obs.on||out.obs.hold) await K.window(R.ARM,acc.on,acc.hold);
    /* 20.12, подгруппы (EU AI Act ст. 10, 15): терциль начального уровня — доля верных среди первых 20 серверных самостоятельных сверок ученика (≥ 5);
       исходы дней ДО конца этого выжигания в подгрупповую оценку не идут (группа не знает исхода). Тревога — breaker.subgroups (n ≥ 100 учеников,
       Бонферрони по подгруппам); откат — только AGENT_BREAKER_SUB=rollback: агент выключается целиком (уровень на запросе неизвестен) */
    if(sub.length){ const accs=sub.map(x=>x.acc).sort((a,b)=>a-b), q=f=>{ const i=(accs.length-1)*f, lo=Math.floor(i); return accs[lo]+(accs[Math.min(accs.length-1,lo+1)]-accs[lo])*(i-lo); }, q1=q(1/3), q2=q(2/3), grp={};
      for(const x of sub){ const k='lv:'+(x.acc<=q1?'low':x.acc<=q2?'mid':'high'), g=grp[k]||(grp[k]={on:{n:0,s:0,q:0}, hold:{n:0,s:0,q:0}}); g[x.arm].n++; g[x.arm].s+=x.y; g[x.arm].q+=x.y*x.y; }
      const sg=SF.breaker.subgroups(grp,o.subP); out.sub={tested:sg.tested, alarms:sg.alarms.map(a=>({key:a.key, d:a.d, hi:a.hi, n:a.n}))};
      if(sg.alarms.length&&/^rollback$/i.test(String((o.env||process.env).AGENT_BREAKER_SUB||'').trim())){ await K.tripSub(R.ARM,'вред в подгруппе '+sg.alarms.map(a=>a.key+' Δ='+a.d).join(', ')); out.sub.rollback=true; } } }
  return Object.assign(out,{state:await K.check(R.ARM)}); }

function args(a){ const o={}; for(let i=0;i<a.length;i++){ if(!a[i].startsWith('--')) continue; const k=a[i].slice(2), v=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true; o[k]=v; } return o; }

/* живой ночной проход (.github/workflows/agent-nightly.yml): хранилище — YDB функции, флаг — AGENT_V2.
   Флаг выключен, нет доступа к базе или нет данных — одна строка и код 0 (тихий выход). Иначе награда → OPE (отчёт) → curate памяти.
   В лог — только сводка: числа, id решений не печатаются, данных учеников нет. o: {env, store?, now?, log?} */
async function live(o){ o=o||{}; const env=o.env||process.env, say=o.log||(env.GITHUB_ACTIONS?(s=>console.log(String(s).replace(/\d+([.,]\d+)?/g,"#"))):(s=>console.log(s))), now=o.now||Date.now();
  if(!/^(1|on|true|yes)$/i.test(String(env.AGENT_V2||''))){ say('Агент выключен (AGENT_V2) — ночной проход не нужен.'); return {skipped:'flag'}; }
  /* sayRaw — сводки подгрупп: числа уже агрегированы, малые группы (< 5 студентов) скрыты в самом тексте (ope/groups.publicText) */
  const sayRaw=o.log||(s=>console.log(s));
  let store=o.store;
  if(!store){ if(!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ say('Нет доступа к базе (YDB) — ночной проход пропущен.'); return {skipped:'db'}; }
    store=require('../server/lib/store/ydb').ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'}); }
  const RW=X.reward.DEF, M=X.memory;
  /* есть ли что делать: решения, ждущие награды, журнал с наградой за горизонт памяти, правила в работе */
  let pend=[], rew=[], rules=0;
  try{ pend=await AS.ix.pending(store,now-RW.window-RW.grace-RW.lookback,now);
    rew=pend.length?[]:await AS.ix.rewarded(store,now-M.DEF.horizon,now);
    if(!pend.length&&!rew.length) for(const st of ['quarantine','checked','supported','admitted']) rules+=(await AS.ix.memIds(store,st)).length; }
  catch(e){ if(/ResourceNotFound|not found|does not exist/i.test(String(e&&e.message))){ say('Таблиц агента ещё нет (создаст развёртывание) — пропуск.'); return {skipped:'tables'}; } throw e; }
  /* долгая память: снимки учеников, активных за прошлые сутки (индекс 'lact|ДЕНЬ'), и срок хранения (AGENT_RETAIN_DAYS, privacy/) */
  const ltm=await longMemory({store, now, days:env.AGENT_RETAIN_DAYS});
  say('Долгая память: снимков '+ltm.compacted+', событий шторки старше окна удалено '+ltm.pruned+', забыто по сроку хранения '+ltm.forgot+'.');
  const brk=await breakerNight({store, now, env, cfg:require('../server/lib/agent/route').fromEnv(env)});
  if(!brk.skipped&&brk.sub) sayRaw('Выключатель по подгруппам: проверено '+brk.sub.tested+', '+(brk.sub.alarms.length?'ТРЕВОГА ('+brk.sub.alarms.map(a=>a.key).join(', ')+')'+(brk.sub.rollback?' — агент выключен':' — только тревога'):'ok')+'.');
  if(!brk.skipped) say('Выключатель вреда: суток '+brk.days+', наблюдений агент '+brk.obs.on+' / контроль '+brk.obs.hold+'; '+(brk.state.tripped?'СРАБОТАЛ — агент выключен для всех ('+(brk.state.why||'вред')+'), включить — штампом чек-листа':'не сработал'+(brk.state.d!=null?' (Δ = '+brk.state.d+')':''))+(brk.reset?'; сброшен штампом':'')+'.');
  /* учит ли Мармелад (server/lib/agent/effect): кривые обучения, затухание подсказок, перенос, удержание, просьбы ответа, РКИ по задаче —
     агент против контроля по подгруппам; в базу — только агрегаты (админ, блоки групп преподавателя); в журнал — состояние, числа скрыты */
  try{ const EF=require('../server/lib/agent/effect/night'); say(EF.text(await EF.night({store, now, cfg:require('../server/lib/agent/route').fromEnv(env)}))); }
  catch(e){ say('Эффект: ошибка — '+String(e&&e.message||e).slice(0,100)); }
  /* «тайный покупатель»: выдуманные студенты с известными ошибками проверяют сам «Проверь свой лист» (server/lib/agent/fp/shopper.js); моделей нет */
  try{ const SH=require('../server/lib/agent/fp/shopper'); sayRaw(SH.text(await SH.night({store, now}))); }
  catch(e){ say('Тайный покупатель: ошибка — '+String(e&&e.message||e).slice(0,100)); }
  /* петля обучения (server/lib/agent/learn): подбор параметров модели ученика на lab (80/20, ворота, версии), бандит стиля, майнинг в карантин; в журнал — только сводные числа */
  let lrn=null, labRows=null; try{ const LN=require('../server/lib/agent/learn'); labRows=await LN.loadRows(store,now); lrn=await LN.nightly({store, now, env, rows:labRows, memory:X.createMemory({store, now:()=>now}), qmatrix:KG.qmatrix}); say(LN.text(lrn)); }
  catch(e){ say('Петля обучения: ошибка — '+String(e&&e.message||e).slice(0,100)); }
  /* подгруппы и тень (learn/fair.js): бандит стиля по уровню / устройству / теме, тень политики, тревога по подгруппам; в журнал — ok/тревога и агрегаты без малых групп */
  let fair=null; try{ const FR=require('../server/lib/agent/learn/fair'), LN=require('../server/lib/agent/learn'); fair=await FR.night({store, now, env, rows:labRows||await LN.loadRows(store,now)}); sayRaw(FR.text(fair)); }
  catch(e){ say('Подгруппы: ошибка — '+String(e&&e.message||e).slice(0,100)); }
  if(!pend.length&&!rew.length&&!rules){ say('Данных агента нет — ночной проход пропущен.'); return {skipped:'empty', ltm, learn:lrn}; }
  const BBon=require('../server/lib/agent/safety').live(env).flags.blackbox;   /* AGENT_SAFETY=blackbox — сводка инцидентов */
  const applied=await night({store, now, blackbox:!!BBon});
  if(applied.incidents) say(require('../server/lib/agent/safety/blackbox').text(applied.incidents));
  const r=await RP.report({store, now}); r.applied=applied;
  const rw=applied.reward;
  say(RP.text(r));
  say('Награда: решений с закрытым окном '+rw.scanned+', начислено '+rw.rewarded+' (r=1: '+rw.r1+', r=0: '+rw.r0+(rw.browser?', из них по браузерной проверке '+rw.browser:'')+'), пропусков '+
    Object.entries(rw.skipped).map(([k,v])=>k+' '+v).join(', ')+(Object.keys(rw.skipped).length?'':'0')+', окончательных '+rw.final_skip+'; память: изменений '+applied.memory.length+'.');
  return r; }

async function main(argv){ const A=args(argv); if(A.live){ await live({now:A.now?Date.parse(A.now):undefined}); return 0; }
  if(!A.snapshot){ console.error('нужен --snapshot или --live'); return 2; }
  const snap=JSON.parse(fs.readFileSync(A.snapshot,'utf8')), now=A.now?Date.parse(A.now):Date.now();
  /* всё — в памяти процесса; в файл памяти опыта пишутся только ag_mem и ag_mem_log (и только с --apply): данные учеников туда не попадают */
  const store=memoryStore(), MT=['ag_mem','ag_mem_log'];
  const mem0=A.memory&&fs.existsSync(A.memory)?JSON.parse(fs.readFileSync(A.memory,'utf8')):{};
  for(const t of ['ag_dec','ag_dlink','ag_ev','ag_rw']) for(const it of snap[t]||[]) await store.put(t,it);
  const memT={}; for(const t of MT) memT[t]=mem0[t]||snap[t]||[];
  for(const it of memT.ag_mem) await store.put('ag_mem',it);
  /* индексы по снимку (окна по дням, состояния правил); журнал памяти — по две строки на запись */
  await AS.reindex(store,{ag_dec:snap.ag_dec, ag_dlink:snap.ag_dlink, ag_mem:memT.ag_mem, ag_mem_log:memT.ag_mem_log});
  const logs0=memT.ag_mem_log; if(logs0.length) await store.incr('ag_cfg','mem|seq','v',Math.max(...logs0.map(x=>+String(x.id).slice(1)||0)));
  let applied=null;
  if(A.apply){ applied=await night({store, now, name:A.policy||'main'});
    if(A.memory){ const o={ag_mem:await store.scan('ag_mem'), ag_mem_log:(await store.scan('ag_mem_log')).filter(x=>String(x.h).startsWith('u|')).map(x=>{ const y=Object.assign({},x); delete y.h; delete y.r; return y; })}; const tmp=A.memory+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(o)); fs.renameSync(tmp,A.memory); } }
  const labRows=A.lab?JSON.parse(fs.readFileSync(A.lab,'utf8')):snap.lab||[];
  const r=await RP.report({store, now, labRows}); if(applied) r.applied=applied;
  process.stdout.write((A.json?JSON.stringify(r,null,1):RP.text(r))+'\n'); return 0; }

if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0),e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={breakerNight, main, night, live, longMemory};
