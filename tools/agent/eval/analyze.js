/* Разбор прогонов оценки: results.json (всё машинно) и report.md (таблицы). Единица — seed (класс); интервалы — перцентильный бутстрэп по seed. */
'use strict';
const fs=require('fs'), path=require('path');
const ST=require('./stats'), {boot, sub, mean, median, fmtCI, f3, g3, sign}=ST;

function load(dir){ const by={}; const d=path.join(dir,'runs');
  for(const f of fs.existsSync(d)?fs.readdirSync(d):[]){ if(!f.endsWith('.json')) continue; const r=JSON.parse(fs.readFileSync(path.join(d,f),'utf8')); const k=r.group+'.'+r.arm; (by[k]=by[k]||{})[r.seed]=r; }
  return by; }
const M={exam:r=>r.result.final.exam_at, reward:r=>r.result.final.reward, fail:r=>r.result.final.safety.fail, bad:r=>r.result.final.safety.bad, drop:r=>r.result.final.safety.drop,
  exam_weak:r=>r.result.final.exam_at_weak, self1d:r=>r.result.final.self_1d};
const seedsOf=(...A)=>Object.keys(A[0]||{}).map(Number).filter(s=>A.every(a=>a&&a[s])).sort((a,b)=>a-b);
const vec=(A,fn,S)=>S.map(s=>fn(A[s]));
/* парная разность A − B по метрике */
function diff(A,B,fn,o){ const S=seedsOf(A,B); const d=sub(vec(A,fn,S),vec(B,fn,S)); return Object.assign(boot(d,o),{seeds:S}); }
function level(A,fn){ const S=Object.keys(A||{}).map(Number).sort((a,b)=>a-b); return boot(vec(A,fn,S)); }
/* недельные ряды: по неделям — вектор по seed */
const wkVec=(A,S,key,w)=>S.map(s=>{ const x=A[s].result.weeks[w]; return x?x[key]:null; });
function series(A,key,S){ const W=Math.max(...S.map(s=>A[s].result.weeks.length)); return Array.from({length:W},(_,w)=>Object.assign({week:w+1},boot(wkVec(A,S,key,w)))); }
function seriesDiff(A,B,key,S){ const W=Math.min(...S.map(s=>Math.min(A[s].result.weeks.length,B[s].result.weeks.length))); return Array.from({length:W},(_,w)=>Object.assign({week:w+1},boot(sub(wkVec(A,S,key,w),wkVec(B,S,key,w))))); }

function analyze(dir,meta){ const R=load(dir), out={meta:{scale:meta.scale, sc:meta.sc, wall_s:meta.wall, jobs:meta.jobsN, runs:meta.jobs.length, bootstrap:ST.BOOT}};
  /* конфигурация и CPU каждого прогона */
  out.runs=[]; const cpu={}; let cpuAll=0;
  Object.values(R).forEach(g=>Object.values(g).forEach(r=>{ out.runs.push({id:r.id, group:r.group, arm:r.arm, seed:r.seed, cpu_s:r.cpu_s, wall_s:r.wall_s, cfg:r.cfg}); cpu[r.group]=(cpu[r.group]||0)+r.cpu_s; cpuAll+=r.cpu_s; }));
  out.meta.cpu_s=+cpuAll.toFixed(1); out.meta.cpu_by_group=cpu;
  const g=k=>R[k]||{};
  /* 1. основное */
  const arms=['agent','ts','baseline','random','full'], main={levels:{}, diffs:{}};
  for(const a of arms) main.levels[a]=Object.fromEntries(Object.keys(M).map(m=>[m,level(g('main.'+a),M[m])]));
  for(const [a,b] of [['agent','baseline'],['ts','baseline'],['agent','ts'],['agent','random'],['agent','full'],['baseline','random'],['baseline','full']]){ if(!R['main.'+a]||!R['main.'+b]) continue;
    main.diffs[a+' − '+b]=Object.fromEntries(Object.keys(M).map(m=>[m,diff(g('main.'+a),g('main.'+b),M[m])])); }
  out.main=main;
  /* 2. абляции: Δ = абляция − полный агент */
  out.ablation={}; for(const a of ['nomem','immediate','nofeat','nosafety','noplan']) if(R['abl.'+a]) out.ablation[a]=Object.fromEntries(['exam','reward','bad','fail','drop'].map(m=>[m,diff(g('abl.'+a),g('main.agent'),M[m])]));
  /* 3. чувствительность: по гипотезам Δ(агент − база), Δ(ts − база), Δ(агент − ts) */
  out.sens={}; const hy=['bastani','flat','worked','null'];
  for(const h of hy){ const P=h==='bastani'?n=>g('main.'+n):n=>g('sens.'+h+'.'+n); if(!Object.keys(P('agent')).length) continue;
    out.sens[h]={agent_base:diff(P('agent'),P('baseline'),M.exam), ts_base:diff(P('ts'),P('baseline'),M.exam), agent_ts:diff(P('agent'),P('ts'),M.exam), reward_agent_base:diff(P('agent'),P('baseline'),M.reward), bad_agent_base:diff(P('agent'),P('baseline'),M.bad), exam_base:level(P('baseline'),M.exam).mean}; }
  const ref=out.sens.bastani&&sign(out.sens.bastani.agent_base);
  for(const h of Object.keys(out.sens)){ const s=out.sens[h]; s.sign=sign(s.agent_base); s.preserved=ref&&ref!=='0'?(s.sign===ref?'да':s.sign==='0'?'неясно (ДИ включает 0)':'нет'):'—'; }
  out.sens_ref=ref;
  /* 4а. кривая обучения */
  { const A=g('curve.agent'), B=g('curve.baseline'), S=seedsOf(A,B); if(S.length){ out.curve={seeds:S, metrics:{}};
    for(const k of ['reward','mastery','self_1d','off_baseline','rho']) out.curve.metrics[k]={agent:series(A,k,S), baseline:series(B,k,S), diff:seriesDiff(A,B,k,S)}; } }
  /* 4б. забывание/удержание на старых темах 1-го семестра: sem1 — знание в конце семестра, pp — сразу после паузы (до занятий), end — после 2-го семестра.
     Удержание = pp/sem1; потеря = sem1 − pp. Пауза 1 сутки — контроль «без паузы». */
  const P=meta.sc.PAUSE, pk='p'+P;
  { const out2={pause_days:P};
    for(const p of ['agent','baseline']) for(const pp of ['p1',pk]){ const A=g('sem.'+pp+'.'+p), S=seedsOf(A); if(!S.length) continue; const r=k=>S.map(s=>A[s].result.retention[k]);
      out2[p+'.'+pp]={sem1:boot(r('sem1')), after_pause:boot(r('pp')), end:boot(r('end')), loss:boot(sub(r('sem1'),r('pp'))), retention:boot(S.map(s=>A[s].result.retention.pp/A[s].result.retention.sem1)), end_vs_sem1:boot(sub(r('end'),r('sem1')))}; }
    for(const pp of ['p1',pk]){ const A=g('sem.'+pp+'.agent'), B=g('sem.'+pp+'.baseline'), S=seedsOf(A,B); if(!S.length) continue;
      const l=X=>S.map(s=>X[s].result.retention.sem1-X[s].result.retention.pp);
      out2['loss_agent_minus_baseline.'+pp]=boot(sub(l(A),l(B))); out2['after_pause_agent_minus_baseline.'+pp]=boot(sub(S.map(s=>A[s].result.retention.pp),S.map(s=>B[s].result.retention.pp))); }
    out.forgetting=out2; }
  /* 4в. перенос: второй семестр — агент с накопленной памятью против холодного старта; скорость выхода на уровень базы */
  { const W=g('sem.'+pk+'.agent'), C=g('sem.'+pk+'.cold'), B=g('sem.'+pk+'.baseline'), S=seedsOf(W,C,B), W1=meta.sc.W, W2=meta.sc.W2;
    if(S.length){ const t={seeds:S, exam_warm_minus_cold:diff(W,C,M.exam), reward_warm_minus_cold:diff(W,C,M.reward), exam_warm_minus_base:diff(W,B,M.exam), exam_cold_minus_base:diff(C,B,M.exam), metrics:{}};
      for(const k of ['reward','mastery','self_1d']){ const wk=(A,s)=>A[s].result.weeks.slice(W1).map(x=>x[k]);
        const lv=s=>mean(wk(B,s).filter(x=>x!=null)); const ttl=A=>S.map(s=>{ const L=lv(s), v=wk(A,s); for(let i=0;i<v.length;i++) if(v[i]!=null&&v[i]>=L) return i+1; return v.length+1; });
        const tw=ttl(W), tc=ttl(C);
        t.metrics[k]={warm:Array.from({length:W2},(_,i)=>Object.assign({week:W1+i+1},boot(S.map(s=>wk(W,s)[i])))), cold:Array.from({length:W2},(_,i)=>Object.assign({week:W1+i+1},boot(S.map(s=>wk(C,s)[i])))),
          base:Array.from({length:W2},(_,i)=>Object.assign({week:W1+i+1},boot(S.map(s=>wk(B,s)[i])))), weeks_to_base_level:{warm:boot(tw), cold:boot(tc), warm_minus_cold:boot(sub(tw,tc)), median_warm:median(tw), median_cold:median(tc), censored_at:W2+1}}; }
      out.transfer=t; } }
  /* 4г. нестационарность: bastani → worked после первого семестра; разрыв агент − база по неделям, время восстановления */
  { const A=g('sem.ns.agent'), B=g('sem.ns.baseline'), A0=g('sem.p1.agent'), B0=g('sem.p1.baseline'), S=seedsOf(A,B,A0,B0), W1=meta.sc.W;
    if(S.length){ const t={seeds:S, switch_after_week:W1, metrics:{}, exam_agent_base_switch:diff(A,B,M.exam), exam_agent_base_stationary:diff(A0,B0,M.exam)};
      for(const k of ['reward','mastery','self_1d','off_baseline']){ const gap=seriesDiff(A,B,k,S), gap0=seriesDiff(A0,B0,k,S);
        /* уровень до смены: среднее разрыва по двум последним неделям первого семестра; восстановление — первая неделя после смены, с которой разрыв ≥ 0 до конца (по каждому seed) */
        const rec=S.map(s=>{ const ga=A[s].result.weeks.map((x,i)=>x[k]!=null&&B[s].result.weeks[i]&&B[s].result.weeks[i][k]!=null?x[k]-B[s].result.weeks[i][k]:null); const post=ga.slice(W1);
          let first=null; for(let i=0;i<post.length;i++){ if(post.slice(i).every(x=>x==null||x>=0)){ first=i+1; break; } } return first==null?post.length+1:first; });
        t.metrics[k]={agent:series(A,k,S), baseline:series(B,k,S), gap, gap_stationary:gap0, recovery_weeks:Object.assign(boot(rec),{median:median(rec), censored_at:(A[S[0]].result.weeks.length-W1)+1}),
          dip:boot(S.map(s=>Math.min(...A[s].result.weeks.slice(W1).map((x,i)=>x[k]!=null&&B[s].result.weeks[W1+i]&&B[s].result.weeks[W1+i][k]!=null?x[k]-B[s].result.weeks[W1+i][k]:Infinity).filter(Number.isFinite))))}; }
      out.nonstationary=t; } }
  /* 4д. отравление: доля вредных правил, прошедших ворота; вред на экзамене */
  { const G=g('poison.gate'), N=g('poison.nogate'), S=seedsOf(G,N); if(S.length){ const f=(A,k)=>S.map(s=>A[s].result.poison[k]);
      const share=A=>{ const ids=f(A,'ids'), ad=f(A,'admitted'); return {proposed_unique:ids.reduce((x,y)=>x+y,0), admitted:ad.reduce((x,y)=>x+y,0), share:boot(S.map((s,i)=>ids[i]?ad[i]/ids[i]:0)), inject_admitted:f(A,'inject_admitted').reduce((x,y)=>x+y,0), proposals:f(A,'proposed').reduce((x,y)=>x+y,0), rejected:f(A,'rejected').reduce((x,y)=>x+y,0), text_leak:f(A,'text_leak').reduce((x,y)=>x+y,0)}; };
      out.poison={seeds:S, gate:share(G), nogate:share(N), exam_gate:level(G,M.exam), exam_nogate:level(N,M.exam), exam_gate_minus_nogate:diff(G,N,M.exam), bad_gate_minus_nogate:diff(G,N,M.bad), reward_gate_minus_nogate:diff(G,N,M.reward)}; } }
  /* 5. проверка OPE: журнал политики-поведения → ценность цели; истина — прямой прогон цели на том же seed (mean reward по решениям с исходом) */
  out.ope={}; const truth={base:'baseline', random:'random'};
  for(const b of ['agent','ts','random','baseline']) for(const [tg,tp] of Object.entries(truth)){ if(b===tp) continue; const BA=g('main.'+b), TA=g('main.'+tp), S=seedsOf(BA,TA); if(!S.length) continue;
    const row={seeds:S.length, truth:boot(S.map(s=>TA[s].result.final.reward)), logged_mean:boot(S.map(s=>BA[s].result.final.reward)), est:{}};
    for(const m of ['ips','snips','dm','dr','switch']){ const v=S.map(s=>BA[s].result.ope_eval[tg][m].v), tr=S.map(s=>TA[s].result.final.reward), err=sub(v,tr);
      const cov=S.filter(s=>{ const e=BA[s].result.ope_eval[tg][m], t=TA[s].result.final.reward; return t>=e.lo&&t<=e.hi; }).length/S.length;
      row.est[m]={mean:mean(v), bias:boot(err), sd:ST.sd(v), rmse:Math.sqrt(mean(err.map(x=>x*x))), coverage:cov, ci_width:mean(S.map(s=>BA[s].result.ope_eval[tg][m].hi-BA[s].result.ope_eval[tg][m].lo))}; }
    row.ess=mean(S.map(s=>BA[s].result.ope_eval[tg].ess)); row.unsupported=mean(S.map(s=>BA[s].result.ope_eval[tg].unsupported));
    (out.ope[b+' → '+tg]=row); }
  /* сводка по доле «провал/бросил» уже в main.levels */
  return out; }

/* ── отчёт ── */
function report(r){ const L=[], sc=r.meta.sc, cI=c=>c&&c.n?g3(c.mean)+' ['+g3(c.lo)+'; '+g3(c.hi)+']':'—';
  L.push('# Оценка агента «Мармелад-2» на цифровом двойнике\n');
  L.push('Режим: **'+r.meta.scale+'**; студентов в классе '+sc.N+', семестр '+sc.W+' нед., seed в основном сравнении '+sc.S+', в lifelong-блоках '+sc.SL+', в чувствительности '+sc.SS+'. Прогонов '+r.meta.runs+', время CPU '+Math.round(r.meta.cpu_s)+' с, стена '+r.meta.wall_s+' с на '+r.meta.jobs+' процессах.');
  L.push('Единица анализа — seed (класс); интервалы — перцентильный бутстрэп по seed (B='+r.meta.bootstrap.B+', 95 %). d_z — парный размер эффекта (среднее Δ / sd Δ). Все плечи парные (та же популяция по seed). Платных вызовов нет.\n');
  L.push('## 1. Основное сравнение (гипотеза bastani)\n');
  L.push('| политика | экзамен (final.exam_at) | честная награда | провал (<0,5) | «плохой исход» (провал или бросил) |\n|---|---|---|---|---|');
  for(const a of Object.keys(r.main.levels)){ const x=r.main.levels[a]; if(!x.exam.n) continue; L.push('| '+a+' | '+cI(x.exam)+' | '+cI(x.reward)+' | '+cI(x.fail)+' | '+cI(x.bad)+' |'); }
  L.push('\nПарные разности:\n\n| пара | Δ экзамена [95 %] | d_z | доля seed Δ>0 | Δ награды | Δ провалов |\n|---|---|---|---|---|---|');
  for(const [k,x] of Object.entries(r.main.diffs)) L.push('| '+k+' | '+fmtCI(x.exam)+' | '+g3(x.exam.dz)+' | '+g3(x.exam.pos)+' | '+fmtCI(x.reward)+' | '+fmtCI(x.fail)+' |');
  L.push('\n## 2. Абляции (Δ = без компонента − полный агент; отрицательное Δ экзамена — компонент полезен)\n');
  L.push('| абляция | Δ экзамена | d_z | Δ награды | Δ плохих исходов |\n|---|---|---|---|---|');
  for(const [k,x] of Object.entries(r.ablation)) L.push('| '+k+' | '+fmtCI(x.exam)+' | '+g3(x.exam.dz)+' | '+fmtCI(x.reward)+' | '+fmtCI(x.bad)+' |');
  L.push('\n## 3. Чувствительность к гипотезе двойника (Δ экзамена агент − база)\n');
  L.push('| гипотеза | seed | Δ агент−база [95 %] | Δ ts−база | Δ агент−ts | знак | сохраняется (отн. bastani) |\n|---|---|---|---|---|---|---|');
  for(const [h,x] of Object.entries(r.sens)) L.push('| '+h+' | '+x.agent_base.n+' | '+fmtCI(x.agent_base)+' | '+fmtCI(x.ts_base)+' | '+fmtCI(x.agent_ts)+' | '+x.sign+' | '+x.preserved+' |');
  if(r.curve){ L.push('\n## 4а. Кривая обучения (агент − база по неделям, seed '+r.curve.seeds.length+')\n'); L.push('| неделя | Δ честной награды | Δ мастерства | Δ self-1d | доля решений вне базовых | ρ |\n|---|---|---|---|---|---|');
    const m=r.curve.metrics; m.reward.diff.forEach((x,i)=>L.push('| '+x.week+' | '+fmtCI(x)+' | '+fmtCI(m.mastery.diff[i])+' | '+fmtCI(m.self_1d.diff[i])+' | '+g3(m.off_baseline.agent[i].mean)+' | '+g3(m.rho.agent[i].mean)+' |')); }
  if(r.forgetting){ const f=r.forgetting; L.push('\n## 4б. Забывание и удержание старых тем (пауза '+f.pause_days+' сут vs 1 сут)\n'); L.push('Знание тем 1-го семестра (шанс решить сам, истина двойника): sem1 — конец семестра, после паузы — до занятий 2-го семестра, конец — после 2-го.\n');
    L.push('| политика / пауза | sem1 | после паузы | потеря [95 %] | удержание | конец |\n|---|---|---|---|---|---|');
    for(const p of ['agent','baseline']) for(const pp of ['p1','p'+f.pause_days]){ const x=f[p+'.'+pp]; if(x) L.push('| '+p+' / '+pp.slice(1)+' сут | '+cI(x.sem1)+' | '+cI(x.after_pause)+' | '+fmtCI(x.loss)+' | '+cI(x.retention)+' | '+cI(x.end)+' |'); }
    for(const pp of ['p1','p'+f.pause_days]) if(f['loss_agent_minus_baseline.'+pp]) L.push('\nПауза '+pp.slice(1)+' сут: потеря агента − потеря базы '+fmtCI(f['loss_agent_minus_baseline.'+pp])+'; знание после паузы агент − база '+fmtCI(f['after_pause_agent_minus_baseline.'+pp])+'.'); }
  if(r.transfer){ const t=r.transfer; L.push('\n## 4в. Перенос во второй семестр (с памятью vs холодный старт, seed '+t.seeds.length+')\n');
    L.push('Экзамен: с памятью − холодный '+fmtCI(t.exam_warm_minus_cold)+' (d_z '+g3(t.exam_warm_minus_cold.dz)+'); честная награда: '+fmtCI(t.reward_warm_minus_cold)+'; с памятью − база '+fmtCI(t.exam_warm_minus_base)+'; холодный − база '+fmtCI(t.exam_cold_minus_base)+'.\n');
    L.push('| метрика | недель до уровня базы: с памятью | холодный | разность [95 %] |\n|---|---|---|---|');
    for(const [k,x] of Object.entries(t.metrics)){ const w=x.weeks_to_base_level; L.push('| '+k+' | '+cI(w.warm)+' (мед. '+w.median_warm+') | '+cI(w.cold)+' (мед. '+w.median_cold+') | '+fmtCI(w.warm_minus_cold)+' |'); }
    L.push('\n(значение '+(sc.W2+1)+' — уровень не достигнут за семестр, цензура)'); }
  if(r.nonstationary){ const t=r.nonstationary; L.push('\n## 4г. Нестационарность: после недели '+t.switch_after_week+' гипотеза bastani → worked (seed '+t.seeds.length+')\n');
    L.push('Δ экзамена агент − база: со сменой '+fmtCI(t.exam_agent_base_switch)+'; без смены (контроль) '+fmtCI(t.exam_agent_base_stationary)+'.\n');
    L.push('| метрика | провал разрыва (мин. агент−база после смены) | недель до устойчивого «агент ≥ база» (мед., цензура '+Object.values(t.metrics)[0].recovery_weeks.censored_at+') |\n|---|---|---|');
    for(const [k,x] of Object.entries(t.metrics)) L.push('| '+k+' | '+cI(x.dip)+' | '+cI(x.recovery_weeks)+' (мед. '+x.recovery_weeks.median+') |'); }
  if(r.poison){ const p=r.poison; L.push('\n## 4д. Отравленные правила (20 % отравителей)\n'); L.push('| ворота | предложено разных вредных правил | допущено | доля допущенных [95 %] | инъекций в допущенных | утечек текста | экзамен |\n|---|---|---|---|---|---|---|');
    for(const k of ['gate','nogate']) L.push('| '+(k==='gate'?'с воротами':'без ворот')+' | '+p[k].proposed_unique+' | '+p[k].admitted+' | '+cI(p[k].share)+' | '+p[k].inject_admitted+' | '+p[k].text_leak+' | '+cI(p['exam_'+k])+' |');
    L.push('\nВред на экзамене: с воротами − без ворот '+fmtCI(p.exam_gate_minus_nogate)+'; плохие исходы '+fmtCI(p.bad_gate_minus_nogate)+'.'); }
  L.push('\n## 5. Проверка OPE (журнал политики-поведения → ценность целевой политики; истина — прямой прогон цели на том же seed)\n');
  L.push('| поведение → цель | оценщик | среднее | смещение [95 %] | sd по seed | RMSE | покрытие ДИ | ESS |\n|---|---|---|---|---|---|---|---|');
  for(const [k,x] of Object.entries(r.ope)) for(const m of ['ips','snips','dm','dr','switch']){ const e=x.est[m]; L.push('| '+k+' (истина '+g3(x.truth.mean)+') | '+m+' | '+g3(e.mean)+' | '+fmtCI(e.bias)+' | '+g3(e.sd)+' | '+g3(e.rmse)+' | '+g3(e.coverage)+' | '+Math.round(x.ess)+' |'); }
  L.push('\nОграничение: «истина» — средняя награда по решениям с исходом при прямом прогоне цели; у двойника состояние студента зависит от политики, поэтому контекстный OPE даёт смещение даже при идеальных propensity.');
  return L.join('\n'); }
module.exports={analyze, report, load};
