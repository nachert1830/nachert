/* ═══ Граф предмета (Мармелад-2, слой 1): компилятор кода ядра в типизированный граф свойств — без языковой модели ═══
   Источники только читаются (require / текст файла), ничего не меняется и не пишется на диск:
     РК3  — server/lib/rk3/gen.js (TOPICS, QS, GR, ход генератора), explain.js (x шага: goal/how/why/chk/err), theory.js (DEFS,
            вопросы билета), mastery.js (TICKETS), lk/lib/rk3engine.js (PRE — опоры шагов);
     ДЗ   — server/lib/tutor/pack.js + ng1–5, ig3–6 (план методики, ошибки m1…, вопросы защиты, HOW и STEP_PLAN);
     тетради — wb-ng, wb-ig (шаги задач);
     база Мармелада — server/lib/mm/kb.json (словарь, построения, вопросы теории); lk/lib/gap.js — словарь элементарных операций.
   У каждого узла и ребра: src (файл#ключ) и kind_of_evidence: 'code' — взято из кода как есть; 'rule' — выведено правилом (поле rule):
     mention            — текст узла упоминает понятие/способ (text.js → matcher);
     task-step-order    — шаг B идёт сразу за A во ВСЕХ задачах генератора, где встречается (трасса gen.make по всем видам);
     array-order        — шаги одного объяснения explain.js идут по порядку (x[0] → x[1] → …);
     plan-order         — пункты плана методики ДЗ по порядку; step-order — шаги задачи тетради по порядку (внутри части);
     same-key           — объяснение explain.js с ключом шага РК3, которое генератор не вызывает (csph, esph);
     best-text-match    — ошибка без своего шага привязана к шагу той же темы с наибольшим числом общих основ (≥ 2);
     why-of-step        — ошибку шага лечит то, на что опирается «почему так» этого шага;
     explanation-of-question — неверный вариант вопроса лечит то, что упомянуто в разборе вопроса;
     op-lexicon         — операция gap.js по словам действия в «как начертить» (линия связи, проведи прямую, пересечение, окружность);
     topic-mention      — шаг сам не называет ни понятия, ни способа: берём названные в тексте его задачи (типа, ДЗ — вверх до первой темы с ними);
     title-equal        — same_as: заголовки двух понятий/способов совпадают по основам (с точностью до «способ», «проекций», «линия»).
   id стабильны: по ключам источника (id темы, ключ объяснения, тег m1 ошибки, номер задачи и id шага), где ключа нет — по тексту (slug). */
'use strict';
const vm=require('vm'), fs=require('fs'), path=require('path');
const T=require('./text');

const ROOT=path.join(__dirname,'..','..','..','..');
const F={gen:'server/lib/rk3/gen.js',explain:'server/lib/rk3/explain.js',theory:'server/lib/rk3/theory.js',mastery:'server/lib/rk3/mastery.js',
  engine:'lk/lib/rk3engine.js',pack:'server/lib/tutor/pack.js',mm:'server/lib/mm/kb.json',gap:'lk/lib/gap.js'};
const req=f=>require(path.join(ROOT,f));
const RULE=rule=>({kind_of_evidence:'rule',rule});
const und=s=>String(s==null?'':s).replace(/undefined|NaN/g,'…');
const first=(s,n)=>{ const t=T.norm(s).length?String(s).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim():''; const m=t.match(/^.*?[.!?](\s|$)/); const r=(m?m[0]:t).trim(); return r.length>(n||110)?r.slice(0,(n||110)-1)+'…':r; };

function builder(){ const nodes=new Map(), edges=new Map();
  const node=o=>{ const n=nodes.get(o.id); if(n){ if(o.src&&o.src!==n.src&&!(n.alt_src||[]).includes(o.src)) (n.alt_src=n.alt_src||[]).push(o.src); return n; }
    const m=Object.assign({kind_of_evidence:'code'},o); nodes.set(m.id,m); return m; };
  const edge=(type,from,to,src,o)=>{ const id=type+':'+from+'->'+to; if(edges.has(id)) return edges.get(id);
    const e=Object.assign({id,type,from,to,src,kind_of_evidence:'code'},o||{}); edges.set(id,e); return e; };
  const uniq=base=>{ let id=base, i=2; while(nodes.has(id)) id=base+'-'+(i++); return id; };
  return {nodes,edges,node,edge,uniq,texts:new Map(),how:new Map(),att:new Map(),fixFrom:new Map(),why:new Map(),vocab:[],dropped:[],untyped:{},kinds:{}}; }

/* ── словарь: понятия, способы, операции ── */
function vocab(B){ const keyOf=t=>T.words(T.clean(t)).filter(w=>!T.STOP.has(w)&&w!=='способ').map(T.key5).sort().join(' ');
  const merged=new Map();
  const add=(title,text,src,o)=>{ const isM=/^способ/i.test(title.trim()), k=keyOf(title), type=isM?'method':'concept';
    if(merged.has(type+'|'+k)){ const n=B.node({id:merged.get(type+'|'+k),src}); B.texts.set(n.id,B.texts.get(n.id)+' '+text); return n; }
    const id=B.uniq(type+':'+T.slug(title,6)); merged.set(type+'|'+k,id);
    const n=B.node(Object.assign({id,type,title:title.trim(),text,src,key:k},o||{})); B.texts.set(id,text);
    B.vocab.push({id,key:k,m:T.matcher([T.phraseOf(title,true)])}); return n; };
  const TH=req(F.theory);
  TH.DEFS.forEach(d=>{ const n=add(d.t,d.d,F.theory+'#DEFS['+d.t+']');
    if(d.g==='B'||d.g==='V') B.edge('appears_in',n.id,'ticket:rk3/'+d.g,F.theory+'#DEFS['+d.t+'].g'); });
  const MM=req(F.mm);
  MM.units.filter(u=>u.kind==='term').forEach(u=>add(u.title,u.text,F.mm+'#'+u.id));
  /* построения Мармелада — способы; узнаём по их kw из двух и более слов (одно слово, вроде «параллел», слишком широко) */
  MM.units.filter(u=>u.kind==='construct').forEach(u=>{ const id='method:geo/'+u.id.replace(/^geo:/,'');
    B.node({id,type:'method',title:u.title,text:u.text||'',src:F.mm+'#'+u.id,key:keyOf(u.title)}); B.texts.set(id,u.title+' '+(u.text||''));
    B.vocab.push({id,key:keyOf(u.title),m:T.matcher((u.kw||[]).map(k=>T.phraseOf(k,false)).filter(p=>p.length>=2).concat([T.phraseOf(u.title,true)].filter(p=>p.length>=2)))}); });
  /* способы построения точки ДЗ ИГ (pack.js → HOW) — только по меткам точек (how), не по тексту */
  const P=req(F.pack);
  Object.keys(P.HOW).forEach(k=>{ const id='method:how/'+k; B.node({id,type:'method',title:'Точка '+P.HOW_NAME[k],text:P.HOW[k],src:F.pack+'#HOW.'+k,key:keyOf(P.HOW_NAME[k])}); B.texts.set(id,P.HOW[k]); });
  /* элементарные операции — закрытый словарь gap.js */
  const OPS={line:['Провести прямую через две построенные точки',['проведи прямую','проводим прямую','соедини','соединяем']],
    link:['Линия связи из построенной проекции точки',['линия связи']],
    meet:['Точка на пересечении двух построенных линий',['пересечение','пересекает','пересекаются']],
    arc:['Окружность с центром в построенной точке',['проведи окружность','циркулем','окружность радиуса']]};
  Object.entries(OPS).forEach(([k,[t,lex]])=>{ B.node({id:'op:'+k,type:'op',title:t,src:F.gap+'#'+k}); B.vocab.push({id:'op:'+k,op:true,m:T.matcher(lex.map(x=>T.phraseOf(x,true)))}); });
  return merged; }

/* ── РК3: генератор под трассой ── */
function traceGen(B){ const file=path.join(ROOT,F.gen), src=fs.readFileSync(file,'utf8'), XE=req(F.explain), tag=new WeakMap();
  const wrap=(f,k)=>function(...a){ const r=f.apply(this,a); if(r&&typeof r==='object') tag.set(r,k); return r; };
  const W={}; Object.entries(XE).forEach(([k,v])=>{ if(typeof v==='function') W[k]=k==='fmt'?v:wrap(v,k); else { W[k]=Array.isArray(v)?[]:{}; Object.keys(v).forEach(kk=>{ W[k][kk]=wrap(v[kk],k+'.'+kk); }); } });
  const fn=vm.compileFunction(src,['exports','require','module','__filename','__dirname'],{filename:file}), m={exports:{}}, dir=path.dirname(file);
  fn(m.exports,id=>id==='./explain'?W:require(id.startsWith('.')?path.resolve(dir,id):id),m,file,dir);
  const G=m.exports, kinds={};
  src.split('\n').forEach(l=>{ const d=[...l.matchAll(/GEN\.(\w+)=function/g)]; if(d.length!==1) return; const ks=new Set();
    for(const p of l.matchAll(/pk\(([^)]*)\)/g)) for(const q of p[1].matchAll(/'(\w+)'/g)) ks.add(q[1]); kinds[d[0][1]]=[...ks]; });
  const xp=src.match(/const XPOOL=\{(.*)\};/); if(xp) for(const t of xp[1].matchAll(/(\w+):\[((?:\['\w+','\w+'\],?)+)\]/g)) kinds[t[1]]=[...t[2].matchAll(/\['\w+','(\w+)'\]/g)].map(x=>x[1]);
  const runs=[];
  G.TOPICS.forEach(Tp=>{ (kinds[Tp.id]&&kinds[Tp.id].length?kinds[Tp.id]:[undefined]).forEach(k=>{ const q=G.make(Tp.id,1,false,k); if(!q) return;
    /* шаг без ключа explain (XS в gen.js) — сохраняем его собственный текст: KC по нему (qmatrix по номеру шага) */
    const txt=s=>[s.t,s.x&&s.x.goal,...((s.x&&s.x.how)||[]),s.x&&s.x.why].filter(Boolean).join(' ').replace(/<[^>]+>/g,' ');
    runs.push({topic:Tp.id,kind:k||'',seq:(q.steps||[]).map(s=>s.x&&tag.get(s.x)||null),text:(q.steps||[]).map(s=>s.x&&tag.get(s.x)?null:txt(s))}); }); });
  B.kinds=kinds; B.runs=runs; return {G,XE,runs}; }

function rk3(B){ const {G,XE,runs}=traceGen(B), MA=req(F.mastery), E=req(F.engine), TH=req(F.theory);
  B.node({id:'course:rk3',type:'course',title:'Подготовка к РК3 по начерту',src:F.gen+'#TOPICS',course:'rk3'});
  G.GR.forEach(g=>{ B.node({id:'ticket:rk3/'+g.id,type:'ticket',title:g.t,text:g.s,src:F.gen+'#GR.'+g.id,course:'rk3'}); B.edge('part_of','ticket:rk3/'+g.id,'course:rk3',F.gen+'#GR'); });
  const cnt={}; MA.TICKETS.forEach(t=>['A','B','V'].forEach(p=>{ if(t[p]){ const k=p+'|'+t[p][0]; cnt[k]=(cnt[k]||0)+1; } }));
  G.TOPICS.forEach(Tp=>{ const id='topic:rk3/'+Tp.id, txt=[Tp.t,Tp.sub,Tp.idea,...(Tp.asks||[]),...(Tp.alg||[])].join(' ');
    B.node({id,type:'topic',title:Tp.t,text:T.norm(Tp.idea)?first(Tp.idea.replace(/<[^>]+>/g,''),200):'',src:F.gen+'#TOPICS.'+Tp.id,course:'rk3',of:Tp.of?'topic:rk3/'+Tp.of:undefined,extra:!!Tp.x});
    B.texts.set(id,txt); B.edge('part_of',id,'course:rk3',F.gen+'#TOPICS.'+Tp.id);
    B.edge('appears_in',id,'ticket:rk3/'+Tp.g,F.gen+'#TOPICS.'+Tp.id+'.g',cnt[Tp.g+'|'+Tp.id]?{n:cnt[Tp.g+'|'+Tp.id],n_src:F.mastery+'#TICKETS'}:undefined); });
  Object.entries(E.PRE||{}).forEach(([a,bs])=>bs.forEach(b=>B.edge('requires','topic:rk3/'+a,'topic:rk3/'+b,F.engine+'#PRE.'+a)));
  /* типы шагов — объяснения explain.js (ключ = как в gen.js: XE.plane[0] → plane.0) */
  const keys=[]; Object.entries(XE).forEach(([k,v])=>{ if(k==='fmt') return; if(typeof v==='function') keys.push([k,v]); else Object.keys(v).forEach(kk=>keys.push([k+'.'+kk,v[kk]])); });
  const st={}; keys.forEach(([k,f])=>{ const x=f({}), id='steptype:rk3/'+k; st[k]=id;
    B.node({id,type:'steptype',title:first(und(x.goal)),src:F.explain+'#'+k,course:'rk3'});
    B.texts.set(id,und([x.goal,...(x.how||[]),x.why,x.chk].join(' '))); B.how.set(id,und((x.how||[]).join(' '))); if(x.why) B.why.set(id,[und(x.why),F.explain+'#'+k+'.why']);
    if(x.err){ const e='error:rk3/'+k+'/err'; B.node({id:e,type:'error',title:first(und(x.err)),text:und(x.err),src:F.explain+'#'+k+'.err',course:'rk3'});
      B.edge('typical_error',id,e,F.explain+'#'+k+'.err'); B.texts.set(e,und(x.err)); B.fixFrom.set(e,[[und(x.why),'why-of-step',F.explain+'#'+k+'.why']]); }
    if(x.chk){ const q='question:rk3/'+k+'/chk'; B.node({id:q,type:'question',title:first(und(x.chk)),text:und(x.chk),src:F.explain+'#'+k+'.chk',course:'rk3'});
      B.edge('checks',q,id,F.explain+'#'+k+'.chk'); B.texts.set(q,und(x.chk)); } });
  /* ход генератора: какой шаг в какой теме и что идёт перед чем */
  const pred={}, seen=new Set();
  runs.forEach(r=>{ let prev=null, nx=0; r.seq.forEach(k=>{ if(!k){ nx++; return; } const id=st[k]; seen.add(k);
    B.edge('part_of',id,'topic:rk3/'+r.topic,F.gen+'#make('+r.topic+(r.kind?','+r.kind:'')+')');
    (pred[k]=pred[k]||new Set()).add(prev||''); prev=k; });
    B.untyped[r.topic]=Math.max(B.untyped[r.topic]||0,nx); });
  Object.entries(pred).forEach(([k,ps])=>{ if(ps.size!==1) return; const p=[...ps][0]; if(p&&p!==k) B.edge('requires',st[k],st[p],F.gen+'#make',RULE('task-step-order')); });
  Object.entries(XE).forEach(([k,v])=>{ if(!Array.isArray(v)) return; for(let i=1;i<v.length;i++) B.edge('requires',st[k+'.'+i],st[k+'.'+(i-1)],F.explain+'#'+k,RULE('array-order'));
    if(!v.some((_,i)=>seen.has(k+'.'+i))&&G.TOP(k)) v.forEach((_,i)=>B.edge('part_of',st[k+'.'+i],'topic:rk3/'+k,F.explain+'#'+k,RULE('same-key'))); });
  const ofTopic=t=>[...B.edges.values()].filter(e=>e.type==='part_of'&&e.to==='topic:rk3/'+t&&e.from.startsWith('steptype:')).map(e=>e.from);
  /* вопросы шага (QS: pre/why/fin) и «проверь себя» темы (chk): верный вариант — в вопрос, неверные — заблуждения */
  /* 12.12: вариант ответа без вопроса («Так короче чертить», «h») — не формулировка ошибки; в название — и вопрос */
  const plain=x=>String(x==null?'':x).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim(), cut=(x,n)=>x.length>n?x.slice(0,n-1).trim()+'…':x;
  const quiz=(t,qk,Q,c,src)=>{ const q='question:rk3/'+t+'/'+qk, right=Q.o[c];
    B.node({id:q,type:'question',title:T.norm(Q.q)?String(Q.q).replace(/<[^>]+>/g,''):qk,text:right+'. '+(Q.e||''),src,course:'rk3'}); B.texts.set(q,Q.q+' '+right+' '+(Q.e||''));
    B.edge('checks',q,'topic:rk3/'+t,src);
    Q.o.forEach((o,i)=>{ if(i===c) return; attach(B,{id:'error:rk3/'+t+'/'+qk+'/'+T.slug(o,5),title:'«'+first(o)+'» — неверный ответ на «'+cut(plain(Q.q),70)+'»',text:'На вопрос «'+plain(Q.q)+'» выбрать «'+o+'». Верно: «'+right+'».',src:src+'.o',course:'rk3',kind:'misconception'},o+' '+Q.q,ofTopic(t),
      [[Q.e||'','explanation-of-question',src+'.e']]); }); };
  G.TOPICS.forEach(Tp=>{ const t=Tp.id;
    /* вопрос «от задачи» (q, o, e — функции вида задачи) — по одному на каждый вид генератора */
    ['pre','why','fin'].forEach(qk=>{ const Q=G.QS[t]&&G.QS[t][qk]; if(!Q||Q.q==null) return; const fnQ=typeof Q.q==='function'||typeof Q.o==='function';
      (fnQ?B.kinds[t]||[]:[null]).forEach(k=>{ let R; try{ const tq={kind:k}; R={q:G.QV(Q.q,tq),o:G.QV(Q.o,tq),e:G.QV(Q.e,tq)}; }catch(e){ return; }
        if(Array.isArray(R.o)) quiz(t,qk+(k?'/'+k:''),R,0,F.gen+'#QS.'+t+'.'+qk); }); });
    if(Tp.chk&&Tp.chk.o) quiz(t,'chk',Tp.chk,Tp.chk.c||0,F.gen+'#TOPICS.'+t+'.chk');
    (Tp.traps||[]).forEach(tr=>attach(B,{id:'error:rk3/'+t+'/trap/'+T.slug(tr,5),title:first(tr),text:T.norm(tr)?String(tr).replace(/<[^>]+>/g,''):tr,src:F.gen+'#TOPICS.'+t+'.traps',course:'rk3',kind:'trap'},tr,ofTopic(t),[])); });
  TH.questions().forEach(q=>{ const id='question:rk3/th/'+q.id; B.node({id,type:'question',title:q.q,text:(q.k||[]).join(' '),src:F.theory+'#questions.'+q.id,course:'rk3'});
    B.texts.set(id,q.q+' '+(q.k||[]).join(' ')); q.steps.forEach(s=>B.edge('checks',id,'topic:rk3/'+s,F.theory+'#questions.'+q.id+'.steps'));
    B.edge('appears_in',id,'ticket:rk3/'+q.g,F.theory+'#questions.'+q.id+'.g'); }); }

/* ошибка без своего шага: к шагу темы с наибольшим числом общих основ (≥ 2), иначе — в список непривязанных */
function attach(B,o,text,cands,fix,min){ if(B.nodes.has(o.id)) return; const s=T.sig(text); let best=null, bs=(min||2)-1;
  cands.forEach(c=>{ const v=T.overlap(s,T.sig(B.texts.get(c)||'')); if(v>bs){ bs=v; best=c; } });
  if(!best){ B.dropped.push({id:o.id,src:o.src,text:o.text,why:'нет шага с ≥ '+(min||2)+' общими основами'}); return; }
  B.node(Object.assign({type:'error'},o)); B.texts.set(o.id,o.text); B.att.set(o.id,best); B.edge('typical_error',best,o.id,o.src,Object.assign(RULE('best-text-match'),{score:bs}));
  if(fix&&fix.length) B.fixFrom.set(o.id,fix); }

/* ── ДЗ: план методики — типы шагов ── */
function dz(B){ const P=req(F.pack);
  const course=dz=>/^ng/.test(dz)?'dz-ng':'dz-ig';
  B.node({id:'course:dz-ng',type:'course',title:'Начерт · домашние задания',src:F.pack+'#DZS',course:'dz-ng'});
  B.node({id:'course:dz-ig',type:'course',title:'Инженерная графика · домашние задания',src:F.pack+'#DZS',course:'dz-ig'});
  const plan=(arr,topic,pref,src,c)=>{ let prev=null; return (arr||[]).map((x,i)=>{ const id=B.uniq('steptype:'+pref+'/'+T.slug(x.t,4));
    B.node({id,type:'steptype',title:x.t,text:x.d||'',src:src+'['+x.t+']',course:c}); B.texts.set(id,[x.t,x.d,x.why].join(' ')); B.how.set(id,x.d||'');
    B.edge('part_of',id,topic,src); if(prev) B.edge('requires',id,prev,src,RULE('plan-order'));
    if(x.why) B.why.set(id,[x.why,src+'['+x.t+'].why']); prev=id; return id; }); };
  const errs=(list,from,pref,cands,src,c)=>list.forEach((t,i)=>{ const tag='m'+(from+i+1), id='error:'+pref+'/'+tag;
    attach(B,{id,title:first(t),text:t,src:src+'['+i+']',course:c,tag},t,cands,[]);
    const st=B.att.get(id), w=st&&B.why.get(st); if(w) B.fixFrom.set(id,[[w[0],'why-of-step',w[1]]]); });
  const quest=(list,topic,pref,src,c)=>(list||[]).forEach(q=>{ const id=B.uniq('question:'+pref+'/'+T.slug(q,5)); B.node({id,type:'question',title:first(q,160),text:q,src,course:c}); B.texts.set(id,q); B.edge('checks',id,topic,src); });
  P.dzList.filter(d=>!/^wb-/.test(d)).forEach(d=>{ const p=P.pack(d), m=p.method, c=course(d), top='topic:'+d, js='server/lib/tutor/'+d+'.json';
    B.node({id:top,type:'topic',title:P.courseLabel(d)+': '+p.title,text:m.essence,src:js+'#method',course:c}); B.texts.set(top,m.essence+' '+m.idea); B.edge('part_of',top,'course:'+c,F.pack+'#DZS');
    quest(m.defense,top,d+'/def',js+'#method.defense',c);
    if(P.isNg(d)){ const all=[];
      Object.entries(m.types||{}).forEach(([t,Ty])=>{ const tt=top+'/'+t, v=Object.values(p.variants).find(v=>v.type===t);
        B.node({id:tt,type:'topic',title:(v?v.title:t),text:Ty.idea||'',src:js+'#method.types.'+t,course:c}); B.texts.set(tt,Ty.idea||''); B.edge('part_of',tt,top,js+'#method.types.'+t);
        all.push(...plan(Ty.plan,tt,d+'/'+t,js+'#method.types.'+t+'.plan',c)); });
      Object.entries(m.types||{}).forEach(([t,Ty])=>{ const tt=top+'/'+t, mine=[...B.edges.values()].filter(e=>e.type==='part_of'&&e.to===tt).map(e=>e.from);
        errs(Ty.mistakes||[],m.mistakes.length,d+'/'+t,mine,js+'#method.types.'+t+'.mistakes',c);
        quest(Ty.defense,tt,d+'/'+t+'/def',js+'#method.types.'+t+'.defense',c); quest(Ty.check,tt,d+'/'+t+'/chk',js+'#method.types.'+t+'.check',c); });
      errs(m.mistakes,0,d,all,js+'#method.mistakes',c); }
    else { const ids=plan(m.plan,top,d,js+'#method.plan',c); errs(m.mistakes,0,d,ids,js+'#method.mistakes',c); quest(m.check,top,d+'/chk',js+'#method.check',c);
      /* способ построения точек (how) → пункт плана по STEP_PLAN */
      const SP={given:null,anal:null,axis:0,body:0,kP:[1,2],kLines:3,erase:3,secL:4,secV:[4,5],aa:4,aa2:[4,5],dims:6,sheet:5};
      Object.values(p.variants).forEach(v=>(v.steps||[]).forEach(s=>(s.points||[]).forEach(pt=>{ if(pt.how==null||SP[s.id]==null) return;
        [].concat(SP[s.id]).forEach(i=>{ if(ids[i]) B.edge('uses_method',ids[i],'method:how/'+pt.how,js+'#variants.steps['+s.id+'].points.how',{via:F.pack+'#STEP_PLAN.'+s.id}); }); }))); } }); }

/* ── тетради: шаги задач ── */
function wb(B){ const P=req(F.pack);
  ['wb-ng','wb-ig'].forEach(d=>{ const p=P.pack(d); if(!p) return; const c=d, js='server/lib/tutor/'+d+'.json';
    B.node({id:'course:'+d,type:'course',title:p.title,src:js,course:c});
    Object.entries(p.variants).forEach(([n,v])=>{ const sec=(v.title.match(/·\s*(s\d+)/)||[])[1], top='topic:'+d+'/'+n, up=sec?'topic:'+d+'/'+sec:'course:'+d;
      if(sec&&!B.nodes.has(up)){ B.node({id:up,type:'topic',title:p.label+' · раздел '+sec,src:js+'#variants.*.title',course:c}); B.edge('part_of',up,'course:'+d,js+'#variants.*.title'); }
      B.node({id:top,type:'topic',title:v.title,text:v.task||'',src:js+'#variants.'+n,course:c}); B.texts.set(top,(v.task||'')+' '+(v.note||'')); B.edge('part_of',top,up,js+'#variants.'+n);
      const by={}; (v.steps||[]).forEach((s,i)=>{ const id='steptype:'+d+'/'+n+'/'+s.id; by[s.id]=id;
        B.node({id,type:'steptype',title:s.title,text:s.short||'',src:js+'#variants.'+n+'.steps.'+s.id,course:c}); B.texts.set(id,[s.title,s.idea,s.short].join(' ')); B.how.set(id,s.short||'');
        B.edge('part_of',id,top,js+'#variants.'+n+'.steps.'+s.id);
        const m=s.id.match(/^p(\d+)s(\d+)$/), prev=m?(+m[2]>1?'p'+m[1]+'s'+(m[2]-1):null):(i>0?v.steps[i-1].id:null);
        if(prev&&by[prev]) B.edge('requires',id,by[prev],js+'#variants.'+n+'.steps',RULE('step-order')); }); }); }); }

/* ── вопросы теории базы Мармелада ── */
function mmTheory(B){ const MM=req(F.mm); MM.units.filter(u=>u.kind==='theory').forEach(u=>{ const id='question:mm/'+u.id.replace(':','-');
  B.node({id,type:'question',title:u.title,text:u.text.slice(0,400),src:F.mm+'#'+u.id,course:'mm'}); B.texts.set(id,u.title+' '+u.text+' '+(u.kw||[]).join(' ')); }); }

/* ── упоминания: шаг → понятие/способ/операция, ошибка → что лечит, вопрос → что проверяет, способ → понятие ── */
function link(B){ const V=B.vocab.filter(v=>!v.op), OPS=B.vocab.filter(v=>v.op), typeOf=id=>B.nodes.get(id).type, bare=[];
  /* part_of по источнику — один раз (link их не добавляет), порядок вставки сохранён */
  const PO=new Map(); for(const e of B.edges.values()) if(e.type==='part_of') (PO.get(e.from)||PO.set(e.from,[]).get(e.from)).push(e);
  const hits=(text,self)=>{ const ws=T.words(text); return V.filter(v=>v.id!==self&&v.m(ws)).map(v=>v.id); };
  [...B.nodes.values()].forEach(n=>{ const txt=B.texts.get(n.id)||'';
    if(n.type==='steptype'){ let h=hits(txt), rule='mention', src=n.src;
      /* шаг сам ничего не называет («Совмещение: B₀») — берём то, что названо в его задаче/типе (слабее: правило topic-mention) */
      let cur=n.id; while(!h.length){ const up=(PO.get(cur)||[]).find(e=>B.nodes.get(e.to).type==='topic'); if(!up) break;
        cur=up.to; h=hits(B.texts.get(cur)||''); rule='topic-mention'; src=B.nodes.get(cur).src; }
      if(!h.length) bare.push(n.id);
      h.forEach(v=>B.edge(typeOf(v)==='method'?'uses_method':'requires',n.id,v,src,RULE(rule)));
      const ws=T.words(B.how.get(n.id)||''); OPS.forEach(o=>{ if(o.m(ws)) B.edge('uses_op',n.id,o.id,n.src,RULE('op-lexicon')); }); }
    else if(n.type==='error'){ hits(txt).forEach(v=>B.edge('fixes',n.id,v,n.src,RULE('mention')));
      (B.fixFrom.get(n.id)||[]).forEach(([t,rule,src])=>hits(t).forEach(v=>B.edge('fixes',n.id,v,src,RULE(rule)))); }
    else if(n.type==='question') hits(txt).forEach(v=>B.edge('checks',n.id,v,n.src,RULE('mention')));
    else if(n.type==='method'&&n.id.startsWith('method:how/')) hits(txt,n.id).forEach(v=>{ if(typeOf(v)==='concept') B.edge('requires',n.id,v,n.src,RULE('mention')); }); });
  bare.forEach(id=>prune(B,id,'шаг не называет ни понятия, ни способа — и его задача тоже')); }

/* убрать шаг, к которому нечего привязать: порядок соседей сохраняем (A → шаг → B даёт A → B), его ошибки уходят вместе с ним */
function prune(B,id,why){ const n=B.nodes.get(id), inc=[...B.edges.values()].filter(e=>e.from===id||e.to===id);
  const before=inc.filter(e=>e.type==='requires'&&e.from===id&&B.nodes.get(e.to).type==='steptype'), after=inc.filter(e=>e.type==='requires'&&e.to===id);
  after.forEach(a=>before.forEach(b=>B.edge('requires',a.from,b.to,a.src,RULE(a.rule))));
  inc.forEach(e=>B.edges.delete(e.id)); B.nodes.delete(id); B.dropped.push({id,src:n.src,text:n.title,why});
  inc.filter(e=>e.type==='typical_error'&&e.from===id).forEach(e=>{ if(![...B.edges.values()].some(x=>x.type==='typical_error'&&x.to===e.to)) prune(B,e.to,'ошибка убранного шага'); }); }

/* ── same_as: один приём под разными заголовками (словарь Мармелада, теория РК3, построения) ── */
/* равные основы заголовков (без «способ»); лишними могут быть только слова, не меняющие приём («Замена плоскостей» = «Способ замены
   плоскостей проекций», «Линия пересечения поверхностей» = «Пересечение поверхностей»; но «Поверхность вращения» ≠ «Соосные поверхности
   вращения»). Способы ИГ (how) — не заголовки, а метки точек: не сравниваем */
const GENERIC=new Set(['проек','линия']);   /* слово, которое не меняет приём: «… проекций», «Линия …» */
function sameAs(B){ const vs=[...B.nodes.values()].filter(n=>(n.type==='concept'||n.type==='method')&&n.key&&!n.id.startsWith('method:how/')).sort((a,b)=>a.id<b.id?-1:1);
  for(let i=0;i<vs.length;i++) for(let j=i+1;j<vs.length;j++){ const a=new Set(vs[i].key.split(' ')), b=new Set(vs[j].key.split(' '));
    const [s,l]=a.size<=b.size?[a,b]:[b,a]; if(!s.size||[...s].some(x=>!l.has(x))||[...l].some(x=>!s.has(x)&&!GENERIC.has(x))||(l.size>s.size&&s.size<2)) continue;
    B.edge('same_as',vs[i].id,vs[j].id,vs[i].src+' ~ '+vs[j].src,RULE('title-equal')); } }

/* ── ограничения (constraint-based modeling): только те, что записаны в методичке РК3 (kb.js → CORE); check — предикат ядра, если есть:
   gap.js#onC (точка на линии / линии связи), misc#diagnose (узнаёт нарушение по числу, точкам, нормали студента) ──
   enforces: шаг, в «как начертить» которого видно это ограничение (точный образец записи); violates: ошибка, в тексте которой видно нарушение,
   и мутант misc по семейству своего ключа (FOOT/«…_swap_hf» — прямой угол, LEN — натуральная величина, second_ — точка, n_/…_n_/lem_S — нормаль) */
const DIAG='server/lib/agent/misc/index.js#diagnose';
const CONS=[
  {id:'link',t:'Две проекции точки лежат на одной линии связи',core:'Две проекции точки лежат на одной линии связи',check:F.gap+'#onC',
    en:{m:['линия связи']},vi:{m:['линия связи'],re:/строго (под|над)/}},
  {id:'point-on-line',t:'Точка на прямой: её проекции — на одноимённых проекциях прямой',core:'Точка принадлежит прямой, если её проекции лежат на одноимённых проекциях прямой',check:F.gap+'#onC',
    en:{m:['одноимённых проекциях']},vi:{m:['одноимённых проекциях']}},
  {id:'right-angle-level',t:'Прямой угол виден только у прямой уровня: h′ ⟂ a′ на π₁, f″ ⟂ a″ на π₂',core:'h′ ⟂ a′, f″ ⟂ a″',check:DIAG,mk:/^perp_|_swap_hf$/,
    en:{re:/(^|[^A-Za-z])h′\s*⟂|(^|[^A-Za-z])f″\s*⟂/},vi:{re:/h″\s*⟂|f′\s*⟂|прямой угол[^.]{0,60}(искаж|не виден)/}},
  {id:'normal-hf',t:'Нормаль к плоскости: n′ ⟂ h′, n″ ⟂ f″',core:'n′ ⟂ h′, n″ ⟂ f″',check:null,
    en:{re:/n′\s*⟂\s*h′|n″\s*⟂\s*f″/},vi:{re:/n″\s*⟂\s*h″|n′\s*⟂\s*f′|h″\s*⟂\s*n″/}},
  {id:'point-on-surface',t:'Точка поверхности лежит на её линии (параллели, образующей)',core:'Точка принадлежит поверхности, если лежит на линии этой поверхности',check:DIAG,mk:/^second_/,
    en:{concept:'concept:tochka-poverhnosti'},vi:{concept:'concept:tochka-poverhnosti'}},
  {id:'natural-size',t:'Натуральная величина отрезка — гипотенуза прямоугольного треугольника (катет — проекция, второй — разность высот)',
    core:'натуральная величина отрезка AB — гипотенуза прямоугольного треугольника',check:DIAG,mk:/^len_proj|^tri_wrong_leg$/,
    en:{m:['прямоугольный треугольник']},vi:{re:/по проекции|укороч|Δy вместо Δz|катет[^.]{0,30}вместо/}},
  {id:'normal-rev',t:'Нормаль поверхности вращения лежит в плоскости меридиана и пересекает ось',core:'Нормаль к поверхности вращения лежит в плоскости меридиана и пересекает ось',
    check:DIAG,mk:/^n_|_n_|^lem_S/,en:{m:['плоскости меридиана','меридиональная плоскость','нормаль через центр']},vi:{re:/нормал[^.]{0,40}через (центр|вершин|полюс)|через центр тора/}}];
function constraints(B){ const CORE=req('server/lib/rk3/kb.js').CORE, nodes=[...B.nodes.values()];
  const test=(d,txt,id,rel)=>(d.m&&T.matcher(d.m.map(x=>T.phraseOf(x,true)))(T.words(txt)))||(d.re&&d.re.test(txt))
    ||(d.concept&&[...B.edges.values()].some(e=>e.from===id&&e.to===d.concept&&e.type===rel));
  CONS.forEach(c=>{ if(!CORE.includes(c.core)) return; const id='constraint:'+c.id;
    B.node({id,type:'constraint',title:c.t,text:c.core,check:c.check,src:'server/lib/rk3/kb.js#CORE «'+c.core.slice(0,40)+'»'});
    nodes.forEach(n=>{ if(n.type==='steptype'&&test(c.en,B.how.get(n.id)||'',n.id,'requires')) B.edge('enforces',n.id,id,n.src,RULE(c.en.concept?'via-concept':'constraint-pattern'));
      if(n.type!=='error') return;
      if(n.misc_id&&c.mk&&c.mk.test(n.misc_id.split(':')[2])) B.edge('violates',n.id,id,n.src,RULE('misc-key'));
      else if(test(c.vi,B.texts.get(n.id)||'',n.id,'fixes')) B.edge('violates',n.id,id,n.src,RULE(c.vi.concept?'via-concept':'constraint-pattern')); }); }); }

/* ── заблуждения-мутанты (server/lib/agent/misc): та же задача ядра, решённая с одной типовой ошибкой — воспроизводимы генератором ──
   Список — mutants() на сидах 1–2 каждого вида темы (своего перечня у misc нет). Узел error:<err_id> (поле misc_id = err_id, sim: true);
   шаг — best-text-match по desc среди шагов темы своего семейства ключа (FAM; ≥ 1 общей основы); лечение — упоминания в desc и в «почему так» шага */
const MISC='server/lib/agent/misc/index.js';
/* семейство ключа мутанта (по таблицам misc: FOOT, LEN, tanMutants) → какие шаги explain.js он портит */
const FAM=[[/^perp_|_swap_hf$/,/^plane\./],[/^len_proj|^tri_wrong_leg$/,/^plane\.3$|^layOff$/],[/^second_/,/^second/],[/^n_|_n_|^lem_S/,/^norm\./]];
function misc(B){ let M; try{ M=req(MISC); }catch(e){ return; } const seen=new Map();
  M.SUPPORTED.forEach(t=>(B.kinds[t]&&B.kinds[t].length?B.kinds[t]:[undefined]).forEach(k=>[1,2].forEach(sd=>(M.mutants(sd,t,{kind:k})||[]).forEach(m=>{ if(!seen.has(m.err_id)) seen.set(m.err_id,{t,desc:m.desc}); }))));
  [...seen.keys()].sort().forEach(id=>{ const {t,desc}=seen.get(id), key=id.split(':')[2], all=[...B.edges.values()].filter(e=>e.type==='part_of'&&e.to==='topic:rk3/'+t&&e.from.startsWith('steptype:')).map(e=>e.from);
    const fam=FAM.find(f=>f[0].test(key)), cands=fam?all.filter(x=>fam[1].test(x.slice(13))):all;
    attach(B,{id:'error:'+id,misc_id:id,title:desc,text:desc,src:MISC+'#DESC.'+key,course:'rk3',kind:'mutant',sim:true},desc,cands,[],1);
    const st=B.att.get('error:'+id), w=st&&B.why.get(st); if(w) B.fixFrom.set('error:'+id,[[w[0],'why-of-step',w[1]]]); }); }
/* мутант = текстовая ошибка той же темы, если у них ≥ 3 общих значимых основ (правило desc-overlap) */
function miscSame(B){ const es=[...B.nodes.values()].filter(n=>n.type==='error');
  /* индексы рёбер один раз (same_as ниже их не меняет): было O(ошибок² × рёбер) — 2 с холодного старта первого /api/agent/ev */
  const te=new Map(), po=new Map(); for(const e of B.edges.values()){ if(e.type==='typical_error'&&!te.has(e.to)) te.set(e.to,e.from); if(e.type==='part_of') (po.get(e.from)||po.set(e.from,[]).get(e.from)).push(e.to); }
  const tcache=new Map(), topicOf=id=>{ if(!tcache.has(id)){ const st=te.get(id); tcache.set(id,st!=null?(po.get(st)||[]):[]); } return tcache.get(id); };
  es.filter(n=>n.misc_id).forEach(m=>{ const ts=new Set(topicOf(m.id)), a=T.sig(m.text);
    es.filter(n=>!n.misc_id&&n.course==='rk3'&&topicOf(n.id).some(t=>ts.has(t))).forEach(n=>{ const v=T.overlap(a,T.sig(B.texts.get(n.id)||''));
      if(v>=3) B.edge('same_as',m.id,n.id,m.src,Object.assign(RULE('desc-overlap'),{score:v})); }); }); }

/* ── sim: мутанты misc — true (воспроизводятся генератором); текстовые ошибки — false (ошибка в словах/теории) или unknown.
   sim_hint — пометка по тексту (правило sim-lexicon), может ли ошибка в принципе стать мутантом: для отдельной сессии ── */
const SIM_T=/вместо|перепут|радиус|катет|отлож|циркул|Δ|дальн|нижн|верхн|ближн|через центр|на глаз|не той|не тот|другом порядке|по проекции|укороч|h″\s*⟂|f′\s*⟂/i;
const SIM_F=/определени|теори|формулиров|называ|словами/i;
function sim(B){ B.nodes.forEach(n=>{ if(n.type!=='error'||n.misc_id) return; const t=B.texts.get(n.id)||n.text||'';
  n.sim=SIM_F.test(t)?false:'unknown'; n.sim_hint=SIM_F.test(t)?false:SIM_T.test(t)?true:'unknown'; n.sim_rule='sim-lexicon'; }); }

/* ── единицы знания (KC): понятия, способы, операции, на которые опирается хоть один шаг; same_as склеивает в одну KC.
   kc: true — узел-KC; kc_id — к какой KC относится узел (у дубликата — канонический) ── */
function kcs(B){ const V=[...B.nodes.values()].filter(n=>n.type==='concept'||n.type==='method'||n.type==='op'), par=new Map(V.map(n=>[n.id,n.id]));
  const find=x=>par.get(x)===x?x:find(par.get(x)), rank=id=>(id.startsWith('concept:')?0:id.startsWith('method:geo/')?1:2)+':'+id;
  [...B.edges.values()].filter(e=>e.type==='same_as'&&par.has(e.from)&&par.has(e.to)).forEach(e=>{ const a=find(e.from), b=find(e.to); if(a===b) return; if(rank(a)<rank(b)) par.set(b,a); else par.set(a,b); });
  const used=new Set([...B.edges.values()].filter(e=>B.nodes.get(e.from).type==='steptype'&&(e.type==='requires'||e.type==='uses_method'||e.type==='uses_op')&&e.rule!=='topic-mention').map(e=>find(e.to)));
  V.forEach(n=>{ const c=find(n.id); n.kc_id=c; n.kc=c===n.id&&used.has(c); }); }
/* KC шага → KC шага, который на него опирается: пара (a из предшественника, b из шага) по всем рёбрам порядка шагов;
   берём a → b, только если пара встретилась ≥ 3 раз и обратной не было ни разу (устойчиво во всех задачах); операции не участвуют; циклы не допускаем */
const ORDER=new Set(['task-step-order','array-order']);   /* порядок, общий для всех задач генератора; планы ДЗ и задачи тетради — по одной, не устойчиво */
function kcOrder(B){ const N=B.nodes, E=[...B.edges.values()], kcOf=new Map();
  const ks=id=>{ if(kcOf.has(id)) return kcOf.get(id); const r=new Set(E.filter(e=>e.from===id&&(e.type==='requires'||e.type==='uses_method'||e.type==='uses_op')&&e.rule!=='topic-mention'&&N.get(e.to)&&N.get(e.to).kc_id).map(e=>N.get(e.to).kc_id).filter(k=>N.get(k).kc)); kcOf.set(id,r); return r; };
  const sup=new Map();
  E.filter(e=>e.type==='requires'&&ORDER.has(e.rule)&&N.get(e.to).type==='steptype').forEach(e=>{ const S=ks(e.from), P=ks(e.to);
    P.forEach(a=>{ if(S.has(a)) return; S.forEach(b=>{ if(P.has(b)) return; const k=a+'|'+b; sup.set(k,(sup.get(k)||0)+1); }); }); });
  const out=new Map(), reach=(x,y,seen)=>{ if(x===y) return true; seen=seen||new Set(); if(seen.has(x)) return false; seen.add(x); return (out.get(x)||[]).some(z=>reach(z,y,seen)); };
  [...sup.entries()].filter(([k,n])=>{ const [a,b]=k.split('|'); return n>=3&&!sup.has(b+'|'+a)&&!a.startsWith('op:')&&!b.startsWith('op:'); }).sort((x,y)=>y[1]-x[1]||(x[0]<y[0]?-1:1)).forEach(([k,n])=>{ const [a,b]=k.split('|');
    if(reach(a,b)) return; (out.get(b)||out.set(b,[]).get(b)).push(a); B.edge('requires',b,a,'kg#kcOrder',Object.assign(RULE('kc-order'),{support:n})); }); }

/* ── вес доверия ребра w: код — 1, выведенное правилом — меньше. Одна таблица на весь граф ──
   verify: 'learning-curve' — requires, выведенные по тексту: их подтвердят или снимут данные (кривые обучения) */
const W={code:1,'task-step-order':0.9,'array-order':0.9,'misc-key':0.9,'plan-order':0.8,'step-order':0.8,'title-equal':0.8,'same-key':0.7,
  'constraint-pattern':0.7,mention:0.6,'why-of-step':0.5,'explanation-of-question':0.5,'via-concept':0.5,'op-lexicon':0.5,'kc-order':0.5,
  'best-text-match':0.4,'desc-overlap':0.4,'topic-mention':0.3};
const VERIFY=new Set(['mention','topic-mention','kc-order']);
function weigh(B){ B.edges.forEach(e=>{ e.w=e.kind_of_evidence==='code'?W.code:W[e.rule]; if(e.type==='requires'&&VERIFY.has(e.rule)) e.verify='learning-curve'; }); }

function build(){ const B=builder();
  vocab(B); rk3(B); dz(B); wb(B); mmTheory(B); misc(B); link(B); sameAs(B); miscSame(B); constraints(B); sim(B); kcs(B); kcOrder(B); weigh(B);
  const V=B.vocab.filter(v=>!v.op);
  return {nodes:[...B.nodes.values()],edges:[...B.edges.values()],dropped:B.dropped,untyped:B.untyped,kinds:B.kinds,
    runs:B.runs,hits:text=>{ const ws=T.words(text); return V.filter(v=>v.m(ws)).map(v=>v.id).concat(B.vocab.filter(v=>v.op&&v.m(ws)).map(v=>v.id)); }}; }

module.exports={build,F,W};
