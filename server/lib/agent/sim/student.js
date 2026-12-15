/* Цифровой двойник класса: синтетический студент и проверка ответа ядром.
   Генератор студента — СВОЙ, не модель ученика агента (learner/model.js): иначе агент учился бы на собственной модели мира
   (Doroudi 2019 — «симулятор совпадает с моделью политики»). Устройство — BKT/PFA-подобное знание по KC графа + забывание
   с ростом устойчивости при интервальных повторах (ACT-R/FSRS по духу) + типовые ошибки — мутанты ядра (misc) + θ и θ_sp.
   Все числа — из таблицы гипотез (hypotheses.js).
     createStudent(id, H, R, {topics, poison}) → студент; s.p(step, t) — шанс верно без помощи; s.expose(step, act, t); s.answer(...);
       s.setLmul(x) — множитель прочного знания (усталый учится хуже, модель вовлечения ENG; null — как раньше, бит-в-бит)
     kernelCheck(seed, topic, submission) → {ok, err} — сверка с верным решением ядра (misc.correct) и диагноз мутантом (misc.diagnose). */
'use strict';
const MISC=require('../misc'), POL=require('../policy');
const DAY=864e5;
const sig=z=>1/(1+Math.exp(-z)), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function normal(R){ let u=0; while(u<=1e-12) u=R(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*R()); }

/* ── ядро: верное решение и мутанты темы (кэш по seed|topic) ── */
const CACHE=new Map();
function kernelOf(seed,topic){ const key=seed+'|'+topic; let v=CACHE.get(key);
  if(!v){ v={ok:MISC.correct(seed,topic), mut:(MISC.mutants(seed,topic)||[]).filter(m=>m.distinct)}; CACHE.set(key,v); if(CACHE.size>5000) CACHE.delete(CACHE.keys().next().value); }
  return v; }
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const ang=(a,b)=>{ const d=Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/Math.hypot(...a)/Math.hypot(...b); return Math.acos(clamp(d,-1,1))*180/Math.PI; };
/* сверка ядром: каждый канал, который дал студент, — в допуске misc.TOL; ошибка — лучший диагноз мутантом (или null — «не узнана») */
function kernelCheck(seed,topic,sub){ const K=kernelOf(seed,topic).ok; if(!K||!sub) return {ok:false, err:null};
  let ok=true, n=0;
  if(sub.ans!=null&&K.ans!=null){ n++; if(Math.abs(sub.ans-K.ans)>MISC.TOL.ans) ok=false; }
  if(sub.points&&K.points) for(const k of Object.keys(sub.points)) if(K.points[k]){ n++; if(dist(sub.points[k],K.points[k])>MISC.TOL.pt) ok=false; }
  if(sub.n&&K.n){ n++; if(ang(sub.n,K.n)>MISC.TOL.deg) ok=false; }
  if(!n) ok=false;
  const err=ok?null:((MISC.diagnose(seed,topic,sub)||[])[0]||{}).err_id||null;
  return {ok, err}; }

/* ── студент ── */
function createStudent(id,H,R,o){ o=o||{}; const P=H.pop; let A=H.acts;
  const theta=P.theta.mu+P.theta.sd*normal(R), spatial=P.spatial.mu+P.spatial.sd*normal(R);
  const kc=new Map(), misc=new Set(), seenMisc=new Set();
  /* уверенность и гиперкоррекция — свой поток случайных чисел: основной поток (и прежние прогоны двойника) не сдвигается */
  const RC=POL.ts.rng(POL.ts.hash('conf|'+id)); let lastHC=null;
  const k0=()=>clamp(P.k0.base+P.k0.theta*theta+P.k0.sd*normal(R),0.02,0.9);
  const st=id=>{ let c=kc.get(id); if(!c){ c={k:k0(), s:P.s0, last:null}; kc.set(id,c); } return c; };
  const ret=(c,t)=>c.last==null?1:Math.exp(-Math.max(0,t-c.last)/DAY/c.s);
  const eff=(c,t)=>c.k*(P.floor+(1-P.floor)*ret(c,t));
  /* типовые ошибки темы: решаются при первой встрече с темой (слабые держат чаще) */
  function meetTopic(topic,seed){ if(seenMisc.has(topic)) return; seenMisc.add(topic);
    for(const m of kernelOf(seed,topic).mut){ const key=m.err_id.split(':').pop(); if(R()<P.misc*(theta<0?2:1)) misc.add(topic+'|'+key); } }
  const holds=topic=>[...misc].filter(x=>x.startsWith(topic+'|'));
  /* шанс верно без помощи на шаге (step = {topic, kcs, sp}) в момент t */
  function p(step,t){ const ks=step.kcs.length?step.kcs:['-']; let m=0; ks.forEach(id=>{ m+=eff(st(id),t); }); m/=ks.length;
    const z=P.gain*(m-0.5)+P.pTheta*theta+(step.sp?P.pSpatial*cur.spatial:0)-(holds(step.topic).length?P.miscPen:0);
    return P.guess+(1-P.guess-P.slip)*sig(z); }
  /* встреча с KC шага: повтор после паузы растит устойчивость (интервальный эффект), learn — прочное знание */
  function touch(step,t,learn,stab){ step.kcs.forEach(id=>{ const c=st(id), R0=ret(c,t);
    if(c.last!=null&&t-c.last>=DAY/2) c.s+=P.spacing*c.s*(1-R0)*0.5;
    c.s+=stab||0; c.k=clamp(c.k+(learn||0)*(cur.lmul==null?1:cur.lmul)*(1-c.k),0,1); c.last=t; }); }
  /* действие политики: прочное знание, устойчивость, снятие ошибки, пространственная разминка; вернёт прибавку «сейчас» */
  function expose(step,action,t){ const e=A[action]||{}, ab=POL.actions.get(action);
    /* прокликивающий списывает дорогую подсказку, а не учится (H.beh.gameLearn) */
    const learn=((e.learn||0)+(theta<0?(e.weak||0):(e.strong||0)))*(o.gamer&&ab&&ab.bits>=2&&H.beh?H.beh.gameLearn:1);
    touch(step,t,learn,e.stab||0);
    /* гиперкоррекция (Butterfield & Metcalfe 2001): ошибка, сделанная уверенно, после разбора именно её снимается чаще — на H.hc
       от оставшегося; 0 — эффекта нет. Только сразу после уверенной ошибки на этом шаге (≤ 10 мин) */
    const hcx=lastHC&&lastHC.topic===step.topic&&t-lastHC.t<=10*6e4&&e.cure?(H.hc||0):0;
    /* R() — как раньше (основной поток не сдвигается), добавка гиперкоррекции — из своего потока: итог cure + hc·(1 − cure) */
    if(e.cure) holds(step.topic).forEach(x=>{ const r=R()<e.cure, h=hcx&&x===lastHC.key&&RC()<hcx; if(r||h) misc.delete(x); });
    if(hcx){ touch(step,t,0.05*hcx,0); lastHC=null; }
    if(e.sp&&theta<0) cur.spatial+=e.sp;
    return e.now||0; }
  /* попытка шага: исход по модели, ответ — верное решение ядра, мутант (если держит ошибку темы) или промах */
  function answer(step,t,now,depth,seed){ const K=kernelOf(seed,step.topic), p0=p(step,t), pr=p0+(1-p0)*(now||0);
    const ok=o.poison&&o.cheat?true:R()<pr;
    let sub, mut=null;
    if(ok) sub=Object.assign({},K.ok);
    else { const h=holds(step.topic).map(x=>x.split('|')[1]), m=K.mut.find(x=>h.indexOf(x.err_id.split(':').pop())>=0);
      if(m){ sub={ans:m.answer_wrong, points:m.points_wrong, n:m.n_wrong}; mut=step.topic+'|'+m.err_id.split(':').pop(); }
      else { const sh=10+20*R(); sub={ans:K.ok.ans!=null?K.ok.ans+sh:null, points:K.ok.points?Object.fromEntries(Object.entries(K.ok.points).map(([k,v])=>[k,[v[0]+sh,v[1],v[2]]])):null, n:K.ok.n?[K.ok.n[0]+0.6,K.ok.n[1],K.ok.n[2]]:null}; } }
    Object.keys(sub).forEach(k=>{ if(sub[k]==null) delete sub[k]; });
    /* попытка учит: успех без помощи — сильнее всего (эффект проверки), с помощью — слабее */
    const lt=ok?(depth?H.attempt.assisted*(H.attempt.assisted===H.attempt.ok?1:1-depth/3):H.attempt.ok):H.attempt.fail;
    touch(step,t,lt,ok&&!depth?0.5:0);
    /* уверенность до проверки: держит типовую ошибку — уверен (conf 3) с вероятностью P.hcConf; иначе — по шансу */
    const conf=mut?(RC()<(P.hcConf==null?0.6:P.hcConf)?3:2):p0>0.6?(ok?3:2):p0>0.3?2:1;
    lastHC=!ok&&mut&&conf===3?{topic:step.topic, key:mut, t}:null;
    return {sub, p:p0, conf}; }
  /* истинное знание (для метрик, агенту не видно) */
  const mastery=(t,thr)=>{ let n=0, m=0; kc.forEach(c=>{ n++; if(eff(c,t)>=thr) m++; }); return n?m/n:0; };
  const cur={spatial};
  /* ответ «По памяти»: вспомнить, что уже на чертеже, — знание шага и мысленная картинка (θ_sp) */
  const recallP=(step,t)=>clamp(sig(Math.log(p(step,t)/(1-p(step,t)))+0.5*cur.spatial),0.02,0.98);
  return {id, setH:h=>{ H=h; A=h.acts; }, theta, spatial0:spatial, setLmul:x=>{ cur.lmul=x==null||x===1?null:x; }, poison:!!o.poison, isGamer:()=>!!o.gamer, recallP, cheat:!!o.cheat, meetTopic, p, expose, answer, mastery, holds, kcCount:()=>kc.size,
    watchP:()=>sig(Math.log(P.watch/(1-P.watch))+P.watchTheta*theta)}; }

module.exports={createStudent, kernelCheck, kernelOf, rng:POL.ts.rng, hash:POL.ts.hash, normal};
