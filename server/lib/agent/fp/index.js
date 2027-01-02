/* «Отпечаток ошибки»: по одному-трём замерам с бумажного листа понять, на каком шаге и какую ошибку сделал студент.
   Модели нет: считаем, что получилось бы при каждой ошибке (ng3.js), и взвешиваем догадки по Байесу с учётом неточности линейки.
   Сначала нужен только сам ответ. Ещё один замер просим, лишь когда без него две версии не различить.
     fields(dz, task) → [{id,label,unit,tip}] — с чего начать
     judge({dz, task, variant|given, values, no}) → {kind:'ok'|'guess'|'pick'|'ask'|'unknown', code?, step?, topic?, text, field?, p}
       no — коды, про которые студент сказал «нет, по-другому»; last — больше замеров не будет, решай по тому, что есть.
   Правильных чисел и величины расхождения наружу не отдаём: только «сошлось», версия ошибки, просьба о замере или честное «не понял». */
'use strict';
const SETS={ng1:require('./ng1'),ng2:require('./ng2'),ng3:require('./ng3'),ng4:require('./ng4'),ng5:require('./ng5')};
/* неточность построения и линейки: доли аккуратных, обычных и небрежных листов; мм и градусы */
const NOISE=[[.25,.5,.8],[.45,1,1.5],[.3,2,3]], PRIOR={ok:.4,one:.4,two:.01,other:.5}, SAME=.3, SPAN={'мм':120,'°':90};
const CUT={ok:.6,sure:.99,guess:.9,last:.7,two:.6,proof:.03};
/* инженерная графика: чисел нет, вопросы зависят от варианта (forN) */
Object.assign(SETS,require('./ig'));
const has=dz=>Object.prototype.hasOwnProperty.call(SETS,dz), task=(dz,t,n)=>!has(dz)||!Object.prototype.hasOwnProperty.call(SETS[dz].TASKS,t)?null:n&&SETS[dz].forN?SETS[dz].forN(n,t):SETS[dz].TASKS[t];
/* какие задачи есть в варианте: у ДЗ с разными типами вариантов — tasksOf(n), иначе все */
const tasksOf=(dz,n)=>!has(dz)?[]:SETS[dz].tasksOf?SETS[dz].tasksOf(n):Object.keys(SETS[dz].TASKS);
const pub=f=>({id:f.id,label:f.label,unit:f.unit,tip:f.tip});
const FIRST={c:3}, lead=(T,t)=>T.first||FIRST[t]||1;   /* истинный вид в ДЗ 3 — это сразу три стороны; у других ДЗ число ответов — в самой задаче (first) */
const fields=(dz,t)=>{ const T=task(dz,t); return T?(T.vals||[]).slice(0,lead(T,t)).map(pub):null; };
/* есть ли что мерить: у ДЗ 4 чисел нет, там ошибку находит только рассказ (look.js); judge у таких задач — null */
const counts=(dz,t)=>{ const T=task(dz,t); return !!(T&&T.vals&&T.vals.length); };

const gauss=(x,m,s)=>Math.exp(-.5*((x-m)/s)**2)/(s*2.5066);
const like=(T,x,m)=>NOISE.reduce((s,[w,l,g])=>s+w*T.vals.reduce((p,f)=>x[f.id]==null?p:p*gauss(x[f.id],m[f.id],f.unit==='°'?g:l),1),0);
/* ошибка не из списка: часть замеров она могла не тронуть, остальные — где угодно */
const alien=(T,x,m)=>{ const k=T.vals.filter(f=>x[f.id]!=null); let s=0; for(let b=0;b<(1<<k.length)-1;b++){ let p=1; k.forEach((f,i)=>{ p*=b>>i&1?SAME*gauss(x[f.id],m[f.id],f.unit==='°'?1.5:1):(1-SAME)/SPAN[f.unit]; }); s+=p; } return s; };

/* все догадки для варианта: верно, одна ошибка, две ошибки на разных шагах */
/* num:false — ошибка чисел не меняет (видимость, обводка): судья её не рассматривает, о ней узнаём только из рассказа */
function hyps(T,v,skip){ const C=Object.keys(T.errs).filter(c=>T.errs[c].num!==false&&!(skip||[]).includes(c)), W=C.reduce((s,c)=>s+T.errs[c].w,0)||1, out=[{c:[],w:PRIOR.ok,m:T.run(v).m}];
  /* also — та же ошибка при другом верном выборе (горизонталь через другую вершину): вес пополам */
  for(const c of C){ const al=T.errs[c].also, w=PRIOR.one*T.errs[c].w/W; out.push({c:[c],w:al?w*.6:w,m:T.run(v,new Set([c])).m}); if(al) out.push({c:[c],w:w*.4,m:T.run(v,new Set([c,al])).m}); }
  const P=[]; C.forEach((a,i)=>C.slice(i+1).forEach(b=>{ if(T.errs[a].step!==T.errs[b].step) P.push([a,b,T.errs[a].w*T.errs[b].w]); })); const Q=P.reduce((s,p)=>s+p[2],0)||1;
  for(const [a,b,w] of P) out.push({c:[a,b],w:PRIOR.two*w/Q,m:T.run(v,new Set([a,b])).m});
  return out; }

function weigh(T,v,x,no){ const H=hyps(T,v), ok=H[0].m, drop=h=>h.c.some(c=>(no||[]).includes(c)); let Z=0;
  const L=H.map(h=>{ const p=drop(h)||no&&no.length&&!h.c.length?0:h.w*like(T,x,h.m); Z+=p; return Object.assign({p},h); }), o=PRIOR.other*alien(T,x,ok); Z+=o; if(!(Z>0)) return null;
  L.forEach(h=>h.p/=Z); const by={}; L.forEach(h=>h.c.forEach(c=>{ by[c]=(by[c]||0)+h.p; }));
  return {L, ok:L[0].p, other:o/Z, by:Object.entries(by).sort((a,b)=>b[1]-a[1])}; }

/* какой замер лучше всего разведёт оставшиеся версии: средняя доля пар, которые он различит */
function next(T,W,x){ const left=T.vals.filter(f=>x[f.id]==null); if(!left.length) return null; const top=W.L.filter(h=>h.p>.01).sort((a,b)=>b.p-a.p).slice(0,14); let best=null;
  for(const f of left){ const s=f.unit==='°'?1.5:1; let g=0; top.forEach((a,i)=>top.slice(i+1).forEach(b=>{ if(a.c[0]!==b.c[0]) g+=a.p*b.p*(1-Math.exp(-(((a.m[f.id]-b.m[f.id])/s)**2)/8)); })); if(!best||g>best.g) best={f,g}; }
  return best?best.f:null; }

/* контрольный замер: ответ сошёлся, но есть ошибки, при которых он почти не меняется. Просим одно место, где они видны сразу (на 4 погрешности и больше) */
function proof(T,W,x){ let best=null;
  for(const f of T.vals){ if(x[f.id]!=null) continue; const s=f.unit==='°'?1.5:1, g=W.L.reduce((n,h)=>h.c.length===1&&Math.abs(h.m[f.id]-W.L[0].m[f.id])>=4*s?n+h.p:n,0); if(!best||g>best.g) best={f,g}; }
  return best&&best.g>=CUT.proof?best.f:null; }

const clean=(T,values)=>{ const x={}; for(const f of T.vals){ const r=values&&values[f.id], n=typeof r==='string'?parseFloat(r.replace(',','.')):r; if(typeof n==='number'&&isFinite(n)&&n>=0&&n<=400) x[f.id]=n; } return x; };
const up=s=>s.charAt(0).toUpperCase()+s.slice(1);
const TEXT={ok:'Сошлось.', unknown:'Числа не сходятся, но ни одна знакомая ошибка так не выглядит. Гадать не буду. Пройди шаги с начала и найди первый, где проверка не сойдётся.'};

function judge(q){ const T=task(q.dz,q.task); if(!T||!counts(q.dz,q.task)||!q.given&&!tasksOf(q.dz,+q.variant).includes(q.task)) return null; const v=q.given||SETS[q.dz].given(+q.variant); if(!v) return null;
  const x=clean(T,q.values), first=T.vals.slice(0,lead(T,q.task)), miss=first.find(f=>x[f.id]==null); if(miss) return {kind:'ask', field:pub(miss), text:'Сначала впиши: '+miss.label.toLowerCase()+'.', p:0};
  const no=(q.no||[]).filter(c=>T.errs[c]), W=weigh(T,v,x,no), fin=!!q.last; if(!W) return {kind:'unknown', text:TEXT.unknown, p:0};
  if(W.ok>=CUT.ok){ const k=fin||first.length<T.vals.filter(f=>x[f.id]!=null).length?null:proof(T,W,x); return k?{kind:'ask', field:pub(k), text:'Ответ сошёлся. Померь ещё одно место: иногда ответ верный, а построение — нет.', p:0}:{kind:'ok', text:TEXT.ok, p:W.ok}; }
  const [c,p]=W.by[0]||[null,0], p2=(W.by[1]||[0,0])[1], f=fin?null:next(T,W,x), say=()=>{ const e=T.errs[c]; return {kind:'guess', code:c, step:e.step, topic:e.topic, kg:e.kg||null, text:'Похоже, '+e.did+'.', fix:e.fix, p}; };
  /* по одному числу ошибку не называем, разве что версия почти единственная: один лишний замер дешевле неверного обвинения */
  const extra=T.vals.filter(f=>x[f.id]!=null).length-first.length; if(!fin&&p>=(extra>1?CUT.last:extra?CUT.guess:CUT.sure)) return say();
  if(f) return {kind:'ask', field:pub(f), text:'Числа не сходятся. Чтобы понять, на каком шаге, нужен ещё один замер.', p};
  if(p>=CUT.last) return say();
  /* две версии дают почти одинаковые числа — спрашиваем, что из этого было */
  if(p+p2>=CUT.two&&p2>0){ const o=W.by.slice(0,2).map(([k])=>({code:k, step:T.errs[k].step, topic:T.errs[k].topic, kg:T.errs[k].kg||null, text:up(T.errs[k].did), fix:T.errs[k].fix})).sort((a,b)=>a.step-b.step||(a.code<b.code?-1:1)); return {kind:'pick', text:'Числа не сходятся. Что из этого было у тебя?', options:o, p}; }
  return {kind:'unknown', text:TEXT.unknown, p}; }

module.exports={has,task,tasksOf,fields,counts,judge,hyps,weigh,SETS,CUT,PRIOR,NOISE};
