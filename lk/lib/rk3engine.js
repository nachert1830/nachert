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
   9. Проверка на всех: перед попыткой пишется прогноз, после РК3 — что решено; check() сверяет по порогам, записанным заранее.

   Данные шага — как у раздела РК3 (localStorage rk3p): st = {ok: день, w: день досмотра, sol, d, h,
   r: [[день, сошлось 1/0, подсказок, трудная 0/1, секунд, источник]]}, источник: 1 — число с листа, 0 — самооценка, 2 — пробный РК3.
   Старые записи [день, сошлось, подсказок] читаются как раньше. */
(function(root,factory){ const M=factory(); if(typeof module==='object'&&module.exports) module.exports=M; else { root.RK3E=M; try{ root.dispatchEvent(new Event('rk3e-ready')); }catch(e){} } })(typeof self!=='undefined'?self:this,function(){
'use strict';

/* ── шаги, части билета, опоры ── */
/* 09.12 (fix1): шаги по билетам кафедры (figx, tocyl, lsx) — в плане, как остальные; порядок — как GEN.MAIN (проверяет тест) */
const IDS=['perp','fig','apex','tsph','tcone','ttor','lsurf','proj','pl','csph','esph','figx','tocyl','lsx','monge'];   /* + шаг «Теорема Монжа» */
const GROUP={perp:'A',fig:'A',apex:'A',tsph:'B',tcone:'B',ttor:'B',lsurf:'V',proj:'V',pl:'V',csph:'V',esph:'V',figx:'A',tocyl:'B',lsx:'V',monge:'V'};
const PRE={fig:['perp'],apex:['perp'],figx:['perp']};
/* сколько раз тип встретился в части билета (9 билетов 2024/25, mastery.js → TICKETS) */
/* новые шаги — те же билеты, но в счёт 9 билетов их задачи уже вошли как fig / tcone / lsurf: здесь 0 (вес — сглаживание) */
const COUNT={A:{n:9,c:{fig:6,apex:3,figx:0}},B:{n:7,c:{tcone:3,tsph:2,ttor:2,tocyl:0}},V:{n:7,c:{proj:4,lsurf:2,csph:1,pl:0,esph:0,lsx:0,monge:0}}};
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
  beta:{perp:0.35,fig:0.05,apex:-0.1,tsph:0.3,tcone:0.1,ttor:-0.3,lsurf:0,proj:-0.1,pl:-0.3,csph:-0.3,esph:-0.5,figx:0,tocyl:-0.1,lsx:-0.4,monge:-0.2},
  q:{clean:1,help:0.45,fail:0.1,see:0.3,hard:1.3,self:0.75,pre:0.6},   /* вес следа: чисто / с подсказкой / не сошлось / досмотр */
  K:0.25, Ks:0.35, lim:2.5, limT:1,               /* Эло: общий и по шагу */
  noise:0.5,                              /* Томпсон: размах встряски при нуле попыток */
  min:{perp:8,fig:14,apex:14,tsph:10,tcone:12,ttor:15,lsurf:15,proj:18,pl:20,csph:18,esph:22,figx:14,tocyl:12,lsx:18,monge:16}, watch:0.6, hardMin:1.25 };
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
  let best=null; const all=[], firstNew=ids.find(id=>!seen(t[id])), firstSeen=ids.some(id=>seen(t[id])), U0=utility(S,E);
  /* опора не начата — тема ждёт (опора, закрытая студенту, не держит) */
  const needPre=id=>(PRE[id]||[]).some(q=>ids.indexOf(q)>=0&&!seen(t[q]));
  /* связка «разбор → сразу реши сам»: разбор оставляет след, затем проигрывается решение */
  const bundle=(id,dz)=>{ const S2=clone(S,id,today,[{q:S.P.q.see}],0), g=gainOf(S2,id,0,today,E,dz,U0); return {gain:(g.after-U0)/(g.mins*(1+S.P.watch)),p:g.p}; };
  ids.forEach(id=>{ const st=t[id]||{};
    if(T[id].clean&&ids.length>1) return;   /* сегодня уже чисто решён — повтор не сегодня */
    if(T[id].fails>=3&&ids.length>1) return;   /* три неудачи за день — хватит на сегодня, завтра на свежую голову */
    const dz=P_noise(S,id)*gauss(r);
    if(!seen(st)){
      /* 14.12, решение владельца: сайт — самостоятельная работа студента; лекции и семинары ведёт кафедра, тему студент уже
         проходил. Поэтому новая тема — сразу «реши сам» (разбор — помощь после неудачи, правило «слабое место» выше), и не строго
         следующая по порядку курса, а любая, чьи опоры начаты: порядок выбирает расчёт (частота в билетах, рост готовности).
         Прежнее поведение «преподаватель с нуля» (первая не начатая по порядку, сначала разбор) — opt.teach */
      if(opt.teach){ if(id!==firstNew) return; const b=bundle(id,dz); all.push({id,mode:'watch',hard:0,gain:b.gain,p:b.p}); return; }
      if(needPre(id)) return;
      /* совсем новичок (ни одной начатой темы) — первая по порядку курса: на ней держатся три темы части А, и кнопка совпадает
         со снимком страницы до загрузки движка («Начать: шаг 1»), без мелькания */
      if(!firstSeen&&firstNew&&id!==firstNew) return;
      const g=gainOf(S,id,0,today,E,dz,U0); all.push({id,mode:'try',hard:0,gain:g.gain,p:g.p,nw:1}); return; }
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
  const why=best.nw?'Тема из курса — сначала сам, подсказки и разбор под шагом':best.mode==='watch'?(seen(st)?'Тема плохо держится — ещё раз разбор, потом сам':'Новый тип задачи — сначала разбор'):own?'Повтор, чтобы к РК3 не забылось':'Этот тип ещё не решён сам';
  return {kind:'step',id:best.id,mode:best.mode,hard:best.hard,why,gain:best.gain,p:best.p,alts:all.slice(0,5).map(a=>a.id+'/'+a.mode+(a.hard?'+':'')+' '+Math.round(a.gain*1e4))}; }
/* ── «Дверь»: план на сегодня и «почему» фактом ──
   today(s,n,opt) — n ходов подряд: после каждого состояние «как будто решил» (чисто, сегодня) и next() снова; s не меняется.
   Пробный РК3 заканчивает план. → [pick, …] (меньше n, если ходов нет) */
function today(s,n,opt){ opt=opt||{}; const d=opt.today, out=[]; let cur=JSON.parse(JSON.stringify({t:(s&&s.t)||{},x:(s&&s.x)||{},lx:s&&s.lx}));
  for(let i=0;i<(n|0);i++){ const pk=next(cur,Object.assign({},opt,{last:out.length?out[out.length-1].id:opt.last,seed:i?(opt.seed||'')+'d'+i:opt.seed}));
    if(!pk) break; out.push(pk); if(pk.kind!=='step') break;
    const st=cur.t[pk.id]||(cur.t[pk.id]={r:[]}); if(!Array.isArray(st.r)) st.r=[];
    if(pk.mode==='watch') st.w=d;
    st.r.push([d,1,0,pk.hard?1:0,null,GROUP[pk.id]==='A'?1:0]); }
  return out; }
/* дней назад → «вчера» / «N дн. назад» */
const ago=(d,k)=>k<=0?'сегодня':k===1?'вчера':k+' '+(k%10===1&&k%100!==11?'день':(k%10>=2&&k%10<=4&&(k%100<12||k%100>14))?'дня':'дней')+' назад';
const stepNo=id=>IDS.indexOf(id)+1;
/* «почему этот шаг» фактом: самое весомое из — не сошлось недавно, пора повторить, частота в билетах, ещё не начат.
   Только то, что видно в журнале и таблице билетов; нет факта — прежний why движка. */
function whyText(pick,s,opt){ opt=opt||{}; if(!pick) return '';
  if(pick.kind==='exam') return pick.why||'';
  const id=pick.id, d=num(opt.today)?opt.today:Math.floor(Date.now()/DAY), st=((s&&s.t)||{})[id], A=attempts(st,id), F=[];
  const last=A[A.length-1], P=GROUP[id], C=P&&COUNT[P].c[id];
  if(last&&!last.ok) F.push(ago(d,d-last.d)+' не сошлось на шаге '+stepNo(id));
  else if(last&&last.ok&&d-last.d>=1) F.push((last.h?'решал с подсказкой ':'решал ')+ago(d,d-last.d)+' — пора повторить');
  if(C>0) F.push('в '+C+' из '+COUNT[P].n+' '+(opt.noun||'билетов'));
  if(!seen(st)) F.push('ещё не начат');
  const t=F.slice(0,2).join(' · '); return t?t.charAt(0).toUpperCase()+t.slice(1):(pick.why||''); }

/* ── «Что я о тебе знаю»: по шагам — освоено / в процессе / дыра, срок забывания, типичные срывы (из журнала st.r) ──
   → {steps:[{id,no,state:'ok'|'mid'|'gap'|'none',p,pE,fails,hints,tries,forget (через сколько дней p шанса упадёт ниже 0,6; null — уже ниже / нет данных)}],
      ready:{pct,v,…}, any} */
function know(s,opt){ opt=opt||{}; const d=opt.today, E=Math.max(d,opt.exam==null?d:opt.exam), S=student(s,opt), t=S.t;
  const steps=IDS.map(id=>{ const st=t[id], A=attempts(st,id), own=A.some(a=>a.ok&&!a.h), p=pOf(S,id,d,0), pE=pOf(S,id,E,0);
    const fails=A.filter(a=>!a.ok).length, hints=A.filter(a=>a.ok&&a.h).length, lastBad=A.length&&!A[A.length-1].ok;
    const state=!seen(st)?'none':own&&p>=0.6?'ok':(lastBad||p<0.4)&&A.length?'gap':'mid';
    let forget=null; if(own&&p>=0.6){ for(let k=1;k<=90;k++) if(pOf(S,id,d+k,0)<0.6){ forget=k; break; } if(forget==null) forget=90; }
    return {id,no:stepNo(id),state,p:Math.round(p*100)/100,pE:Math.round(pE*100)/100,fails,hints,tries:A.length,forget}; });
  return {steps,ready:readiness(s,{S,today:d,exam:E}),any:steps.some(x=>x.state!=='none')}; }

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

/* ── 9. Проверка на всех (предрегистрация 06.12.2026 — до первых данных; docs/RK3-ENGINE.md, «Проверка на всех») ──
   Контрольной группы нет: движок получают все (у кого уже есть сайт, ничего не забираем). Проверяем, сбываются ли его прогнозы:
   • попытка: перед каждой сверкой сайт пишет pp — шанс «сошлось без подсказок», который движок давал ДО попытки (событие res);
   • экзамен: после РК3 студент отмечает, какие задачи (А, Б, В) решил; сайт пишет pa/pb/pv — прогноз движка на день РК3
     по журналу ДО этого дня (событие rk3). Пороги CHECK записаны до данных; менять нельзя (тест сверяет их).
   Итог только когда набрано: иначе «идёт набор» (числа видны владельцу, решение — нет). */
const CHECK=Object.freeze({date:'2026-12-06',minAttempts:1000,minStudents:60,auc:0.65,ece:0.1,examMin:60,bias:0.1});
/* журнал «как было к утру дня E»: попытки и отметки с дня E и позже убраны */
function before(s,E){ const o={t:{},x:(s&&s.x)||{}}; const t=(s&&s.t)||{};
  Object.keys(t).forEach(id=>{ const st=Object.assign({},t[id]); if(Array.isArray(st.r)) st.r=st.r.filter(e=>Array.isArray(e)&&num(e[0])&&e[0]<E);
    ['ok','w'].forEach(k=>{ if(num(st[k])&&st[k]>1000&&st[k]>=E) delete st[k]; });
    if(!st.w&&!(st.r&&st.r.length)&&!st.ok){ delete st.sol; delete st.d; }
    o.t[id]=st; }); return o; }
/* прогноз до попытки: шанс «сошлось без подсказок» (0–100) */
function predict(s,id,opt){ opt=opt||{}; if(!GROUP[id]) return null; return Math.round(100*pOf(student(s,opt),id,opt.today,opt.x?1:0)); }
/* прогноз на РК3 по частям (0–100) — для события rk3 */
function examForecast(s,E,opt){ const r=readiness(before(s,E),Object.assign({},opt||{},{today:E,exam:E}));
  return {pa:Math.round(100*r.parts.A),pb:Math.round(100*r.parts.B),pv:Math.round(100*r.parts.V),rd:r.pct}; }
function auc(L){ const pos=L.filter(x=>x.y).length, neg=L.length-pos; if(!pos||!neg) return null;
  const S=L.slice().sort((a,b)=>a.p-b.p); let rk=0, i=0;
  while(i<S.length){ let j=i; while(j+1<S.length&&S[j+1].p===S[i].p) j++; const r=(i+j)/2+1; for(let k=i;k<=j;k++) if(S[k].y) rk+=r; i=j+1; }
  return (rk-pos*(pos+1)/2)/(pos*neg); }
function bins(L){ const B=[]; for(let b=0;b<10;b++) B.push({lo:b/10,n:0,p:0,y:0});
  L.forEach(x=>{ const b=B[Math.min(9,Math.floor(x.p*10))]; b.n++; b.p+=x.p; b.y+=x.y; });
  return B.filter(b=>b.n).map(b=>({lo:b.lo,n:b.n,p:b.p/b.n,y:b.y/b.n})); }
function pearson(X,Y){ const n=X.length; if(n<4) return {r:null,lo:null,hi:null};
  const mx=X.reduce((a,b)=>a+b,0)/n, my=Y.reduce((a,b)=>a+b,0)/n; let sxy=0,sx=0,sy=0;
  for(let i=0;i<n;i++){ sxy+=(X[i]-mx)*(Y[i]-my); sx+=(X[i]-mx)**2; sy+=(Y[i]-my)**2; }
  if(!sx||!sy) return {r:null,lo:null,hi:null}; const r=sxy/Math.sqrt(sx*sy), z=Math.atanh(clamp(r,-0.999999,0.999999)), h=1.959964/Math.sqrt(n-3);
  return {r,lo:Math.tanh(z-h),hi:Math.tanh(z+h)}; }
/* ev — события таблицы lab (как лежат: {lid,e,t,ok,h,pp,…,ts}) → разбор по предрегистрации */
function check(ev){ ev=ev||[]; const C=CHECK, out={prereg:C};
  /* 1. попытки */
  const L=ev.filter(e=>e&&e.e==='res'&&GROUP[e.t]&&num(e.pp)).map(e=>({p:clamp(e.pp/100,0,1),y:e.ok&&!e.h?1:0,lid:e.lid,pk:e.pk?1:0}));
  const st=new Set(L.map(x=>x.lid)).size, n=L.length;
  if(n){ const base=L.reduce((z,x)=>z+x.y,0)/n, br=L.reduce((z,x)=>z+(x.p-x.y)**2,0)/n, B=bins(L), ece=B.reduce((z,b)=>z+b.n/n*Math.abs(b.p-b.y),0), A=auc(L);
    const ref=base*(1-base), part=k=>{ const M=L.filter(x=>x.pk===k); return M.length?{n:M.length,p:M.reduce((z,x)=>z+x.p,0)/M.length,y:M.reduce((z,x)=>z+x.y,0)/M.length}:null; };
    const ready=n>=C.minAttempts&&st>=C.minStudents;
    out.attempts={n,students:st,base,brier:br,bss:ref?1-br/ref:null,auc:A,ece,bins:B,pick:part(1),own:part(0),ready,
      verdict:!ready?'идёт набор: '+n+' из '+C.minAttempts+' попыток, '+st+' из '+C.minStudents+' студентов'
        :(A!=null&&A>=C.auc&&ece<=C.ece&&ref&&br<ref)?'прогноз шага сбывается':'прогноз шага не сбывается — подгонять модель'}; }
  else out.attempts={n:0,students:0,ready:false,verdict:'данных нет'};
  /* 2. экзамен: одно (последнее) событие на студента */
  const by={}; ev.forEach(e=>{ if(e&&e.e==='rk3'&&e.lid&&['pa','pb','pv'].every(k=>num(e[k]))&&(!by[e.lid]||by[e.lid].ts<e.ts)) by[e.lid]=e; });
  const X=Object.values(by), m=X.length;
  if(m){ const pr=X.map(e=>(e.pa+e.pb+e.pv)/300), ac=X.map(e=>((e.a?1:0)+(e.b?1:0)+(e.v?1:0))/3), cor=pearson(pr,ac);
    const mp=pr.reduce((a,b)=>a+b,0)/m, ma=ac.reduce((a,b)=>a+b,0)/m, parts=[];
    X.forEach(e=>[['pa','a'],['pb','b'],['pv','v']].forEach(([k,y])=>parts.push({p:e[k]/100,y:e[y]?1:0})));
    const bp=parts.reduce((z,x)=>z+(x.p-x.y)**2,0)/parts.length, b0=parts.reduce((z,x)=>z+x.y,0)/parts.length, ready=m>=C.examMin;
    out.exam={n:m,pred:mp,act:ma,bias:mp-ma,cor,brier:bp,bss:b0*(1-b0)?1-bp/(b0*(1-b0)):null,auc:auc(parts),ready,
      verdict:!ready?'идёт набор: '+m+' из '+C.examMin+' студентов отметили РК3'
        :(cor.lo!=null&&cor.lo>0&&Math.abs(mp-ma)<=C.bias)?'«готов на N %» сбывается':'«готов на N %» не сбывается — не писать о нём в рекламе'}; }
  else out.exam={n:0,ready:false,verdict:'данных нет'};
  return out; }
const pc1=v=>v==null?'—':(Math.round(v*1000)/10).toString().replace('.',',')+' %';
const f2=v=>v==null?'—':(Math.round(v*100)/100).toString().replace('.',',');
function checkReport(r){ if(!r) return ''; const A=r.attempts, X=r.exam, L=['**Движок РК3 — проверка на всех** (пороги записаны '+r.prereg.date+')'];
  L.push('- попытки: '+A.n+', студентов '+(A.students||0)+(A.n?'; сошлось без подсказок '+pc1(A.base)+', AUC '+f2(A.auc)+' (порог '+f2(r.prereg.auc)+'), ошибка калибровки '+pc1(A.ece)+' (порог '+pc1(r.prereg.ece)+')':'')+' → **'+A.verdict+'**');
  L.push('- РК3: отметили '+X.n+(X.n?'; прогноз '+pc1(X.pred)+', решено '+pc1(X.act)+', связь r = '+f2(X.cor&&X.cor.r)+' [95 % ДИ '+f2(X.cor&&X.cor.lo)+'; '+f2(X.cor&&X.cor.hi)+']':'')+' → **'+X.verdict+'**');
  return L.join('\n'); }

return {CHECK,before,predict,examForecast,check,checkReport,auc,IDS,GROUP,PRE,FREQ,T9,DEF,utility,_gain:(S,id,x,today,E)=>gainOf(S,id,x,today,E,0),params,attempts,student,pOf,readiness,next,today,whyText,know,hardFor,level,fit,rows,loss,memory,weight};
});
