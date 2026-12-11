/* ═══ Граф предмета (Мармелад-2, слой 1) — API ═══
   Типизированный граф свойств, собранный из кода ядра детерминированно, без языковой модели (build.js). Собирается в памяти при первом
   обращении и кэшируется; на диск ничего не пишет. К живым маршрутам сервера пока не подключён.
     graph()            → {nodes, edges, index:{byId, out, in}, dropped, untyped}
     node(id)           → узел или null
     out(id, type?)     → исходящие рёбра (тип — по желанию); in(id, type?) — входящие
     prerequisites(id)  → все предпосылки по requires (транзитивно, ближние первыми)
     path(errorId)      → понятия и способы, которые лечат ошибку: [{id, via}] — прямо (fixes) и через same_as
     stats()            → сводка: узлы и рёбра по типам, доказательства, покрытие, непривязанное
     validate(g?)       → {ok, errors}
   Узел: {id, type, title, text?, src, kind_of_evidence, course?}; ребро: {id, type, from, to, src, kind_of_evidence, rule?}. */
'use strict';
const {build}=require('./build');
const {validate}=require('./validate');

function indexOf(g){ const byId=new Map(g.nodes.map(n=>[n.id,n])), out=new Map(), inn=new Map();
  g.edges.forEach(e=>{ (out.get(e.from)||out.set(e.from,[]).get(e.from)).push(e); (inn.get(e.to)||inn.set(e.to,[]).get(e.to)).push(e); });
  return {byId,out,in:inn}; }
function compile(){ const g=build(); g.index=indexOf(g); return g; }

let G=null;
const graph=()=>G||(G=compile());
const node=id=>graph().index.byId.get(id)||null;
const out=(id,type)=>(graph().index.out.get(id)||[]).filter(e=>!type||e.type===type);
const inn=(id,type)=>(graph().index.in.get(id)||[]).filter(e=>!type||e.type===type);

function prerequisites(id){ const seen=new Set([id]), res=[]; let q=[id];
  while(q.length){ const nx=[]; q.forEach(v=>out(v,'requires').forEach(e=>{ if(!seen.has(e.to)){ seen.add(e.to); res.push(e.to); nx.push(e.to); } })); q=nx; }
  return res; }

function path(errorId){ const res=[], seen=new Set();
  out(errorId,'fixes').forEach(e=>{ if(!seen.has(e.to)){ seen.add(e.to); res.push({id:e.to,via:'fixes:'+(e.rule||'code')}); } });
  res.slice().forEach(r=>out(r.id,'same_as').concat(inn(r.id,'same_as')).forEach(e=>{ const o=e.from===r.id?e.to:e.from;
    if(!seen.has(o)){ seen.add(o); res.push({id:o,via:'same_as:'+r.id}); } }));
  return res; }

function stats(g){ g=g||graph(); const cnt=(arr,f)=>arr.reduce((o,x)=>{ const k=f(x); o[k]=(o[k]||0)+1; return o; },{});
  const typeOf=id=>g.index.byId.get(id).type, of=(id,t)=>(g.index.out.get(id)||[]).filter(e=>e.type===t);
  const st=g.nodes.filter(n=>n.type==='steptype'), er=g.nodes.filter(n=>n.type==='error');
  const bare=st.filter(n=>!of(n.id,'requires').some(e=>typeOf(e.to)==='concept')&&!of(n.id,'uses_method').length).map(n=>n.id);
  const nofix=er.filter(n=>!of(n.id,'fixes').length).map(n=>n.id);
  /* мосты: понятия и способы, на которые ссылаются шаги двух и более курсов — перенос знаний */
  const use={}; g.edges.forEach(e=>{ if(e.type!=='requires'&&e.type!=='uses_method') return; const a=g.index.byId.get(e.from), b=g.index.byId.get(e.to);
    if(a.type!=='steptype'||(b.type!=='concept'&&b.type!=='method')) return; (use[b.id]=use[b.id]||new Set()).add(a.course); });
  const bridges=Object.entries(use).filter(([,s])=>s.size>=2).map(([id,s])=>({id,courses:[...s].sort()})).sort((a,b)=>b.courses.length-a.courses.length||(a.id<b.id?-1:1));
  const rk3=g.nodes.filter(n=>n.type==='topic'&&n.course==='rk3');
  return {nodes:g.nodes.length,edges:g.edges.length,node_types:cnt(g.nodes,n=>n.type),edge_types:cnt(g.edges,e=>e.type),
    evidence:cnt(g.nodes.concat(g.edges),x=>x.kind_of_evidence),rules:cnt(g.edges.filter(e=>e.rule),e=>e.rule),
    steptypes_by_course:cnt(st,n=>n.course),
    rk3_topics:rk3.length,rk3_topics_without_steptypes:rk3.filter(t=>!(g.index.in.get(t.id)||[]).some(e=>e.type==='part_of'&&typeOf(e.from)==='steptype')).map(t=>t.id),
    rk3_untyped_steps:g.untyped,
    steptypes_without_concept:bare,errors:er.length,errors_without_fix:nofix,errors_dropped:g.dropped.length,dropped:g.dropped,bridges}; }

module.exports={graph,node,out,in:inn,prerequisites,path,stats,validate:g=>validate(g||graph()),compile};
