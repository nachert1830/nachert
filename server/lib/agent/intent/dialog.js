/* Мармелад: состояние диалога по ходам одной сессии (псевдоним ученика): что спрашивал, какой стратегией отвечали, какие ответы и формулировки уже были.
   Только структура (намерение, слоты-ключи, хеши) — текст студента не хранится; в памяти процесса, TTL 30 мин простоя. */
'use strict';
const T=require('./taxonomy'), V=require('./variants');
const STRATS=['plain','simple','example','steps','socratic','reword','offer','ask'];
const LADDER={dont_get:['simple','example','steps','socratic','offer'], again:['reword','simple','steps','example','socratic'], other:['example','steps','reword','socratic','offer'],
  repeat:['reword','simple','example','steps','socratic','offer'], more:['steps','example','reword'], why:['plain'], simpler:['simple'], example:['example','steps'], steps:['steps','example'], socratic:['socratic','simple']};
const stems=t=>new Set(T.norm(T.fix(t)).split(/[^a-zа-я0-9]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6)));
const jac=(a,b)=>{ if(!a.size||!b.size) return 0; let n=0; a.forEach(x=>{ if(b.has(x)) n++; }); return n/(a.size+b.size-n); };
const nrm=s=>T.norm(s).replace(/[^a-zа-я0-9 ]+/g,'').replace(/\s+/g,' ');

function create(o){ o=o||{}; const now=o.now||Date.now, TTL=o.ttl||30*6e4, MAX=o.max||5000, M=new Map();
  function get(sid){ const k=String(sid||'');
    let s=M.get(k); const t=now();
    if(s&&t-s.at>TTL) s=null;
    if(!s){ s={at:t, turns:[], hashes:[], used:{}}; if(M.size>=MAX){ const f=M.keys().next().value; M.delete(f); } }
    M.set(k,s); return s; }
  const last=s=>s.turns[s.turns.length-1]||null;
  /* повтор вопроса: реплика почти слово в слово как предыдущая реплика студента */
  function repeated(s,text){ const l=last(s); if(!l||!l.qk) return false; const a=stems(text); if(a.size<2) return nrm(text)===l.qn&&!!l.qn; return jac(a,l.qk)>=0.75; }
  /* стратегия ответа: продолжение / повтор → следующая ступень лестницы, которой не было в последних 3 ходах */
  function strategy(s,fu,rep,intent){ const key=fu||(rep?'repeat':null); if(!key) return 'plain';
    const L=LADDER[key]||LADDER.repeat, recent=s.turns.slice(-3).map(x=>x.strat);
    const free=L.find(x=>recent.indexOf(x)<0); if(free) return free;
    return L.find(x=>x==='offer')||L[L.length-1]; }
  /* продолжение наследует намерение и слоты прошлого хода */
  function resolve(s,u){ const l=last(s), r=Object.assign({},u), sl=Object.assign({},u.slots);
    if(u.fu&&l){ if(u.fu==='why') r.intent='why'; else if(u.conf<0.7||u.intent==='other'||u.intent==='confused'&&u.fu==='dont_get') r.intent=l.i==='greet'||l.i==='meta'||l.i==='off'?u.intent:l.i;
      ['step','object','term'].forEach(k=>{ if(sl[k]==null&&l.sl&&l.sl[k]!=null) sl[k]=l.sl[k]; }); r.inherited=true; }
    r.slots=sl; return r; }
  /* запись хода: текст студента — только в виде множества корней для сравнения «тот же вопрос» */
  function record(sid,x){ const s=get(sid), h=V.hash(nrm(x.text)); s.turns.push({at:now(), i:x.intent, fu:x.fu||null, strat:x.strat||'plain', rid:x.rid, qk:x.q!=null?stems(x.q):null, qn:x.q!=null?nrm(x.q):null, sl:x.slots||null, do:x.do||null, sug:x.suggest||[]});
    s.turns=s.turns.slice(-8); s.hashes.push(h); s.hashes=s.hashes.slice(-10);
    (x.variants||[]).forEach(id=>{ const k=id.split('.')[0]; s.used[k]=(s.used[k]||[]).concat(id).slice(-4); });
    s.at=now(); return s; }
  const seen=(s,text)=>s.hashes.indexOf(V.hash(nrm(text)))>=0;
  return {get, last, repeated, strategy, resolve, record, seen, size:()=>M.size, STRATS}; }
module.exports={create, LADDER, STRATS, stems, jac, nrm};
