/* Панель преподавателя (пилот на кафедре): группа по коду с согласием студента, агрегаты только для чтения, журнал просмотров,
   режим РК (подсказки ИИ выключены на время контрольной). Всё — за флагами; без TEACHER_PANEL маршрутов нет (404, как раньше).
   Флаги (переменные функции):
     TEACHER_PANEL=1 — роль teacher, коды групп, /api/teacher/* (с контрольными замерами листа, agent/fp/control), /api/group/*, /api/admin/teacher/*;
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
     • «вспышка» (fp.outbreak в панели, agent/fp/outbreak.js): только тема и два числа по «Моим пробелам»; когорта — вступившие до начала
       текущей недели; кто-то из неё вышел после первого показа — до конца недели скрыто; малый остаток «все минус показанные» не выдаётся;
     • каждый просмотр панели, выгрузка CSV и включение/выключение режима РК пишутся в журнал (видит админ) — 152-ФЗ, EU AI Act ст. 12.
   Хранение — существующая таблица ag_ix (h, r), новых таблиц и шагов развёртывания нет:
     'tg|ГРУППА'   r '0'      — группа {gid, name, owner, code, createdAt, createdBy, ctrl:{from,to,by,at}|null, own — «сначала сам» (нет поля — да)}
     'tgc|КОД'     r '0'      — код → группа
     'tgt|ПРЕП'    r ГРУППА   — группы преподавателя
     'trole|ID'    r '0'      — роль teacher (выдаёт админ)
     'tgm|ГРУППА'  r ID       — участник с согласием {uid, lids, at, cv}
     'tmu|ID'      r '0'      — группа студента (одна)
     'tlog|ДЕНЬ'   r время|сл — журнал доступа {ts, who, role, gid, what, a}
     'tgs|ГРУППА'  r НЕДЕЛЯ   — размер когорты недели при первом показе {n, at} (без id: только число)
     'tgs|ГРУППА'  r fpНЕДЕЛЯ — то же для «вспышки»
     'tgm|…' .nm  — отдельное согласие на поимённый вид {at, v: NAMED_VER}; снял галочку — nm: null, студент сразу пропадает из поимённого вида
     'tmsg|ГРУППА|ID' r время|сл — сообщение студент ↔ преподаватель {ts, from s|t, by, text, ctx (прикреплённая задача и шаг)}
     'tmth|ГРУППА' r ID — нить сообщений {n, ut — непрочитано преподавателем, us — студентом, streak — подряд без ответа, rs/ra/rt — когда прочитано}
     'tann|ГРУППА' r время|сл — объявление преподавателя всей группе {ts, by, text}
   Поимённый вид (named.js): таблица «студент × ДЗ/РК» и карточка студента — только у тех, кто дал отдельное согласие NAMED_VER.
     Защита агрегатов от вычитания поимённых: ячейка видна, только если в ней ≥ K студентов и среди них ≥ K без поимённого согласия
     (или таких нет совсем): иначе «сумма группы минус известные поимённо» выдала бы одного студента.
   Сообщения: студент пишет преподавателю своей группы (из окна Мармелада — с прикреплённой задачей и шагом), преподаватель отвечает
     и пишет объявления всей группе. Лимиты от спама; в режиме РК писать нельзя (вместе с ИИ). Выход из группы и удаление аккаунта удаляют нить.
     Журнал пишет каждый поимённый просмотр (roster, student, inbox, thread) и каждое сообщение (msg_s, msg_t, announce) — без текста.
   Источник агрегатов — таблица lab (анонимные события «Решу сам», шаги, окно Мармелада): res/osr/dzt (сверки), stp/fin (шаги),
   agint (класс вопроса к ИИ и стратегия ответа: st=refuse — ИИ не дал готовый ответ). lid студента приходит при вступлении. */
'use strict';
const crypto=require('crypto');
const NAMED=require('./named'), NM_=require('./names'), CTL=require('../agent/fp/control');
const IX='ag_ix', DAY=864e5, WEEK=7*DAY, WEEKS=8, BACK=17, K=5, CONSENT_VER='2026-12-20', MAX_LIDS=8, CTRL_MAX_MIN=360;
const NAMED_VER='2026-12-21', MSG_MAX=1000, ANN_MAX=2000, MSG_STREAK=5;   /* подряд без ответа преподавателя — не больше MSG_STREAK сообщений */
const on=v=>/^(1|on|true|yes)$/i.test(String(v==null?'':v).trim());
function fromEnv(env){ env=env||{}; const panel=on(env.TEACHER_PANEL); return {panel, ctrl:panel&&on(env.TEACHER_CTRL), k:K}; }

/* что видит преподаватель — тот же текст на экране согласия и в API */
const SEES=['карта трудности по темам и шагам: доля верных сверок, среднее число подсказок, на каком шаге бросают',
  'какие классы вопросов задают Мармеладу (без текста вопросов) и как часто просят готовый ответ',
  'динамику группы по неделям',
  'только числа по группе: любая ячейка, где меньше 5 студентов, скрыта'];
const NOT_SEES=['твоё имя, почту, Telegram и любые данные о тебе лично','тексты твоих вопросов и ответы Мармелада','отдельные события и попытки'];
const LEAVE='Выйти из группы можно в любой момент — тогда твои данные перестанут входить в числа группы.';
/* отдельное согласие на поимённый вид — тот же текст на экране вступления, на странице группы и в API */
const NAMED_SEES=['твоё имя и статус по каждому ДЗ и РК: не начато, в работе, сдано, сверено',
  'на каком шаге ты остановился и когда последний раз занимался',
  'сколько раз ты спрашивал Мармелада и сколько раз просил готовый ответ — только классы вопросов, без текста',
  'ленту твоей работы по шагам и кривую прогресса — с момента вступления в группу'];
const NAMED_NOT=['тексты твоих вопросов Мармеладу и его ответы','почту и Telegram'];
const NAMED_OFF='Галочку можно снять в любой момент на странице группы — ты сразу пропадёшь из поимённого списка и останешься только в общих числах.';
const MSG_NOTE='Если ты сам напишешь преподавателю, он увидит твоё имя, сообщение и прикреплённую задачу — даже без поимённого вида. При выходе из группы переписка удаляется.';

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
function aggregate(rows,members,opt){ opt=opt||{}; const k=opt.k||K, now=opt.now||Date.now(), rec=opt.rec||{}, avail=doneWeeks(now,BACK), NM=opt.named||new Set();
  /* видно, если ≥ k студентов и среди них ≥ k без поимённого согласия (или ни одного): поимённые известны преподавателю, их вычитание не должно выдать остальных */
  const enough=set=>{ if(set.size<k) return false; let un=0; for(const u of set) if(!NM.has(u)) un++; return un===0||un>=k; };
  const week=avail.indexOf(opt.week)>=0?opt.week:avail[0];
  const L2U=new Map(), AT=new Map(); members.forEach(m=>(m.lids||[]).forEach(l=>{ if(okLid(l)){ L2U.set(l,m.uid); AT.set(l,+(m.lt&&m.lt[l])||joinT(m)); } }));
  const changed=w=>rec[w]!=null&&rec[w]>cohortOf(members,w), CH={hidden:true,why:'состав группы изменился'};
  const inW=(r,w)=>r.ts>=weekStart(w)&&r.ts<weekStart(w)+WEEK;
  const ALL=(rows||[]).filter(r=>r&&L2U.has(r.lid)&&r.ts>=AT.get(r.lid)&&r.ts<weekStart(avail[0])+WEEK).map(r=>Object.assign({},r,{u:L2U.get(r.lid)}));
  const topicOf=r=>r.t!=null?NM_.keyOf(String(r.t)):'';
  const chW=changed(week), R=chW?[]:ALL.filter(r=>inW(r,week));
  const cell=(set,v)=>enough(set)?{n:set.size,v}:{hidden:true,why:'мало данных'};
  const r2=x=>Math.round(x*100)/100, share=(a,b)=>b?r2(a/b):0;
  const active=new Set(R.map(r=>r.u));
  /* темы: сверки (res, osr, dzt — ok, у res ещё h), шаги (stp/fin с m) */
  const T={}; const tp=t=>T[t]||(T[t]={stu:new Set(),chk:new Set(),ok:0,n:0,hS:new Set(),h:0,hn:0,runs:new Map()});
  R.forEach(r=>{ const t=topicOf(r); if(!t) return;
    if(r.e==='res'||r.e==='osr'||r.e==='dzt'){ const x=tp(t); x.stu.add(r.u); x.chk.add(r.u); x.n++; if(r.ok===1) x.ok++;
      if(r.e==='res'&&r.h!=null){ x.hS.add(r.u); x.h+=+r.h||0; x.hn++; } }
    else if((r.e==='stp'||r.e==='fin')&&r.m&&r.sd!=null){ const x=tp(t); x.stu.add(r.u); const p=r.m==='sol'?+r.p||0:0, key=r.u+'\u0000'+r.sd+'\u0000'+p;   /* часть задания — отдельный разбор */
      const run=x.runs.get(key)||{u:r.u,k:-1,n:0,p,fin:false}; if(r.e==='fin') run.fin=true; else { run.k=Math.max(run.k,+r.k||0); run.n=Math.max(run.n,+r.n||0); } x.runs.set(key,run); } });
  const topics=Object.keys(T).sort().map(t=>{ const x=T[t], runs=[...x.runs.values()], started=new Set(runs.map(r=>r.u)), drops=runs.filter(r=>!r.fin&&r.k>=0);
    const dropU=new Set(drops.map(r=>r.u)), byStep={}; drops.forEach(r=>{ const id=r.p*100+r.k; (byStep[id]=byStep[id]||new Set()).add(r.u); });
    /* номер шага — как на сайте: в пошаговом решении (раздел:задача) он уже такой, в остальных счёт с нуля; скрытые шаги не перечисляются */
    const no=s=>NM_.isSol(t)?s%100:s+1, pt=s=>NM_.isSol(t)&&s>=100?{p:Math.floor(s/100), part:NM_.part(t,Math.floor(s/100))}:{p:0,part:''};
    const steps=Object.keys(byStep).map(Number).sort((a,b)=>a-b).filter(s=>enough(byStep[s])).map(s=>Object.assign({step:no(s)},pt(s),cell(byStep[s],byStep[s].size)));
    const vis=steps.slice().sort((a,b)=>b.n-a.n)[0];
    return {topic:t, title:NM_.topic(t).title, students:cell(x.stu,x.stu.size),
      correct:cell(x.chk,share(x.ok,x.n)), checks:cell(x.chk,x.n),
      hints:cell(x.hS,x.hn?r2(x.h/x.hn):0),
      dropShare:cell(started,share(runs.filter(r=>!r.fin).length,runs.length)),
      dropStep:vis?{n:vis.n,v:vis.step,p:vis.p,part:vis.part}:{hidden:true,why:'мало данных'},
      dropSteps:enough(dropU)?steps:[]}; });
  /* вопросы к ИИ: класс (намерение) по agint; «дай ответ» — give/answer, отклонено — стратегия refuse */
  const Q=R.filter(r=>r.e==='agint'&&r.i), qAll=new Set(Q.map(r=>r.u)), byI={};
  Q.forEach(r=>{ const b=byI[r.i]||(byI[r.i]={u:new Set(),n:0}); b.u.add(r.u); b.n++; });
  const G=Q.filter(r=>GIVE.has(r.i)), gU=new Set(G.map(r=>r.u)), ref=G.filter(r=>r.st==='refuse');
  /* порог — для каждого набора студентов, о котором говорит ответ */
  const safe=set=>!set.size||enough(set), rest=list=>new Set([].concat(...list.map(i=>[...byI[i].u])));
  const gOk=enough(gU)&&(!enough(qAll)||safe(new Set(Q.filter(r=>!GIVE.has(r.i)).map(r=>r.u))));
  const open=i=>enough(qAll)&&enough(byI[i].u), partial=!safe(rest(Object.keys(byI).filter(i=>!open(i))));
  const none={hidden:true,why:'мало данных'};
  const classes=Object.keys(byI).sort((a,b)=>byI[b].n-byI[a].n).map(i=>Object.assign({cls:i},
    !open(i)?none:partial?{n:byI[i].u.size}:{n:byI[i].u.size,v:share(byI[i].n,Q.length),asks:byI[i].n}));
  const give={asks:enough(qAll)?cell(qAll,Q.length):none,
    giveShare:enough(qAll)&&gOk?{n:gU.size,v:share(G.length,Q.length)}:none,
    giveAsks:gOk?{n:gU.size,v:G.length}:none,
    refused:gOk?{n:gU.size,v:ref.length}:none,
    refusedShare:gOk?{n:gU.size,v:share(ref.length,G.length)}:none};
  /* недели. Сверки и доля верных за неделю — по темам, открытым в этой неделе; вопросы — когда порог проходят спрашивавшие */
  const shown=new Set(avail.slice(0,WEEKS)), W={};
  ALL.forEach(r=>{ const w=weekOf(r.ts); if(!shown.has(w)) return; const x=W[w]||(W[w]={u:new Set(),T:{},chk:new Set(),qU:new Set(),q:0}); x.u.add(r.u);
    if(r.e==='res'||r.e==='osr'||r.e==='dzt'){ x.chk.add(r.u); const t=topicOf(r); if(t){ const y=x.T[t]||(x.T[t]={u:new Set(),n:0,ok:0}); y.u.add(r.u); y.n++; if(r.ok===1) y.ok++; } }
    if(r.e==='agint'){ x.q++; x.qU.add(r.u); } });
  const weeks=Object.keys(W).sort().map(w=>{ const x=W[w], vis=enough(x.u); if(changed(w)) return {week:w, changed:true, active:CH, checks:CH, correct:CH, aiAsks:CH};
    const open=Object.values(x.T).filter(y=>enough(y.u)), n=open.reduce((a,y)=>a+y.n,0), ok=open.reduce((a,y)=>a+y.ok,0), chk=vis&&(open.length>0||!x.chk.size), q=vis&&safe(x.qU);
    return {week:w, active:cell(x.u,x.u.size), checks:chk?{n:x.u.size,v:n}:none, correct:chk?{n:x.u.size,v:share(ok,n)}:none, aiAsks:q?{n:x.u.size,v:x.q}:none}; });
  return {k, week, from:weekStart(week), to:weekStart(week)+WEEK, avail, members:less(members.length,k), cohort:less(cohortOf(members,week),k),
    changed:chW, active:chW?CH:cell(active,active.size), topics, seminar:NM_.seminar(topics), ai:{classes, ...give}, weeks}; }

/* CSV: те же ячейки; скрытая — «мало данных». Только агрегаты: тема/класс/неделя, метрика, значение, студентов в ячейке */
function toCsv(A){ const out=[['раздел','ключ','метрика','значение','студентов']];
  const add=(sec,key,met,c)=>out.push([sec,key,met,c&&!c.hidden?(c.v==null?'доля скрыта':c.v):'мало данных',c&&!c.hidden?c.n:'']);
  add('период',A.week,'неделя (пн–вс МСК)',{v:A.week,n:''}); add('группа','','вступили с согласием',{v:A.members,n:''});
  add('группа','','активных студентов',A.active);
  A.topics.forEach(t=>{ const name=t.title||t.topic; add('тема',name,'студентов',t.students); add('тема',name,'сверок',t.checks); add('тема',name,'доля верных сверок',t.correct);
    add('тема',name,'подсказок в среднем',t.hints); add('тема',name,'доля брошенных решений',t.dropShare); add('тема',name,'чаще бросают на шаге',t.dropStep);
    t.dropSteps.forEach(s=>add('шаг',name+(s.part?' / '+s.part:'')+' / шаг '+s.step,'бросили на шаге',s)); });
  A.ai.classes.forEach(c=>add('вопросы ИИ',c.cls,'доля вопросов',c));
  add('вопросы ИИ','всего','вопросов',A.ai.asks); add('вопросы ИИ','дай ответ','доля просьб готового ответа',A.ai.giveShare);
  add('вопросы ИИ','дай ответ','просьб готового ответа',A.ai.giveAsks); add('вопросы ИИ','дай ответ','ИИ отклонил',A.ai.refused); add('вопросы ИИ','дай ответ','доля отклонённых',A.ai.refusedShare);
  A.weeks.forEach(w=>{ add('неделя',w.week,'активных студентов',w.active); add('неделя',w.week,'сверок',w.checks); add('неделя',w.week,'доля верных',w.correct); add('неделя',w.week,'вопросов ИИ',w.aiAsks); });
  const q=v=>{ const s=String(v==null?'':v); return /[",;\n\r]/.test(s)||/^[=+\-@]/.test(s)?'"'+s.replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')+'"':s; };
  return '\ufeff'+out.map(r=>r.map(q).join(';')).join('\r\n')+'\r\n'; }

/* поимённое согласие, тексты и очистка сообщений */
const named=m=>!!(m&&m.nm&&m.nm.v===NAMED_VER&&m.nm.at);
const namedTexts=()=>({namedSees:NAMED_SEES, namedNot:NAMED_NOT, namedOff:NAMED_OFF, nv:NAMED_VER, msgNote:MSG_NOTE});
const cleanText=(s,max)=>String(s==null?'':s).replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim().slice(0,max);
/* прикреплённая задача из окна Мармелада: только известные поля */
function cleanCtx(c){ if(!c||typeof c!=='object') return null; const o={}, int=(v,a,b)=>{ const n=parseInt(v,10); return n>=a&&n<=b?n:null; };
  if(/^(dz|rk3|rk2|ticket|topic|rk2x|site)$/.test(c.kind)) o.kind=c.kind;
  const ti=String(c.title==null?'':c.title).replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,80); if(ti) o.title=ti;
  if(/^(ng|ig)\d$/.test(c.dz)) o.dz=c.dz; if(/^[a-z0-9]{2,12}$/.test(c.topic)) o.topic=c.topic;
  const n=int(c.n,1,99), st=int(c.step,1,60), of=int(c.of,1,60); if(n) o.n=n; if(st) o.step=st; if(of) o.of=of;
  if(typeof c.page==='string'&&/^#\/[A-Za-z0-9_\/.:-]{0,100}$/.test(c.page)) o.page=c.page;
  return Object.keys(o).length?o:null; }
async function dropThread(store,gid,uid){ const h='tmsg|'+gid+'|'+uid;
  for(const x of await Promise.resolve(store.query(IX,h)).catch(()=>[])) await store.del(IX,{h,r:x.r}); await store.del(IX,{h:'tmth|'+gid,r:uid}); }

function register(R,A,D,deps){ const cfg=deps.cfg||{}; if(!cfg.panel) return null;
  const {store,now,fail,body,json,limit}=deps, k=cfg.k||K;
  const get=(h,r)=>Promise.resolve(store.get(IX,{h,r:r||'0'})).catch(()=>null);
  const put=x=>store.put(IX,x), del=(h,r)=>store.del(IX,{h,r:r||'0'}), query=h=>Promise.resolve(store.query(IX,h)).catch(()=>[]);
  const isTeacher=async u=>u.role==='admin'||!!(await get('trole|'+u.id));
  async function audit(S,gid,what,a,role){ const t=now(); role=role||(S.user.role==='admin'?'admin':'teacher');
    try{ await put({h:'tlog|'+day(t), r:t36(t)+'|'+crypto.randomBytes(3).toString('hex'), ts:t, who:S.user.id, name:role==='student'?'':S.user.name||'', role, gid:gid||'', what, a:a||{}}); }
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
  const pubGroup=async(g,t)=>({gid:g.gid, name:g.name, code:g.code, createdAt:g.createdAt, members:less((await members(g.gid)).length,k), own:g.own!==false,
    ctrl:cfg.ctrl?(g.ctrl&&g.ctrl.to>t?{from:g.ctrl.from,to:g.ctrl.to,active:ctrlNow(g,t)}:null):undefined});
  async function leave(uid){ const cur=await get('tmu|'+uid); if(cur){ await dropThread(store,cur.gid,uid); await del('tgm|'+cur.gid,uid); await del('tmu|'+uid); } return cur; }

  /* ── студент ── */
  A['GET /api/group/preview']=async(req,S)=>{ await limit('grpv',S.user.id,30,600); const code=String((req.query||{}).code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const c=okCode(code)?await get('tgc|'+code):null, g=c&&await get('tg|'+c.gid); if(!g) fail(404,'Код группы не найден. Проверь его у преподавателя.');
    const o=await Promise.resolve(store.get('users',g.owner)).catch(()=>null);
    return json(200,{name:g.name, teacher:(o&&o.name)||'', sees:SEES, notSees:NOT_SEES, leave:LEAVE, cv:CONSENT_VER, ...namedTexts()}); };
  A['POST /api/group/join']=async(req,S)=>{ const b=body(req); await limit('grpj',S.user.id,20,3600);
    if(b.consent!==true||b.cv!==CONSENT_VER) fail(400,'Нужно согласие: отметь, что понял, что видит преподаватель.',{needConsent:true,cv:CONSENT_VER});
    const code=String(b.code||'').toUpperCase().replace(/[^A-Z0-9]/g,''), c=okCode(code)?await get('tgc|'+code):null, g=c&&await get('tg|'+c.gid);
    if(!g) fail(404,'Код группы не найден. Проверь его у преподавателя.');
    if(b.named===true&&b.nv!==NAMED_VER) fail(400,'Обнови страницу: изменился текст согласия на поимённый вид.',{needNamed:true,nv:NAMED_VER});
    const t=now(), prev=await get('tmu|'+S.user.id); if(prev&&prev.gid!==g.gid) await leave(S.user.id);
    const old=prev&&prev.gid===g.gid?await get('tgm|'+g.gid,S.user.id):null, lids=((old&&old.lids)||[]).slice();
    if(okLid(b.lid)&&lids.indexOf(b.lid)<0) lids.push(b.lid);
    const keep=lids.slice(-MAX_LIDS), lt=ltOf(old,keep,t);   /* jt — первое вступление; lt — когда привязан каждый lid: прошлое не дописывается */
    const nm=b.named===true?{at:t,v:NAMED_VER}:null;   /* отдельная галочка: каждое вступление ставит её состояние заново */
    if(named(old)!==!!nm) await audit(S,g.gid,nm?'named_on':'named_off',{},'student');
    await put({h:'tgm|'+g.gid, r:S.user.id, uid:S.user.id, lids:keep, lt, jt:(old&&joinT(old))||t, at:t, cv:CONSENT_VER, nm});
    await put({h:'tmu|'+S.user.id, r:'0', gid:g.gid, at:t});
    return json(200,{ok:true, group:{name:g.name, since:t}, named:!!nm}); };
  A['POST /api/group/lid']=async(req,S)=>{ const b=body(req); await limit('grpl',S.user.id,30,3600); if(!okLid(b.lid)) fail(400,'Нет id.');
    const cur=await get('tmu|'+S.user.id); if(!cur) return json(200,{ok:true,group:null});
    const m=await get('tgm|'+cur.gid,S.user.id); if(!m) return json(200,{ok:true,group:null});
    if((m.lids||[]).indexOf(b.lid)<0){ const keep=(m.lids||[]).concat([b.lid]).slice(-MAX_LIDS); await put(Object.assign({},m,{lids:keep, lt:ltOf(m,keep,now())})); }
    return json(200,{ok:true}); };
  A['GET /api/group/me']=async(req,S)=>{ const cur=await get('tmu|'+S.user.id), g=cur&&await get('tg|'+cur.gid), t=now();
    const m=g&&await get('tgm|'+g.gid,S.user.id), un=m?await unreadS(g.gid,S.user.id,joinT(m)):0;
    return json(200,{group:g&&m?{name:g.name, since:cur.at, ctrl:ctrlNow(g,t)?{to:g.ctrl.to}:null, named:named(m)?{at:m.nm.at}:null, unread:un}:null,
      sees:SEES, notSees:NOT_SEES, leave:LEAVE, cv:CONSENT_VER, ...namedTexts()}); };
  A['POST /api/group/leave']=async(req,S)=>{ body(req); const cur=await leave(S.user.id); return json(200,{ok:true,left:!!cur}); };

  /* ── преподаватель ── */
  A['GET /api/teacher/me']=async(req,S)=>{ const t=now(); if(!(await isTeacher(S.user))) return json(200,{teacher:false});
    const own=await query('tgt|'+S.user.id), gs=[]; for(const x of own){ const g=await get('tg|'+x.gid); if(g&&g.owner===S.user.id) gs.push(Object.assign(await pubGroup(g,t),{unread:await unreadT(g.gid), named:(await members(g.gid)).filter(named).length})); }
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
    const A=aggregate(rows,ms,{k,now:t,week:w,rec,named:new Set(ms.filter(named).map(m=>m.uid))});
    /* «Учит ли Мармелад» (agent/effect, ночной проход): блок недели ≤ выбранной, только агрегаты; ячейки < K и вычитание поимённых скрыты при расчёте */
    try{ const eff=await require('../agent/effect/night').groupBlock(store,g.gid,ms,avail.slice(avail.indexOf(w))); if(eff) A.effect=eff; }catch(e){}
    return A; }
  /* «вспышка»: тема, ставшая пробелом у многих. Строка пробелов не прочиталась — исключение: блока нет, а не «вспышки нет» */
  async function fpBlock(g,t){ const w=weekOf(t), ms=(await members(g.gid)).filter(m=>joinT(m)<weekStart(w)), rec=await get('tgs|'+g.gid,'fp'+w);
    if(rec&&ms.length<rec.n) return {state:'changed', outbreak:null};
    if(!rec) await put({h:'tgs|'+g.gid, r:'fp'+w, n:ms.length, at:t});
    const ss=await Promise.all(ms.map(async m=>({row:await store.get(IX,{h:'fp|'+m.uid,r:'0'}), jt:joinT(m), named:named(m)})));
    return require('../agent/fp/outbreak').assess(ss,t,{k, seed:parseInt(crypto.createHash('sha256').update(g.gid+w).digest('hex').slice(0,6),16)}); }
  A['GET /api/teacher/panel']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), week=weekQ(q); await limit('tpan',S.user.id,120,3600);
    await audit(S,g.gid,'panel',{week}); const A0=await data(g,week);
    try{ A0.fp=await fpBlock(g,now()); }catch(e){}
    return json(200,Object.assign({group:{gid:g.gid,name:g.name}},A0)); };
  A['GET /api/teacher/export']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), week=weekQ(q); await limit('tcsv',S.user.id,30,3600);
    await audit(S,g.gid,'csv',{week}); const csv=toCsv(await data(g,week));
    return {statusCode:200, headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="group-'+mskDate(now())+'.csv"','Cache-Control':'no-store'}, body:csv}; };
  A['POST /api/teacher/own']=async(req,S)=>{ const b=body(req), g=await myGroup(S,String(b.gid||'')); await limit('town',S.user.id,30,3600);
    if(typeof b.on!=='boolean') fail(400,'Нужно on: true или false.'); await audit(S,g.gid,b.on?'own_on':'own_off'); const cur=await get('tg|'+g.gid); await put(Object.assign({},cur||g,{own:b.on}));
    return json(200,{ok:true,own:b.on}); };
  if(cfg.ctrl) A['POST /api/teacher/ctrl']=async(req,S)=>{ const b=body(req), g=await myGroup(S,String(b.gid||'')), t=now(); await limit('tctl',S.user.id,30,3600);
    if(b.off===true){ await audit(S,g.gid,'ctrl_off',{was:g.ctrl?{from:g.ctrl.from,to:g.ctrl.to}:null}); await put(Object.assign({},g,{ctrl:null})); return json(200,{ok:true,ctrl:null}); }
    const from=Number.isFinite(+b.from)&&+b.from>0?Math.max(t-60e3,+b.from):t, min=parseInt(b.minutes,10);
    if(!(min>=10&&min<=CTRL_MAX_MIN)) fail(400,'Длительность — от 10 до '+CTRL_MAX_MIN+' минут.');
    if(from>t+14*DAY) fail(400,'Начало — не позже чем через 14 дней.');
    const ctrl={from, to:from+min*60e3, by:S.user.id, at:t};
    await audit(S,g.gid,'ctrl_on',{from:ctrl.from,to:ctrl.to}); await put(Object.assign({},g,{ctrl}));
    return json(200,{ok:true,ctrl:{from:ctrl.from,to:ctrl.to,active:ctrl.from<=t}}); };

  /* контрольные замеры листа (agent/fp/control): это верные числа ответов — только преподавателю, каждый просмотр в журнале */
  A['GET /api/teacher/control']=async(req,S)=>{ const q=req.query||{}; if(!(await isTeacher(S.user))) fail(403,'Только для преподавателя.');
    await limit('tmea',S.user.id,120,3600); const dz=String(q.dz||''); if(CTL.DZ.indexOf(dz)<0) fail(400,'Для этого ДЗ контрольных замеров нет.');
    const int=(v,d)=>{ const n=parseInt(v,10); return Number.isFinite(n)?Math.max(1,Math.min(CTL.N,n)):d; }, from=int(q.from,1), to=Math.max(from,int(q.to,CTL.N));
    await audit(S,'','control',{dz,from,to});
    let quality=null; try{ quality=require('../agent/fp/shopper').brief(await store.get('ag_cfg','fpq|last')); }catch(e){}   /* ночная самопроверка сайта */
    return json(200,{dz,from,to,quality,rows:CTL.sheet(dz,Array.from({length:to-from+1},(_,i)=>from+i))}); };

  /* ── поимённый вид (только студенты с отдельным согласием NAMED_VER) ── */
  A['POST /api/group/named']=async(req,S)=>{ const b=body(req); await limit('grpn',S.user.id,30,3600);
    const cur=await get('tmu|'+S.user.id), m=cur&&await get('tgm|'+cur.gid,S.user.id); if(!m) fail(404,'Ты не в группе.');
    const on=b.on===true; if(on&&b.nv!==NAMED_VER) fail(400,'Обнови страницу: изменился текст согласия на поимённый вид.',{needNamed:true,nv:NAMED_VER});
    const nm=on?(named(m)?m.nm:{at:now(),v:NAMED_VER}):null;
    if(named(m)!==on) await audit(S,cur.gid,on?'named_on':'named_off',{},'student');
    await put(Object.assign({},m,{nm})); return json(200,{ok:true, named:nm?{at:nm.at}:null}); };
  async function namedOf(g,uid){ const ms=(await members(g.gid)).filter(m=>named(m)&&(!uid||m.uid===uid)), out=[];
    for(const m of ms){ const u=await Promise.resolve(store.get('users',m.uid)).catch(()=>null); if(!u) continue;
      out.push({uid:m.uid, name:u.name||'Студент', lids:(m.lids||[]).filter(okLid), lt:m.lt||{}, since:joinT(m), namedAt:m.nm.at}); }
    return out; }
  async function labOf(ss){ const lids=new Set(); ss.forEach(s=>s.lids.forEach(l=>lids.add(l))); if(!lids.size) return [];
    const from=Math.min.apply(null,ss.map(s=>s.since||0)); return store.scan('lab',x=>lids.has(x.lid)&&x.ts>=from); }
  A['GET /api/teacher/roster']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')); await limit('tros',S.user.id,120,3600);
    const ss=await namedOf(g); await audit(S,g.gid,'roster',{n:ss.length, uids:ss.map(s=>s.uid).slice(0,300)});
    const t=now(), Rr=NAMED.roster(await labOf(ss),ss,{now:t}), all=(await members(g.gid)).length;
    return json(200,{group:{gid:g.gid,name:g.name}, now:t, cols:Rr.cols, students:Rr.students, manyHints:Rr.manyHints, named:ss.length, others:less(all-ss.length,k)}); };
  A['GET /api/teacher/student']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), uid=String(q.uid||'').slice(0,64); await limit('tstu',S.user.id,300,3600);
    const s=uid?(await namedOf(g,uid))[0]:null; if(!s) fail(403,'Студент не в группе или не давал согласия на поимённый вид.');
    await audit(S,g.gid,'student',{uid}); const t=now(), C=NAMED.card(await labOf([s]),s,{now:t});
    return json(200,{group:{gid:g.gid,name:g.name}, now:t, student:{uid:s.uid,name:s.name,since:s.since,namedAt:s.namedAt}, ...C}); };

  /* ── сообщения студент ↔ преподаватель и объявления ── */
  const thKey=(gid,uid)=>'tmsg|'+gid+'|'+uid;
  const thOf=async(gid,uid)=>(await get('tmth|'+gid,uid))||{h:'tmth|'+gid, r:uid, uid, n:0, ut:0, us:0, streak:0, lastS:0, lastT:0, last:0, rs:0, ra:0, rt:0};
  const pubMsg=x=>({id:x.r, ts:x.ts, from:x.from, text:x.text, ctx:x.ctx||null});
  const msgsOf=async(gid,uid)=>(await query(thKey(gid,uid))).sort((a,b)=>a.ts-b.ts).slice(-200);
  const annOf=async gid=>(await query('tann|'+gid)).sort((a,b)=>a.ts-b.ts).slice(-50);
  const annNew=(a,th,since)=>a.ts>=(+since||0)&&a.ts>(+(th&&th.ra)||0);   /* объявление новое: после вступления и после последнего прочтения */
  async function unreadS(gid,uid,since){ const th=await get('tmth|'+gid,uid);
    return (+(th&&th.us)||0)+(await annOf(gid)).filter(a=>annNew(a,th,since)).length; }
  async function unreadT(gid){ return (await query('tmth|'+gid)).reduce((a,x)=>a+(+x.ut||0),0); }
  async function addMsg(gid,uid,from,by,text,ctx){ const t=now(), m={h:thKey(gid,uid), r:t36(t)+'|'+crypto.randomBytes(3).toString('hex'), ts:t, from, by, text};
    if(ctx) m.ctx=ctx; await put(m); const th=await thOf(gid,uid); th.n++; th.last=t;
    if(from==='s'){ th.lastS=t; th.ut++; th.streak++; } else { th.lastT=t; th.us++; th.streak=0; } await put(th); return m; }
  async function stuMember(S){ const cur=await get('tmu|'+S.user.id), g=cur&&await get('tg|'+cur.gid), m=g&&await get('tgm|'+g.gid,S.user.id);
    if(!m||m.cv!==CONSENT_VER) fail(404,'Ты не в группе преподавателя.'); return {g,m}; }
  const ctrlMsgS=b=>'Сейчас у твоей группы контрольная: на это время выключены подсказки ИИ и сообщения преподавателю. Написать можно будет после '+mskHM(b.to)+' (МСК).';
  A['GET /api/group/msgs']=async(req,S)=>{ const {g,m}=await stuMember(S), t=now(), th=await thOf(g.gid,S.user.id), since=joinT(m);
    const o=await Promise.resolve(store.get('users',g.owner)).catch(()=>null), ann=(await annOf(g.gid)).filter(a=>a.ts>=since-30*DAY);
    const out={group:{name:g.name, teacher:(o&&o.name)||''}, msgs:(await msgsOf(g.gid,S.user.id)).map(pubMsg), ann:ann.map(a=>({id:a.r, ts:a.ts, text:a.text, unread:annNew(a,th,since)})),
      ctrl:ctrlNow(g,t)?{to:g.ctrl.to}:null, left:Math.max(0,MSG_STREAK-(th.streak||0)), max:MSG_MAX, note:MSG_NOTE};
    if(th.us||!th.ra||ann.some(a=>a.ts>(th.ra||0))||th.rs<th.lastT){ th.us=0; th.rs=t; th.ra=t; await put(th); }
    return json(200,out); };
  A['POST /api/group/msg']=async(req,S)=>{ const b=body(req), {g}=await stuMember(S), t=now();
    if(ctrlNow(g,t)) return json(403,{error:ctrlMsgS(g.ctrl),ctrl:true,until:g.ctrl.to});   /* режим РК: вместе с ИИ */
    const text=cleanText(b.text,MSG_MAX); if(!text) fail(400,'Напиши сообщение.');
    await limit('tmsg',S.user.id,5,600); await limit('tmsgd',S.user.id,30,86400);
    const th=await thOf(g.gid,S.user.id); if((th.streak||0)>=MSG_STREAK) fail(429,'Подожди ответа преподавателя: подряд можно отправить не больше '+MSG_STREAK+' сообщений.',{streak:true});
    const ctx=cleanCtx(b.ctx); await audit(S,g.gid,'msg_s',{uid:S.user.id,len:text.length,ctx:ctx?ctx.kind||'':''},'student');
    const m=await addMsg(g.gid,S.user.id,'s',S.user.id,text,ctx); return json(200,{ok:true, msg:pubMsg(m), left:Math.max(0,MSG_STREAK-th.streak-1)}); };
  /* преподаватель пишет только участнику своей группы, который дал поимённое согласие или сам написал */
  async function canTalk(g,uid){ const m=/^[\w-]{1,64}$/.test(uid)?await get('tgm|'+g.gid,uid):null; if(!m||m.cv!==CONSENT_VER) fail(403,'Студент не в этой группе.');
    const th=await get('tmth|'+g.gid,uid); if(!named(m)&&!(th&&th.lastS)) fail(403,'Студент не давал согласия на поимённый вид и сам не писал.'); return {m,th}; }
  A['GET /api/teacher/inbox']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')); await limit('tinb',S.user.id,240,3600);
    const ths=(await query('tmth|'+g.gid)).filter(x=>x.n>0), ms=new Map((await members(g.gid)).map(m=>[m.uid,m])), out=[];
    for(const x of ths){ const m=ms.get(x.uid); if(!m) continue; const u=await Promise.resolve(store.get('users',x.uid)).catch(()=>null);
      out.push({uid:x.uid, name:(u&&u.name)||'Студент', last:x.last, lastFrom:x.lastS>=x.lastT?'s':'t', unread:+x.ut||0, n:x.n, named:named(m)}); }
    await audit(S,g.gid,'inbox',{n:out.length});
    return json(200,{group:{gid:g.gid,name:g.name}, threads:out.sort((a,b)=>b.last-a.last), ann:(await annOf(g.gid)).map(a=>({id:a.r, ts:a.ts, text:a.text})).reverse()}); };
  A['GET /api/teacher/thread']=async(req,S)=>{ const q=req.query||{}, g=await myGroup(S,String(q.gid||'')), uid=String(q.uid||''); await limit('tthr',S.user.id,600,3600);
    const {m}=await canTalk(g,uid); await audit(S,g.gid,'thread',{uid});
    const u=await Promise.resolve(store.get('users',uid)).catch(()=>null), th=await thOf(g.gid,uid), msgs=(await msgsOf(g.gid,uid)).map(pubMsg);
    if(th.n&&(th.ut||th.rt<th.lastS)){ th.ut=0; th.rt=now(); await put(th); }
    return json(200,{student:{uid, name:(u&&u.name)||'Студент', named:named(m)}, msgs}); };
  A['POST /api/teacher/msg']=async(req,S)=>{ const b=body(req), g=await myGroup(S,String(b.gid||'')), uid=String(b.uid||''); await canTalk(g,uid);
    const text=cleanText(b.text,MSG_MAX); if(!text) fail(400,'Напишите сообщение.'); await limit('tmsgt',S.user.id,300,86400);
    await audit(S,g.gid,'msg_t',{uid,len:text.length}); const m=await addMsg(g.gid,uid,'t',S.user.id,text,null);
    const th=await thOf(g.gid,uid); if(th.ut){ th.ut=0; th.rt=now(); await put(th); }   /* ответил — прочитал */
    return json(200,{ok:true, msg:pubMsg(m)}); };
  A['POST /api/teacher/announce']=async(req,S)=>{ const b=body(req), g=await myGroup(S,String(b.gid||'')); const text=cleanText(b.text,ANN_MAX); if(!text) fail(400,'Напишите объявление.');
    await limit('tann',S.user.id,10,86400); await audit(S,g.gid,'announce',{len:text.length}); const t=now();
    const a={h:'tann|'+g.gid, r:t36(t)+'|'+crypto.randomBytes(3).toString('hex'), ts:t, by:S.user.id, text}; await put(a);
    return json(200,{ok:true, ann:{id:a.r, ts:t, text}}); };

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
  /* «сначала сам»: студент группы строит ДЗ по шагам сам, чистовик — после (new/index.html, dzPage). По умолчанию включено */
  async function own(uid){ const cur=uid&&await get('tmu|'+uid), g=cur&&await get('tg|'+cur.gid); return !!(g&&g.own!==false); }
  return {blocked, own, ctrlMsg, ctrlOn:!!cfg.ctrl, forget:leave}; }

/* удаление аккаунта: членство в группе (без флага — ничего не найдётся) */
async function forget(store,uid){ try{ const cur=await store.get(IX,{h:'tmu|'+uid,r:'0'}); if(cur){ await dropThread(store,cur.gid,uid); await store.del(IX,{h:'tgm|'+cur.gid,r:uid}); await store.del(IX,{h:'tmu|'+uid,r:'0'}); } }catch(e){} }
/* выгрузка «все мои данные»: группа, согласия, своя переписка (без флага — null) */
async function exportOf(store,uid){ try{ const cur=await store.get(IX,{h:'tmu|'+uid,r:'0'}); if(!cur) return null;
    const g=await store.get(IX,{h:'tg|'+cur.gid,r:'0'}), m=await store.get(IX,{h:'tgm|'+cur.gid,r:uid}); if(!g||!m) return null;
    const msgs=(await store.query(IX,'tmsg|'+cur.gid+'|'+uid)).sort((a,b)=>a.ts-b.ts).map(x=>({ts:x.ts, from:x.from==='s'?'я':'преподаватель', text:x.text, ctx:x.ctx||null}));
    return {group:g.name, joinedAt:joinT(m), consent:m.cv, namedConsent:named(m)?{at:m.nm.at,version:m.nm.v}:null, devices:(m.lids||[]).length, messages:msgs}; }catch(e){ return null; } }

/* ИИ-маршруты, закрытые режимом РК для студента группы в окне контрольной (сверено с реестром маршрутов lib/app.js; тест — teacher.test.js) */
const AI_ROUTES=['POST /api/marmelad','POST /api/rk3/ask','POST /api/mm/ask','POST /api/mm/sheet','POST /api/tutor/chat','POST /api/agent/turn','POST /api/agent/ask','POST /api/agent/fp','POST /api/eyes'];

module.exports={fromEnv, register, aggregate, toCsv, forget, exportOf, weekOf, weekStart, doneWeeks, named, joinT, cohortOf, AI_ROUTES, SEES, NOT_SEES, NAMED_SEES, NAMED_VER, CONSENT_VER, K};
