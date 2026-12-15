/* Мармелад-2, слой 3: офлайн-оценка политик по журналу (Dudík 2011; SWITCH — Wang 2017).
   evaluate(logs, pi, opt) → {n, ess, ips, snips, dm, dr, switch, warnings}; у каждого оценщика {v, lo, hi, se} — перцентильный бутстрап.
   logs: [{ctx, action, propensity, reward, cands?}] — cands [{action, p}] — полное распределение журнала (если есть, поддержка проверяется точно).
   pi(a, ctx) → вероятность a у целевой политики. opt: actions (иначе — все действия журнала), qhat(ctx, a) (иначе — средние по key(ctx)×a
   с усадкой к среднему действия), key(ctx), tau (порог веса SWITCH), B (повторов бутстрапа), seed, alpha. */
'use strict';
const T=require('../policy/ts');

const mean=a=>a.reduce((s,x)=>s+x,0)/(a.length||1);
function sd(a){ const m=mean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/Math.max(1,a.length-1)); }
const quant=(a,q)=>{ const s=a.slice().sort((x,y)=>x-y), i=(s.length-1)*q, lo=Math.floor(i); return s[lo]+(s[Math.min(s.length-1,lo+1)]-s[lo])*(i-lo); };

/* модель награды по журналу: среднее по (key(ctx), a), усаженное к среднему по a (сила k), а то — к общему */
function fitQ(logs,key,k){ k=k==null?1:k; const g={}, ga={}; let S=0;
  logs.forEach(l=>{ const a=l.action, c=key(l.ctx)+'\u0000'+a; (g[c]=g[c]||[0,0]); g[c][0]+=l.reward; g[c][1]++; (ga[a]=ga[a]||[0,0]); ga[a][0]+=l.reward; ga[a][1]++; S+=l.reward; });
  const m0=S/(logs.length||1);
  return (ctx,a)=>{ const A=ga[a], ma=A?(A[0]+k*m0)/(A[1]+k):m0, C=g[key(ctx)+'\u0000'+a]; return C?(C[0]+k*ma)/(C[1]+k):ma; }; }

function evaluate(logs,pi,opt){ opt=opt||{}; const warnings=[];
  const L=logs.filter(l=>l&&l.propensity>0&&Number.isFinite(+l.reward));
  if(L.length<logs.length) warnings.push({code:'bad_rows', n:logs.length-L.length, msg:'строки без propensity > 0 или награды отброшены'});
  const n=L.length; if(!n) return {n:0, warnings:warnings.concat([{code:'empty', msg:'пустой журнал'}])};
  const acts=opt.actions||[...new Set(L.map(l=>l.action))], key0=opt.key||(c=>JSON.stringify(c)), KC=new WeakMap(), key=c=>{ if(!c||typeof c!=='object') return key0(c); let k=KC.get(c); if(k===undefined){ k=key0(c); KC.set(c,k); } return k; };
  const B=opt.B||500, alpha=opt.alpha||0.05;
  /* по строке: вес w, награда; π(a|ctx) считается один раз. Модель награды q̂ (DM-член Σ π(a)q(a), q(a_i)) — отдельно для точечной оценки и для КАЖДОЙ
     бутстрап-выборки (переобучается на ней, если не задана opt.qhat): иначе доверительный интервал не знает про ошибку обучения q̂ и получается слишком узким */
  const w=[], r=[], PI=[]; let unsup=0;
  L.forEach(l=>{ const pa=pi(l.action,l.ctx); w.push(pa/l.propensity); r.push(+l.reward); PI.push(acts.map(a=>pi(a,l.ctx)));
    if(l.cands){ const lp={}; l.cands.forEach(c=>{ lp[c.action]=c.p; }); acts.forEach((a,j)=>{ const p=PI[PI.length-1][j]; if(p>0&&!(lp[a]>0)) unsup+=p; }); } });
  /* без cands — грубая проверка: масса целевой политики на действиях из opt.actions, которых в журнале не было вовсе */
  if(!L.some(l=>l.cands)){ const seen=new Set(L.map(l=>l.action)); L.forEach((l,i)=>{ acts.forEach((a,j)=>{ if(!seen.has(a)){ const p=PI[i][j]; if(p>0) unsup+=p; } }); }); }
  const tau=opt.tau!=null?opt.tau:10;
  /* контекст модели награды для набора строк ix: q, dmv[i], qa[i] (считаются лениво и один раз на строку) */
  const mkZ=ix=>{ const qf=opt.qhat||fitQ(ix===null?L:ix.map(i=>L[i]),key), dmv=new Map(), qa=new Map();
    return {q:qf, dm:i=>{ let v=dmv.get(i); if(v===undefined){ v=0; acts.forEach((a,j)=>{ const p=PI[i][j]; if(p>0) v+=p*qf(L[i].ctx,a); }); dmv.set(i,v); } return v; },
      qa:i=>{ let v=qa.get(i); if(v===undefined){ v=qf(L[i].ctx,L[i].action); qa.set(i,v); } return v; }}; };
  const est={
    ips:(ix)=>mean(ix.map(i=>w[i]*r[i])),
    snips:(ix)=>{ let a=0,b=0; ix.forEach(i=>{ a+=w[i]*r[i]; b+=w[i]; }); return b>0?a/b:0; },
    dm:(ix,Z)=>mean(ix.map(i=>Z.dm(i))),
    dr:(ix,Z)=>mean(ix.map(i=>Z.dm(i)+w[i]*(r[i]-Z.qa(i))))
  };
  /* SWITCH по действиям (Wang 2017): Σ_a π(a)q(a)·[π(a)/μ(a) > τ] + w·r·[w ≤ τ]; μ(a) по cands; без cands у строки с весом > τ награда заменяется моделью: w·q(a_i) */
  est.switch=(ix,Z)=>mean(ix.map(i=>{ const l=L[i]; let s=w[i]<=tau?w[i]*r[i]:0;
    if(l.cands){ const lp={}; l.cands.forEach(c=>{ lp[c.action]=c.p; }); acts.forEach((a,j)=>{ const p=PI[i][j]; if(p>0&&!(lp[a]>0&&p/lp[a]<=tau)) s+=p*Z.q(l.ctx,a); }); }
    else if(w[i]>tau) s+=w[i]*Z.qa(i); return s; }));
  const all=[...Array(n).keys()], R=T.rng(opt.seed==null?7:opt.seed), boots=[];
  for(let b=0;b<B;b++){ const ix=new Array(n); for(let j=0;j<n;j++) ix[j]=Math.floor(R()*n); boots.push(ix); }
  const out={n};
  const Z0=mkZ(null), ZB=boots.map(ix=>mkZ(ix));   /* q̂ — на всей выборке и заново на каждой бутстрап-выборке */
  Object.keys(est).forEach(k=>{ const v=est[k](all,Z0), bs=boots.map((ix,b)=>est[k](ix,ZB[b])); out[k]={v, lo:quant(bs,alpha/2), hi:quant(bs,1-alpha/2), se:sd(bs)}; });
  const sw=w.reduce((s,x)=>s+x,0), sw2=w.reduce((s,x)=>s+x*x,0); out.ess=sw2>0?sw*sw/sw2:0; out.wmax=Math.max(...w); out.wmean=sw/n;
  if(out.ess<Math.max(30,0.1*n)) warnings.push({code:'small_ess', ess:+out.ess.toFixed(1), msg:'малый эффективный размер выборки — оценки неустойчивы'});
  const um=unsup/n; out.unsupported=um;
  if(um>0.01) warnings.push({code:'support', mass:+um.toFixed(3), msg:'целевая политика выбирает действия, которых журнальная не выбирала (нарушение поддержки): IPS/SNIPS смещены'});
  if(Math.abs(out.wmean-1)>0.2) warnings.push({code:'weights', wmean:+out.wmean.toFixed(2), msg:'средний вес далёк от 1 — проверьте propensity в журнале'});
  out.warnings=warnings; return out; }

module.exports={evaluate, fitQ};
