/* Поимённый вид группы (TEACHER_PANEL) — чистые функции без хранилища: таблица «студент × работа» и карточка студента.
   Только для студентов, давших отдельное согласие (index.js → nm у записи участника); без него студент — только в агрегатах.
   Источник — таблица lab (события «Решу сам», шагов, ДЗ и окна Мармелада). Текстов нет и в самой lab: у agint — только класс вопроса (i)
   и стратегия ответа (st); исход ответа — первая сверка той же работы после него.
   Работа (столбец таблицы): dz:ngN / dz:igN — домашнее задание; rk2 — РК2; rk3 — РК3 (темы РК3 — в ленте карточки).
   Статус: none — не начато; work — в работе; done — сдано (дошёл до конца разбора, отправил сверку листа или итог РК); ok — сверено ядром
   (сверка числами/по пунктам сошлась: res, osr, retry, dzchk, dzt с ok = 1). */
'use strict';
const DAY=864e5, GIVE=new Set(['give','answer']);
let GEN=null; const topic=t=>{ try{ GEN=GEN||require('../rk3/gen'); const x=GEN.TOP(String(t)); return x||null; }catch(e){ return null; } };
const DZID=/^(ng[1-9]|ig[1-9])$/;
const CHECK=new Set(['res','osr','retry','dzchk','dzt']);
const DONE=new Set(['fin','dzchk','res','rk3res','dzt']);
const TL=new Set(['start','stp','fin','res','osr','retry','fail','dzs','dzchk','dzt','rk3res','agint','stuck','self','open','wbs','wbr']);

/* к какой работе относится событие (null — вне ДЗ/РК) */
function workOf(r){ if(!r) return null; const e=r.e, t=String(r.t==null?'':r.t);
  if(e==='dzs'||e==='dzchk') return DZID.test(r.d)?'dz:'+r.d:null;
  const pre=/^((?:ng|ig)\d):/.exec(t); if(pre&&DZID.test(pre[1])&&e!=='agint'&&e!=='agq'&&e!=='agfb') return 'dz:'+pre[1];
  if(r.m==='sol'){ if(/^rk2:/.test(t)) return 'rk2'; const d=/^dz:((?:ng|ig)\d)/.exec(t); return d?'dz:'+d[1]:null; }
  if(e==='open'||e==='next'||e==='reveal'&&r.sec||e==='self'){ if(r.sec==='rk2') return 'rk2'; if(r.sec==='rk3') return 'rk3';
    if(r.sec==='dz'){ const d=/^((?:ng|ig)\d)/.exec(String(r.id||'')); return d&&DZID.test(d[1])?'dz:'+d[1]:null; } return null; }
  if(e==='agint'||e==='agq'||e==='agfb'){ if(/^rk3[:\/]/.test(t)) return 'rk3'; if(/^(r2|rk2)[:\/]/.test(t)) return 'rk2';
    const d=/(?:^|[:\/])((?:ng|ig)\d)(?=[:\/]|$)/.exec(t); return d&&DZID.test(d[1])?'dz:'+d[1]:null; }
  if(e==='rk3res'||e==='rk3') return 'rk3';
  if(t&&topic(t)) return 'rk3';
  return null; }
const RANK={none:0,work:1,done:2,ok:3};
const rkTopic=r=>{ const t=String(r.t==null?'':r.t); if(topic(t)) return t; const m=/^rk3[:\/]([a-z0-9]+)/.exec(t); return m&&topic(m[1])?m[1]:''; };

/* одна работа одного студента: статус, шаг (последний незавершённый проход), подсказки Мармелада, просьбы готового ответа, последняя активность */
function cellOf(rows){ const c={st:'none', first:0, last:0, step:null, hints:0, give:0, checks:0, okn:0};
  const runs=new Map();
  rows.forEach(r=>{ if(!c.first||r.ts<c.first) c.first=r.ts; if(r.ts>c.last) c.last=r.ts; if(RANK[c.st]<1) c.st='work';
    if(DONE.has(r.e)&&RANK[c.st]<2) c.st='done';
    if(CHECK.has(r.e)){ c.checks++; if(r.ok===1){ c.okn++; c.st='ok'; } }
    if(r.e==='agint'){ c.hints++; if(GIVE.has(r.i)) c.give++; }
    if((r.e==='stp'||r.e==='fin')&&r.sd!=null){ const p=r.m==='sol'?+r.p||0:0, key=String(r.t||'')+'|'+r.sd+'|'+p, x=runs.get(key)||{p,k:-1,n:0,fin:false,last:0,t:r.t,sol:r.m==='sol'};
      if(r.e==='fin') x.fin=true; else { x.k=Math.max(x.k,+r.k||0); if(r.n) x.n=Math.max(x.n,+r.n||0); } x.last=Math.max(x.last,r.ts); runs.set(key,x); } });
  const open=[...runs.values()].filter(x=>!x.fin&&x.k>=0).sort((a,b)=>b.last-a.last)[0];
  const lastRun=[...runs.values()].sort((a,b)=>b.last-a.last)[0];
  if(open&&lastRun===open&&c.st!=='ok') c.step={k:open.sol?open.k:open.k+1, n:(open.sol?open.n-1:open.n)||null, p:open.p||undefined, since:open.last, t:rkTopic(open)||undefined};
  return c; }

/* таблица: rows — строки lab (уже только своих lid и после привязки); students — [{uid, name, lids, lt, since}] */
function roster(rows,students,opt){ opt=opt||{}; const now=opt.now||Date.now();
  const L2U=new Map(), AT=new Map(); students.forEach(s=>(s.lids||[]).forEach(l=>{ L2U.set(l,s.uid); AT.set(l,+(s.lt&&s.lt[l])||+s.since||0); }));
  const by=new Map(); (rows||[]).forEach(r=>{ if(!r||!L2U.has(r.lid)||r.ts<AT.get(r.lid)||r.ts>now) return; const u=L2U.get(r.lid), w=workOf(r)||'';
    const m=by.get(u)||new Map(); by.set(u,m); const a=m.get(w)||[]; a.push(r); m.set(w,a); });
  const cols=new Set(); const out=students.map(s=>{ const m=by.get(s.uid)||new Map(), works={}; let last=0, hints=0, give=0, stuck=0, stuckW=null;
    for(const [w,rs] of m){ const c=cellOf(rs); last=Math.max(last,c.last); hints+=c.hints; give+=c.give; if(!w) continue; cols.add(w); works[w]=c;
      if(c.st==='work'||c.st==='done'&&c.step){ const d=Math.floor((now-c.last)/DAY);   /* застрял: работа не сверена, давно ни одного действия в ней */ if(d>stuck){ stuck=d; stuckW=w; } } }
    return {uid:s.uid, name:s.name||'Студент', since:s.since||0, works, last, hints, give, stuckDays:stuck, stuckWork:stuckW, idleDays:last?Math.floor((now-last)/DAY):null}; });
  const hs=out.map(x=>x.hints).sort((a,b)=>a-b), med=hs.length?hs[Math.floor((hs.length-1)/2)]:0, many=Math.max(10,2*med);
  out.forEach(x=>{ x.manyHints=x.hints>=many; });
  const ord=w=>w==='rk3'?'3':w==='rk2'?'2':'1'+w;
  return {cols:[...cols].sort((a,b)=>ord(a)<ord(b)?-1:ord(a)>ord(b)?1:0), students:out.sort((a,b)=>String(a.name).localeCompare(String(b.name),'ru')), manyHints:many}; }

/* карточка: лента по шагам (без текстов) и кривая прогресса по дням */
function card(rows,student,opt){ opt=opt||{}; const now=opt.now||Date.now();
  const AT=new Map(); (student.lids||[]).forEach(l=>AT.set(l,+(student.lt&&student.lt[l])||+student.since||0));
  const R=(rows||[]).filter(r=>r&&AT.has(r.lid)&&r.ts>=AT.get(r.lid)&&r.ts<=now).sort((a,b)=>a.ts-b.ts);
  const W=new Map(); R.forEach(r=>{ const w=workOf(r)||''; const a=W.get(w)||[]; a.push(r); W.set(w,a); });
  const works={}; for(const [w,rs] of W) if(w) works[w]=cellOf(rs);
  /* исход ответа Мармелада: первая сверка той же работы в течение суток после ответа */
  const tl=[]; R.forEach((r,i)=>{ if(!TL.has(r.e)) return; const w=workOf(r), x={ts:r.ts, e:r.e, w:w||''};
    const tp=rkTopic(r); if(tp) x.t=tp;
    const sol=r.m==='sol';   /* в пошаговом решении k — уже номер на сайте, n — на один больше */
    if(r.k!=null) x.k=+r.k+((r.e==='stp'||r.e==='stuck')&&!sol?1:0); if(r.n!=null) x.n=+r.n-(sol?1:0); if(r.ok!=null) x.ok=r.ok?1:0; if(r.m) x.m=r.m; if(sol&&r.p) x.p=+r.p; if(r.h!=null) x.h=+r.h;
    if(r.e==='dzs'||r.e==='dzchk'||r.e==='wbs'||r.e==='wbr') x.n=r.n!=null?+r.n:undefined;
    if(r.e==='rk3res'&&r.r!=null) x.r=String(r.r);
    if(r.e==='agint'){ x.i=r.i||'other'; if(r.st) x.st=r.st; x.give=GIVE.has(r.i)?1:0;
      for(let j=i+1;j<R.length&&R[j].ts-r.ts<DAY;j++){ const y=R[j]; if(y.e==='agint'&&workOf(y)===w) break; if(CHECK.has(y.e)&&workOf(y)===w){ x.out=y.ok===1?'ok':'no'; break; } } }
    tl.push(x); });
  /* кривая: по дням от вступления — сколько работ сдано / сверено, событий за день */
  const since=Math.min.apply(null,[now].concat([...AT.values()].filter(Boolean))), D0=Math.floor(since/DAY), D1=Math.floor(now/DAY), from=Math.max(D0,D1-119);
  const st=new Map(), pts=[]; let j=0;
  for(let d=from; d<=D1; d++){ let act=0;
    while(j<R.length&&Math.floor(R[j].ts/DAY)<=d){ const r=R[j++], w=workOf(r); if(Math.floor(r.ts/DAY)===d) act++; if(!w) continue;
      const c=st.get(w)||'work'; let n=c; if(DONE.has(r.e)&&RANK[n]<2) n='done'; if(CHECK.has(r.e)&&r.ok===1) n='ok'; st.set(w,n); }
    const v=[...st.values()]; pts.push({d:new Date(d*DAY).toISOString().slice(0,10), started:v.length, done:v.filter(x=>RANK[x]>=2).length, ok:v.filter(x=>x==='ok').length, act}); }
  const lim=Math.max(20,Math.min(500,opt.limit||300));
  const out=tl.slice(-lim).reverse(), titles={}; out.forEach(x=>{ if(x.t&&!titles[x.t]){ const T=topic(x.t); if(T&&T.t) titles[x.t]=String(T.t); } });
  return {works, timeline:out, curve:pts, titles, events:R.length}; }

module.exports={workOf, cellOf, roster, card, GIVE};
