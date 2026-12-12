/* Мармелад-2, слой 5: выдача допущенных правил рантайму. retrieve(store, ctx, {budget, now, max}) → {rules:[{id, when, do, text, gain_lb, tokens}], tokens}
   Только состояние admitted и не истёкшие; применимость — matches(when, ctx); действие правила должно быть допустимо маской политики
   в этом контексте (actions.why); порядок — по нижней границе выигрыша (gain_lb) убыв.; набор — пока помещается в бюджет токенов.
   Текст: свой (прошёл ядро) или текст узла графа text_ref. Рантайм пишет id выданных правил в link({rules}) — для отката. */
'use strict';
const KG=require('../kg'), POL=require('../policy');
const M=require('./memory'), {ix}=require('../store');
const tok=s=>Math.ceil(String(s||'').length/3);   /* та же оценка, что runtime/excerpt.js */

async function retrieve(store,ctx,o){ o=o||{}; const budget=o.budget==null?300:o.budget, now=(o.now||Date.now)(), max=o.max||5;
  /* по индексу состояния: только допущенные (их единицы), без скана таблицы правил */
  const all=[]; for(const id of await ix.memIds(store,'admitted')){ const r=await store.get(M.MEM,id); if(r&&r.state==='admitted'&&!(r.expires_at<=now)) all.push(r); }
  const fit=all.filter(r=>M.matches(r,ctx)&&!(ctx&&ctx.mode&&POL.actions.why(r.do.action,ctx)))
    .sort((a,b)=>(b.gain_lb||0)-(a.gain_lb||0)||(a.id<b.id?-1:1));
  const out=[]; let used=0;
  for(const r of fit){ if(out.length>=max) break;
    const text=r.text||(r.text_ref&&KG.node(r.text_ref)&&(KG.node(r.text_ref).text||KG.node(r.text_ref).title))||'';
    const item={id:r.id, when:r.when, do:r.do, text, gain_lb:r.gain_lb||0};
    item.tokens=tok(JSON.stringify({do:item.do,text}));
    if(used+item.tokens>budget) continue; used+=item.tokens; out.push(item); }
  return {rules:out, tokens:used}; }

module.exports={retrieve, tok};
