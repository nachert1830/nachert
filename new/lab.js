/* ═══ Лаборатория обучения — сайт (docs/LAB.md, ядро — ../lk/lib/lab.js) ═══
   LABC.ev(e, {t, ok, h, k}) — учебное событие «Решу сам» РК3 (вызывает new/index.html: начало, сверка, повтор через неделю).
   События уходят пачкой на сервер (POST /api/lab/ev) с анонимным id браузера (localStorage lab_id) — без имени, без входа.
   Не уходят: кто нажал «Нет» в уведомлении о cookie (тот же ключ nch2_ck, что у статистики) или отказался в #/privacy (lab_ok='0'), владелец, автотесты, локальная копия.
   Эксперимент e1-nudge, ветвь nudge: на скрытом шаге «Решу сам» после LAB.byId('e1-nudge').idle секунд без касаний —
   тихая строка под шагом «Застрял? Подскажу, зачем этот шаг» → та же «Подсказка», что у студента. Раз на шаг задачи.
   Для показа и проверки: localStorage lab_force_e1-nudge = nudge | wait.
   Волна W1–W6: LABC.pick(id) — ветвь, LABC.on(id) — «приём включён» (правило — у функции pick ниже).
   Поведение по шагам (08.12): LABC.step — переход на шаг (stp) и конец варианта (fin), у всех; LABC.onStep — подписка приёмов-ставок.
   Волна 2 (docs/lab/WAVE2-SPEC.md): LABC.stepPick/stepOn(id, t, sd, k) — ветвь шага (V5); события измерения уходят и после стопа — до LAB.MEASURE.until. */
(function(){ 'use strict';
const L=self.LAB; if(!L) return;
const E1='e1-nudge', OFF='lab_nudge_off', AB='abcdefghijklmnopqrstuvwxyz0123456789';
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
/* 07.12: отказ — «Нет» в уведомлении о cookie или переключатель в #/privacy (lab_ok='0', lab-ui.js). Отдельной карточки согласия нет: участие анонимное */
const optOut=()=>ls.get('nch2_ck')==='n'||ls.get('lab_ok')==='0';
function lid(){ let v=ls.get('lab_id'); if(L.okLid(v)) return v;
  try{ const a=new Uint8Array(16); crypto.getRandomValues(a); v=Array.from(a,b=>AB[b%36]).join(''); }catch(e){ v=Array.from({length:16},()=>AB[Math.floor(Math.random()*36)]).join(''); }
  ls.set('lab_id',v); return v; }
/* ветвь — та же формула, что у сервера; «Нет» статистике — всегда обычный сайт (контроль) */
function arm(id){ const x=L.byId(id); if(!x) return null; const f=ls.get('lab_force_'+id); if(f&&x.arms.indexOf(f)>=0) return f;
  if(optOut()||!L.active(x,Date.now())) return x.control; return L.arm(lid(),id); }
const quiet=()=>{ try{ if(window.FLAGS&&FLAGS.owner()) return true; if(ls.get('skipgc')==='t') return true; }catch(e){}
  return !!navigator.webdriver||!/^https?:$/.test(location.protocol)||/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname); };
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');

/* ── события: очередь, пачкой раз в 3 с и при уходе со страницы ── */
let Q=[], timer=0; const sent=[];
function flush(){ timer=0; if(!Q.length) return; let ev=Q.splice(0,20);
  /* вне экспериментов не шлём; волна 2: события измерения (W0 rk3res, V6–V7 use, svy) — ещё до LAB.MEASURE.until */
  if(optOut()||quiet()||!API()) return; const t=Date.now(); if(!L.EXPS.some(x=>L.active(x,t))){ ev=L.measuring?ev.filter(x=>L.measuring(x.e,t)):[]; if(!ev.length) return; }
  try{ fetch(API()+'/api/lab/ev',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lid:lid(),ev}),keepalive:true,credentials:'omit'}).catch(()=>{}); }catch(e){}
  if(Q.length) timer=setTimeout(flush,3000); }
function ev(e,o){ if(L.EVENTS.indexOf(e)<0) return; if(e==='reveal'&&BH.on) BH.give=1; else if(e==='start'&&BH.on) BH.self=1; const x=Object.assign({e},o||{}); sent.push(x); if(sent.length>60) sent.shift(); Q.push(x); if(!timer) timer=setTimeout(flush,3000); }
addEventListener('pagehide',flush); document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden') flush(); });

/* ── e1-nudge: тихое предложение первой подсказки ── */
const ctx=()=>{ try{ return window.RK3P&&RK3P.tutorCtx?RK3P.tutorCtx():null; }catch(e){ return null; } };
let key='', idle=0, shown={};
const reset=()=>{ idle=0; };
['pointerdown','keydown','wheel','touchstart'].forEach(t=>addEventListener(t,reset,{passive:true,capture:true}));
function css(){ if(document.getElementById('labCss')) return; const s=document.createElement('style'); s.id='labCss';
  s.textContent='.lab-nudge{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:10px 0 0;padding:9px 12px;border-radius:12px;border:1px dashed var(--line,#ccc);color:var(--ink,#222);font:500 13.5px/1.35 var(--sans,system-ui);animation:labIn .35s ease-out}'
   +'.lab-nudge span{flex:1 1 220px}.lab-nudge button{height:30px;padding:0 10px;border-radius:9px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 12.5px var(--sans,system-ui);cursor:pointer}'
   +'.lab-nudge button.lab-x{color:var(--mute,#777);font-weight:600;border-color:transparent;background:transparent}'
   +'@keyframes labIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.lab-nudge{animation:none}}';
  document.head.appendChild(s); }
function offer(C,k){ const sol=document.getElementById('rk3Sol'), hb=sol&&sol.querySelector('[data-shint]'); if(!hb||sol.querySelector('.lab-nudge')) return false;
  css(); const p=document.createElement('p'); p.className='lab-nudge'; p.setAttribute('role','status');
  p.innerHTML='<span>Застрял? Подскажу, зачем этот шаг — это ещё не ответ.</span><button type="button" data-lab="ok">Подсказать</button><button type="button" class="lab-x" data-lab="no">Не сейчас</button><button type="button" class="lab-x" data-lab="off">Больше не предлагать</button>';
  (hb.closest('p')||hb).insertAdjacentElement('afterend',p);
  p.addEventListener('click',e=>{ const b=e.target.closest('[data-lab]'); if(!b) return; const a=b.dataset.lab; p.remove();
    if(a==='ok'){ ev('nudge_ok',{t:C.id,k}); const h=document.querySelector('#rk3Sol [data-shint]'); if(h) h.click(); }
    else if(a==='no') ev('nudge_no',{t:C.id,k});
    else { ls.set(OFF,'1'); ev('nudge_off',{t:C.id,k}); } });
  ev('nudge',{t:C.id,k}); return true; }
function tick(){ if(!/^#\/ng\/rk3\/p\//.test(location.hash)){ key=''; return; }   /* вне шагов РК3 — ничего не делать (скорость, docs/PERF-STAGE2.md) */
  if(arm(E1)!=='nudge'||ls.get(OFF)==='1') return;
  const C=ctx(); if(!C||C.kind!=='topic'||C.mode!=='try'||C.k<0||C.rev||(C.hint&&C.hint[C.k])){ key=''; return; }
  const k2=C.id+':'+C.seed+':'+C.k; if(k2!==key){ key=k2; idle=0; return; }
  if(document.visibilityState!=='visible'||shown[key]) return;
  idle++; if(idle>=(L.byId(E1).idle||150)&&offer(C,C.k)) shown[key]=1; }
setInterval(tick,1000);

/* ── волна W1–W6 (e5-stuck, e6-gap, e8-back, e9-bank; e7, e10 исключены до старта — docs/PREREG §8): ветвь для экрана ──
   LABC.pick(id) → имя ветви; LABC.on(id) → включён ли не-контрольный приём (pick(id) !== control).
   Порядок: 1) localStorage lab_force_<id> = имя ветви — всегда (показ, снимки); 2) вне окна start…stop, служебный заход
   (владелец, автотесты, локальная копия) или отказ от статистики — «как до волны»: ветвь из поля записи was
   (e6 — 'on': приём был у всех; e5, e8, e9 — 'off': не было — строку e5 до волны прятал CSS); 3) иначе — ветвь по lab_id (та же формула, что у сервера).
   Нет записи — pick=null, on=false. Ошибка внутри — «как до волны». arm(id) прежний (e1–e4 не меняются). */
const was=x=>x&&x.arms.indexOf(x.was)>=0?x.was:(x?x.control:null);
function pick(id){ let x=null; try{ x=L.byId(id); if(!x) return null;
  const f=ls.get('lab_force_'+id); if(f&&x.arms.indexOf(f)>=0) return f;
  if(x.unit||optOut()||quiet()||!L.active(x,Date.now())) return was(x);   /* unit step / account — ветвь не по студенту: stepPick или сервер */
  const a=L.arm(lid(),id); return x.arms.indexOf(a)>=0?a:was(x); }catch(e){ return was(x); } }
function on(id){ try{ const x=L.byId(id); if(!x) return false; return pick(id)!==x.control; }catch(e){ return false; } }
/* волна 2, V5 e12-explain (unit:'step'): ветвь шага — LAB.stepArm(lab_id, id, t, sd, k), та же формула, что у сервера (он пишет её в stp → sa).
   Правило то же, что у pick: lab_force_<id> — всегда; вне окна, служебный заход, отказ — was; иначе — по формуле. sd — (seed>>>0).toString(36), k — шаг с 0 */
function stepPick(id,t,sd,k){ let x=null; try{ x=L.byId(id); if(!x) return null;
  const f=ls.get('lab_force_'+id); if(f&&x.arms.indexOf(f)>=0) return f;
  if(x.unit!=='step'||optOut()||quiet()||!L.active(x,Date.now())||!L.stepArm) return was(x);
  const a=L.stepArm(lid(),id,t,sd,k); return x.arms.indexOf(a)>=0?a:was(x); }catch(e){ return was(x); } }
function stepOn(id,t,sd,k){ try{ const x=L.byId(id); if(!x) return false; return stepPick(id,t,sd,k)!==x.control; }catch(e){ return false; } }

/* ── поведение по шагам (решение владельца 08.12; docs/lab/BETS-SPEC.md): у всех, незаметно ──
   LABC.step({t, sd, k, n, m, h}) — экран показал шаг k (с 0) из n; зовут хуки new/index.html (РК3: m watch | try) и new/prepdz.js (m dz).
   Повтор того же шага (перерисовка, подсказка) не пишется; s — секунд на предыдущем шаге того же варианта (потолок 900).
   Дошёл до последнего шага (k = n − 1) — ещё fin {t, sd, n, m}, раз на вариант и режим. Очередь и пачки — как у остальных событий (ev).
   LABC.onStep(f) — подписка (приёмы-ставки new/labbets.js): f(x, prev) после записи; LABC.cur() — последний шаг на экране. */
const STP={last:null,fin:{}}, STL=[], CAP=900;
/* ── поведение на шаге (петля обучения, 15.12; сервер: server/lib/agent/learn): одна сводка bhs на шаг — только числа, без текста ──
   tf — секунд до первого касания, s — секунд на шаге, hq — порядок открытых подсказок (ступени 1–3), rp — сколько раз экран шага перерисовали (повторы),
   o — исход: adv (пошёл дальше) | done (последний шаг) | give (открыл решение) | self («Решу сам») | leave (ушёл со страницы). Тот же отказ, что у всех событий (optOut). */
const BH={on:false,key:'',at:0,first:null,hq:'',rp:0,h:0,give:0,self:0,x:null};
['pointerdown','keydown','touchstart'].forEach(t=>addEventListener(t,()=>{ if(BH.on&&BH.first==null) BH.first=Math.min(CAP,Math.round((Date.now()-BH.at)/1000)); },{passive:true,capture:true}));
function bhEnd(o){ if(!BH.on) return; BH.on=false; const x=BH.x; if(!x) return;
  const out=BH.give?'give':o==='leave'?'leave':BH.self?'self':(o==='adv'&&x.k===x.n-1?'done':o);
  const e={t:x.t,sd:x.sd,k:x.k,n:x.n,m:x.m,hq:BH.hq,rp:BH.rp,o:out,s:Math.min(CAP,Math.round((Date.now()-BH.at)/1000))}; if(BH.first!=null) e.tf=BH.first; ev('bhs',e); }
function bhBegin(x){ BH.on=true; BH.x=x; BH.at=Date.now(); BH.first=null; BH.hq=''; BH.rp=0; BH.h=x.h|0; BH.give=0; BH.self=0; }
function bhHint(h){ h=h|0; if(h>BH.h&&BH.hq.length<8) BH.hq+=String(Math.min(3,h)); BH.h=h; }
addEventListener('pagehide',()=>bhEnd('leave')); addEventListener('hashchange',()=>{ if(!/^#\/(ng\/rk3\/p\/|ng\/dz|ig)/.test(location.hash)) bhEnd('leave'); });


function step(o){ try{ if(!o||o.k==null||o.k<0||!(o.n>0)||o.k>=o.n||!/^(watch|try|dz|sol)$/.test(o.m)) return false;
  const now=Date.now(), x={t:String(o.t),sd:String(o.sd),k:o.k|0,n:o.n|0,m:o.m,h:Math.max(0,o.h|0)}, p=STP.last; if(o.p>0) x.p=Math.min(9,o.p|0);   /* p — часть задания («а», «б»…), k и n — внутри неё */
  const same=p&&p.t===x.t&&p.sd===x.sd&&p.m===x.m;
  if(same&&p.k===x.k&&(p.p|0)===(x.p|0)){ bhHint(x.h); BH.rp++; p.h=x.h; return false; }
  if(same) x.s=Math.min(CAP,Math.max(0,Math.round((now-p.at)/1000)));
  bhEnd('adv'); ev('stp',x); bhBegin(x); const prev=p; STP.last=Object.assign({at:now,ctx:o.ctx||null},x);
  const fk=x.t+'|'+x.sd+'|'+x.m+(x.p?'|'+x.p:''); if(x.k===x.n-1&&!STP.fin[fk]){ STP.fin[fk]=1; ev('fin',Object.assign({t:x.t,sd:x.sd,n:x.n,m:x.m},x.p?{p:x.p}:{})); }
  STL.forEach(f=>{ try{ f(STP.last,prev); }catch(e){} }); return true; }catch(e){ return false; } }
const onStep=f=>{ if(typeof f==='function') STL.push(f); };

self.LABC={ev,arm,pick,on,stepPick,stepOn,lid,flush,sent,step,onStep,cur:()=>STP.last,_tick:tick,_idle:v=>{ idle=v; }};
})();
