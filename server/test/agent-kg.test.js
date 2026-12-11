/* Граф предмета (server/lib/agent/kg): валидатор, покрытие РК3 и пакетов ДЗ, стабильность id, путь «ошибка → что лечит».
   Числа непривязанного зафиксированы: правка текстов ядра, которая их меняет, должна быть видна (поправь число осознанно). */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const K=require('../lib/agent/kg');
const GEN=require('../lib/rk3/gen.js');
const XE=require('../lib/rk3/explain.js');
const E=require('../../lk/lib/rk3engine.js');
const MA=require('../lib/rk3/mastery.js');
const P=require('../lib/tutor/pack.js');

const g=K.graph();
const partOf=(to,type)=>K.in(to,'part_of').filter(e=>!type||K.node(e.from).type===type).map(e=>e.from);

test('валидатор: id уникальны, нет висячих рёбер и циклов requires, у шагов есть понятие или способ, у ошибок — шаг', ()=>{
  const v=K.validate(); assert.deepEqual(v.errors,[]); assert.ok(v.ok);
  for(const x of g.nodes.concat(g.edges)){ assert.ok(x.src,'src: '+x.id); assert.ok(x.kind_of_evidence==='code'||(x.kind_of_evidence==='rule'&&x.rule),'доказательство: '+x.id); }
});

test('валидатор ловит поломки', ()=>{
  const bad={nodes:[{id:'steptype:x',type:'steptype',src:'a',kind_of_evidence:'code'},{id:'steptype:y',type:'steptype',src:'a',kind_of_evidence:'code'},
    {id:'error:z',type:'error',src:'',kind_of_evidence:'code'}],
    edges:[{id:'r1',type:'requires',from:'steptype:x',to:'steptype:y',src:'a',kind_of_evidence:'rule',rule:'t'},{id:'r2',type:'requires',from:'steptype:y',to:'steptype:x',src:'a',kind_of_evidence:'code'},
      {id:'r3',type:'fixes',from:'error:z',to:'concept:nope',src:'a',kind_of_evidence:'rule'}]};
  const v=K.validate(bad), all=v.errors.join('\n'); assert.equal(v.ok,false);
  for(const re of [/цикл в requires/,/висячее ребро: r3/,/ребро без доказательства: r3/,/узел без src: error:z/,/шаг без понятия и способа: steptype:x/,/ошибка без шага: error:z/]) assert.match(all,re);
});

test('каждая тема РК3 — узел; шаги генератора — в темах; темы без типовых шагов — только известные', ()=>{
  for(const T of GEN.TOPICS){ const n=K.node('topic:rk3/'+T.id); assert.ok(n,T.id); assert.equal(n.title,T.t);
    assert.ok(K.out(n.id,'appears_in').some(e=>e.to==='ticket:rk3/'+T.g),'часть билета '+T.id); }
  const empty=GEN.TOPICS.filter(T=>!partOf('topic:rk3/'+T.id,'steptype').length).map(T=>T.id).sort();
  assert.deepEqual(empty,['monge','tocyl'],'шаги tocyl и monge объясняет gen.js своим XS, без ключа explain.js');
  /* все объяснения explain.js — типы шагов */
  Object.entries(XE).forEach(([k,v])=>{ if(k==='fmt') return; (typeof v==='function'?[k]:Object.keys(v).map(x=>k+'.'+x)).forEach(key=>assert.ok(K.node('steptype:rk3/'+key),key)); });
  /* фигура опирается на перпендикуляр — как в движке РК3 */
  Object.entries(E.PRE).forEach(([a,bs])=>bs.forEach(b=>assert.ok(K.out('topic:rk3/'+a,'requires').some(e=>e.to==='topic:rk3/'+b),a+' → '+b)));
  /* частоты билетов: сумма n на рёбрах appears_in = число задач в TICKETS */
  const n=g.edges.filter(e=>e.type==='appears_in'&&e.n).reduce((s,e)=>s+e.n,0), m=MA.TICKETS.reduce((s,t)=>s+['A','B','V'].filter(p=>t[p]).length,0);
  assert.equal(n,m);
});

test('порядок шагов РК3 — из хода генератора', ()=>{
  const pre=K.prerequisites('steptype:rk3/figEnd');
  for(const k of ['layOff','plane.3','plane.2','plane.1','plane.0']) assert.ok(pre.includes('steptype:rk3/'+k),k);
  assert.ok(K.out('steptype:rk3/norm.sph','requires').some(e=>e.to==='steptype:rk3/second'&&e.rule==='task-step-order'));
  /* касательная плоскость идёт после разных нормалей — однозначного предшественника нет, ребра нет */
  assert.ok(!K.out('steptype:rk3/tanHF','requires').some(e=>e.to.startsWith('steptype:')));
});

test('каждый пункт плана методики ДЗ — тип шага; способы точек ИГ №4 — по STEP_PLAN', ()=>{
  P.dzList.filter(d=>!/^wb-/.test(d)).forEach(d=>{ const m=P.pack(d).method;
    if(P.isNg(d)) Object.entries(m.types).forEach(([t,Ty])=>{ const ids=partOf('topic:'+d+'/'+t,'steptype').map(id=>K.node(id).title);
      assert.deepEqual(ids.slice().sort(),Ty.plan.map(x=>x.t).sort(),d+'/'+t); });
    else assert.deepEqual(partOf('topic:'+d,'steptype').map(id=>K.node(id).title).sort(),m.plan.map(x=>x.t).sort(),d); });
  const how=g.edges.filter(e=>e.type==='uses_method'&&e.to.startsWith('method:how/')&&!e.rule);
  assert.deepEqual([...new Set(how.map(e=>e.to))].sort(),Object.keys(P.HOW).map(k=>'method:how/'+k).sort());
  /* тетради: каждый шаг задачи — тип шага, кроме зафиксированных без единого понятия */
  let all=0, miss=[]; ['wb-ng','wb-ig'].forEach(d=>Object.entries(P.pack(d).variants).forEach(([n,v])=>v.steps.forEach(s=>{ all++; if(!K.node('steptype:'+d+'/'+n+'/'+s.id)) miss.push(d+'/'+n+'/'+s.id); })));
  assert.ok(all>250); assert.deepEqual(miss,['wb-ng/82/p1s3']);
  assert.ok(g.dropped.some(x=>x.id==='steptype:wb-ng/82/p1s3'));
});

test('один приём в разных курсах — один узел (перенос знаний)', ()=>{
  const br=new Map(K.stats().bridges.map(b=>[b.id,b.courses]));
  for(const id of ['concept:tochka-poverhnosti','method:geo/surfacePoint','concept:parallel']) assert.deepEqual(br.get(id),['dz-ig','dz-ng','rk3','wb-ig','wb-ng'],id);
  assert.deepEqual(br.get('concept:teorema-proecirovanii-pryamogo-ugla'),['dz-ng','rk3','wb-ng']);
  assert.ok(br.get('method:geo/replace').includes('dz-ng'));
  assert.ok(K.out('method:geo/replace','same_as').concat(K.in('method:geo/replace','same_as')).some(e=>/zameny-ploskostey/.test(e.from+e.to)),'замена плоскостей: словарь = построение');
  assert.ok(br.size>=60,'мостов '+br.size);
});

test('стабильность: две сборки дают тот же граф; id читаемые', ()=>{
  const a=K.compile(), b=K.compile(), strip=x=>JSON.stringify({n:x.nodes,e:x.edges,d:x.dropped});
  assert.equal(strip(a),strip(b)); assert.equal(strip(a),strip(g));
  for(const n of g.nodes) assert.match(n.id,/^(course|topic|steptype|concept|method|op|error|question|ticket|constraint):[a-zA-Z0-9_.\/-]+$/,n.id);
  /* ошибки ДЗ — по тегам m1… методики (как их помечает Наставник) */
  const tags=P.mistakeTags('ng1',1); assert.ok(tags.some(t=>K.node('error:ng1/'+t)||K.node('error:ng1/tri/'+t)));
});

test('путь от ошибки к понятиям; доля невыводимого зафиксирована', ()=>{
  const er=g.nodes.filter(n=>n.type==='error'), none=er.filter(n=>!K.path(n.id).length);
  assert.ok(K.path('error:rk3/plane.0/err').some(r=>r.id==='concept:teorema-proecirovanii-pryamogo-ugla'));
  for(const n of er) for(const r of K.path(n.id)) assert.ok(['concept','method'].includes(K.node(r.id).type));
  assert.equal(er.length,233,'ошибок в графе');
  assert.equal(none.length,32,'ошибок без «лечения» (нет упоминания понятия ни в ошибке, ни в «почему так» шага)');
  assert.equal(g.dropped.filter(x=>x.id.startsWith('error:')).length,66,'ошибок без шага (короткие варианты вроде «2d», «Всё верно»)');
});

test('API: node, out, in, prerequisites, stats', ()=>{
  assert.equal(K.node('nope'),null); assert.deepEqual(K.out('nope'),[]);
  const st=K.node('steptype:rk3/second'); assert.equal(st.type,'steptype');
  assert.ok(K.in(st.id,'checks').length); assert.ok(K.out(st.id,'uses_op').some(e=>e.to==='op:link'));
  assert.ok(!K.prerequisites(st.id).includes(st.id));
  const s=K.stats(); assert.equal(s.nodes,g.nodes.length); assert.equal(s.edges,g.edges.length); assert.equal(s.rk3_topics,GEN.TOPICS.length);
  assert.deepEqual(s.steptypes_without_concept,[]);
});

test('единицы знания (KC) и Q-матрица шагов', ()=>{
  const kc=K.kcs(); assert.ok(kc.length>=80&&kc.length<=150,'KC '+kc.length);
  for(const id of kc) assert.ok(['concept','method','op'].includes(K.node(id).type));
  /* same_as склеивает: «Способ замены плоскостей проекций» и построение geo/replace — одна KC */
  assert.equal(K.node('method:sposob-zameny-ploskostey-proekciy').kc,K.node('method:geo/replace').kc);
  const q=K.qmatrix('rk3:perp:plane.0'); assert.ok(q.includes('concept:teorema-proecirovanii-pryamogo-ugla')); assert.ok(q.every(id=>kc.includes(id)));
  assert.deepEqual(K.qmatrix('rk3:tsph:plane.0'),[],'шаг не из этой темы');
  assert.deepEqual(K.qmatrix('мусор'),[]);
  assert.ok(K.qmatrix('dz:ng1:tri/uznay-kakaya-mn').length); assert.ok(K.qmatrix('dz:ig4:kP').includes('op:link')); assert.ok(K.qmatrix('wb:69:p1s1').length);
  assert.deepEqual(K.qmatrix('dz:ng1:par/sovmeschenie-b'),[],'понятия только из текста типа задачи — ненадёжно');
  /* пустые строки Q-матрицы зафиксированы — регресс будет виден */
  const c=K.qcoverage(), e=Object.fromEntries(Object.entries(c).map(([k,v])=>[k,[v.refs,v.empty]]));
  assert.deepEqual(e,{rk3:[67,0],dz:[139,5],wb:[297,3],'dz-variant':[129,9]});
});

test('ограничения: только из методички, check — предикат ядра или null; ошибки помечены sim', ()=>{
  const cs=g.nodes.filter(n=>n.type==='constraint'); assert.equal(cs.length,5);
  const CORE=require('../lib/rk3/kb.js').CORE;
  for(const c of cs){ assert.ok(CORE.includes(c.text),c.id); assert.ok(c.check===null||/#\w+$/.test(c.check)); assert.ok(K.in(c.id,'enforces').length,c.id); }
  assert.ok(K.out('steptype:rk3/plane.0','enforces').some(e=>e.to==='constraint:right-angle-level'));
  assert.ok(K.out('error:rk3/plane.0/err','violates').some(e=>e.to==='constraint:right-angle-level'));
  const er=g.nodes.filter(n=>n.type==='error'); assert.ok(er.every(n=>[true,false,'unknown'].includes(n.sim)));
  assert.equal(K.node('error:rk3/second/err').sim,true);
});
