/* ═══════════ Ставки на экране подготовки к ДЗ начерта (08.12): e15-dzstuck, e16-dzq, e17-dzplan ═══════════
   Где: только #/prep/ngN/<тема> (new/prepdz.js, «Шаг k из N»). В РК3 ничего не трогает. Ветвь off — сайт как до ставок: ни одного нового элемента.
   Подключение — три места: prepdz.js зовёт DZBETS.paint(c) после каждой отрисовки шага, DZBETS.nav(d) при смене шага и DZBETS.hold() перед
   переходом по касанию чертежа; rk3tutor.js спрашивает DZBETS.fab() — показать ли звезду наставника на этой странице (раньше её здесь не было).
   Всё новое — через наставника: его звезда мягко загорается (TUTORGLOW.glow, new/tutorstar.js), по нажатию окно наставника отвечает (RK3T.lk).
   Одно свечение за раз, новых кнопок и плашек нет. Вопросы e16 — в один тап, без клавиатуры (стиль «Смотрю» РК3, H3).
   Ветви: LABC.pick/on (new/lab.js) — по студенту (e15, e17), LABC.stepPick — по шагу (e16). Для показа: localStorage lab_force_<id> = ветвь.
     e15-dzstuck  on: свечение «Застрял? Подскажу, что здесь строим» — на шаге ≥ 90 с без действий или «назад-вперёд» дважды за 60 с;
                  нажатие — в окне наставника: что здесь строим и зачем (условие и подпись шага). Раз на вариант. Вкладка не видна — таймер стоит.
                  События dzs {t, sd, k, a: sig|show|go|no}: sig — в обеих ветвях, show/go/no — только в on.
     e16-dzq      none — как сейчас; next — вместо «Дальше →»: «Что строим дальше?» и 3 варианта, любой тап открывает следующий шаг, есть «Пропустить»;
                  why — под подписью тихая строка «Почему так?» и 3 варианта, шаг не блокируется. Варианты — подписи шагов этой темы (collect).
                  События dzq {t, sd, k, arm, a: show|pick|skip, ok}; нет трёх разных подписей — шаг без вопроса, событие a:'nq'.
     e17-dzplan   on: на последнем шаге блока (блок засчитан) свечение «Завтра повторим: <тема>»; нажатие — в окне наставника план одной строкой.
                  События dzp {t, a: show|go|no}.
     Пробы памяти (решение владельца 08.12, одинаковые во всех ветвях, не блокируют решение, не больше 3 за заход, не больше одной на шаг):
       meet  — первая встреча шага с тем же приёмом (sk), что студент уже проходил в другой теме ≥ 1 ч назад: перед подписью шага «Что здесь строим?» и 3 варианта;
       later — первый шаг нового захода, ≥ 6 ч после последнего: свечение «Вспомнишь, что строили в прошлый раз?», по нажатию в окне наставника 1–3 вопроса
               по шагам прошлого захода. Не нажал — ничего. События dzt {t, sd, k, sk, ok, kind: meet|later}. Приём sk — c.sk из prepdz.js
               (метка регистратора s.sk/s.tag, пока её нет — первая новая роль на чертеже шага).
       История — localStorage dzb_hist: шаги, их ветвь e16 и подписи вариантов; хранится только в этом браузере. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const E15='e15-dzstuck', E16='e16-dzq', E17='e17-dzplan';
const IDLE=90, WIN=60000;               /* e15: секунд без действий; окно «назад-вперёд», мс */
let now=()=>Date.now();
const LB=()=>window.LABC||null;
const ev=(e,o)=>{ try{ const L=LB(); if(L&&L.ev) L.ev(e,o); }catch(x){} };
const exists=id=>{ try{ const L=window.LAB; return !!(L&&L.byId&&L.byId(id)); }catch(x){ return false; } };
const pick=id=>{ try{ const L=LB(); return L&&L.pick?L.pick(id):null; }catch(x){ return null; } };
const isOn=id=>{ try{ const L=LB(); return !!(L&&L.on&&L.on(id)===true); }catch(x){ return false; } };
const stepArm=(id,t,sd,k)=>{ try{ const L=LB(); return L&&L.stepPick?L.stepPick(id,t,sd,k):null; }catch(x){ return null; } };
const onPage=()=>/^#\/prep\/ng\d+\/[a-z0-9_-]+\/?$/i.test(location.hash||'');

/* ── состояние экрана: один шаг одной темы ── */
const S={active:0,cur:null,sd:'',k:'',t:'',i:0,N:0,idle:0,navs:[],sig:{},shown:{},ans:{},c:null,pend:0};
const SDS=typeof WeakMap==='function'?new WeakMap():null, rnd36=()=>Math.floor(Math.random()*0x7fffffff).toString(36);
const sdOf=cur=>{ if(!cur||typeof cur!=='object') return rnd36(); let v=SDS&&SDS.get(cur); if(!v){ v=rnd36(); if(SDS) SDS.set(cur,v); } return v; };

/* ── варианты ответа (e16) ──
   Верный — из подписи нужного шага, два неверных — из подписей других шагов той же темы (сначала ещё не виденных).
   Подпись сокращается до короткой фразы. Меньше трёх разных вариантов — null (шаг без вопроса). Место верного — по зерну sd. */
const short=s=>{ s=String(s||'').replace(/\s+/g,' ').trim(); if(s.length<=70) return s; const cut=s.slice(0,70), m=cut.search(/[,;:—–]\s[^,;:—–]*$/);
  return (m>20?cut.slice(0,m):cut.replace(/\s\S*$/,''))+'…'; };
const hs=s=>{ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; };
function collect(caps,target,cur,sd){ try{ if(!Array.isArray(caps)||target<0||target>=caps.length) return null;
  const good=short(caps[target]); if(!good) return null; const seen=new Set([good]), wrong=[], order=[];
  for(let j=0;j<caps.length;j++) if(j!==target) order.push(j);
  order.sort((a,b)=>(a>cur)===(b>cur)?hs(sd+':'+a)-hs(sd+':'+b):(a>cur?-1:1));
  for(const j of order){ const t=short(caps[j]); if(t&&!seen.has(t)){ seen.add(t); wrong.push(t); if(wrong.length===2) break; } }
  if(wrong.length<2) return null;
  const c=hs(sd+'|'+target)%3; wrong.splice(c,0,good);
  return {o:wrong,c}; }catch(x){ return null; } }

/* ── стили (один раз): язык карточек Лаборатории — --line, --surf, --ink, --grn, --red ── */
function css(){ try{ if(document.getElementById('dzbCss')) return; const s=document.createElement('style'); s.id='dzbCss'; s.textContent=
  '.dzb-q{display:block;animation:dzbIn .3s ease-out;color:var(--ink,#222);font:500 14px/1.4 var(--sans,system-ui)}'
 +'.dzb-h{margin:0 0 6px;font:700 13px/1.3 var(--sans,system-ui);color:var(--ink,#222)}.dzb-h.ok{color:var(--grn,#1e8a4c)}.dzb-h.no{color:var(--mut,#667)}'
 +'.dzb-o{display:grid;gap:6px}.dzb-o button{text-align:left;min-height:40px;padding:7px 12px;border-radius:12px;border:1px solid var(--line,#ccd);background:var(--surf,#fff);color:var(--ink,#222);font:500 13.5px/1.3 var(--sans,system-ui);cursor:pointer}'
 +'.dzb-o button b{display:inline!important;color:var(--mut,#667);margin-right:5px}.dzb-o button.right{border-color:var(--grn,#1e8a4c);box-shadow:inset 0 0 0 1px var(--grn,#1e8a4c)}.dzb-o button.wrong{border-color:var(--red,#c0392b);opacity:.8}.dzb-o button[disabled]{cursor:default}'
 +'.dzb-r{display:flex;gap:8px;align-items:center;margin-top:6px}.dzb-r button{height:34px;padding:0 10px;border-radius:10px;border:0;background:transparent;color:var(--mut,#667);font:600 13px var(--sans,system-ui);cursor:pointer}'
 +'.dzb-r button[disabled]{opacity:.4;cursor:default}'
 +'.dzb-why{margin-top:8px!important;padding-top:7px;border-top:1px dashed var(--line,#ccd)}.dzb-why .dzb-h{font-weight:600;color:var(--mut,#667)}'
 +'.dzb-lq{margin:8px 0 0}.dzb-lq p{margin:0 0 6px}.dzb-lq .dzb-o button{width:100%}'
 +'.pdz-step .rk3-sb.dzb-qon{display:block!important}'
 +'.pdz-step .rkp-solt.dzb-has{height:auto!important;max-height:none!important;overflow:visible!important}'
 +'@keyframes dzbIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.dzb-q{animation:none}}';
  document.head.appendChild(s); }catch(x){} }

/* ── e16: вопросы ── */
const L3='АБВ', qKey=k=>S.sd+':'+k;
const optsHTML=Q=>Q.o.map((t,i)=>`<button type="button" data-dzbo="${i}"><b>${L3[i]}.</b>${esc(t)}</button>`).join('');
function askQ(c,arm,Q,box,after){ const k=c.i, key=qKey(k); let ans=0;
  const fin=(a,i)=>{ if(ans) return; ans=1; S.ans[key]=1; const ok=i===Q.c?1:0;
    if(a==='pick'){ box.querySelectorAll('[data-dzbo]').forEach((b,n)=>{ b.disabled=true; if(n===Q.c) b.classList.add('right'); else if(n===i) b.classList.add('wrong'); });
      const h=box.querySelector('.dzb-h'); if(h){ h.textContent=ok?'✓ Верно':'Не совсем — верный подсвечен'; h.classList.add(ok?'ok':'no'); } }
    else box.querySelectorAll('[data-dzbo]').forEach(b=>{ b.disabled=true; });
    ev('dzq',{t:c.id,sd:S.sd,k,arm,a,ok:a==='pick'?ok:null});
    if(after) setTimeout(()=>{ if(S.cur===c.cur&&S.i===k) after(); },a==='pick'?900:0); };
  box.addEventListener('click',e=>{ const b=e.target.closest('[data-dzbo]'); if(b){ fin('pick',+b.dataset.dzbo); return; } if(e.target.closest('[data-dzbskip]')) fin('skip',-1); });
  ev('dzq',{t:c.id,sd:S.sd,k,arm,a:'show',ok:null}); }
function question(c){ const k=c.i, key=qKey(k); if(S.ans[key]) return;
  const arm=stepArm(E16,c.id,S.sd,k); if(arm!=='next'&&arm!=='why') return;
  if(arm==='next'&&(c.last||k+1>=c.caps.length)) return;
  const Q=collect(c.caps,arm==='next'?k+1:k,k,S.sd);
  if(!Q){ if(!S.shown['nq'+key]){ S.shown['nq'+key]=1; ev('dzq',{t:c.id,sd:S.sd,k,arm,a:'nq',ok:null}); } return; }
  css(); const box=document.createElement('div');
  if(arm==='next'){
    box.className='dzb-q'; box.setAttribute('data-dzbq','next');
    box.innerHTML=`<p class="dzb-h">Что строим дальше?</p><div class="dzb-o">${optsHTML(Q)}</div><div class="dzb-r"><button type="button" data-sstep="-1"${k?'':' disabled'}>← Назад</button><button type="button" data-dzbskip>Пропустить</button></div>`;
    c.sb.innerHTML=''; c.sb.classList.add('dzb-qon'); c.sb.appendChild(box); askQ(c,arm,Q,box,c.adv); return; }
  box.className='dzb-q dzb-why'; box.setAttribute('data-dzbq','why');
  box.innerHTML=`<p class="dzb-h">Почему так?</p><div class="dzb-o">${optsHTML(Q)}</div>`;
  c.solt.classList.add('dzb-has'); c.solt.appendChild(box); askQ(c,arm,Q,box,null); }

/* ── e15: сигнал «застрял» ── */
const reset=()=>{ S.idle=0; };
['pointerdown','keydown','wheel','touchstart'].forEach(t=>{ try{ addEventListener(t,reset,{passive:true,capture:true}); }catch(x){} });
/* «назад-вперёд» дважды за 60 с: две пары (назад, потом вперёд), от первого «назад» первой пары до последнего «вперёд» второй — не больше WIN */
function pairs(navs,t){ const P=[]; for(let i=1;i<navs.length;i++) if(navs[i].d>0&&navs[i-1].d<0) P.push({a:navs[i-1].t,b:navs[i].t});
  for(let j=1;j<P.length;j++) if(P[j].b-P[j-1].a<=WIN&&t-P[j-1].a<=WIN) return 2; return Math.min(P.length,1); }
function nav(d){ try{ if(!S.active) return; const t=now(); S.navs.push({t,d}); S.navs=S.navs.filter(x=>t-x.t<=WIN*2); S.idle=0; }catch(x){} }
const glowOk=()=>{ try{ return !!(window.TUTORGLOW&&TUTORGLOW.can&&TUTORGLOW.can()); }catch(x){ return false; } };
const syncTutor=()=>{ try{ if(window.RK3T&&RK3T.sync) RK3T.sync(); }catch(x){} };
/* звезда на телефоне стояла бы на кнопке «Дальше» — поднимаем её на ряд выше, над кнопками */
function fabCss(){ try{ if(document.getElementById('dzbFab')) return; const t=document.createElement('style'); t.id='dzbFab';
  t.textContent='@media(max-width:899px){html.dzb-fab .rk3t-fab{bottom:calc(var(--tabh,64px) + 86px + env(safe-area-inset-bottom))!important}}'; document.head.appendChild(t); }catch(x){} }
function fab(){ let r=false; try{ r=!!(S.active&&onPage()&&(isOn(E15)||(S.c&&S.c.last&&isOn(E17))||!!S.laterWant)); if(r) fabCss(); document.documentElement.classList.toggle('dzb-fab',r); }catch(x){ r=false; } return r; }
const ctxText=c=>{ const f=c.task&&c.task.find, g=c.task&&c.task.given;
  return '<p><b>Что здесь строим.</b> '+(f?esc(f)+'.':esc(c.title)+'.')+(g?' Дано: '+esc(g)+'.':'')+'</p>'
    +'<p><b>Этот шаг ('+(c.i+1)+' из '+c.N+').</b> '+esc(c.caps[c.i]||'')+'</p>'
    +(c.why?'<p><b>Зачем.</b> '+esc(c.why)+'</p>':''); };
function tellStuck(c){ try{ const R=window.RK3T; if(!R||!R.lk) return; const h=ctxText(c); R.lk({q:'Что здесь строим и зачем?',h,hs:h}); }catch(x){} }
function tryStuck(){ const c=S.c, key='s'+S.sd; if(!c||S.shown[key]) return;
  if(!isOn(E15)) return; syncTutor(); if(!glowOk()) return;
  const k=c.i, id=c.id, sd=S.sd; let ok=false;
  try{ ok=TUTORGLOW.glow({id:'dzs:'+sd,text:'Застрял? Подскажу, что здесь строим',go:'Подскажи',no:'Не сейчас',
    onShow:()=>ev('dzs',{t:id,sd,k,a:'show'}),
    onGo:()=>{ ev('dzs',{t:id,sd,k,a:'go'}); tellStuck(S.c&&S.c.cur===c.cur?S.c:c); },
    onNo:()=>ev('dzs',{t:id,sd,k,a:'no'})}); }catch(x){ ok=false; }
  if(ok) S.shown[key]=1; }
function tick(){ try{ if(!S.active||!S.c) return; if(!onPage()){ S.active=0; return; }
  if(document.visibilityState!=='visible') return;   /* вкладка не видна — таймер стоит */
  if(S.laterWant&&!S.laterShown) tryLater();
  if(!exists(E15)||pick(E15)==null) return;
  S.idle++; const c=S.c;
  if(!S.pend&&(S.idle>=IDLE||pairs(S.navs,now())>=2)){ S.pend=1; if(!S.sig['s'+S.sd]){ S.sig['s'+S.sd]=1; ev('dzs',{t:c.id,sd:S.sd,k:c.i,a:'sig'}); } }
  if(S.pend) tryStuck(); }catch(x){} }
setInterval(tick,1000);
addEventListener('hashchange',()=>{ if(!onPage()) S.active=0; });

/* ── e17: завтрашний план ── */
function tomorrow(c){ try{ const P=window.PREP; let name='';
  /* от движка повторения (PREP.status === 'due'): сначала темы этого ДЗ, потом любая; нет — следующий навык */
  const plan=P&&P.PLANS&&P.PLANS[c.k];
  if(P&&P.status){ if(plan) for(const s of plan.skills){ if(s.topic&&s.topic!==c.id&&P.status(s.topic)==='due'){ name=s.t; break; } }
    if(!name&&P.TOPICS) for(const id of Object.keys(P.TOPICS)){ if(id!==c.id&&P.status(id)==='due'){ const T=P.TOPICS[id]; name=(T&&(T.title||T.t||T.name))||''; if(name) break; } } }
  if(!name&&c.nxt) name=c.nxt.t;
  return name||''; }catch(x){ return ''; } }
function tellPlan(name){ try{ const R=window.RK3T; if(!R||!R.lk) return; const h='<p>Завтра, минут на десять: <b>'+esc(name)+'</b> — один блок, потом задание.</p>'; R.lk({q:'Что завтра?',h,hs:h}); }catch(x){} }
function plan(c){ if(!c.last||!c.done||S.shown['p'+c.id]||!exists(E17)||pick(E17)==null||!isOn(E17)) return;
  const name=tomorrow(c); if(!name) return; syncTutor(); if(!glowOk()) return; const id=c.id; let ok=false;
  try{ ok=TUTORGLOW.glow({id:'dzp:'+c.k+':'+id,text:'Завтра повторим: '+name,go:'Покажи план',no:'Не сейчас',
    onShow:()=>ev('dzp',{t:id,a:'show'}),onGo:()=>{ ev('dzp',{t:id,a:'go'}); tellPlan(name); },onNo:()=>ev('dzp',{t:id,a:'no'})}); }catch(x){ ok=false; }
  if(ok) S.shown['p'+id]=1; }

/* ── пробы памяти: история шагов и вопросы meet / later ── */
const HK='dzb_hist', HOUR=36e5, PROBE_MAX=3;
const lsg=k=>{ try{ return localStorage.getItem(k); }catch(x){ return null; } }, lss=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(x){} };
const ssg=k=>{ try{ return sessionStorage.getItem(k); }catch(x){ return null; } }, sss=(k,v)=>{ try{ sessionStorage.setItem(k,v); }catch(x){} };
const hist=()=>{ try{ const o=JSON.parse(lsg(HK)||'{}'); return o&&typeof o==='object'?o:{}; }catch(x){ return {}; } };
function histSave(h){ try{ const ks=Object.keys(h).sort((a,b)=>h[b].at-h[a].at).slice(0,40), o={}; ks.forEach(k=>o[k]=h[k]); lss(HK,JSON.stringify(o)); }catch(x){} }
const sesId=()=>{ let v=ssg('dzb_ses'); if(!v){ v=rnd36(); sss('dzb_ses',v); S.newSes=1; } return v; };
const probes=()=>+(ssg('dzb_pn')||0), probed=()=>sss('dzb_pn',String(probes()+1));
function record(c){ const h=hist(), key=c.id+':'+c.i, old=h[key], t=now(), Q=collect(c.caps,c.i,c.i,S.sd);
  const first=!old; const e=Object.assign({},old||{},{t:c.id,k:c.i,sk:c.sk||'',at:t,ses:sesId(),sd:S.sd,tt:short(c.title),cap:short(c.caps[c.i]),
    alts:Q?Q.o.filter((_,i)=>i!==Q.c):(old&&old.alts)||[],arm:stepArm(E16,c.id,S.sd,c.i)||''});
  h[key]=e; histSave(h); return {h,first,e,key}; }
const dtEv=(c,sk,ok,kind)=>ev('dzt',{t:c.id||c.t,sd:c.sd||S.sd,k:c.i!=null?c.i:c.k,sk:sk||'',ok,kind});
function meet(c,R){ if(!c.sk||!R.first||probes()>=PROBE_MAX||R.e.pr) return false;
  const h=R.h, t=now(); if(!Object.keys(h).some(k=>{ const x=h[k]; return x.sk===c.sk&&x.t!==c.id&&t-x.at>=HOUR; })) return false;
  const Q=collect(c.caps,c.i,c.i,S.sd); if(!Q) return false;
  R.e.pr=1; histSave(h); probed(); css();
  const orig=c.solt.innerHTML, box=document.createElement('div'); box.className='dzb-q'; box.setAttribute('data-dzbq','meet');
  box.innerHTML=`<p class="dzb-h">Что здесь строим?</p><div class="dzb-o">${optsHTML(Q)}</div><div class="dzb-r"><button type="button" data-dzbskip>Пропустить</button></div>`;
  c.solt.innerHTML=''; c.solt.classList.add('dzb-has'); c.solt.appendChild(box); let ans=0;
  const back=()=>{ if(S.c===c){ c.solt.innerHTML=orig; c.solt.classList.remove('dzb-has'); } };
  box.addEventListener('click',e=>{ if(ans) return; const b=e.target.closest('[data-dzbo]'), sk=e.target.closest('[data-dzbskip]'); if(!b&&!sk) return; ans=1;
    if(b){ const i=+b.dataset.dzbo, ok=i===Q.c?1:0; box.querySelectorAll('[data-dzbo]').forEach((x,n)=>{ x.disabled=true; if(n===Q.c) x.classList.add('right'); else if(n===i) x.classList.add('wrong'); });
      const hh=box.querySelector('.dzb-h'); if(hh){ hh.textContent=ok?'✓ Верно':'Не совсем — верный подсвечен'; hh.classList.add(ok?'ok':'no'); }
      dtEv(c,c.sk,ok,'meet'); setTimeout(back,1100); }
    else { dtEv(c,c.sk,null,'meet'); back(); } });
  return true; }
/* later: вопросы по шагам прошлого захода — в окне наставника, одним сообщением */
function laterSet(h){ const cur=ssg('dzb_ses'), all=Object.keys(h).map(k=>h[k]).filter(x=>x.ses!==cur&&x.cap&&(x.alts||[]).length>=2);
  if(!all.length) return null; const last=all.reduce((a,b)=>b.at>a.at?b:a), grp=all.filter(x=>x.ses===last.ses).sort((a,b)=>a.at-b.at);
  const seen=new Set(), out=[]; for(const x of grp.reverse()){ if(seen.has(x.t)&&grp.length>3) continue; seen.add(x.t); out.push(x); if(out.length===3) break; }
  return {last,items:out.reverse()}; }
function laterHTML(items){ return items.map((x,qi)=>{ const c=hs(x.sd+'|'+x.k)%3, o=x.alts.slice(0,2); o.splice(c,0,x.cap);
  return `<div class="dzb-lq" data-lq="${qi}"><p><b>${esc(x.tt||'Шаг')} · шаг ${x.k+1}.</b> Что строили?</p><div class="dzb-o">${o.map((t,i)=>`<button type="button" data-lqo="${qi}:${i}" data-c="${c}"><b>${L3[i]}.</b>${esc(t)}</button>`).join('')}</div></div>`; }).join(''); }
function laterAsk(L){ try{ const R=window.RK3T; if(!R||!R.lk) return; css(); const h='<p>Вспомним, что строили в прошлый раз:</p>'+laterHTML(L.items), done={};
  R.lk({q:'Вспомню, что строили',h,hs:'<p>Вспомним, что строили в прошлый раз.</p>',bind:host=>{ try{ if(!host) return;
    host.querySelectorAll('[data-lqo]').forEach(b=>{ b.onclick=()=>{ const [qi,i]=b.dataset.lqo.split(':').map(Number), c=+b.dataset.c; if(done[qi]) return; done[qi]=1; const x=L.items[qi];
      host.querySelectorAll('[data-lqo^="'+qi+':"]').forEach((y,n)=>{ y.disabled=true; if(n===c) y.classList.add('right'); else if(n===i) y.classList.add('wrong'); });
      dtEv({t:x.t,sd:x.sd,k:x.k},x.sk,i===c?1:0,'later'); }; }); }catch(x){} }}); }catch(x){} }
function later(c){ try{ if(!S.newSes||S.laterDone) return; S.laterDone=1; if(probes()>=PROBE_MAX) return;
  const h=S.h0; if(!h) return; const L=laterSet(h); if(!L||now()-L.last.at<6*HOUR) return; S.laterWant=L; S.laterTry=1; }catch(x){} }
function tryLater(){ const L=S.laterWant; if(!L||S.laterShown) return; syncTutor(); if(!glowOk()) return;
  let ok=false; try{ ok=TUTORGLOW.glow({id:'dzt:later:'+new Date(now()).toDateString(),text:'Вспомнишь, что строили в прошлый раз?',go:'Вспомню',no:'Не сейчас',
    onGo:()=>{ probed(); S.laterWant=null; laterAsk(L); },onNo:()=>{ S.laterWant=null; syncTutor(); },onExpire:()=>{ S.laterWant=null; syncTutor(); }}); }catch(x){ ok=false; }
  if(ok) S.laterShown=1; }

/* ── вход из prepdz.js ──
   c = {cur (объект варианта), k (ДЗ), id (тема), i, N, caps[], last, done, title, task{find,given}, why, nxt{t}, solt, sb, adv()} */
function paint(c){ try{ if(!c||!c.id) return;
  const sd=sdOf(c.cur); if(S.cur!==c.cur){ S.sig={}; S.shown={}; S.ans={}; S.navs=[]; }
  try{ c.solt.classList.remove('dzb-has'); }catch(x){}
  S.cur=c.cur; S.sd=sd; S.t=c.id; S.k=c.k; S.i=c.i; S.N=c.N; S.c=c; S.active=1; S.idle=0; S.pend=0;
  if(!exists(E15)&&!exists(E16)&&!exists(E17)) return;
  if(!S.h0) S.h0=hist();   /* что было ДО этого захода — для later */
  const R0=record(c); later(c);
  setTimeout(()=>{ if(S.c!==c) return; if(fab()||S.laterWant) syncTutor(); const m=meet(c,R0); if(!m) question(c); plan(c); tryLater(); },0);
}catch(x){} }
/* касание чертежа не должно проскакивать вопрос «Что строим дальше?» */
function hold(){ try{ return !!(S.active&&document.querySelector('[data-dzbq="next"]')&&!S.ans[qKey(S.i)]); }catch(x){ return false; } }

window.DZBETS={paint,nav,fab,hold,
  _:{record,meet,later,tryLater,laterSet,hist,collect,short,pairs,S,tick,tomorrow,question,plan,tryStuck,setNow:f=>{ now=f; },E:{E15,E16,E17}}};
})();
