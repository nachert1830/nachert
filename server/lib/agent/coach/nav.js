/* «Мармелад-2», навигатор к РК (coach.route), регулятор сложности, периодизация и сдача узла экстерном (coach.challenge). Без модели, без сети.
   Подключается в coach/index.js; чистые части (phaseOf, setpoint, eta, sprt) — здесь же, для тестов.

   Навигатор (как GPS; Falmagne, теория пространств знаний: «внешняя кромка» — что ученик готов учить сейчас):
     await C.route(sid, {exam_at, now, items?, kcs?, min_per_day?, horizon? 14})
       → {exam_at, now, here:{done:[{kc,title,p}], current:[…], ahead:[…]}, path:[{kc, title, at|null, why}], eta:{p50, p90, days50, days90, remain, tempo},
          onTrack, risk, phase, reroute?:{why, at, was:{eta50, head}, changed}}
       done — освоено и продержится до РК (p сейчас и p к дате РК ≥ thr) или сдано экстерном; current — внешняя кромка (опоры освоены)
       ∪ начатое ∪ освоенное, но забудется к РК (повтор); ahead — остальное. path — порядок прохода: по первому дню в плане coach.plan,
       дальше — по порядку пререквизитов. ETA — по темпу освоения ученика (KC в сутки за всю историю, гамма-апостериор с априором 0,5/сут,
       квантили — Уилсон–Хилферти): p50 — медиана, p90 — поздняя оценка (10-й перцентиль темпа). onTrack — p50 не позже РК; risk — p90 позже.
       Перестройка: прошлый маршрут ученика хранится (ag_ix 'nav|sid' при store, иначе память процесса); путь или ETA сдвинулись — reroute
       с причиной missed (пропуск ≥ суток без занятий) | behind (сошёл с графика) | ahead (обогнал) | session (после занятия).
   Регулятор сложности (Wilson 2019, «правило 85 %»): ожидаемый успех задачи держится около target (0,85). Модель ученика (S.log — прогноз p
     и исход y каждой попытки без помощи) даёт смещение b = EWMA(y) − EWMA(p); уставка для прогноза модели u = clamp(target − b, target − 0,15,
     target + 0,1) — пропорциональный регулятор с насыщением по ошибке калибровки, сглаживание — EWMA (α = 0,15). В плане задача получает вес
     1 − λ·min(1, |p − u| / 0,5) к приросту: регулятор выбирает среди полезных задач, но не ставит бесполезную. Приём (подсказку) выбирает
     политика со своими масками и бюджетом — регулятор их не трогает.
   Периодизация (тейпер/разгрузка, Bosquet 2007): phaseOf — за taper (3) суток до РК только повтор (новых узлов нет); раньше — циклы по cycle (4)
     недели от даты РК назад, последняя неделя цикла — разгрузка: новых не больше deloadNew (½) слотов дня; остальное — нагрузка.
   Чередование (Rohrer 2020): в день одной теме — не больше interShare (½) слотов, пока есть другие темы с пользой.
   Экстернат (адаптивный тест, усечённый SPRT Вальда; Reckase 1983): студент просит пропустить узел →
     await C.challenge.start(sid, {node, now, items?}) → {id, node, kcs, item:{ref, kc, p}, n:0, max, hints:false} | {error}
     await C.challenge.answer(sid, {id, ref, ok, err?, check_id, now}) → {state:'active', item, n, llr} | {state:'passed'|'failed', n, correct, why}
     await C.challenge.state(sid) → {active|null, credit:{kc:t}, failed:{node:t}}
     Задачи — самые трудные по прогнозу модели среди шагов с KC узла, сначала непокрытые KC (шаги кончились — новый вариант того же, item.v); гипотезы p1 = 0,85 (освоил) против p0 = 0,5;
     α = β = 0,1; не меньше minN (3) и не больше maxN (7) задач; сдал — LLR ≥ ln((1−β)/α) и каждый KC узла покрыт верным ответом.
     Ответ — только исход ядра (check_id), без подсказок: подсказка или показ решения по шагу теста после старта — тест не засчитан.
     Сдал — исходы и зачёт пишутся в модель ученика с prov 'challenge' (учится, как на ядре; в честную награду политики не идут), узел — done
     в маршруте; не сдал — маршрут идёт через узел, повтор — не раньше чем через cooldown (1) сутки. */
'use strict';
const LR=require('../learner');
const DAY=864e5;
const sig=z=>1/(1+Math.exp(-z));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const logit=p=>{ p=clamp(p,1e-4,1-1e-4); return Math.log(p/(1-p)); };

const DEF=Object.freeze({target:0.85, regLo:0.15, regHi:0.1, regAlpha:0.15, regW:0.5, regN:40,
  taper:3, cycle:4, deloadNew:0.5, interShare:0.5,
  p1:0.85, p0:0.5, alpha:0.1, beta:0.1, minN:3, maxN:7, cooldown:1,
  prior:{a:1, b:2}, z90:-1.2816, horizon:14});

/* фаза дня t (мс) к дате РК exam: taper | deload | load; newCap(slots) — сколько новых узлов можно в этот день */
function phaseOf(t,exam,o){ o=Object.assign({},DEF,o||{}); const left=(exam-t)/DAY;
  if(!(left>0)) return {phase:'exam', newCap:()=>0};
  if(left<=o.taper) return {phase:'taper', newCap:()=>0};
  const wk=Math.floor((left-o.taper)/7);
  if(o.cycle>1&&wk%o.cycle===o.cycle-1) return {phase:'deload', week:wk, newCap:s=>Math.max(1,Math.floor(s*o.deloadNew))};
  return {phase:'load', week:wk, newCap:s=>s}; }

/* уставка регулятора по журналу калибровки S.log [{p, y, t}]: u = clamp(target − b, target − lo, target + hi) */
function setpoint(log,o){ o=Object.assign({},DEF,o||{}); const L=(log||[]).slice(-o.regN); let ey=null, ep=null;
  for(const r of L){ ey=ey==null?r.y:ey+o.regAlpha*(r.y-ey); ep=ep==null?r.p:ep+o.regAlpha*(r.p-ep); }
  const b=ey==null?0:ey-ep;
  return {u:clamp(o.target-b,o.target-o.regLo,o.target+o.regHi), bias:+b.toFixed(3), n:L.length}; }
/* вес задачи с прогнозом p при уставке u */
const regWeight=(p,u,o)=>1-((o&&o.regW)!=null?o.regW:DEF.regW)*Math.min(1,Math.abs(p-u)/0.5);

/* квантиль гаммы (форма a, скорость b) по Уилсону–Хилферти; z — квантиль нормального */
function gammaQ(a,b,z){ const c=1-1/(9*a)+z*Math.sqrt(1/(9*a)); return Math.max(1e-6,(a/b)*c*c*c); }
/* ETA: remain узлов при темпе k освоенных за span суток → {days50, days90, tempo} */
function eta(remain,k,span,o){ o=Object.assign({},DEF,o||{}); const a=k+o.prior.a, b=Math.max(0,span)+o.prior.b;
  const l50=gammaQ(a,b,0), l90=gammaQ(a,b,o.z90);
  return {days50:remain>0?remain/l50:0, days90:remain>0?remain/l90:0, tempo:+(a/b).toFixed(3)}; }

/* усечённый SPRT: llr по исходам; решение pass | fail | null (продолжать) */
function sprt(outs,o){ o=Object.assign({},DEF,o||{}); const A=Math.log((1-o.beta)/o.alpha), B=Math.log(o.beta/(1-o.alpha));
  const up=Math.log(o.p1/o.p0), dn=Math.log((1-o.p1)/(1-o.p0)); let llr=0; outs.forEach(y=>{ llr+=y?up:dn; });
  const n=outs.length; let d=null;
  if(llr<=B) d='fail'; else if(llr>=A&&n>=o.minN) d='pass'; else if(n>=o.maxN) d='fail';
  return {llr:+llr.toFixed(3), A:+A.toFixed(3), B:+B.toFixed(3), decision:d}; }

/* порядок пререквизитов внутри набора KC (топологический, устойчивый) */
function topo(kcs,pre){ const set=new Set(kcs), out=[], mark=new Set();
  const visit=k=>{ if(mark.has(k)) return; mark.add(k); (pre(k)||[]).forEach(p=>{ if(set.has(p)) visit(p); }); out.push(k); };
  kcs.slice().sort().forEach(visit); return out; }

function attach(C,ctx){ const learner=ctx.learner, kg=ctx.kg, o=Object.assign({},DEF,ctx.o&&ctx.o.nav||{}), store=ctx.o&&ctx.o.store, itemsOf=ctx.itemsOf;
  const title=id=>{ const n=kg.node&&kg.node(id); return n&&n.title||id; };
  const pre=kc=>(kg.kcPrerequisites?kg.kcPrerequisites(kc)||[]:[]);
  /* состояние ученика (маршрут, экстернат): ag_ix при store, иначе память процесса */
  const MEM=new Map();
  async function get(key,sid){ if(!store) return MEM.get(key+'|'+sid)||null; return store.get('ag_ix',{h:key+'|'+sid, r:'0'}); }
  async function put(key,sid,x){ if(!store){ MEM.set(key+'|'+sid,x); if(MEM.size>20000) MEM.delete(MEM.keys().next().value); return; }
    await store.put('ag_ix',Object.assign({},x,{h:key+'|'+sid, r:'0'})); }

  async function route(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, exam=+op.exam_at;
    const {S,P}=await learner.snapshot(sid,now), thr=P.thr, items=itemsOf(op.items);
    const U=new Set(op.kcs||[]); if(!U.size) items.forEach(i=>i.kc.forEach(k=>U.add(k)));
    const ch=(await get('ch',sid))||{credit:{}}, credit=ch.credit||{};
    const T=now/DAY, TE=exam/DAY;
    const pk=(kc,T1)=>{ const c=S.kc[kc]; return sig(P.b+S.theta+(c?c.psi:0)+P.k*LR.actrEx(c?c.tr:[],T1,P)); };
    const done=[], cur=[], ahead=[], st={};
    const K=topo([...U],pre);
    for(const kc of K){ const pn=pk(kc,T), pe=exam>now?pk(kc,TE):pn, seen=!!(S.kc[kc]&&S.kc[kc].n>0), e={kc, title:title(kc), p:+pn.toFixed(3)};
      if(credit[kc]!=null||(pn>=thr&&pe>=thr)){ st[kc]='done'; done.push(e); continue; }
      const ready=pre(kc).every(p=>!U.has(p)||st[p]==='done'||st[p]==='review'||credit[p]!=null);   /* опора освоена сейчас (даже если забудется к РК) */
      if(seen||ready){ st[kc]=pn>=thr?'review':'current'; e.why=st[kc]; cur.push(e); } else { st[kc]='ahead'; ahead.push(e); } }
    /* путь: первый день KC в плане к РК, затем — порядок пререквизитов */
    const first={}; let phase=null;
    if(exam>now){ const pl=await C.plan(sid,{exam_at:exam, now, items:op.items, min_per_day:op.min_per_day, horizon:op.horizon||o.horizon,
        periodize:op.periodize, interleave:op.interleave, target:op.target});
      pl.days.forEach(d=>d.items.forEach(e=>{ const its=items.find(i=>i.ref===e.ref); (its?its.kc:[e.kc]).forEach(k=>{ if(first[k]==null&&st[k]&&st[k]!=='done') first[k]=d.t; }); }));
      phase=phaseOf(now,exam,o).phase; }
    const todo=K.filter(k=>st[k]!=='done'), ord=new Map(todo.map((k,i)=>[k,i]));
    const path=todo.slice().sort((a,b)=>(first[a]!=null?first[a]:Infinity)-(first[b]!=null?first[b]:Infinity)||ord.get(a)-ord.get(b))
      .map(k=>({kc:k, title:title(k), at:first[k]!=null?first[k]:null, why:st[k]}));
    /* ETA: освоить «впереди» и «текущие» (повтор — половина узла); темп — освоенные KC ученика за всю историю */
    const remain=todo.reduce((s,k)=>s+(st[k]==='review'?0.5:1),0);
    let t1=Infinity, k=0; Object.keys(S.kc).forEach(id=>{ const c=S.kc[id]; if(c.tr&&c.tr.length) t1=Math.min(t1,c.tr[0].d); if(c.n>0&&pk(id,T)>=thr) k++; });
    k+=Object.keys(credit).filter(x=>!(S.kc[x]&&pk(x,T)>=thr)).length;
    const span=isFinite(t1)?T-t1:0, E=eta(remain,k,span,o);
    const out={exam_at:exam, now, here:{done, current:cur, ahead}, path,
      eta:{p50:Math.round(now+E.days50*DAY), p90:Math.round(now+E.days90*DAY), days50:+E.days50.toFixed(1), days90:+E.days90.toFixed(1), remain, tempo:E.tempo},
      onTrack:now+E.days50*DAY<=exam, risk:now+E.days90*DAY>exam, phase};
    /* триаж до РК (safety/triage.js; флаг op.triage, по умолчанию выкл.): срочность = вес в РК × пробел к РК × время; op.rk — несколько РК с весами */
    if(op.triage&&exam>now){ const TR=require('../safety/triage'), rk=op.rk&&op.rk.length?op.rk:[{at:exam, w:op.rkWeights}];
      out.triage=TR.rank({kcs:todo.map(kc=>({kc, p_exam:pk(kc,TE), p_by:rk.map(r=>+r.at>now?pk(kc,+r.at/DAY):null)})), rk, now, thr, top:op.triageTop||10}).map(x=>Object.assign(x,{title:title(x.kc)})); }
    /* перестройка: сравнение с прошлым маршрутом */
    const prev=await get('nav',sid), head=path.slice(0,5).map(x=>x.kc);
    if(prev&&prev.exam_at===exam){ const changed=head.filter((x,i)=>prev.head[i]!==x).length+Math.max(0,(prev.head||[]).length-head.length);
      const moved=Math.abs(out.eta.p50-prev.eta50)>=DAY;
      if(changed||moved||prev.onTrack!==out.onTrack){
        const missed=S.ta!=null&&S.ta<=prev.t&&now-prev.t>=DAY, why=missed?'missed':prev.onTrack&&!out.onTrack?'behind':out.eta.p50<prev.eta50-DAY/2?'ahead':'session';
        out.reroute={why, at:now, was:{eta50:prev.eta50, head:prev.head}, changed}; } }
    await put('nav',sid,{t:now, exam_at:exam, head, eta50:out.eta.p50, onTrack:out.onTrack});
    return out; }

  /* ── экстернат ── */
  function nodeKcs(node,items){ const n=kg.node&&kg.node(node);
    if(n&&n.kc) return [node];
    const ks=new Set(); items.filter(i=>i.topic===node).forEach(i=>i.kc.forEach(k=>ks.add(k)));
    if(!ks.size&&items.some(i=>i.kc.indexOf(node)>=0)) ks.add(node);
    return [...ks].sort(); }
  /* следующая задача: самая трудная по прогнозу; сначала шаги с непокрытыми KC узла, сначала ещё не данные; шаги кончились — другой вариант
     того же шага (v — номер варианта: ядро даёт новый seed) */
  async function pickItem(sid,kcs,used,okKc,items,now){ const cand=items.filter(i=>i.kc.some(k=>kcs.indexOf(k)>=0));
    if(!cand.length) return null;
    const uses=r=>used.filter(x=>x===r).length, minU=Math.min(...cand.map(i=>uses(i.ref)));
    const fresh=cand.filter(i=>uses(i.ref)===minU), open=fresh.filter(i=>i.kc.some(k=>kcs.indexOf(k)>=0&&okKc.indexOf(k)<0)), pool=open.length?open:fresh;
    let best=null; for(const i of pool){ const p=await learner.predict(sid,i.ref,{t:now}); if(!best||p<best.p-1e-9||(Math.abs(p-best.p)<=1e-9&&i.ref<best.ref)) best={ref:i.ref, kc:i.kc.filter(k=>kcs.indexOf(k)>=0), p:+p.toFixed(3), v:minU}; }
    return best; }
  async function start(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now, items=itemsOf(op.items), node=String(op.node||'');
    const kcs=nodeKcs(node,items); if(!kcs.length) return {error:'node'};
    const ch=(await get('ch',sid))||{credit:{}, failed:{}};
    if(ch.active&&ch.active.state==='active') return {error:'active', id:ch.active.id};
    if(ch.failed&&ch.failed[node]!=null&&now-ch.failed[node]<o.cooldown*DAY) return {error:'cooldown', until:ch.failed[node]+o.cooldown*DAY};
    const item=await pickItem(sid,kcs,[],[],items,now); if(!item) return {error:'items'};
    const id='ch'+now.toString(36)+Math.floor(Math.random()*1e6).toString(36);
    ch.active={id, node, kcs, t0:now, state:'active', used:[item.ref], outs:[], okKc:[], cur:item, items:op.items?items.map(i=>({ref:i.ref, kc:i.kc, topic:i.topic})):null};
    await put('ch',sid,ch);
    return {id, node, kcs, item, n:0, max:o.maxN, hints:false}; }
  async function answer(sid,op){ op=op||{}; const now=op.now==null?Date.now():+op.now;
    const ch=(await get('ch',sid))||{credit:{}, failed:{}}, a=ch.active;
    if(!a||a.state!=='active'||a.id!==op.id) return {error:'no_test'};
    if(op.ref!==a.cur.ref) return {error:'ref'};
    if(op.check_id==null) return {error:'check_id'};   /* исход — только от ядра */
    const items=a.items||itemsOf(null), it=items.find(i=>i.ref===op.ref)||{kc:a.cur.kc};
    /* без подсказок: подсказка/показ по шагам теста после старта — тест не засчитан */
    const ev=(await learner.events(sid,Infinity,Infinity,{since:a.t0})).filter(e=>e.t<=now);
    const helped=ev.some(e=>a.used.indexOf(e.ref)>=0&&e.t>=a.t0&&(e.kind==='hint'||e.kind==='view'||(e.assist|0)>0));
    await learner.record({sid, ref:op.ref, kc:it.kc, kind:'attempt', ok:op.ok?1:0, err:op.err||undefined, assist:0, t:now, check_id:String(op.check_id), prov:'challenge'});
    a.outs.push(op.ok?1:0); if(op.ok) it.kc.forEach(k=>{ if(a.kcs.indexOf(k)>=0&&a.okKc.indexOf(k)<0) a.okKc.push(k); });
    const s=sprt(a.outs,o), covered=a.kcs.every(k=>a.okKc.indexOf(k)>=0);
    let dec=helped?'fail':s.decision;
    if(dec==='pass'&&!covered) dec=a.outs.length>=o.maxN?'fail':null;   /* сдать — только покрыв каждый KC узла верным ответом */
    let nx=null;
    if(!dec){ nx=await pickItem(sid,a.kcs,a.used,a.okKc,items,now);
      if(!nx){ dec=s.llr>=s.A&&covered&&a.outs.length>=o.minN?'pass':'fail'; } }
    if(dec){ a.state=dec==='pass'?'passed':'failed'; a.t1=now;
      if(dec==='pass'){ a.kcs.forEach(k=>{ ch.credit[k]=now; });
        await learner.record({sid, ref:a.used[0], kc:a.kcs, kind:'attempt', ok:1, assist:0, t:now+1, check_id:a.id, prov:'challenge'}); }
      else { ch.failed=ch.failed||{}; ch.failed[a.node]=now; }
      ch.last=Object.assign({},a,{items:undefined}); ch.active=null; await put('ch',sid,ch);
      return {state:a.state, n:a.outs.length, correct:a.outs.reduce((x,y)=>x+y,0), llr:s.llr, why:helped?'hint':dec==='pass'?'sprt':!covered?'coverage':'sprt'}; }
    a.used.push(nx.ref); a.cur=nx; await put('ch',sid,ch);
    return {state:'active', item:nx, n:a.outs.length, llr:s.llr}; }
  async function state(sid){ const ch=(await get('ch',sid))||{}; return {active:ch.active||null, credit:ch.credit||{}, failed:ch.failed||{}, last:ch.last||null}; }

  return {route, challenge:{start, answer, state}}; }

module.exports={DEF, phaseOf, setpoint, regWeight, gammaQ, eta, sprt, topo, attach};
