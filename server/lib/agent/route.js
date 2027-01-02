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
     AGENT_TURNS_ALL — ходов /turn в сутки на всех (по умолчанию 3000); AGENT_EV_HOUR — строк /ev и /out в час на ученика (1500; мост — вдвое).
     AGENT_FEAT_OFF=gaming,stuck,leave,fatigue,recall,cell — выключить части признаков (features/ → OFF) без выкладки кода.
     /api/agent/turn принимает ещё act (кнопка приёма), offer (момент строки, по которой открыли шторку); в ответе — ui (ui/contract.reply; full не отдаётся никогда).
     Серверная проверка ответа (B22): исход res/osr с числом v и seed (hard?) сверяет сервер по задаче ядра (|v − ans| ≤ tol) → prov kernel,
       флаг ok от браузера тогда не читается; без v или у задачи без числового ответа (касательные плоскости РК3) — prov browser-kernel:
       модель ученика учится с весом 0,5, в честную награду и в выключатель вреда такой исход не идёт (experience/reward.js → 'unverified').
     POST /api/agent/out {ev:[res|osr|pred|expl|gs]} → {ok, n, v} — исходы ядра от ВСЕХ учеников (и вне доли, и holdout): контроль выключателя вреда;
       агент не вызывается, ui нет; события шторки (ag_*) не принимаются.
     Выключатель вреда (safety/breaker, по умолчанию вкл. вместе с агентом; AGENT_BREAKER=off — выкл.): контроль = вне AGENT_SHARE + holdout
       AGENT_HOLD % (по умолчанию 10) внутри доли (им /turn и /ev — как неизвестный адрес). Ночной проход (tools/agent-nightly.js → breakerNight)
       сравнивает честный исход on и контроля (Уэлч); при вреде — откат: доля агента 0 до сброса штампом чек-листа (safety/index.js → STAMPS.agent).
     Вовлечение и ведение (B22): AGENT_ENGAGE — пусто: флаги policy/engage.js (boss, recap, streak, norm — вкл; weekly, stop, cold — выкл),
       off — все выкл., список — ровно эти; в /turn — ui.engage (streak, recap раз в неделю, norm), вызов (boss) — в ответе /ev после
       честного успеха (во время подсказки маска вызова его запрещает). AGENT_NAV=1 — навигатор к РК (ui.route; двойник не подтвердил — выкл.).
       safety warn / triage — только со штампом чек-листа (safety.live); warn маскирует вызов; blackbox — вкл. вместе с агентом.
     GET /api/agent/cfg → {out, agent, bridge} — что включено для браузера (new/agent-wire.js); AGENT_OUT=1 — браузер шлёт исходы
       (по умолчанию выкл.: ничего не шлёт). Исход с o (объекты построения с листа) у 11 тем без числа сверяет rk3/check.js → prov kernel.
     AGENT_ASK=1 — вопрос студента — вход мозга (ask/): /turn с text (не кнопка и не строка) → читатель вопроса (правила + умный поиск M1, tools/smart.js),
       планировщик (объяснение / лестница / уточнение topic / показ hl, show / справка site / «не знаю» / отказ); ui.ask, ui.choices, ui.show, ui.site;
       событие ag_ask в /ev (структура без текста). Модель не вызывается. Без флага — прежнее поведение (ag_ask отбрасывается).
     AGENT_ASK_MODEL=1 (вдобавок к AGENT_ASK; по умолчанию выкл.) — объяснение формулирует модель только по фрагментам темы базы (ask/model.js;
       модели — разбор вопроса и фрагменты, без текста студента и ответа задачи); ui.ask.src kb|model|cache, ui.ask.rate;
       POST /api/agent/rate {decision_id, good} → {ok} — 👍/👎 ответу модели (кэш выученного, один голос ученика). AGENT_ASK_TIMEOUT — мс (8000).
      AGENT_ASK (T6): GET /api/agent/cfg отдаёт ask:1 (плечу 'on') — шторка и старый чат (new/mm/engine.js → Marmelad.ask) шлют вопрос в /turn;
       /turn принимает where (#/… — страница сайта, контекст ДЗ умного поиска).
     AGENT_ASK_MEM=1 (вдобавок к AGENT_ASK; по умолчанию выкл.) — память и персонализация (ask/memory.js): ответ опирается на освоенный KC и напоминает
        прошлую ошибку ядра на шаге (коды и названия графа); вопрос и 👍/👎 пишут сигнал по KC (структура, без текста) только при согласии моста;
        отзыв согласия и forget его удаляют; ui.ask.me {past, base, saved}.
     AGENT_ASK_SW=1|model (S1, вдобавок к AGENT_ASK; по умолчанию выкл.) — сэндвич «как построить X и почему» (ask/sw/): ВХОД (анкета: правила + M1 |
        понимальщик на модели, CaMeL) → СЕРЕДИНА (объект → шаг задачи, ступень, факты) → шаблон; /turn принимает sel (выделенный объект чертежа)
        и pick {step, parts} (кнопка уточнения); ui.ask.do build|given|clarify|refuse|unknown, ui.ask.sw, ui.choices [{step, parts, label}].
     AGENT_ASK_NARR=1 (S2, вдобавок к AGENT_ASK_SW; по умолчанию выкл.) — ВЫХОД сэндвича: ответ формулирует модель-рассказчик (planner рантайма) только по
        фактам СЕРЕДИНЫ (без текста студента и ответа задачи); фильтры ask/sw/narr.js, провал — шаблон S1; ui.ask.sw.say tpl|narrator.
     AGENT_ASK_MEMO=1 (S4, вдобавок к AGENT_ASK_SW; по умолчанию выкл.) — память диалога (ask/sw/memo.js): «а почему?», «не понял», «а эта?» — про прошлый ход;
        в ag_ix 'dlg|псевдоним' только структура хода (шаг, части, подписи, ступень), TTL 15 мин, forget удаляет; ui.ask.do offer, ui.ask.sw.memo.
     AGENT_ASK_CACHE=1 (S5, вдобавок к AGENT_ASK_SW; по умолчанию выкл.) — кэш частых вопросов (ask/sw/cache.js): текст рассказчика по структуре СЕРЕДИНЫ
        (ag_ix 'swc|' + хэш, TTL 7 дней, без текста студента и псевдонима), анкета понимальщика — в памяти процесса по HMAC с солью процесса;
        из кэша — только после повторной проверки фильтрами хода; счётчики попаданий — в сводку канарейки (tday: nh, nm, uh, um).
     AGENT_FOREIGN=1 (H, вдобавок к AGENT_ASK_SW; по умолчанию выкл.; нужен PROXYAPI_KEY) — первая ступень обеих моделей сэндвича — Claude Haiku 5.5 через ProxyAPI
        (runtime/foreign.js): понимальщик (при AGENT_ASK_SW=model) и рассказчик (при AGENT_ASK_NARR); провал — модель Яндекса, затем правила / шаблон.
        AGENT_FOREIGN_ROLES: 'narr' (по умолчанию) — Haiku только рассказчик (уходят одни разрешённые факты, реплики студента нет); 'und,narr' — ещё и понимальщик.
        Общий FOREIGN_AI не смотрится. AGENT_FOREIGN_CONSENT=1 — Haiku только при согласии моста; AGENT_FOREIGN_TIMEOUT — мс (6000).
        Журнал: trace.sw.who {u, n, f}, строка agent.ask (by), сводка tday (hu, hn, hf — только числа).
     AGENT_HELP=1 (по умолчанию выкл.) — помощь в точке затруднения и память студента (help.js): POST /api/agent/help, GET /api/agent/today,
       /cfg → help:1; сам агент предлагает помощь, а не «предскажи»; самопроверка по чертежу попадает в модель ученика (вес ½, не в награду).
     Соль псевдонимов: AGENT_HASH_SALT, иначе HMAC-SHA256(YDB_SECRET, 'agent-salt-v1') — тот же секрет есть у функции и у ночного прохода. */
'use strict';
/* модули агента грузятся только при включённом флаге: без него холодный старт функции тот же */
const lazy=f=>{ let m=null; return ()=>m||(m=f()); };
const RT_=lazy(()=>require('./runtime')), KG_=lazy(()=>require('./kg')), LR_=lazy(()=>require('./learner')), M_=lazy(()=>require('./runtime/models')), T_=lazy(()=>require('../rk3/tutor')), ST_=lazy(()=>require('./sites')), HP_=lazy(()=>require('./help'));
const SF_=lazy(()=>require('./safety')), CO_=lazy(()=>require('./coach')), PE_=lazy(()=>require('./policy/engage'));
const ASK_=lazy(()=>require('./ask')), SM_=lazy(()=>require('./tools/smart'));
const EF_=lazy(()=>require('./effect/probe')), EFI_=lazy(()=>require('./effect'));   /* метрики эффекта: пробы «реши сам», недельные счётчики, РКИ по задаче */
const PV_=lazy(()=>require('./privacy')), BR_=lazy(()=>require('./bridge')), UI_=lazy(()=>require('./ui/contract')), RC_=lazy(()=>require('./ui/recall')), FE_=lazy(()=>require('./features')), X_=lazy(()=>require('./runtime/excerpt'));

const ON=/^(1|on|true|yes)$/i, OFF=/^(0|off|false|no)$/i, DAY=864e5;
function fromEnv(env){ env=env||{};
  const c={on:ON.test(String(env.AGENT_V2||'')), bridge:ON.test(String(env.AGENT_BRIDGE||'')),
    featOff:String(env.AGENT_FEAT_OFF||'').split(',').map(s=>s.trim()).filter(Boolean), folder:env.AGENT_FOLDER||env.EYES_FOLDER||env.YC_FOLDER_ID||'',
    planner:env.AGENT_PLANNER||'', reader:env.AGENT_READER||'', perHour:+env.AGENT_TURNS_HOUR||30, perDay:+env.AGENT_TURNS_DAY||120,
    perAll:Math.min(+env.AGENT_TURNS_ALL||3000,6000), evHour:+env.AGENT_EV_HOUR||1500,
    /* потолок ₽ в сутки (МСК) на всё ИИ агента (runtime/rubcap.js): от 80 % — самые дешёвые модели, от 100 % — без модели; AGENT_TURNS_ALL — второй предохранитель (≤ 6000) */
    rubDay:+env.AGENT_RUB_DAY>0?+env.AGENT_RUB_DAY:require('./runtime/rubcap').RUB_DAY_DEF, cheapPlanner:env.AGENT_CHEAP_PLANNER||'qwen3.6-35b-a3b', cheapReader:env.AGENT_CHEAP_READER||'aliceai-llm-flash',
    share:shareOf(env.AGENT_SHARE), out:ON.test(String(env.AGENT_OUT||'')), issue:ON.test(String(env.AGENT_ISSUE||'')), errRub:env.AGENT_ERR_RUB!=null&&String(env.AGENT_ERR_RUB).trim()!==''&&+env.AGENT_ERR_RUB>=0?+env.AGENT_ERR_RUB:0.05, ask:ON.test(String(env.AGENT_ASK||'')),
    askModel:ON.test(String(env.AGENT_ASK||''))&&ON.test(String(env.AGENT_ASK_MODEL||'')), askTimeout:+env.AGENT_ASK_TIMEOUT||8000,
    askMem:ON.test(String(env.AGENT_ASK||''))&&ON.test(String(env.AGENT_ASK_MEM||'')),
    askSw:ON.test(String(env.AGENT_ASK||''))?(/^model$/i.test(String(env.AGENT_ASK_SW||'').trim())?'model':/^hybrid$/i.test(String(env.AGENT_ASK_SW||'').trim())?'hybrid':ON.test(String(env.AGENT_ASK_SW||''))?'rules':''):'',
    /* лестница моделей (runtime/chain.js): только её переменные; без AGENT_CHAIN — null, как раньше одна модель на роль */
    chain:ON.test(String(env.AGENT_CHAIN||''))?Object.fromEntries(Object.keys(env).filter(k=>/^AGENT_(CHAIN|PLANNER|READER|PLANNER_CHAIN|READER_CHAIN|PLANNER_MS|READER_MS|TURN_MS|RUB_DAY|RUB_USER|RUB_SOFT|MODEL_FAILS|MODEL_OPEN_MS|GUARD_HOPS|RETRY_MS|PRICES)$/.test(k)).map(k=>[k,String(env[k])])):null};
  c.askNarr=!!c.askSw&&ON.test(String(env.AGENT_ASK_NARR||''));
  /* 'hybrid': понимальщик — модель Яндекса AGENT_UND_MODEL (qwen3.6) при неуверенных правилах (conf < AGENT_UND_CONF, 0.6); тень — доля AGENT_ASK_SHADOW (0.2) */
  if(c.askSw==='hybrid'){ const sh=env.AGENT_ASK_SHADOW==null||env.AGENT_ASK_SHADOW===''?0.2:+env.AGENT_ASK_SHADOW; c.askShadow=sh>=0&&sh<=1?sh:0.2;
    c.undModel=env.AGENT_UND_MODEL||'qwen3.6-35b-a3b'; c.undConf=+env.AGENT_UND_CONF>0&&+env.AGENT_UND_CONF<=1?+env.AGENT_UND_CONF:0.6; }
  c.askMemo=!!c.askSw&&ON.test(String(env.AGENT_ASK_MEMO||''));
  c.cptStrict=ON.test(String(env.AGENT_CPT_STRICT||''));
  c.kfacts=!OFF.test(String(env.AGENT_KFACTS||''));   /* сверка с ядром без модели (rk3/kfacts: факты условия, способы, «проверь мой шаг»); по умолчанию вкл., AGENT_KFACTS=0 — выкл. */   /* порог совпадения понятия (ask/index.js turn0); по умолчанию выкл. — прод бит-в-бит */
  /* AGENT_INTENT (intent/): намерения, диалог, анти-повтор, intent/reply_id/suggest в ответах. '1' — правила; 'model' — плюс модель Яндекса при неуверенных правилах (живой замер) */
  c.learn=!/^(0|off|false|no)$/i.test(String(env.AGENT_LEARN||''));   /* петля обучения (learn/): подобранные параметры ученика и бандит стиля; AGENT_LEARN=off — выкл. */
  c.intent=ON.test(String(env.AGENT_ASK||''))?(/^model$/i.test(String(env.AGENT_INTENT||'').trim())?'model':ON.test(String(env.AGENT_INTENT||''))?'rules':''):'';
  /* AGENT_MIND: живая модель там, где правила живой речи не уверены (ask/live/mind.js); '1' — planner, имя модели — она (Яндекс);
     'haiku' — Claude Haiku через ProxyAPI (runtime/foreign.js: AGENT_FOREIGN=1 и ключ), только при согласии студента на зарубежную модель (профиль, consent.ai); пусто или 0 — выкл. */
  { const m=String(env.AGENT_MIND||'').trim(); c.askMind=!c.intent||!m||/^(0|off|false|no)$/i.test(m)?'':ON.test(m)?'planner':m; c.mindRub=+env.AGENT_MIND_RUB>0?+env.AGENT_MIND_RUB:30; if(c.askMind==='haiku') c.mindGate=require('../llm-gate').envOf(env); }   /* свой потолок ₽ в сутки */
  c.askCache=!!c.askSw&&ON.test(String(env.AGENT_ASK_CACHE||''));
  /* H: Haiku через ProxyAPI — свой флаг агента (FOREIGN_AI не смотрится); ключ — функцией, в JSON конфигурации не попадает */
  c.foreign=c.askSw?require('./runtime/foreign').cfgOf(env):null;
  /* LLM_DOMESTIC=1: порядок сэндвича Яндекс → GigaChat (runtime/gigachat, без ключа — выкл.) → Haiku → правила / шаблон; Haiku — только при FOREIGN_AI=on
     (единый сторож lib/llm-gate.js). Без флага — прежний порядок, GigaChat не участвует */
  c.domestic=!!c.askSw&&require('../llm-gate').domestic(env);
  if(c.domestic&&env.FOREIGN_AI!=='on') c.foreign=null;
  c.giga=c.domestic?require('./runtime/gigachat').cfgOf(env):null;
  if(!c.on) return c;   /* без флага модули агента не грузятся (safety, policy) — холодный старт тот же */
  const SL=SF_().live(env), ex=Date.parse(env.AGENT_EXAM_AT||'');
  return Object.assign(c,{salt:saltOf(env), engage:engageOf(env.AGENT_ENGAGE), nav:ON.test(String(env.AGENT_NAV||'')), help:ON.test(String(env.AGENT_HELP||'')), fp:!OFF.test(String(env.AGENT_FP||'')), examAt:isFinite(ex)?ex:null,
    safety:Object.assign({},SL.flags,{blackbox:1, breaker:OFF.test(String(env.AGENT_BREAKER||''))?0:1}), blocked:SL.blocked,
    hold:env.AGENT_HOLD==null||String(env.AGENT_HOLD).trim()===''?10:Math.max(0,Math.min(50,+env.AGENT_HOLD||0)),
    /* метрики эффекта (effect/): AGENT_TRANSFER — проба «реши сам» раз в неделю; AGENT_TASK_RCT — часть типов задач без Мармелада (по умолчанию оба выкл.) */
    effect:EF_().fromEnv(env)}); }
/* соль псевдонимов (ledger, privacy, blackbox): явная AGENT_HASH_SALT приоритетнее; иначе выводится из секрета YDB_SECRET (он есть у функции
   и у ночного прохода — один и тот же псевдоним везде, забвение находит его); нет ни того, ни другого — undefined (соль по умолчанию в коде).
   При NODE_ENV=production без обеих — громкое предупреждение в журнал (не падаем: иначе ляжет прод), один раз на процесс. */
let saltWarned=false;
function saltOf(env,warn){ env=env||{}; if(env.AGENT_HASH_SALT) return String(env.AGENT_HASH_SALT);
  if(env.YDB_SECRET) return require('crypto').createHmac('sha256',String(env.YDB_SECRET)).update('agent-salt-v1').digest('hex');
  if(env.NODE_ENV==='production'&&!saltWarned){ saltWarned=true; (warn||console.error)('!!! ВНИМАНИЕ: AGENT_HASH_SALT и YDB_SECRET не заданы при NODE_ENV=production — псевдонимы агента считаются с фиксированной солью из кода (открытый репозиторий): их можно сопоставить. Задайте AGENT_HASH_SALT в секретах.'); }
  return undefined; }
/* AGENT_ENGAGE: пусто — флаги по умолчанию (policy/engage.js → FLAGS, по двойнику B18); off — все выкл.; список — ровно эти */
function engageOf(v){ const PE=PE_(), s=String(v==null?'':v).trim();
  if(!s) return PE.flags(); if(OFF.test(s)) return PE.flags(Object.fromEntries(PE.MECH.map(k=>[k,0])));
  const on=s.split(/[,\s]+/).filter(k=>PE.MECH.indexOf(k)>=0); return PE.flags(Object.fromEntries(PE.MECH.map(k=>[k,on.indexOf(k)>=0?1:0]))); }
/* доля выпуска AGENT_SHARE (0–100 %, по умолчанию 100): стабильный жребий по ученику; кто в 10 %, тот и в 50 % */
function shareOf(v){ if(v==null||String(v).trim()==='') return 100; const x=+String(v).replace('%',''); return Number.isFinite(x)?Math.max(0,Math.min(100,x)):0; }
const inShare=(sid,share)=>share==null||share>=100||(share>0&&parseInt(require('crypto').createHash('sha256').update('share|'+sid).digest('hex').slice(0,8),16)/0x100000000*100<share);

/* задача по описанию браузера: пошаговое решение сайта (sites.js: тетрадь, ДЗ — t вида wng68, dng1v7) или тема РК3 (rk3/tutor) */
const cTask=tk=>{ try{ return ST_().isSite(tk&&tk.id)?ST_().taskOf({id:String(tk.id)}):T_().taskOf(tk); }catch(e){ return null; } };
/* шаг разрешён агенту: у задач сайта — только с KC в графе */
const stepGood=(C,k)=>!!C&&C.kind==='topic'&&!!C.q.steps[k]&&(!C.site||ST_().stepOk(C.site.t,k));

/* серверная проверка ответа: число v против ответа задачи ядра (тот же генератор, seed от клиента) → true | false; null — проверки нет */
function verify(x){ if(!x||!/^[a-z0-9]{1,12}$/.test(String(x.t||''))) return null;
  const num=typeof x.v==='number'&&Number.isFinite(x.v), obj=!num&&x.o&&typeof x.o==='object'&&!Array.isArray(x.o);
  if(!num&&!obj) return null;
  let C=null; try{ C=cTask({id:String(x.t), seed:x.seed, hard:x.hard===true}); }catch(e){ return null; }
  if(!C||C.kind!=='topic'||C.site) return null;   /* у задач сайта числа ответа нет — сверки ядром нет */
  /* построение (11 тем без числа): объекты с листа против точной геометрии ядра (rk3/check.js); null — проверить нечем */
  if(obj){ if(Number.isFinite(+C.q.ans)) return null; try{ return require('../rk3/check').build(C.q,x.o); }catch(e){ return null; } }
  if(!Number.isFinite(+C.q.ans)) return null;
  const tol=Number.isFinite(+C.q.tol)&&+C.q.tol>0?+C.q.tol:2, ok=[+C.q.ans].concat((C.q.alt||[]).map(Number)).filter(Number.isFinite);
  return ok.some(a=>Math.abs(x.v-a)<=tol); }

const SID=/^[A-Za-z0-9_.:\/#@-]{1,100}$/, EV_KINDS=['res','osr','pred','expl','gs'], SHORT=/^[A-Za-z0-9_.-]{1,40}$/;

/* один экземпляр рантайма на процесс функции: политика, ученик и память опыта — в общем хранилище */
function agent(deps){ const {store,now,cfg}=deps, a=cfg||{}, KG=KG_(), LR=LR_(), M=M_(), RT=RT_();
  const learner=LR.create(Object.assign({store, now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf},deps.learnParams?{params:deps.learnParams}:{}));   /* learn/tune.js: принятые ночью параметры */
  const styler=a.learn!==false&&a.ask&&a.intent?require('./learn/style').create({store, now}):null;
  const env={AGENT_FOLDER:a.folder, AGENT_PLANNER:a.planner, AGENT_READER:a.reader}; if(a.salt) env.AGENT_HASH_SALT=a.salt;
  const models=deps.models||M.yandex(env,{token:deps.iamToken||(()=>'')});
  /* поведение (события шторки, признаки) — по ученику только при согласии моста (scope behavior); без него — память процесса */
  const features=FE_().create({store, now, off:a.featOff, consent:sid=>BR_().consented(store,sid)});
  /* лестница: ступени — модели Яндекса по именам (models.mk); у заглушек (deps.models) — их mk, если есть */
  const chain=a.chain&&(deps.chain||(models.mk?require('./runtime/chain').create({env:a.chain, mk:models.mk, store, now}):null))||null;
  const mkRt=(ms,ch)=>RT.create({env:Object.assign({AGENT_V2:'1'},env), models:ms, chain:ch, learner, now, experience:{store}, policy:{store, now}, features, blackbox:deps.blackbox||undefined});
  const rt=mkRt(models,chain);
  /* ведение и вовлечение (coach/) — только если включена хоть одна механика или навигатор */
  const E=a.engage||{}, coach=a.nav||Object.keys(E).some(k=>E[k])?CO_().create({learner, kg:KG, store, norm:require('./coach/engage').createNorm({store, salt:a.salt})}):null;
  /* вопрос студента — вход мозга (ask/, AGENT_ASK): читатель + умный поиск M1 + планировщик; лестница и сверка — тот же рантайм, без модели */
  /* AGENT_ASK_MODEL (T4): объяснение формулирует модель рантайма (тот же доступ к Yandex AI Studio) только по фрагментам темы базы; кэш выученного — ag_ix */
  const model=a.ask&&a.askModel?require('./ask/model').create({models, store, now, timeout:a.askTimeout}):null;
  /* AGENT_ASK_MEM (T5): персонализация по модели ученика; сигналы вопросов (структура, без текста) — только при согласии моста */
  /* AGENT_ASK_SW (S1): сэндвич «как построить X и почему» — '1' ВХОД правилами + M1, 'model' — понимальщик на модели рантайма (reader), при ошибке — правила */
  /* AGENT_ASK_NARR (S2, вдобавок к AGENT_ASK_SW): ответ формулирует модель-рассказчик (planner рантайма) только по фактам СЕРЕДИНЫ; провал фильтров — шаблон */
  /* AGENT_FOREIGN (H): Haiku через ProxyAPI — первая ступень понимальщика и рассказчика; deps.foreign — фейк (тесты, замер), deps.pxHttp — фейковый ProxyAPI */
  const mem=a.ask&&a.askMem?require('./ask/memory').create({store, learner, kg:KG, now, consent:sid=>BR_().consented(store,sid)}):null;
  const fc=a.ask&&a.askSw&&a.foreign?(deps.foreign||require('./runtime/foreign').create(a.foreign,{http:deps.pxHttp})):null;
  /* согласие моста проверяется всегда (единый сторож lib/llm-gate.js); AGENT_FOREIGN_CONSENT больше ничего не выключает */
  const foreign=fc?{call:fc, timeout:a.foreign.timeout||6000, roles:a.foreign.roles||{und:false, narr:true}, consent:deps.foreignConsent||(sid=>BR_().consented(store,sid))}:null;
  const giga=a.ask&&a.askSw&&a.domestic&&a.giga?(deps.gigachat||require('./runtime/gigachat').create(a.giga,{http:deps.gigaHttp})):null;
  /* hybrid: понимальщик — своя модель (AGENT_UND_MODEL через mk), рассказчик — planner; sh — доля тени (на уровне cheap — 0: тень отключается первой) */
  const undOf=ms=>a.askSw==='hybrid'&&ms.mk&&!ms.cheap?Object.assign({},ms,{reader:ms.mk(a.undModel||'qwen3.6-35b-a3b')}):ms;
  const mkSw=(ms,fg,narr,sh)=>a.ask&&a.askSw?require('./ask/sw').create({mode:a.askSw, models:undOf(ms), timeout:a.askTimeout, narr:narr?{models:ms}:null, cache:a.askCache?{store, now}:null, foreign:fg, domestic:!!a.domestic, giga,
    und:{conf:a.undConf, shadow:sh||0, onShadow:deps.onShadow, rnd:deps.shadowRnd}}):null;
  const sw=mkSw(models,foreign,a.askNarr,a.askShadow);
  /* AGENT_ASK_MEMO (S4, вдобавок к AGENT_ASK_SW): память диалога — контекст прошлого хода (структура, TTL 15 мин) во ВХОД сэндвича */
  /* AGENT_INTENT: одна память диалога на процесс; модель Яндекса (reader) — только при 'model'; зарубежные модели сюда не ходят */
  const mkIn=ms=>a.ask&&a.intent?(()=>{ const I=require('./intent'); return I.create({styler, now, rnd:a.intentSeed!=null?I.seeded(a.intentSeed):undefined, model:a.intent==='model'&&ms&&ms.reader?I.E.fromReader(ms.reader,{timeout:a.askTimeout}):null}); })():null;
  /* только на обычном уровне трат: на 'cheap' и 'off' ms не передаётся — отвечают правила */
  /* haiku: реплика студента уходит за рубеж — правило то же, что у наставника кабинета (llm-gate, путь 'tutor': FOREIGN_AI=on и consent.ai; при LLM_BRIDGE_CONSENT=1 — ещё и мост):
     согласие моста говорит только о поведении на сайте, про текст вопроса и зарубежную модель — согласие в профиле. Нет согласия или ключа — отвечают правила, модель Яндекса вместо Haiku не зовётся */
  const GT=()=>require('../llm-gate'), mindOk=async x=>GT().foreignAllowed({env:a.mindGate, path:'tutor', consent:{path:x.aiOk===true, bridge:GT().bridgeNeeded(a.mindGate)?await GT().bridge(store,x.sid):false}});
  const mkMind=ms=>{ if(!a.askMind||!ms) return null; const hk=a.askMind==='haiku', call=hk?fc:a.askMind==='planner'?ms.planner:ms.mk?ms.mk(a.askMind):null; return call?require('./ask/live/mind').create({call, timeout:hk?a.foreign.timeout||6000:a.askTimeout, allow:hk?mindOk:null, lost:hk?0.1:0, cap:require('./runtime/rubcap').create({store, now, cap:a.mindRub||30, key:'agrubmind'})}):null; };
  /* наставник-модель (ask/lead.js): только Haiku и то же согласие, свой счёт внутри потолка AGENT_MIND_RUB */
  const mkLead=()=>a.askMind==='haiku'&&fc?require('./ask/lead').create({call:fc, allow:mindOk, store, now, timeout:Math.max(8000,a.foreign.timeout||0), budget:12000, lost:0.1, keepOk:sid=>BR_().consented(store,sid), cap:require('./runtime/rubcap').create({store, now, cap:a.mindRub||30, key:'agrubmind'})}):null;
  const mkAsk=(r,md,s,ms)=>a.ask?ASK_().create({rt:r, learner, features, store, now, salt:a.salt, model:md, mem, sw:s, memo:!!(s&&a.askMemo), cptStrict:!!a.cptStrict, kfacts:a.kfacts!==false, intent:INX||(INX=mkIn(ms)), mind:mkMind(ms), lead:mkLead()}):null;
  let INX=null;
  const ask=mkAsk(rt,model,sw,models);
  /* потолок ₽ (rubcap): уровни 'cheap' и 'off' — свои рантайм/сэндвич/вопрос; ученик, признаки, ведение — общие. Строятся при первом обращении */
  const T={normal:{rt, ask, model, sw}};
  const tier=m=>{ if(T[m]) return T[m];
    if(m==='cheap'){ /* самые дешёвые модели Яндекса на обе роли; без Haiku и без лестницы; у заглушек без mk — те же функции */
      const ms=models.mk?{reader:models.mk(a.cheapReader||'aliceai-llm-flash'), planner:models.mk(a.cheapPlanner||'qwen3.6-35b-a3b'), mk:models.mk, cheap:true}:models;
      const r=mkRt(ms,null), md=a.ask&&a.askModel?require('./ask/model').create({models:ms, store, now, timeout:a.askTimeout}):null, s=mkSw(ms,null,a.askNarr,0);
      return T.cheap={rt:r, ask:mkAsk(r,md,s), model:md, sw:s}; }
    /* 'off': ни одной модели — правила читателя, шаблоны ответа, правила ВХОДА сэндвича */
    const r=mkRt({},null), s=a.ask&&a.askSw?require('./ask/sw').create({mode:'rules', models:{}, timeout:a.askTimeout, narr:null, cache:null, foreign:null}):null;
    return T.off={rt:r, ask:mkAsk(r,null,s), model:null, sw:s}; };
  return {rt, learner, features, coach, ask, model, mem, sw, tier, chain}; }

/* позиция шторки → задача ядра и шаг графа (или null) */
function stepOf(t,seed,k){ try{ const C=cTask({id:t, seed, k, mode:'try'}); if(!stepGood(C,k)) return null;
  const F=X_().facts(C,k); return {C, ref:F.ref, kcs:F.kcs.map(n=>n.id)}; }catch(e){ return null; } }

/* одна строка lab-формата → событие ученика (или null) */
/* cid исхода — хеш содержимого (ученик, вид, задача, вариант, шаг, ответ, q — необязательный номер попытки от браузера): без серверного времени,
   повтор той же пачки (ретрай сети, двойная отправка) даёт тот же cid и не задваивается; новая попытка с тем же ответом — со своим q */
function cidOf(x,sid){ let j; try{ j=JSON.stringify([sid,x.e,x.t,x.sec,x.id,x.seed,x.hard===true,x.k,x.v,x.o,x.ok===true,x.h,x.a===true,typeof x.q==='string'?x.q.slice(0,24):'']); }catch(e){ j=String(Math.random()); }
  return require('crypto').createHash('sha256').update(j).digest('hex').slice(0,24); }
/* opt.issued === false (строгий режим AGENT_ISSUE): вариант сервером не выдан — число не сверяется, исход только по флагу браузера */
function evOf(x,sid,t,seq,opt){ if(!x||typeof x!=='object'||EV_KINDS.indexOf(x.e)<0) return null;
  /* ответ с числом — сверяет сервер (ok браузера не читается); иначе — флаг браузера (prov browser-kernel) */
  const sv=(x.e==='res'||x.e==='osr')&&!(opt&&opt.issued===false)?verify(x):null;
  if(sv==null&&typeof x.ok!=='boolean') return null;
  if(ST_().isSite(x.t)&&!ST_().taskOf({id:String(x.t)})) return null;   /* задача сайта вне графа — события не пишем */
  const row={e:x.e, ok:sv==null?x.ok:sv, ts:t, lid:'agent'};
  if(x.e==='gs'){ if(!SHORT.test(String(x.sec||''))||!SHORT.test(String(x.id||''))) return null; row.sec=String(x.sec); row.id=String(x.id); }
  else { if(!/^[a-z0-9]{1,12}$/.test(String(x.t||''))) return null; row.t=String(x.t); row.id='0'; }
  if(x.k!=null){ if(!(Number.isInteger(x.k)&&x.k>=0&&x.k<=30)) return null; row.k=x.k; }
  if(x.e==='res'){ row.h=Number.isInteger(x.h)?Math.max(0,Math.min(3,x.h)):0; row.src=x.src===0?0:1; }
  if(x.e==='expl'&&x.a) row.a=1;
  if(x.e==='pred'||x.e==='expl'){ if(row.k==null) return null; }
  const e=LR_().migrate.fromLab(row,{trust:sv==null?'browser':'kernel', sid, cid:(sv==null?'ag:':'sv:')+cidOf(x,sid)+':'});
  /* уверенность до проверки (1 гадаю, 2 думаю, 3 уверен) — для калибровки и гиперкоррекции; только у исхода */
  if(e&&e.ok!=null&&Number.isInteger(x.c)&&x.c>=1&&x.c<=3) e.conf=x.c;
  return e; }

function register(R,A,deps){ const a=deps.cfg||{}; if(!a.on) return null; const ASKON=!!a.ask, cfgHelp=!!a.help;
  const {fail,body,json,limit,now,log}=deps, EVH=a.evHour||1500; let inst=null;
  const EFF=a.effect||{}, inRk=async sid=>{ if(typeof deps.rk!=='function') return false; try{ return !!(await deps.rk(sid)); }catch(e){ return false; } }, rkNow=async sid=>!!EFF.taskRct&&await inRk(sid);
  /* метрики эффекта после приёма исходов: проба «реши сам» закрывается первой сверкой её варианта; в режиме РК — исход в 'efk|' (РКИ по задаче); устройство недели */
  async function effAfter(req,sid,pairs){ const t=now(); try{ await EF_().mark(deps.store,sid,t,{ua:req&&req.headers&&req.headers['user-agent']});
      if(EFF.transfer&&pairs.length) await EF_().outcome(deps.store,sid,pairs,t);
      if(pairs.length&&await rkNow(sid)) await EF_().rk(deps.store,sid,pairs.map(p=>p.e),t); }catch(e){} }
  /* квота строк за час (не запросов): одна запись счётчика на запрос, сколько бы строк в нём ни было */
  async function quota(bucket,sid,n,max,win){ if(!(n>0)||!deps.store||typeof deps.store.incr!=='function') return; const t=now(), w=Math.floor(t/1000/win);
    const c=await deps.store.incr('ratelimit',bucket+':'+sid+':'+w,'n',n,{exp:(w+1)*win*1000});
    if(c>max) fail(429,'Слишком много событий. Подождите немного.',{retry:Math.ceil(((w+1)*win*1000-t)/1000)}); }
  /* одинаковые строки исхода в одной пачке — одна строка */
  const uniq=ev=>{ const seen=new Set(); return ev.filter(x=>{ if(!x||typeof x!=='object'||typeof x.e!=='string'||/^ag_/.test(x.e)) return true;
    let k; try{ k=JSON.stringify([x.e,x.t,x.seed,x.hard,x.k,x.v,x.o,x.ok,x.h,x.sec,x.id,x.a,x.q]); }catch(e){ return false; } if(seen.has(k)) return false; seen.add(k); return true; }); };
  /* выдача варианта (AGENT_ISSUE): сервер запоминает, какой вариант (t, seed, hard) он показал ученику и когда (ratelimit, TTL 2 суток); «проверено ядром» — только по выданному.
     Выдают: браузер при показе задачи (POST /api/agent/iss), /turn и at в /ev. Не более 300 разных вариантов в сутки на ученика. */
  const issId=(sid,t,seed,hard)=>'agiss|'+sid+'|'+t+'|'+seed+(hard?'h':'');
  const issOk=x=>x&&/^[a-z0-9]{1,12}$/.test(String(x.t||''))&&Number.isInteger(x.seed)&&x.seed>=1&&x.seed<=99999;
  async function issue(sid,x,strict){ if(!issOk(x)||!deps.store||typeof deps.store.incr!=='function') return null; const hard=x.hard===true, id=issId(sid,x.t,x.seed,hard), t=now();
    const have=await deps.store.get('ratelimit',id); if(have) return have;
    const n=await deps.store.incr('ratelimit','agissn|'+sid+'|'+CAP.dayMsk(t),'n',1,{exp:t+2*DAY});
    if(n>300){ if(strict) fail(429,'Слишком много задач. Подождите немного.',{retry:600}); return null; }
    const it={id, n:require('crypto').randomBytes(6).toString('hex'), at:t, exp:t+2*DAY}; await deps.store.put('ratelimit',it,{ifNotExists:true}); return it; }
  const a_issue=true;
  const touch=async(sid,x)=>{ try{ await issue(sid,x,false); }catch(e){} };
  const issuedOf=async(sid,x)=>{ if(!a.issue) return undefined; if(!x||(x.e!=='res'&&x.e!=='osr')||!issOk(x)) return undefined; try{ return !!(await deps.store.get('ratelimit',issId(sid,x.t,x.seed,x.hard===true))); }catch(e){ return undefined; } };
  /* идемпотентность: один cid ученика — одна запись журнала (ratelimit, TTL 14 суток); false — уже было */
  const claimCid=async(sid,e,x)=>{ if(!e||!e.check_id||!deps.store||!(x&&typeof x.q==='string'&&x.q)) return true;   /* без номера попытки q (старый браузер) повтор неотличим от новой попытки — не склеиваем */ try{ return await deps.store.put('ratelimit',{id:'agcid|'+sid+'|'+e.check_id, exp:now()+14*DAY},{ifNotExists:true}); }catch(err){ return true; } };
  const dropCid=async(sid,e)=>{ try{ await deps.store.del('ratelimit','agcid|'+sid+'|'+e.check_id); }catch(err){} };
  const SA=a.safety||{}; let bb=null; const BB=()=>SA.blackbox?bb||(bb=SF_().blackbox.create({store:deps.store, now, salt:a.salt})):null;
  /* тень понимальщика (hybrid): ₽ — в общий потолок; в журнал и ag_ix (shd|ДЕНЬ) — только структура правил и модели, без текста и без ученика */
  async function onShadow(z){ try{ await cap.charge(z.rub); const t=now(), same=!!(z.m&&z.m.intent===z.r.intent&&z.m.step===z.r.step&&z.m.parts.join()===z.r.parts.join());
      const row={r:z.r, m:z.m, rub:+(+z.rub||0).toFixed(4), err:z.err||undefined, same}; (log.info||log.log).call(log,'agent.shadow '+JSON.stringify(row));
      await deps.store.put('ag_ix',Object.assign({h:'shd|'+new Date(t).toISOString().slice(0,10).replace(/-/g,''), r:t.toString(36)+'.'+tinst+'.'+(++tseq), t},row)); }catch(e){} }
  /* learn/tune.js: принятые ночью параметры модели ученика; проверка не чаще раза в 10 мин, смена версии — новый экземпляр (отпечаток снимков меняется сам) */
  let tuned=null, tunedV=0, instV=0, tunedAt=-Infinity;
  const chkTuned=()=>{ const t=now(); if(a.learn===false||t-tunedAt<6e5) return; tunedAt=t;
    require('./learn/tune').load(deps.store).then(x=>{ const v=x?x.v:0; tuned=x?x.params:null; tunedV=v; if(inst&&v!==instV) inst=null; }).catch(()=>{}); };
  const get=()=>{ chkTuned(); if(!inst){ instV=tunedV; inst=agent(Object.assign({},deps,{blackbox:BB(), onShadow, learnParams:tuned})); } return inst; };
  /* потолок ₽ в сутки по Москве на всё ИИ агента (AGENT_RUB_DAY, по умолчанию rubcap.RUB_DAY_DEF = 700) */
  const CAP=require('./runtime/rubcap'), cap=CAP.create({store:deps.store, now, cap:a.rubDay||700});
  /* уровень = худший из потолка ₽ (rubcap) и бюджета лестницы (AGENT_RUB_DAY / AGENT_RUB_USER, chain.acct): вопросы студента идут мимо ступеней, но не мимо этих правил */
  const ORD={normal:0, cheap:1, off:2};
  const tierOf=async sid=>{ let m='normal'; try{ m=await cap.mode(); }catch(e){}
    const ch=get().chain; if(ch&&ch.acct&&sid){ try{ const c=await ch.acct.mode(sid); if(ORD[c]>ORD[m]) m=c; }catch(e){} }
    return {m, G:get().tier(m)}; };
  /* выключатель вреда: плечо ученика — 'ctl' (вне доли), 'hold' (holdout в доле или выключатель сработал), 'on' */
  let K=null, kAt=-Infinity; const brk=()=>K||(K=SF_().breaker.create({store:deps.store, now, blackbox:BB(), P:{hold:(a.hold==null?10:a.hold)/100}}));
  async function armOf(sid){ if(!inShare(sid,a.share)) return 'ctl'; if(!SA.breaker) return 'on';
    const t=now(); if(t-kAt>6e4){ await brk().on(ARM); kAt=t; } return brk().arm(ARM,sid); }
  /* сводка ходов за день для tools/agent/canary-report.js: одна строка на ход — стоимость, время, утечки, ошибка; без ученика, текста и решения */
  let tseq=0; const tinst=require('crypto').randomBytes(3).toString('hex');   /* без Math.random: не сдвигает поток случайных чисел политики */
  async function tday(x){ const t=now(); try{ await deps.store.put('ag_ix',Object.assign({h:'tday|'+new Date(t).toISOString().slice(0,10).replace(/-/g,''), r:t.toString(36)+'.'+tinst+'.'+(++tseq), t},x)); }catch(e){} }
  /* вне доли выпуска и в контроле — как неизвестный адрес (тот же ответ, что без флага) */
  /* ход упал: модель могла быть вызвана и оплачена, а трасса потеряна — в потолок ₽ и сводку дня идёт оценка (AGENT_ERR_RUB, по умолчанию 0,05 ₽) */
  const failCost=async()=>{ const e=a.errRub>=0?a.errRub:0.05; try{ await cap.charge(e); }catch(x){} await tday({err:1, rub:+e.toFixed(4)}); };
  const gate=async sid=>{ if(await armOf(sid)!=='on') fail(404,'Нет такого запроса.'); };
  A['POST /api/agent/iss']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    await limit('agiss',sid,600,3600); const b=body(req)||{}; if(!issOk(b)) fail(400,'Нужны t и seed.');
    const it=await issue(sid,b,true); return json(200,{ok:true, at:it&&it.at||null}); };
  A['POST /api/agent/turn']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); await gate(sid);
    await limit('agt',sid,a.perHour||30,3600); await limit('agtd',sid,a.perDay||120,86400); await limit('agta','all',a.perAll||3000,86400);
    const b=body(req)||{}, text0=typeof b.text==='string'?b.text.trim():'';
    /* без текста можно только нажатием кнопки приёма (act) или строки-предложения (offer): текстом хода станет подпись кнопки */
    /* AGENT_ASK: кнопка уточнения — тема базы ядра (topic) без текста */
    const topic=a.ask&&typeof b.topic==='string'&&(/^clr:[1-3]$/.test(b.topic)||SM_().has(b.topic))?b.topic:null;   /* clr:N — вариант переспроса (ask/live/clarify.js) */
    if(a.ask&&b.topic!=null&&!topic) fail(400,'Нет такой темы.');
    /* AGENT_ASK_SW: sel — подпись объекта, выделенного на чертеже («эта линия»); pick — кнопка уточнения сэндвича {step, parts} без текста */
    const sw=a.ask&&a.askSw, sel=sw&&typeof b.sel==='string'&&b.sel.length<=12?b.sel:null;
    const pick=sw&&b.pick&&typeof b.pick==='object'&&!Array.isArray(b.pick)&&Number.isInteger(b.pick.step)?{step:b.pick.step, parts:Array.isArray(b.pick.parts)?b.pick.parts.slice(0,3):[]}:null;
    if(sw&&b.pick!=null&&!pick) fail(400,'Нет такого шага.');
    if((!text0&&b.act==null&&b.offer==null&&!topic&&!pick)||text0.length>1500) fail(400,'Нужен вопрос (до 1500 знаков).');
    const tk=b.task&&typeof b.task==='object'?b.task:null, C=tk&&!tk.ticket&&!tk.rk2?cTask(tk):null;
    if(!C||C.kind!=='topic') fail(400,'Не нашёл задачу — обнови страницу.');
    const k=b.k==null?0:b.k; if(!(Number.isInteger(k)&&k>=0&&C.q.steps[k]&&(ASKON||stepGood(C,k)))) fail(400,'Нет такого шага.');   /* вопрос по шагу без KC (ДЗ 2, куб, шаг 9) — отвечаем; события KC для него не пишутся */
    /* РКИ по задаче (AGENT_TASK_RCT): тип задачи по стабильному жребию (ученик, тип) — без Мармелада; режим РК преподавателя закрывает ход раньше (обёртка lib/app.js) */
    if(EFF.taskRct&&EFI_().taskArm(sid,EFI_().taskTypeOfId(tk.id),EFF.taskRct)==='off') return json(200,{text:EF_().REST, rung:null, action:'rest', decision_id:null, ui:{rest:1}});
    const mode=b.mode==='watch'?'watch':'try'; await touch(sid,{t:tk.id, seed:tk.seed, hard:tk.hard===true});
    const U=UI_(), act=typeof b.act==='string'&&U.LABELS[b.act]?b.act:null;
    if(b.act!=null&&!act) fail(400,'Нет такого приёма.');
    /* AGENT_ASK: свободный вопрос (не кнопка приёма и не строка-предложение) — через читатель вопроса и планировщик (ask/) */
    if(pick&&!C.q.steps[pick.step]) fail(400,'Нет такого шага.');
    if(a.ask&&(text0||topic||pick)&&!act&&b.offer==null){ let o;
      /* T6: where — страница сайта (#/ng4 …): контекст ДЗ для умного поиска; только адрес вида #/…, без текста */
      const where=typeof b.where==='string'&&/^#\/[a-z0-9\/_-]{0,40}$/i.test(b.where)?b.where:'';
      const B=await tierOf(sid);
      if(B.G.styler) await B.G.styler.refresh().catch(()=>{});
      try{ o=await B.G.ask.turn(Object.assign({C,k,mode,text:text0,topic,sid,where,attempted:b.attempted===true,aiOk:!!(S.user.consent&&S.user.consent.ai===true), lead:S.user.role==='admin', hist:Array.isArray(b.hist)?b.hist:null},sw?{sel,pick}:{})); }
      catch(e){ log.error('agent.ask',String(e&&e.message||e).slice(0,160)); await failCost(); fail(503,'Мармелад сейчас недоступен, попробуй ещё раз.'); }
      const q=o.trace.ask; if(text0) await EF_().mark(deps.store,sid,now(),{ask:true, give:!!(q&&q.intent==='give'), ua:req.headers&&req.headers['user-agent']}).catch(()=>{});
      const sc=o.trace.sw&&o.trace.sw.cache, who=a.foreign&&o.trace.sw&&o.trace.sw.who, rubA=CAP.rubOf(o.trace); await cap.charge(rubA); { const ch=get().chain; if(ch&&ch.acct) await ch.acct.charge(sid,rubA); }
      /* S5: попадания / промахи кэша (только числа) и ₽ моделей сэндвича — в сводку канарейки; H: ответила ли Haiku (вход / выход), провалы ступени Haiku */
      await tday(Object.assign({ask:1, rub:+rubA.toFixed(4), leaks:(o.trace.leaks||[]).length},B.m!=='normal'?{cap:B.m}:{},sc?{nh:sc.n==='hit'?1:0, nm:sc.n==='miss'?1:0, uh:sc.u==='hit'?1:0, um:sc.u==='miss'?1:0}:{},
        who?{hu:who.u==='haiku'?1:0, hn:who.n==='haiku'?1:0, hf:who.f.filter(x=>/^h:/.test(x)).length}:{},o.trace.mind?{mo:o.trace.mind.ok?1:0, mf:o.trace.mind.ok?0:1}:{}));   /* mo / mf — живая модель (AGENT_MIND) ответила / остался ответ правил */
      try{ (log.info||log.log).call(log,'agent.ask '+JSON.stringify(Object.assign({decision_id:o.decision_id, intent:q.intent, do:q.do, decision:q.decision, conf:q.conf, action:o.action, rung:o.rung, leaks:(o.trace.leaks||[]).length},
        o.trace.sw&&o.trace.sw.who?{by:o.trace.sw.who}:{},o.trace.mind?{mind:o.trace.mind}:{},o.trace.lead?{lead:o.trace.lead}:{}))); }catch(e){}
      let ui=o.ui; if(get().coach){ try{ ui=await extras(sid,C,k,ui); }catch(e){ log.error('agent.engage',String(e&&e.message||e).slice(0,160)); } }
      if(B.G.styler&&o.style!=null&&o.reply_id) B.G.styler.attach(o.reply_id,o.decision_id);   /* связь стиля с решением агента: награда r — «решил следующий шаг без подсказки» */
      return json(200,Object.assign({text:o.text, rung:o.rung, action:o.action, decision_id:o.decision_id, ui},o.reply_id?Object.assign({intent:o.intent, reply_id:o.reply_id, suggest:o.suggest},o.style!=null?{style:o.style}:{}):{})); }
    const text=text0||(act?U.LABELS[act]:b.offer&&U.MOMENTS.includes(b.offer)?U.OFFER_TEXT[b.offer]:'');
    if(!text) fail(400,'Нужен вопрос (до 1500 знаков).');
    const B=await tierOf(sid);
    let out; try{ out=await B.G.rt.turn(Object.assign({C,k,mode,text,sid,attempted:b.attempted===true,act},B.m==='off'?{noModel:true}:{})); }
    catch(e){ log.error('agent.turn',String(e&&e.message||e).slice(0,160)); await failCost(); fail(503,'Мармелад сейчас недоступен, попробуй ещё раз.'); }
    const tr=out.trace, d=tr.decision; await cap.charge(+tr.rub||0);
    await tday(Object.assign({rub:+tr.rub||0, ms:tr.ms|0, leaks:(tr.leaks||[]).length, rej:tr.rejected?1:0, rd:tr.reader&&tr.reader.valid===false?1:0},
      /* лестница: какая ступень ответила по ролям и почему ушли с предыдущих (без модели — только номера и коды) */
      tr.ladder?{lad:tr.ladder.map(l=>({role:l.role, rung:l.rung, skip:l.skip}))}:{}, B.m!=='normal'?{cap:B.m}:{}));
    /* журнал: решение и маршрут — без реплики, без ответа, без аккаунта */
    try{ (log.info||log.log).call(log,'agent.turn '+JSON.stringify({decision_id:d.decision_id,action:d.action,rung:d.rung,style:d.style,route:tr.route,used:tr.used,ms:tr.ms,rub:tr.rub,rejected:tr.rejected,leaks:(tr.leaks||[]).length,rules:(tr.rules||[]).length,reader:tr.reader&&tr.reader.valid,lad:tr.ladder?tr.ladder.map(l=>l.role[0]+l.rung).join(','):undefined,budget:tr.budget||undefined,cap:B.m!=='normal'?B.m:undefined,suspect:!!tr.suspect,accounts:tr.variant&&tr.variant.accounts,oracle_blocked:tr.oracle_blocked||undefined})); }catch(e){}
    let ui=out.ui; if(get().coach){ try{ ui=await extras(sid,C,k,ui); }catch(e){ log.error('agent.engage',String(e&&e.message||e).slice(0,160)); } }
    return json(200,{text:out.text, rung:d.rung, action:d.action, decision_id:d.decision_id, ui}); };

  A['POST /api/agent/ask']=A['POST /api/agent/turn'];   /* то же имя, что ждёт интерфейс (Marmelad.ask): один обработчик */

  /* ui.engage (streak, recap раз в неделю, norm) и ui.route (навигатор, AGENT_NAV) — механики coach/ с флагами по умолчанию по двойнику */
  async function extras(sid,C,k,ui){ const G=get(), co=G.coach, E=a.engage||{}, t=now(), U=UI_(), e={flags:E}; ui=Object.assign({},ui);
    if(E.streak) e.streak=await co.streak(sid,{now:t});
    if(E.recap){ const w=require('./coach/engage').isoWeek(t), h={h:'rcp|'+sid, r:'0'}, last=await deps.store.get('ag_ix',h);
      if(!last||last.w!==w){ const r=await co.recap(sid,{from:t-7*DAY, to:t}); if(r.lines.length){ e.recap=r; await deps.store.put('ag_ix',Object.assign(h,{w, t})); } } }
    if(E.norm){ const ref=C.site?ST_().stepRef(C.site.t,k):'rk3:'+C.id+':'+k, ev=(await G.learner.events(sid,null,null,{since:t-DAY})).filter(x=>x.prov==='kernel'&&x.err&&x.ok===0&&(x.ref===ref||x.ref===(C.site?ST_().ansRef(C.site.t):'rk3:'+C.id+':ans')));
      const last=ev[ev.length-1]; if(last) e.norm=await co.norm.line({kc:last.kc, err:last.err}); }
    ui.engage=U.engage(e);
    if(a.nav){ const r=await co.route(sid,{exam_at:a.examAt&&a.examAt>t?a.examAt:t+14*DAY, now:t}); ui.route=U.route(r); }
    return ui; }
  /* вызов (boss) — после честного успеха, проверенного сервером; маска: не новичку, не при уходе/усталости; warn (со штампом) — тоже маска */
  async function bossAfter(sid,recorded){ const G=get(), E=a.engage||{}; if(!G.coach||!E.boss||!recorded.some(e=>e.prov==='kernel'&&e.ok===1&&!(e.assist|0))) return null;
    const t=now(); if(SA.warn){ const w=SF_().warn.score({ev:await G.learner.events(sid,null,null,{since:t-21*DAY}), now:t, exam_at:a.examAt||t+14*DAY}); if(w&&w.mask&&w.mask.boss) return null; }
    const b=await G.coach.boss(sid,{now:t}); return b&&b.ref?UI_().engage({flags:E, boss:b}):null; }

  /* AGENT_ASK_MODEL: 👍/👎 ответу модели по decision_id (ui.ask.rate) — в кэш выученного; голос — псевдоним ученика, текста нет */
  if(ASKON&&a.askModel) A['POST /api/agent/rate']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); await gate(sid);
    await limit('agrt',sid,120,3600); const b=body(req)||{};
    if(!/^[A-Za-z0-9|._-]{1,64}$/.test(String(b.decision_id||''))||typeof b.good!=='boolean') fail(400,'Нужны decision_id и good.');
    const r=await get().model.rate(String(b.decision_id),b.good,require('./runtime/ledger').alias(sid,a.salt)); if(!r) fail(404,'Нет такого ответа.');
    /* T5: 👍/👎 — сигнал по KC в память ученика (только при согласии; ask/memory.rate) */
    if(get().mem){ try{ await get().mem.rate(sid,String(b.decision_id),b.good); }catch(e){} }
    return json(200,{ok:true}); };

  /* AGENT_HELP: помощь в точке затруднения и память студента (help.js); исход после подсказки — с её глубиной */
  const HP=cfgHelp?HP_().register(A,{get,gate,fail,body,json,limit,now,SID,store:deps.store,touch}):null;
  const withHelp=async(sid,x)=>{ const r=await HP.helped(sid,x); return r>(Number.isInteger(x&&x.h)?x.h:0)?Object.assign({},x,{h:r}):x; };
  const ansOf=C=>C.site?ST_().ansRef(C.site.t):'rk3:'+C.id+':ans';

  A['POST /api/agent/ev']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); await gate(sid);
    await limit('agev',sid,240,3600);
    const b=body(req)||{}, ev=Array.isArray(b.ev)?uniq(b.ev.slice(0,50)):null; if(!ev) fail(400,'Нет событий.');
    await quota('agevn',sid,ev.length,EVH,3600);
    const t=now(), G=get(), L=G.learner, U=UI_(), steps=new Map(), rec=[], pairs=[]; let n=0;
    if(a_issue&&b.at&&typeof b.at==='object') await touch(sid,{t:b.at.t, seed:b.at.seed, hard:b.at.hard===true});
    const at=(v)=>{ const key=v.t+':'+v.seed+':'+v.k; if(!steps.has(key)) steps.set(key,stepOf(v.t,v.seed,v.k)); return steps.get(key); };
    for(const [i,x] of ev.entries()){
      if(x&&typeof x.e==='string'&&/^ag_/.test(x.e)){ const v=x.e==='ag_ask'?(ASKON?ASK_().cleanEv(x):null):U.clean(x); if(!v) continue; const Q=at(v);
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
      let e=evOf(HP?await withHelp(sid,x):x,sid,t,i,{issued:await issuedOf(sid,x)}); if(!e) continue; if(!await claimCid(sid,e,x)) continue;
      if(HP) e=HP_().selfOk(e,cidOf(x,sid));
      try{ await L.record(e); n++; rec.push(e); pairs.push({x,e}); await normRec(sid,e); }catch(err){ await dropCid(sid,e); /* событие вне контракта графа — пропуск */ } }
    await effAfter(req,sid,pairs);
    const eg=await bossAfter(sid,rec).catch(()=>null);
    /* где студент сейчас — выйти ли агенту с предложением (4 момента) или молчать */
    const a=b.at&&typeof b.at==='object'?U.clean({e:'ag_step', t:b.at.t, seed:b.at.seed, k:b.at.k, from:b.at.k}):null;
    const withEg=r=>eg?Object.assign(r,{ui:Object.assign({},r.ui||U.say(null),{engage:eg})}):r;
    if(!a) return json(200,withEg({ok:true, n}));
    const Q=at(a), pos=a.t+':'+a.seed+':'+a.k;
    if(!Q) return json(200,withEg({ok:true, n, ui:U.say(null)}));
    const {F,ui}=await G.features.of(sid,{pos, ref:Q.ref, kcs:Q.kcs, ans:a.k===Q.C.q.steps.length-1?ansOf(Q.C):null},await L.events(sid,null,null,{since:t-FE_().DEF.win.ttl}));
    const of=FE_().offer(F,{sid, pos, ui, now:t, state:U.STATES.includes(b.at.state)?b.at.state:'closed', help:!!HP});
    if(of.mo) await G.features.record(sid,{e:'ag_offer',t:a.t,seed:a.seed,k:a.k,a:'show',mo:of.mo,src:'srv'},{ref:Q.ref, at:t});
    return json(200,withEg({ok:true, n, ui:U.say(of)})); };

  /* социальная норма: агрегаты по KC — только исходы, проверенные сервером */
  async function normRec(sid,e){ const co=get().coach; if(!co||!(a.engage||{}).norm||e.prov!=='kernel'||e.ok==null) return;
    try{ await co.norm.record(sid,{kc:e.kc||KG_().qmatrix(e.ref)||[], err:e.err, ok:e.ok}); }catch(err){} }

  /* исходы ядра от всех учеников (контроль выключателя вреда): без агента, без ui, без событий шторки */
  A['POST /api/agent/out']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    await limit('agout',sid,240,3600);
    const b=body(req)||{}, ev=Array.isArray(b.ev)?uniq(b.ev.slice(0,50)):null; if(!ev) fail(400,'Нет событий.');
    await quota('agevn',sid,ev.length,EVH,3600);
    const t=now(), L=get().learner, arm=await armOf(sid), pairs=[]; let n=0, v=0;
    for(const [i,x] of ev.entries()){ if(!x||typeof x.e!=='string'||/^ag_/.test(x.e)) continue; const e=evOf(x,sid,t,i,{issued:await issuedOf(sid,x)}); if(!e) continue; if(!await claimCid(sid,e,x)) continue;
      try{ await L.record(e); n++; if(e.prov==='kernel') v++; pairs.push({x,e}); if(arm==='on') await normRec(sid,e); }catch(err){ await dropCid(sid,e); } }
    await effAfter(req,sid,pairs);
    return json(200,{ok:true, n, v}); };

  /* что включено для браузера (new/agent-wire.js): out — слать ли исходы ядра (AGENT_OUT, по умолчанию 0: браузер ничего не шлёт);
     arm — плечо ('on' — агент есть: исходы в /ev, события шторки; иначе исходы в /out). Без AGENT_V2 маршрута нет (404) — браузер молчит. */
  A['GET /api/agent/cfg']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    /* плечо (on / hold / ctl) ученику не отдаётся — слепота сравнения: holdout и контроль для клиента неразличимы (agent: 0) */
    /* T6: ask:1 — шторка принимает свободные вопросы (AGENT_ASK); только плечу 'on' (иначе ключа нет — плечо не различить) */
    const on=(await armOf(sid))==='on';
    /* AGENT_TRANSFER: проба «реши сам» раз в неделю — ОДИНАКОВО всем плечам (иначе плечо различимо); вариант выдаётся сервером (сверка ядром) */
    let xfer=null; if(EFF.transfer&&!await inRk(sid)){ try{   /* режим РК преподавателя — пробу не предлагаем */ const t=now(), p=await EF_().offer(deps.store,sid,{now:t, events:()=>get().learner.events(sid,null,null,{since:t-40*DAY})});
        if(p){ await touch(sid,{t:p.t, seed:p.seed}); xfer={t:p.t, seed:p.seed, text:EF_().TEXT}; } }catch(e){} }
    const hush=HP&&on?await HP.hush(sid):0;
    return json(200,Object.assign({out:a.out?1:0, agent:on?1:0, bridge:a.bridge?1:0},a.ask&&on?{ask:1}:{},/* новый наставник (ask/lead.js) — тем же условием, что и ход */ a.ask&&on&&a.askMind==='haiku'&&a.askSw&&a.foreign&&S.user.role==='admin'?{lead:1}:{},HP&&on?{help:1}:{},hush?{hush}:{},xfer?{xfer}:{})); };

  /* мост лаборатория → ученик (bridge/): только при AGENT_BRIDGE и только с согласия ученика; ошибки моста → 400 / 409 */
  /* право на забвение (152-ФЗ): ученик стирает всё, что агент хранит о нём (privacy/forget); статистика многих учеников — без sid */
  A['POST /api/agent/forget']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); await limit('agfg',sid,5,3600);
    const b=body(req)||{}; if(b.confirm!==true) fail(400,'Нужно подтверждение.');
    const G=get(), r=await PV_().forget(deps.store,sid,{now:now(), learners:[G.learner], features:[G.features], salt:a.salt});
    try{ (log.info||log.log).call(log,'agent.forget '+JSON.stringify({deleted:r.deleted, stripped:r.stripped})); }catch(e){}
    return json(200,{ok:true, deleted:r.deleted}); };
  if(a.fp!==false) require('./fp/route').register(A,{get,fail,body,json,limit,now,SID,store:deps.store});   /* «отпечаток ошибки»: замеры с листа → ошибка → короткая задача (fp/) */
  require('./me').register(A,{get,armOf,fail,json,now,SID,KG:KG_()});   /* «Что я о тебе знаю» (me.js) */
  if(a.bridge){ let br=null; const B=()=>br||(br=BR_().create({store:deps.store, now, stepOf:(t,seed,k)=>stepOf(t,seed,k), onRevoke:async sid=>{ const G=get(); G.features.drop(sid); if(G.mem) await G.mem.revoke(sid); }}));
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
      if(Array.isArray(b.ev)) await quota('agbrn',sid,Math.min(b.ev.length,20),EVH*2,3600);
      return json(200,await call(()=>B().ingest(sid,{lid:b.lid, bid:b.bid, ev:b.ev}))); }; }
  return {agent:get, armOf, breaker:brk}; }

/* плечо ученика без состояния процесса (ночной проход): 'ctl' — вне доли, 'hold' — holdout в доле, 'on' — с агентом */
const ARM='agent';
function armPure(sid,cfg){ cfg=cfg||{}; if(!inShare(sid,cfg.share)) return 'ctl'; if(!(cfg.safety&&cfg.safety.breaker)) return 'on';
  return require('./safety/breaker').u01(ARM+'|'+sid)<(cfg.hold==null?10:cfg.hold)/100?'hold':'on'; }

module.exports={fromEnv, register, evOf, agent, inShare, shareOf, saltOf, engageOf, verify, armPure, ARM};
