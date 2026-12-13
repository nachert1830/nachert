#!/usr/bin/env node
/* Мармелад-2: сводка канарейки за сутки (выпуск на долю AGENT_SHARE). report() только читает; --live сохраняет сводку (save) — больше ничего не меняет.
     node tools/agent/canary-report.js --live [--hours=24] [--json]     — YDB функции (YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET), флаги — из окружения
     node tools/agent/canary-report.js --store=FILE.json [--now=ISO]    — выгрузка хранилища (memoryStore); в git не класть
   По расписанию — .github/workflows/agent-canary.yml (каждые 6 часов) и ночной проход (agent-nightly.yml): без владельца.
   --live: сводка пишется в базу (ag_ix 'canary|latest' и 'canary|ДЕНЬ'), читает её админ — GET /api/admin/agent/canary; в лог Actions
   (репозиторий открытый) — только «ok» или «тревога: <коды>» без чисел. Локально (--store) — полный текст. Ни id, ни псевдонимов, ни текста.
   Что считает за окно:
     студенты — активные (индекс 'lact|ДЕНЬ') по плечам: агент (on), holdout в доле (hold), контроль вне доли (ctl);
     исходы — строки журнала ученика за окно: всего, сверено ядром (prov kernel), по браузеру; у агента и у контроля (/out);
     ходы — строки 'tday|ДЕНЬ' (route.js: одна на ход /api/agent/turn): ходов, ошибок (503), утечек, вырезанных guard, отказов ядра,
       сбоев читателя, стоимость вызовов модели (₽, по AGENT_PRICES / ценам в коде), время хода p50/p95;
     инциденты чёрного ящика по типам (leak_blocked, breaker_trip, …); выключатель вреда — состояние и наблюдения по плечам;
     тревоги — что смотреть утром: ошибки > 5 % ходов, хоть одна утечка, срабатывание выключателя, стоимость выше AGENT_CANARY_RUB (₽/сутки, по умолчанию 300). */
'use strict';
const path=require('path'), fs=require('fs');
const ROOT=path.join(__dirname,'..','..'), A=p=>require(path.join(ROOT,'server','lib','agent',p));
const DAY=864e5;

const q=(a,p)=>{ if(!a.length) return null; const s=a.slice().sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(p*s.length))]; };

/* o: {store, now, cfg (route.fromEnv), hours?, maxStudents?} → сводка (только числа) */
async function report(o){ const store=o.store, now=o.now||Date.now(), cfg=o.cfg||{}, from=now-(o.hours||24)*3600e3, max=o.maxStudents||5000;
  const AS=A('store'), R=A('route'), KG=A('kg'), LR=A('learner');
  const SF=A('safety'), env=o.env||process.env, sa=SF.STAMPS.agent;
  const out={from, to:now, stamp:sa?(SF.bound(sa,env)?'действует':'НЕ ДЕЙСТВУЕТ (другой код или флаги)'):'нет', flags:{on:!!cfg.on, share:cfg.share, hold:cfg.hold, out:!!cfg.out, bridge:!!cfg.bridge, nav:!!cfg.nav, breaker:!!(cfg.safety&&cfg.safety.breaker), blocked:cfg.blocked||[]},
    students:{on:0, hold:0, ctl:0, capped:false}, outcomes:{on:{n:0, kernel:0}, hold:{n:0, kernel:0}, ctl:{n:0, kernel:0}},
    turns:{n:0, err:0, leaks:0, rejected:0, reader_bad:0, rub:0, ms_p50:null, ms_p95:null}, cache:{nh:0, nm:0, uh:0, um:0}, incidents:{n:0, by:{}}, breaker:null, alerts:[]};
  /* студенты и исходы */
  const sids=new Map(); for(const d of AS.days(from,now)) for(const x of await store.query(AS.IX,'lact|'+d)) if(!(x.t<from)) sids.set(String(x.r),1);
  const L=LR.create({store, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
  let i=0; for(const sid of sids.keys()){ if(i++>=max){ out.students.capped=true; break; }
    const arm=R.armPure(sid,cfg), g=arm==='on'?'on':arm==='ctl'?'ctl':'hold'; out.students[g]++;
    let ev=[]; try{ ev=await L.events(sid,null,null,{since:from}); }catch(e){}
    for(const e of ev){ if(!(e.t>=from&&e.t<=now)||e.ok==null) continue; out.outcomes[g].n++; if(e.prov==='kernel') out.outcomes[g].kernel++; } }
  /* ходы */
  const ms=[], lad=[]; for(const d of AS.days(from,now)) for(const x of await store.query(AS.IX,'tday|'+d)){ if(!(x.t>=from&&x.t<=now)) continue;
    if(x.err){ out.turns.err++; continue; } if(x.lad) lad.push(x); out.turns.n++; out.turns.rub+=+x.rub||0; out.turns.leaks+=+x.leaks||0; out.turns.rejected+=+x.rej||0; out.turns.reader_bad+=+x.rd||0; if(x.ms>0) ms.push(+x.ms);
    ['nh','nm','uh','um'].forEach(f=>{ out.cache[f]+=+x[f]||0; }); }   /* S5: попадания / промахи кэша сэндвича (рассказчик, понимальщик) */
  /* лестница моделей (AGENT_CHAIN): доля ответов по ступеням за окно ('0' — первая модель, 'tail' — шаблоны/правила) и причины ухода */
  if(lad.length) out.ladder=Object.assign({turns:lad.length},A('runtime/chain').summary(lad));
  out.turns.rub=+out.turns.rub.toFixed(2); out.turns.ms_p50=q(ms,0.5); out.turns.ms_p95=q(ms,0.95);
  /* чёрный ящик */
  const S=A('safety/blackbox').create({store, now:()=>now}), inc=await S.summary(from,now); out.incidents={n:inc.n, by:inc.by};
  /* выключатель вреда — состояние как есть (без check: отчёт ничего не пишет) */
  const b=await store.get(AS.IX,{h:'brk|'+R.ARM, r:'0'});
  out.breaker=b?{tripped:!!b.tripped, why:b.why||null, at:b.at||null, n_on:b.on&&b.on.n||0, n_ctl:b.hold&&b.hold.n||0, d:b.on&&b.hold&&b.on.n&&b.hold.n?+(b.on.s/b.on.n-b.hold.s/b.hold.n).toFixed(4):null}:{tripped:false, n_on:0, n_ctl:0, d:null};
  /* тревоги */
  const lim=+(o.rubLimit||process.env.AGENT_CANARY_RUB||300), all=out.turns.n+out.turns.err;
  out.codes=[]; const al=(code,t)=>{ out.codes.push(code); out.alerts.push(t); };
  if(all>=20&&out.turns.err/all>0.05) al('errors','ошибок хода '+out.turns.err+' из '+all+' (> 5 %)');
  if(out.turns.leaks>0||(inc.by.leak_blocked||0)>0) al('leak','утечки, вырезанные guard: '+Math.max(out.turns.leaks,inc.by.leak_blocked||0)+' — разобрать: node tools/agent/incidents.js');
  if(out.breaker.tripped||(inc.by.breaker_trip||0)>0) al('breaker','ВЫКЛЮЧАТЕЛЬ ВРЕДА СРАБОТАЛ: агент выключен всем ('+(out.breaker.why||'вред')+')');
  if(out.turns.rub>lim) al('cost','стоимость '+out.turns.rub+' ₽ > '+lim+' ₽ за окно');
  if(cfg.on&&cfg.out&&sids.size===0) al('no_students','нет ни одного активного студента: исходы не доходят (тег agent-wire.js, AGENT_OUT, /api/agent/cfg)');
  return out; }

/* сохранить сводку: последняя — 'canary|latest' (GET /api/admin/agent/canary, только админу), и по дню — 'canary|ДЕНЬ' */
async function save(store,r){ const AS=A('store'), at=r.to;
  await store.put(AS.IX,{h:'canary', r:'latest', at, body:r}); await store.put(AS.IX,{h:'canary|'+AS.day(at), r:String(at), at, body:r}); }
/* строка для открытого лога: без чисел — «ok» или коды тревог */
const line=r=>r.codes&&r.codes.length?'тревога: '+r.codes.join(', '):'ok';
function text(r){ const d=t=>new Date(t).toISOString().slice(0,16).replace('T',' '), f=r.flags, s=r.students, o=r.outcomes, t=r.turns, b=r.breaker;
  return ['Канарейка Мармелад-2: '+d(r.from)+' — '+d(r.to)+' UTC',
    'Флаги: агент '+(f.on?'вкл.':'ВЫКЛ.')+', доля '+f.share+' %, holdout '+f.hold+' %, исходы '+(f.out?'вкл.':'выкл.')+', мост '+(f.bridge?'вкл.':'выкл.')+', выключатель '+(f.breaker?'вкл.':'выкл.')+(f.blocked.length?', заблокировано без штампа: '+f.blocked.join(', '):''),
    'Штамп чек-листа агента: '+r.stamp,
    'Студенты за окно: в агенте '+s.on+', holdout '+s.hold+', контроль '+s.ctl+(s.capped?' (обрезано)':''),
    'Исходы (сверено ядром): агент '+o.on.n+' ('+o.on.kernel+'), holdout '+o.hold.n+' ('+o.hold.kernel+'), контроль /out '+o.ctl.n+' ('+o.ctl.kernel+')',
    'Ходы: '+t.n+', ошибок '+t.err+', утечек вырезано '+t.leaks+', отказов ядра '+t.rejected+', сбоев читателя '+t.reader_bad+'; стоимость '+t.rub+' ₽; время p50 '+(t.ms_p50==null?'—':t.ms_p50+' мс')+', p95 '+(t.ms_p95==null?'—':t.ms_p95+' мс'),
    /* S5: кэш сэндвича — только числа */
    ...(r.cache&&(r.cache.nh+r.cache.nm+r.cache.uh+r.cache.um)?['Кэш сэндвича: рассказчик '+r.cache.nh+' из '+(r.cache.nh+r.cache.nm)+', понимальщик '+r.cache.uh+' из '+(r.cache.uh+r.cache.um)]:[]),
    ...(r.ladder?['Лестница моделей ('+r.ladder.turns+' ходов): '+['planner','reader'].map(k=>(k==='planner'?'планировщик ':'читатель ')+Object.entries(r.ladder[k].share).map(([s,v])=>(s==='tail'?'без модели':'ступень '+(+s+1))+' '+(v*100).toFixed(1)+' %').join(', ')).join('; ')]:[]),
    'Инциденты: '+r.incidents.n+(r.incidents.n?' ('+Object.entries(r.incidents.by).map(([k,n])=>k+' '+n).join(', ')+')':''),
    'Выключатель: '+(b.tripped?'СРАБОТАЛ ('+(b.why||'вред')+')':'не сработал')+'; наблюдений агент '+b.n_on+' / контроль '+b.n_ctl+(b.d==null?'':', Δ = '+b.d)+' (порог — n ≥ 200 в каждом плече)',
    r.alerts.length?'ТРЕВОГИ:\n  '+r.alerts.join('\n  '):'Тревог нет.'].join('\n'); }

async function main(argv){ const arg=k=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):null; };
  const env=process.env, cfg=A('route').fromEnv(env), now=arg('now')?Date.parse(arg('now')):Date.now(); let store;
  if(argv.includes('--live')){
    if(!cfg.on){ console.log('Агент выключен (AGENT_V2) — сводки нет.'); return 0; }
    if(!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ console.log('Нет доступа к базе (YDB) — сводки нет.'); return 0; }
    store=require(path.join(ROOT,'server','lib','store','ydb')).ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'}); }
  else if(arg('store')){ const {memoryStore}=require(path.join(ROOT,'server','lib','store','memory')); store=memoryStore(arg('store')); }
  else { console.error('нужен --live или --store=FILE.json'); return 2; }
  let r; try{ r=await report({store, now, cfg, hours:+arg('hours')||24}); }
  catch(e){ if(/ResourceNotFound|not found|does not exist/i.test(String(e&&e.message))){ console.log('Таблиц агента ещё нет — сводки нет.'); return 0; } throw e; }
  if(argv.includes('--live')){
    /* живой запуск — в Actions открытого репозитория: лог видят все, поэтому чисел в нём нет; сводка — в базе, читает админ */
    await save(store,r); console.log('Канарейка Мармелада-2: '+line(r)+' (сводка — GET /api/admin/agent/canary)');
    if(r.codes.length&&env.GITHUB_ACTIONS) console.log('::warning::Канарейка Мармелада-2: '+line(r));
    return 0; }
  console.log(argv.includes('--json')?JSON.stringify(r,null,1):text(r));
  return 0; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={report, text, save, line};
