/* Инструменты планировщика. Каждый вызов проверяется (имя, JSON аргументов, типы) и пишется в журнал с пропенсити решения политики.
   Инструменты видят задачу целиком, но ОТДАЮТ только то, что разрешено ступенью (step_content выше ступени → отказ). */
'use strict';
const KG=require('../kg');
const MISC=require('../misc');
const VER=require('../../tutor/verify');

const fn=(name,description,properties,required)=>({type:'function',function:{name,description,parameters:{type:'object',properties:properties||{},required:required||[],additionalProperties:false}}});
const DEFS=[
  fn('graph_step','Единицы знания (KC) текущего шага, правила-ограничения и типичные ошибки.'),
  fn('graph_prerequisites','Опоры (пререквизиты) единицы знания, ближние первыми.',{kc:{type:'string'}},['kc']),
  fn('graph_path','Что лечит ошибку: понятия и способы.',{error:{type:'string'}},['error']),
  fn('learner_state','Модель ученика: граница освоения (frontier) и вероятные заблуждения.'),
  fn('mutants_explain','Какая типичная ошибка ядра объясняет числовой ответ студента.',{answer:{type:'number'}},['answer']),
  fn('core_verify','Проверить черновик ответа ядром: числа, точки и шаги должны быть из открытых фактов.',{text:{type:'string'}},['text']),
  fn('policy_choose','Решение политики на этот ход: действие и разрешённая ступень подсказки.'),
  fn('step_content','Содержимое шага до ступени rung (0 название, 1 идея, 2 коротко, 3 полностью); выше разрешённой — отказ.',{rung:{type:'integer',minimum:0,maximum:3}},['rung'])];
const NAMES=DEFS.map(d=>d.function.name);

function checkArgs(def,args){ const P=def.function.parameters, E=[];
  if(!args||typeof args!=='object'||Array.isArray(args)) return ['аргументы — не объект'];
  Object.keys(args).forEach(k=>{ if(!P.properties[k]) E.push('лишний аргумент '+k); });
  P.required.forEach(k=>{ if(!(k in args)) E.push('нет аргумента '+k); });
  Object.entries(P.properties).forEach(([k,s])=>{ if(!(k in args)) return; const v=args[k];
    if(s.type==='string'&&typeof v!=='string') E.push(k+': не строка');
    if(s.type==='number'&&!(typeof v==='number'&&isFinite(v))) E.push(k+': не число');
    if(s.type==='integer'&&!(Number.isInteger(v)&&v>=(s.minimum??-Infinity)&&v<=(s.maximum??Infinity))) E.push(k+': не целое в пределах'); });
  return E; }

const brief=n=>n?{id:n.id,title:n.title}:null;
/* ctx: {C, k, P (права), F (excerpt.facts), decision, learner, sid, facts:{points,steps,numbers}, names} */
function executor(ctx,log){
  const H={
    graph_step:()=>({steptype:ctx.F.steptype,kcs:ctx.F.kcs.map(brief),constraints:ctx.F.constraints.map(brief),errors:ctx.F.errors.slice(0,6).map(brief)}),
    graph_prerequisites:a=>{ if(!KG.node(a.kc)) throw new Error('нет такой KC: '+a.kc); return {kc:a.kc,prerequisites:KG.prerequisites(a.kc).slice(0,12).map(id=>brief(KG.node(id)))}; },
    graph_path:a=>{ if(!KG.node(a.error)) throw new Error('нет такой ошибки: '+a.error); return {error:a.error,fixes:KG.path(a.error).slice(0,8).map(x=>Object.assign(brief(KG.node(x.id))||{id:x.id},{via:x.via}))}; },
    learner_state:async()=>{ if(!ctx.learner||!ctx.sid) return {available:false};
      const [fr,dg]=await Promise.all([ctx.learner.frontier(ctx.sid),ctx.learner.diagnose(ctx.sid,3)]);
      return {available:true,frontier:fr.slice(0,5).map(x=>({kc:x.kc,p:+x.p.toFixed(2)})),misconceptions:dg.map(x=>({err:x.err,post:+x.post.toFixed(2)}))}; },
    mutants_explain:a=>{ const q=ctx.C.q; if(!MISC.SUPPORTED.includes(q.type)) return {supported:false};
      /* только идентификатор и описание ошибки — числа верного решения наружу не идут */
      return {supported:true,hits:MISC.diagnose(q.seed,q.type,a.answer,{hard:!!q.hard,kind:q.kind}).slice(0,3).map(h=>({err:h.err_id,desc:MISC.DESC[h.err_id.split(':').pop()]||h.err_id,score:h.score}))}; },
    core_verify:a=>{ const r=VER.check(a.text,{points:ctx.facts.points,steps:ctx.facts.steps,facts:ctx.facts.numbers,quoted:ctx.facts.quoted});
      return {ok:r.ok,violations:r.violations.slice(0,6).map(v=>({kind:v.kind,what:v.what}))}; },
    policy_choose:()=>({decision_id:ctx.decision.decision_id,action:ctx.decision.action,style:ctx.decision.style,rung:ctx.decision.rung,rung_name:ctx.P.name}),
    step_content:a=>{ if(a.rung>ctx.P.rung) return {denied:true,why:'ступень '+a.rung+' закрыта политикой; разрешена '+ctx.P.rung};
      return {rung:a.rung,open:ctx.P.open.filter((_,i)=>i<=a.rung),answer:ctx.P.answer}; }
  };
  /* call(name, rawArgs, by) → {ok, valid, result|error}; rawArgs — строка JSON или объект; by — 'model' | 'runtime' (заранее вызванные рантаймом) */
  return async function call(name,raw,by){ const t0=Date.now(), e={tool:name,by:by||'model',decision_id:ctx.decision.decision_id,propensity:ctx.decision.propensity,action:ctx.decision.action,rung:ctx.decision.rung};
    let args=raw; if(typeof raw==='string'){ try{ args=raw.trim()?JSON.parse(raw):{}; }catch(x){ args=undefined; } }
    const def=DEFS.find(d=>d.function.name===name);
    const errs=!def?['нет такого инструмента']:args===undefined?['аргументы — не JSON']:checkArgs(def,args||{});
    let out;
    if(errs.length) out={ok:false,valid:false,error:errs.join('; ')};
    else try{ out={ok:true,valid:true,result:await H[name](args||{})}; }catch(x){ out={ok:false,valid:true,error:String(x&&x.message||x).slice(0,160)}; }
    Object.assign(e,{args:errs.length?String(typeof raw==='string'?raw:JSON.stringify(raw)).slice(0,200):args,valid:out.valid,ok:out.ok,error:out.error,ms:Date.now()-t0});
    log.push(e); return out; }; }

module.exports={DEFS,NAMES,executor,checkArgs};
