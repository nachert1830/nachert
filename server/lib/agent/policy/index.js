/* Мармелад-2, слой 3: педагогическая политика наставника. К живым маршрутам не подключена.
   const pol=createPolicy({store, seed, baseline, ...});
   await pol.decide(ctx) → {decision_id, action, propensity, candidates:[{action,p}], why}
   await pol.reward(decision_id, r) — награда с задержкой (r ∈ [0,1]: верная неассистированная попытка того же KC позже).
   ctx: {kc, step_type, err_type|misconception, hc (уверенная ошибка: conf 3, неверно, ошибка узнана ядром), p_mastery, theta, hours_to_exam, hints_used, bits_used, oracle_used,
         mode coach|explain, attempted, allowed_depth 0–3, level low|mid|high, due, prereq,
         признаки (features/, если посчитаны): feat 1, struggle progress|stuck|leaving, gaming, fatigue, over, kc_n, gap_days, pace, last_action, hint_open;
         forced — приём, который студент сам нажал кнопкой (если он допустим): решение пишется с by 'student', награда его не учит}.
   Таблицы: ag_dec — решения (для офлайн-оценки), ag_cell — счётчики (s, f) апостериоров, ag_cfg — ρ и статистика выигрыша. */
'use strict';
const A=require('./actions'), T=require('./ts'), {ix}=require('../store');
const HINTS=['hint_idea','hint_short','hint_full'];

/* базовая политика — нынешние правила: сначала попытка, после неё — следующая ступень лесенки; «Разбор» — разобранный пример */
function baseline(ctx,ok){ const has=id=>ok.indexOf(id)>=0;
  /* гиперкоррекция (ctx.hc) — не правило базовой, а признак контекста: своя ячейка апостериора (ts.js, уровень ошибки), политика учится сама.
     Двойник: выигрыш даёт find_error, а не уверенность; при нулевом эффекте жёсткое hc → find_error проигрывало до −0,015. Старое правило — baselineHc. */
  if(ctx.mode==='explain') return has('worked_example')?'worked_example':has('hint_full')?'hint_full':'none';
  if(!ctx.attempted) return has('attempt')?'attempt':'none';
  for(let i=Math.min(2,ctx.hints_used|0);i>=0;i--) if(has(HINTS[i])) return HINTS[i];
  return has('attempt')?'attempt':'none'; }

/* прежняя базовая с жёстким hc → find_error — для сравнения в двойнике и A/B */
function baselineHc(ctx,ok){ const has=id=>ok.indexOf(id)>=0;
  if(ctx.hc&&ctx.mode!=='explain') return has('find_error')?'find_error':has('attempt')?'attempt':'none';
  return baseline(ctx,ok); }

/* признаки поведения (features/) — контекст и маска; в журнал решений — для офлайн-оценки, в награду не идут */
const CTX_KEYS=['kc','step_type','err_type','hc','misconception','p_mastery','theta','hours_to_exam','hints_used','bits_used','oracle_used','mode','attempted','allowed_depth','level','due','prereq',
  'feat','struggle','gaming','fatigue','over','kc_n','gap_days','pace','last_action','hint_open','pref','feat_off'];
const slim=c=>{ const o={}; CTX_KEYS.forEach(k=>{ if(c[k]!==undefined) o[k]=c[k]; }); return o; };

function createPolicy(opt){ opt=opt||{}; const store=opt.store; if(!store) throw new Error('store');
  const o=Object.assign({},T.DEF,opt), name=opt.name||'main', seed=opt.seed==null?1:opt.seed, base=opt.baseline||baseline, now=opt.now||Date.now;
  const consId=name+'|cons';
  const cons=async()=>Object.assign({id:consId, rho:o.rho0, n:0, sum:0, sq:0, sb:0, sbq:0},await store.get('ag_cfg',consId)||{});
  const cells=async(a,ctx)=>Promise.all(T.LEVELS.map((f,lv)=>store.get('ag_cell',name+'|'+T.cellId(a,lv,ctx))));

  async function decide(ctx){ ctx=ctx||{}; const ok=A.allowed(ctx), cs=await cons();
    const n=await store.incr('ag_cfg',name+'|n','v',1), R=T.rng(T.hash(seed+'|'+name+'|'+n));
    const post={}; for(const id of ok) post[id]=T.posterior(await cells(id,ctx),o.kappa);
    const ts=T.tsProbs(post,ok,o.mc,R), b=T.normBase(base(ctx,ok),ok), m=T.mix(b,ts,ok,cs.rho,o.eps,o.epsSafe?A.safe(ctx,ok):null,o.epsSafe);
    const forced=ctx.forced&&ok.indexOf(ctx.forced)>=0?ctx.forced:null;
    const action=forced||T.pick(m.p,ok,R), id=name+'-'+n.toString(36)+'-'+(T.hash(seed+'|'+n)%46656).toString(36);
    const candidates=ok.map(a=>({action:a, p:m.p[a]}));
    const bTop=ok.reduce((x,y)=>b[y]>b[x]?y:x), tTop=ok.reduce((x,y)=>ts[y]>ts[x]?y:x), cut=A.masked(ctx);
    const why='базовая: '+bTop+'; TS: '+tTop+' ('+(ts[tTop]*100).toFixed(0)+'%, ожид. '+post[tTop].mean.toFixed(2)+'); ρ='+cs.rho.toFixed(2)+
      '; ε='+m.eps.toFixed(3)+'; отсечено: '+(Object.keys(cut).map(k=>k+' — '+cut[k]).join(', ')||'ничего');
    /* q̂ для DR-оценки выигрыша — апостериорные средние на момент решения (от будущей награды не зависят): dm = Σ (TS − base)·q̂, qa = q̂(действие) */
/* цель ворот: 'ts' — сам Thompson на момент решения | 'greedy' — лучшее по апостериорному среднему (то, чему агент уже научился;
       Thompson на десятке действий с отложенной наградой долго размазан, и его выигрыш над базовой близок к нулю, даже когда знание есть) */
    const gr=ok.reduce((x,y)=>post[y].mean>post[x].mean?y:x), tg=o.target==='greedy'?Object.fromEntries(ok.map(a=>[a,a===gr?1:0])):ts;
    const dm=ok.reduce((s,a)=>s+(tg[a]-b[a])*post[a].mean,0);
    const dec={id, ts:now(), ctx:slim(ctx), action, p:m.p[action], pts:tg[action], pb:b[action], dm, qa:post[action].mean, rho:cs.rho, cands:candidates, r:null};
    /* граница не-уступки (ts.js → nextRho) — про то, что смесь действительно разыгрывает (сам Thompson), а не про цель ворот превосходства */
    if(o.margin>0&&tg!==ts){ dec.pt2=ts[action]; dec.dm2=ok.reduce((s,a)=>s+(ts[a]-b[a])*post[a].mean,0); }
    if(forced) dec.by='student';   /* выбор студента: не выбор политики — ни апостериоры, ни ворота ρ его не учат (propensity не та) */
    await store.put('ag_dec',dec); await ix.pend(store,dec);   /* индекс «ждёт награды» по дню: ночной проход читает окно, а не всю таблицу */
    return {decision_id:id, action, propensity:m.p[action], candidates, why:forced?'выбор студента: '+forced+'; '+why:why, by:forced?'student':'policy'}; }

  /* opt.w ∈ (0, 1] — вес исхода (браузерная проверка — 0,5): доля вклада в счётчики ячеек и в выигрыш ворот ρ */
  async function reward(decision_id,r,ro){ r=+r; if(!(r>=0&&r<=1)) throw new Error('r ∈ [0,1]'); const w=ro&&ro.w!=null?Math.max(0,Math.min(1,+ro.w)):1;
    const d=await store.get('ag_dec',decision_id); if(!d) return {ok:false, why:'нет решения'}; if(d.r!=null) return {ok:false, why:'уже есть'};
    /* награда принимается один раз: условное обновление (r ещё не записана) — гонка двух ответов не удвоит счётчики */
    const rts=now(); if(!await store.update('ag_dec',decision_id,w<1?{r, rts, w}:{r, rts},{ifEq:{r:null}})) return {ok:false, why:'уже есть'};
    /* индексы: снять «ждёт», записать журнал для OPE (день награды) — без ученика; ученика добавит награда слоя 5 (reward.run) */
    const rk=ix.rewKey({id:d.id, rts}); await ix.unpend(store,d);
    if(d.by==='student') return {ok:true, student:true, ix:rk};   /* исход записан; политику и OPE выбор студента не учит */
    await ix.rew(store,Object.assign({},d,{r, rts}));
    /* счётчики ячеек — атомарные incr (без get+put: параллельные награды не теряют друг друга) */
    for(let lv=0;lv<T.LEVELS.length;lv++){ const cid=name+'|'+T.cellId(d.action,lv,d.ctx); await store.incr('ag_cell',cid,'s',w*r); await store.incr('ag_cell',cid,'f',w*(1-r)); }
    /* выигрыш TS над базовой: IPS — r·(TS−base)/p; DR — dm + (r − q̂)·(TS−base)/p (тот же центр, меньше дисперсия) */
    const g=w*(o.gain==='dr'&&d.dm!=null?d.dm+(r-d.qa)*(d.pts-d.pb)/d.p:r*(d.pts-d.pb)/d.p);
    await store.incr('ag_cfg',consId,'n',1); await store.incr('ag_cfg',consId,'sum',g); await store.incr('ag_cfg',consId,'sq',g*g);
    /* выигрыш самого Thompson (то, что смесь разыгрывает) над базовой — для границы не-уступки; ценность базовой (IPS) — для её порога (ts.js → rhoCap) */
    if(d.pt2!=null){ const g2=w*(o.gain==='dr'&&d.dm2!=null?d.dm2+(r-d.qa)*(d.pt2-d.pb)/d.p:r*(d.pt2-d.pb)/d.p); await store.incr('ag_cfg',consId,'sum2',g2); await store.incr('ag_cfg',consId,'sq2',g2*g2); await store.incr('ag_cfg',consId,'n2',1); }
    if(d.pb!=null&&d.p>0){ const vb=w*r*d.pb/d.p; await store.incr('ag_cfg',consId,'sb',vb); await store.incr('ag_cfg',consId,'sbq',vb*vb); }
    /* ρ выводится из итогов; запись — CAS по n (итоги не менялись), при гонке — пересчёт по свежим итогам */
    let st=null; for(let i=0;i<4;i++){ st=await cons(); const rho=T.nextRho(st,o); if(rho===st.rho) break;
      if(await store.update('ag_cfg',consId,{rho},{ifEq:{n:st.n}})){ st.rho=rho; break; } }
    return {ok:true, rho:st.rho, lb:T.lowerBound(st,o.z), ix:rk}; }

  return {decide, reward, state:cons, opts:o}; }

module.exports={createPolicy, baseline, baselineHc, actions:A, ts:T};
