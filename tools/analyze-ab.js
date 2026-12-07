/* ═══ Разбор A/B-экспериментов Лаборатории обучения по предрегистрации docs/PREREG-2026-12-07.md ═══
   Читает события в формате таблицы lab (server/lib/lab/index.js): JSONL или JSON-массив строк вида
     {lid, e, ts, arms:{<id эксперимента>:<ветвь>}, t, sd, ok, h, kind, ...}
   и выдаёт таблицу метрик по ветвям: доли с 95 % интервалом Уилсона, разница с контролем (95 % ДИ Ньюкомба),
   p-value (z-тест двух долей; точный тест Фишера при малых ожидаемых), поправка Холма на подтверждающее семейство,
   проверка соотношения ветвей (SRM). Непрерывные метрики — среднее, разница, ДИ и p по Уэлчу.
   Единица наблюдения — студент (анонимный lid), одно наблюдение на студента по каждой метрике (первый триггер).

   node tools/analyze-ab.js events.jsonl [--exp=e2-socratic] [--json] [--blind] [--asof=2026-12-14T00:00:00Z]
   node tools/analyze-ab.js --power [--p0=0.2,0.3,0.4,0.5] [--n=100,200,400] [--alpha=0.05] [--power=0.8]
   node tools/analyze-ab.js --synth=out.jsonl [--students=800] [--seed=1] [--null]     — синтетические данные для проверки

   --blind  — промежуточный взгляд: только число студентов по ветвям и SRM, без исходов (правило предрегистрации, раздел 6).
   e1-nudge разбирается функцией LAB.analyze (lk/lib/lab.js) — со слепотой до minN, как записано в его предрегистрации.
   Без зависимостей; Node ≥ 18. */
'use strict';
const fs=require('fs'), path=require('path');
const LAB=require(path.join(__dirname,'..','lk','lib','lab.js'));

const MIN=60e3, HOUR=3600e3, DAY=864e5, MSK=3*HOUR;
const mskDay=ts=>Math.floor((ts+MSK)/DAY);
const mskDayEnd=d=>(d+1)*DAY-MSK;   /* первая миллисекунда следующего дня по Москве, в UTC */

/* ── эксперименты новой волны: те же поля, что у EXPS в lk/lib/lab.js (переносятся туда при регистрации) ── */
const EXPS=[
  { id:'e2-socratic', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', arms:['plain','socratic'], control:'plain',
    hypothesis:'После неверной сверки в «Решу сам» РК3 сократовский вопрос наставника (ветвь socratic) вместо простого «Неверно» (plain) '+
      'повышает долю студентов, которые дорешивают тот же вариант сами, и долю верных без подсказок на следующем варианте той же темы.',
    primary:'fix', confirm:['fix','next'], secondary:['next_try','reveal','abandon','tfix'], guard:['abandon'] },
  { id:'e3-plan', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', arms:['none','plan'], control:'none',
    hypothesis:'Карточка наставника «план на завтра» после первой сверки «Решу сам» (тема от движка, выбор времени) повышает долю студентов, вернувшихся на следующий день (D1).',
    primary:'d1', confirm:['d1'], secondary:['d3','starts48'], guard:[] },
  { id:'e4-predict', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', arms:['next','predict'], control:'next',
    hypothesis:'Вопрос «Как думаешь, что строим дальше?» перед показом шага в «Смотрю» РК3 (predict) вместо кнопки «Дальше» (next) '+
      'повышает долю студентов, которые за 48 ч решают сами без подсказок новый вариант той же темы.',
    primary:'solo48', confirm:['solo48'], secondary:['try48','solo_cond','watch_done'], guard:['watch_done'] }
];
/* подтверждающее семейство для поправки Холма — 4 проверки (docs/PREREG-2026-12-07.md, раздел 5) */
const FAMILY=[['e2-socratic','fix'],['e2-socratic','next'],['e3-plan','d1'],['e4-predict','solo48']];

/* ── метрики: функция от событий студента (по времени) и момента среза → значение или null (нет наблюдения) ── */
/* события, которые показывает сайт сам, а не делает студент: не считаются действием */
const AUTO=['fail','visit','plan','nudge'];
const same=(a,b)=>a.t===b.t&&String(a.sd)===String(b.sd);
const firstOf=(L,f)=>{ for(const x of L) if(f(x)) return x; return null; };
const METRICS={
  /* e2: триггер — первая неверная сверка (fail, kind num|self) */
  fix:{type:'bin',title:'Дорешал тот же вариант сам за 30 мин (retry ok=1 до «Показать решение»)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null;
      const rv=firstOf(L,x=>x.e==='reveal'&&same(x,F)&&x.ts>F.ts);
      const ok=firstOf(L,x=>x.e==='retry'&&same(x,F)&&x.ok&&x.ts>F.ts&&x.ts<=F.ts+30*MIN);
      return ok&&(!rv||rv.ts>ok.ts)?1:0; }},
  next:{type:'bin',title:'Следующий вариант той же темы за 48 ч: сошлось без подсказок (среди попробовавших)',
    f:(L,F,asof)=>{ const r=firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR);
      if(r) return r.ok&&!r.h?1:0; return null; }},
  next_try:{type:'bin',title:'Попробовал новый вариант той же темы за 48 ч',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>(x.e==='res'||x.e==='start')&&x.t===F.t&&x.sd!=null&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  reveal:{type:'bin',title:'Нажал «Показать решение» за 30 мин (меньше — лучше)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null; return firstOf(L,x=>x.e==='reveal'&&same(x,F)&&x.ts>F.ts&&x.ts<=F.ts+30*MIN)?1:0; }},
  abandon:{type:'bin',title:'Ушёл: ни одного действия 30 мин после ошибки (ограничитель, меньше — лучше)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null; return firstOf(L,x=>x.ts>F.ts&&x.ts<=F.ts+30*MIN&&AUTO.indexOf(x.e)<0)?0:1; }},
  tfix:{type:'num',title:'Секунд от ошибки до верного повтора (только дорешавшие; описательно)',
    f:(L,F)=>{ const ok=firstOf(L,x=>x.e==='retry'&&same(x,F)&&x.ok&&x.ts>F.ts&&x.ts<=F.ts+30*MIN); return ok?(ok.ts-F.ts)/1000:null; }},
  /* e3: триггер — первая сверка res в окне */
  d1:{type:'bin',title:'D1: любое событие на следующий календарный день (МСК)',
    f:(L,F,asof)=>{ const d=mskDay(F.ts); if(mskDayEnd(d+1)>asof) return null; return L.some(x=>mskDay(x.ts)===d+1)?1:0; }},
  d3:{type:'bin',title:'Вернулся в дни d+1…d+3 (МСК)',
    f:(L,F,asof)=>{ const d=mskDay(F.ts); if(mskDayEnd(d+3)>asof) return null; return L.some(x=>{ const y=mskDay(x.ts); return y>d&&y<=d+3; })?1:0; }},
  starts48:{type:'num',title:'Число начатых «Решу сам» за 48 ч после триггера',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; return L.filter(x=>x.e==='start'&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR).length; }},
  /* e4: триггер — первое открытие «Смотрю» (watch) */
  solo48:{type:'bin',title:'За 48 ч решил сам без подсказок новый вариант той же темы (все, ITT)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ok&&!x.h&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  try48:{type:'bin',title:'За 48 ч начал «Решу сам» новый вариант той же темы',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>(x.e==='start'||x.e==='res')&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  solo_cond:{type:'bin',title:'Первая сверка нового варианта той же темы — без подсказок (среди попробовавших)',
    f:(L,F)=>{ const r=firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR); return r?(r.ok&&!r.h?1:0):null; }},
  watch_done:{type:'bin',title:'Досмотрел разбор до последнего шага за 60 мин (ограничитель)',
    f:(L,F,asof)=>{ if(F.ts+60*MIN>asof) return null; return firstOf(L,x=>x.e==='watch_end'&&same(x,F)&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN)?1:0; }}
};
const TRIGGER={
  'e2-socratic':x=>x.e==='fail'&&(x.kind==='num'||x.kind==='self'),
  'e3-plan':x=>x.e==='res',
  'e4-predict':x=>x.e==='watch'
};

/* ── статистика ── */
function normCdf(z){ /* Φ(z) = 1 − erfc(z/√2)/2; erfc — аппроксимация Чебышёва (Numerical Recipes, erfcc), погрешность < 1,2e-7 */
  const x=Math.abs(z)/Math.SQRT2, t=1/(1+0.5*x), y=t*Math.exp(-x*x-1.26551223+t*(1.00002368+t*(0.37409196+t*(0.09678418+t*(-0.18628806+t*(0.27886807+t*(-1.13520398+t*(1.48851587+t*(-0.82215223+t*0.17087277)))))))));
  return Math.min(1,Math.max(0,z>=0?1-y/2:y/2)); }
function normInv(p){ /* обратная Φ, алгоритм Акклама (погрешность ~1e-9) */
  if(p<=0||p>=1) return p<=0?-Infinity:Infinity;
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],
    b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
    c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],
    d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416], pl=0.02425;
  let q,r; if(p<pl){ q=Math.sqrt(-2*Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  if(p>1-pl){ q=Math.sqrt(-2*Math.log(1-p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  q=p-0.5; r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
function lgamma(x){ const g=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x, t=x+5.5; t-=(x+0.5)*Math.log(t); let s=1.000000000190015; for(const c of g) s+=c/++y; return -t+Math.log(2.5066282746310005*s/x); }
function betacf(a,b,x){ const EPS=3e-14, FP=1e-300; let qab=a+b, qap=a+1, qam=a-1, c=1, d=1-qab*x/qap; if(Math.abs(d)<FP) d=FP; d=1/d; let h=d;
  for(let m=1;m<=300;m++){ const m2=2*m; let aa=m*(b-m)*x/((qam+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<EPS) break; }
  return h; }
function ibeta(a,b,x){ if(x<=0) return 0; if(x>=1) return 1; const bt=Math.exp(lgamma(a+b)-lgamma(a)-lgamma(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b; }
const tTwoSided=(t,df)=>ibeta(df/2,0.5,df/(df+t*t));   /* P(|T| ≥ |t|) */
function tInv(p,df){ /* квантиль t: бисекция по tTwoSided */ let lo=0, hi=1e3; const target=2*(1-p); for(let i=0;i<200;i++){ const m=(lo+hi)/2; if(tTwoSided(m,df)>target) lo=m; else hi=m; } return (lo+hi)/2; }

const wilson=LAB.wilson, newcombe=LAB.newcombe;
function propZ(k1,n1,k0,n0){ const p=(k1+k0)/(n1+n0), se=Math.sqrt(p*(1-p)*(1/n1+1/n0)); if(!se) return 1; const z=(k1/n1-k0/n0)/se; return Math.min(1,2*(1-normCdf(Math.abs(z)))); }
function lfact(n){ return lgamma(n+1); }
function fisher(a,b,c,d){ /* точный двусторонний для таблицы [[a,b],[c,d]] */
  const r1=a+b, r2=c+d, c1=a+c, n=r1+r2, lp=x=>lfact(r1)+lfact(r2)+lfact(c1)+lfact(n-c1)-lfact(n)-lfact(x)-lfact(r1-x)-lfact(c1-x)-lfact(r2-c1+x);
  const p0=lp(a); let s=0; for(let x=Math.max(0,c1-r2);x<=Math.min(r1,c1);x++){ const v=lp(x); if(v<=p0+1e-7) s+=Math.exp(v); } return Math.min(1,s); }
function pBin(k1,n1,k0,n0){ const N=n1+n0, K=k1+k0, e=[n1*K/N,n1*(N-K)/N,n0*K/N,n0*(N-K)/N];
  return e.some(v=>v<5)?{p:fisher(k1,n1-k1,k0,n0-k0),test:'Фишер'}:{p:propZ(k1,n1,k0,n0),test:'z'}; }
function welch(x1,x0){ const m=a=>a.reduce((s,v)=>s+v,0)/a.length, v=(a,mu)=>a.reduce((s,y)=>s+(y-mu)**2,0)/(a.length-1);
  const n1=x1.length, n0=x0.length; if(n1<2||n0<2) return {d:null,lo:null,hi:null,p:null};
  const m1=m(x1), m0=m(x0), v1=v(x1,m1), v0=v(x0,m0), se=Math.sqrt(v1/n1+v0/n0);
  if(!se) return {d:m1-m0,lo:m1-m0,hi:m1-m0,p:m1===m0?1:0};
  const df=(v1/n1+v0/n0)**2/((v1/n1)**2/(n1-1)+(v0/n0)**2/(n0-1)), t=(m1-m0)/se, q=tInv(0.975,df);
  return {d:m1-m0,lo:m1-m0-q*se,hi:m1-m0+q*se,p:tTwoSided(t,df),df}; }
function holm(ps){ /* ps: массив p (null — пропуск) → скорректированные, монотонные */
  const idx=ps.map((p,i)=>[p,i]).filter(x=>x[0]!=null).sort((a,b)=>a[0]-b[0]), m=idx.length, out=ps.map(()=>null); let run=0;
  idx.forEach(([p,i],j)=>{ run=Math.max(run,Math.min(1,(m-j)*p)); out[i]=run; }); return out; }
function srm(counts){ /* хи-квадрат согласия с равными долями */ const n=counts.reduce((a,b)=>a+b,0), k=counts.length; if(!n) return {chi2:0,p:1};
  const e=n/k, chi2=counts.reduce((s,c)=>s+(c-e)**2/e,0); return {chi2,p:Math.min(1,k===2?2*(1-normCdf(Math.sqrt(chi2))):1-gammaP((k-1)/2,chi2/2))}; }
function gammaP(a,x){ /* регуляризованная нижняя неполная гамма (ряд) — для SRM при > 2 ветвях */ let s=1/a, t=s; for(let n=1;n<500;n++){ t*=x/(a+n); s+=t; if(t<s*1e-15) break; }
  return s*Math.exp(-x+a*Math.log(x)-lgamma(a)); }

/* ── мощность: минимальный детектируемый эффект для двух долей (нормальное приближение, двусторонний α) ── */
function nPerArm(p0,p1,alpha,power){ const za=normInv(1-alpha/2), zb=normInv(power), pb=(p0+p1)/2;
  return Math.ceil((za*Math.sqrt(2*pb*(1-pb))+zb*Math.sqrt(p0*(1-p0)+p1*(1-p1)))**2/(p1-p0)**2); }
function mde(p0,n,alpha,power){ let lo=p0, hi=1-1e-9; if(nPerArm(p0,hi,alpha,power)>n) return null;
  for(let i=0;i<100;i++){ const m=(lo+hi)/2; if(nPerArm(p0,m,alpha,power)>n) lo=m; else hi=m; } return hi-p0; }

/* ── события → студенты ── */
function readEvents(file){ const raw=fs.readFileSync(file,'utf8').trim(); if(!raw) return [];
  if(raw[0]==='[') return JSON.parse(raw);
  return raw.split(/\r?\n/).filter(s=>s.trim()).map((s,i)=>{ try{ return JSON.parse(s); }catch(e){ throw new Error('строка '+(i+1)+': не JSON'); } }); }
function normalize(rows){ return rows.map(r=>{ const x=Object.assign({},r); if(x.e==null&&x.name!=null) x.e=x.name; x.ts=typeof x.ts==='string'?Date.parse(x.ts):+x.ts; return x; })
  .filter(x=>x&&LAB.okLid(x.lid)&&Number.isFinite(x.ts)&&x.e); }
/* ветвь — та же формула, что у сервера (lk/lib/lab.js → arm): FNV-1a(lid|id), для hash:'fmix' — перемешанный финализатором
   MurmurHash3 (без него ветви всех экспериментов с двумя ветвями совпадают у всех студентов — см. комментарий в lab.js) */
const armOf=(lid,x)=>{ const h=LAB.hash(lid+'|'+x.id); return x.arms[(x.hash==='fmix'?LAB.fmix(h):h)%x.arms.length]; };

function analyzeExp(x,ev,o){ o=o||{}; const t0=Date.parse(x.start+'T00:00:00Z'), t1=x.stop?Date.parse(x.stop+'T00:00:00Z')+DAY:Infinity;
  const asof=o.asof||Math.max.apply(null,ev.map(e=>e.ts).concat([0]));
  const by=new Map(); let mism=0;
  for(const e of ev){ const a=e.arms&&e.arms[x.id]; if(x.arms.indexOf(a)<0) continue; if(e.ts<t0) continue;
    if(o.checkArms!==false&&a!==armOf(e.lid,x)){ mism++; continue; }   /* ветвь в записи не по формуле — запись отбрасывается и считается */
    let s=by.get(e.lid); if(!s){ s={arm:a,L:[]}; by.set(e.lid,s); } s.L.push(e); }
  const per={}; x.arms.forEach(a=>{ per[a]={students:0,triggered:0,m:{}}; });
  const names=x.confirm.concat(x.secondary.filter(m=>x.confirm.indexOf(m)<0));
  for(const s of by.values()){ s.L.sort((p,q)=>p.ts-q.ts); const P=per[s.arm]; P.students++;
    const F=firstOf(s.L,e=>TRIGGER[x.id](e)&&e.ts>=t0&&e.ts<t1); if(!F) continue; P.triggered++;
    for(const m of names){ const v=METRICS[m].f(s.L,F,asof); if(v==null) continue; (P.m[m]=P.m[m]||[]).push(v); } }
  const ctrl=x.control, tr=x.arms.find(a=>a!==ctrl), S=srm(x.arms.map(a=>per[a].students));
  const out={id:x.id,hypothesis:x.hypothesis,arms:x.arms,control:ctrl,asof:new Date(asof).toISOString(),armMismatch:mism,
    students:Object.fromEntries(x.arms.map(a=>[a,per[a].students])),triggered:Object.fromEntries(x.arms.map(a=>[a,per[a].triggered])),
    srm:{chi2:S.chi2,p:S.p,alarm:S.p<0.001},metrics:[]};
  if(o.blind) return out;
  for(const m of names){ const M=METRICS[m], v1=per[tr].m[m]||[], v0=per[ctrl].m[m]||[], role=x.confirm.indexOf(m)>=0?(m===x.primary?'первичная':'подтверждающая'):(x.guard.indexOf(m)>=0?'ограничитель':'вторичная');
    const r={metric:m,title:M.title,type:M.type,role};
    if(M.type==='bin'){ const k1=v1.reduce((a,b)=>a+b,0), k0=v0.reduce((a,b)=>a+b,0);
      r.arms={[ctrl]:Object.assign({k:k0,n:v0.length},wilson(k0,v0.length)),[tr]:Object.assign({k:k1,n:v1.length},wilson(k1,v1.length))};
      if(v1.length&&v0.length){ r.diff=newcombe(k1,v1.length,k0,v0.length); const P=pBin(k1,v1.length,k0,v0.length); r.p=P.p; r.test=P.test; } }
    else { const mean=a=>a.length?a.reduce((s,y)=>s+y,0)/a.length:null;
      r.arms={[ctrl]:{n:v0.length,mean:mean(v0)},[tr]:{n:v1.length,mean:mean(v1)}}; const W=welch(v1,v0); r.diff={d:W.d,lo:W.lo,hi:W.hi}; r.p=W.p; r.test='Уэлч'; }
    out.metrics.push(r); }
  return out; }

function analyzeAll(rows,o){ o=o||{}; const ev=normalize(rows), list=o.exp?EXPS.filter(x=>x.id===o.exp):EXPS;
  const res=list.map(x=>analyzeExp(x,ev,o));
  if(!o.blind){ /* Холм по подтверждающему семейству (только присутствующие в разборе) */
    const cells=FAMILY.map(([id,m])=>{ const r=res.find(y=>y.id===id); return r&&r.metrics.find(z=>z.metric===m)||null; });
    const adj=holm(cells.map(c=>c&&c.p!=null?c.p:null)); cells.forEach((c,i)=>{ if(c) c.pHolm=adj[i]; }); }
  /* e1-nudge — своим разбором, со слепотой до minN (lk/lib/lab.js) */
  let e1=null; if(!o.exp||o.exp==='e1-nudge'){ try{ e1=LAB.analyze('e1-nudge',ev,o.asof); }catch(e){ e1=null; } }
  return {exps:res,e1,events:ev.length}; }

/* ── вывод ── */
const f1=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1).replace('.',',')+' %';
const fpp=v=>v==null?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toFixed(1).replace('.',','));
const fp=v=>v==null?'—':v<0.001?'<0,001':v.toFixed(3).replace('.',',');
const fn=v=>v==null?'—':(Math.round(v*100)/100).toString().replace('.',',');
function markdown(R){ const L=[];
  for(const r of R.exps){ const tr=r.arms.find(a=>a!==r.control);
    L.push('## '+r.id,'',r.hypothesis,'','Срез: '+r.asof+' · студентов: '+r.arms.map(a=>a+' '+r.students[a]).join(', ')+' · с триггером: '+r.arms.map(a=>a+' '+r.triggered[a]).join(', ')+
      ' · SRM χ² = '+fn(r.srm.chi2)+', p = '+fp(r.srm.p)+(r.srm.alarm?' — **ТРЕВОГА: перекос ветвей, разбор недействителен**':'')+(r.armMismatch?' · записей с чужой ветвью отброшено: '+r.armMismatch:''),'');
    if(!r.metrics.length){ L.push('_Слепой срез: исходы скрыты._',''); continue; }
    L.push('| Метрика | Роль | '+r.control+' (контроль) | '+tr+' | Разница, п. п. [95 % ДИ] | p | p (Холм) |','|---|---|---|---|---|---|---|');
    for(const m of r.metrics){ const A=m.arms[r.control], B=m.arms[tr];
      if(m.type==='bin') L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+A.k+'/'+A.n+' = '+f1(A.p)+' ['+f1(A.lo)+'; '+f1(A.hi)+'] | '+B.k+'/'+B.n+' = '+f1(B.p)+' ['+f1(B.lo)+'; '+f1(B.hi)+'] | '+
        (m.diff?fpp(m.diff.d)+' ['+fpp(m.diff.lo)+'; '+fpp(m.diff.hi)+']':'—')+' | '+fp(m.p)+(m.test?' ('+m.test+')':'')+' | '+(m.pHolm!=null?fp(m.pHolm):'')+' |');
      else L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | n='+A.n+', среднее '+fn(A.mean)+' | n='+B.n+', среднее '+fn(B.mean)+' | '+fn(m.diff.d)+' ['+fn(m.diff.lo)+'; '+fn(m.diff.hi)+'] | '+fp(m.p)+' (Уэлч) | |'); }
    L.push(''); }
  if(R.e1) L.push('## e1-nudge (по своей предрегистрации, lk/lib/lab.js)','',LAB.report(R.e1),'');
  return L.join('\n'); }

function powerTable(p0s,ns,alpha,power){ const L=['| p₀ \\ n на ветвь | '+ns.join(' | ')+' |','|---|'+ns.map(()=>'---').join('|')+'|'];
  for(const p0 of p0s) L.push('| '+f1(p0)+' | '+ns.map(n=>{ const d=mde(p0,n,alpha,power); return d==null?'—':'+'+(Math.round(d*1000)/10).toFixed(1).replace('.',',')+' п. п.'; }).join(' | ')+' |');
  return L.join('\n'); }

/* ── синтетические данные (для проверки и репетиции разбора) ── */
function rng(seed){ let s=seed>>>0||1; return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296); }
function lidOf(i,seed){ const AB='abcdefghijklmnopqrstuvwxyz0123456789', r=rng(i*7919+seed*104729+13); let v=''; for(let j=0;j<16;j++) v+=AB[Math.floor(r()*36)]; return v; }
/* eff: {fix:[p0,p1], next:[p0,p1], d1:[p0,p1], solo:[p0,p1], abandon:[p0,p1]} — вероятности в контроле и в лечении */
function synth(o){ o=o||{}; const N=o.students||800, seed=o.seed||1, r=rng(seed*31+7), T0=Date.parse((o.start||'2026-12-08')+'T06:00:00Z'), rows=[];
  const E=Object.assign({fix:[0.35,0.50],next:[0.45,0.58],d1:[0.25,0.35],solo:[0.20,0.30],abandon:[0.25,0.25],pfail:0.6,pwatch:0.5},o.eff||{});
  const topics=['perp','par','tang','cone'];
  for(let i=0;i<N;i++){ const lid=lidOf(i,seed), arms={}; EXPS.forEach(x=>{ arms[x.id]=armOf(lid,x); });
    if(o.skew&&arms['e2-socratic']==='socratic'&&r()<o.skew) continue;   /* потеря части ветви — для проверки SRM */
    const put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{}));
    const t=topics[Math.floor(r()*topics.length)], ts0=T0+Math.floor(r()*3*DAY), sd1='a'+i, sd2='b'+i;
    const P=(k,arm,treat)=>E[k][arm===treat?1:0];
    put('visit',ts0-60e3,{pg:'rk3'});
    /* e4: «Смотрю» */
    if(r()<E.pwatch){ const w=ts0-30*MIN; put('watch',w,{t,sd:'w'+i}); if(r()<0.8) put('watch_end',w+10*MIN,{t,sd:'w'+i});
      if(r()<P('solo',arms['e4-predict'],'predict')){ put('start',w+5*HOUR,{t,sd:'c'+i}); put('res',w+5*HOUR+600e3,{t,sd:'c'+i,ok:1,h:0}); } }
    put('start',ts0,{t,sd:sd1});
    const bad=r()<E.pfail; put('res',ts0+5*MIN,{t,sd:sd1,ok:bad?0:1,h:0});
    if(bad){ const F=ts0+5*MIN+1000, soc=arms['e2-socratic']==='socratic'; put('fail',F,{t,sd:sd1,kind:r()<0.5?'num':'self',fb:soc?'socratic':'plain',src:soc?'kb':'none'});
      const gone=r()<P('abandon',arms['e2-socratic'],'socratic');
      if(!gone){ if(r()<P('fix',arms['e2-socratic'],'socratic')) put('retry',F+(2+Math.floor(r()*10))*MIN,{t,sd:sd1,ok:1,n:1});
        else { put('retry',F+3*MIN,{t,sd:sd1,ok:0,n:1}); if(r()<0.5) put('reveal',F+4*MIN,{t,sd:sd1}); }
        if(r()<0.7){ const ok=r()<P('next',arms['e2-socratic'],'socratic'); put('start',F+6*HOUR,{t,sd:sd2}); put('res',F+6*HOUR+8*MIN,{t,sd:sd2,ok:ok?1:0,h:ok?0:1}); } } }
    /* e3: возврат на следующий день */
    if(arms['e3-plan']==='plan'){ put('plan',ts0+5*MIN+2000,{t}); if(r()<0.5) put('plan_ok',ts0+5*MIN+5000,{t,w:1+Math.floor(r()*3)}); }
    if(r()<P('d1',arms['e3-plan'],'plan')){ const d=mskDay(ts0+5*MIN)+1; put('visit',d*DAY-MSK+10*HOUR,{pg:'rk3'}); } }
  return rows; }

/* ── CLI ── */
if(require.main===module){ const A=process.argv.slice(2), arg=(k,d)=>{ const a=A.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; }, has=k=>A.includes('--'+k);
  if(has('power')){ const p0s=String(arg('p0','0.2,0.3,0.4,0.5')).split(',').map(Number), ns=String(arg('n','100,200,400')).split(',').map(Number), pw=+arg('power','0.8');
    const alphas=String(arg('alpha','0.05,0.0125')).split(',').map(Number);
    for(const al of alphas){ console.log('\nМДЭ (абсолютный прирост доли), α = '+al+' двусторонний, мощность '+pw+':\n'); console.log(powerTable(p0s,ns,al,pw)); } process.exit(0); }
  const sy=arg('synth',null); if(sy){ const rows=synth({students:+arg('students','800'),seed:+arg('seed','1'),eff:has('null')?{fix:[.35,.35],next:[.45,.45],d1:[.25,.25],solo:[.2,.2]}:undefined});
    fs.writeFileSync(sy,rows.map(x=>JSON.stringify(x)).join('\n')+'\n'); console.log('записано событий: '+rows.length+' → '+sy); process.exit(0); }
  const file=A.find(x=>!x.startsWith('--')); if(!file){ console.error('Использование: node tools/analyze-ab.js events.jsonl [--exp=id] [--json] [--blind] [--asof=ISO] | --power | --synth=файл'); process.exit(2); }
  const asof=arg('asof',null), R=analyzeAll(readEvents(file),{exp:arg('exp',null),blind:has('blind'),asof:asof?Date.parse(asof):null});
  console.log(has('json')?JSON.stringify(R,null,1):markdown(R)); }

module.exports={EXPS,FAMILY,METRICS,TRIGGER,analyzeAll,analyzeExp,armOf,synth,readEvents,normalize,markdown,
  stat:{normCdf,normInv,wilson,newcombe,propZ,fisher,pBin,welch,holm,srm,tTwoSided,tInv,nPerArm,mde},mskDay};
