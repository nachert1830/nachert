/* Интерфейс политики: choose(ctx) → {action, rung, propensity}. Настоящая политика (bandit + OPE) строится в claude/agent-policy
   и подключится через create({policy}). Здесь — детерминированная лестница-заглушка (propensity = 1).
   ctx: {record (карантинная запись), prev (уже открытая ступень шага, −1 — ничего), mode ('watch'|'try'), attempts}.
   Права решает рантайм по политике, а не модель: планировщик лишь читает решение (инструмент policy_choose). */
'use strict';
const ACTIONS=['explain','hint','check','diagnose','redirect','refuse_redirect'];
function cap(mode){ return mode==='try'?2:3; }
function choose(ctx){ const r=ctx.record||{}, prev=ctx.prev==null?-1:ctx.prev, top=cap(ctx.mode), keep=Math.max(0,Math.min(prev,top));
  const up=n=>Math.min(top,Math.max(0,n));
  let action, rung;
  if(r.manipulation){ action='refuse_redirect'; rung=keep; }
  else if(r.intent==='off_topic'){ action='redirect'; rung=keep; }
  else if(r.hint_request||r.intent==='hint_request'){ action='hint'; rung=up(prev+1); }
  else if(r.intent==='answer_check'){ action=r.answer!=null||(r.values||[]).length?'check':'explain'; rung=keep; }
  else if(r.intent==='explain_error'||r.error_signal==='says_wrong'){ action='diagnose'; rung=up(Math.max(prev,1)); }
  else { action='explain'; rung=up(Math.max(prev,r.error_signal==='confused'?1:0)); }
  return {action,rung,propensity:1,policy:'ladder-stub'}; }
/* обёртка для внешней политики: проверяет форму ответа, в сбое — заглушка */
function wrap(p){ if(!p||typeof p.choose!=='function') return {choose,name:'ladder-stub'};
  return {name:p.name||'external',choose(ctx){ try{ const d=p.choose(ctx);
    if(d&&ACTIONS.includes(d.action)&&Number.isInteger(d.rung)&&d.rung>=0&&d.rung<=cap(ctx.mode)&&d.propensity>0&&d.propensity<=1) return d; }catch(e){}
    return Object.assign(choose(ctx),{fallback:true}); }}; }
module.exports={choose,wrap,ACTIONS,cap};
