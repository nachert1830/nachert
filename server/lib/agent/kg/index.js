/* ═══ Граф предмета (Мармелад-2, слой 1) — API ═══
   Типизированный граф свойств, собранный из кода ядра детерминированно, без языковой модели (build.js). Собирается в памяти при первом
   обращении и кэшируется; на диск ничего не пишет. К живым маршрутам сервера пока не подключён.
     graph()            → {nodes, edges, index:{byId, out, in}, dropped, untyped}
     node(id)           → узел или null
     out(id, type?)     → исходящие рёбра (тип — по желанию); in(id, type?) — входящие
     prerequisites(id)  → все предпосылки по requires (транзитивно, ближние первыми)
     path(errorId)      → понятия и способы, которые лечат ошибку: [{id, via}] — прямо (fixes) и через same_as
     stats()            → сводка: узлы и рёбра по типам, доказательства, покрытие, непривязанное
     qmatrix(ref)       → [kcId] — единицы знания шага задачи (см. ниже); errorsOf(ref) → [errorId]; refs(), qcoverage() — покрытие
     kcPrerequisites(kc)→ KC-опоры этой KC (requires по правилу kc-order, транзитивно)
     kcs()              → единицы знания: понятия, способы, операции, на которые опирается хоть один шаг (same_as склеены)
     validate(g?)       → {ok, errors}
   Узел: {id, type, title, text?, src, kind_of_evidence, course?; kc (true — единица знания), kc_id — у понятий/способов/операций; check — у constraint;
   sim (true | false | 'unknown'), misc_id — у error}; у ребра ещё w — вес доверия (таблица W в build.js), verify — requires, которые проверят данные; ребро: {id, type, from, to, src, kind_of_evidence, rule?}. */
'use strict';
const {build}=require('./build');
const {validate}=require('./validate');

function indexOf(g){ const byId=new Map(g.nodes.map(n=>[n.id,n])), out=new Map(), inn=new Map();
  g.edges.forEach(e=>{ (out.get(e.from)||out.set(e.from,[]).get(e.from)).push(e); (inn.get(e.to)||inn.set(e.to,[]).get(e.to)).push(e); });
  return {byId,out,in:inn}; }
function compile(){ const g=build(); g.index=indexOf(g); return g; }

let G=null;
const graph=()=>G||(G=compile());
const node=id=>graph().index.byId.get(id)||graph().index.byId.get('error:'+id)||null;   /* мутант misc — и по его err_id ('rk3:perp:perp_eye_H') */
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
    kcs:g.nodes.filter(n=>n.kc).length,mutants:er.filter(n=>n.misc_id).length,sim:cnt(er,n=>String(n.sim)),
    steptypes_without_concept:bare,errors:er.length,errors_without_fix:nofix,errors_dropped:g.dropped.length,dropped:g.dropped,bridges}; }

/* ── Q-матрица: шаг задачи → единицы знания (KC) ──
   ref (как пишет server/lib/agent/learner/migrate.js; <k> — номер шага с 1, 'ans' — вся задача = объединение KC её шагов):
     'rk3:<тема>:<k | ans | ключ explain>'      — номер шага разрешается по трассе генератора; вид задачи в ref не указан → объединение по видам;
     'dz:<ngN | ngN.<x>>:<k | ans | ключ>'      — x: навык подготовки (prep/plans.js + kernel/prep.js PREPROG: KC по тексту навыка),
                                                  тип задачи пакета (ng1.tri), номер варианта (ng1.7 → его тип); ключ — пункт плана или id шага варианта;
     'wb:<ngN | igN | N>:<k | ans | id шага>'  — задача тетради N.
   KC шага — понятия, способы и операции, которые шаг называет сам (mention / op-lexicon / код), через same_as — к одной KC.
   Понятия только из текста задачи (topic-mention) — ненадёжно: []. Шаг варианта ДЗ без типа — пересечение по вариантам. Неразрешимое — []. */
const vm=require('vm'), fs=require('fs'), pathM=require('path');
const P=require('../../tutor/pack');
const SPLAN={given:null,anal:null,axis:0,body:0,kP:[1,2],kLines:3,erase:3,secL:4,secV:[4,5],aa:4,aa2:[4,5],dims:6,sheet:5};   /* = pack.js STEP_PLAN (не экспортирован) */
const ROOT=pathM.join(__dirname,'..','..','..','..');
let PR=null;
function prep(){ if(PR) return PR; PR={plans:{},topics:{}};
  try{ const plans={}, ctx={self:{}}; ctx.self.PREP={plan:(k,o)=>{ plans[k]=o; },PLANS:plans}; ctx.PREP=ctx.self.PREP; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(pathM.join(ROOT,'kernel','prep.js'),'utf8'),ctx); vm.runInContext(fs.readFileSync(pathM.join(ROOT,'prep','plans.js'),'utf8'),ctx);
    PR={plans,topics:(ctx.self.PREPROG&&ctx.self.PREPROG.BY)||{}}; }catch(e){}
  return PR; }
const kcOf=id=>{ const n=node(id); return n&&n.kc_id&&node(n.kc_id).kc?n.kc_id:null; };
const kcSet=ids=>[...new Set(ids.map(kcOf).filter(Boolean))].sort();
function stepKCs(st){ const es=out(st).filter(e=>(e.type==='requires'&&node(e.to).type!=='steptype')||e.type==='uses_method'||e.type==='uses_op');
  if(es.some(e=>e.rule==='topic-mention')) return []; return kcSet(es.map(e=>e.to)); }
/* граф неизменен — один и тот же текст разбираем один раз */
const tcache=new Map();
const textKCs=t=>{ const k=String(t); let v=tcache.get(k); if(!v){ if(tcache.size>=4000) tcache.clear(); tcache.set(k,v=kcSet(graph().hits(t))); } return v.slice(); };
const union=arrs=>[...new Set([].concat(...arrs))].sort();
const inter=arrs=>arrs.length?arrs.reduce((a,b)=>a.filter(x=>b.includes(x))):[];
const stepsOf=topic=>inn(topic,'part_of').map(e=>e.from).filter(id=>node(id).type==='steptype');
const typeSteps=t=>stepsOf(t).concat(...inn(t,'part_of').filter(e=>node(e.from).type==='topic').map(e=>typeSteps(e.from)));
/* разбор ref → {steps: [steptype] — шаги графа, kcs: готовые KC (по тексту навыка/шага варианта)} или null */
function resolve(ref){ const m=String(ref||'').match(/^(rk3|dz|wb):([^:]+):(.+)$/); if(!m) return null; const [,k,a,b]=m, g=graph();
  if(k==='rk3'){ const top='topic:rk3/'+a; if(!node(top)) return null;
    if(b==='ans'){ const st=stepsOf(top); return st.length?{steps:st}:{kcs:textKCs((node(top).title||'')+' '+(node(top).text||'')),how:'topic-text'}; }
    if(/^\d+$/.test(b)){ const rs=g.runs.filter(r=>r.topic===a&&r.seq.length>=+b), st=[...new Set(rs.map(r=>r.seq[+b-1]).filter(Boolean))].map(x=>'steptype:rk3/'+x);
      const own=rs.filter(r=>!r.seq[+b-1]).map(r=>textKCs(r.text[+b-1]));   /* шаг XS: KC по его собственному тексту в этом виде задачи */
      return rs.length?{steps:st,kcs:own.length?union(own):null}:null; }
    const st='steptype:rk3/'+b; return node(st)&&out(st,'part_of').some(e=>e.to===top)?{steps:[st]}:null; }
  if(k==='wb'){ const n=a.replace(/^(ng|ig)/,''), d=/^ig/.test(a)?'wb-ig':/^ng/.test(a)?'wb-ng':['wb-ng','wb-ig'].find(d=>P.pack(d)&&P.pack(d).variants[n]);
    const v=d&&P.pack(d)&&P.pack(d).variants[n]; if(!v) return null; const top='topic:'+d+'/'+n;
    if(b==='ans') return {steps:stepsOf(top)}; const s=/^\d+$/.test(b)?v.steps[+b-1]:v.steps.find(s=>s.id===b); return s&&node('steptype:'+d+'/'+n+'/'+s.id)?{steps:['steptype:'+d+'/'+n+'/'+s.id]}:null; }
  /* dz */
  const [dz,x]=a.split('.'), p=P.pack(dz);
  if(node('steptype:'+dz+'/'+b)) return {steps:['steptype:'+dz+'/'+b]};
  if(x&&!(p&&(p.method.types||{})[x])&&!(p&&/^\d+$/.test(x)&&p.variants[x])){   /* навык подготовки */
    const R=prep(), sk=((R.plans[dz]||{}).skills||[]).find(s=>s.topic===x), T=R.topics[x];
    if(!sk&&!T) return null; let kc=textKCs([sk&&sk.t,T&&T.t,T&&T.new].filter(Boolean).join('. '));
    /* текст навыка ничего не называет — общее у задач тетради, которые навык закрывает (PREPROG.wb), если их в графе ≥ 2 */
    if(!kc.length&&T&&T.wb){ const ws=T.wb.filter(n=>node('topic:wb-ng/'+n)).map(n=>union(stepsOf('topic:wb-ng/'+n).map(stepKCs))); if(ws.length>=2) kc=inter(ws); }
    return {kcs:kc,how:'skill-text'}; }
  if(!p) return null;
  const type=x?(p.method.types&&p.method.types[x]?x:p.variants[x]&&p.variants[x].type):null, top='topic:'+dz+(type?'/'+type:'');
  const vars=Object.entries(p.variants).filter(([n,v])=>x&&/^\d+$/.test(x)?n===x:!type||v.type===type).map(([,v])=>v);
  if(b==='ans') return {steps:node(top)?typeSteps(top):[]};
  /* шаг варианта: KC по его тексту (и по пункту плана STEP_PLAN, где он есть); устойчиво — пересечение по вариантам одного типа;
     тип в ref не указан — объединение по типам */
  const SP=P.STEP_PLAN||SPLAN, planIds=node(top)?stepsOf(top):[];
  const kOf=s=>union([textKCs([s.title,s.idea,s.short].join(' '))].concat(SP[s.id]==null?[]:[].concat(SP[s.id]).map(i=>planIds[i]?stepKCs(planIds[i]):[])));
  const byT={}; vars.forEach(v=>{ const s=/^\d+$/.test(b)?v.steps[+b-1]:v.steps.find(s=>s.id===b); if(s) (byT[v.type||'']=byT[v.type||'']||[]).push(kOf(s)); });
  const ts=Object.values(byT); return ts.length?{kcs:union(ts.map(inter)),how:'variant-step'}:null; }
const qcache=new Map();
function qmatrix(ref){ if(qcache.has(ref)) return qcache.get(ref).slice(); const r=resolve(ref);
  const q=!r?[]:union([r.kcs||[]].concat((r.steps||[]).map(stepKCs))); qcache.set(ref,q); return q.slice(); }
/* ошибки шага: typical_error шагов ref (у навыка подготовки и шага варианта своих шагов в графе нет — []) */
const ecache=new Map();
function errorsOf(ref){ const key=String(ref); if(ecache.has(key)) return ecache.get(key).slice(); const r=resolve(ref);
  const v=!r||!r.steps?[]:[...new Set([].concat(...r.steps.map(st=>out(st,'typical_error').map(e=>e.to))))].sort(); if(ecache.size>=4000) ecache.clear(); ecache.set(key,v); return v.slice(); }
/* предпосылки KC: requires между KC (правило kc-order — из устойчивого порядка шагов генератора), транзитивно */
function kcPrerequisites(kc){ return prerequisites(kc).filter(id=>{ const n=node(id); return n&&n.kc; }); }

/* все ссылки на шаги, которые знает граф и пишет migrate.js (для отчёта о покрытии Q-матрицы) */
function refs(){ const g=graph(), o=[];
  g.nodes.filter(n=>n.type==='topic'&&n.course==='rk3').forEach(n=>{ const t=n.id.slice(10); o.push('rk3:'+t+':ans');
    const N=Math.max(0,...g.runs.filter(r=>r.topic===t).map(r=>r.seq.length)); for(let i=1;i<=N;i++) o.push('rk3:'+t+':'+i); });
  P.dzList.filter(d=>!/^wb-/.test(d)).forEach(d=>{ const p=P.pack(d); o.push('dz:'+d+':ans');
    Object.keys(p.method.types||{}).forEach(t=>o.push('dz:'+d+'.'+t+':ans'));
    const N=Math.max(0,...Object.values(p.variants).map(v=>(v.steps||[]).length)); for(let i=1;i<=N;i++) o.push('dz:'+d+':'+i);
    (((prep().plans[d]||{}).skills)||[]).filter(s=>s.topic).forEach(s=>o.push('dz:'+d+'.'+s.topic+':ans')); });
  ['wb-ng','wb-ig'].forEach(d=>Object.entries(P.pack(d).variants).forEach(([n,v])=>{ const c=d.slice(3); o.push('wb:'+c+n+':ans'); v.steps.forEach((s,i)=>o.push('wb:'+c+n+':'+(i+1))); }));
  return o; }
function qcoverage(){ const by={}; refs().forEach(r=>{ const [k,a,b]=r.split(':'), key=k+(b==='ans'?':ans':':k')+(k==='dz'&&a.includes('.')&&!/^\d+$/.test(a.split('.')[1])&&!(P.pack(a.split('.')[0]).method.types||{})[a.split('.')[1]]?':навык':''), q=qmatrix(r);
  const o=by[key]=by[key]||{refs:0,empty:0,empty_refs:[]}; o.refs++; if(!q.length){ o.empty++; o.empty_refs.push(r); } }); return by; }
const kcs=()=>graph().nodes.filter(n=>n.kc).map(n=>n.id);

module.exports={graph,node,out,in:inn,prerequisites,kcPrerequisites,path,stats,qmatrix,errorsOf,refs,qcoverage,kcs,validate:g=>validate(g||graph()),compile};
