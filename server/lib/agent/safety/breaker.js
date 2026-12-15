/* Мармелад-2, безопасность: «не навреди» — ограничитель вреда (circuit breaker). Если вмешательство ухудшает исход группы —
   авто-откат к безопасной политике (вмешательство выключено, прежнее поведение) с записью в журнал и чёрный ящик.
   Живые сигналы: малая случайная доля учеников, у кого вмешательство сработало бы, остаётся без него (holdout, по умолчанию 10 %,
   жребий — хэш ученика и имени, стабилен); исход y ∈ [0, 1] — честный (пришёл на следующий день, поздняя самостоятельная попытка верна).
     const K=create({store, now?, blackbox?, P?})
     K.arm(name, sid) → 'on' | 'hold'          — плечо ученика (если выключатель сработал — всегда 'hold': безопасная политика;
                                                 пока в этом процессе не вызван await K.on(name) — тоже 'hold': состояние неизвестно)
     await K.observe(name, arm, y)             — счётчики n, Σy, Σy² по плечам (без учеников: только суммы)
     await K.check(name) → {tripped, d, lo, hi, n}  — Δ = on − hold (Уэлч, одностороннее z = 1,645); вред — верхняя граница < −harm при n ≥ minN
                                                   в каждом плече → откат, запись 'brk|name' и инцидент breaker_trip
     await K.on(name) → bool                   — вмешательство разрешено (не сработал выключатель)
     await K.reset(name, stamp)                — снова включить только со штампом чек-листа {ok, at, r}: gate(r) пересчитывается здесь
                                                 (safety/preflight.js), штамп — новее срабатывания
   По двойнику: pairs(d) — те же правила над парными Δ (seed), см. tools/agent/safety-power.js.
   Живой маршрут (B22): плечо — route.js (armOf / armPure: вне AGENT_SHARE и holdout → контроль 'hold'), исход дня ученика —
     honestY(events, from, to, qmatrix?) → y ∈ [0, 1] | null: доля верных среди первых за день самостоятельных попыток навыка (prov kernel —
     ответ сверил сервер, без помощи и без подсказки за 12 ч), навык которого ученик уже встречал 1–7 суток назад (поздняя попытка — как
     честная награда, но без решения агента: одинаково для обоих плеч). Ночной проход — tools/agent-nightly.js → breakerNight. */
'use strict';
const S=require('../store'), crypto=require('crypto'), PF=require('./preflight');
const DEF=Object.freeze({hold:0.1, minN:200, z:1.645, harm:0});
const H=name=>({h:'brk|'+name, r:'0'});
const u01=s=>parseInt(crypto.createHash('sha256').update(s).digest('hex').slice(0,8),16)/0x100000000;

function welch(a,b,P){ const m=x=>x.s/x.n, v=x=>Math.max(0,(x.q-x.s*x.s/x.n)/Math.max(1,x.n-1));
  const d=m(a)-m(b), se=Math.sqrt(v(a)/a.n+v(b)/b.n)||1e-9; return {d:+d.toFixed(4), lo:+(d-P.z*se).toFixed(4), hi:+(d+P.z*se).toFixed(4), n:[a.n,b.n]}; }
/* парные Δ (двойник: один seed — одна пара) */
function pairs(d,P){ P=Object.assign({},DEF,{minN:5},P||{}); const n=d.length; if(n<P.minN) return {tripped:false, n};
  const m=d.reduce((x,y)=>x+y,0)/n, sd=Math.sqrt(d.reduce((x,y)=>x+(y-m)*(y-m),0)/Math.max(1,n-1)), se=sd/Math.sqrt(n);
  const hi=m+P.z*se; return {tripped:hi< -P.harm, d:+m.toFixed(4), lo:+(m-P.z*se).toFixed(4), hi:+hi.toFixed(4), n}; }

function create(o){ o=o||{}; const store=o.store; if(!store) throw new Error('breaker: store'); const now=o.now||Date.now, P=Object.assign({},DEF,o.P||{});
  const get=async name=>(await store.get(S.IX,H(name)))||Object.assign(H(name),{on:{n:0,s:0,q:0}, hold:{n:0,s:0,q:0}, tripped:false});
  let cache={};
  async function on(name){ const x=await get(name); cache[name]=!x.tripped; return !x.tripped; }
  /* fail-safe: состояние выключателя не проверено в этом процессе (короткоживущая функция) — безопасная политика */
  function arm(name,sid){ if(cache[name]!==true) return 'hold'; return u01(name+'|'+sid)<P.hold?'hold':'on'; }
  /* счётчики плеч — условное обновление по версии (ver): параллельные ночные/живые наблюдения не затирают друг друга; до 30 повторов с джиттером */
  async function observe(name,a,y){ if(a!=='on'&&a!=='hold') return get(name); y=Math.max(0,Math.min(1,+y||0)); let x;
    for(let i=0;i<30;i++){ if(i) await new Promise(r=>setTimeout(r,Math.random()*3*Math.min(i,10))); const raw=await store.get(S.IX,H(name)); x=raw||Object.assign(H(name),{on:{n:0,s:0,q:0}, hold:{n:0,s:0,q:0}, tripped:false});
      const g=Object.assign({},x[a]); g.n++; g.s+=y; g.q+=y*y;
      if(!raw){ if(await store.put(S.IX,Object.assign({},x,{[a]:g,ver:1}),{ifNotExists:true})) return Object.assign(x,{[a]:g,ver:1}); continue; }
      const u=await store.update(S.IX,H(name),{[a]:g,ver:(raw.ver||0)+1},{ifEq:{ver:raw.ver==null?null:raw.ver}}); if(u) return u; }
    throw new Error('breaker: observe — не удалось записать за 30 попыток'); }
  async function check(name){ const x=await get(name);
    if(x.tripped) return {tripped:true, why:x.why, at:x.at};
    if(x.on.n<P.minN||x.hold.n<P.minN) return {tripped:false, n:[x.on.n,x.hold.n]};
    const w=welch(x.on,x.hold,P);
    if(w.hi< -P.harm){ Object.assign(x,{tripped:true, at:now(), why:'вред: Δ='+w.d+' [≤ '+w.hi+']', stat:w}); await store.put(S.IX,Object.assign({},x,{ver:(x.ver||0)+1})); cache[name]=false;
      if(o.blackbox) try{ await o.blackbox.log('breaker_trip',{code:name, n:x.on.n+x.hold.n}); }catch(e){}
      return Object.assign({tripped:true},w); }
    return Object.assign({tripped:false},w); }
  async function reset(name,stamp){ const no=why=>{ throw new Error('breaker: включить снова можно только с пройденным чек-листом (safety/preflight.js): '+why); };
    if(!stamp||!stamp.ok||!stamp.r||!PF.gate(stamp.r).ok) no('нет результатов чек-листа или они не пройдены');
    const prev=await get(name); if(prev.tripped&&!(+stamp.at>+prev.at)) no('штамп старше срабатывания');
    const x=Object.assign(H(name),{on:{n:0,s:0,q:0}, hold:{n:0,s:0,q:0}, tripped:false, reset:now()}); await store.put(S.IX,x); cache[name]=true; return x; }
  return {arm, observe, check, on, reset}; }

const DAY=864e5, HOUR=36e5;
function honestY(events,from,to,qm){ const EV=require('../learner/events'), kcOf=e=>{ const q=qm?qm(e.ref)||[]:[]; return q.length?q:(e.kc||[]); };
  const ev=(events||[]).slice().sort((a,b)=>a.t-b.t), used=new Set(); let n=0, s=0;
  for(const e of ev){ if(e.t<from||e.t>=to||!EV.measuredServer(e)||(e.assist|0)) continue;
    if(ev.some(h=>h.ref===e.ref&&h.t<=e.t&&h.t>=e.t-12*HOUR&&(h.kind==='hint'||h.assist>0))) continue;
    const K=kcOf(e); if(!K.length||K.every(k=>used.has(k))) continue;
    if(!ev.some(x=>x.t>=e.t-7*DAY&&x.t<=e.t-DAY&&kcOf(x).some(k=>K.indexOf(k)>=0))) continue;
    K.forEach(k=>used.add(k)); n++; s+=e.ok?1:0; }
  return n?s/n:null; }

module.exports={DEF, create, welch, pairs, u01, honestY};
