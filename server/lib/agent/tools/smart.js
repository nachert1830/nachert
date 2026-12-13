/* Инструмент агента «умный поиск» (M1, docs/agent/MM-SMART.md): тот же модуль, что у чата на сайте — new/mm/smart.js (не копия),
   по той же базе ядра server/lib/mm/kb.json. Индекс строится один раз на процесс (лениво: без флага AGENT_ASK модуль не грузится).
   Наружу — только структура: решение, id темы из закрытого списка базы, уверенность, флаги намерения. Свободного текста студента в выходе нет
   (нормализованный вопрос q не отдаётся). В пакет функции new/mm/smart.js кладёт server/tools/deploy.js → packageFiles. */
'use strict';
const lazy=f=>{ let m=null; return ()=>m||(m=f()); };
const S_=lazy(()=>require('../../../../new/mm/smart.js'));
const K_=lazy(()=>{ const K=require('../../mm/kb.json'); return {units:K.units, by:new Map(K.units.map(u=>[u.id,u]))}; });
const X_=lazy(()=>S_().index(K_().units.map(u=>Object.assign({},u,{dz:(/^dz:((?:ng|ig)\d)/.exec(u.id)||[])[1]||null}))));

const DECISIONS=['answer','clarify','unknown'];
const FLAGS=['define','how','why','show','site','mistake','defense','compare','deictic','off','cheat','calc','example'];
const DEF={type:'function',function:{name:'smart_search',description:'Тема курса по вопросу: решение (answer/clarify/unknown), id темы базы ядра, до 3 альтернатив, уверенность.',
  parameters:{type:'object',properties:{q:{type:'string'},where:{type:'string'}},required:['q'],additionalProperties:false}}};

const pub=u=>u?{id:String(u.id), kind:String(u.kind||''), title:String(u.title||'')}:null;
/* lookup(q, {where}) → {decision, topic:{id,kind,title}|null, alts:[{id,kind,title}], conf 0..1, intent:{флаг:1}} */
function lookup(q,ctx){ const r=S_().decide(X_(),String(q||'').slice(0,1500),{where:ctx&&ctx.where||''}), I={};
  FLAGS.forEach(f=>{ if(r.intent&&r.intent[f]) I[f]=1; });
  const top=r.decision==='answer'?r.top:null;
  return {decision:DECISIONS.includes(r.decision)?r.decision:'unknown', topic:pub(top), alts:(r.alts||[]).slice(0,3).map(pub),
    conf:Math.max(0,Math.min(1,+r.conf||0)), intent:I}; }
/* тема базы по id (закрытый список): {id, kind, title, text, demo} | null */
function unit(id){ const u=K_().by.get(String(id||'')); return u?{id:u.id, kind:u.kind, title:u.title, text:String(u.text||''), demo:u.demo||null}:null; }
const has=id=>K_().by.has(String(id||''));
const brief=(t,max)=>S_().brief(t,max);
const sentences=t=>S_().sentences(t);
/* вызов как инструмента планировщика (имя, аргументы проверены) */
function call(args){ if(!args||typeof args.q!=='string') return {ok:false, error:'нужен q'}; return {ok:true, result:lookup(args.q,{where:typeof args.where==='string'?args.where:''})}; }

module.exports={DEF, NAME:DEF.function.name, lookup, unit, has, brief, sentences, call, DECISIONS, FLAGS};
