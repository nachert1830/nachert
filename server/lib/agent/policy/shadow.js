/* Тень политики Мармелада-2 БЕЗ модели (флаг AGENT_SHADOW_POLICY, по умолчанию выкл.). На живом вопросе РК3/ДЗ (learn/live.js → commit, после того
   как ответ ушёл студенту) записываем, какое действие выбрала бы политика слоя 3 (policy/index.js): тип действия, ступень подсказки, propensity
   и полное распределение — без показа студенту, без вызова LLM и БЕЗ записи в таблицы политики (ag_dec, ag_cell, ag_cfg 'main|n' не трогаются:
   апостериоры и ворота ρ только читаются). Журнал — ag_ix 'shp|ДЕНЬ', ключ — reply_id показа; без текста и без ученика.
   Текущее поведение наставника — детерминированное: на вопрос-помощь отвечает полным разбором шага (coach → hint_full, «Смотрю» → worked_example),
   его propensity = 1. Поэтому OPE «политика агента против текущего» (learn/fair.js → shadowOpe) честно оценивает только часть массы политики,
   которая совпадает с текущим действием (overlap); ценность остальных действий по этому журналу не идентифицируема — см. warnings 'support'.
   Контекст из живого вопроса беден: режим (try/watch → coach/explain), число вопросов по этому шагу (hints_used), attempted — был ли уже вопрос
   по шагу; p_mastery, ошибки и признаки поведения на этом пути неизвестны. */
'use strict';
const A=require('./actions'), T=require('./ts');
const RUNG={hint_idea:1, hint_short:2, hint_full:3, faded_example:2, worked_example:4};
const CAP=2000;   /* потолок записей в сутки по умолчанию */
const current=ctx=>ctx.mode==='explain'?'worked_example':'hint_full';
/* ctx живого вопроса → контекст политики */
function ctxOf(x){ x=x||{}; const h=Math.max(0,Math.min(9,x.hints|0));
  return {mode:x.mode==='watch'?'explain':'coach', step_type:x.st||'-', attempted:h>0, hints_used:Math.min(2,h), allowed_depth:3, level:'mid'}; }
/* предложение политики, только чтение. store, name (как у живой политики), key — reply_id (жребий стабилен), o — опции ts (DEF) */
async function propose(store,ctx,key,o){ o=Object.assign({},T.DEF,o||{}); const name=o.name||'main', ok=A.allowed(ctx);
  let cs={rho:o.rho0}; try{ cs=Object.assign(cs,await store.get('ag_cfg',name+'|cons')||{}); }catch(e){}
  const post={}; await Promise.all(ok.map(async id=>{ let cells=[]; try{ cells=await Promise.all(T.LEVELS.map((f,lv)=>store.get('ag_cell',name+'|'+T.cellId(id,lv,ctx)))); }catch(e){} post[id]=T.posterior(cells,o.kappa); }));
  const R=T.rng(T.hash('shp|'+key)), ts=T.tsProbs(post,ok,o.mc,R), base=require('./index').baseline, b=T.normBase(base(ctx,ok),ok);
  const m=T.mix(b,ts,ok,cs.rho,o.eps,o.epsSafe?A.safe(ctx,ok):null,o.epsSafe), action=T.pick(m.p,ok,R), cur=current(ctx);
  return {action, p:+m.p[action].toFixed(4), rung:RUNG[action]||0, cur, cur_ok:ok.indexOf(cur)>=0, rho:+(+cs.rho).toFixed(3), cands:ok.map(a=>({a, p:+m.p[a].toFixed(4)}))}; }
/* запись в журнал с потолком в сутки (счётчик ag_cfg 'shp|n|ДЕНЬ'); → true | false */
async function record(store,rid,ctx,extra,o){ o=o||{}; const AS=require('../store'), t=(o.now||Date.now)(), d=AS.day(t), cap=o.cap||CAP;
  const n=await store.incr('ag_cfg','shp|n|'+d,'v',1); if(n>cap) return false;
  const pr=await propose(store,ctx,rid,o.ts);
  await store.put(AS.IX,Object.assign({h:'shp|'+d, r:String(rid), t, a:pr.action, p:pr.p, rung:pr.rung, cur:pr.cur, cur_ok:pr.cur_ok?1:0, rho:pr.rho, cands:pr.cands,
    md:ctx.mode, hu:ctx.hints_used},extra||{}));
  return true; }
module.exports={RUNG, CAP, current, ctxOf, propose, record};
