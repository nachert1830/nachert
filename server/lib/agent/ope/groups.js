/* Мармелад-2, слой 3: оценки по подгруппам (EU AI Act ст. 10, 15; UNESCO — система не должна работать хуже для слабых и отдельных групп).
   Подгруппы — только по признакам ДО решения (без утечки исхода в определение группы):
     lv — терциль начального уровня: доля верных среди первых K = 20 самостоятельных сверок студента (res без подсказки, gs, retry;
          нужно ≥ 5). Почему не p_mastery модели знаний на момент первого показа: у нового студента это приор (нет информации),
          а p_mastery позже — уже после вмешательства (агент на неё влияет). Ранняя точность — до вмешательства, если её сверки
          не попадают в оценку: исходы студента считаются только ПОСЛЕ последней сверки, вошедшей в уровень (выжигание, burn-in).
          Границы терцилей — квантили 1/3 и 2/3 по студентам с известным уровнем (от исходов оценки не зависят); нет уровня — 'na'.
     dv — устройство: 'm' (телефон/планшет) | 'd' (ПК) по User-Agent запроса — один бит, без ПДн (devOf); нет — 'na';
     tp — тема: 'rk3:<тема>' | 'dz' | 'rk2' (ключ шага), без номера шага.
   Оценки: по каждой подгруппе — IPS/SNIPS целевой и базовой политики и выгода (цель − база), ДИ — бутстрэп ПО СТУДЕНТАМ (кластерный:
   показы одного студента зависимы, построчный бутстрэп дал бы слишком узкий интервал). Разрыв выгоды по уровню: gap = выгода(low) − выгода(high),
   ДИ из тех же бутстрэп-выборок (студент — в одной терцили, выборки совместные).
     sub(logs, {target, base, dims?, B?, seed?, alpha?}) → {groups:[{dim, v, n, students, small, tgt:{ips,snips}, base:{…}, gain:{ips,snips}}], gap, n, students}
       logs: [{u (кластер — id студента; в вывод не попадает), g:{lv, dv, tp}, action, propensity, reward}]; target/base — π(a, row) → вероятность.
     publicText(r) — строка для открытого журнала Actions: подгруппы с < 5 студентами скрыты (ни чисел, ни названия). */
'use strict';
const T=require('../policy/ts');
const K_LEVEL=20, MIN_LEVEL=5, MIN_PUBLIC=5, DIMS=['lv','dv','tp'];
const quant=(a,q)=>{ if(!a.length) return NaN; const s=a.slice().sort((x,y)=>x-y), i=(s.length-1)*q, lo=Math.floor(i); return s[lo]+(s[Math.min(s.length-1,lo+1)]-s[lo])*(i-lo); };
const r4=x=>Number.isFinite(x)?+x.toFixed(4):null;

/* самостоятельная сверка из строки lab → 0 | 1 | null */
function measured(r){ if(!r||!(r.ok===0||r.ok===1)) return null;
  if(r.e==='res') return (r.h|0)>0?null:r.ok; if(r.e==='gs'||r.e==='retry') return r.ok; return null; }
/* rows lab → Map lid → {acc, n, until (ts последней сверки, вошедшей в уровень)} */
function levels(rows,opt){ opt=opt||{}; const K=opt.k||K_LEVEL, M=opt.min||MIN_LEVEL, by=new Map();
  for(const r of rows||[]){ const v=measured(r); if(v==null||!r.lid||!Number.isFinite(r.ts)) continue; if(!by.has(r.lid)) by.set(r.lid,[]); by.get(r.lid).push([r.ts,v]); }
  const out=new Map(); for(const [lid,xs] of by){ xs.sort((a,b)=>a[0]-b[0]); const f=xs.slice(0,K); if(f.length<M) continue;
    out.set(lid,{acc:f.reduce((s,x)=>s+x[1],0)/f.length, n:f.length, until:f[f.length-1][0]}); }
  return out; }
/* терцили: Map id → {acc} → Map id → 'low'|'mid'|'high' (+ границы) */
function terciles(lv){ const a=[...lv.values()].map(x=>x.acc), q1=quant(a,1/3), q2=quant(a,2/3), out=new Map();
  for(const [id,x] of lv) out.set(id,x.acc<=q1?'low':x.acc<=q2?'mid':'high'); out.cuts=[r4(q1),r4(q2)]; return out; }
/* устройство по User-Agent: один бит, сам UA не хранится */
const devOf=ua=>{ const s=String(ua||''); if(!s) return 'na'; return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Tablet/i.test(s)?'m':'d'; };
/* тема по ключу шага: 'fig:3' (РК3 id:шаг), 'rk3:fig:2' (ref), 'dz:N:n:step' → 'rk3:fig' | 'dz' | 'rk2' */
function topicOf(key,src){ const k=String(key||''); if(src==='dz'||/^dz/.test(k)) return 'dz'; if(/^rk2/.test(k)) return 'rk2';
  const m=/^(?:rk3:)?([a-z0-9_]{1,24})(?::|$)/.exec(k); return m?'rk3:'+m[1]:'na'; }

/* кластерный бутстрэп по студентам: суммы по (студент, подгруппа) → оценки на каждой выборке */
function sub(logs,opt){ opt=opt||{}; const dims=opt.dims||DIMS, B=opt.B||500, alpha=opt.alpha||0.05, tgt=opt.target, bas=opt.base;
  if(typeof tgt!=='function'||typeof bas!=='function') throw new Error('sub: нужны target и base');
  const L=(logs||[]).filter(l=>l&&l.propensity>0&&Number.isFinite(+l.reward)&&l.u!=null);
  const users=[...new Set(L.map(l=>String(l.u)))], ui=new Map(users.map((u,i)=>[u,i])), keys=['*|*'];
  dims.forEach(d=>{ new Set(L.map(l=>(l.g&&l.g[d])||'na')).forEach(v=>keys.push(d+'|'+v)); });
  const ki=new Map(keys.map((k,i)=>[k,i])), NK=keys.length;
  /* S[u][k] = [n, Σw_t·r, Σw_t, Σw_b·r, Σw_b] */
  const S=users.map(()=>new Map());
  for(const l of L){ const r=+l.reward, wt=tgt(l.action,l)/l.propensity, wb=bas(l.action,l)/l.propensity, s=S[ui.get(String(l.u))];
    const ks=[0].concat(dims.map(d=>ki.get(d+'|'+((l.g&&l.g[d])||'na'))));
    for(const k of ks){ let a=s.get(k); if(!a) s.set(k,a=[0,0,0,0,0]); a[0]++; a[1]+=wt*r; a[2]+=wt; a[3]+=wb*r; a[4]+=wb; } }
  const est=cnt=>{ const A=Array.from({length:NK},()=>[0,0,0,0,0,0]);   /* + студентов */
    for(let u=0;u<users.length;u++){ const c=cnt?cnt[u]:1; if(!c) continue; for(const [k,a] of S[u]){ const x=A[k]; for(let j=0;j<5;j++) x[j]+=c*a[j]; x[5]+=c; } }
    return A.map(x=>{ const n=x[0]; if(!n) return null; const ti=x[1]/n, bi=x[3]/n, ts=x[2]>0?x[1]/x[2]:NaN, bs=x[4]>0?x[3]/x[4]:NaN;
      return {n, st:x[5], ti, bi, ts, bs, gi:ti-bi, gs:ts-bs}; }); };
  const E0=est(null), R=T.rng(opt.seed==null?11:opt.seed), boots=[];
  for(let b=0;b<B;b++){ const c=new Array(users.length).fill(0); for(let j=0;j<users.length;j++) c[Math.floor(R()*users.length)]++; boots.push(est(c)); }
  const ci=(k,f)=>{ const v=E0[k]?E0[k][f]:NaN, bs=boots.map(e=>e[k]?e[k][f]:NaN).filter(Number.isFinite); return {v:r4(v), lo:r4(quant(bs,alpha/2)), hi:r4(quant(bs,1-alpha/2))}; };
  const groups=keys.map((k,i)=>{ const [dim,v]=k.split('|'), e=E0[i]; if(!e) return null;
    return {dim, v, n:e.n, students:e.st, small:e.st<MIN_PUBLIC, tgt:{ips:ci(i,'ti'), snips:ci(i,'ts')}, base:{ips:ci(i,'bi'), snips:ci(i,'bs')}, gain:{ips:ci(i,'gi'), snips:ci(i,'gs')}}; }).filter(Boolean);
  /* разрыв выгоды: слабые − сильные (по SNIPS и IPS) */
  let gap=null; const lo=ki.get('lv|low'), hi=ki.get('lv|high');
  if(lo!=null&&hi!=null&&E0[lo]&&E0[hi]){ gap={};
    for(const f of ['gi','gs']){ const v=E0[lo][f]-E0[hi][f], bs=boots.map(e=>e[lo]&&e[hi]?e[lo][f]-e[hi][f]:NaN).filter(Number.isFinite);
      gap[f==='gi'?'ips':'snips']={v:r4(v), lo:r4(quant(bs,alpha/2)), hi:r4(quant(bs,1-alpha/2))}; } }
  return {n:L.length, students:users.length, groups, gap}; }

/* строка для открытого журнала: только подгруппы с ≥ 5 студентами; малые — не называются (только их число) */
function publicText(r,title){ if(!r||!r.groups) return (title||'Подгруппы')+': нет данных.';
  const big=r.groups.filter(g=>!g.small&&g.dim!=='*'), hidden=r.groups.filter(g=>g.small&&g.dim!=='*').length, f=x=>x&&x.v!=null?x.v+' ['+x.lo+'; '+x.hi+']':'—';
  return (title||'Подгруппы')+': '+(big.length?big.map(g=>g.dim+':'+g.v+' n='+g.students+' выгода '+f(g.gain.snips)).join('; '):'нет подгрупп с ≥ '+MIN_PUBLIC+' студентами')
    +(hidden?'; скрыто малых подгрупп: '+hidden:'')+(r.gap&&!pubSmall(r)?'; разрыв слабые − сильные '+f(r.gap.snips):'')+'.'; }
const pubSmall=r=>r.groups.some(g=>g.dim==='lv'&&(g.v==='low'||g.v==='high')&&g.small);

module.exports={K_LEVEL, MIN_LEVEL, MIN_PUBLIC, DIMS, measured, levels, terciles, devOf, topicOf, sub, publicText};
