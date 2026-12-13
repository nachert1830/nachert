/* Мост к политике слоя 3 (server/lib/agent/policy): действие выбирает createPolicy().decide(ctx), НЕ модель.
   Права лестницы = глубина выбранного действия (actions.js: depth 1 idea, 2 short, 3 full); прочие действия ступень не поднимают —
   остаётся уже открытое (−1 → 0, «название» открыто всегда). Награду здесь не ставим: честная награда — слой 5, позже; decision_id — в журнал хода.
   Манипуляция (просьба выдать ответ) и уход от темы — стиль ответа рантайма: ступень не растёт, что бы ни выбрала политика.
   Режимы РК3 → политика: «Решу сам» (try) → coach, «Смотрю» (watch) → explain. */
'use strict';
const POL=require('../policy'), A=POL.actions;
const {memoryStore}=require('../../store/memory');

/* состояние шага: {prev, hints, bits, oracle, attempted} */
function toCtx(o){ const r=o.record||{}, s=o.step||{}, F=o.facts||{}, ls=o.learner||{};
  const coach=o.mode==='try', prev=s.prev==null?-1:s.prev;
  const want=r.manipulation||r.intent==='off_topic'?Math.max(prev,0):(r.hint_request||r.intent==='hint_request')?Math.max(prev,0)+1:Math.max(prev,0);
  const kc=F.kcs&&F.kcs[0]&&F.kcs[0].id||null, fr=(ls.frontier||[]).find(x=>x.kc===kc);
  return {kc,step_type:F.steptype||null,err_type:o.err||null,hc:!!(o.hc&&o.err),p_mastery:fr?fr.p:null,theta:ls.theta==null?null:ls.theta,
    hints_used:s.hints|0,bits_used:+s.bits||0,oracle_used:s.oracle|0,mode:coach?'coach':'explain',
    attempted:!!(o.attempted||s.attempted||r.answer!=null||r.intent==='answer_check'),allowed_depth:Math.max(0,Math.min(coach?2:3,want)),level:o.level||'mid',
    due:!!o.due,prereq:!!(F.prerequisites&&F.prerequisites.length&&o.prereqWeak),
    /* бюджет варианта (ledger): маска, не признак ячейки — в журнал решений (slim) не идёт */
    var_bits:o.variant?+o.variant.bits||0:undefined,var_free:o.variant?Object.keys(o.variant.units||{}):undefined,
    /* признаки поведения (features/ → ctxOf): контекст и маски; без них поля не появляются — поведение прежнее */
    ...(o.feat&&o.feat.feat?Object.assign({},o.feat,{recall_q:o.recall_q!==false}):{}),
    /* кнопка приёма, нажатая студентом (ui/contract: ag_act go → /api/agent/turn {act}) */
    ...(o.act?{forced:o.act}:{})}; }

/* решение политики → права ступени и стиль */
function rungOf(action,ctx,prev){ const a=A.get(action), keep=Math.max(prev==null?-1:prev,0); return Math.min(3,Math.max(keep,a?a.depth:0)); }
function styleOf(r){ return r.manipulation?'refuse_redirect':r.intent==='off_topic'?'redirect':r.answer!=null||r.intent==='answer_check'?'check':r.intent==='explain_error'?'diagnose':'explain'; }

/* create(p) → {decide(o) → {decision_id, action, propensity, rung, style, ctx, why}}; p — экземпляр политики ({decide}) или опции createPolicy */
function create(p){ const pol=p&&typeof p.decide==='function'?p:POL.createPolicy(Object.assign({store:memoryStore(),seed:1},p||{}));
  return {name:'agent-policy',async decide(o){ const ctx=toCtx(o), d=await pol.decide(ctx), prev=o.step&&o.step.prev;
    const r=o.record||{}, frozen=r.manipulation||r.intent==='off_topic';
    /* защита в глубину: действие вне маски не открывает больше, чем allowed_depth */
    const rung=frozen?Math.max(prev==null?-1:prev,0):Math.min(rungOf(d.action,ctx,prev),Math.max(ctx.mode==='explain'?3:ctx.allowed_depth,prev==null?0:prev));
    /* уверенная ошибка: разбор именно этой ошибки (стиль diagnose), ступень не растёт сверх выбранного действия */
    const style=ctx.hc&&!frozen&&styleOf(r)==='explain'?'diagnose':styleOf(r);
    return {decision_id:d.decision_id,action:d.action,propensity:d.propensity,candidates:d.candidates,why:d.why,rung,style,ctx}; }}; }
/* после хода — счётчики шага */
function advance(s,d){ const a=A.get(d.action)||{bits:0,oracle:0,hint:false};
  return {attempted:!!(s.attempted||d.ctx&&d.ctx.attempted),prev:Math.max(s.prev==null?-1:s.prev,d.rung),hints:(s.hints|0)+(a.hint?1:0),bits:(+s.bits||0)+a.bits,oracle:(s.oracle|0)+a.oracle}; }

module.exports={create,toCtx,rungOf,styleOf,advance};
