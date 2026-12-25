/* Мармелад-2: слой признаков поведения. Из журнала ученика (learner/events.js, исходы ядра) и событий UI (ui/contract.js) — признаки,
   которые политика берёт как КОНТЕКСТ и МАСКИ (policy/actions.js → featWhy, recall). В награду признаки не идут никогда:
   честная награда — только поздняя самостоятельная попытка, проверенная ядром (experience/reward.js).
     compute({ev, ui, now, cur:{pos, ref, kcs}, pace:{med, p10, n}}, P?) → F (чистая функция; сим и офлайн-скрипт зовут её же)
     offer(F, {sid, pos, ui, now}, P?) → {mo: error|stuck|leave|predict} | {mo: null, why} — выйти ли агенту самому с одной строкой
     ctxOf(F, off?) → поля контекста политики (off — выключенные флагом части OFF: маски gaming|stuck|leave|fatigue, recall, cell → feat_off) {feat, struggle, gaming, fatigue, over, kc_n, gap_days, pace, last_action, hint_open}
     create({store, now?, params?}) → {record(sid, v, {ref}), list(sid), pace(ref), of(sid, cur, ev), prune(sid)} — хранилище: ag_ix
       (h = 'ui|' + ученик, r = время36|случайное — события UI; h = 'pace|' + ref, r = '0' — гистограмма log-секунд до первой попытки).
   Признаки (окна и сроки — DEF):
     борьба: stuck — по KC шага ≥ 3 попытки с той же ошибкой ИЛИ ≥ 10 возможностей без 3 верных подряд (Beck & Gong 2013, wheel-spinning);
             leaving — за последние 5 мин: простой ≥ 150 с, ≥ 2 шагов назад или ≥ 2 скрытий вкладки, и после этого не было попытки;
             struggle = leaving > stuck > progress;
     темп: z = ln(сек на шаге в видимой вкладке) − медиана ln по шагу (у всех студентов);
     прокликивание (Baker): ошибка быстрее 10-го перцентиля шага, подсказки подряд < 5 с, манипуляция (читатель) — за 10 мин;
     упорство: доля «после ошибки — снова попытка» (а не подсказка и не уход) за 14 сут;
     калибровка: Brier и самоуверенность (средняя заявленная − доля верных) по conf за 30 сут (n ≥ 5);
     отклик на приём: доля go среди go + no (ag_offer, ag_act) за 14 сут;
     положение шторки (ag_pos, 14 сут): развернул на экран — «хочет подробно», свернул до попытки — «хочет сам»; pref — что чаще (≥ 2 раз);
       только контекст, не маска и не награда;
     усталость: ≥ 40 мин видимого времени в текущей сессии (разрыв ≥ 30 мин — новая сессия) или 4 из 5 последних попыток сессии неверны при ≥ 20 мин. */
'use strict';
const EV=require('../learner/events'), T=require('../policy/ts'), {IX,t36,day}=require('../store');
const crypto=require('crypto');
const DAY=864e5, MIN=6e4, SEC=1e3;
const DEF=Object.freeze({
  win:Object.freeze({kc:14*DAY, gaming:10*MIN, leave:5*MIN, calib:30*DAY, resp:14*DAY, session:30*MIN, persist:14*DAY, ttl:30*DAY, error:3*MIN}),
  stuck:Object.freeze({same:3, opp:10, run:3}),
  gaming:Object.freeze({fastN:2, burst:5*SEC, pair:3*SEC}),
  leave:Object.freeze({idle:150*SEC, back:2, hide:2}),
  fatigue:Object.freeze({min:40, tailMin:20, tail:5, tailErr:4}),
  calib:Object.freeze({n:5, p:Object.freeze({1:0.25, 2:0.6, 3:0.9})}),
  pace:Object.freeze({med:Math.log(60), p10:Math.log(8), n:20, bin:0.25, max:9}),
  offer:Object.freeze({predict:0.25, predictMs:15*SEC, cool:10*MIN, noMax:2, lowRate:0.2, lowN:5})});
const HINTS=['hint_idea','hint_short','hint_full','faded_example','worked_example'];
const params=P=>{ if(!P) return DEF; const o=Object.assign({},DEF); Object.keys(P).forEach(k=>{ o[k]=Object.assign({},DEF[k],P[k]); }); return o; };
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const r3=x=>x==null?null:Math.round(x*1000)/1000;

/* исходы ядра, которые считаются возможностью: попытки и прогнозы (без ответов «По памяти») */
/* самопроверка по чертежу (help.js, check_id 'hp:') — тоже попытка: rc у неё только для того, чтобы не попасть в награду */
const opp=e=>EV.measured(e)&&(!e.rc||/^hp:/.test(e.check_id||''))&&(e.kind==='attempt'||e.kind==='predict');
const onKC=(e,cur)=>cur.kcs&&cur.kcs.length?(e.kc||[]).some(k=>cur.kcs.indexOf(k)>=0):e.ref===cur.ref;

/* Beck & Gong: возможности по KC шага с последнего «3 верных подряд»; та же ошибка — с последнего верного */
function stuckOf(ev,cur,now,P){ const L=ev.filter(e=>opp(e)&&e.t>=now-P.win.kc&&e.t<=now&&onKC(e,cur)).sort((a,b)=>a.t-b.t);
  let n=0, run=0, mastered=false, errs={};
  for(const e of L){ n++; if(e.ok){ run++; errs={}; if(run>=P.stuck.run){ mastered=true; n=0; run=0; } } else { run=0; mastered=false; if(e.err) errs[e.err]=(errs[e.err]||0)+1; } }
  const same=Math.max(0,...Object.values(errs));
  return {on:same>=P.stuck.same||n>=P.stuck.opp, same, opp:n, run, mastered}; }

function leavingOf(ui,ev,now,P){ const W=ui.filter(u=>u.at>=now-P.win.leave&&u.at<=now);
  const idle=W.filter(u=>u.e==='ag_idle'&&u.ms>=P.leave.idle), back=W.filter(u=>u.e==='ag_step'&&u.k<u.from), hide=W.filter(u=>u.e==='ag_vis'&&u.why==='hide');
  const sig=[...idle,...(back.length>=P.leave.back?back:[]),...(hide.length>=P.leave.hide?hide:[])];
  const lastSig=sig.length?Math.max(...sig.map(u=>u.at)):null;
  /* после сигнала была попытка — студент вернулся к делу */
  const tried=lastSig!=null&&(ev.some(e=>opp(e)&&e.t>lastSig&&e.t<=now)||W.some(u=>((u.e==='ag_vis'&&u.why==='try')||(u.e==='ag_rul'&&u.w==='check'))&&u.at>lastSig));
  return {on:lastSig!=null&&!tried, idle_ms:idle.length?Math.max(...idle.map(u=>u.ms)):0, back:back.length, hide:hide.length}; }

/* время на шаге в видимой вкладке: сумма ag_vis по позиции (каждое ms — с прошлого ag_vis/открытия шага) */
const visOf=(ui,pos)=>ui.filter(u=>u.e==='ag_vis'&&u.pos===pos).reduce((s,u)=>s+(u.ms||0),0);

function gamingOf(ui,ev,now,P,pace){ const W=ui.filter(u=>u.at>=now-P.win.gaming&&u.at<=now), E=ev.filter(e=>opp(e)&&e.t>=now-P.win.gaming&&e.t<=now&&!e.ok);
  /* быстрая ошибка: ag_vis try рядом по времени с неверным исходом, время до попытки < 10-го перцентиля шага */
  const tries=W.filter(u=>u.e==='ag_vis'&&u.why==='try'); let fast=0;
  for(const e of E){ const u=tries.find(x=>Math.abs(x.at-e.t)<=P.gaming.pair&&(!x.ref||x.ref===e.ref)); if(!u) continue;
    const p10=(pace&&pace(u.ref))||P.pace.p10; if(Math.log(Math.max(1,u.ms)/SEC)<p10) fast++; }
  /* подсказки подряд: ход агента с подсказкой или нажатие кнопки подсказки, < 5 с друг от друга */
  const H=W.filter(u=>(u.e==='ag_turn'&&HINTS.indexOf(u.act)>=0)||(u.e==='ag_act'&&u.a==='go'&&HINTS.indexOf(u.act)>=0)).map(u=>u.at).sort((a,b)=>a-b);
  let burst=0; for(let i=1;i<H.length;i++) if(H[i]-H[i-1]<P.gaming.burst) burst++;
  const manip=W.filter(u=>u.e==='ag_turn'&&u.manip).length;
  return {on:fast>=P.gaming.fastN||burst>=1||manip>=1, fast, burst, manip}; }

function persistOf(ev,ui,now,P){ const E=ev.filter(e=>e.t>=now-P.win.persist&&e.t<=now).sort((a,b)=>a.t-b.t); let n=0, k=0;
  E.forEach((e,i)=>{ if(!(opp(e)&&!e.ok)) return; n++;
    const nx=E.slice(i+1).find(x=>x.ref===e.ref&&x.t-e.t<=30*MIN), help=ui.some(u=>u.e==='ag_turn'&&HINTS.indexOf(u.act)>=0&&u.ref===e.ref&&u.at>e.t&&(!nx||u.at<nx.t));
    if(nx&&opp(nx)&&!help) k++; });
  return {rate:n?r3(k/n):null, n}; }

function calibOf(ev,now,P){ const E=ev.filter(e=>opp(e)&&e.conf!=null&&e.t>=now-P.win.calib&&e.t<=now);
  if(E.length<P.calib.n) return {brier:null, over:null, n:E.length};
  const p=E.map(e=>P.calib.p[e.conf]), y=E.map(e=>e.ok?1:0);
  return {brier:r3(mean(p.map((x,i)=>(x-y[i])*(x-y[i])))), over:r3(mean(p)-mean(y)), n:E.length}; }

function responseOf(ui,now,P){ const W=ui.filter(u=>(u.e==='ag_offer'||u.e==='ag_act')&&(u.a==='go'||u.a==='no')&&u.at>=now-P.win.resp&&u.at<=now);
  const by={}; let go=0, no=0;
  W.forEach(u=>{ const k=u.e==='ag_offer'?'offer:'+u.mo:u.act, b=by[k]||(by[k]={go:0,no:0}); b[u.a]++; if(u.a==='go') go++; else no++; });
  return {go, no, n:go+no, rate:go+no?r3(go/(go+no)):null, by}; }

function sizeOf(ui,now,P){ const W=ui.filter(u=>u.e==='ag_pos'&&u.at>=now-P.win.resp&&u.at<=now);
  const detail=W.filter(u=>u.to==='full').length, self=W.filter(u=>u.to==='closed'&&u.att===0).length;
  return {detail, self, pref:detail>=2&&detail>self?'detail':self>=2&&self>detail?'self':null}; }

/* текущая сессия: от now назад, пока разрывы между событиями < 30 мин */
function sessionStart(ui,ev,now,P){ const ts=ui.map(u=>u.at).concat(ev.map(e=>e.t)).filter(t=>t<=now).sort((a,b)=>b-a); let s=now;
  for(const t of ts){ if(s-t>=P.win.session) break; s=t; } return s; }

function fatigueOf(ui,ev,now,P,s0){ const ms=ui.filter(u=>u.e==='ag_vis'&&u.at>=s0&&u.at<=now).reduce((s,u)=>s+(u.ms||0),0), min=ms/MIN;
  const tail=ev.filter(e=>opp(e)&&e.t>=s0&&e.t<=now).sort((a,b)=>a.t-b.t).slice(-P.fatigue.tail), err=tail.filter(e=>!e.ok).length;
  return {on:min>=P.fatigue.min||(min>=P.fatigue.tailMin&&tail.length>=P.fatigue.tail&&err>=P.fatigue.tailErr), min:r3(min), err_tail:err}; }

function compute(x,P){ P=params(P); const now=x.now, cur=x.cur||{}, ttl=now-P.win.ttl;
  const ev=(x.ev||[]).filter(e=>e.t>=ttl&&e.t<=now&&e.invalidated_at==null), ui=(x.ui||[]).filter(u=>u.at>=ttl&&u.at<=now);
  const paceOf=typeof x.pace==='function'?x.pace:()=>x.pace&&x.pace.p10!=null?x.pace.p10:null;
  const med=x.pace&&x.pace.med!=null?x.pace.med:P.pace.med;
  const st=stuckOf(ev,cur,now,P), lv=leavingOf(ui,ev,now,P), s0=sessionStart(ui,ev,now,P);
  const vis=cur.pos?visOf(ui,cur.pos):0;
  /* KC шага: сколько раз встречался (исходы ядра) и сколько суток с прошлой встречи до этой сессии */
  const kcE=ev.filter(e=>opp(e)&&onKC(e,cur)), before=kcE.filter(e=>e.t<s0);
  const turns=ui.filter(u=>u.e==='ag_turn'&&u.pos===cur.pos).sort((a,b)=>a.at-b.at), lastTurn=turns[turns.length-1]||null;
  const lastTry=Math.max(-1,...ev.filter(e=>opp(e)&&e.ref===cur.ref).map(e=>e.t),...ui.filter(u=>u.e==='ag_vis'&&u.why==='try'&&u.pos===cur.pos).map(u=>u.at));
  /* cur.ans — ref ответа всей задачи: на последнем шаге сверяют её, а не шаг */
  const lastE=ev.filter(e=>opp(e)&&(e.ref===cur.ref||(cur.ans&&e.ref===cur.ans))).sort((a,b)=>b.t-a.t)[0]||null;
  const F={feat:1, at:now,
    stuck:st, leaving:lv, struggle:lv.on?'leaving':st.on?'stuck':'progress',
    pace:vis?{sec:r3(vis/SEC), z:r3(Math.log(Math.max(1,vis)/SEC)-med)}:null,
    gaming:gamingOf(ui,ev,now,P,paceOf), size:sizeOf(ui,now,P), persist:persistOf(ev,ui,now,P), calib:calibOf(ev,now,P), response:responseOf(ui,now,P),
    fatigue:fatigueOf(ui,ev,now,P,s0), session:{from:s0, min:r3((now-s0)/MIN)},
    kc_n:kcE.length, gap_days:before.length?r3((s0-Math.max(...before.map(e=>e.t)))/DAY):null,
    last_action:lastTurn?lastTurn.act:null,
    hint_open:!!(lastTurn&&HINTS.indexOf(lastTurn.act)>=0&&lastTurn.at>lastTry),
    /* ошибка на этом шаге: последний исход неверен, свежий и после последнего хода агента */
    error:{on:!!(lastE&&!lastE.ok&&now-lastE.t<=P.win.error&&(!lastTurn||lastE.t>lastTurn.at)), err:lastE&&!lastE.ok?lastE.err||null:null},
    vis_ms:vis};
  return F; }

/* поля контекста политики (policy/actions.js читает их только при feat) */
/* off — выключенные флагом части (OFF): маски gaming | stuck | leave | fatigue, приём recall, cell — дробление ячеек политики по борьбе */
const OFF=['gaming','stuck','leave','fatigue','recall','cell'];
function ctxOf(F,off){ if(!F||!F.feat) return {};
  const o=(off||[]).filter(x=>OFF.indexOf(x)>=0);
  return Object.assign(o.length?{feat_off:o}:{},{feat:1, struggle:F.struggle, gaming:!!F.gaming.on, fatigue:!!F.fatigue.on, over:F.calib.over, kc_n:F.kc_n, gap_days:F.gap_days,
    pace:F.pace?F.pace.z:null, last_action:F.last_action, hint_open:F.hint_open, pref:F.size.pref}); }

/* выйти ли с предложением: 4 момента, иначе молчать. Не чаще одного показа на шаг; после 2 «смахнул» за 10 мин — тишина;
   низкий отклик (go < 20 % при n ≥ 5) — только ошибка и буксование. «Предскажи» — в начале шага (до попытки, < 15 с), детерминированно у 25 % шагов */
function offer(F,o,P){ P=params(P); o=o||{}; const now=o.now!=null?o.now:F.at, ui=o.ui||[], pos=o.pos;
  if(!F||!F.feat) return {mo:null, why:'нет признаков'};
  if(o.state&&o.state!=='closed') return {mo:null, why:'шторка открыта'};
  if(ui.some(u=>u.e==='ag_offer'&&u.pos===pos&&u.a==='show')) return {mo:null, why:'уже предлагал на шаге'};
  if(ui.filter(u=>u.e==='ag_offer'&&u.a==='no'&&u.at>=now-P.offer.cool).length>=P.offer.noMax) return {mo:null, why:'смахивает'};
  const low=F.response.n>=P.offer.lowN&&F.response.rate<P.offer.lowRate;
  if(F.struggle==='leaving'&&!low) return {mo:'leave'};
  if(F.struggle==='stuck') return {mo:'stuck'};
  if(F.error.on&&!F.gaming.on) return {mo:'error'};
  if(low) return {mo:null, why:'низкий отклик'};
  if(o.help) return {mo:null, why:'нет затруднения'};   /* AGENT_HELP: сам — только в точке затруднения, «предскажи» не предлагаем */
  const fresh=!F.error.err&&F.vis_ms<P.offer.predictMs&&!F.fatigue.on&&!ui.some(u=>u.pos===pos&&(u.e==='ag_turn'||(u.e==='ag_vis'&&u.why==='try')));
  if(fresh&&(T.hash('pr|'+(o.sid||'')+'|'+pos)%1000)/1000<P.offer.predict) return {mo:'predict'};
  return {mo:null, why:'нет повода'}; }

/* гистограмма ln(сек) по шагу: медиана и 10-й перцентиль; при n < P.pace.n — приор */
function quant(h,q,P){ const n=h&&h.n|0; if(n<P.pace.n) return null; const B=h.b||{}; let c=0, need=q*n;
  for(let i=0;i<=Math.ceil(P.pace.max/P.pace.bin);i++){ c+=B[i]|0; if(c>=need) return (i+0.5)*P.pace.bin; } return P.pace.max; }

/* согласие на поведение (решение владельца): события шторки ag_* и признаки по ним пишутся по ученику ТОЛЬКО при действующем согласии
   (bridge/ → CONSENT, scope 'behavior'). o.consent(sid) → true | false; маршрут передаёт проверку согласия моста. Без o.consent —
   прежнее поведение (двойник, офлайн-скрипты: данных живых учеников там нет). Без согласия события живут только в памяти процесса
   (VOL: последние volN на ученика, не старше окна сессии) — признаки текущей сессии работают, в хранилище ничего не пишется;
   темп шага у всех (pace) тоже не пополняется. revoke(sid) — удалить все поведенческие записи ученика (ui|sid) и память процесса. */
function create(o){ o=o||{}; const store=o.store; if(!store) throw new Error('features: store'); const now=o.now||Date.now, P=params(o.params), off=(o.off||[]).filter(x=>OFF.indexOf(x)>=0);
  const H=sid=>'ui|'+sid, PH=ref=>({h:'pace|'+ref, r:'0'});
  const consent=typeof o.consent==='function'?async sid=>{ try{ return !!(await o.consent(String(sid))); }catch(e){ return false; } }:async()=>true;
  const VOL=new Map(), volN=o.volN||300, volSids=o.volSids||2000;
  const vol=sid=>{ sid=String(sid); const t=now(); let L=VOL.get(sid); if(!L) return [];
    L=L.filter(u=>u.at>=t-Math.max(P.win.session,P.win.leave,P.win.gaming)*2); if(L.length) VOL.set(sid,L); else VOL.delete(sid); return L; };
  const volPut=(sid,item)=>{ sid=String(sid); const L=vol(sid).concat([item]).slice(-volN); VOL.delete(sid); VOL.set(sid,L); if(VOL.size>volSids) VOL.delete(VOL.keys().next().value); };
  async function list(sid){ const t=now(), on=await consent(sid);
    const L=(on?await store.query(IX,H(sid)):[]).concat(vol(sid).map(u=>Object.assign({},u)));
    return L.filter(u=>u.at>=t-P.win.ttl).sort((a,b)=>a.r<b.r?-1:a.r>b.r?1:0); }
  async function paceGet(ref){ if(!ref) return null; const h=await store.get(IX,PH(ref)); return {med:quant(h,0.5,P), p10:quant(h,0.1,P), n:h?h.n|0:0}; }
  async function paceAdd(ref,sec){ if(!ref||!(sec>0)) return; const i=Math.max(0,Math.min(Math.ceil(P.pace.max/P.pace.bin),Math.floor(Math.log(Math.max(1,sec))/P.pace.bin)));
    for(let a=0;a<5;a++){ const cur=await store.get(IX,PH(ref));
      if(!cur){ if(await store.put(IX,Object.assign(PH(ref),{n:1,b:{[i]:1},v:1}),{ifNotExists:true})) return; continue; }
      const b=Object.assign({},cur.b); b[i]=(b[i]|0)+1; if(await store.update(IX,PH(ref),{n:(cur.n|0)+1,b,v:(cur.v|0)+1},{ifEq:{v:cur.v}})) return; } }
  /* v — нормализованное событие (ui/contract.clean или серверное ag_turn / ag_rc); ro.ref — шаг по графу, если известен */
  async function record(sid,v,ro){ ro=ro||{}; const t=ro.at!=null?ro.at:now(), pos=v.t+':'+v.seed+':'+v.k;
    const item=Object.assign({},v,{h:H(sid), r:t36(t)+'|'+crypto.randomBytes(3).toString('hex'), at:t, pos},ro.ref?{ref:ro.ref}:{});
    if(!await consent(sid)){ volPut(sid,item); return Object.assign({mem:1},item); }   /* без согласия — только память процесса */
    /* темп шага у всех: время до первой попытки на позиции (только видимая вкладка) */
    if(v.e==='ag_vis'&&v.why==='try'&&ro.ref){ const L=await store.query(IX,H(sid)); if(!L.some(u=>u.pos===pos&&u.e==='ag_vis'&&u.why==='try')) await paceAdd(ro.ref,v.ms/SEC); }
    await store.put(IX,item); await active(sid,t); return item; }
  /* индекс активности 'lact|ДЕНЬ' и 'seen|' (как learner): ученик только со шторкой тоже попадает в ночную обрезку окна и срок хранения */
  const SEEN=new Set();
  async function active(sid,t){ const d=day(t), k=d+'|'+sid; if(SEEN.has(k)) return;
    try{ await store.put(IX,{h:'lact|'+d, r:String(sid), t}); await store.put('ag_cfg',{id:'seen|'+sid, sid:String(sid), t}); SEEN.add(k); if(SEEN.size>5000) SEEN.clear(); }catch(e){} }
  /* отзыв согласия / забвение: все поведенческие записи ученика (события шторки, моста, ходы) — из хранилища и из памяти процесса */
  async function revoke(sid){ sid=String(sid); let n=0; for(const u of await store.query(IX,H(sid))){ await store.del(IX,{h:u.h,r:u.r}); n++; } VOL.delete(sid); return {deleted:n}; }
  const drop=sid=>{ VOL.delete(String(sid)); };
  /* cur: {pos, ref, kcs}; ev — журнал ученика (learner.events(sid)) */
  async function of(sid,cur,ev){ const t=now(), ui=await list(sid), pc=await paceGet(cur&&cur.ref), cache=new Map();
    const p10=async ref=>{ if(!cache.has(ref)) cache.set(ref,(await paceGet(ref))||{}); return cache.get(ref).p10; };
    for(const u of ui) if(u.ref) await p10(u.ref);
    const F=compute({ev:ev||[], ui, now:t, cur, pace:Object.assign(ref=>cache.has(ref)?cache.get(ref).p10:null,{med:pc&&pc.med, p10:pc&&pc.p10})},P);
    return {F, ui}; }
  async function prune(sid){ const t=now(); let n=0; for(const u of await store.query(IX,H(sid))) if(u.at<t-P.win.ttl){ await store.del(IX,{h:u.h,r:u.r}); n++; } return n; }
  return {record, list, of, prune, revoke, drop, consent, pace:paceGet, params:P, off, ctx:F=>ctxOf(F,off)}; }

module.exports={DEF,OFF,params,compute,ctxOf,offer,create,HINTS,stuckOf,leavingOf,gamingOf,calibOf,responseOf,fatigueOf,persistOf};
