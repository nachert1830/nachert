#!/usr/bin/env node
/* Мармелад-2: замер нагрузки и памяти агента без модели (фейковые модели, настоящий HTTP-сервер локально; платных вызовов нет).
   node tools/agent/e2e-load.js [--students=50] [--days=3] [--years=2] [--json]
     1) задержка /api/agent/turn и /api/agent/ev: один студент за раз (время обслуживания) и 50 студентов параллельно в ОДНОМ процессе
        (худший случай: в облаке функция масштабируется экземплярами, здесь все 50 стоят в одной очереди);
     2) один студент × years лет каждый день (шторка, исходы, ходы) с ночной свёрткой снимков (tools/agent-nightly.js → longMemory):
        строки и байты по таблицам агента у этого студента, размер снимка, время state() и хода после всей истории.
   Итог — docs/agent/READINESS.md (раздел «Нагрузка»). */
'use strict';
const path=require('path');
const E=require(path.join(__dirname,'../../server/test/agent-e2e-harness'));
const N=require('../agent-nightly');
const LR=require('../../server/lib/agent/learner'), KG=require('../../server/lib/agent/kg');
const DAY=864e5;
const arg=(k,d)=>{ const a=process.argv.find(x=>x.startsWith('--'+k)); return a?(a.includes('=')?a.split('=')[1]:true):d; };

async function latency(o){ const H=await E.serve({keep:false}); try{
    const S=await H.enroll(o.students);
    /* прогрев: граф предмета и модули — холодный старт отдельно */
    const t0=Date.now(); await H.http(S[0],'POST','/api/agent/ev',{ev:[], at:{t:'perp', seed:1001, k:0}}); const cold=Date.now()-t0;
    const one=await E.simulate(H,{roster:S.slice(0,1), days:o.days*4, turnsDay:3, evDay:3, par:1});
    const par=await E.simulate(H,{roster:S, days:o.days, turnsDay:2, evDay:2, par:o.students});
    return {cold_ms:cold, one:one.lat, par:{students:o.students, e5xx:par.e5xx, ...par.lat}}; }
  finally{ await H.close(); } }

async function history(o){ const H=await E.serve({keep:false}); try{
    const [s]=await H.enroll(1), st=H.c.store, uid=String(s.uid||(await st.scan('users'))[0].id);
    await E.simulate(H,{roster:[s], days:1, turnsDay:0, evDay:0, par:1, consentShare:1});   /* согласие: поведение пишется по ученику */
    const days=Math.round(365*o.years); let fails=0;
    for(let d=0;d<days;d++){ if(d%14===13){ const [x]=await H.enroll(1,s.id); s.cookie=x.cookie; s.csrf=x.csrf; }   /* сессия входа живёт ограниченно — студент входит снова */
      const r=await E.simulate(H,{roster:[s], days:1, turnsDay:2, evDay:4, par:1, consentShare:1, seed:d+11}); fails+=r.e5xx;
      await N.longMemory({store:st, now:H.c.clock.t}); }
    const dump=st._dump(), per={};
    for(const [t,rows] of Object.entries(dump)){ if(!/^ag_/.test(t)) continue; const mine=Object.values(rows).filter(x=>JSON.stringify(x).includes(uid)); if(mine.length) per[t]={rows:mine.length, kb:+(JSON.stringify(mine).length/1024).toFixed(1)}; }
    const snap=Object.values(dump.ag_snap||{}).filter(x=>x.h===uid), L=LR.create({store:st, now:()=>H.c.clock.t, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
    let t=process.hrtime.bigint(); await L.state(uid); const stateMs=Number(process.hrtime.bigint()-t)/1e6;
    const bad=[], turn=[]; for(let i=0;i<20;i++){ const r=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:i%4, mode:'try', text:'Как начать?'}); turn.push(r.ms); if(r.status!==200) bad.push('turn '+r.status+' '+r.raw.slice(0,80)); }
    const ev=[]; for(let i=0;i<20;i++){ const r=await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', k:i%4, ok:true, h:0, src:1}], at:{t:'perp', seed:1001, k:i%4}}); ev.push(r.ms); if(r.status!==200) bad.push('ev '+r.status+' '+r.raw.slice(0,80)); }
    return {years:o.years, days, e5xx:fails, tables:per, snapshot_kb:+(JSON.stringify(snap).length/1024).toFixed(1), state_ms:+stateMs.toFixed(1), after:{turn:E.lat(turn), ev:E.lat(ev)},
      heap_mb:+(process.memoryUsage().heapUsed/1048576).toFixed(0), bad}; }
  finally{ await H.close(); } }

async function main(){ const o={students:+arg('students',50), days:+arg('days',3), years:+arg('years',2)};
  const out={latency:await latency(o), history:await history(o)};
  if(arg('json')) console.log(JSON.stringify(out,null,1));
  else { const l=out.latency, h=out.history, f=x=>`p50 ${x.p50} · p95 ${x.p95} · p99 ${x.p99} мс (n=${x.n})`;
    console.log('Холодный старт первого /ev: '+l.cold_ms+' мс');
    console.log('Один студент: turn '+f(l.one.turn)+'; ev '+f(l.one.ev));
    console.log(l.par.students+' параллельно, один процесс: turn '+f(l.par.turn)+'; ev '+f(l.par.ev)+'; 5xx '+l.par.e5xx);
    console.log(`История ${h.years} г (${h.days} дн.), 5xx ${h.e5xx}: снимок ${h.snapshot_kb} КБ, state() ${h.state_ms} мс, heap ${h.heap_mb} МБ`);
    console.log('  после: turn '+f(h.after.turn)+'; ev '+f(h.after.ev)+(h.bad.length?'; ОШИБКИ: '+h.bad.slice(0,3).join(' | '):''));
    for(const [t,x] of Object.entries(h.tables)) console.log('  '+t+': '+x.rows+' строк, '+x.kb+' КБ'); }
  return 0; }

if(require.main===module) main().then(c=>process.exit(c),e=>{ console.error(e); process.exit(1); });
module.exports={latency, history};
