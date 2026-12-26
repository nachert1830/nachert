#!/usr/bin/env node
/* Ворота сводки канарейки: после tools/agent/canary-report.js --live решают, зелёный прогон или красный. Только читает базу.
     node server/tools/canary-gate.js [--hours=24]
   Красный (код 1):
     no_access          — нет доступа к базе функции: сводки не было, а раньше это выглядело как успех;
     stale              — сводка за этот прогон в базу не записалась;
     no_agent_students  — вошедшие студенты сегодня решали задачи, а в агенте ноль (так почти две недели выглядела поломка маршрутов агента).
                          Просто заходы не считаются. Признак — «Реши сам» в прогрессе аккаунта (nch2_rk3p): его пишет та же функция сайта
                          (new/index.html → addRes), что шлёт исход агенту. Задачи ДЗ и чтение разборов так не видны;
     errors, breaker    — тревоги самой сводки: ошибки хода > 5 %, сработал выключатель вреда.
   Жёлтый (предупреждение, код 0): прочие тревоги сводки — leak (вырезано guard), cost.
   Никто не решал и в агенте ноль — «ok, тихо». Агент выключен откатом (AGENT_SHARE=0 или AGENT_V2) — ноль студентов не тревога.
   Лог Actions открытый: печатаются только ok / коды, ни чисел, ни имён, ни id. */
'use strict';
const path=require('path');
const LIB=path.join(__dirname,'..','lib'), RED=['errors','breaker'];
const TEXT={no_access:'нет доступа к базе — сводки не было', stale:'сводка за этот прогон не записалась', no_agent_students:'студенты решают задачи, а в агенте ни одного: проверить маршруты /api/agent/* и new/agent-wire.js',
  errors:'ошибок хода больше 5 %', breaker:'сработал выключатель вреда', leak:'guard вырезал утечки', cost:'дороже предела'};

/* решал ли аккаунт «Реши сам» сегодня: rk3p.t[тема].r = [[день, сошлось, …], …], день — местный (new/index.html → day). Берётся только сегодня
   по Москве: вчерашний день может лежать за окном сводки в 24 часа */
const MSK=3*3600e3, DAY=864e5;
function solvedToday(p,now){ let s=null; try{ s=JSON.parse(p.data.nch2_rk3p); }catch(e){} const today=Math.floor((now+MSK)/DAY);
  return !!s&&!!s.t&&Object.values(s.t).some(x=>x&&Array.isArray(x.r)&&x.r.some(a=>Array.isArray(a)&&a[0]>=today)); }
/* o: {store, cfg (route.fromEnv), now?, hours?, fresh? — мс, за которые сводка считается этой} → {red:[коды], warn:[коды], quiet} */
async function gate(o){ const now=o.now||Date.now(), from=now-(o.hours||24)*3600e3, red=[], warn=[];
  const x=await o.store.get('ag_ix',{h:'canary',r:'latest'}), r=x&&x.body;
  if(!r||!(now-x.at<(o.fresh||36e5))) return {red:['stale'],warn,quiet:false};
  for(const c of r.codes||[]) if(RED.includes(c)) red.push(c); else if(c!=='no_students') warn.push(c);   /* no_students сводки не отличает поломку от тишины — решается ниже */
  let quiet=false;
  if(o.cfg.on&&o.cfg.share>0&&!(r.students&&r.students.on>0)){
    /* вошёл сегодня — мог решать ещё гостем (прогресс гостя уходит в аккаунт при входе, агенту — нет): не судим по нему */
    const dawn=Math.floor((now+MSK)/DAY)*DAY-MSK;
    const ids=new Set((await o.store.scan('users',u=>u.role!=='admin'&&!u.blocked&&(u.lastSeen||0)>=from&&(u.lastLogin||u.createdAt||0)<dawn)).map(u=>u.id));
    const act=ids.size?await o.store.scan('progress',p=>ids.has(p.id)&&solvedToday(p,now)):[];
    if(act.length) red.push('no_agent_students'); else quiet=true; }
  return {red,warn,quiet}; }

const names=a=>a.map(c=>c+(TEXT[c]?' — '+TEXT[c]:'')).join('; ');
function print(g,log){ if(g.warn.length) log('::warning::Канарейка Мармелада-2: '+names(g.warn));
  if(g.red.length){ log('::error::ТРЕВОГА, канарейка Мармелада-2: '+names(g.red)); return 1; }
  log('Канарейка Мармелада-2: ok'+(g.quiet?' (тихо: вошедшие студенты сегодня задач не решали)':'')); return 0; }

async function main(argv,env){ const a=argv.find(x=>x.startsWith('--hours=')), cfg=require(path.join(LIB,'agent','route')).fromEnv(env);
  if(!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET) return print({red:['no_access'],warn:[]},console.log);
  const store=require(path.join(LIB,'store','ydb')).ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT,accessKeyId:env.YDB_KEY_ID,secretAccessKey:env.YDB_SECRET,prefix:env.YDB_TABLE_PREFIX||'club_'});
  return print(await gate({store,cfg,hours:a?+a.slice(8):24}),console.log); }
/* текст ошибки базы в открытый лог не печатается */
if(require.main===module) main(process.argv.slice(2),process.env).then(c=>process.exit(c)).catch(()=>{ console.log('::error::ТРЕВОГА, канарейка Мармелада-2: ворота не смогли прочитать базу'); process.exit(1); });
module.exports={gate,print,main};
