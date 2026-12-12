/* Мармелад-2, слой 3: реестр педагогических действий и жёсткие маски.
   Недопустимое действие не штрафуется, а не выбирается вовсе. Маски:
   — лесенка подсказок: глубина действия ≤ разрешённой (server/lib/tutor/policy.js → allowed); подсказка — только после попытки, кроме «Разбора» (mode explain);
   — бюджет утечки: бит уже отдано на шаге + биты действия ≤ BUDGET[уровень];
   — бюджет варианта: биты, уже раскрытые всем на этом шаге того же варианта + новые биты действия ≤ BUDGET[уровень] (сговор, мультиаккаунты);
   — проверки-оракулы: сверок на шаге + сверка действия ≤ ORACLE_MAX;
   — свои предусловия действия (pre). none допустимо всегда — множество допустимых не бывает пустым.
   Реестр расширяемый: register({id, bits, depth, oracle, hint, pre}). */
'use strict';
const BUDGET={low:2, mid:4, high:7, explain:Infinity};   /* бит подсказки на шаг по уровню; в «Разборе» не ограничено */
const ORACLE_MAX=3;

const REG=new Map();
/* bits — сколько решения выдаёт действие; depth — ступень лесенки (0 — не подсказка; 1 idea, 2 short, 3 full);
   oracle — тратит ли сверку с эталоном; hint — подсказка (нужна попытка в coach); pre(ctx) — своё предусловие */
function register(a){ if(!a||!/^[a-z_]{2,32}$/.test(a.id)) throw new Error('action id');
  REG.set(a.id,Object.freeze({id:a.id, bits:+a.bits||0, depth:a.depth|0, oracle:a.oracle|0, hint:!!a.hint, pre:a.pre||null})); }
[
  {id:'none'},
  {id:'attempt', oracle:1},                                              /* построй сам — сверка попытки */
  {id:'predict', oracle:1},                                              /* предскажи следующий шаг */
  {id:'self_explain_menu', bits:0.5, oracle:1},                          /* почему — выбор из трёх теорем */
  {id:'find_error', bits:0.5},                                           /* найди ошибку в чужом решении */
  {id:'retrieval', pre:c=>!!c.due},                                      /* повтор KC, когда подошёл срок */
  {id:'prerequisite', pre:c=>!!c.prereq},                                /* вернуться к предпосылке, если она есть */
  {id:'spatial_warmup', pre:c=>c.theta==null||c.theta<0},               /* пространственная разминка — слабым по θ */
  {id:'hint_idea', bits:1, depth:1, hint:true},
  {id:'hint_short', bits:2, depth:2, hint:true},
  {id:'hint_full', bits:3, depth:3, hint:true},
  {id:'faded_example', bits:2, depth:2, hint:true},
  {id:'worked_example', bits:4, depth:3, hint:true},
].forEach(register);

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
  if(a.pre&&!a.pre(ctx)) return 'предусловие';
  return null; }
const allowed=ctx=>ids().filter(id=>!why(id,ctx));
/* маска для журнала: {действие: причина} по отсечённым */
function masked(ctx){ const o={}; ids().forEach(id=>{ const w=why(id,ctx); if(w) o[id]=w; }); return o; }

/* «безопасные» для исследования: утечка ≤ 1 бита и ступень ≤ idea (attempt, predict, self_explain_menu, find_error, hint_idea, …), не none */
const safe=(ctx,ok)=>(ok||allowed(ctx)).filter(id=>{ const a=REG.get(id); return id!=='none'&&a&&a.bits<=1&&a.depth<=1; });

module.exports={BUDGET,ORACLE_MAX,register,ids,get,budget,why,allowed,masked,safe};
