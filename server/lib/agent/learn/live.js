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
   AGENT_LIVE_HOLD — доля холдаута (0.05…0.5, по умолчанию 0.10). */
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
  return {rk3:true, dz:!/^rk3$/i.test(v), hold:h>=0.05&&h<=0.5?h:0.10}; }
const norm=q=>String(q||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const showId=()=>'s'+crypto.randomBytes(8).toString('hex');   /* vocab.RID: id показа, 17 знаков */

function create(o){ o=o||{}; const STY=require('./style'), store=o.store, now=o.now||Date.now, hold=o.hold!=null?o.hold:STY.DEF.hold;
  const sty=o.styler||STY.create({store, now, hold}), last=new Map();
  const classify=(q,hist)=>{ try{ return require('../../rk3/tutor-route').classify(q,hist||[]).c; }catch(e){ return 'open'; } };
  /* → показ {rid, intent, pick, who, key} | null (не стилизуем: класс не тот). Неудача прошлого показа — здесь же */
  async function begin(x){ x=x||{}; const t=now(), c=x.cls||classify(x.q,x.hist), who=String(x.who||''), key=String(x.key||''), nq=norm(x.q);
    const prev=who?last.get(who):null;
    if(prev&&t-prev.t<REP_MS&&prev.key===key&&(c==='simpler'||nq&&nq===prev.q)){ last.delete(who); try{ await sty.repeat(prev.rid); }catch(e){} }
    const intent=CLS[c]; if(!intent||V.STYLABLE.indexOf(intent)<0) return null;
    try{ await sty.refresh(); }catch(e){}
    const rid=showId(); let pick=null; try{ pick=sty.pick({intent, key:rid}); }catch(e){ pick=null; } if(!pick) return null;
    return {rid, intent, pick, who, key, q:nq}; }
  /* подача сверенного ответа: только плечо bandit со стилем; без потери фраз (present.js); ctx.labels — подписи открытого шага, ctx.example — пример (необязательно) */
  function apply(show,text,ctx){ if(!show||!show.pick||show.pick.arm!=='bandit'||!show.pick.style) return text; const s=String(text||''); if(!s.trim()) return text;
    try{ const r=require('./present').present(s,show.pick.style,ctx||{},show.rid); return r&&String(r).trim()?r:text; }catch(e){ return text; } }
  /* журнал выбора (после того как ответ ушёл в журнал наставника); src — откуда ответ (model/cache/данные шага…) */
  async function commit(show,extra){ if(!show) return; const p=show.pick;
    try{ await sty.log({rid:show.rid, intent:show.intent, style:p.style, arm:p.arm, p:p.p},Object.assign({src:'live'},extra||{})); }catch(e){}
    if(show.who){ last.set(show.who,{rid:show.rid, key:show.key, q:show.q, t:now()}); if(last.size>5000) last.delete(last.keys().next().value); } }
  const rate=async(rid,good)=>{ if(!rid) return false; try{ return await sty.rate(String(rid),good?1:-1); }catch(e){ return false; } };
  /* поля ответа клиенту: reply_id показа, намерение, стиль ('' — холдаут); ref — шаг 'rk3:<тема>:<номер>' для lab (майнинг по темам) */
  const fields=(show,ref)=>show?Object.assign({reply_id:show.rid, intent:show.intent, style:show.pick.style||''},ref?{ref}:{}):{};
  return {begin, apply, commit, rate, fields, styler:sty, CLS}; }
module.exports={create, fromEnv, CLS, norm};
