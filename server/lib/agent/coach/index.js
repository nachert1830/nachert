/* «Мармелад-2», слой ведения ученика (coach): план к экзамену, гиперкоррекция, эпизодическая память ошибок. Без модели, без сети.
   К живым маршрутам не подключён (рантайм зовёт его только за флагом AGENT_V2).
     const C=create({learner, kg, items?, minPerTask?, thr?, hcWindow?, store? (счётчик строк эпизодов), warmup? true, warmDays? 2, every? 8});
     await C.plan(sid, {exam_at, now, min_per_day, items?, horizon?, gap? 2, hc? true, warmup? true, warmDays?})
       → {exam_at, now, slots, warmup?, days:[{day, date, t, items:[{ref, kc, why:'review'|'new'|'mixed'|'warmup', p_now, p_exam, p_exam0, topic, hc?}]}], sum0, sum}
       Межсеместровый перенос: после перерыва ≥ semGap суток (модель ученика, S.ta / S.sem) первые warmDays дней плана — разминка:
       только шаги, чьи KC уже встречались (повтор того, что забылось за перерыв), затем — обычный план.
       Навигация (coach/nav.js; по умолчанию выключено — прежний план бит-в-бит): periodize — фазы к РК (тейпер: за taper суток только повтор;
       разгрузка: новых ≤ deloadNew слотов), interleave — одной теме ≤ interShare слотов дня, target — регулятор сложности (уставка
       ожидаемого успеха, вес задачи по близости прогноза к уставке). Флаги — в op или в create (o.periodize, o.interleave, o.target).
     await C.route(sid, {exam_at, now, items?, kcs?}) → {here, path, eta:{p50,p90}, onTrack, risk, phase, reroute?} — навигатор (nav.js)
     await C.challenge.start / answer / state — сдача узла экстерном (nav.js)
     Вовлечение на пользу (coach/engage.js; флаги — policy/engage.js): C.weekly, C.boss, C.stop, C.recap, C.streak, C.norm, C.cold.
     await C.semesterLine(sid, {kcs, now, every?}) → «В прошлом семестре (дд.мм) ты путал: …» | null — эпизод ядра до начала семестра.
     await C.next(sid, {exam_at, now, items?, min_per_day?, horizon? 7}) → {ref, kc, kind, why (строка для студента), p_now, p_exam, hc?} | null
     await C.episodes(sid, {kc}|{err}|id) → [{err, t, ref}] — только исходы, проверенные ядром
     await C.episodeLine(sid, {err, kc, now}) → «{дата} ты так же: {описание ошибки из графа}.» | null (эпизод старше суток)
     await C.confident(sid, {now}) → уверенные ошибки, ещё не повторённые: [{ref, kc, err, t, due}]
   Оптимизатор — жадный, день за днём: в свободный слот — задача с наибольшим приростом Σ p(KC в день экзамена) по памяти ACT-R
   модели ученика (learner: тот же rk3engine.memory, следы {d, q}; распад зависит от активации в момент повтора — подряд идущие
   повторы дают меньше). Глобальный жадный по парам (день, задача) пробовали: он ставит поздние следы первыми и не видит, что ранние
   потом ускоряют их распад, — сумма к экзамену выходила ниже. Повтор считается только для KC, чей прогноз к экзамену
   ниже порога; новое — только KC, чьи опоры освоены или уже стоят в плане раньше (порядок пререквизитов). В день KC тренируется
   не больше раза, тот же шаг — не чаще раза в gap = 2 суток (интервалы между повторами), задачи дня перемешаны по темам (чередование). Уверенная ошибка (гиперкоррекция) —
   повтор того же шага через 1–2 суток, вне очереди. */
'use strict';
const LR=require('../learner'), EV=LR.events, NAV=require('./nav'), ENG=require('./engage');
const DAY=864e5;
const sig=z=>1/(1+Math.exp(-z));
const pct=p=>Math.round(100*p);
const topicOf=ref=>{ const a=String(ref).split(':'); return a.length>1?a[1]:a[0]; };
const dateOf=t=>new Date(t).toISOString().slice(0,10);
const ddmm=t=>{ const d=new Date(t); return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0'); };
const lc=s=>String(s||'').replace(/^./,c=>c.toLowerCase()).replace(/[.\s]+$/,'');

function create(o){ o=o||{}; const learner=o.learner, kg=o.kg||require('../kg');
  if(!learner||typeof learner.snapshot!=='function') throw new Error('coach: нужен learner (learner/model.create)');
  const minPerTask=o.minPerTask||6, hcWindow=(o.hcWindow||7)*DAY;
  let ALL=null;
  const itemsOf=x=>{ if(x) return x.map(i=>({ref:i.ref, kc:i.kc||kg.qmatrix(i.ref)||[], topic:i.topic||topicOf(i.ref)})).filter(i=>i.kc.length);
    if(!ALL) ALL=kg.refs().map(ref=>({ref, kc:kg.qmatrix(ref)||[], topic:topicOf(ref)})).filter(i=>i.kc.length);
    return ALL; };
  const title=id=>{ const n=kg.node(id); return n&&n.title||id; };

  /* уверенные ошибки, ещё не повторённые: после ошибки не было попытки того же шага позже чем через полсуток */
  async function confident(sid,op){ op=op||{}; const now=op.now==null?Date.now():op.now, ev=(await learner.events(sid,null,null,{since:now-hcWindow-DAY})).filter(EV.measured);
    return ev.filter(e=>EV.confidentError(e)&&e.t<=now&&now-e.t<=hcWindow&&!ev.some(x=>x.ref===e.ref&&x.t>e.t+DAY/2))
      .sort((a,b)=>a.t-b.t).map(e=>({ref:e.ref, kc:e.kc||[], err:e.err, t:e.t, due:e.t+DAY})); }

  async function plan(sid,op){ op=op||{}; const t0=op.now==null?Date.now():+op.now, exam=+op.exam_at;
    const slots=Math.max(1,Math.floor((op.min_per_day==null?30:op.min_per_day)/minPerTask));
    const out={exam_at:exam, now:t0, slots, days:[], sum0:0, sum:0};
    if(!(exam>t0)) return out;
    const {S,P}=await learner.snapshot(sid,t0), thr=o.thr||P.thr, items=itemsOf(op.items);
    /* разминка в начале семестра: после перерыва ≥ semGap суток первые warmDays дней плана — только повтор встреченного раньше */
    const warm=op.warmup===false||o.warmup===false?0:semStart(S,t0,P)?(op.warmDays||o.warmDays||2):0; if(warm) out.warmup=warm;
    const U=new Set(); items.forEach(i=>i.kc.forEach(k=>U.add(k)));
    const H={}, first={}, TE=exam/DAY, T0=t0/DAY;
    const nDays=Math.max(1,Math.min(op.horizon||Infinity,Math.ceil((exam-t0)/DAY)));
    /* навигация: периодизация, чередование, регулятор (выключены — прежний план) */
    const NO=Object.assign({},NAV.DEF,o.nav||{}, op.nav||{});
    const per=op.periodize!=null?!!op.periodize:!!o.periodize, il=op.interleave!=null?!!op.interleave:!!o.interleave;
    const tgt=op.target!=null?op.target:o.target, reg=tgt?NAV.setpoint(S.log,Object.assign({},NO,{target:tgt})):null;
    if(per) out.phases=[]; if(reg) out.reg=reg;
    const Td=d=>T0+d;
    const tr=(kc,x)=>{ const c=S.kc[kc]; let a=c?c.tr:[]; if(H[kc]) a=a.concat(H[kc]); if(x){ a=a.concat([x]); a.sort((u,v)=>u.d-v.d); } return a; };
    const pAt=(kc,T,x)=>{ const c=S.kc[kc]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*LR.actrEx(tr(kc,x),T,P)); };
    const pE={}, pExam=kc=>pE[kc]!=null?pE[kc]:(pE[kc]=pAt(kc,TE));
    const p0={}, pN={}; U.forEach(kc=>{ p0[kc]=pExam(kc); out.sum0+=p0[kc]; });
    const pNow=kc=>pN[kc]!=null?pN[kc]:(pN[kc]=(()=>{ const c=S.kc[kc]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*LR.actrEx(c?c.tr:[],T0,P)); })());
    const pE0=kc=>{ const c=S.kc[kc]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*LR.actrEx(c?c.tr:[],TE,P)); };
    const seenAt=(kc,d)=>!!(S.kc[kc]&&S.kc[kc].n>0)||(first[kc]!=null&&first[kc]<d);
    const pre=kc=>(kg.kcPrerequisites?kg.kcPrerequisites(kc)||[]:[]);
    /* сетка: дни × слоты; в день KC — не больше раза (интервалы), задача — не больше раза */
    const grid=[]; for(let d=0;d<nDays;d++) grid.push({items:[], kcs:new Set(), refs:new Set(), nNew:0, top:{}});
    const cap=grid.map((g,d)=>{ if(!per) return slots; const f=NAV.phaseOf(t0+d*DAY,exam,NO); out.phases.push(f.phase); return f.newCap(slots); });
    /* ожидаемая сила следа тренировки: q = p·clean + (1 − p)·fail, p — освоение в тот день (с уже поставленным в план) */
    const trace=(kc,d)=>{ const pd=pAt(kc,Td(d)); return {d:Td(d), q:pd*P.q.clean+(1-pd)*P.q.fail}; };
    const G={}, kind={};   /* G[kc][d] — прирост p(KC в день экзамена) от тренировки в день d; сбрасывается, когда план KC меняется */
    function gain(kc,d){ const row=G[kc]||(G[kc]={}); if(row[d]!=null) return row[d]; let v=0;
      if(!grid[d].kcs.has(kc)){ const sn=seenAt(kc,d), base=pExam(kc);
        const okNew=!sn&&pre(kc).every(p=>!U.has(p)||(first[p]!=null&&first[p]<d)||pAt(p,Td(d))>=thr);
        if((sn&&base<thr)||okNew){ v=pAt(kc,TE,trace(kc,d))-base; (kind[kc]||(kind[kc]={}))[d]=sn?'review':'new'; } }
      return (row[d]=Math.max(0,v)); }
    function put(it,d,hc){ const gk=it.kc.filter(kc=>gain(kc,d)>1e-4), prim=(gk.length?gk:it.kc).reduce((a,b)=>gain(b,d)>gain(a,d)?b:a);
      const ks=new Set(gk.map(k=>kind[k][d])), why=hc?'review':d<warm?'warmup':ks.size>1?'mixed':ks.has('new')?'new':'review';
      const e={ref:it.ref, kc:prim, why, topic:it.topic||topicOf(it.ref)}; if(hc) e.hc=true;
      for(const kc of it.kc){ if(grid[d].kcs.has(kc)) continue; const x=trace(kc,d);
        H[kc]=(H[kc]||[]).concat([x]).sort((u,v)=>u.d-v.d); delete pE[kc]; delete G[kc]; grid[d].kcs.add(kc);
        first[kc]=first[kc]==null?d:Math.min(first[kc],d); }
      /* у KC, чьи опоры только что встали в план, могла открыться «новизна» */
      Object.keys(G).forEach(k=>{ if(pre(k).some(p=>it.kc.indexOf(p)>=0)) delete G[k]; });
      if(ks.has('new')) grid[d].nNew++; const tp=e.topic; grid[d].top[tp]=(grid[d].top[tp]||0)+1;
      grid[d].refs.add(it.ref); grid[d].items.push(e); }
    /* прогноз успеха задачи в день d (средний логит KC — как у модели ученика без трудности шага) — для регулятора */
    const pItem=(it,d)=>{ let z=0; it.kc.forEach(kc=>{ const p=pAt(kc,Td(d)); z+=Math.log(Math.max(1e-6,p)/Math.max(1e-6,1-p)); }); return sig(z/it.kc.length); };
    const icap=Math.max(1,Math.ceil(slots*NO.interShare));
    /* 1. гиперкоррекция: тот же шаг через 1–2 суток после уверенной ошибки (просрочено — сегодня) */
    for(const h of op.hc===false||o.hc===false?[]:await confident(sid,{now:t0})){ let d=Math.max(0,Math.ceil((h.due-t0)/DAY-1e-9)); if(d>=nDays) continue;
      while(d<nDays&&grid[d].items.length>=slots) d++; if(d>=nDays||grid[d].refs.has(h.ref)) continue;
      put(items.find(i=>i.ref===h.ref)||{ref:h.ref, kc:h.kc, topic:topicOf(h.ref)},d,true); }
    /* 2. жадно, день за днём (следы ACT-R добавляются по времени — прирост каждого шага посчитан честно): в свободный слот — задача
          с наибольшим приростом Σ p(KC в день экзамена); тот же шаг — не чаще раза в gap суток (интервалы между повторами) */
    const gap=op.gap||o.gap||2, lastRef={};
    grid.forEach((g,d)=>g.refs.forEach(r=>{ lastRef[r]=d; }));
    for(let d=0;d<nDays;d++){ if(Td(d)>=TE) break;
      while(grid[d].items.length<slots){ let best=null, bg=1e-4;
        const newOk=grid[d].nNew<cap[d];   /* периодизация: лимит новых узлов дня */
        for(const pass of il?[0,1]:[1]){
          for(const it of items){ if(grid[d].refs.has(it.ref)||(lastRef[it.ref]!=null&&Math.abs(d-lastRef[it.ref])<gap)) continue;
            if(d<warm&&!it.kc.every(kc=>S.kc[kc]&&S.kc[kc].n>0)) continue;   /* разминка: только шаги, чьи KC уже встречались */
            if(!pass&&(grid[d].top[it.topic||topicOf(it.ref)]||0)>=icap) continue;   /* чередование: тема не забирает день */
            let s=0; for(const kc of it.kc){ const g=gain(kc,d); if(g>0&&!newOk&&kind[kc][d]==='new') continue; s+=g; }
            if(reg&&s>bg) s*=NAV.regWeight(pItem(it,d),reg.u,NO);
            if(s>bg){ bg=s; best=it; } }
          if(best) break; }
        if(!best) break; put(best,d,false); lastRef[best.ref]=d; } }
    /* 3. итог: прогноз к экзамену по всему плану; чередование тем внутри дня */
    grid.forEach((g,d)=>{ if(!g.items.length) return; const L=g.items.slice(), R=[];
      while(L.length){ const prev=R.length?R[R.length-1].topic:null; let i=L.findIndex(x=>x.topic!==prev); if(i<0) i=0; R.push(L.splice(i,1)[0]); }
      R.forEach(e=>{ e.p_now=+pNow(e.kc).toFixed(3); e.p_exam0=+(p0[e.kc]!=null?p0[e.kc]:pE0(e.kc)).toFixed(3); e.p_exam=+pExam(e.kc).toFixed(3); });
      out.days.push({day:d, date:dateOf(t0+d*DAY), t:t0+d*DAY, items:R}); });
    U.forEach(kc=>{ out.sum+=pExam(kc); }); out.sum0=+out.sum0.toFixed(3); out.sum=+out.sum.toFixed(3);
    return out; }

  /* короткая строка для студента — без модели, из графа и чисел прогноза */
  function says(e,exam){ const t='«'+title(e.kc)+'»';
    if(e.hc) return 'Повтор '+t+': в прошлый раз ты был уверен, но ошибся — такие ошибки лучше всего лечит повтор через день.';
    if(e.why==='warmup') return 'Разминка после перерыва: '+t+' — вспомним, что было в прошлом семестре, прежде чем идти дальше.';
    if(e.why==='new') return 'Новое: '+t+' — опоры уже есть, пора двигаться дальше.';
    if(e.why==='mixed') return 'Новое вместе с повтором: '+t+'.';
    return 'Повтор '+t+': без него к экзамену '+ddmm(exam)+' освоение упадёт до '+pct(e.p_exam0)+'%.'; }

  async function next(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, exam=op.exam_at==null?now+14*DAY:+op.exam_at;
    const p=await plan(sid,{exam_at:exam, now, min_per_day:op.min_per_day, items:op.items, horizon:op.horizon||7}), e=p.days[0]&&p.days[0].day===0&&p.days[0].items[0];
    if(e) return {ref:e.ref, kc:e.kc, kind:e.why, why:says(e,exam), p_now:e.p_now, p_exam:e.p_exam, hc:!!e.hc};
    /* план пуст (всё освоено с запасом): граница освоения модели */
    const f=(await learner.frontier(sid))[0]; if(!f) return null;
    const it=itemsOf(op.items).find(i=>i.kc.indexOf(f.kc)>=0); if(!it) return null;
    return {ref:it.ref, kc:f.kc, kind:'new', why:'Новое: «'+title(f.kc)+'».', p_now:+f.p.toFixed(3), p_exam:null, hc:false}; }

  const episodes=(sid,key)=>learner.episodes(sid,key);
  /* строка «в прошлом семестре ты путал X»: эпизод ошибки, узнанной ядром (S.ep — только исходы ядра), до начала текущего семестра
     (S.sem: первое событие после перерыва ≥ semGap суток) на KC текущего шага; только в первые semDays суток семестра;
     не чаще раза в every ходов (счётчик ходов — 'epl|' + ученик в ag_ix, при o.store; иначе — память процесса). Текст — из графа. */
  const EPL=new Map();
  async function eplGet(sid){ if(!o.store) return EPL.get(sid)||null; return o.store.get('ag_ix',{h:'epl|'+sid, r:'0'}); }
  async function eplPut(sid,x){ if(!o.store){ EPL.set(sid,x); if(EPL.size>5000) EPL.delete(EPL.keys().next().value); return; } await o.store.put('ag_ix',Object.assign({h:'epl|'+sid, r:'0'},x)); }
  async function semesterLine(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, every=op.every||o.every||8, kcs=op.kcs||[];
    const {S,P}=await learner.snapshot(sid), sem=semStart(S,now,P,true); if(!sem) return null;
    const old=(S.ep||[]).filter(e=>e.t<sem&&(!kcs.length||(e.kc||[]).some(k=>kcs.indexOf(k)>=0)));
    if(!old.length) return null;
    const c=(await eplGet(sid))||{n:0, shown:null}; c.n=(c.n|0)+1;
    if(c.shown!=null&&c.n-c.shown<every){ await eplPut(sid,c); return null; }
    const e=old.reduce((a,b)=>b.t>a.t?b:a), node=kg.node(e.err); if(!node||!node.title){ await eplPut(sid,c); return null; }
    c.shown=c.n; c.at=now; await eplPut(sid,c);
    return 'В прошлом семестре ('+ddmm(e.t)+') ты путал: '+lc(node.title)+'. Проверь себя на этом шаге.'; }
  /* шаблонная строка эпизода: только id ошибки → описание из графа; текст студента не используется */
  async function episodeLine(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, key=op.err?{err:op.err}:op.kc?{kc:op.kc}:null; if(!key) return null;
    const e=(await learner.episodes(sid,key)).filter(x=>x.t<=now-DAY).pop(); if(!e) return null;
    const n=kg.node(e.err); if(!n||!n.title) return null;
    return ddmm(e.t)+' ты так же: '+lc(n.title)+'.'; }

  const N=NAV.attach({plan}, {learner, kg, o, itemsOf});
  const E=ENG.attach({plan}, {learner, kg, o:Object.assign({},o,{norm:o.norm||ENG.createNorm({store:o.store})}), itemsOf});
  return {plan, next, says, episodes, episodeLine, semesterLine, confident, route:N.route, challenge:N.challenge,
    weekly:E.weekly, boss:E.boss, stop:E.stop, recap:E.recap, streak:E.streak, cold:E.cold, norm:E.norm}; }

/* начало семестра: сейчас перерыв ≥ semGap суток с последнего события (ещё ничего не сделано) — now; или семестр (S.sem) начался
   не раньше semDays суток назад — S.sem. line — для строки эпизода (нужно, чтобы был прошлый семестр); иначе null */
function semStart(S,now,P,line){ const gap=(P.semGap||60)*DAY, days=(P.semDays||14)*DAY;
  if(S.ta!=null&&now-S.ta>=gap) return line?S.ta+1:now;
  if(S.sem!=null&&now-S.sem<=days&&now>=S.sem) return S.sem;
  return null; }

module.exports={create, topicOf, semStart, DAY};
