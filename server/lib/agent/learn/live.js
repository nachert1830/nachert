/* Петля обучения на живом трафике наставника: окно new/rk3tutor.js → POST /api/rk3/ask (РК3/РК2) и POST /api/tutor/chat (ДЗ).
   До 19.12 бандит стиля (style.js) видел только /api/agent/turn, а им студенты не пользуются — 0 выборов. Здесь тот же бандит на реальных вопросах:
     begin()  — намерение по классу вопроса (rk3/tutor-route.classify → vocab.STYLABLE), выбор стиля Thompson sampling с холдаутом 10 %;
                повторный вопрос / «объясни проще» на том же шаге за 15 мин — неудача прошлого показа (style.repeat);
     apply()  — подача УЖЕ сверенного ответа по стилю (learn/present.js): только порядок и оформление, каждая фраза ответа остаётся
                (short — главная фраза + «Пояснение», steps — нумерация, analogy — + пример, socratic — + «Проверь себя: …»);
                холдаут и выключенный флаг — текст бит-в-бит прежний. В потоке порции идут как есть, стиль — в итоговом done (клиент заменяет текст);
     commit() — журнал выбора ag_ix 'sty|ДЕНЬ' с propensity (без ученика и без текста), ключ — reply_id показа (уникален на каждый показ, не хеш текста:
                одинаковые ответы иначе делили бы строку журнала и смещали IPS);
     rate()   — 👍/👎 из /api/rk3/ask/rate и /api/tutor/rate → в строку журнала (fb ±1).
   Награда ночью (learn/index.js): 👍 / первая сверка шага верно без подсказки за 30 мин (lab: agint с reply_id → res/gs/retry/bhs того же lid) — успех;
   👎, повторный вопрос, неверная сверка — неудача.
   Флаги: AGENT_LIVE_STYLE — '' / on (по умолчанию: РК3 и ДЗ), 'rk3' — только /api/rk3/ask, off — выкл. AGENT_LEARN=off выключает и это.
   AGENT_LIVE_HOLD — доля холдаута (0.05…0.5, по умолчанию 0.10).
   Подгруппы и тень (20.12; все — по умолчанию выкл., объект флагов без них прежний):
     AGENT_SUB=on — в строку журнала выбора пишутся подгруппы показа: dv — устройство (один бит по User-Agent, сам UA не хранится),
       tp — тема шага (без номера); уровень студента — ночью (learn/fair.js, через lab agint → lid);
     AGENT_SHADOW_POLICY=on | число — тень политики слоя 3 (policy/shadow.js): после ответа записать, что выбрала бы политика (ag_ix 'shp|ДЕНЬ'),
       без показа и без LLM; число — потолок записей в сутки (по умолчанию 2000);
     AGENT_BREAKER_SUB=rollback — читать откаты по подгруппам (ag_cfg 'brksub|style', пишет ночной проход): показ из выключенной подгруппы — без стиля
       (плечо 'off', в OPE не идёт); уровень на запросе неизвестен, поэтому откат по уровню выключает стиль всем. */
'use strict';
const crypto=require('crypto'), V=require('./vocab');   /* style.js (→ policy/ts) — лениво: config.js читает только fromEnv, холодный старт без агента прежний */
const OFF=/^(0|off|false|no)$/i;
/* класс вопроса наставника (rk3/tutor-route.classify) → намерение таксономии; остальное (свой ход решения, проверка, ответ, условие, квиз…) — без стиля */
const CLS={why:'why', how:'hint', hint:'hint', start:'hint', next:'hint', term:'define', theory:'explain', goal:'explain', deep:'explain'};
const REP_MS=15*6e4;
/* флаг из окружения → {rk3, dz, hold} | null */
function fromEnv(env){ env=env||process.env; const v=String(env.AGENT_LIVE_STYLE==null?'':env.AGENT_LIVE_STYLE).trim();
  if(OFF.test(String(env.AGENT_LEARN||''))||OFF.test(v)) return null;
  const h=env.AGENT_LIVE_HOLD==null||env.AGENT_LIVE_HOLD===''?0.10:+env.AGENT_LIVE_HOLD;
  const o={rk3:true, dz:!/^rk3$/i.test(v), hold:h>=0.05&&h<=0.5?h:0.10}, ON=/^(1|on|true|yes)$/i, sp=String(env.AGENT_SHADOW_POLICY||'').trim();
  if(ON.test(String(env.AGENT_SUB||''))) o.sub=true;
  if(ON.test(sp)||/^\d+$/.test(sp)&&+sp>0) o.shadow={cap:/^\d+$/.test(sp)?Math.min(1e5,+sp):2000};
  if(/^rollback$/i.test(String(env.AGENT_BREAKER_SUB||'').trim())) o.brkSub=true;
  return o; }
const norm=q=>String(q||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const showId=()=>'s'+crypto.randomBytes(8).toString('hex');   /* vocab.RID: id показа, 17 знаков */

function create(o){ o=o||{}; const STY=require('./style'), store=o.store, now=o.now||Date.now, hold=o.hold!=null?o.hold:STY.DEF.hold;
  const sty=o.styler||STY.create({store, now, hold}), last=new Map(), asks=new Map();
  const G=o.sub||o.shadow||o.brkSub?require('../ope/groups'):null;
  /* откаты по подгруппам (AGENT_BREAKER_SUB=rollback): ag_cfg 'brksub|style' {off:['dv:m', 'tp:rk3:fig', '*']}, кэш 5 мин */
  let offs=null, offAt=-Infinity; const offList=async()=>{ if(!o.brkSub||!store) return []; const t=now(); if(t-offAt<5*6e4&&offs) return offs; offAt=t;
    try{ const x=await store.get('ag_cfg','brksub|style'); offs=x&&Array.isArray(x.off)?x.off:[]; }catch(e){ offs=offs||[]; } return offs; };
  const classify=(q,hist)=>{ try{ return require('../../rk3/tutor-route').classify(q,hist||[]).c; }catch(e){ return 'open'; } };
  /* → показ {rid, intent, pick, who, key} | null (не стилизуем: класс не тот). Неудача прошлого показа — здесь же */
  async function begin(x){ x=x||{}; const t=now(), c=x.cls||classify(x.q,x.hist), who=String(x.who||''), key=String(x.key||''), nq=norm(x.q);
    const prev=who?last.get(who):null;
    if(prev&&t-prev.t<REP_MS&&prev.key===key&&(c==='simpler'||nq&&nq===prev.q)){ last.delete(who); try{ await sty.repeat(prev.rid); }catch(e){} }
    const intent=CLS[c]; if(!intent||V.STYLABLE.indexOf(intent)<0) return null;
    try{ await sty.refresh(); }catch(e){}
    const rid=showId(); let pick=null; try{ pick=sty.pick({intent, key:rid}); }catch(e){ pick=null; } if(!pick) return null;
    const show={rid, intent, pick, who, key, q:nq};
    if(G){ show.g={dv:G.devOf(x.ua), tp:G.topicOf(key,x.src)}; show.cls=c; show.mode=x.mode;
      const ak=who+'|'+key; show.hints=asks.get(ak)|0; asks.set(ak,show.hints+1); if(asks.size>5000) asks.delete(asks.keys().next().value);
      const off=await offList(); if(off.length&&(off.indexOf('*')>=0||off.indexOf('dv:'+show.g.dv)>=0||off.indexOf('tp:'+show.g.tp)>=0)) show.pick={style:null, strat:null, p:1, arm:'off', intent}; }
    return show; }
  /* подача сверенного ответа: только плечо bandit со стилем; без потери фраз (present.js); ctx.labels — подписи открытого шага, ctx.example — пример (необязательно) */
  function apply(show,text,ctx){ if(!show||!show.pick||show.pick.arm!=='bandit'||!show.pick.style) return text; const s=String(text||''); if(!s.trim()) return text;
    try{ const r=require('./present').present(s,show.pick.style,ctx||{},show.rid); return r&&String(r).trim()?r:text; }catch(e){ return text; } }
  /* журнал выбора (после того как ответ ушёл в журнал наставника); src — откуда ответ (model/cache/данные шага…) */
  async function commit(show,extra){ if(!show) return; const p=show.pick;
    try{ await sty.log({rid:show.rid, intent:show.intent, style:p.style, arm:p.arm, p:p.p},Object.assign({src:'live'},extra||{},o.sub&&show.g?{dv:show.g.dv, tp:show.g.tp}:{})); }catch(e){}
    /* тень политики: после ответа, только чтение апостериоров; ошибка или потолок — молча, ответ студенту уже ушёл и не меняется */
    if(o.shadow&&store){ try{ const SH=require('../policy/shadow'), ctx=SH.ctxOf({mode:show.mode, hints:show.hints});
      await Promise.race([SH.record(store,show.rid,ctx,Object.assign({src:(extra&&extra.src)||'live', i:show.intent, cls:show.cls},show.g?{dv:show.g.dv, tp:show.g.tp}:{}),{now, cap:o.shadow.cap}),
        new Promise(r=>setTimeout(r,800))]); }catch(e){} }
    if(show.who){ last.set(show.who,{rid:show.rid, key:show.key, q:show.q, t:now()}); if(last.size>5000) last.delete(last.keys().next().value); } }
  const rate=async(rid,good)=>{ if(!rid) return false; try{ return await sty.rate(String(rid),good?1:-1); }catch(e){ return false; } };
  /* поля ответа клиенту: reply_id показа, намерение, стиль ('' — холдаут); ref — шаг 'rk3:<тема>:<номер>' для lab (майнинг по темам) */
  const fields=(show,ref)=>show?Object.assign({reply_id:show.rid, intent:show.intent, style:show.pick.style||''},ref?{ref}:{}):{};
  return {begin, apply, commit, rate, fields, styler:sty, CLS}; }
module.exports={create, fromEnv, CLS, norm};
