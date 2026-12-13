/* ═══ Граф предмета: проверка целостности ═══
   validate(g) → {ok, errors:[строки]}. Правила: id узлов и рёбер уникальны; типы узлов и рёбер — из словаря схемы; у каждого узла и ребра
   есть src и kind_of_evidence ('code' | 'rule', у 'rule' — имя правила); нет висячих рёбер; нет циклов в requires;
   у ребра — вес доверия w ∈ (0, 1]; у ограничения есть поле check (предикат ядра или null), у ошибки — sim (true | false | 'unknown');
   у каждого steptype есть хотя бы одно понятие (requires → concept) или способ (uses_method); у каждой ошибки есть шаг (typical_error). */
'use strict';
const NODE=new Set(['course','topic','steptype','concept','method','op','error','question','ticket','constraint']);
const EDGE=new Set(['part_of','requires','uses_method','uses_op','typical_error','fixes','checks','appears_in','same_as','violates','enforces']);

function validate(g){ const err=[], ids=new Set(), eids=new Set();
  g.nodes.forEach(n=>{ if(ids.has(n.id)) err.push('повтор id узла: '+n.id); ids.add(n.id);
    if(!NODE.has(n.type)) err.push('тип узла вне схемы: '+n.id+' ('+n.type+')');
    if(!n.src) err.push('узел без src: '+n.id);
    if(n.kind_of_evidence!=='code'&&n.kind_of_evidence!=='rule') err.push('узел без kind_of_evidence: '+n.id);
    if(n.type==='constraint'&&n.check===undefined) err.push('ограничение без поля check: '+n.id);
    if(n.type==='error'&&![true,false,'unknown'].includes(n.sim)) err.push('ошибка без sim: '+n.id); });
  g.edges.forEach(e=>{ if(eids.has(e.id)) err.push('повтор id ребра: '+e.id); eids.add(e.id);
    if(!EDGE.has(e.type)) err.push('тип ребра вне схемы: '+e.id);
    if(!e.src) err.push('ребро без src: '+e.id);
    if(e.kind_of_evidence==='rule'?!e.rule:e.kind_of_evidence!=='code') err.push('ребро без доказательства: '+e.id);
    if(g.weighted!==false&&!(e.w>0&&e.w<=1)) err.push('ребро без веса доверия w: '+e.id);
    if(!ids.has(e.from)||!ids.has(e.to)) err.push('висячее ребро: '+e.id); });
  /* циклы в requires — обход в глубину с цветами */
  const out=new Map(); g.edges.forEach(e=>{ if(e.type==='requires') (out.get(e.from)||out.set(e.from,[]).get(e.from)).push(e.to); });
  const color=new Map();
  const dfs=(v,stack)=>{ color.set(v,1); for(const w of out.get(v)||[]){ const c=color.get(w);
      if(c===1){ err.push('цикл в requires: '+stack.concat([v,w]).slice(stack.indexOf(w)>=0?stack.indexOf(w):0).join(' → ')); continue; }
      if(!c) dfs(w,stack.concat([v])); }
    color.set(v,2); };
  [...out.keys()].sort().forEach(v=>{ if(!color.get(v)) dfs(v,[]); });
  const typeOf=new Map(g.nodes.map(n=>[n.id,n.type])), has=new Set();
  g.edges.forEach(e=>{ if((e.type==='requires'&&typeOf.get(e.to)==='concept')||e.type==='uses_method') has.add(e.from); });
  const errOf=new Set(g.edges.filter(e=>e.type==='typical_error'&&typeOf.get(e.from)==='steptype').map(e=>e.to));
  g.nodes.forEach(n=>{ if(n.type==='steptype'&&!has.has(n.id)) err.push('шаг без понятия и способа: '+n.id);
    if(n.type==='error'&&!errOf.has(n.id)) err.push('ошибка без шага: '+n.id); });
  return {ok:!err.length,errors:err}; }

module.exports={validate,NODE,EDGE};
