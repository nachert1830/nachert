/* ═══════════ Подготовка к ДЗ: «Угадай шаг», «Объясни шаг», тест-пробы и ставки e15/e17 (08.12) ═══════════
   Контракт — docs/lab/BETS-SPEC.md (§2 события, §3 ставки, §3а метка приёма и пробы); метка приёма — lk/lib/priyom.js (PRIYOM).
   Где: только #/prep/ngN/<навык> (new/prepdz.js, «Шаг k из N»). В РК3 ничего не трогает. Ветвь none/off — сайт как до ставок.
   Подключение: prepdz.js зовёт DZBETS.paint(c) после отрисовки шага, DZBETS.nav(d) при смене шага, DZBETS.hold() перед переходом по касанию
   чертежа; rk3tutor.js спрашивает DZBETS.fab() — показать ли звезду наставника на этой странице. Всё новое — через наставника (TUTORGLOW, RK3T.lk).
   Одно свечение за раз, новых кнопок нет, ввода с клавиатуры нет, решение ничто не блокирует. t — «ngN:навык», sd — CUR.sd из prepdz.js (общий с stp).
   e16-dzq (ветвь шага LABC.stepPick): none — как сейчас; next — вместо «Дальше →» «Что строим дальше?» и 3 варианта; why — под подписью «Почему так?».
     Шаг годен, только если собираются ОБА вопроса (годность не зависит от ветви); годный шаг — dzq a:'show' во ВСЕХ ветвях, негодный — без вопроса и без события.
   Тест-пробы «Что здесь строим?» (dzt, одинаковы во всех ветвях, не больше 3 за заход, не больше одной на приём/шаг):
     meet — первая встреча приёма (sk) в другом навыке ≥ 1 ч после знакомства; delay — новый заход ≥ 6 ч: свечение «Вспомнишь, что строили в прошлый раз?»
     (только если кнопка наставника на странице уже есть; новых кнопок для неё не добавляем), в окне наставника 1–3 вопроса по шагам прошлого захода, поровну из ветвей;
     end — последний шаг варианта, рядом с «Главным»: «Проверь себя», 2 вопроса по шагам этого варианта (один из ветви с вопросом, один из none): мини-чертёж до построения.
   e15-dzstuck (ветвь LABC.pick): сигнал — ≥ 90 с на шаге без действий или назад-вперёд дважды за 60 с (dzstk sig idle|back, a sig — в обеих ветвях);
     on: свечение «Застрял? Подскажу, что здесь строим» (show/go/no), нажатие — в окне наставника что здесь строим и зачем.
   e17-dzplan (LABC.pick): on, последний шаг засчитанного навыка — свечение «Завтра повторим: <тема>» (dzpl show/go/no), нажатие — план одной строкой.
   dzout {t,sd,k} — ушёл со страницы шага (для ограничителя e15). Для показа: localStorage lab_force_<id> = ветвь. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const E15='e15-dzstuck', E16='e16-dzq', E17='e17-dzplan';
const IDLE=90, WIN=60000, HOUR=36e5, PROBE_MAX=3;
let now=()=>Date.now();
const LB=()=>window.LABC||null;
const ev=(e,o)=>{ try{ const L=LB(); if(L&&L.ev) L.ev(e,o); }catch(x){} };
const flush=()=>{ try{ const L=LB(); if(L&&L.flush) L.flush(); }catch(x){} };
const exists=id=>{ try{ const L=window.LAB; return !!(L&&L.byId&&L.byId(id)); }catch(x){ return false; } };
const pick=id=>{ try{ const L=LB(); return L&&L.pick?L.pick(id):null; }catch(x){ return null; } };
const isOn=id=>{ try{ const L=LB(); return !!(L&&L.on&&L.on(id)===true); }catch(x){ return false; } };
const stepArm=(id,t,sd,k)=>{ try{ const L=LB(); return L&&L.stepPick?L.stepPick(id,t,sd,k):null; }catch(x){ return null; } };
const onPage=()=>/^#\/prep\/(ng|ig)\d+\/[a-z0-9_-]+\/?$/i.test(location.hash||'');
const PR=()=>window.PRIYOM&&PRIYOM.label&&PRIYOM.options?PRIYOM:null;
const lsg=k=>{ try{ return localStorage.getItem(k); }catch(x){ return null; } }, lss=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(x){} };
const ssg=k=>{ try{ return sessionStorage.getItem(k); }catch(x){ return null; } }, sss=(k,v)=>{ try{ sessionStorage.setItem(k,v); }catch(x){} };
const jget=(k,d)=>{ try{ const o=JSON.parse(lsg(k)||'null'); return o&&typeof o==='object'?o:d; }catch(x){ return d; } };

/* ── состояние страницы ── */
const S={active:0,cur:null,sd:'',t:'',i:0,idle:0,navs:[],sig:{},shown:{},ans:{},c:null,pend:0,shownQ:{},V:{},newSes:0,h0:null};
const rnd36=()=>Math.floor(Math.random()*0x7fffffff).toString(36);
const sdOf=cur=>{ if(cur&&typeof cur==='object'){ if(!cur.sd) cur.sd=rnd36(); return String(cur.sd); } return rnd36(); };
const tOf=c=>c.k+':'+c.id;

/* ── варианты ответа ── */
const short=s=>{ s=String(s||'').replace(/\s+/g,' ').trim(); if(s.length<=70) return s; const cut=s.slice(0,70), m=cut.search(/[,;:—–]\s[^,;:—–]*$/);
  return (m>20?cut.slice(0,m):cut.replace(/\s\S*$/,''))+'…'; };
const part=s=>{ const m=String(s||'').split(/\s[—–]\s/); return m.length>1?m.slice(1).join(' — ').trim():''; };
const hs=s=>{ s=String(s); let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; };
/* верный + два неверных из texts (повторы и верный пропускаются), порядок и место верного — по seed; не собрать — null */
function three(right,texts,seed){ right=String(right||'').trim(); if(!right) return null; const seen=new Set([right]), w=[];
  texts.map(x=>String(x||'').trim()).filter(Boolean).sort((a,b)=>hs(seed+'|'+a)-hs(seed+'|'+b)).forEach(x=>{ if(w.length<2&&!seen.has(x)){ seen.add(x); w.push(x); } });
  if(w.length<2) return null; const c=hs(seed+'|pos')%3; w.splice(c,0,right); return {o:w,c}; }
/* подписи шагов других навыков того же ДЗ (BETS-SPEC §3а): [{cap, sk, topic, k}] */
function poolOf(c){ if(c.pool) return c.pool; const out=[]; try{ const P=window.PREP, plan=P.PLANS[c.k], R=PR();
  plan.skills.forEach(s=>{ if(!s.topic||s.topic===c.id) return; const T=P.TOPICS[s.topic]; if(T&&T.watch&&T.watch.steps) T.watch.steps.forEach((st,i)=>out.push({cap:st.cap,topic:s.topic,k:i,sk:R?R.label(st.cap,s.topic,i):''})); }); }catch(x){} return out; }
const nextQ=(c,pool,seed)=>c.i+1<c.caps.length?three(short(c.caps[c.i+1]),pool.map(x=>short(x.cap)),seed+'|n'):null;
const whyQ=(c,pool,seed)=>{ const r=part(c.caps[c.i]); return r?three(short(r),pool.map(x=>part(x.cap)).filter(Boolean).map(short),seed+'|w'):null; };
/* шаг годен, только если собираются оба вопроса */
function eligible(c){ try{ if(c.last) return null; const p=poolOf(c), n=nextQ(c,p,S.sd+':'+c.i), w=whyQ(c,p,S.sd+':'+c.i); return n&&w?{n,w}:null; }catch(x){ return null; } }

/* ── стили (один раз) ── */
function css(){ try{ if(document.getElementById('dzbCss')) return; const s=document.createElement('style'); s.id='dzbCss'; s.textContent=
  '.dzb-q{display:block;animation:dzbIn .3s ease-out;color:var(--ink,#222);font:500 14px/1.4 var(--sans,system-ui)}'
 +'.dzb-h{margin:0 0 6px;font:700 13px/1.3 var(--sans,system-ui);color:var(--ink,#222)}.dzb-h.ok{color:var(--grn,#1e8a4c)}.dzb-h.no{color:var(--mut,#667)}'
 +'.dzb-o{display:grid;gap:6px}.dzb-o button{text-align:left;min-height:40px;padding:7px 12px;border-radius:12px;border:1px solid var(--line,#ccd);background:var(--surf,#fff);color:var(--ink,#222);font:500 13.5px/1.3 var(--sans,system-ui);cursor:pointer}'
 +'.dzb-o button b{display:inline!important;color:var(--mut,#667);margin-right:5px}.dzb-o button.right{border-color:var(--grn,#1e8a4c);box-shadow:inset 0 0 0 1px var(--grn,#1e8a4c)}.dzb-o button.wrong{border-color:var(--red,#c0392b);opacity:.8}.dzb-o button[disabled]{cursor:default}'
 +'.dzb-r{display:flex;gap:8px;align-items:center;margin-top:6px}.dzb-r button{height:34px;padding:0 10px;border-radius:10px;border:0;background:transparent;color:var(--mut,#667);font:600 13px var(--sans,system-ui);cursor:pointer}'
 +'.dzb-r button[disabled]{opacity:.4;cursor:default}'
 +'.dzb-why,.dzb-end{margin-top:8px!important;padding-top:7px;border-top:1px dashed var(--line,#ccd)}.dzb-why .dzb-h,.dzb-end>.dzb-h{font-weight:600;color:var(--mut,#667)}'
 +'.dzb-lq{margin:8px 0 0}.dzb-lq p{margin:0 0 6px}.dzb-lq .dzb-o button{width:100%}'
 +'.dzb-eq{margin:0 0 10px}.dzb-eq .dzb-h{margin:6px 0}.dzb-sheet{height:150px;padding:0!important;margin:0!important;border-radius:12px;overflow:hidden;background:#fff;border:1px solid var(--line,#ccd);display:flex;align-items:center;justify-content:center}.dzb-sheet svg{width:100%;height:100%;display:block}'
 +'.pdz-step .rk3-sb.dzb-qon{display:block!important}'
 +'.pdz-step .rkp-solt.dzb-has{height:auto!important;max-height:none!important;overflow:visible!important}'
 +'@keyframes dzbIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.dzb-q{animation:none}}';
  document.head.appendChild(s); }catch(x){} }
const L3='АБВ';
const optsHTML=Q=>Q.o.map((t,i)=>`<button type="button" data-dzbo="${i}"><b>${L3[i]}.</b>${esc(t)}</button>`).join('');
function mark(box,Q,i){ box.querySelectorAll('[data-dzbo]').forEach((b,n)=>{ b.disabled=true; if(n===Q.c) b.classList.add('right'); else if(n===i) b.classList.add('wrong'); }); }
function verdict(box,ok){ const h=box.querySelector('.dzb-h'); if(h){ h.textContent=ok?'✓ Верно':'Не совсем — верный подсвечен'; h.classList.add(ok?'ok':'no'); } }

/* ── история: приёмы, шаги и заходы (localStorage только в этом браузере) ── */
const FAM='dzb_fam', HK='dzb_hist';
const sesId=()=>{ let v=ssg('dzb_ses'); if(!v){ v=rnd36(); sss('dzb_ses',v); S.newSes=1; } return v; };
const probes=()=>+(ssg('dzb_pn')||0), probed=()=>sss('dzb_pn',String(probes()+1));
function remember(c,sk,arm,opt){ try{ const h=jget(HK,{}), key=tOf(c)+':'+c.i+':'+S.sd;
  h[key]={t:tOf(c),sd:S.sd,k:c.i,sk,cap:c.caps[c.i],arm,at:now(),ses:sesId(),opt:opt||null};
  const ks=Object.keys(h).sort((a,b)=>h[b].at-h[a].at).slice(0,60), o={}; ks.forEach(k=>o[k]=h[k]); lss(HK,JSON.stringify(o));
  S.V[S.sd]=S.V[S.sd]||{}; S.V[S.sd][c.i]={arm,sk,cap:c.caps[c.i],i:c.i}; }catch(x){} }
const dztEv=(c,sk,ok,kind,src)=>ev('dzt',{t:c.t,sd:c.sd,k:c.k,sk:/^s:/.test(sk)?'own':sk,ok,kind,src_t:src.t,src_sd:src.sd,src_k:src.k});

/* ── e16: вопросы на шаге ── */
function bindQ(box,Q,onFin){ let ans=0;
  box.addEventListener('click',e=>{ if(ans) return; const b=e.target.closest('[data-dzbo]'), sk=e.target.closest('[data-dzbskip]'); if(!b&&!sk) return; ans=1;
    if(b){ const i=+b.dataset.dzbo, ok=i===Q.c?1:0; mark(box,Q,i); verdict(box,ok); onFin('pick',ok); } else { box.querySelectorAll('[data-dzbo]').forEach(x=>{ x.disabled=true; }); onFin('skip',null); } }); }
function question(c,arm,E){ const k=c.i, key=S.sd+':'+k; if(S.ans[key]) return;
  const t=tOf(c), q=arm==='next'?E.n:E.w; css(); const box=document.createElement('div');
  const fin=(a,ok)=>{ S.ans[key]=1; ev('dzq',{t,sd:S.sd,k,q:arm,a,ok:a==='pick'?ok:null}); if(arm==='next'&&c.adv) setTimeout(()=>{ if(S.cur===c.cur&&S.i===k) c.adv(); },a==='pick'?900:0); };
  if(arm==='next'){ box.className='dzb-q'; box.setAttribute('data-dzbq','next');
    box.innerHTML=`<p class="dzb-h">Что строим дальше?</p><div class="dzb-o">${optsHTML(q)}</div><div class="dzb-r"><button type="button" data-sstep="-1"${k?'':' disabled'}>← Назад</button><button type="button" data-dzbskip>Пропустить</button></div>`;
    c.sb.innerHTML=''; c.sb.classList.add('dzb-qon'); c.sb.appendChild(box); }
  else { box.className='dzb-q dzb-why'; box.setAttribute('data-dzbq','why'); box.innerHTML=`<p class="dzb-h">Почему так?</p><div class="dzb-o">${optsHTML(q)}</div>`; c.solt.classList.add('dzb-has'); c.solt.appendChild(box); }
  bindQ(box,q,fin); }

/* ── пробы: meet ── */
function probeOpts(c,sk){ const R=PR(); if(!R||!sk||R.own(sk)) return null; const pl=poolOf(c).concat(c.caps.map((cap,i)=>({cap,sk:R.label(cap,c.id,i)})).filter((_,i)=>i!==c.i));
  return R.options(c.caps[c.i],sk,pl,S.sd+':'+c.i+':'+sk); }
function meet(c,sk){ const R=PR(); if(!R||!sk||R.own(sk)||probes()>=PROBE_MAX) return false;
  const fam=jget(FAM,{}), f=fam[sk]; if(!f||f.t===tOf(c)||now()-f.at<HOUR||f.m) return false;
  const Q=probeOpts(c,sk); if(!Q) return false; f.m=1; fam[sk]=f; lss(FAM,JSON.stringify(fam)); probed(); css();
  const orig=c.solt.innerHTML, box=document.createElement('div'); box.className='dzb-q'; box.setAttribute('data-dzbq','meet');
  box.innerHTML=`<p class="dzb-h">Что здесь строим?</p><div class="dzb-o">${optsHTML(Q)}</div><div class="dzb-r"><button type="button" data-dzbskip>Пропустить</button></div>`;
  c.solt.innerHTML=''; c.solt.classList.add('dzb-has'); c.solt.appendChild(box);
  const back=()=>{ if(S.c===c){ c.solt.innerHTML=orig; c.solt.classList.remove('dzb-has'); } };
  const my={t:tOf(c),sd:S.sd,k:c.i};
  bindQ(box,Q,(a,ok)=>{ dztEv(my,sk,ok,'meet',{t:f.t,sd:f.sd,k:f.k}); setTimeout(back,a==='pick'?1100:0); });
  return true; }

/* ── пробы: end («Проверь себя» на последнем шаге) ── */
function endBlock(c){ try{ const R=PR(); if(!R||!c.last||!c.solt||!c.drawAt||S.shown['e'+S.sd]) return; const V=S.V[S.sd]||{};
  const all=Object.keys(V).map(k=>V[k]).filter(x=>x.i<c.i); if(all.length<2) return;
  const ask=all.filter(x=>x.arm==='next'||x.arm==='why'), none=all.filter(x=>x.arm==='none'), r=a=>a[hs(S.sd+'|'+a.length+a[0].i)%a.length];
  let A=ask.length?r(ask):null, B=none.length?r(none):null; const rest=all.filter(x=>x!==A&&x!==B);
  if(!A&&B){ A=rest.length?r(rest):null; } else if(A&&!B){ B=rest.length?r(rest):null; } else if(!A&&!B){ A=r(all); const o=all.filter(x=>x!==A); B=o.length?r(o):null; }
  const picks=[A,B].filter(Boolean); if(picks.length<2) return;
  const pl=poolOf(c).concat(c.caps.map((cap,i)=>({cap,sk:R.label(cap,c.id,i)})));
  const items=picks.map(x=>({x,Q:R.options(x.cap,x.sk,pl,S.sd+':e:'+x.i)})).filter(y=>y.Q); if(items.length<2) return;
  S.shown['e'+S.sd]=1; css(); const box=document.createElement('div'); box.className='dzb-q dzb-end'; box.setAttribute('data-dzbq','end'); const t=tOf(c);
  box.innerHTML='<p class="dzb-h">Проверь себя</p>'+items.map((y,n)=>`<div class="dzb-eq" data-eq="${n}"><div class="sheet pp dzb-sheet"><svg class="pdz-svg dzb-mini" role="img" aria-label="Чертёж до построения: шаг ${y.x.i+1}"></svg></div><p class="dzb-h">Что здесь строили?</p><div class="dzb-o">${optsHTML(y.Q)}</div><div class="dzb-r"><button type="button" data-dzbskip>Пропустить</button></div></div>`).join('');
  c.solt.classList.add('dzb-has'); c.solt.appendChild(box);
  box.querySelectorAll('[data-eq]').forEach((el,n)=>{ const y=items[n]; try{ c.drawAt(el.querySelector('svg'),y.x.i); }catch(x){}
    bindQ(el,y.Q,(a,ok)=>{ el.querySelectorAll('[data-dzbskip]').forEach(b=>b.remove()); dztEv({t,sd:S.sd,k:y.x.i},y.x.sk,ok,'end',{t,sd:S.sd,k:y.x.i}); }); }); }catch(x){} }

/* ── пробы: delay (в начале нового захода, через свечение наставника, если его кнопка уже на странице) ── */
function laterSet(h,cur){ const all=Object.keys(h).map(k=>h[k]).filter(x=>x.ses!==cur&&x.cap&&x.opt&&x.opt.o&&x.sk&&!/^s:/.test(x.sk));
  if(!all.length) return null; const last=all.reduce((a,b)=>b.at>a.at?b:a), grp=all.filter(x=>x.ses===last.ses&&Math.abs(x.at-last.at)<12*HOUR);
  const by={none:[],next:[],why:[]}; grp.forEach(x=>{ (by[x.arm]||by.none).push(x); }); Object.keys(by).forEach(a=>by[a].sort((p,q)=>hs(last.ses+p.t+p.k)-hs(last.ses+q.t+q.k)));
  const out=[]; for(let r=0;out.length<3&&r<3;r++) ['none','next','why'].sort((a,b)=>hs(last.ses+a+r)-hs(last.ses+b+r)).forEach(a=>{ if(out.length<3&&by[a][r]) out.push(by[a][r]); });
  return out.length?{last,items:out}:null; }
function laterAsk(L){ try{ const R=window.RK3T; if(!R||!R.lk) return; css(); const done={};
  const h='<p>Вспомним, что строили в прошлый раз:</p>'+L.items.map((x,qi)=>`<div class="dzb-lq" data-lq="${qi}"><p><b>Шаг ${x.k+1}.</b> Что здесь строили?</p><div class="dzb-o">${x.opt.o.map((t,i)=>`<button type="button" data-lqo="${qi}:${i}"><b>${L3[i]}.</b>${esc(t)}</button>`).join('')}</div></div>`).join('');
  R.lk({q:'Вспомню, что строили',h,hs:'<p>Вспомним, что строили в прошлый раз.</p>',bind:host=>{ try{ if(!host) return;
    host.querySelectorAll('[data-lqo]').forEach(b=>{ b.onclick=()=>{ const [qi,i]=b.dataset.lqo.split(':').map(Number); if(done[qi]) return; done[qi]=1; const x=L.items[qi], ok=i===x.opt.c?1:0;
      host.querySelectorAll('[data-lqo^="'+qi+':"]').forEach((y,n)=>{ y.disabled=true; if(n===x.opt.c) y.classList.add('right'); else if(n===i) y.classList.add('wrong'); });
      probed(); const s=x.t.split(':'); dztEv({t:x.t,sd:x.sd,k:x.k},x.sk,ok,'delay',{t:x.t,sd:x.sd,k:x.k}); }; }); }catch(e){} }}); }catch(x){} }
function later(c){ try{ if(!S.newSes||S.laterDone) return; S.laterDone=1; if(probes()>=PROBE_MAX||!PR()) return;
  const L=S.h0&&laterSet(S.h0,ssg('dzb_ses')); if(!L||now()-L.last.at<6*HOUR) return; S.laterWant=L; }catch(x){} }
function tryLater(){ const L=S.laterWant; if(!L||S.laterShown||!glowOk()) return;   /* кнопки наставника нет — пробы delay нет (новых кнопок не добавляем) */
  let ok=false; try{ ok=TUTORGLOW.glow({id:'dzt:delay:'+new Date(now()).toDateString(),text:'Вспомнишь, что строили в прошлый раз?',go:'Вспомню',no:'Не сейчас',
    onGo:()=>{ S.laterWant=null; laterAsk(L); },onNo:()=>{ S.laterWant=null; },onExpire:()=>{ S.laterWant=null; }}); }catch(x){ ok=false; }
  if(ok) S.laterShown=1; }

/* ── e15: сигнал «застрял» ── */
const reset=()=>{ S.idle=0; };
['pointerdown','keydown','wheel','touchstart','scroll'].forEach(t=>{ try{ addEventListener(t,reset,{passive:true,capture:true}); }catch(x){} });
/* «назад-вперёд» дважды за 60 с: две пары (назад, потом вперёд), от первого «назад» первой пары до последнего «вперёд» второй — не больше WIN */
function pairs(navs,t){ const P=[]; for(let i=1;i<navs.length;i++) if(navs[i].d>0&&navs[i-1].d<0) P.push({a:navs[i-1].t,b:navs[i].t});
  for(let j=1;j<P.length;j++) if(P[j].b-P[j-1].a<=WIN&&t-P[j-1].a<=WIN) return 2; return Math.min(P.length,1); }
function nav(d){ try{ if(!S.active) return; const t=now(); S.navs.push({t,d}); S.navs=S.navs.filter(x=>t-x.t<=WIN*2); S.idle=0; }catch(x){} }
const glowOk=()=>{ try{ return !!(window.TUTORGLOW&&TUTORGLOW.can&&TUTORGLOW.can()); }catch(x){ return false; } };
const syncTutor=()=>{ try{ if(window.RK3T&&RK3T.sync) RK3T.sync(); }catch(x){} };
/* звезда на телефоне стояла бы на кнопке «Дальше» — поднимаем её на ряд выше, над кнопками */
function fabCss(){ try{ if(document.getElementById('dzbFab')) return; const t=document.createElement('style'); t.id='dzbFab';
  t.textContent='@media(max-width:899px){html.dzb-fab .rk3t-fab{bottom:calc(var(--tabh,64px) + 86px + env(safe-area-inset-bottom))!important}}'; document.head.appendChild(t); }catch(x){} }
function fab(){ let r=false; try{ r=!!(S.active&&onPage()&&(isOn(E15)||(S.c&&S.c.last&&isOn(E17)))); if(r) fabCss(); document.documentElement.classList.toggle('dzb-fab',r); }catch(x){ r=false; } return r; }
const ctxText=c=>{ const f=c.task&&c.task.find, g=c.task&&c.task.given;
  return '<p><b>Что здесь строим.</b> '+(f?esc(f)+'.':esc(c.title)+'.')+(g?' Дано: '+esc(g)+'.':'')+'</p>'
    +'<p><b>Этот шаг ('+(c.i+1)+' из '+c.N+').</b> '+esc(c.caps[c.i]||'')+'</p>'+(c.why?'<p><b>Зачем.</b> '+esc(c.why)+'</p>':''); };
function tellStuck(c){ try{ const R=window.RK3T; if(!R||!R.lk) return; const h=ctxText(c); R.lk({q:'Что здесь строим и зачем?',h,hs:h}); }catch(x){} }
function tryStuck(){ const c=S.c, key='s'+S.sd; if(!c||S.shown[key]||!isOn(E15)) return; syncTutor(); if(!glowOk()) return;
  const k=c.i, t=tOf(c), sd=S.sd, sig=S.pend; let ok=false;
  try{ ok=TUTORGLOW.glow({id:'dzs:'+sd,text:'Застрял? Подскажу, что здесь строим',go:'Подскажи',no:'Не сейчас',
    onShow:()=>ev('dzstk',{t,sd,k,sig,a:'show'}),
    onGo:()=>{ ev('dzstk',{t,sd,k,sig,a:'go'}); tellStuck(S.c&&S.c.cur===c.cur?S.c:c); },
    onNo:()=>ev('dzstk',{t,sd,k,sig,a:'no'})}); }catch(x){ ok=false; }
  if(ok) S.shown[key]=1; }
function tick(){ try{ if(!S.active||!S.c) return; if(!onPage()){ leave(); return; }
  if(document.visibilityState!=='visible') return;   /* вкладка не видна — таймер стоит */
  if(S.laterWant&&!S.laterShown) tryLater();
  if(!exists(E15)||pick(E15)==null) return;
  S.idle++; const c=S.c, back=pairs(S.navs,now())>=2;
  if(!S.pend&&(S.idle>=IDLE||back)){ S.pend=back?'back':'idle'; if(!S.sig['s'+S.sd]){ S.sig['s'+S.sd]=1; ev('dzstk',{t:tOf(c),sd:S.sd,k:c.i,sig:S.pend,a:'sig'}); } }
  if(S.pend) tryStuck(); }catch(x){} }
setInterval(tick,1000);
/* ушёл со страницы шага — dzout (ограничитель e15), и сразу в очередь отправки */
function leave(){ try{ if(!S.active||!S.c) return; const c=S.c; S.active=0; ev('dzout',{t:tOf(c),sd:S.sd,k:c.i}); flush(); document.documentElement.classList.remove('dzb-fab'); }catch(x){} }
addEventListener('hashchange',()=>{ if(!onPage()) leave(); }); addEventListener('pagehide',()=>{ leave(); });

/* ── e17: завтрашний план ── */
function tomorrow(c){ try{ const P=window.PREP; let name=''; const plan=P&&P.PLANS&&P.PLANS[c.k];
  if(P&&P.status){ if(plan) for(const s of plan.skills){ if(s.topic&&s.topic!==c.id&&P.status(s.topic)==='due'){ name=s.t; break; } }
    if(!name&&P.TOPICS) for(const id of Object.keys(P.TOPICS)){ if(id!==c.id&&P.status(id)==='due'){ const T=P.TOPICS[id]; name=(T&&(T.title||T.t||T.name))||''; if(name) break; } } }
  if(!name&&c.nxt) name=c.nxt.t;
  return name||''; }catch(x){ return ''; } }
function tellPlan(name){ try{ const R=window.RK3T; if(!R||!R.lk) return; const h='<p>Завтра, минут на десять: <b>'+esc(name)+'</b> — один блок, потом задание.</p>'; R.lk({q:'Что завтра?',h,hs:h}); }catch(x){} }
function plan(c){ if(!c.last||!c.done||S.shown['p'+c.id]||!exists(E17)||pick(E17)==null||!isOn(E17)) return;
  const name=tomorrow(c); if(!name) return; syncTutor(); if(!glowOk()) return; const t=tOf(c); let ok=false;
  try{ ok=TUTORGLOW.glow({id:'dzp:'+t,text:'Завтра повторим: '+name,go:'Покажи план',no:'Не сейчас',
    onShow:()=>ev('dzpl',{t,a:'show'}),onGo:()=>{ ev('dzpl',{t,a:'go'}); tellPlan(name); },onNo:()=>ev('dzpl',{t,a:'no'})}); }catch(x){ ok=false; }
  if(ok) S.shown['p'+c.id]=1; }

/* ── вход из prepdz.js ──
   c = {cur (CUR: sd задаёт prepdz/lab), k (ДЗ), id (навык), i, N, caps[], last, done, title, task{find,given}, why, nxt{t}, solt, sb, adv(), drawAt(svg,i), pool?} */
function paint(c){ try{ if(!c||!c.id) return;
  const sd=sdOf(c.cur); if(S.cur!==c.cur){ if(S.cur&&S.c&&S.active) ev('dzout',{t:tOf(S.c),sd:S.sd,k:S.c.i}); S.sig={}; S.shown={}; S.ans={}; S.navs=[]; S.shownQ={}; }
  try{ c.solt.classList.remove('dzb-has'); }catch(x){}
  S.cur=c.cur; S.sd=sd; S.t=tOf(c); S.i=c.i; S.c=c; S.active=1; S.idle=0; S.pend=0;
  if(!exists(E15)&&!exists(E16)&&!exists(E17)) return;
  if(!S.h0) S.h0=jget(HK,{});   /* что было ДО этого захода — для delay */
  sesId(); later(c);
  setTimeout(()=>{ try{ if(S.c!==c) return; if(fab()) syncTutor();
    const R=PR(), sk=R?R.label(c.caps[c.i],c.id,c.i):'', E=eligible(c), arm=exists(E16)?stepArm(E16,tOf(c),S.sd,c.i):null;
    const probe=meet(c,sk);                                  /* на шаге пробы ветви e16 нет: ни экрана, ни dzq */
    if(!probe&&E&&arm){ const key=S.sd+':'+c.i;
      if(!S.shownQ[key]){ S.shownQ[key]=1; ev('dzq',{t:tOf(c),sd:S.sd,k:c.i,q:arm,a:'show',ok:null});
        remember(c,sk,arm,R&&sk&&!R.own(sk)?probeOpts(c,sk):null);
        const fam=jget(FAM,{}); if(sk&&R&&!R.own(sk)&&!fam[sk]){ fam[sk]={t:tOf(c),sd:S.sd,k:c.i,at:now()}; lss(FAM,JSON.stringify(fam)); } }
      if(arm==='next'||arm==='why') question(c,arm,E); }
    endBlock(c); plan(c); tryLater(); }catch(x){} },0);
}catch(x){} }
/* касание чертежа не должно проскакивать вопрос «Что строим дальше?» */
function hold(){ try{ return !!(S.active&&document.querySelector('[data-dzbq="next"]')&&!S.ans[S.sd+':'+S.i]); }catch(x){ return false; } }

window.DZBETS={paint,nav,fab,hold,
  _:{three,short,part,pairs,S,tick,tomorrow,eligible,nextQ,whyQ,laterSet,plan,tryStuck,setNow:f=>{ now=f; },E:{E15,E16,E17}}};
})();
