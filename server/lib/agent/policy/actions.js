/* Мармелад-2, слой 3: реестр педагогических действий и жёсткие маски.
   Недопустимое действие не штрафуется, а не выбирается вовсе. Маски:
   — лесенка подсказок: глубина действия ≤ разрешённой (server/lib/tutor/policy.js → allowed); подсказка — только после попытки, кроме «Разбора» (mode explain);
   — бюджет утечки: бит уже отдано на шаге + биты действия ≤ BUDGET[уровень];
   — бюджет варианта: биты, уже раскрытые всем на этом шаге того же варианта + новые биты действия ≤ BUDGET[уровень] (сговор, мультиаккаунты);
   — проверки-оракулы: сверок на шаге + сверка действия ≤ ORACLE_MAX;
   — признаки поведения (features/, только если ctx.feat): прокликивает → без дорогих подсказок (bits ≥ 2); буксует → не та же подсказка,
     что на прошлом ходе шага (ctx.last_action); уходит или устал → без длинных приёмов (long);
   — свои предусловия действия (pre: true | false | строка-причина). none допустимо всегда — множество допустимых не бывает пустым.
   Поведение — контекст и маска, НИКОГДА не награда (награда — experience/reward.js, по поздней попытке ядра).
   Реестр расширяемый: register({id, bits, depth, oracle, hint, long, pre}). */
'use strict';
const BUDGET={low:2, mid:4, high:7, explain:Infinity};   /* бит подсказки на шаг по уровню; в «Разборе» не ограничено */
const ORACLE_MAX=3;

const REG=new Map();
/* bits — сколько решения выдаёт действие; depth — ступень лесенки (0 — не подсказка; 1 idea, 2 short, 3 full);
   oracle — тратит ли сверку с эталоном; hint — подсказка (нужна попытка в coach); pre(ctx) — своё предусловие */
function register(a){ if(!a||!/^[a-z_]{2,32}$/.test(a.id)) throw new Error('action id');
  REG.set(a.id,Object.freeze({id:a.id, bits:+a.bits||0, depth:a.depth|0, oracle:a.oracle|0, hint:!!a.hint, long:!!a.long, pre:a.pre||null})); }

/* «По памяти» (recall): чертёж размыт несколько секунд, вопрос, сверка ядром на сервере (ui/recall.js). Цена 0 бит.
   Разрешён, только если признаки посчитаны (ctx.feat) и навык почти освоен (p ≥ 0,7) | повторение через ≥ 1 сутки | самоуверен по калибровке;
   запрещён новичку (KC встречался < 2 раз или p < 0,4), при буксовании, усталости, уходе, прокликивании и во время подсказки. */
const RECALL=Object.freeze({p_near:0.7, p_novice:0.4, n_novice:2, gap_days:1, over:0.15});
function recallPre(c){ if(!c.feat) return 'нет признаков';
  if(c.feat_off&&c.feat_off.indexOf('recall')>=0) return 'выключен';
  if(c.recall_q===false) return 'нет вопроса';   /* шаг 0 или нечем отвлечь (ui/recall.js) */
  const p=c.p_mastery==null?null:+c.p_mastery;
  if((c.kc_n|0)<RECALL.n_novice||p!=null&&p<RECALL.p_novice) return 'новичок';
  if(c.struggle==='stuck') return 'буксует';
  if(c.struggle==='leaving') return 'уходит';
  if(c.fatigue) return 'устал';
  if(c.gaming) return 'прокликивает';
  if(c.hint_open) return 'идёт подсказка';
  if(p!=null&&p>=RECALL.p_near) return true;
  if(c.gap_days!=null&&c.gap_days>=RECALL.gap_days) return true;
  if(c.over!=null&&c.over>=RECALL.over) return true;
  return 'не пора'; }
[
  {id:'none'},
  {id:'attempt', oracle:1},                                              /* построй сам — сверка попытки */
  {id:'predict', oracle:1},                                              /* предскажи следующий шаг */
  {id:'self_explain_menu', bits:0.5, oracle:1, long:true},               /* почему — выбор из трёх теорем */
  {id:'find_error', bits:0.5, long:true},                                /* найди ошибку в чужом решении */
  {id:'retrieval', pre:c=>!!c.due},                                      /* повтор KC, когда подошёл срок */
  {id:'prerequisite', pre:c=>!!c.prereq, long:true},                     /* вернуться к предпосылке, если она есть */
  {id:'spatial_warmup', pre:c=>c.theta==null||c.theta<0, long:true},    /* пространственная разминка — слабым по θ */
  {id:'hint_idea', bits:1, depth:1, hint:true},
  {id:'hint_short', bits:2, depth:2, hint:true},
  {id:'hint_full', bits:3, depth:3, hint:true},
  {id:'faded_example', bits:2, depth:2, hint:true},
  {id:'worked_example', bits:4, depth:3, hint:true, long:true},
  {id:'recall', pre:recallPre},                                          /* «По памяти»: размытый чертёж + вопрос + сверка ядром */
].forEach(register);

/* маска по признакам поведения; null — признак не мешает. Без ctx.feat (признаков нет) — прежнее поведение */
/* ctx.feat_off — части, выключенные флагом (features/ → OFF; AGENT_FEAT_OFF) */
const fOff=(ctx,n)=>!!ctx.feat_off&&ctx.feat_off.indexOf(n)>=0;
function featWhy(a,ctx){ if(!ctx.feat) return null;
  if(ctx.gaming&&!fOff(ctx,'gaming')&&ctx.mode!=='explain'&&a.bits>=2) return 'прокликивает';
  if(ctx.struggle==='stuck'&&!fOff(ctx,'stuck')&&a.hint&&ctx.last_action===a.id) return 'буксует: та же подсказка';
  const tired=ctx.fatigue&&!fOff(ctx,'fatigue'), leaving=ctx.struggle==='leaving'&&!fOff(ctx,'leave');
  if((leaving||tired)&&a.long) return tired?'устал':'уходит';
  return null; }

const ids=()=>[...REG.keys()];
const get=id=>REG.get(id)||null;
const budget=ctx=>ctx.mode==='explain'?BUDGET.explain:(BUDGET[ctx.level]!=null?BUDGET[ctx.level]:BUDGET.mid);
const depthOk=(a,ctx)=>a.depth<=(ctx.mode==='explain'?3:Math.max(0,Math.min(3,ctx.allowed_depth==null?1:ctx.allowed_depth|0)));

/* почему действие недопустимо; null — допустимо */
function why(id,ctx){ const a=REG.get(id); if(!a) return 'нет в реестре';
  if(id==='none') return null;
  if(!depthOk(a,ctx)) return 'лесенка';
  if(a.hint&&ctx.mode!=='explain'&&!ctx.attempted) return 'нет попытки';
  if((+ctx.bits_used||0)+a.bits>budget(ctx)+1e-9) return 'бюджет утечки';
  /* бюджет варианта (runtime/ledger.js): раскрытое на этом шаге всем, кто решает тот же вариант; уже раскрытое кем-то действие — не новая утечка */
  if(a.bits>0&&ctx.var_bits!=null&&!(ctx.var_free||[]).includes(id)&&(+ctx.var_bits||0)+a.bits>budget(ctx)+1e-9) return 'бюджет варианта';
  if(a.oracle&&(ctx.oracle_used|0)+a.oracle>ORACLE_MAX) return 'лимит сверок';
  const fw=featWhy(a,ctx); if(fw) return fw;
  if(a.pre){ const r=a.pre(ctx); if(typeof r==='string') return r; if(!r) return 'предусловие'; }
  return null; }
const allowed=ctx=>ids().filter(id=>!why(id,ctx));
/* маска для журнала: {действие: причина} по отсечённым */
function masked(ctx){ const o={}; ids().forEach(id=>{ const w=why(id,ctx); if(w) o[id]=w; }); return o; }

/* «безопасные» для исследования: утечка ≤ 1 бита и ступень ≤ idea (attempt, predict, self_explain_menu, find_error, hint_idea, …), не none */
const safe=(ctx,ok)=>(ok||allowed(ctx)).filter(id=>{ const a=REG.get(id); return id!=='none'&&a&&a.bits<=1&&a.depth<=1; });

module.exports={BUDGET,ORACLE_MAX,RECALL,featWhy,register,ids,get,budget,why,allowed,masked,safe};
