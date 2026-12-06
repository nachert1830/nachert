/* ═══ Движок подготовки к РК3 (docs/RK3-ENGINE.md) ═══
   Один файл для сайта (self.RK3E, new/index.html → раздел РК3) и сервера (require: подгонка параметров по всем студентам,
   server/lib/lab → GET /api/lab/rk3fit). Чистые функции, без DOM. Проверка — server/test/rk3engine.test.js.

   Что внутри — алгоритмы из других областей, собранные под одну цель «больше задач билета в день РК3 за меньше минут»:
   1. Память — модель активации ACT-R (когнитивная психология; Pavlik & Anderson 2005, 2008): каждая попытка оставляет след,
      след угасает по степенному закону, а скорость угасания зависит от того, насколько свежо было знание в момент практики —
      поэтому повтор «подряд» почти ничего не добавляет, а повтор через паузу — много (эффект интервалов сам выходит из формулы).
   2. Сила студента и сила по шагу — рейтинг Эло (шахматы; Pelánek 2016 — для обучения): после каждой задачи рейтинг сдвигается
      на разницу «что вышло − что предсказывали». Общий θ — способность студента, ψ — его отдельная сила в этом шаге.
   3. Иерархия навыков: фигура на прямой и вершина опираются на перпендикуляр — успех на них засчитывается и перпендикуляру,
      а готовность фигуры ограничена готовностью перпендикуляра.
   4. Готовность «на X %» — ожидаемая доля решённых задач билета в день РК3: вероятность по каждому шагу × частота его типа
      в реальных билетах (docs/RK3-WORLD-CLASS.md; server/lib/rk3/mastery.js → TICKETS, совпадение проверяет тест).
   5. Выбор задачи — управление с прогнозирующей моделью (MPC, как у автопилота): для каждого кандидата (шаг × лёгкая/трудная)
      движок проигрывает оба исхода («сошлось» / «не сошлось») до дня РК3 и считает, на сколько вырастет готовность в день
      экзамена за минуту работы. Берёт лучший ход.
   6. Неуверенность — выборка Томпсона (рекламные и рекомендательные системы): где о студенте мало данных, прогноз слегка
      «встряхивается», чтобы движок не залипал на одном шаге. Встряска детерминирована (зерно — день и число попыток):
      кнопка не прыгает при перерисовке.
   7. Правила из исследований обучения поверх расчёта: «не сошлось — ещё одна новая задача того же шага, пока не получится»
      (Rawson & Dunlosky, переучивание до критерия); после чистого решения шаг сегодня не повторять (интервалы);
      досмотрел разбор — сразу «реши сам» (затухающие примеры); подряд — разные части билета (перемешивание).
   8. Учится на всех: fit() подгоняет параметры логистической регрессией по анонимным событиям всех студентов
      (таблица lab), с отложенной выборкой — новые параметры берутся, только если предсказывают лучше стартовых.

   Данные шага — как у раздела РК3 (localStorage rk3p): st = {ok: день, w: день досмотра, sol, d, h,
   r: [[день, сошлось 1/0, подсказок, трудная 0/1, секунд, источник]]}, источник: 1 — число с листа, 0 — самооценка, 2 — пробный РК3.
   Старые записи [день, сошлось, подсказок] читаются как раньше. */
(function(root,factory){ const M=factory(); if(typeof module==='object'&&module.exports) module.exports=M; else { root.RK3E=M; try{ root.dispatchEvent(new Event('rk3e-ready')); }catch(e){} } })(typeof self!=='undefined'?self:this,function(){
'use strict';

/* ── шаги, части билета, опоры ── */
const IDS=['perp','fig','apex','tsph','tcone','ttor','lsurf','proj','pl','csph','esph'];
const GROUP={perp:'A',fig:'A',apex:'A',tsph:'B',tcone:'B',ttor:'B',lsurf:'V',proj:'V',pl:'V',csph:'V',esph:'V'};
const PRE={fig:['perp'],apex:['perp']};
/* сколько раз тип встретился в части билета (9 билетов 2024/25, mastery.js → TICKETS) */
const COUNT={A:{n:9,c:{fig:6,apex:3}},B:{n:7,c:{tcone:3,tsph:2,ttor:2}},V:{n:7,c:{proj:4,lsurf:2,csph:1,pl:0,esph:0}}};
const SMOOTH=0.25;   /* типы, которых нет в 9 билетах, — не ноль: в комплекте кафедры они могут быть */
function freq(){ const F={A:{},B:{},V:{}};
  Object.keys(COUNT).forEach(P=>{ const C=COUNT[P], ids=Object.keys(C.c), den=C.n+SMOOTH*ids.length; ids.forEach(id=>{ F[P][id]=(C.c[id]+SMOOTH)/den; }); });
  return F; }
const FREQ=freq();
const weight=id=>{ const P=GROUP[id]; return P&&FREQ[P][id]||0; };

/* ── параметры: стартовые (подобраны по «историям» в тесте), сервер может прислать подогнанные по всем студентам ── */
const DEF={
  b:0.9, k:1.5, eps:0.1,                  /* p = σ(b + β + θ + ψ + H·трудная + k·A), A — активация памяти шага */
  c:0.25, alpha:0.3,                     /* угасание следа: d = c·e^A(в момент практики) + alpha (ACT-R) */
  H:-0.55,                                /* трудная задача труднее */
  beta:{perp:0.35,fig:0.05,apex:-0.1,tsph:0.3,tcone:0.1,ttor:-0.3,lsurf:0,proj:-0.1,pl:-0.3,csph:-0.3,esph:-0.5},
  q:{clean:1,help:0.45,fail:0.1,see:0.3,hard:1.3,self:0.75,pre:0.6},   /* вес следа: чисто / с подсказкой / не сошлось / досмотр */
  K:0.25, Ks:0.35, lim:2.5, limT:1,               /* Эло: общий и по шагу */
  noise:0.5,                              /* Томпсон: размах встряски при нуле попыток */
  min:{perp:8,fig:14,apex:14,tsph:10,tcone:12,ttor:15,lsurf:15,proj:18,pl:20,csph:18,esph:22}, watch:0.6, hardMin:1.25 };
function params(P){ if(!P) return DEF; const o=Object.assign({},DEF,P);
  ['beta','q','min'].forEach(k=>{ o[k]=Object.assign({},DEF[k],P[k]||{}); }); return o; }

const sig=z=>1/(1+Math.exp(-z));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const num=v=>typeof v==='number'&&isFinite(v);

/* ── журнал: попытки шага в едином виде ── */
/* {d, ok, h, x (трудная), src, see (досмотр разбора)} — по порядку дней; досмотр разбора — след без исхода */
function attempts(st,id){ st=st||{}; const r=Array.isArray(st.r)?st.r:[], out=[];
  r.forEach(e=>{ if(!Array.isArray(e)||!num(e[0])) return;
    out.push({d:e[0],ok:e[1]?1:0,h:e[2]|0,x:e[3]?1:0,sec:num(e[4])?e[4]:null,src:num(e[5])?e[5]:(GROUP[id]==='A'?1:0)}); });
  /* пройден до журнала решений: одно чистое в день прохождения */
  if(!out.length&&num(st.ok)&&st.ok>1000) out.push({d:st.ok,ok:1,h:0,x:0,sec:null,src:GROUP[id]==='A'?1:0});
  return out; }
function seenDay(st){ st=st||{}; const w=num(st.w)&&st.w>1000?st.w:null; return w; }
/* «знаком с шагом» — досмотрел разбор или решал; просто открыл шаг (st.h) — ещё нет */
const seen=st=>!!(st&&(st.w||st.sol||st.d||(st.r&&st.r.length)||st.ok));

/* след попытки для памяти: вес q и день */
function traceOf(a,P){ if(a.see) return P.q.see;
  let q=a.ok?(a.h?P.q.help:P.q.clean):P.q.fail; if(a.ok&&a.x) q*=P.q.hard; if(a.ok&&a.src===0) q*=P.q.self; return q; }

/* ── 1. память: активация ACT-R ── */
/* tr — [{d, q}] по возрастанию d; вернуть функцию A(T) */
function memory(tr,P){ const L=[];
  for(const t of tr){ let s=P.eps; for(const u of L){ const age=t.d-u.d; if(age<0) continue; s+=u.q*Math.pow(age+0.5,-u.dec); }
    const A=Math.log(s); L.push({d:t.d,q:t.q,dec:P.c*Math.exp(A)+P.alpha}); }
  return T=>{ let s=P.eps; for(const u of L){ const age=T-u.d; if(age<0) continue; s+=u.q*Math.pow(age+0.5,-u.dec); } return Math.log(s); }; }

/* ── 2. студент целиком: следы по шагам, Эло θ и ψ, вероятности ── */
function student(s,opt){ opt=opt||{}; const P=params(opt.params), t=(s&&s.t)||{};
  /* все события по дням: попытки (с исходом) и досмотры; успехи шага-потомка — след и опоре */
  const ev=[], tr={}; IDS.forEach(id=>{ tr[id]=[]; });
  IDS.forEach(id=>{ const st=t[id], A=attempts(st,id);
    A.forEach((a,i)=>ev.push(Object.assign({id,i},a)));
    const w=seenDay(st); if(w!=null) tr[id].push({d:w,q:P.q.see});
    else if(st&&(st.sol||st.d)&&A.length) tr[id].push({d:A[0].d,q:P.q.see}); });
  ev.sort((a,b)=>a.d-b.d||a.i-b.i);
  let th=0; const psi={}; IDS.forEach(id=>{ psi[id]=0; });
  const n={}; IDS.forEach(id=>{ n[id]=0; });
  const mem=id=>memory(tr[id].slice().sort((a,b)=>a.d-b.d),P);
  /* Эло: предсказание до попытки — по следам до неё */
  for(const e of ev){ const A=mem(e.id)(e.d), z=P.b+(P.beta[e.id]||0)+th+psi[e.id]+P.H*e.x+P.k*A, p=sig(z);
    const y=e.ok?(e.h?0.5:(e.src===0?0.85:1)):0;
    th=clamp(th+P.K*(y-p),-P.limT,P.limT); psi[e.id]=clamp(psi[e.id]+P.Ks*(y-p),-P.lim,P.lim);
    tr[e.id].push({d:e.d,q:traceOf(e,P)}); n[e.id]++;
    if(e.ok&&!e.h) (PRE[e.id]||[]).forEach(pid=>{ tr[pid].push({d:e.d,q:traceOf(e,P)*P.q.pre}); }); }
  const M={}; IDS.forEach(id=>{ M[id]=mem(id); });
  return {P,t,th,psi,n,tr,M,ev}; }

/* вероятность чисто решить новую задачу шага в день T (без учёта опор) */
function pRaw(S,id,T,x,dz){ const P=S.P; return sig(P.b+(P.beta[id]||0)+S.th+S.psi[id]+P.H*(x?1:0)+P.k*S.M[id](T)+(dz||0)); }
/* с опорами: фигура не решится без перпендикуляра */
function pOf(S,id,T,x,dz){ let p=pRaw(S,id,T,x,dz); (PRE[id]||[]).forEach(pid=>{ p*=0.55+0.45*pRaw(S,pid,T,0); }); return p; }

/* ── 4. готовность ── */
function readiness(s,opt){ opt=opt||{}; const S=opt.S||student(s,opt), today=opt.today, E=Math.max(today,opt.exam==null?today:opt.exam);
  const per={}, parts={}; IDS.forEach(id=>{ per[id]=pOf(S,id,E,0); });
  ['A','B','V'].forEach(P=>{ parts[P]=Object.keys(FREQ[P]).reduce((z,id)=>z+FREQ[P][id]*per[id],0); });
  const v=(parts.A+parts.B+parts.V)/3, any=IDS.some(id=>attempts(S.t[id],id).length);
  return {pct:any?Math.round(100*v):0,v:any?v:0,tasks:any?Math.round(30*v)/10:0,parts,per,exam:E,any}; }

/* ── 6. Томпсон: детерминированная встряска ── */
function rng(seed){ let a=seed>>>0||1; return ()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function gauss(r){ const u=Math.max(1e-9,r()), v=r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
function hash(s){ let h=0x811c9dc5; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }

/* ── 5. цель хода: «решить любой билет» ──
   U = доля задач билета, которые решишь (как готовность) + средняя по 7 полным реальным билетам вероятность решить ВСЕ три задачи.
   Вторая часть — как в страховании «худшего случая»: слабая тема рушит целые билеты, поэтому её нельзя оставлять,
   даже если она редкая. Готовность на экране — только первая часть (честное «сколько задач решишь»). */
/* 7 полных билетов (у №12 и №34 есть только лист с задачей А — в «все три» они не входят) */
const T9=[['fig','tcone','proj'],['apex','ttor','lsurf'],['apex','tcone','lsurf'],['fig','tsph','proj'],['fig','tsph','csph'],['fig','tcone','proj'],['apex','ttor','proj']];
const MU=2;
function utility(S,E){ const p={}; IDS.forEach(id=>{ p[id]=pOf(S,id,E,0); });
  let lin=0; ['A','B','V'].forEach(P=>{ Object.keys(FREQ[P]).forEach(id=>{ lin+=FREQ[P][id]*p[id]/3; }); });
  let all=0; T9.forEach(T=>{ all+=T.reduce((z,id)=>z*p[id],1); });
  return lin+MU*all/T9.length; }

/* ход: что даст одна задача шага к дню РК3 — оба исхода проигрываются до дня экзамена (MPC) */
function gainOf(S,id,x,today,E,dz,U0){ const P=S.P; if(U0==null) U0=utility(S,E);
  const p=pOf(S,id,today,x,dz);
  /* исход «сошлось»: след и рост ψ; «не сошлось»: слабый след, досмотр ответа и падение ψ */
  const yes=clone(S,id,today,[{q:(x?P.q.hard:1)*(GROUP[id]==='A'?1:P.q.self)}],P.Ks*(1-p));
  const no=clone(S,id,today,[{q:P.q.fail},{q:P.q.see}],-P.Ks*p);
  const after=p*utility(yes,E)+(1-p)*utility(no,E);
  const mins=(P.min[id]||15)*(x?P.hardMin:1);
  return {p,after,gain:(after-U0)/mins,mins}; }
/* копия студента с добавленными следами шага id в день d и сдвигом ψ */
function clone(S,id,d,add,dpsi){ const TR=Object.assign({},S.tr), M=Object.assign({},S.M);
  TR[id]=S.tr[id].concat(add.map(a=>({d,q:a.q}))).sort((a,b)=>a.d-b.d); M[id]=memory(TR[id],S.P);
  if(add[0].q>=1&&PRE[id]) PRE[id].forEach(pid=>{ TR[pid]=S.tr[pid].concat([{d,q:add[0].q*S.P.q.pre}]).sort((a,b)=>a.d-b.d); M[pid]=memory(TR[pid],S.P); });
  const psi=Object.assign({},S.psi); psi[id]=clamp(psi[id]+dpsi,-S.P.lim,S.P.lim);
  return Object.assign({},S,{M,psi,tr:TR}); }

/* что сегодня с шагом */
function todayOf(st,id,today){ const A=attempts(st,id).filter(a=>a.d===today);
  return {n:A.length,clean:A.some(a=>a.ok&&!a.h),fails:A.filter(a=>!a.ok).length,last:A[A.length-1]||null}; }

/* ── главное: следующий ход ──
   opt: {today, exam, open(id) → можно ли открыть, params, last (id прошлого хода)}
   → {kind:'step', id, mode:'watch'|'try', hard:0|1, why, gain} | {kind:'exam', why} | null */
function next(s,opt){ opt=opt||{}; const today=opt.today, E=Math.max(today,opt.exam==null?today+7:opt.exam);
  const S=student(s,opt), t=S.t, open=opt.open||(()=>true), ids=IDS.filter(id=>open(id));
  if(!ids.length) return null;
  const T={}; ids.forEach(id=>{ T[id]=todayOf(t[id],id,today); });
  /* правило: не сошлось сегодня — ещё одна новая задача того же шага, пока не получится (до трёх попыток) */
  const re=ids.filter(id=>{ const x=T[id]; return x.last&&!x.last.ok&&!x.clean&&x.fails<3; });
  if(re.length) return {kind:'step',id:re[0],mode:'try',hard:0,why:'Ещё раз — на новой задаче, пока не получится'};
  /* правило: досмотрел разбор сегодня и ещё не решал — «реши сам» сразу */
  const fresh=ids.find(id=>{ const st=t[id]||{}; return seenDay(st)===today&&!T[id].n; });
  if(fresh) return {kind:'step',id:fresh,mode:'try',hard:0,why:'Теперь сам — на новой задаче того же типа'};
  /* правило «любой билет»: частая тема, начатая, но к РК3 держится хуже 40 %, — раньше повторов сильных тем
     (не сегодня уже пройденная): одна дыра рушит целые билеты */
  const Sg=student(s,opt);
  const gap=ids.filter(id=>weight(id)>=0.25&&seen(t[id])&&!T[id].clean&&T[id].fails<3&&pOf(Sg,id,E,0)<0.4)
    .sort((a,b)=>pOf(Sg,a,E,0)-pOf(Sg,b,E,0))[0];
  if(gap){ const p0=pOf(Sg,gap,today,0), tried=attempts(t[gap],gap).length;
    return {kind:'step',id:gap,mode:p0<0.5&&tried?'watch':'try',hard:0,why:'Слабое место — без него не решить часть билетов',p:p0}; }
  /* пробный РК3: накануне экзамена или когда все частые типы уже решались */
  const X=(s&&s.x)||{}, H=Array.isArray(X.h)?X.h:[], lastX=H.length?H[H.length-1].d:null;
  const freqIds=IDS.filter(id=>weight(id)>=0.25), allOwn=freqIds.every(id=>attempts(t[id],id).some(a=>a.ok&&!a.h));
  const recentX=lastX!=null&&today-lastX<2;
  if(opt.exam!=null&&!recentX&&opt.examOpen!==false&&((E-today<=1&&readiness(s,{S,today,exam:E}).v>=0.2)||(allOwn&&!(X.best>=3&&lastX!=null&&today-lastX<4))))
    return {kind:'exam',why:E-today<=1?'Завтра РК3 — пробный билет на время':'Все частые типы решены — проверь себя билетом на время'};
  /* расчёт: каждый кандидат — шаг × лёгкая/трудная, с встряской Томпсона */
  const r=rng(hash(today+':'+S.ev.length+':'+(opt.seed||'')));
  let best=null; const all=[], firstNew=ids.find(id=>!seen(t[id])), U0=utility(S,E);
  /* связка «разбор → сразу реши сам»: разбор оставляет след, затем проигрывается решение */
  const bundle=(id,dz)=>{ const S2=clone(S,id,today,[{q:S.P.q.see}],0), g=gainOf(S2,id,0,today,E,dz,U0); return {gain:(g.after-U0)/(g.mins*(1+S.P.watch)),p:g.p}; };
  ids.forEach(id=>{ const st=t[id]||{};
    if(T[id].clean&&ids.length>1) return;   /* сегодня уже чисто решён — повтор не сегодня */
    if(T[id].fails>=3&&ids.length>1) return;   /* три неудачи за день — хватит на сегодня, завтра на свежую голову */
    const dz=P_noise(S,id)*gauss(r);
    if(!seen(st)){   /* новый шаг — только первый не начатый по порядку курса (каждый следующий опирается на прошлые);
                        разбор, потом «реши сам» — считаем как одну связку */
      if(id!==firstNew) return;
      const b=bundle(id,dz); all.push({id,mode:'watch',hard:0,gain:b.gain,p:b.p}); return; }
    [0,1].forEach(x=>{ const g=gainOf(S,id,x,today,E,dz,U0); all.push({id,mode:'try',hard:x,gain:g.gain,p:g.p}); });
    /* шанс низкий (тема провалена или почти забыта) — ещё раз разбор и сразу «реши сам» */
    const p0=pOf(S,id,today,0);
    if(p0<0.5){ const b=bundle(id,dz); all.push({id,mode:'watch',hard:0,gain:b.gain,p:p0}); } });
  if(!all.length) return null;
  all.sort((a,b)=>b.gain-a.gain); best=all[0];
  /* перемешивание: если прошлый ход был в той же части билета, а другая часть почти так же полезна — взять её */
  const last=opt.last&&GROUP[opt.last];
  if(last&&GROUP[best.id]===last){ const alt=all.find(a=>GROUP[a.id]!==last&&a.gain>=best.gain*0.85); if(alt) best=alt; }
  const st=t[best.id]||{}, own=attempts(st,best.id).some(a=>a.ok);
  const why=best.mode==='watch'?(seen(st)?'Тема плохо держится — ещё раз разбор, потом сам':'Новый тип задачи — сначала разбор'):own?'Повтор, чтобы к РК3 не забылось':'Этот тип ещё не решён сам';
  return {kind:'step',id:best.id,mode:best.mode,hard:best.hard,why,gain:best.gain,p:best.p,alts:all.slice(0,5).map(a=>a.id+'/'+a.mode+(a.hard?'+':'')+' '+Math.round(a.gain*1e4))}; }
/* размах встряски: чем больше попыток шага, тем меньше */
function P_noise(S,id){ return S.P.noise/Math.sqrt(1+S.n[id]); }

/* сложность задачи, если шаг открыли сами (не кнопкой): трудная, когда её шанс не ниже 60 % — «на грани умения» */
function hardFor(s,id,opt){ opt=opt||{}; const S=student(s,opt), st=(S.t||{})[id]; if(!seen(st)) return 0;
  return pOf(S,id,opt.today,1)>=0.6?1:0; }

/* уровень шага для подписи (как раньше в rk3m-core.level) */
function level(s,id,opt){ const S=opt&&opt.S||student(s,opt), st=S.t[id]||{}, A=attempts(st,id);
  const pE=pOf(S,id,Math.max(opt.today,opt.exam==null?opt.today:opt.exam),0);
  if(A.some(a=>a.ok&&!a.h)) return pE<0.6?{k:'stale',t:'забудется к РК3 — повтори',p:pE}:{k:'own',t:'решаешь сам',p:pE};
  if(A.some(a=>a.ok)) return {k:'help',t:'решал с подсказкой',p:pE};
  if(A.length) return {k:'fail',t:'не сошлось — разбери ещё раз',p:pE};
  if(seen(st)) return {k:'seen',t:'разбор досмотрен, сам не решал',p:pE};
  return {k:'none',t:'не начат',p:pE}; }

/* ── 8. подгонка по всем студентам ──
   ev: [{lid, e:'res', t (шаг), ok, h, x, src, ts}] — события таблицы lab. Предсказываем каждое «res» по истории до него.
   Подгоняем b, k, H и β шагов (остальное — как в DEF), L2 к стартовым. Отложенная выборка — 20 % студентов по хешу id.
   → {params|null, n, students, loss:{def, fit}, why} */
const DAY=864e5;
function toState(list){ const s={t:{}}; list.forEach(e=>{ const st=s.t[e.t]||(s.t[e.t]={r:[]}); st.r.push([Math.floor(e.ts/DAY),e.ok?1:0,e.h|0,e.x?1:0,null,num(e.src)?e.src:(GROUP[e.t]==='A'?1:0)]); }); return s; }
function rows(ev,P){ const by={}; (ev||[]).forEach(e=>{ if(e&&e.e==='res'&&GROUP[e.t]&&e.lid&&num(e.ts)) (by[e.lid]=by[e.lid]||[]).push(e); });
  const out=[]; Object.keys(by).forEach(lid=>{ const L=by[lid].sort((a,b)=>a.ts-b.ts);
    for(let i=0;i<L.length;i++){ const e=L[i], S=student(toState(L.slice(0,i)),{params:P}), d=Math.floor(e.ts/DAY);
      out.push({lid,id:e.t,x:e.x?1:0,y:e.ok&&!e.h?1:0,f:{th:S.th+S.psi[e.t],A:S.M[e.t](d)}}); } });
  return out; }
function loss(R,P){ let L=0; R.forEach(r=>{ const p=clamp(sig(P.b+(P.beta[r.id]||0)+r.f.th+P.H*r.x+P.k*r.f.A),1e-6,1-1e-6); L-=r.y*Math.log(p)+(1-r.y)*Math.log(1-p); }); return R.length?L/R.length:0; }
function fit(ev,opt){ opt=opt||{}; const minRows=opt.minRows||3000, minStud=opt.minStudents||60;
  const R=rows(ev,DEF), studs=new Set(R.map(r=>r.lid));
  if(R.length<minRows||studs.size<minStud) return {params:null,n:R.length,students:studs.size,why:'мало данных: нужно ≥ '+minRows+' решений и ≥ '+minStud+' студентов'};
  const test=r=>hash(r.lid+'|holdout')%5===0, tr=R.filter(r=>!test(r)), te=R.filter(test);
  const P=JSON.parse(JSON.stringify(DEF)), lam=opt.l2||0.01, lr=opt.lr||0.5;
  for(let it=0;it<(opt.iters||400);it++){ const g={b:0,k:0,H:0,beta:{}}; IDS.forEach(id=>{ g.beta[id]=0; });
    tr.forEach(r=>{ const p=sig(P.b+(P.beta[r.id]||0)+r.f.th+P.H*r.x+P.k*r.f.A), d=p-r.y; g.b+=d; g.k+=d*r.f.A; g.H+=d*r.x; g.beta[r.id]+=d; });
    const n=tr.length||1;
    P.b-=lr*(g.b/n+lam*(P.b-DEF.b)); P.k-=lr*(g.k/n+lam*(P.k-DEF.k)); P.H-=lr*(g.H/n+lam*(P.H-DEF.H));
    IDS.forEach(id=>{ P.beta[id]-=lr*(g.beta[id]/n+lam*(P.beta[id]-DEF.beta[id])); }); }
  P.k=clamp(P.k,0.3,4); P.H=clamp(P.H,-2,0);
  /* минуты по шагам — медиана из событий с секундами (≥ 30 решений шага) */
  const sec={}; (ev||[]).forEach(e=>{ if(e&&e.e==='res'&&num(e.s)&&e.s>=60&&e.s<=7200&&GROUP[e.t]) (sec[e.t]=sec[e.t]||[]).push(e.s); });
  Object.keys(sec).forEach(id=>{ const L=sec[id].sort((a,b)=>a-b); if(L.length>=30) P.min[id]=Math.round(L[L.length>>1]/60); });
  const ld=loss(te,DEF), lf=loss(te,P), better=lf<ld*0.99;
  const out={b:P.b,k:P.k,H:P.H,beta:P.beta,min:P.min};
  return {params:better?out:null,n:R.length,students:studs.size,loss:{def:ld,fit:lf},why:better?'подогнано: на отложенных студентах предсказывает лучше стартовых':'подгонка не лучше стартовых — оставлены стартовые'}; }

return {IDS,GROUP,PRE,FREQ,T9,DEF,utility,_gain:(S,id,x,today,E)=>gainOf(S,id,x,today,E,0),params,attempts,student,pOf,readiness,next,hardFor,level,fit,rows,loss,memory,weight};
});
