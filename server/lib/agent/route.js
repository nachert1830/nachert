/* Мармелад-2 на живом сервере — только за флагом AGENT_V2 (по умолчанию выкл.: маршруты не регистрируются, ответы сервера те же).
     POST /api/agent/turn {task:{id, seed, hard?}, k, mode:'try'|'watch', text, attempted?} → {text, rung, action, decision_id}
       только вошедшим; лимит частоты; ученик = id аккаунта (без имени); реплика чистится pii.scrub внутри рантайма (reader.js);
       trace наружу не отдаётся; в журнал сервера — одна строка без текста студента и без id аккаунта (подозрение сговора — флаг и счётчик аккаунтов варианта).
     POST /api/agent/ev {ev:[{e:'res'|'osr'|'pred'|'expl'|'gs', t?, k?, ok, h?, src?, sec?, id?}]} → {ok, n}
       отдельный приём исходов «Решу сам» в модель ученика (learner.record через migrate.fromLab, prov browser-kernel):
       поля лаборатории (lk/lib/lab.js, таблица lab) не меняются и не читаются; время — серверное. */
'use strict';
/* модули агента грузятся только при включённом флаге: без него холодный старт функции тот же */
const lazy=f=>{ let m=null; return ()=>m||(m=f()); };
const RT_=lazy(()=>require('./runtime')), KG_=lazy(()=>require('./kg')), LR_=lazy(()=>require('./learner')), M_=lazy(()=>require('./runtime/models')), T_=lazy(()=>require('../rk3/tutor'));

const ON=/^(1|on|true|yes)$/i;
function fromEnv(env){ env=env||{};
  return {on:ON.test(String(env.AGENT_V2||'')), folder:env.AGENT_FOLDER||env.EYES_FOLDER||env.YC_FOLDER_ID||'',
    planner:env.AGENT_PLANNER||'', reader:env.AGENT_READER||'', perHour:+env.AGENT_TURNS_HOUR||30, perDay:+env.AGENT_TURNS_DAY||120}; }

const SID=/^[A-Za-z0-9_.:\/#@-]{1,100}$/, EV_KINDS=['res','osr','pred','expl','gs'], SHORT=/^[A-Za-z0-9_.-]{1,40}$/;

/* один экземпляр рантайма на процесс функции: политика, ученик и память опыта — в общем хранилище */
function agent(deps){ const {store,now,cfg}=deps, a=cfg||{}, KG=KG_(), LR=LR_(), M=M_(), RT=RT_();
  const learner=LR.create({store, now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  const env={AGENT_FOLDER:a.folder, AGENT_PLANNER:a.planner, AGENT_READER:a.reader};
  const models=deps.models||M.yandex(env,{token:deps.iamToken||(()=>'')});
  const rt=RT.create({env:Object.assign({AGENT_V2:'1'},env), models, learner, now, experience:{store}, policy:{store, now}});
  return {rt, learner}; }

/* одна строка lab-формата → событие ученика (или null) */
function evOf(x,sid,t,seq){ if(!x||typeof x!=='object'||EV_KINDS.indexOf(x.e)<0||typeof x.ok!=='boolean') return null;
  const row={e:x.e, ok:x.ok, ts:t, lid:'agent'};
  if(x.e==='gs'){ if(!SHORT.test(String(x.sec||''))||!SHORT.test(String(x.id||''))) return null; row.sec=String(x.sec); row.id=String(x.id); }
  else { if(!/^[a-z0-9]{1,12}$/.test(String(x.t||''))) return null; row.t=String(x.t); row.id='0'; }
  if(x.k!=null){ if(!(Number.isInteger(x.k)&&x.k>=0&&x.k<=30)) return null; row.k=x.k; }
  if(x.e==='res'){ row.h=Number.isInteger(x.h)?Math.max(0,Math.min(3,x.h)):0; row.src=x.src===0?0:1; }
  if(x.e==='expl'&&x.a) row.a=1;
  if(x.e==='pred'||x.e==='expl'){ if(row.k==null) return null; }
  return LR_().migrate.fromLab(row,{trust:'browser', sid, cid:'ag:'+t.toString(36)+'.'+seq+':'}); }

function register(R,A,deps){ const a=deps.cfg||{}; if(!a.on) return null;
  const {fail,body,json,limit,now,log}=deps; let inst=null;
  const get=()=>inst||(inst=agent(deps));
  A['POST /api/agent/turn']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    await limit('agt',sid,a.perHour||30,3600); await limit('agtd',sid,a.perDay||120,86400);
    const b=body(req)||{}, text=typeof b.text==='string'?b.text.trim():'';
    if(!text||text.length>1500) fail(400,'Нужен вопрос (до 1500 знаков).');
    const tk=b.task&&typeof b.task==='object'?b.task:null, C=tk&&!tk.ticket&&!tk.rk2?T_().taskOf(tk):null;
    if(!C||C.kind!=='topic') fail(400,'Не нашёл задачу — обнови страницу.');
    const k=b.k==null?0:b.k; if(!(Number.isInteger(k)&&k>=0&&C.q.steps[k])) fail(400,'Нет такого шага.');
    const mode=b.mode==='watch'?'watch':'try';
    let out; try{ out=await get().rt.turn({C,k,mode,text,sid,attempted:b.attempted===true}); }
    catch(e){ log.error('agent.turn',String(e&&e.message||e).slice(0,160)); fail(503,'Наставник сейчас недоступен, попробуй ещё раз.'); }
    const tr=out.trace, d=tr.decision;
    /* журнал: решение и маршрут — без реплики, без ответа, без аккаунта */
    try{ (log.info||log.log).call(log,'agent.turn '+JSON.stringify({decision_id:d.decision_id,action:d.action,rung:d.rung,style:d.style,route:tr.route,used:tr.used,ms:tr.ms,rub:tr.rub,rejected:tr.rejected,leaks:(tr.leaks||[]).length,rules:(tr.rules||[]).length,reader:tr.reader&&tr.reader.valid,suspect:!!tr.suspect,accounts:tr.variant&&tr.variant.accounts,oracle_blocked:tr.oracle_blocked||undefined})); }catch(e){}
    return json(200,{text:out.text, rung:d.rung, action:d.action, decision_id:d.decision_id}); };

  A['POST /api/agent/ev']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    await limit('agev',sid,240,3600);
    const b=body(req)||{}, ev=Array.isArray(b.ev)?b.ev.slice(0,50):null; if(!ev) fail(400,'Нет событий.');
    const t=now(), L=get().learner; let n=0;
    for(const [i,x] of ev.entries()){ const e=evOf(x,sid,t,i); if(!e) continue;
      try{ await L.record(e); n++; }catch(err){ /* событие вне контракта графа — пропуск */ } }
    return json(200,{ok:true, n}); };
  return {agent:get}; }

module.exports={fromEnv, register, evOf, agent};
