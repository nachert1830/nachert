/* Мармелад — ступень «агент без модели» единого входа /api/marmelad (lib/marmelad.js, docs/agent/SYSTEM-CARD.md).
   Лестница ответа по задаче РК3: kfacts (сверка с ядром) → разбор РК3 (rk3/tutor-route.localAnswer) → ЭТА ступень → модель.
   Ступень — тот же мозг, что у /api/agent/ask (route.agent → ask.turn: сверка с ядром kfacts, строгие понятия, сэндвич «как построить X и почему»
   на правилах), но без модели и без записи в базу: ученик, признаки и журнал решений живут в памяти процесса и сбрасываются (RESET_MS / RESET_N).
   Модель ученика, бандит стиля, выключатель вреда и журнал исходов считаются там, где считались: /api/rk3/ask (live.js), /api/agent/* (safety, learner).
   answer({C, k, mode, q, who, strict}) → {text, kind} | null. strict — модель ещё впереди: только сверка с ядром и понятие графа (там правила точнее модели);
   без strict (модели не будет: нет доступа, выкл., бюджет) — ещё и сэндвич по названному шагу вместо запасного ответа из разбора. null — ступень не уверена (не знаю, уточнение, отказ, пусто): дальше по лестнице.
   Флаг: MARMELAD_AGENT=0 — ступень выключена (лестница как раньше: kfacts → разбор → модель). */
'use strict';
const crypto=require('crypto');
const RESET_MS=3600e3, RESET_N=2000;
/* решения агента, которым ступень верит без модели: сверка с ядром, понятие графа, сэндвич по шагу, который студент назвал сам («шаг N готов, что дальше»,
   «почему шаг N») — ответ берётся из этого шага разбора ядра. Остальное (вопрос по подписи, «а можно иначе?») — модели: правила его не поймут */
const TRUST=new Set(['kfacts','cpt_strict']), SW_DO=new Set(['build','given']), SW_WHY=new Set(['шаг назван']);
const ABSTAIN=/^\s*(\*\*)?\s*(не знаю|не уверен|уточни|не понял)/i;
let A=null, born=0, n=0;
function inst(now){ const t=now(); if(A&&t-born<RESET_MS&&n<RESET_N) return A;
  const {memoryStore}=require('./store/memory'), ROUTE=require('./agent/route');
  /* модели нет: models {} — рантайм и сэндвич работают на правилах и шаблонах (как уровень 'off' потолка ₽ агента) */
  A=ROUTE.agent({store:memoryStore(), now, cfg:{on:true, ask:true, askSw:'rules', askNarr:false, askMemo:false, askCache:false, askMem:false, askModel:false,
    cptStrict:true, kfacts:true, learn:false, intent:'', foreign:null, chain:null, askTimeout:8000}, models:{}});
  born=t; n=0; return A; }
function on(env){ return !/^(0|off|false|no)$/i.test(String((env||process.env).MARMELAD_AGENT||'')); }
async function answer(o){ o=o||{}; const C=o.C; if(!C||C.kind!=='topic'||!on(o.env)) return null;
  const now=o.now||Date.now, k=Math.max(0,o.k|0), text=String(o.q||'').slice(0,1500).trim(); if(text.length<2||!C.q||!C.q.steps||!C.q.steps[k]) return null;
  let r; try{ const G=inst(now); n++;
    const sid='mm'+crypto.createHash('sha256').update(String(o.who||'anon')).digest('hex').slice(0,16);
    r=await G.ask.turn({C, k, mode:o.mode==='watch'?'watch':'try', text, sid, attempted:false}); }catch(e){ return null; }
  const tx=String(r&&r.text||'').trim(), a=r&&r.trace&&r.trace.ask||{}, ch=r&&r.ui&&r.ui.choices;
  if(!tx||ABSTAIN.test(tx)||a.why==='cpt_unknown'||Array.isArray(ch)&&ch.length) return null;
  if(!(TRUST.has(a.decision)||!o.strict&&a.decision==='sw'&&SW_DO.has(a.do)&&SW_WHY.has(a.why))) return null;
  return {text:tx, kind:a.decision||a.do||'agent'}; }
module.exports={answer, on, _reset:()=>{ A=null; }};
