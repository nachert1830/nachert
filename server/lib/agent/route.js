/* Мармелад-2 на живом сервере — только за флагом AGENT_V2 (по умолчанию выкл.: маршруты не регистрируются, ответы сервера те же).
     POST /api/agent/turn {task:{id, seed, hard?}, k, mode:'try'|'watch', text, attempted?} → {text, rung, action, decision_id}
       только вошедшим; лимит частоты; ученик = id аккаунта (без имени); реплика чистится pii.scrub внутри рантайма (reader.js);
       trace наружу не отдаётся; в журнал сервера — одна строка без текста студента и без id аккаунта (подозрение сговора — флаг и счётчик аккаунтов варианта).
     POST /api/agent/ev {ev:[{e:'res'|'osr'|'pred'|'expl'|'gs', t?, k?, ok, h?, src?, sec?, id?, c?}]} → {ok, n}
       отдельный приём исходов «Решу сам» в модель ученика (learner.record через migrate.fromLab, prov browser-kernel; c 1–3 — уверенность до проверки):
       поля лаборатории (lk/lib/lab.js, таблица lab) не меняются и не читаются; время — серверное.
       В том же ev[] — события шторки (ui/contract.js → EVENTS: ag_open, ag_close, ag_offer, ag_act, ag_conf, ag_recall, ag_vis, ag_idle, ag_step, ag_pos, ag_rul):
       проверяются ui/contract.clean и пишутся в признаки (features/); ag_recall сверяет сервер (ui/recall.js) → ученик (predict, sp, rc).
       at:{t, seed, k, state?} — где студент сейчас: в ответ добавляется ui — предложение (offer, один из 4 моментов) или тишина (silent).
     Мост (bridge/, за флагом AGENT_BRIDGE вдобавок к AGENT_V2; без него маршрутов нет): GET /api/agent/consent → {on, ver, at, text, cur, stale};
       POST /api/agent/consent {ver, scope:'behavior', lid?} — согласие (и связь браузера вперёд); POST /api/agent/consent/revoke — отзыв (события моста удаляются);
       POST /api/agent/bridge {lid, bid, ev:[строки lab]} → {consent, n, dup, skip} — без согласия ничего не пишет.
     Согласие (scope behavior) — и для событий шторки: без него /api/agent/ev и ходы пишут поведение только в память процесса (features/).
     POST /api/agent/forget {confirm:true} → {ok, deleted} — право на забвение: всё, что агент хранит об ученике (privacy/).
     AGENT_SHARE=10 — доля выпуска (% учеников, стабильный жребий по id; по умолчанию 100): вне доли /turn и /ev отвечают как неизвестный адрес;
       забвение и согласие — всем.
     AGENT_FEAT_OFF=gaming,stuck,leave,fatigue,recall,cell — выключить части признаков (features/ → OFF) без выкладки кода.
     /api/agent/turn принимает ещё act (кнопка приёма), offer (момент строки, по которой открыли шторку); в ответе — ui (ui/contract.reply; full не отдаётся никогда). */
'use strict';
/* модули агента грузятся только при включённом флаге: без него холодный старт функции тот же */
const lazy=f=>{ let m=null; return ()=>m||(m=f()); };
const RT_=lazy(()=>require('./runtime')), KG_=lazy(()=>require('./kg')), LR_=lazy(()=>require('./learner')), M_=lazy(()=>require('./runtime/models')), T_=lazy(()=>require('../rk3/tutor'));
const PV_=lazy(()=>require('./privacy')), BR_=lazy(()=>require('./bridge')), UI_=lazy(()=>require('./ui/contract')), RC_=lazy(()=>require('./ui/recall')), FE_=lazy(()=>require('./features')), X_=lazy(()=>require('./runtime/excerpt'));

const ON=/^(1|on|true|yes)$/i;
function fromEnv(env){ env=env||{};
  return {on:ON.test(String(env.AGENT_V2||'')), bridge:ON.test(String(env.AGENT_BRIDGE||'')),
    featOff:String(env.AGENT_FEAT_OFF||'').split(',').map(s=>s.trim()).filter(Boolean), folder:env.AGENT_FOLDER||env.EYES_FOLDER||env.YC_FOLDER_ID||'',
    planner:env.AGENT_PLANNER||'', reader:env.AGENT_READER||'', perHour:+env.AGENT_TURNS_HOUR||30, perDay:+env.AGENT_TURNS_DAY||120,
    share:shareOf(env.AGENT_SHARE)}; }
/* доля выпуска AGENT_SHARE (0–100 %, по умолчанию 100): стабильный жребий по ученику; кто в 10 %, тот и в 50 % */
function shareOf(v){ if(v==null||String(v).trim()==='') return 100; const x=+String(v).replace('%',''); return Number.isFinite(x)?Math.max(0,Math.min(100,x)):0; }
const inShare=(sid,share)=>share==null||share>=100||(share>0&&parseInt(require('crypto').createHash('sha256').update('share|'+sid).digest('hex').slice(0,8),16)/0x100000000*100<share);

const SID=/^[A-Za-z0-9_.:\/#@-]{1,100}$/, EV_KINDS=['res','osr','pred','expl','gs'], SHORT=/^[A-Za-z0-9_.-]{1,40}$/;

/* один экземпляр рантайма на процесс функции: политика, ученик и память опыта — в общем хранилище */
function agent(deps){ const {store,now,cfg}=deps, a=cfg||{}, KG=KG_(), LR=LR_(), M=M_(), RT=RT_();
  const learner=LR.create({store, now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
  const env={AGENT_FOLDER:a.folder, AGENT_PLANNER:a.planner, AGENT_READER:a.reader};
  const models=deps.models||M.yandex(env,{token:deps.iamToken||(()=>'')});
  /* поведение (события шторки, признаки) — по ученику только при согласии моста (scope behavior); без него — память процесса */
  const features=FE_().create({store, now, off:a.featOff, consent:sid=>BR_().consented(store,sid)});
  const rt=RT.create({env:Object.assign({AGENT_V2:'1'},env), models, learner, now, experience:{store}, policy:{store, now}, features});
  return {rt, learner, features}; }

/* позиция шторки → задача ядра и шаг графа (или null) */
function stepOf(t,seed,k){ try{ const C=T_().taskOf({id:t, seed, k, mode:'try'}); if(!C||C.kind!=='topic'||!C.q.steps[k]) return null;
  const F=X_().facts(C,k); return {C, ref:F.ref, kcs:F.kcs.map(n=>n.id)}; }catch(e){ return null; } }

/* одна строка lab-формата → событие ученика (или null) */
function evOf(x,sid,t,seq){ if(!x||typeof x!=='object'||EV_KINDS.indexOf(x.e)<0||typeof x.ok!=='boolean') return null;
  const row={e:x.e, ok:x.ok, ts:t, lid:'agent'};
  if(x.e==='gs'){ if(!SHORT.test(String(x.sec||''))||!SHORT.test(String(x.id||''))) return null; row.sec=String(x.sec); row.id=String(x.id); }
  else { if(!/^[a-z0-9]{1,12}$/.test(String(x.t||''))) return null; row.t=String(x.t); row.id='0'; }
  if(x.k!=null){ if(!(Number.isInteger(x.k)&&x.k>=0&&x.k<=30)) return null; row.k=x.k; }
  if(x.e==='res'){ row.h=Number.isInteger(x.h)?Math.max(0,Math.min(3,x.h)):0; row.src=x.src===0?0:1; }
  if(x.e==='expl'&&x.a) row.a=1;
  if(x.e==='pred'||x.e==='expl'){ if(row.k==null) return null; }
  const e=LR_().migrate.fromLab(row,{trust:'browser', sid, cid:'ag:'+t.toString(36)+'.'+seq+':'});
  /* уверенность до проверки (1 гадаю, 2 думаю, 3 уверен) — для калибровки и гиперкоррекции; только у исхода */
  if(e&&e.ok!=null&&Number.isInteger(x.c)&&x.c>=1&&x.c<=3) e.conf=x.c;
  return e; }

function register(R,A,deps){ const a=deps.cfg||{}; if(!a.on) return null;
  const {fail,body,json,limit,now,log}=deps; let inst=null;
  const get=()=>inst||(inst=agent(deps));
  /* вне доли выпуска — как неизвестный адрес (тот же ответ, что без флага) */
  const gate=sid=>{ if(!inShare(sid,a.share)) fail(404,'Нет такого запроса.'); };
  A['POST /api/agent/turn']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); gate(sid);
    await limit('agt',sid,a.perHour||30,3600); await limit('agtd',sid,a.perDay||120,86400);
    const b=body(req)||{}, text0=typeof b.text==='string'?b.text.trim():'';
    /* без текста можно только нажатием кнопки приёма (act) или строки-предложения (offer): текстом хода станет подпись кнопки */
    if((!text0&&b.act==null&&b.offer==null)||text0.length>1500) fail(400,'Нужен вопрос (до 1500 знаков).');
    const tk=b.task&&typeof b.task==='object'?b.task:null, C=tk&&!tk.ticket&&!tk.rk2?T_().taskOf(tk):null;
    if(!C||C.kind!=='topic') fail(400,'Не нашёл задачу — обнови страницу.');
    const k=b.k==null?0:b.k; if(!(Number.isInteger(k)&&k>=0&&C.q.steps[k])) fail(400,'Нет такого шага.');
    const mode=b.mode==='watch'?'watch':'try';
    const U=UI_(), act=typeof b.act==='string'&&U.LABELS[b.act]?b.act:null;
    if(b.act!=null&&!act) fail(400,'Нет такого приёма.');
    const text=text0||(act?U.LABELS[act]:b.offer&&U.MOMENTS.includes(b.offer)?U.OFFER_TEXT[b.offer]:'');
    if(!text) fail(400,'Нужен вопрос (до 1500 знаков).');
    let out; try{ out=await get().rt.turn({C,k,mode,text,sid,attempted:b.attempted===true,act}); }
    catch(e){ log.error('agent.turn',String(e&&e.message||e).slice(0,160)); fail(503,'Наставник сейчас недоступен, попробуй ещё раз.'); }
    const tr=out.trace, d=tr.decision;
    /* журнал: решение и маршрут — без реплики, без ответа, без аккаунта */
    try{ (log.info||log.log).call(log,'agent.turn '+JSON.stringify({decision_id:d.decision_id,action:d.action,rung:d.rung,style:d.style,route:tr.route,used:tr.used,ms:tr.ms,rub:tr.rub,rejected:tr.rejected,leaks:(tr.leaks||[]).length,rules:(tr.rules||[]).length,reader:tr.reader&&tr.reader.valid,suspect:!!tr.suspect,accounts:tr.variant&&tr.variant.accounts,oracle_blocked:tr.oracle_blocked||undefined})); }catch(e){}
    return json(200,{text:out.text, rung:d.rung, action:d.action, decision_id:d.decision_id, ui:out.ui}); };

  A['POST /api/agent/ev']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); gate(sid);
    await limit('agev',sid,240,3600);
    const b=body(req)||{}, ev=Array.isArray(b.ev)?b.ev.slice(0,50):null; if(!ev) fail(400,'Нет событий.');
    const t=now(), G=get(), L=G.learner, U=UI_(), steps=new Map(); let n=0;
    const at=(v)=>{ const key=v.t+':'+v.seed+':'+v.k; if(!steps.has(key)) steps.set(key,stepOf(v.t,v.seed,v.k)); return steps.get(key); };
    for(const [i,x] of ev.entries()){
      if(x&&typeof x.e==='string'&&/^ag_/.test(x.e)){ const v=U.clean(x); if(!v) continue; const Q=at(v);
        try{ if(v.e==='ag_recall'){
            /* «По памяти»: сверяет сервер по задаче ядра; исход — в модель ученика (predict, sp → θ_spatial, rc — не в награду) */
            /* один ответ на один ход «По памяти»: последний ход агента на этом шаге — recall, и после него ответа ещё не было (перебор a/b/c не проходит) */
            const pos=v.t+':'+v.seed+':'+v.k, H=(await G.features.list(sid)).filter(u=>u.pos===pos&&(u.e==='ag_turn'||u.e==='ag_rc')).sort((x,y)=>x.at-y.at), last=H[H.length-1];
            if(!last||last.e!=='ag_turn'||last.act!=='recall') continue;
            const r=Q&&RC_().check(Q.C,v.k,v.pick); if(!r) continue;
            await L.record({sid, ref:Q.ref, kind:'predict', ok:r.ok?1:0, t, check_id:'rc:'+t.toString(36)+'.'+i, prov:'kernel', sp:1, rc:1});
            await G.features.record(sid,{e:'ag_rc',t:v.t,seed:v.seed,k:v.k,ok:r.ok?1:0,ms:v.ms,did:v.did},{ref:Q.ref, at:t}); }
          else await G.features.record(sid,v,{ref:Q&&Q.ref, at:t});
          n++; }catch(err){ /* вне контракта графа — пропуск */ }
        continue; }
      const e=evOf(x,sid,t,i); if(!e) continue;
      try{ await L.record(e); n++; }catch(err){ /* событие вне контракта графа — пропуск */ } }
    /* где студент сейчас — выйти ли агенту с предложением (4 момента) или молчать */
    const a=b.at&&typeof b.at==='object'?U.clean({e:'ag_step', t:b.at.t, seed:b.at.seed, k:b.at.k, from:b.at.k}):null;
    if(!a) return json(200,{ok:true, n});
    const Q=at(a), pos=a.t+':'+a.seed+':'+a.k;
    if(!Q) return json(200,{ok:true, n, ui:U.say(null)});
    const {F,ui}=await G.features.of(sid,{pos, ref:Q.ref, kcs:Q.kcs},await L.events(sid,null,null,{since:t-FE_().DEF.win.ttl}));
    const of=FE_().offer(F,{sid, pos, ui, now:t, state:U.STATES.includes(b.at.state)?b.at.state:'closed'});
    if(of.mo) await G.features.record(sid,{e:'ag_offer',t:a.t,seed:a.seed,k:a.k,a:'show',mo:of.mo,src:'srv'},{ref:Q.ref, at:t});
    return json(200,{ok:true, n, ui:U.say(of)}); };

  /* мост лаборатория → ученик (bridge/): только при AGENT_BRIDGE и только с согласия ученика; ошибки моста → 400 / 409 */
  /* право на забвение (152-ФЗ): ученик стирает всё, что агент хранит о нём (privacy/forget); статистика многих учеников — без sid */
  A['POST /api/agent/forget']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); await limit('agfg',sid,5,3600);
    const b=body(req)||{}; if(b.confirm!==true) fail(400,'Нужно подтверждение.');
    const G=get(), r=await PV_().forget(deps.store,sid,{now:now(), learners:[G.learner], features:[G.features], salt:deps.env&&deps.env.AGENT_HASH_SALT});
    try{ (log.info||log.log).call(log,'agent.forget '+JSON.stringify({deleted:r.deleted, stripped:r.stripped})); }catch(e){}
    return json(200,{ok:true, deleted:r.deleted}); };
  if(a.bridge){ let br=null; const B=()=>br||(br=BR_().create({store:deps.store, now, stepOf:(t,seed,k)=>stepOf(t,seed,k), onRevoke:sid=>get().features.drop(sid)}));
    const call=async f=>{ try{ return await f(); }catch(e){ if(!e||!e.code) throw e;
      fail(e.code==='lid_taken'?409:400,{consent_ver:'Текст согласия изменился — обнови страницу.', consent_scope:'Нет такого согласия.', no_consent:'Сначала согласие.',
        lid_taken:'Этот браузер уже связан с другим аккаунтом.', not_linked:'Браузер не связан с аккаунтом.', lid:'Нет id браузера.', bid:'Нет id пачки.', sid:'Нет id.'}[e.code]||'Ошибка моста.'); } };
    const who=S=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); return sid; };
    A['GET /api/agent/consent']=async(req,S)=>json(200,Object.assign(await call(()=>B().status(who(S))),{text:BR_().CONSENT.text, scope:BR_().CONSENT.scope}));
    A['POST /api/agent/consent']=async(req,S)=>{ const sid=who(S); await limit('agcs',sid,30,3600); const b=body(req)||{};
      return json(200,{ok:true, consent:await call(()=>B().consent(sid,{ver:b.ver, scope:b.scope, lid:b.lid}))}); };
    A['POST /api/agent/consent/revoke']=async(req,S)=>{ const sid=who(S); await limit('agcs',sid,30,3600);
      return json(200,Object.assign({ok:true},await call(()=>B().revoke(sid)))); };
    A['POST /api/agent/bridge']=async(req,S)=>{ const sid=who(S); await limit('agbr',sid,600,3600); const b=body(req)||{};
      return json(200,await call(()=>B().ingest(sid,{lid:b.lid, bid:b.bid, ev:b.ev}))); }; }
  return {agent:get}; }

module.exports={fromEnv, register, evOf, agent, inShare, shareOf};
