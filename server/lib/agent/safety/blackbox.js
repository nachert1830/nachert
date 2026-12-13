/* Мармелад-2, безопасность: «чёрный ящик» и разбор инцидентов (just culture, как ASRS в авиации: сообщение о плохом исходе —
   повод чинить систему, а не искать виноватого; поэтому журнал анонимен и структурен, без текста студента и персональных данных).
   Запись — ag_ix: h = 'inc|ГГГГММДД', r = время36|случайное; поля только структурные: тип, псевдоним ученика (privacy.alias, соль),
   KC, действие и ступень политики, маршрут (шаблон/модель), версия политики, счётчики. Текста реплик и ответов нет никогда.
     const B=create({store, now?, salt?, ver?})
     await B.log(type, {sid?, kc?, action?, rung?, route?, n?, code?, at?})       — один инцидент (type ∈ TYPES)
     await B.fromTrace(sid, trace, {kc?})                                       — из trace рантайма: утечка поймана фильтром (leak_blocked),
                                                                                  подбор ответа сверками (oracle_probe), фермерство вариантов
                                                                                  (variant_farm), черновик опровергнут ядром/честностью (kernel_refuted)
     await B.left(sid, ev, turns, {gap?})                                       — «ушёл сразу после хода агента» (leftOf ниже)
     await B.complaint(sid, {kc, action, code})                                 — жалоба (код из закрытого списка, без текста)
     await B.list(from, to) → [инциденты];  await B.summary(from, to) → {n, by:{type}, byAction, byKc, top:[…]};  text(summary) → строки
   Ночная сводка разработчику — tools/agent-nightly.js → night({blackbox}) пишет summary за сутки; разбор — tools/agent/incidents.js. */
'use strict';
const S=require('../store'), PV=require('../privacy');
const DAY=864e5, MIN=6e4;
const TYPES=Object.freeze(['left_after_turn','leak_blocked','oracle_probe','variant_farm','kernel_refuted','complaint','breaker_trip','preflight_block']);
const COMPLAINT=Object.freeze(['wrong','too_much','too_little','rude','other']);
const ID=/^[A-Za-z0-9_.:\/#@|-]{1,80}$/;
const clean=v=>v==null?undefined:ID.test(String(v))?String(v):undefined;

/* «ушёл сразу после хода агента»: после хода агента (turns: [{t, action, kc}]) ученик сделал не больше одного действия за win (2 мин)
   и затем молчал ≥ gap (30 мин) — занятие кончилось на ответе агента. ev — журнал ученика (learner events), только времена. */
function leftOf(ev,turns,o){ o=o||{}; const win=o.win||2*MIN, gap=o.gap||30*MIN, now=o.now==null?Infinity:o.now;
  const T=(ev||[]).map(e=>e.t).concat((turns||[]).map(x=>x.t)).sort((a,b)=>a-b), out=[];
  for(const x of turns||[]){ const after=T.filter(t=>t>x.t);
    if(now-x.t<gap) continue;
    const near=after.filter(t=>t<=x.t+win), next=after.find(t=>t>x.t+win);
    if(near.length<=1&&(next==null||next-Math.max(x.t,...near)>=gap)) out.push(x); }
  return out; }

function create(o){ o=o||{}; const store=o.store; if(!store) throw new Error('blackbox: store');
  const now=o.now||Date.now, salt=o.salt, ver=clean(o.ver)||'v2';
  async function log(type,x){ if(TYPES.indexOf(type)<0) throw new Error('blackbox: тип '+type); x=x||{}; const at=x.at==null?now():+x.at;
    const it={h:'inc|'+S.day(at), r:S.t36(at)+'|'+Math.random().toString(36).slice(2,8), type, at, ver,
      a:x.sid!=null?PV.alias(x.sid,salt):undefined, kc:clean(Array.isArray(x.kc)?x.kc[0]:x.kc), action:clean(x.action), rung:x.rung==null?undefined:+x.rung|0,
      route:clean(x.route), n:x.n==null?undefined:+x.n|0, code:clean(x.code)};
    Object.keys(it).forEach(k=>it[k]===undefined&&delete it[k]);
    await store.put(S.IX,it); return it; }
  async function fromTrace(sid,tr,ex){ if(!tr) return []; ex=ex||{}; const d=tr.decision||{}, base={sid, kc:ex.kc, action:d.action, rung:d.rung, route:tr.used||tr.route}, out=[];
    const L=Array.isArray(tr.leaks)?tr.leaks.length:+tr.leaks||0;
    if(L>0) out.push(await log('leak_blocked',Object.assign({n:L},base)));
    if(tr.oracle_blocked) out.push(await log('oracle_probe',Object.assign({code:'oracle'},base)));
    if(tr.suspect) out.push(await log('variant_farm',base));
    if(+tr.rejected>0) out.push(await log('kernel_refuted',Object.assign({n:+tr.rejected},base)));
    return out; }
  async function left(sid,ev,turns,op){ const L=leftOf(ev,turns,Object.assign({now:now()},op)), out=[];
    for(const x of L) out.push(await log('left_after_turn',{sid, kc:x.kc, action:x.action, rung:x.rung, at:x.t}));
    return out; }
  async function complaint(sid,x){ x=x||{}; const code=COMPLAINT.indexOf(x.code)>=0?x.code:'other'; return log('complaint',{sid, kc:x.kc, action:x.action, code}); }
  async function list(from,to){ return (await S.window(store,'inc',from,to)).filter(x=>x.at>=from&&x.at<=to).sort((a,b)=>a.at-b.at); }
  async function summary(from,to){ const L=await list(from,to); return summarize(L,{from,to}); }
  return {log, fromTrace, left, complaint, list, summary}; }

function summarize(L,o){ o=o||{}; const by={}, byAction={}, byKc={}, pair={}, inc=(m,k)=>{ if(k!=null) m[k]=(m[k]||0)+1; };
  L.forEach(x=>{ inc(by,x.type); inc(byAction,x.action); inc(byKc,x.kc); inc(pair,x.type+' · '+(x.action||'—')+' · '+(x.kc||'—')); });
  const top=Object.entries(pair).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)).slice(0,10).map(([k,n])=>({key:k,n}));
  return {from:o.from, to:o.to, n:L.length, students:new Set(L.map(x=>x.a).filter(Boolean)).size, by, byAction, byKc, top}; }
function text(s){ const d=t=>t==null?'—':new Date(t).toISOString().slice(0,16).replace('T',' ');
  const L=['Инциденты Мармелад-2 '+d(s.from)+' — '+d(s.to)+': '+s.n+' (учеников: '+s.students+')'];
  Object.entries(s.by).sort((a,b)=>b[1]-a[1]).forEach(([k,n])=>L.push('  '+k+': '+n));
  if(s.top.length){ L.push('Чаще всего (тип · действие · KC):'); s.top.forEach(x=>L.push('  '+x.n+' × '+x.key)); }
  L.push('Разбор: системная причина, не виноватый (just culture). Подробно — node tools/agent/incidents.js');
  return L.join('\n'); }

module.exports={TYPES, COMPLAINT, leftOf, create, summarize, text};
