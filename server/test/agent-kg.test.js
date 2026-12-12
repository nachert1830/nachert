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
  for(const n of g.nodes) assert.match(n.id,/^(course|topic|steptype|concept|method|op|error|question|ticket|constraint):[a-zA-Z0-9_.\/:-]+$/,n.id);
  /* ошибки ДЗ — по тегам m1… методики (как их помечает Наставник) */
  const tags=P.mistakeTags('ng1',1); assert.ok(tags.some(t=>K.node('error:ng1/'+t)||K.node('error:ng1/tri/'+t)));
});

test('путь от ошибки к понятиям; доля невыводимого зафиксирована', ()=>{
  const er=g.nodes.filter(n=>n.type==='error'), none=er.filter(n=>!K.path(n.id).length);
  assert.ok(K.path('error:rk3/plane.0/err').some(r=>r.id==='concept:teorema-proecirovanii-pryamogo-ugla'));
  for(const n of er) for(const r of K.path(n.id)) assert.ok(['concept','method'].includes(K.node(r.id).type));
  assert.equal(er.length,274,'ошибок в графе (233 текстовых + 41 мутант misc)');
  assert.equal(none.length,26,'ошибок без «лечения» (нет упоминания понятия ни в ошибке, ни в «почему так» шага; 12.12: 32 → 26 — в текст неверного варианта добавлен вопрос и верный ответ)');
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

test('единицы знания (KC)', ()=>{
  const kc=K.kcs(); assert.ok(kc.length>=80&&kc.length<=150,'KC '+kc.length); assert.equal(K.stats().kcs,kc.length);
  for(const id of kc){ const n=K.node(id); assert.ok(['concept','method','op'].includes(n.type)); assert.equal(n.kc,true); assert.equal(n.kc_id,id); }
  /* дубликаты слиты: «Способ замены плоскостей проекций» и построение geo/replace — одна KC */
  assert.equal(K.node('method:sposob-zameny-ploskostey-proekciy').kc_id,K.node('method:geo/replace').kc_id);
  /* KC-опоры — только из устойчивого порядка шагов генератора, без циклов (валидатор), и это KC */
  const ko=g.edges.filter(e=>e.rule==='kc-order'); assert.ok(ko.length>0);
  for(const e of ko){ assert.ok(K.node(e.from).kc&&K.node(e.to).kc); assert.ok(e.support>=3); }
  const some=ko[0].from; assert.ok(K.kcPrerequisites(some).includes(ko[0].to));
});

test('Q-матрица: ссылки migrate.js (lab → события) не пусты для rk3 и dz', ()=>{
  const LM=require('../lib/agent/learner/migrate.js'), kc=new Set(K.kcs()), T0=1765400000000;
  const plans=g.nodes.length&&require('fs').readFileSync(require('path').join(__dirname,'..','..','prep','plans.js'),'utf8');
  const skill=(plans.match(/S\('(\w+)'/)||[])[1];
  const rows=[];
  GEN.TOPICS.forEach((T,i)=>{ rows.push({id:'a'+i,lid:'L',ts:T0+i,e:'res',t:T.id,ok:1,h:0,src:1},{id:'b'+i,lid:'L',ts:T0+i,e:'pred',t:T.id,k:2,ok:1},
    {id:'c'+i,lid:'L',ts:T0+i,e:'expl',t:T.id,k:1,ok:1},{id:'d'+i,lid:'L',ts:T0+i,e:'stp',t:T.id,sd:'s',k:3,n:5,m:'try',h:0}); });
  ['ng1','ng2','ng3','ng4','ng5'].forEach((d,i)=>rows.push({id:'e'+i,lid:'L',ts:T0+i,e:'dzchk',d,ok:1},{id:'f'+i,lid:'L',ts:T0+i,e:'dzs',d,n:1},
    {id:'g'+i,lid:'L',ts:T0+i,e:'stp',t:d,sd:'s',k:2,m:'dz'}));
  rows.push({id:'h',lid:'L',ts:T0,e:'dzq',t:'ng1:'+skill,sd:'s',k:1,q:'next',a:'pick',ok:1},{id:'i',lid:'L',ts:T0,e:'dzt',t:'ng1:'+skill,sd:'s',k:2,ok:1});
  const refs=[...new Set(LM.fromLabRows(rows).map(x=>x.ev.ref))].filter(r=>/^(rk3|dz):/.test(r));
  assert.ok(refs.length>=60,'ссылок '+refs.length);
  for(const r of refs){ const q=K.qmatrix(r); assert.ok(q.length,'пусто: '+r); assert.ok(q.every(x=>kc.has(x)),r); }
  assert.ok(K.qmatrix('rk3:perp:plane.0').includes('concept:teorema-proecirovanii-pryamogo-ugla'));
  assert.deepEqual(K.qmatrix('rk3:tsph:plane.0'),[],'шаг не из этой темы'); assert.deepEqual(K.qmatrix('мусор'),[]); assert.deepEqual(K.qmatrix('wb:ng12:ans'),[]);
  /* ans = объединение KC шагов */
  const ans=K.qmatrix('rk3:perp:ans'); for(let k=1;k<=4;k++) K.qmatrix('rk3:perp:'+k).forEach(x=>assert.ok(ans.includes(x)));
  assert.ok(K.errorsOf('rk3:perp:1').includes('error:rk3:perp:perp_eye_H')); assert.deepEqual(K.errorsOf('мусор'),[]);
  /* пустые строки зафиксированы — регресс будет виден */
  const c=K.qcoverage(), e=Object.fromEntries(Object.entries(c).map(([k,v])=>[k,[v.refs,v.empty]]));
  assert.deepEqual(e,{'rk3:ans':[15,0],'rk3:k':[93,0],'dz:ans':[25,0],'dz:k':[128,26],'dz:ans:навык':[31,4],'wb:ans':[27,0],'wb:k':[298,4]});
});

test('заблуждения misc — узлы error с тем же id, sim: true, шаг, лечение', ()=>{
  const M=require('../lib/agent/misc'), ids=new Set();
  M.SUPPORTED.forEach(t=>(g.kinds[t]&&g.kinds[t].length?g.kinds[t]:[undefined]).forEach(k=>[1,2].forEach(sd=>M.mutants(sd,t,{kind:k}).forEach(m=>ids.add(m.err_id)))));
  assert.ok(ids.size>=40);
  for(const id of ids){ const n=K.node(id); assert.ok(n,id); assert.equal(n.misc_id,id); assert.equal(n.sim,true);
    assert.ok(K.in(n.id,'typical_error').length,id); assert.ok(K.path(n.id).length,'лечение '+id); }
  assert.ok(K.in('error:rk3:tsph:n_pole','typical_error').some(e=>e.from==='steptype:rk3/norm.sph'));
  /* текстовые ошибки не воспроизводятся генератором (пока) */
  assert.ok(g.nodes.filter(n=>n.type==='error'&&!n.misc_id).every(n=>n.sim===false||n.sim==='unknown'));
  assert.ok(g.edges.some(e=>e.type==='same_as'&&e.rule==='desc-overlap'&&e.from==='error:rk3:tcone:cone_n_apex'));
});

test('ограничения: только из методички, check — предикат ядра или null', ()=>{
  const cs=g.nodes.filter(n=>n.type==='constraint'); assert.equal(cs.length,7);
  const CORE=require('../lib/rk3/kb.js').CORE, M=require('../lib/agent/misc'), GAP=require('../../lk/lib/gap.js');
  for(const c of cs){ assert.ok(CORE.includes(c.text),c.id); assert.ok(K.in(c.id,'enforces').length,c.id);
    if(c.check){ const [f,fn]=c.check.split('#'); assert.equal(typeof (/gap\.js$/.test(f)?GAP:M)[fn],'function',c.check); } else assert.equal(c.check,null); }
  assert.ok(K.out('steptype:rk3/plane.0','enforces').some(e=>e.to==='constraint:right-angle-level'));
  assert.ok(K.out('error:rk3/plane.0/err','violates').some(e=>e.to==='constraint:right-angle-level'));
  assert.ok(K.out('error:rk3:perp:len_proj_H','violates').some(e=>e.to==='constraint:natural-size'&&e.rule==='misc-key'));
});

test('вес доверия: у каждого ребра w, код — 1, правило по тексту — меньше; requires по тексту ждут проверки данными', ()=>{
  const {W}=require('../lib/agent/kg/build.js');
  for(const e of g.edges){ assert.ok(e.w>0&&e.w<=1,e.id); if(e.kind_of_evidence==='code') assert.equal(e.w,1); else assert.equal(e.w,W[e.rule],e.id); }
  assert.ok(W.mention<1&&W['best-text-match']<W.mention);
  assert.ok(g.edges.filter(e=>e.type==='requires'&&e.rule==='mention').every(e=>e.verify==='learning-curve'));
});
