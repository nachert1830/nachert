/* Мармелад-2, слой 3: Thompson sampling с ограничениями — чистая математика, без хранилища.
   Распределение решения: π = ε-пол( (1−ρ)·базовая + ρ·TS ) на допустимых действиях (маска — actions.js).
   TS(a) — доля побед a в M выборках из апостериоров (Монте-Карло, генератор по seed): это и есть вероятность, с которой выбирается a,
   поэтому propensity в журнале точна для того распределения, из которого действительно тянули.
   Апостериор иерархический: действие → (действие × тип шага) → (действие × тип шага × тип ошибки); приор уровня — среднее родителя с силой κ.
   ρ — доля отхода от базовой (conservative bandits, Wu 2016). До 19.12 ρ рос, только пока нижняя граница выигрыша TS над базовой ≥ 0 (превосходство):
   при ρ=0,05 веса (TS−base)/p доходят до ~16, sd оценки ≈ 2,5 при среднем ≈ 0,05 — граница не открывалась раньше ~4·10⁴ наград, ρ стоял на полу.
   Теперь (margin > 0) — граница не-уступки из той же статьи: π_ρ = (1−ρ)·base + ρ·TS теряет к базовой не больше ρ·|lb_TS| (lb_TS — граница выигрыша
   самого Thompson, который смесь разыгрывает; цель превосходства 'greedy' для неё не годится), поэтому ρ можно поднимать
   до ρ* = margin·V̂(base)/|lb| (V̂ — нижняя граница IPS-оценки ценности базовой): с вероятностью ≥ 1−α (граница всегда-валидна) ожидаемая
   потеря к базовой ≤ margin·V(base) на решение. С ростом ρ веса падают ~1/ρ — дисперсия и |lb| сжимаются, ворота открываются за тысячи наград.
   Ступень: без доказанного выигрыша (lb < 0) ρ не выше rhoNI (0,3) — отход от базовой без выигрыша ограничен; веса при ρ=0,3 в ~6 раз меньше,
   дисперсия оценки выигрыша — во столько же. При lb ≥ 0 — как прежде, шаг вверх до rhoMax; ρ ниже ρ0 не опускается. margin=0 — прежнее правило. */
'use strict';
/* FNV-1a + mulberry32: одинаковый seed — одинаковые решения */
function hash(s){ let h=0x811c9dc5; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
function rng(seed){ let a=(typeof seed==='number'?seed:hash(seed))>>>0;
  return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }; }
function normal(R){ let u=0; while(u<=1e-12) u=R(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*R()); }
/* Марсалья–Цанг */
function gamma(k,R){ if(k<1) return gamma(k+1,R)*Math.pow(Math.max(R(),1e-300),1/k);
  const d=k-1/3, c=1/Math.sqrt(9*d); for(;;){ let x, v; do{ x=normal(R); v=1+c*x; }while(v<=0); v=v*v*v; const u=R();
    if(u<1-0.0331*x*x*x*x||Math.log(u)<0.5*x*x+d*(1-v+Math.log(v))) return d*v; } }
function beta(a,b,R){ const x=gamma(a,R), y=gamma(b,R); return x/(x+y); }

const DEF={eps:0.01, kappa:4, mc:256, rho0:0.05, rhoMax:1, rhoStep:0.02, nMin:200, z:1.96, gain:'dr', epsSafe:0.06, seq:true, alpha:0.05, target:'greedy', margin:0.05, rhoNI:0.3};
/* уровни иерархии: ключи контекста от общего к частному */
/* режим (coach — «Решу сам», explain — «Смотрю») — первый уровень: в режимах разные и базовая политика, и сами ученики (в «Смотрю» — слабее),
   без него апостериор действия смешивает их (цифровой двойник: выигрыш над базовой в каждом режиме смазывался до нуля) */
const md=c=>'md:'+(c.mode||'-');
/* состояние борьбы (features/: буксует / уходит) и прокликивание — тоже только на самом частном уровне и только когда есть:
   «продвигается» и «нет признаков» дают прежний ключ */
const beh=c=>c.feat_off&&c.feat_off.indexOf('cell')>=0?'':(c.struggle==='stuck'||c.struggle==='leaving'?'|sg:'+c.struggle:'')+(c.gaming?'|gm':'');
const LEVELS=[()=>'*', md, c=>md(c)+'|st:'+(c.step_type||'-'), c=>md(c)+'|st:'+(c.step_type||'-')+'|er:'+(c.err_type||c.misconception||'-')+(c.hc?'|hc':'')+beh(c)];
/* hc — признак уверенной ошибки — только на самом частном уровне: без него ключи ячеек прежние (счётчики не теряются) */
const cellId=(a,lv,ctx)=>a+'|'+LEVELS.slice(0,lv+1).map(f=>f(ctx)).join('/');

/* cells: [{s, f}] по уровням для действия → параметры беты самого частного уровня */
function posterior(cells,kappa){ let A=1+((cells[0]&&cells[0].s)||0), B=1+((cells[0]&&cells[0].f)||0);
  for(let i=1;i<cells.length;i++){ const m=A/(A+B), c=cells[i]||{}; A=kappa*m+(c.s||0); B=kappa*(1-m)+(c.f||0); }
  return {a:A, b:B, mean:A/(A+B)}; }

/* доля побед в M выборках (ничьи — поровну) */
function tsProbs(post,ids,mc,R){ const w={}; ids.forEach(id=>{ w[id]=0; });
  for(let m=0;m<mc;m++){ let best=-1, top=[]; for(const id of ids){ const x=beta(post[id].a,post[id].b,R); if(x>best+1e-15){ best=x; top=[id]; } else if(Math.abs(x-best)<=1e-15) top.push(id); }
    top.forEach(id=>{ w[id]+=1/top.length; }); }
  ids.forEach(id=>{ w[id]/=mc; }); return w; }

/* базовая политика → распределение на допустимых; недопустимый совет базовой уходит в none */
function normBase(b,ids){ const o={}; ids.forEach(id=>{ o[id]=0; });
  if(typeof b==='string') b={[b]:1}; let S=0; Object.keys(b||{}).forEach(id=>{ if(id in o&&b[id]>0){ o[id]+=+b[id]; S+=+b[id]; } });
  if(S<=0){ o[ids.indexOf('none')>=0?'none':ids[0]]=1; return o; } ids.forEach(id=>{ o[id]/=S; }); return o; }

/* итоговое распределение: смесь и ε-пол; ε урезается, чтобы K·ε ≤ 1/2 */
/* safe — действия с дешёвой утечкой: им — свой пол исследования es (поддержка для оценки выигрыша без весов 1/ε) */
function mix(base,ts,ids,rho,eps,safe,es){ const K=ids.length, e=Math.min(eps,0.5/K), o={};
  const S=safe?ids.filter(id=>safe.indexOf(id)>=0):[], f=S.length?Math.min(es||0,0.4/S.length):0, rest=1-K*e-S.length*f;
  ids.forEach(id=>{ o[id]=rest*((1-rho)*base[id]+rho*ts[id])+e+(S.indexOf(id)>=0?f:0); }); return {p:o, eps:e, epsSafe:f}; }

function pick(p,ids,R){ const u=R(); let c=0; for(const id of ids){ c+=p[id]; if(u<c) return id; } return ids[ids.length-1]; }

/* консервативный порог: статистика выигрыша g = r·(TS(a) − base(a)) / p(a) — несмещённая оценка V(TS) − V(base) */
function lowerBound(st,z){ if(!st.n) return -Infinity; const m=st.sum/st.n, v=Math.max(0,st.sq/st.n-m*m); return m-z*Math.sqrt(v/Math.max(1,st.n-1)); }
/* всегда-валидная нижняя граница (граница нормальной смеси, Howard и др. 2021): можно смотреть после каждой награды —
   вероятность хоть раз ошибочно увидеть lb ≥ 0 при нулевом выигрыше ≤ α (обычная z-граница при повторных просмотрах этого не даёт) */
function seqBound(st,alpha,n0){ if(!st.n) return -Infinity; const m=st.sum/st.n, v=Math.max(1e-6,st.sq/st.n-m*m), V=v*st.n, c=v*(n0||50);
  return m-Math.sqrt((V+c)*Math.log((V+c)/(c*alpha*alpha)))/st.n; }
/* нижняя граница ценности базовой: IPS r·base(a)/p(a) (веса ≤ ~1/(1−ρ)), сумма sb и квадраты sbq — в состоянии ворот */
function baseValue(st,z){ if(!(st.n>0)||!(st.sb>0)) return 0; const m=st.sb/st.n, v=Math.max(0,(st.sbq||st.sb)/st.n-m*m); return Math.max(0,m-(z||1.96)*Math.sqrt(v/Math.max(1,st.n-1))); }
/* потолок ρ по не-уступке: margin·V̂(base)/|lb| (lb < 0); lb ≥ 0 — rhoMax */
function rhoCap(st,o,lb){ if(lb>=0) return o.rhoMax; if(!(o.margin>0)) return o.rho0; const vb=baseValue(st,o.z); return vb>0?Math.min(o.rhoMax,o.rhoNI==null?1:o.rhoNI,o.margin*vb/(-lb)):o.rho0; }
function nextRho(st,o){ const lb=o.seq?seqBound(st,o.alpha||0.05,o.nMin):lowerBound(st,o.z); if(st.n<o.nMin) return st.rho;
  if(lb>=0) return Math.min(o.rhoMax,st.rho+o.rhoStep);
  if(!(o.margin>0)) return Math.max(o.rho0,st.rho-o.rhoStep);   /* прежнее правило (превосходство) */
  /* не-уступка — по выигрышу самого Thompson (sum2/sq2/n2: смесь разыгрывает его, а цель превосходства может быть жадной); нет этих итогов — по основным */
  const s2=st.n2>0?{n:st.n2, sum:st.sum2, sq:st.sq2}:st, lb2=s2.n<o.nMin?-Infinity:o.seq?seqBound(s2,o.alpha||0.05,o.nMin):lowerBound(s2,o.z);
  const cap=Math.max(o.rho0,rhoCap(st,o,Math.min(lb2,-1e-12))), r=st.rho;
  if(r<cap-1e-12) return Math.min(cap,r+o.rhoStep);
  if(r>cap+1e-12) return Math.max(cap,r-o.rhoStep);
  return r; }

module.exports={DEF,LEVELS,hash,rng,beta,cellId,posterior,tsProbs,normBase,mix,pick,lowerBound,seqBound,baseValue,rhoCap,nextRho};
