/* ═══ Граф предмета (Мармелад-2, слой 1) — API ═══
   Типизированный граф свойств, собранный из кода ядра детерминированно, без языковой модели (build.js). Собирается в памяти при первом
   обращении и кэшируется; на диск ничего не пишет. К живым маршрутам сервера пока не подключён.
     graph()            → {nodes, edges, index:{byId, out, in}, dropped, untyped}
     node(id)           → узел или null
     out(id, type?)     → исходящие рёбра (тип — по желанию); in(id, type?) — входящие
     prerequisites(id)  → все предпосылки по requires (транзитивно, ближние первыми)
     path(errorId)      → понятия и способы, которые лечат ошибку: [{id, via}] — прямо (fixes) и через same_as
     stats()            → сводка: узлы и рёбра по типам, доказательства, покрытие, непривязанное
     qmatrix(ref)       → [kcId] — единицы знания шага задачи (см. ниже); refs(), qcoverage() — все ссылки и сколько из них пусты
     kcs()              → единицы знания: понятия, способы, операции, на которые опирается хоть один шаг (same_as склеены)
     validate(g?)       → {ok, errors}
   Узел: {id, type, title, text?, src, kind_of_evidence, course?; kc, is_kc — у понятий/способов/операций; check — у constraint; sim — у error}; ребро: {id, type, from, to, src, kind_of_evidence, rule?}. */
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

/* ── Q-матрица: шаг задачи → единицы знания (KC) ──
   ref: 'rk3:<тема>:<ключ объяснения>' (rk3:perp:plane.0); 'dz:<дз>:<ключ>' — ключ пункта плана (dz:ng1:tri/uznay-kakaya-mn,
   dz:ig4:tochki-vide-sverhu-sleva) или id шага варианта (dz:ng3:p2s1, dz:ig4:kP); 'wb:<номер задачи>:<id шага>' (wb:69:p1s1).
   KC шага — понятия, способы и операции, которые шаг называет сам (rule mention / op-lexicon, или код), приведённые через same_as к одной KC.
   Если понятия взяты только из текста задачи (topic-mention) — надёжно не выводится: []. Для id шага варианта ДЗ — пересечение KC
   этого шага по всем вариантам (шаг одного типа во всех вариантах). Ничего не нашлось — []. */
const P=require('../../tutor/pack');
const kcSet=ids=>[...new Set(ids.map(id=>{ const n=node(id); return n&&n.kc; }).filter(Boolean))].sort();
function stepKCs(st){ const es=out(st).filter(e=>(e.type==='requires'&&node(e.to).type==='concept')||e.type==='uses_method'||e.type==='uses_op');
  if(es.some(e=>e.rule==='topic-mention')) return []; return kcSet(es.map(e=>e.to)); }
const qcache=new Map();
function qmatrix(ref){ const m=String(ref||'').match(/^(rk3|dz|wb):([^:]+):(.+)$/); if(!m) return []; const [,k,a,b]=m;
  if(qcache.has(ref)) return qcache.get(ref).slice(); let r=[];
  if(k==='rk3'){ const st='steptype:rk3/'+b; if(node(st)&&out(st,'part_of').some(e=>e.to==='topic:rk3/'+a)) r=stepKCs(st); }
  else if(k==='wb'){ const d=['wb-ng','wb-ig'].find(d=>P.pack(d)&&P.pack(d).variants[a]); if(d&&node('steptype:'+d+'/'+a+'/'+b)) r=stepKCs('steptype:'+d+'/'+a+'/'+b); }
  else if(node('steptype:'+a+'/'+b)) r=stepKCs('steptype:'+a+'/'+b);
  else if(P.pack(a)&&!/^wb-/.test(a)){ let acc=null;
    Object.values(P.pack(a).variants).forEach(v=>(v.steps||[]).forEach(s=>{ if(s.id!==b) return; const set=new Set(kcSet(graph().hits([s.title,s.idea,s.short].join(' '))));
      acc=acc?new Set([...acc].filter(x=>set.has(x))):set; }));
    r=acc?[...acc].sort():[]; }
  qcache.set(ref,r); return r.slice(); }
/* все ссылки на шаги, которые знает граф (для отчёта о покрытии Q-матрицы) */
function refs(){ const g=graph(), out=[];
  g.edges.forEach(e=>{ if(e.type==='part_of'&&e.from.startsWith('steptype:rk3/')&&e.to.startsWith('topic:rk3/')) out.push('rk3:'+e.to.slice(10)+':'+e.from.slice(13)); });
  g.nodes.forEach(n=>{ if(n.type!=='steptype') return; const m=n.id.match(/^steptype:(ng\d|ig\d)\/(.+)$/); if(m) out.push('dz:'+m[1]+':'+m[2]);
    const w=n.id.match(/^steptype:wb-(?:ng|ig)\/([^/]+)\/(.+)$/); if(w) out.push('wb:'+w[1]+':'+w[2]); });
  P.dzList.filter(d=>!/^wb-/.test(d)).forEach(d=>{ const ids=new Set(); Object.values(P.pack(d).variants).forEach(v=>(v.steps||[]).forEach(s=>ids.add(s.id))); [...ids].sort().forEach(id=>out.push('dz:'+d+':'+id)); });
  return out; }
function qcoverage(){ const by={}; refs().forEach(r=>{ const k=r.split(':')[0]+(r.startsWith('dz:')&&!node('steptype:'+r.split(':')[1]+'/'+r.split(':').slice(2).join(':'))?'-variant':''), q=qmatrix(r);
  const o=by[k]=by[k]||{refs:0,empty:0,empty_refs:[]}; o.refs++; if(!q.length){ o.empty++; o.empty_refs.push(r); } }); return by; }
const kcs=()=>graph().nodes.filter(n=>n.is_kc).map(n=>n.id);

module.exports={graph,node,out,in:inn,prerequisites,path,stats,qmatrix,refs,qcoverage,kcs,validate:g=>validate(g||graph()),compile};
