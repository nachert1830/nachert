#!/usr/bin/env node
/* Аудит петли обучения Мармелада-2 по живой базе: учится ли агент со временем. Только агрегаты — в журнал Actions (.github/workflows/agent-learn-audit.yml).
   node tools/agent/learn-audit.js [--retro=6] [--json OUT]  — нужны YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET (server/tools/agent-env.js).
   node tools/agent/learn-audit.js --snapshot snap.json     — то же по снимку {ag_cfg:[…], ag_ix:[…], ag_dec:[…], ag_mem:[…], lab:[…]} (тест; в git не класть).
   Что считает: (1) версии параметров модели ученика (ag_cfg learner|params) и ретро-прогон ворот tune.js на срезах по неделям (dry);
   (2) бандит стиля: показы/награды по дням и стилям, апостериоры, холдаут против бандита (разность долей с ДИ) и IPS/SNIPS (ope/) для «всегда стиль s»;
   (3) правила памяти опыта по состояниям и происхождению (mine:*); (4) использование: ходы по дням (ag_ix tday|ДЕНЬ), решения ag_dec, 👍/👎, повторные вопросы;
   (5) качество модели ученика на живых данных по неделям (AUC / log-loss прогноза следующего исхода) — параметры по умолчанию и принятые.
   Защита данных: нет lid, текста и id; группы меньше 5 разных студентов — скрыты (null). */
'use strict';
const fs=require('fs');
const ROOT='../../server/lib/';
const AS=require(ROOT+'agent/store'), TUNE=require(ROOT+'agent/learn/tune'), OPE=require(ROOT+'agent/ope'), V=require(ROOT+'agent/learn/vocab');
const DAY=864e5, WEEK=7*DAY, MINK=5;
const EV=new Set(['res','gs','retry','agq','agfb','agint','agsug']);
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const weekOf=t=>{ const d=new Date(Math.floor(t/DAY)*DAY), wd=(d.getUTCDay()+6)%7; return dayOf(d.getTime()-wd*DAY); };   /* понедельник недели */
const r4=v=>v==null||!Number.isFinite(v)?null:Math.round(v*1e4)/1e4;
const k5=(n,lids)=>lids>=MINK?n:null;

async function scanAll(store,t,filter){ const out=[]; let cur=null;
  if(!store.scanPage) return store.scan(t,filter);
  do{ const P=await store.scanPage(t,cur,1000); for(const x of P.items||[]) if(!filter||filter(x)) out.push(x); cur=P.next||null; }while(cur);
  return out; }

/* AUC (Манн–Уитни, с учётом связей) */
function auc(y,p){ const n=y.length; if(!n) return null; const ix=[...Array(n).keys()].sort((a,b)=>p[a]-p[b]); let pos=0, sr=0;
  for(let i=0;i<n;){ let j=i; while(j+1<n&&p[ix[j+1]]===p[ix[i]]) j++; const rk=(i+j)/2+1; for(let q=i;q<=j;q++) if(y[ix[q]]){ pos++; sr+=rk; } i=j+1; }
  const neg=n-pos; return pos&&neg?(sr-pos*(pos+1)/2)/(pos*neg):null; }
function ll(y,p){ let s=0; for(let i=0;i<y.length;i++) s-=y[i]?Math.log(p[i]):Math.log(1-p[i]); return y.length?s/y.length:null; }
/* бутстрап по студентам: ДИ разности log-loss / AUC (группы — индексы строк по студенту) */
function bootLL(groups,y,pa,pb,B){ const R=mulberry(11), d=[]; const G=groups.length; if(G<MINK) return null;
  for(let b=0;b<B;b++){ let sa=0,sb=0,n=0; for(let g=0;g<G;g++){ const ix=groups[Math.floor(R()*G)]; for(const i of ix){ sa-=y[i]?Math.log(pa[i]):Math.log(1-pa[i]); sb-=y[i]?Math.log(pb[i]):Math.log(1-pb[i]); n++; } } d.push((sa-sb)/n); }
  d.sort((a,b)=>a-b); return [r4(d[Math.floor(0.025*B)]),r4(d[Math.floor(0.975*B)])]; }
function mulberry(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
/* разность долей (Уилсон для каждой, Ньюкомб для разности) */
function wilson(s,n){ if(!n) return [null,null]; const z=1.96, p=s/n, d=1+z*z/n, c=(p+z*z/(2*n))/d, h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d; return [c-h,c+h]; }
function newcombe(s1,n1,s2,n2){ if(!n1||!n2) return null; const [l1,u1]=wilson(s1,n1), [l2,u2]=wilson(s2,n2), p1=s1/n1, p2=s2/n2, d=p1-p2;
  return {d:r4(d), lo:r4(d-Math.sqrt((p1-l1)**2+(u2-p2)**2)), hi:r4(d+Math.sqrt((u1-p1)**2+(p2-l2)**2))}; }

async function audit(store,o){ o=o||{}; const now=o.now||Date.now(), out={at:new Date(now).toISOString()};
  /* ── (1) версии параметров ── */
  const cfg=await scanAll(store,'ag_cfg'), C=new Map(cfg.map(x=>[String(x.id),x]));
  const lp=C.get(TUNE.CFG_ID)||null;
  out.learner_params={exists:!!lp, cur:lp?lp.cur|0:0, off:!!(lp&&lp.off), updated:lp&&lp.at?dayOf(lp.at):null,
    versions:lp&&Array.isArray(lp.vers)?lp.vers.map(v=>({v:v.v, day:v.at?dayOf(v.at):null, m:v.m})):[], rollback_evidence:lp?(lp.cur|0)<Math.max(0,...(lp.vers||[]).map(v=>v.v)):false};
  const last=C.get('learn|last'); out.learn_last=last?{day:last.at?dayOf(last.at):null, tune:last.tune, style:last.style, mine:last.mine, stats:last.stats&&{students:last.stats.students, fb:last.stats.fb, ask:last.stats.ask}}:null;
  const sc=C.get('sty|cells'); out.style_cells=sc?{n:sc.n|0, at:sc.at?dayOf(sc.at):null, cells:Object.entries(sc.cells||{}).map(([k,c])=>{ const [i,s]=k.split('|'), n=c.s+c.f; return {i, style:s, s:c.s, f:c.f, n, post_mean:r4((1+c.s)/(2+n)), post_sd:r4(Math.sqrt((1+c.s)*(1+c.f)/((2+n)**2*(3+n))))}; })}:null;
  out.cfg_ids=[...new Set(cfg.map(x=>String(x.id).split('|')[0]))].sort().map(p=>({p, n:cfg.filter(x=>String(x.id).split('|')[0]===p).length}));

  /* ── ag_ix: индексы по префиксу ── */
  const ix=await scanAll(store,AS.IX), pre={}; ix.forEach(x=>{ const p=String(x.h).split('|')[0]; pre[p]=(pre[p]||0)+1; }); out.ix_prefix=pre;
  /* (4) ходы по дням */
  const td={}; ix.filter(x=>String(x.h).startsWith('tday|')).forEach(x=>{ const d=String(x.h).slice(5); const a=td[d]||(td[d]={rows:0, ask:0, rub:0, leaks:0}); a.rows++; a.ask+=x.ask|0; a.rub+=+x.rub||0; a.leaks+=x.leaks|0; });
  out.turns_by_day=Object.keys(td).sort().map(d=>({day:d, rows:td[d].rows, ask:td[d].ask, rub:r4(td[d].rub), leaks:td[d].leaks}));
  /* (2) бандит: журнал выбора стиля */
  const sty=ix.filter(x=>String(x.h).startsWith('sty|'));
  const sd={}; sty.forEach(x=>{ const d=String(x.h).slice(4), a=sd[d]||(sd[d]={n:0, hold:0, bandit:0, done:0, rw1:0, rw0:0, expired:0, rep:0, dec:0, st:{}}); a.n++; a[x.sa==='hold'?'hold':'bandit']++; if(x.rep) a.rep++; if(x.dec) a.dec++;
    if(x.done){ if(x.rw===1){ a.done++; a.rw1++; } else if(x.rw===0){ a.done++; a.rw0++; } else a.expired++; } if(x.st) a.st[x.st]=(a.st[x.st]||0)+1; });
  out.style_by_day=Object.keys(sd).sort().map(d=>Object.assign({day:d},sd[d]));
  const fin=sty.filter(x=>x.done&&(x.rw===0||x.rw===1)&&x.p>0);
  const H=fin.filter(x=>x.sa==='hold'), Bn=fin.filter(x=>x.sa==='bandit'), sum=a=>a.reduce((s,x)=>s+x.rw,0);
  out.style_ab={log_rows:sty.length, rewarded:fin.length, hold:{n:H.length, r:sum(H), rate:H.length?r4(sum(H)/H.length):null, ci:wilson(sum(H),H.length).map(r4)},
    bandit:{n:Bn.length, r:sum(Bn), rate:Bn.length?r4(sum(Bn)/Bn.length):null, ci:wilson(sum(Bn),Bn.length).map(r4)}, diff_bandit_minus_hold:newcombe(sum(Bn),Bn.length,sum(H),H.length),
    by_style:V.STYLES.concat(['none']).map(s=>{ const g=fin.filter(x=>(x.st||'none')===s); return {style:s, n:g.length, r:sum(g), rate:g.length?r4(sum(g)/g.length):null}; }),
    by_week:[...new Set(fin.map(x=>weekOf(x.t)))].sort().map(w=>{ const g=fin.filter(x=>weekOf(x.t)===w), h=g.filter(x=>x.sa==='hold'), b=g.filter(x=>x.sa==='bandit'); return {week:w, bandit_n:b.length, bandit_r:sum(b), hold_n:h.length, hold_r:sum(h)}; })};
  if(fin.length>=20){ const logs=fin.map(x=>({ctx:{i:x.i}, action:x.st||'none', propensity:x.p, reward:x.rw})), acts=V.STYLES.concat(['none']);
    out.style_ope=acts.map(a=>{ const e=OPE.evaluate(logs,(b)=>b===a?1:0,{actions:acts, B:300, key:c=>c.i}); return {target:'always_'+a, n:e.n, ess:r4(e.ess), ips:e.ips&&{v:r4(e.ips.v), lo:r4(e.ips.lo), hi:r4(e.ips.hi)}, snips:e.snips&&{v:r4(e.snips.v), lo:r4(e.snips.lo), hi:r4(e.snips.hi)}, warn:(e.warnings||[]).map(w=>w.code)}; });
    const pw=fin.map(x=>x.p); out.style_prop={min:r4(Math.min(...pw)), max:r4(Math.max(...pw)), mean_w_bandit:r4(Bn.reduce((s,x)=>s+1/x.p,0)/Math.max(1,Bn.length))}; }
  /* (3) решения агента и награды (rew|ДЕНЬ, ag_dec) */
  const rew=ix.filter(x=>String(x.h).startsWith('rew|')), rd={}; rew.forEach(x=>{ const d=String(x.h).slice(4), a=rd[d]||(rd[d]={n:0, r:0}); a.n++; a.r+=+x.rw||0; });
  out.rewarded_by_day=Object.keys(rd).sort().map(d=>({day:d, n:rd[d].n, mean_r:r4(rd[d].r/rd[d].n)}));
  const dec=await scanAll(store,'ag_dec'), dd={}; dec.forEach(x=>{ if(!x.ts) return; const d=dayOf(x.ts), a=dd[d]||(dd[d]={n:0, rewarded:0, r:0, student:0, act:{}}); a.n++; if(x.by==='student') a.student++; if(x.r!=null){ a.rewarded++; a.r+=+x.r; } a.act[x.action]=(a.act[x.action]||0)+1; });
  out.decisions_by_day=Object.keys(dd).sort().map(d=>({day:d, n:dd[d].n, student:dd[d].student, rewarded:dd[d].rewarded, mean_r:dd[d].rewarded?r4(dd[d].r/dd[d].rewarded):null, actions:dd[d].act}));
  const pc=C.get('cells')||null; out.policy_cfg_ids=cfg.filter(x=>/^(rho|win|main)/.test(String(x.id))).map(x=>String(x.id)).slice(0,20);
  const mem=await scanAll(store,'ag_mem'), ms={}; mem.forEach(x=>{ const org=x.prov&&x.prov.origin?String(x.prov.origin).split(':')[0]:(x.src||'?'); const k=(x.state||'?')+'|'+org; ms[k]=(ms[k]||0)+1; });
  out.memory_rules=Object.entries(ms).map(([k,n])=>{ const [state,origin]=k.split('|'); return {state, origin, n}; }).sort((a,b)=>a.state<b.state?-1:1);
  out.memory_rules_by_month=(()=>{ const m={}; mem.forEach(x=>{ if(!x.created) return; const k=dayOf(x.created).slice(0,7)+'|'+(x.state||'?'); m[k]=(m[k]||0)+1; }); return m; })();

  /* журнал ученика Мармелада-2 (ag_ev: h = sid) и снимки — только счётчики */
  const ev=await scanAll(store,'ag_ev'), ed={}; ev.forEach(x=>{ const t=+x.t||+String(x.r||'').split('#')[0]||0; const d=t?dayOf(t):'?', a=ed[d]||(ed[d]={n:0, sids:new Set(), kinds:{}}); a.n++; a.sids.add(String(x.h)); a.kinds[x.kind||x.k||'?']=(a.kinds[x.kind||x.k||'?']||0)+1; });
  out.ag_ev={rows:ev.length, students:new Set(ev.map(x=>String(x.h))).size, by_day:Object.keys(ed).sort().map(d=>({day:d, n:ed[d].n, students:k5(ed[d].sids.size,ed[d].sids.size), kinds:ed[d].kinds}))};
  try{ const sn=await scanAll(store,'ag_snap'); out.ag_snap={rows:sn.length}; }catch(e){ out.ag_snap={error:String(e.message).slice(0,80)}; }
  out.canary=ix.filter(x=>String(x.h).startsWith('canary|')).map(x=>{ const b=x.body||{}; const pick=o=>o&&typeof o==='object'?JSON.parse(JSON.stringify(o,(k,v)=>typeof v==='string'&&v.length>40?undefined:v)):o; return {day:String(x.h).slice(7), students:pick(b.students), outcomes:pick(b.outcomes||b.out), turns:pick(b.turns), alarms:b.alarms}; });
  /* журнал «Наставника» сайта (/api/rk3/ask → mmlog src rk3): именно с ним говорят студенты; только счётчики, текст вопроса не читается в вывод */
  try{ const ml=await scanAll(store,'mmlog',x=>x&&x.src==='rk3'), md={};
    ml.forEach(x=>{ const d=dayOf(+x.ts||0), a=md[d]||(md[d]={n:0, good:0, bad:0, out1:0, out0:0, x14:0, via:{}, d3:0}); a.n++; if(x.good===1) a.good++; else if(x.good===0) a.bad++; if(x.out===1) a.out1++; else if(x.out===0) a.out0++; if(x.x14) a.x14++; a.via[x.via||'?']=(a.via[x.via||'?']||0)+1; if(x.d3) a.d3++; });
    out.mmlog_rk3_by_day=Object.keys(md).sort().map(d=>Object.assign({day:d},md[d]));
    out.mmlog_rk3_by_week=[...new Set(ml.map(x=>weekOf(+x.ts||0)))].sort().map(w=>{ const g=ml.filter(x=>weekOf(+x.ts||0)===w), good=g.filter(x=>x.good===1).length, bad=g.filter(x=>x.good===0).length, o1=g.filter(x=>x.out===1).length, o0=g.filter(x=>x.out===0).length;
      return {week:w, n:g.length, good, bad, good_share:good+bad?r4(good/(good+bad)):null, good_ci:wilson(good,good+bad).map(r4), out1:o1, out0:o0, out_rate:o1+o0?r4(o1/(o1+o0)):null}; }); }
  catch(e){ out.mmlog_error=String(e.message).slice(0,80); }

  /* ── lab ── */
  const rows=o.rows||await scanAll(store,'lab',x=>x&&EV.has(x.e)&&Number.isFinite(x.ts));
  out.lab={rows:rows.length, by_e:{}}; rows.forEach(r=>{ out.lab.by_e[r.e]=(out.lab.by_e[r.e]||0)+1; });
  const ag=rows.filter(r=>r.e==='agq'||r.e==='agfb'||r.e==='agint'||r.e==='agsug'), ud={};
  const lastQ=new Map(); ag.slice().sort((a,b)=>a.ts-b.ts).forEach(r=>{ const d=dayOf(r.ts), a=ud[d]||(ud[d]={agq:0, agint:0, agsug:0, up:0, down:0, rep:0, lids:new Set(), qlids:new Set()}); a.lids.add(r.lid);
    if(r.e==='agq'){ a.agq++; a.qlids.add(r.lid); const k=r.lid+'|'+(r.t||''), p=lastQ.get(k); if(p!=null&&r.ts-p<15*6e4) a.rep++; lastQ.set(k,r.ts); }
    else if(r.e==='agfb'){ if(r.v===1) a.up++; else a.down++; } else a[r.e]++; });
  out.usage_by_day=Object.keys(ud).sort().map(d=>{ const a=ud[d], L=a.lids.size; return {day:d, students:k5(L,L), agq:k5(a.agq,L), agint:k5(a.agint,L), agsug:k5(a.agsug,L), up:k5(a.up,L), down:k5(a.down,L), repeat_q_15min:k5(a.rep,L)}; });
  const tot=Object.values(ud).reduce((s,a)=>({agq:s.agq+a.agq, up:s.up+a.up, down:s.down+a.down, rep:s.rep+a.rep}),{agq:0,up:0,down:0,rep:0}), allL=new Set(ag.map(r=>r.lid)).size;
  out.usage_total=allL>=MINK?Object.assign({students:allL, repeat_share:tot.agq?r4(tot.rep/tot.agq):null, up_share:tot.up+tot.down?r4(tot.up/(tot.up+tot.down)):null, up_ci:wilson(tot.up,tot.up+tot.down).map(r4)},tot):{students_lt5:true};
  const uw={}; ag.forEach(r=>{ const w=weekOf(r.ts), a=uw[w]||(uw[w]={agq:0, up:0, down:0, rep:0, lids:new Set()}); a.lids.add(r.lid); if(r.e==='agq') a.agq++; if(r.e==='agfb'){ if(r.v===1) a.up++; else a.down++; } });
  out.usage_by_week=Object.keys(uw).sort().map(w=>{ const a=uw[w], L=a.lids.size; return L>=MINK?{week:w, students:L, agq:a.agq, up:a.up, down:a.down, up_share:a.up+a.down?r4(a.up/(a.up+a.down)):null}:{week:w, students:null}; });

  /* ── (5) качество модели ученика по неделям ── */
  const S=TUNE.sequences(rows), lids=[...S.keys()].filter(l=>S.get(l).length>=2).sort(), seqs=lids.map(l=>S.get(l).slice(-TUNE.DEF.maxSeq));
  const acc=TUNE.toParams(TUNE.fromParams(null)), cur=out.learner_params.cur?(lp.vers.find(v=>v.v===lp.cur)||{}).params:null;
  const sp=TUNE.split(lids,TUNE.DEF), vaSet=new Set(sp.va);
  const pD=TUNE.predict(null,seqs), pC=cur?TUNE.predict(cur,seqs):null;
  /* наивный прогноз: доля верных студента до события (сглаживание к 0,7) */
  const pN=seqs.map(s=>{ let a=0.7*2, n=2; return s.map(x=>{ const p=a/n; a+=x.ok; n++; return p; }); });
  const flat=(sel)=>{ const y=[], d=[], c=[], nv=[], wk=[], lidOf=[], grp=new Map(); seqs.forEach((s,i)=>{ if(!sel(lids[i])) return; s.forEach((x,j)=>{ grp.has(i)||grp.set(i,[]); grp.get(i).push(y.length); y.push(x.ok); d.push(pD[i][j]); c.push(pC?pC[i][j]:null); nv.push(Math.min(1-1e-6,Math.max(1e-6,pN[i][j]))); wk.push(weekOf(x.t)); lidOf.push(i); }); }); return {y,d,c,nv,wk,lidOf,grp}; };
  const kt=(F,label)=>{ const weeks=[...new Set(F.wk)].sort(), res=[];
    for(const w of weeks){ const ix=F.wk.map((x,i)=>x===w?i:-1).filter(i=>i>=0), L=new Set(ix.map(i=>F.lidOf[i])).size; if(L<MINK){ res.push({week:w, students:null}); continue; }
      const y=ix.map(i=>F.y[i]), g=a=>ix.map(i=>a[i]); res.push({week:w, students:L, n:ix.length, base:r4(y.reduce((s,v)=>s+v,0)/y.length), auc_default:r4(auc(y,g(F.d))), ll_default:r4(ll(y,g(F.d))),
        auc_cur:pC?r4(auc(y,g(F.c))):null, ll_cur:pC?r4(ll(y,g(F.c))):null, auc_naive:r4(auc(y,g(F.nv))), ll_naive:r4(ll(y,g(F.nv)))}); }
    const all={students:F.grp.size, n:F.y.length, auc_default:r4(auc(F.y,F.d)), ll_default:r4(ll(F.y,F.d)), auc_naive:r4(auc(F.y,F.nv)), ll_naive:r4(ll(F.y,F.nv))};
    if(pC){ all.auc_cur=r4(auc(F.y,F.c)); all.ll_cur=r4(ll(F.y,F.c)); all.ll_cur_minus_default_ci=bootLL([...F.grp.values()],F.y,F.c,F.d,300); }
    return {label, all, by_week:res}; };
  out.kt_live={students:lids.length, interactions:seqs.reduce((a,s)=>a+s.length,0), cur_version:out.learner_params.cur, all:kt(flat(()=>true),'все студенты'), holdout:kt(flat(l=>vaSet.has(l)),'отложенные 20 % (tune.split)')};

  /* ── (1б) ретро-прогон ворот tune.js по срезам (dry): что было бы предложено/принято в конце каждой недели ── */
  const retro=+o.retro||0; out.tune_retro=[];
  if(retro>0){ const tsAll=rows.map(r=>r.ts).sort((a,b)=>a-b), tEnd=tsAll[tsAll.length-1]||now; let saved=null;
    /* хранилище-заглушка: только строка версий; принятые становятся чемпионом следующего среза (как в проде) */
    const st={get:async()=>saved, put:async(t,x)=>{ saved=JSON.parse(JSON.stringify(x)); }};
    for(let k=retro-1;k>=0;k--){ const cut=tEnd-k*WEEK, sub=rows.filter(r=>r.ts<=cut&&r.ts>cut-90*DAY), t0=Date.now();
      const r=await TUNE.nightly({store:st, now:cut, rows:sub, opt:o.tuneOpt});
      const row={cut:dayOf(cut), students:r.students, val_n:r.val_n, accepted:r.accepted, why:r.why, base:r.base, cand:r.cand, gain:r.gain, from:r.from, version:r.version, sec:Math.round((Date.now()-t0)/1000)};
      out.tune_retro.push(row); } }
  return out; }

async function main(argv){ const A={}; argv.forEach((a,i)=>{ if(a.startsWith('--')){ const [k,v]=a.slice(2).split('='); A[k]=v!=null?v:(argv[i+1]&&!argv[i+1].startsWith('--')?argv[i+1]:true); } });
  let store;
  if(A.snapshot){ const {memoryStore}=require(ROOT+'store/memory'); store=memoryStore(); const snap=JSON.parse(fs.readFileSync(A.snapshot,'utf8'));
    for(const t of Object.keys(snap)) for(const x of snap[t]) await store.put(t,x); }
  else { const env=process.env; if(!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ console.log('Нет доступа к базе — пропуск.'); return 3; }
    store=require(ROOT+'store/ydb').ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'}); }
  const r=await audit(store,{retro:A.retro, now:A.now?Date.parse(A.now):undefined});
  const s=JSON.stringify(r); if(A.json&&A.json!==true) fs.writeFileSync(A.json,s);
  /* в журнал — построчно по разделам (длинные строки Actions режет) */
  for(const k of Object.keys(r)) console.log('AUDIT '+k+' '+JSON.stringify(r[k]));
  return 0; }

if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0),e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={audit, auc, ll, newcombe, wilson, weekOf};
