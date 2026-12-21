/* Панель преподавателя (пилот на кафедре): группа по коду с согласием студента, агрегаты только для чтения, журнал просмотров,
   режим РК (подсказки ИИ выключены на время контрольной). Всё — за флагами; без TEACHER_PANEL маршрутов нет (404, как раньше).
   Флаги (переменные функции):
     TEACHER_PANEL=1 — роль teacher, коды групп, /api/teacher/*, /api/group/*, /api/admin/teacher/*;
     TEACHER_CTRL=1  — (только вместе с TEACHER_PANEL) режим РК: /api/teacher/ctrl и отказ на всех ИИ-маршрутах AI_ROUTES (обёртка в lib/app.js).
   Приватность:
     • студент вступает по коду только с явным согласием (версия текста CONSENT_VER); без записи о согласии в агрегаты не входит;
     • выйти можно в любой момент — запись о членстве удаляется, агрегаты считаются заново только по текущим участникам;
     • преподаватель видит только агрегаты; любая ячейка, где меньше K (5) разных студентов, скрыта — «мало данных»;
     • защита от разностной атаки: срез — только завершённая календарная неделя (пн–вс МСК), произвольного окна нет;
       когорта недели — участники, вступившие до её конца, и только события после привязки lid (вступил позже — прошлые недели не меняются);
       если после первого показа недели из её когорты кто-то вышел, неделя скрыта навсегда («состав группы изменился»);
       число вступивших меньше K показывается как «<5»;
       имён, lid, почты, текстов вопросов и сырых событий в ответах и CSV нет;
     • каждый просмотр панели, выгрузка CSV и включение/выключение режима РК пишутся в журнал (видит админ) — 152-ФЗ, EU AI Act ст. 12.
   Хранение — существующая таблица ag_ix (h, r), новых таблиц и шагов развёртывания нет:
     'tg|ГРУППА'   r '0'      — группа {gid, name, owner, code, createdAt, createdBy, ctrl:{from,to,by,at}|null}
     'tgc|КОД'     r '0'      — код → группа
     'tgt|ПРЕП'    r ГРУППА   — группы преподавателя
     'trole|ID'    r '0'      — роль teacher (выдаёт админ)
     'tgm|ГРУППА'  r ID       — участник с согласием {uid, lids, at, cv}
     'tmu|ID'      r '0'      — группа студента (одна)
     'tlog|ДЕНЬ'   r время|сл — журнал доступа {ts, who, role, gid, what, a}
     'tgs|ГРУППА'  r НЕДЕЛЯ   — размер когорты недели при первом показе {n, at} (без id: только число)
   Источник агрегатов — таблица lab (анонимные события «Решу сам», шаги, окно Мармелада): res/osr/dzt (сверки), stp/fin (шаги),
   agint (класс вопроса к ИИ и стратегия ответа: st=refuse — ИИ не дал готовый ответ). lid студента приходит при вступлении. */
'use strict';
const crypto=require('crypto');
const IX='ag_ix', DAY=864e5, WEEK=7*DAY, WEEKS=8, BACK=17, K=5, CONSENT_VER='2026-12-20', MAX_LIDS=8, CTRL_MAX_MIN=360;
const on=v=>/^(1|on|true|yes)$/i.test(String(v==null?'':v).trim());
function fromEnv(env){ env=env||{}; const panel=on(env.TEACHER_PANEL); return {panel, ctrl:panel&&on(env.TEACHER_CTRL), k:K}; }

/* что видит преподаватель — тот же текст на экране согласия и в API */
const SEES=['карта трудности по темам и шагам: доля верных сверок, среднее число подсказок, на каком шаге бросают',
  'какие классы вопросов задают Мармеладу (без текста вопросов) и как часто просят готовый ответ',
  'динамику группы по неделям',
  'только числа по группе: любая ячейка, где меньше 5 студентов, скрыта'];
const NOT_SEES=['твоё имя, почту, Telegram и любые данные о тебе лично','тексты твоих вопросов и ответы Мармелада','отдельные события и попытки'];
const LEAVE='Выйти из группы можно в любой момент — тогда твои данные перестанут входить в числа группы.';

const day=t=>new Date(Math.max(0,+t||0)).toISOString().slice(0,10).replace(/-/g,'');
const t36=t=>Math.max(0,Math.round(+t||0)).toString(36).padStart(9,'0');
const AB='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode=()=>Array.from(crypto.randomBytes(8),b=>AB[b%AB.length]).join('');
const okCode=s=>typeof s==='string'&&/^[A-Z2-9]{8}$/.test(s);
const okGid=s=>typeof s==='string'&&/^g[a-z0-9]{6,24}$/.test(s);
const okLid=s=>typeof s==='string'&&/^[a-z0-9]{16}$/.test(s);
const cleanName=s=>String(s||'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,60);
const mskHM=t=>new Date(t+3*3600e3).toISOString().slice(11,16);
const mskDate=t=>new Date(t+3*3600e3).toISOString().slice(0,10);
/* понедельник недели (МСК) */
function weekOf(t){ const d=new Date(t+3*3600e3), wd=(d.getUTCDay()+6)%7; return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-wd)).toISOString().slice(0,10); }

/* ── недели: границы фиксированы (понедельник 00:00 МСК), показываются только завершённые ── */
const weekStart=w=>Date.parse(w+'T00:00:00Z')-3*3600e3;
function doneWeeks(now,n){ const out=[]; let s=weekStart(weekOf(now)); for(let i=0;i<n;i++){ s-=WEEK; out.push(weekOf(s)); } return out; }   /* от новой к старой */
const joinT=m=>+(m&&(m.jt||m.at))||0;
const cohortOf=(members,w)=>members.filter(m=>joinT(m)<weekStart(w)+WEEK).length;
const less=(n,k)=>n<k?'<'+k:n;

/* ── агрегаты: чистая функция, без хранилища ──
   rows — строки lab; members — [{uid, lids, lt, jt|at}]; opt {k, now, week, rec}. week — понедельник завершённой недели (иначе последняя завершённая);
   rec — {неделя: размер когорты при первом показе}. Ячейка: {n, v} при n ≥ k, иначе {hidden:true, why:'мало данных'} */
const GIVE=new Set(['give','answer']);
function aggregate(rows,members,opt){ opt=opt||{}; const k=opt.k||K, now=opt.now||Date.now(), rec=opt.rec||{}, avail=doneWeeks(now,BACK);
  const week=avail.indexOf(opt.week)>=0?opt.week:avail[0];
  const L2U=new Map(), AT=new Map(); members.forEach(m=>(m.lids||[]).forEach(l=>{ if(okLid(l)){ L2U.set(l,m.uid); AT.set(l,+(m.lt&&m.lt[l])||joinT(m)); } }));
  const changed=w=>rec[w]!=null&&rec[w]>cohortOf(members,w), CH={hidden:true,why:'состав группы изменился'};
  const inW=(r,w)=>r.ts>=weekStart(w)&&r.ts<weekStart(w)+WEEK;
  const ALL=(rows||[]).filter(r=>r&&L2U.has(r.lid)&&r.ts>=AT.get(r.lid)&&r.ts<weekStart(avail[0])+WEEK).map(r=>Object.assign({},r,{u:L2U.get(r.lid)}));
  const chW=changed(week), R=chW?[]:ALL.filter(r=>inW(r,week));
  const cell=(set,v)=>set.size>=k?{n:set.size,v}:{hidden:true,why:'мало данных'};
  const r2=x=>Math.round(x*100)/100, share=(a,b)=>b?r2(a/b):0;
  const active=new Set(R.map(r=>r.u));
  /* темы: сверки (res, osr, dzt — ok, у res ещё h), шаги (stp/fin с m) */
  const T={}; const tp=t=>T[t]||(T[t]={stu:new Set(),chk:new Set(),ok:0,n:0,hS:new Set(),h:0,hn:0,runs:new Map()});
  R.forEach(r=>{ const t=r.t!=null?String(r.t):''; if(!t) return;
    if(r.e==='res'||r.e==='osr'||r.e==='dzt'){ const x=tp(t); x.stu.add(r.u); x.chk.add(r.u); x.n++; if(r.ok===1) x.ok++;
      if(r.e==='res'&&r.h!=null){ x.hS.add(r.u); x.h+=+r.h||0; x.hn++; } }
    else if((r.e==='stp'||r.e==='fin')&&r.m&&r.sd!=null){ const x=tp(t); x.stu.add(r.u); const key=r.u+'\u0000'+r.sd;
      const run=x.runs.get(key)||{u:r.u,k:-1,n:0,fin:false}; if(r.e==='fin') run.fin=true; else { run.k=Math.max(run.k,+r.k||0); run.n=Math.max(run.n,+r.n||0); } x.runs.set(key,run); } });
  const topics=Object.keys(T).sort().map(t=>{ const x=T[t], runs=[...x.runs.values()], started=new Set(runs.map(r=>r.u)), drops=runs.filter(r=>!r.fin&&r.k>=0);
    const dropU=new Set(drops.map(r=>r.u)), byStep={}; drops.forEach(r=>{ (byStep[r.k]=byStep[r.k]||new Set()).add(r.u); });
    const steps=Object.keys(byStep).map(Number).sort((a,b)=>a-b).map(s=>Object.assign({step:s+1},cell(byStep[s],byStep[s].size)));
    const vis=steps.filter(s=>!s.hidden).sort((a,b)=>b.n-a.n)[0];
    return {topic:t, students:cell(x.stu,x.stu.size),
      correct:cell(x.chk,share(x.ok,x.n)), checks:cell(x.chk,x.n),
      hints:cell(x.hS,x.hn?r2(x.h/x.hn):0),
      dropShare:cell(started,share(runs.filter(r=>!r.fin).length,runs.length)),
      dropStep:vis?{n:vis.n,v:vis.step}:{hidden:true,why:'мало данных'},
      dropSteps:dropU.size>=k?steps:[]}; });
  /* вопросы к ИИ: класс (намерение) по agint; «дай ответ» — give/answer, отклонено — стратегия refuse */
  const Q=R.filter(r=>r.e==='agint'&&r.i), qAll=new Set(Q.map(r=>r.u)), byI={};
  Q.forEach(r=>{ const b=byI[r.i]||(byI[r.i]={u:new Set(),n:0}); b.u.add(r.u); b.n++; });
  const classes=Object.keys(byI).sort((a,b)=>byI[b].n-byI[a].n).map(i=>Object.assign({cls:i},cell(byI[i].u,share(byI[i].n,Q.length)),byI[i].u.size>=k&&qAll.size>=k?{asks:byI[i].n}:{}));
  const G=Q.filter(r=>GIVE.has(r.i)), gU=new Set(G.map(r=>r.u)), ref=G.filter(r=>r.st==='refuse');
  const give={asks:qAll.size>=k?cell(qAll,Q.length):{hidden:true,why:'мало данных'},
    giveShare:qAll.size>=k&&gU.size>=k?{n:gU.size,v:share(G.length,Q.length)}:{hidden:true,why:'мало данных'},
    giveAsks:gU.size>=k?{n:gU.size,v:G.length}:{hidden:true,why:'мало данных'},
    refused:gU.size>=k?{n:gU.size,v:ref.length}:{hidden:true,why:'мало данных'},
    refusedShare:gU.size>=k?{n:gU.size,v:share(ref.length,G.length)}:{hidden:true,why:'мало данных'}};
  /* недели */
  const shown=new Set(avail.slice(0,WEEKS)), W={};
  ALL.forEach(r=>{ const w=weekOf(r.ts); if(!shown.has(w)) return; const x=W[w]||(W[w]={u:new Set(),chk:0,ok:0,q:0}); x.u.add(r.u);
    if(r.e==='res'||r.e==='osr'||r.e==='dzt'){ x.chk++; if(r.ok===1) x.ok++; } if(r.e==='agint') x.q++; });
  const weeks=Object.keys(W).sort().map(w=>{ const x=W[w], vis=x.u.size>=k; if(changed(w)) return {week:w, changed:true, active:CH, checks:CH, correct:CH, aiAsks:CH};
    return {week:w, active:cell(x.u,x.u.size), checks:vis?{n:x.u.size,v:x.chk}:{hidden:true,why:'мало данных'},
      correct:vis?{n:x.u.size,v:share(x.ok,x.chk)}:{hidden:true,why:'мало данных'}, aiAsks:vis?{n:x.u.size,v:x.q}:{hidden:true,why:'мало данных'}}; });
  return {k, week, from:weekStart(week), to:weekStart(week)+WEEK, avail, members:less(members.length,k), cohort:less(cohortOf(members,week),k),
    changed:chW, active:chW?CH:cell(active,active.size), topics, ai:{classes, ...give}, weeks}; }

/* CSV: те же ячейки; скрытая — «мало данных». Только агрегаты: тема/класс/неделя, метрика, значение, студентов в ячейке */
function toCsv(A){ const out=[['раздел','ключ','метрика','значение','студентов']];
  const add=(sec,key,met,c)=>out.push([sec,key,met,c&&!c.hidden?c.v:'мало данных',c&&!c.hidden?c.n:'']);
  add('период',A.week,'неделя (пн–вс МСК)',{v:A.week,n:''}); add('группа','','вступили с согласием',{v:A.members,n:''});
  add('группа','','активных студентов',A.active);
  A.topics.forEach(t=>{ add('тема',t.topic,'студентов',t.students); add('тема',t.topic,'сверок',t.checks); add('тема',t.topic,'доля верных сверок',t.correct);
    add('тема',t.topic,'подсказок в среднем',t.hints); add('тема',t.topic,'доля брошенных решений',t.dropShare); add('тема',t.topic,'чаще бросают на шаге',t.dropStep);
    t.dropSteps.forEach(s=>add('шаг',t.topic+' / шаг '+s.step,'бросили на шаге',s)); });
  A.ai.classes.forEach(c=>add('вопросы ИИ',c.cls,'доля вопросов',c));
  add('вопросы ИИ','всего','вопросов',A.ai.asks); add('вопросы ИИ','дай ответ','доля просьб готового ответа',A.ai.giveShare);
  add('вопросы ИИ','дай ответ','просьб готового ответа',A.ai.giveAsks); add('вопросы ИИ','дай ответ','ИИ отклонил',A.ai.refused); add('вопросы ИИ','дай ответ','доля отклонённых',A.ai.refusedShare);
  A.weeks.forEach(w=>{ add('неделя',w.week,'активных студентов',w.active); add('неделя',w.week,'сверок',w.checks); add('неделя',w.week,'доля верных',w.correct); add('неделя',w.week,'вопросов ИИ',w.aiAsks); });
  const q=v=>{ const s=String(v==null?'':v); return /[",;\n\r]/.test(s)||/^[=+\-@]/.test(s)?'"'+s.replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')+'"':s; };
  return '\ufeff'+out.map(r=>r.map(q).join(';')).join('\r\n')+'\r\n'; }

function register(R,A,D,deps){ const cfg=deps.cfg||{}; if(!cfg.panel) return null;
  const {store,now,fail,body,json,limit}=deps, k=cfg.k||K;
  const get=(h,r)=>Promise.resolve(store.get(IX,{h,r:r||'0'})).catch(()=>null);
  const put=x=>store.put(IX,x), del=(h,r)=>store.del(IX,{h,r:r||'0'}), query=h=>Promise.resolve(store.query(IX,h)).catch(()=>[]);
  const isTeacher=async u=>u.role==='admin'||!!(await get('trole|'+u.id));
  async function audit(S,gid,what,a){ const t=now();
    try{ await put({h:'tlog|'+day(t), r:t36(t)+'|'+crypto.randomBytes(3).toString('hex'), ts:t, who:S.user.id, name:S.user.name||'', role:S.user.role==='admin'?'admin':'teacher', gid:gid||'', what, a:a||{}}); }
    catch(e){ fail(503,'Журнал доступа недоступен — просмотр не открыт. Попробуйте позже.'); } }   /* без записи в журнал данных не показываем */
  async function mkGroup(owner,name,by){ const t=now(); let code=null;
    for(let i=0;i<6&&!code;i++){ const c=newCode(); if(!(await get('tgc|'+c))) code=c; } if(!code) fail(503,'Не удалось выдать код, попробуйте ещё раз.');
    const gid='g'+t.toString(36)+crypto.randomBytes(3).toString('hex');
    const g={h:'tg|'+gid, r:'0', gid, name:cleanName(name)||'Группа', owner, code, createdAt:t, createdBy:by, ctrl:null};
    await put(g); await put({h:'tgc|'+code, r:'0', gid}); await put({h:'tgt|'+owner, r:gid, gid, at:t});
    return g; }
  async function myGroup(S,gid){ if(!okGid(gid)) fail(403,'Это не ваша группа.'); const g=await get('tg|'+gid);
    if(!g||!(g.owner===S.user.id||S.user.role==='admin')) fail(403,'Это не ваша группа.');
    if(!(await isTeacher(S.user))) fail(403,'Только для преподавателя.'); return g; }
  const ltOf=(m,keep,t)=>{ const o={}; keep.forEach(l=>{ o[l]=+(m&&m.lt&&m.lt[l])||(m&&(m.lids||[]).indexOf(l)>=0?joinT(m):t); }); return o; };
  const members=async gid=>(await query('tgm|'+gid)).filter(m=>m&&m.cv===CONSENT_VER&&m.at);
  const ctrlNow=(g,t)=>!!(cfg.ctrl&&g&&g.ctrl&&g.ctrl.from<=t&&t<g.ctrl.to);
  const pubGroup=async(g,t)=>({gid:g.gid, name:g.name, code:g.code, createdAt:g.createdAt, members:less((await members(g.gid)).length,k),
    ctrl:cfg.ctrl?(g.ctrl&&g.ctrl.to>t?{from:g.ctrl.from,to:g.ctrl.to,active:ctrlNow(g,t)}:null):undefined});
  async function leave(uid){ const cur=await get('tmu|'+uid); if(cur){ await del('tgm|'+cur.gid,uid); await del('tmu|'+uid); } return cur; }

  /* ── студент ── */
  A['GET /api/group/preview']=async(req,S)=>{ await limit('grpv',S.user.id,30,600); const code=String((req.query||{}).code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const c=okCode(code)?await get('tgc|'+code):null, g=c&&await get('tg|'+c.gid); if(!g) fail(404,'Код группы не найден. Проверь его у преподавателя.');
    const o=await Promise.resolve(store.get('users',g.owner)).catch(()=>null);
    return json(200,{name:g.name, teacher:(o&&o.name)||'', sees:SEES, notSees:NOT_SEES, leave:LEAVE, cv:CONSENT_VER}); };
  A['POST /api/group/join']=async(req,S)=>{ const b=body(req); await limit('grpj',S.user.id,20,3600);
    if(b.consent!==true||b.cv!==CONSENT_VER) fail(400,'Нужно согласие: отметь, что понял, что видит преподаватель.',{needConsent:true,cv:CONSENT_VER});
    const code=String(b.code||'').toUpperCase().replace(/[^A-Z0-9]/g,''), c=okCode(code)?await get('tgc|'+code):null, g=c&&await get('tg|'+c.gid);
    if(!g) fail(404,'Код группы не найден. Проверь его у преподавателя.');
    const t=now(), prev=await get('tmu|'+S.user.id); if(prev&&prev.gid!==g.gid) await leave(S.user.id);
    const old=prev&&prev.gid===g.gid?await get('tgm|'+g.gid,S.user.id):null, lids=((old&&old.lids)||[]).slice();
    if(okLid(b.lid)&&lids.indexOf(b.lid)<0) lids.push(b.lid);
    const keep=lids.slice(-MAX_LIDS), lt=ltOf(old,keep,t);   /* jt — первое вступление; lt — когда привязан каждый lid: прошлое не дописывается */
    await put({h:'tgm|'+g.gid, r:S.user.id, uid:S.user.id, lids:keep, lt, jt:(old&&joinT(old))||t, at:t, cv:CONSENT_VER});
    await put({h:'tmu|'+S.user.id, r:'0', gid:g.gid, at:t});
    return json(200,{ok:true, group:{name:g.name, since:t}}); };
  A['POST /api/group/lid']=async(req,S)=>{ const b=body(req); await limit('grpl',S.user.id,30,3600); if(!okLid(b.lid)) fail(400,'Нет id.');
    const cur=await get('tmu|'+S.user.id); if(!cur) return json(200,{ok:true,group:null});
    const m=await get('tgm|'+cur.gid,S.user.id); if(!m) return json(200,{ok:true,group:null});
    if((m.lids||[]).indexOf(b.lid)<0){ const keep=(m.lids||[]).concat([b.lid]).slice(-MAX_LIDS); await put(Object.assign({},m,{lids:keep, lt:ltOf(m,keep,now())})); }
    return json(200,{ok:true}); };
  A['GET /api/group/me']=async(req,S)=>{ const cur=await get('tmu|'+S.user.id), g=cur&&await get('tg|'+cur.gid), t=now();
    return json(200,{group:g?{name:g.name, since:cur.at, ctrl:ctrlNow(g,t)?{to:g.ctrl.to}:null}:null, sees:SEES, notSees:NOT_SEES, leave:LEAVE, cv:CONSENT_VER}); };
  A['POST /api/group/leave']=async(req,S)=>{ body(req); const cur=await leave(S.user.id); return json(200,{ok:true,left:!!cur}); };

  /* ── преподаватель ── */
  A['GET /api/teacher/me']=async(req,S)=>{ const t=now(); if(!(await isTeacher(S.user))) return json(200,{teacher:false});
    const own=await query('tgt|'+S.user.id), gs=[]; for(const x of own){ const g=await get('tg|'+x.gid); if(g&&g.owner===S.user.id) gs.push(await pubGroup(g,t)); }
    return json(200,{teacher:true, k, ctrl:!!cfg.ctrl, groups:gs.sort((a,b)=>a.createdAt-b.createdAt)}); };
  A['POST /api/teacher/groups']=async(req,S)=>{ const b=body(req); if(!(await isTeacher(S.user))) fail(403,'Только для преподавателя.');
    await limit('tgrp',S.user.id,20,86400); const g=await mkGroup(S.user.id,b.name,S.user.id); await audit(S,g.gid,'group_create');
    return json(200,{ok:true, group:await pubGroup(g,now())}); };
  const weekQ=q=>{ const w=String((q||{}).week||''); return /^\d{4}-\d{2}-\d{2}$/.test(w)?w:''; };
  /* данные недели: когорта и записи о первом показе (только размер когорты) для выбранной недели и ряда недель */
  async function data(g,want){ const t=now(), ms=await members(g.gid), avail=doneWeeks(t,BACK), w=avail.indexOf(want)>=0?want:avail[0];
    const ws=[...new Set([w].concat(avail.slice(0,WEEKS)))], rec={};
    for(const x of ws){ const r=await get('tgs|'+g.gid,x); if(r&&r.n!=null) rec[x]=+r.n; else await put({h:'tgs|'+g.gid, r:x, n:cohortOf(ms,x), at:t}); }
    const from=Math.min.apply(null,ws.map(weekStart)), lids=new Set(); ms.forEach(m=>(m.lids||[]).forEach(l=>lids.add(l)));
    const rows=lids.size?await store.scan('lab',x=>lids.has(x.lid)&&x.ts>=from):[];
    return aggregate(rows,ms,{k,now:t,week:w,rec}); }
  A['GET /api/teacher/panel']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), week=weekQ(q); await limit('tpan',S.user.id,120,3600);
    await audit(S,g.gid,'panel',{week}); const A0=await data(g,week);
    return json(200,Object.assign({group:{gid:g.gid,name:g.name}},A0)); };
  A['GET /api/teacher/export']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), week=weekQ(q); await limit('tcsv',S.user.id,30,3600);
    await audit(S,g.gid,'csv',{week}); const csv=toCsv(await data(g,week));
    return {statusCode:200, headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="group-'+mskDate(now())+'.csv"','Cache-Control':'no-store'}, body:csv}; };
  if(cfg.ctrl) A['POST /api/teacher/ctrl']=async(req,S)=>{ const b=body(req), g=await myGroup(S,String(b.gid||'')), t=now(); await limit('tctl',S.user.id,30,3600);
    if(b.off===true){ await audit(S,g.gid,'ctrl_off',{was:g.ctrl?{from:g.ctrl.from,to:g.ctrl.to}:null}); await put(Object.assign({},g,{ctrl:null})); return json(200,{ok:true,ctrl:null}); }
    const from=Number.isFinite(+b.from)&&+b.from>0?Math.max(t-60e3,+b.from):t, min=parseInt(b.minutes,10);
    if(!(min>=10&&min<=CTRL_MAX_MIN)) fail(400,'Длительность — от 10 до '+CTRL_MAX_MIN+' минут.');
    if(from>t+14*DAY) fail(400,'Начало — не позже чем через 14 дней.');
    const ctrl={from, to:from+min*60e3, by:S.user.id, at:t};
    await audit(S,g.gid,'ctrl_on',{from:ctrl.from,to:ctrl.to}); await put(Object.assign({},g,{ctrl}));
    return json(200,{ok:true,ctrl:{from:ctrl.from,to:ctrl.to,active:ctrl.from<=t}}); };

  /* ── админ ── */
  D['POST /api/admin/teacher/role']=async(req,S)=>{ const b=body(req), u=await store.get('users',String(b.id||'')); if(!u) fail(404,'Нет участника.');
    if(b.on===false) await del('trole|'+u.id); else await put({h:'trole|'+u.id, r:'0', at:now(), by:S.user.id});
    await audit(S,'','teacher_role',{uid:u.id,on:b.on!==false}); return json(200,{ok:true}); };
  D['POST /api/admin/teacher/groups']=async(req,S)=>{ const b=body(req), u=await store.get('users',String(b.teacher||'')); if(!u) fail(404,'Нет преподавателя.');
    if(!(await isTeacher(u))) fail(409,'Сначала выдайте роль teacher.');
    const g=await mkGroup(u.id,b.name,S.user.id); await audit(S,g.gid,'group_create',{teacher:u.id}); return json(200,{ok:true,group:await pubGroup(g,now())}); };
  D['GET /api/admin/teacher/log']=async req=>{ const q=req.query||{}, d=Math.max(1,Math.min(90,parseInt(q.days,10)||30)), t=now(), out=[];
    for(let i=d-1;i>=0;i--) (await query('tlog|'+day(t-i*DAY))).forEach(x=>out.push({ts:x.ts, who:x.who, name:x.name, role:x.role, gid:x.gid, what:x.what, a:x.a||{}}));
    return json(200,{days:d, log:out.sort((a,b)=>a.ts-b.ts)}); };

  /* режим РК: есть ли запрет подсказок у группы студента сейчас */
  async function blocked(uid){ if(!cfg.ctrl||!uid) return null; const cur=await get('tmu|'+uid); if(!cur) return null;
    const g=await get('tg|'+cur.gid), t=now(); return ctrlNow(g,t)?{to:g.ctrl.to}:null; }
  const ctrlMsg=b=>'Сейчас у твоей группы контрольная: преподаватель на это время выключил подсказки ИИ. Мармелад снова будет рядом после '+mskHM(b.to)+' (МСК). Удачи — ты справишься!';
  return {blocked, ctrlMsg, ctrlOn:!!cfg.ctrl, forget:leave}; }

/* удаление аккаунта: членство в группе (без флага — ничего не найдётся) */
async function forget(store,uid){ try{ const cur=await store.get(IX,{h:'tmu|'+uid,r:'0'}); if(cur){ await store.del(IX,{h:'tgm|'+cur.gid,r:uid}); await store.del(IX,{h:'tmu|'+uid,r:'0'}); } }catch(e){} }

/* ИИ-маршруты, закрытые режимом РК для студента группы в окне контрольной (сверено с реестром маршрутов lib/app.js; тест — teacher.test.js) */
const AI_ROUTES=['POST /api/marmelad','POST /api/rk3/ask','POST /api/mm/ask','POST /api/mm/sheet','POST /api/tutor/chat','POST /api/agent/turn','POST /api/agent/ask','POST /api/eyes'];

module.exports={fromEnv, register, aggregate, toCsv, forget, weekOf, weekStart, doneWeeks, AI_ROUTES, SEES, NOT_SEES, CONSENT_VER, K};
