/* Выдержка из графа предмета вместо всей методики: 1,5–3 тыс. токенов на запрос (у Яндекса нет скидки на кэш промпта).
   Тип шага rk3 → его KC (qmatrix), опоры (prerequisites), типичные ошибки, правила-ограничения — по убыванию важности, пока влезает в бюджет.
   Токены считаются грубо: ≈ 3 символа кириллицы на токен (как оценка в llm.js). */
'use strict';
const KG=require('../kg'), GEN=require('../../rk3/gen');
const tok=s=>Math.ceil(String(s||'').length/3);
const cut=(s,n)=>{ s=String(s||'').replace(/\s+/g,' ').trim(); return s.length>n?s.slice(0,n-1)+'…':s; };
const stemSet=t=>new Set(String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я]+/).filter(w=>w.length>=5).map(w=>w.slice(0,6)));

/* шаблон объяснения типа шага (explain.js, пустой контекст) — корни слов */
const XE=require('../../rk3/explain'), tcache=new Map();
function tmpl(key){ if(tcache.has(key)) return tcache.get(key); const [a,b]=key.split('.'), f=b==null?XE[a]:XE[a]&&XE[a][b]; let r=new Set();
  try{ const x=f({}); r=stemSet([x.goal,...(x.how||[]),x.why,x.chk].join(' ').replace(/<[^>]+>/g,' ')); }catch(e){} tcache.set(key,r); return r; }
/* шаг k задачи темы topic → steptype графа: из типов шагов темы — с наибольшим совпадением корней с шаблоном объяснения (косинус по множествам) */
const memo=new Map();
function stepType(C,k){ const topic=C&&C.q&&C.q.type||C&&C.id; if(!topic) return null; const key=topic+'|'+(C.q.seed||'')+'|'+(C.q.kind||'')+'|'+k; if(memo.has(key)) return memo.get(key);
  const cands=KG.in('topic:rk3/'+topic,'part_of').map(e=>e.from).filter(id=>id.startsWith('steptype:rk3/'));
  const s=C.q.steps[k]; if(!s||!cands.length){ memo.set(key,null); return null; }
  const X=s.x||{}, g=stemSet([X.goal,...(X.how||[]),X.why,X.chk].join(' ')); let best=null, bn=-1;
  cands.forEach((id,i)=>{ const t=tmpl(id.slice('steptype:rk3/'.length)); let c=0; t.forEach(w=>{ if(g.has(w)) c++; }); const sc=c/Math.sqrt((t.size||1)*(g.size||1))+(i===k?1e-3:0); if(sc>bn){ bn=sc; best=id; } });
  memo.set(key,best); return best; }
const refOf=(C,k)=>{ const st=stepType(C,k); return st?'rk3:'+C.q.type+':'+st.slice('steptype:rk3/'.length):null; };

/* facts(C,k) → структура для инструментов: kcs, prerequisites, errors, constraints */
function facts(C,k){ if(C&&C.site) return siteFacts(C,k);
  const st=stepType(C,k), ref=refOf(C,k), kcs=ref?KG.qmatrix(ref):[];
  const node=id=>KG.node(id)||{id,title:id};
  const pre=[...new Set(kcs.flatMap(id=>KG.prerequisites(id)))].filter(id=>!kcs.includes(id));
  const errs=st?KG.out(st,'typical_error').map(e=>node(e.to)):[];
  const cons=st?KG.out(st,'enforces').map(e=>node(e.to)):[];
  const Tp=GEN.TOPICS.find(t=>t.id===(C.q.type||C.id)), topic=Tp?{id:'topic:rk3/'+Tp.id,title:Tp.t,text:String(Tp.idea||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()}:null;
  /* вопросы теории темы (узлы question графа: pre/why/chk из explain.js и kb) — читатель выбирает из них, о чём спросили; разбор ошибки (fin) — нет */
  const questions=topic?questionsOf(topic.id.slice('topic:rk3/'.length)):[];
  return {steptype:st,ref,topic,kcs:kcs.map(node),prerequisites:pre.map(node),errors:errs,constraints:cons,questions}; }
/* задача сайта (sites.js): ref и KC шага — из пакета и графа; типов шагов, ограничений и вопросов теории РК3 тут нет */
function siteFacts(C,k){ const S=require('../sites'), ref=S.stepRef(C.site.t,k), kcs=ref?KG.qmatrix(ref):[], node=id=>KG.node(id)||{id,title:id};
  const pre=[...new Set(kcs.flatMap(id=>KG.prerequisites(id)))].filter(id=>!kcs.includes(id)), errs=ref?KG.errorsOf(ref).map(node):[];
  return {steptype:null, ref, topic:{id:'topic:site/'+C.site.t, title:C.site.title, text:''}, kcs:kcs.map(node), prerequisites:pre.map(node), errors:errs, constraints:[], questions:[]}; }
const qmemo=new Map();
function questionsOf(t){ if(qmemo.has(t)) return qmemo.get(t); const pre='question:rk3/'+t+'/';
  const r=KG.graph().nodes.filter(n=>n.type==='question'&&n.id.startsWith(pre)&&!/\/fin$/.test(n.id)&&n.text).map(n=>({id:n.id,title:n.title,text:n.text}));
  /* билет, в котором тема встречается (условие задачи: «без преобразования чертежа» и т. п.) */
  KG.out('topic:rk3/'+t,'appears_in').forEach(e=>{ const n=KG.node(e.to); if(n&&n.type==='ticket') r.push({id:n.id,title:n.title,text:n.title+'. '+(n.text||'')}); });
  qmemo.set(t,r); return r; }
/* закрытый список для читателя: о чём может быть реплика (id + название) */
const focusList=F=>[].concat(F.topic?[F.topic]:[],F.questions||[],F.kcs,F.constraints,F.prerequisites.slice(0,6)).map(n=>({id:n.id,title:n.title}));

/* build(C, k, P, {max}) — max по умолчанию 3000; рантайм берёт 1400 (вместе с системной частью ≈ 1,5–2 тыс.) → {text, tokens, parts}. P — права ступени (ladder.permit): содержимое шага — только открытое */
function build(C,k,P,o){ o=o||{}; const max=o.max||3000, F=facts(C,k), q=C.q, T=[];
  const add=(s,need)=>{ if(!s) return false; if(tok(T.join('\n')+'\n'+s)>max&&!need) return false; T.push(s); return true; };
  const foc=(o.focus||[]).map(id=>[F.topic].concat(F.questions||[],F.kcs,F.constraints,F.prerequisites).find(n=>n&&n.id===id)).filter(Boolean);
  add('Тема: '+cut(q.cond,400)+'\nШаг '+(k+1)+' из '+q.steps.length+'. Разрешённая ступень подсказки: '+P.name+'.',true);
  if(F.topic&&F.topic.text) add('Идея темы «'+F.topic.title+'»: '+cut(F.topic.text,450),true);
  if(foc.length) add('О чём вопрос студента:\n'+foc.map(n=>'- '+n.title+(n.text&&n.id!==(F.topic&&F.topic.id)?': '+cut(n.text,260):'')).join('\n'),true);
  add('Открыто студенту на этом шаге:\n'+P.open.map(x=>'['+x.rung+'] '+cut(x.text,700)).join('\n'),true);
  add('Единицы знания шага:\n'+F.kcs.map(n=>'- '+n.id+' — '+n.title+(n.text?': '+cut(n.text,180):'')).join('\n')||'—',true);
  if(F.constraints.length) add('Правила-ограничения:\n'+F.constraints.map(n=>'- '+n.title+(n.text?': '+cut(n.text,220):'')).join('\n'));
  if(F.errors.length){ const L=['Типичные ошибки на этом шаге:']; F.errors.forEach(n=>L.push('- '+n.id+' — '+cut(n.text||n.title,200))); for(let i=L.length;i>1;i--){ if(add(L.slice(0,i).join('\n'))) break; } }
  if(F.prerequisites.length){ const L=['Опоры (пререквизиты):']; F.prerequisites.slice(0,12).forEach(n=>L.push('- '+n.id+' — '+n.title+(n.text?': '+cut(n.text,160):''))); for(let i=L.length;i>1;i--){ if(add(L.slice(0,i).join('\n'))) break; } }
  const text=T.join('\n\n'); return {text,tokens:tok(text),facts:F}; }

module.exports={build,facts,focusList,stepType,refOf,tok,questionsOf};
