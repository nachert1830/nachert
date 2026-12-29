/* ═══════════ «Угадай шаг» (08.12, решение владельца) — между шагами пошаговых решений, кроме РК3 ═══════════
   Кнопка «Дальше →» заменяется на «Что строим дальше?» и три коротких варианта. Любой тап открывает следующий шаг: верный на ~0,6 с подсвечивается зелёным,
   неверный выбор — мягко (приглушённая рамка, верный всё равно зелёный). «Пропустить» нет. Это навигация: выглядит как часть решения, ничего не объясняет словами.
   Варианты: верный — первое предложение подписи следующего шага (lead()), два неверных — первые предложения подписей других шагов той же задачи.
   Три разных не собрались — на этом шаге обычная кнопка «Дальше →». Ветвь — LABC.pick('i2-guess') === 'on' (по студенту; нет записи или off — файл ничего не делает).
   Где: общий плеер разборов — НГ (#/ng/tasks), поверхности, ДЗ (плеер читает подписи шагов из root.__gs, new/index.html); подготовка к ДЗ — GUESS.prep(c) из new/dzbets.js.
   Не трогает: РК3 (#/ng/rk3, #/ig/rk3), экран «Дано» (там U1 «Сначала подумай»), последний шаг («К ответу →»). Не работает там, где шаги листает другой экран
   (РК2, тетрадь ИГ): см. итог. События: LABC.ev('gs', {sec, id, k, ok, ms}) — раздел и задача по B0.where, k — открытый шаг (с 0), ok — угадал, ms — время до выбора.
   e20-why «Почему не так» (ветвь LABC.pick('e20-why') === 'on'): после НЕВЕРНОГО угадывания под открывшимся шагом одна тихая строка — вторая часть подписи шага
   (после первого предложения); без нажатий. Событие LABC.ev('why', {sec, id, k}). У ветви off — только подсветка верного.
   19.12 — ОТКАТ по правилу вреда i2-guess (decision в lk/lib/lab.js, «откат на „Дальше“ для всех»; PREREG §8): вопрос больше не показывается
   никому — во всех решениях обычная «Дальше →». Запись i2-guess не меняется (замороженные поля, prereg.lock.json); шаги решения (stp) пишутся
   как раньше. Показ для проверки экрана — только localStorage lab_force_i2-guess = on (тесты, снимки), не по ветви студента.
   19.12, k: в событии gs k — номер ОТКРЫВАЕМОГО шага в той же нумерации, что у stp того же решения (раньше в плеере gs.k = stp.k − 1,
   в подготовке к ДЗ gs.k = stp.k). Плеер: stp.k — номер экрана (0 — «Дано», шаг j — экран j), поэтому k = gs.k + 1; подготовка к ДЗ — c.i + 1.
   Разбор tools/lab/guess-ab.js сравнивает k только внутри одного раздела (x.k > w.k) — сдвиг на 1 у плеера на это не влияет. */
(function(){
'use strict';
const G='i2-guess', W='e20-why';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const on=id=>{ try{ return !!(window.LABC&&LABC.on&&LABC.on(id)===true); }catch(e){ return false; } };
/* откат 19.12: «Угадай шаг» — только принудительно (lab_force_i2-guess = on), ветвь студента больше не включает */
const ROLLBACK=true;
const forced=id=>{ try{ return localStorage.getItem('lab_force_'+id)==='on'; }catch(e){ return false; } };
const shown=()=>on(G)&&(!ROLLBACK||forced(G));
const ev=(e,o)=>{ try{ if(window.LABC&&LABC.ev) LABC.ev(e,o); }catch(x){} };
const H=()=>String(location.hash||'');
const rk3=()=>/^#\/(ng|ig)\/rk3/.test(H());
const where=()=>{ try{ const w=window.B0&&B0.where?B0.where(H()):null; if(w&&w.id) return w; }catch(e){} return {sec:(window.THINK&&THINK.secOf)?THINK.secOf(H()):'other',id:H().replace(/^#\/?/,'').slice(0,40)}; };
const plain=t=>{ t=String(t==null?'':t); try{ const d=document.createElement('div'); d.innerHTML=t; return String(d.textContent||'').replace(/\s+/g,' ').trim(); }catch(e){ return t.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(); } };
/* как lead() в new/index.html: [что делаем, почему] — по первому предложению */
function lead(t){ t=String(t); const m=t.match(/^([\s\S]+?[.!?])\s+(?=[А-ЯЁA-Z0-9«(Α-Ω])/); return m?[m[1],t.slice(m[0].length)]:[t,'']; }
const first=t=>lead(plain(t))[0];
const shorten=s=>{ s=String(s||'').trim(); if(s.length<=84) return s; const c=s.slice(0,84); return c.replace(/\s\S*$/,'')+'…'; };
/* e20 — монета на каждую ошибку: LABC.stepPick('e20-why', sec, id, k); без стенда (нет stepPick) — по ветви студента */
const WHY_UI=false;   /* e20 «почему так» выключен решением 08.12 (запись на hold): у многих подписей нет «почему», строка дублирует текст; код оставлен */
const whyOn=(w,k)=>{ try{ if(!WHY_UI) return false; if(window.LABC&&LABC.stepPick){ const a=LABC.stepPick(W,w.sec,w.id,k); if(a!=null) return a==='on'; } return on(W); }catch(e){ return false; } };
const hs=s=>{ s=String(s); let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; };
/* варианты: верный — подпись следующего шага; два неверных — подписи шагов ДРУГИХ задач (pool: [{cap, sk?}] или строки), НИКОГДА не шагов этой же задачи
   (текущий и уже показанные видны на экране — верный находился бы исключением). Предпочтение: тот же приём (PRIYOM.label), потом похожая длина; без повторов
   и без совпадений с верным и с подписями этой задачи. Не собрать — null (на шаге обычная кнопка). */
function options(caps,target,seed,pool){ try{ if(!Array.isArray(caps)||target<0||target>=caps.length||!Array.isArray(pool)) return null;
  const right=shorten(first(caps[target])); if(!right) return null; const own=new Set(caps.map(c=>shorten(first(c)))), seen=new Set([right]);
  const lab=t=>{ try{ return window.PRIYOM?PRIYOM.label(t,'x',0):''; }catch(e){ return ''; } }, skR=lab(plain(caps[target]));
  const cand=pool.map(x=>typeof x==='string'?{cap:x}:x).map(x=>({t:shorten(first(x.cap)),sk:x.sk||lab(plain(x.cap))})).filter(x=>x.t&&!own.has(x.t));
  cand.sort((a,b)=>((a.sk===skR&&skR&&!/^s:/.test(skR))?0:1)-((b.sk===skR&&skR&&!/^s:/.test(skR))?0:1)||Math.abs(a.t.length-right.length)-Math.abs(b.t.length-right.length)||hs(seed+'|'+a.t)-hs(seed+'|'+b.t));
  const wrong=[]; for(const x of cand){ if(wrong.length>=2) break; if(!seen.has(x.t)){ seen.add(x.t); wrong.push(x.t); } }
  if(wrong.length<2) return null; const c=hs(seed+'|pos')%3; wrong.splice(c,0,right); return {o:wrong,c}; }catch(e){ return null; } }
/* подписи шагов других НГ-задач: WB3 (new/index.html), кроме текущей; для плеера, где своего списка других задач нет */
function otherTasks(caps){ try{ if(typeof WB3==='undefined'||!WB3.tasks) return []; const out=[]; const cur=new Set((caps||[]).map(c=>first(c)));
  WB3.tasks.forEach(t=>{ (t.steps||[]).forEach(st=>{ const f=first(st&&st.t); if(f&&!cur.has(f)) out.push({cap:st.t}); }); }); return out; }catch(e){ return []; } }
function css(){ try{ if(document.getElementById('gsCss')) return; const s=document.createElement('style'); s.id='gsCss'; s.textContent=
  '.gs-q{box-sizing:border-box;width:100%;color:var(--ink,#222);font:500 15px/1.35 var(--sans,system-ui);animation:gsIn .25s ease-out}'
 +'.gs-q .gs-h{margin:0 0 8px;font:700 16px/1.25 var(--sans,system-ui)}'
 +'.gs-o{display:grid;gap:8px}.gs-o button{text-align:left;min-height:50px;padding:9px 14px;border-radius:14px;border:1px solid var(--line2,var(--line,#ccd));background:var(--surf,#fff);color:var(--ink,#222);font:500 15px/1.3 var(--sans,system-ui);cursor:pointer;transition:border-color .15s,box-shadow .15s,background .15s}'
 +'.gs-o button b{display:inline;margin-right:6px;color:var(--mut,#667)}.gs-o button[disabled]{cursor:default}'
 +'.gs-o button.right{border-color:var(--grn,#1e8a4c);box-shadow:inset 0 0 0 2px var(--grn,#1e8a4c);background:rgba(30,138,76,.10)}'
 +'.gs-o button.soft{border-color:var(--mut,#889);opacity:.75}'
 +'.gs-hid{display:none!important}.gs-in{margin:10px 0 4px}@media(max-width:899px){body.inplayer .pl-side.gs-tall{min-height:318px!important;max-height:none!important}.gs-o button{min-height:44px;padding:7px 12px;font-size:14.5px}.gs-o{gap:6px}.gs-q .gs-h{margin-bottom:6px;font-size:15px}}.gs-pop{position:absolute;left:0;right:0;bottom:100%;padding:12px var(--s4,16px) 10px;background:var(--bg,var(--surf,#fff));border-top:1px solid var(--line,#ccd);box-shadow:0 -12px 24px -16px rgba(8,20,50,.45)}'
 +'.gs-pop .gs-q{max-width:1080px;margin:0 auto}'
 +'.pdz-step .rk3-sb.gs-qon{display:block!important}.pdz-step .rk3-sb.gs-qon .gs-q{width:100%}'
 +'.gs-why{margin:8px 0 0;padding:6px 10px;border-left:3px solid var(--line2,var(--line,#ccd));color:var(--mut,#667);font:500 13.5px/1.4 var(--sans,system-ui);animation:gsIn .3s ease-out}'
 +'@keyframes gsIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.gs-q,.gs-why{animation:none}}';
  document.head.appendChild(s); }catch(e){} }
/* метка приёма шага (lk/lib/priyom.js), если файл подгружен */
const skOf=(cap,id,k)=>{ try{ return window.PRIYOM?PRIYOM.label(plain(cap),id,k):''; }catch(e){ return ''; } };
let pendingWhy=null;   /* {why, k, id, sec} — показать после открытия шага */
/* сам вопрос: host — куда класть, go() — открыть следующий шаг, k — индекс открываемого шага, caps — подписи, seed — зерно */
function ask(host,caps,target,seed,go,extra){ const kEv=extra&&extra.k!=null?extra.k:target; const Q=options(caps,target,seed,extra&&extra.pool); if(!Q) return false; css(); try{ if(window.GUESS) GUESS._.last=Q; }catch(e){}
  const w=where(), t0=Date.now(); let done=0; const box=document.createElement('div'); box.className='gs-q'; box.setAttribute('data-gs','1'); box.setAttribute('role','group'); box.setAttribute('aria-label','Что строим дальше?');
  box.innerHTML='<p class="gs-h">Что строим дальше?</p><div class="gs-o">'+Q.o.map((t,i)=>'<button type="button" data-gso="'+i+'"><b>'+'АБВ'[i]+'.</b>'+esc(t)+'</button>').join('')+'</div>'+((extra&&extra.html)||'');
  host.appendChild(box);
  box.addEventListener('click',e=>{ const b=e.target.closest('[data-gso]'); if(!b||done) return; done=1; const i=+b.dataset.gso, ok=i===Q.c?1:0;
    box.querySelectorAll('[data-gso]').forEach((x,n)=>{ x.disabled=true; if(n===Q.c) x.classList.add('right'); else if(n===i) x.classList.add('soft'); });
    ev('gs',{sec:w.sec,id:w.id,k:kEv,ok,ms:Date.now()-t0,sk:skOf(caps[target],w.id,target)});
    if(!ok&&whyOn(w,target)){ const parts=plain(caps[target]).split(/\s[—–]\s/), why=parts.length>1?parts.slice(1).join(' — ').trim():''; if(why) pendingWhy={why,k:kEv,id:w.id,sec:w.sec}; }
    /* 19.12: 620 → 400 мс — подсветка верного видна, а тап не «повисает» (у недосмотревших — повторные открытия того же решения) */
    setTimeout(()=>{ try{ go(); }catch(x){} },400); });
  return box; }
/* квартира 1: общий плеер .pl (корень — root.__gs: {k, n, caps}) */
const SD={};   /* номер открытия решения: на адрес — свой, пока страница не сменилась */
/* шаги решения пишутся в ОБЕИХ ветвях i2 (BETS-SPEC §9): «дошёл до конца» считается по ним */
function rec(gs){ try{ if(rk3()||!window.LABC||!LABC.step||!window.LAB||!LAB.byId||!LAB.byId(G)||(LABC.pick&&LABC.pick(G)==null)) return; const w=where(), key=H(); const sd=SD[key]||(SD[key]=Math.floor(Math.random()*0x7fffffff).toString(36));
  LABC.step({t:w.sec+':'+w.id,sd,k:gs.k,n:gs.n+1,m:'sol',p:gs.np>1?(gs.pi|0)+1:0}); }catch(e){} }
function player(){ if(rk3()) return; const pl=document.querySelector('.pl'); if(!pl) return; const root=pl.parentNode, gs=root&&root.__gs; if(!gs) return; rec(gs); if(!shown()) return;
  const main=pl.querySelector('.pl-main.pl-next'), ctrl=pl.querySelector('.pl-ctrl'); if(!main||!ctrl||pl.querySelector('[data-gs]')) return;
  if(!/^\s*Дальше/.test(main.textContent||'')||gs.k<1||gs.k>=gs.n) return;   /* не «Начать» (там U1) и не «К ответу» */
  const seed=H()+'|'+(gs.pi||0)+'|'+gs.k, host=document.createElement('div'), card=pl.querySelector('.pl-side .pl-scroll'); host.className='gs-in'; (card||ctrl).appendChild(host); try{ pl.querySelector('.pl-side').classList.add('gs-tall'); }catch(e){}   /* вопрос — внутри карточки шага, под текстом */
  /* 19.12: шаг открывает ТЕКУЩАЯ кнопка плеера — если плеер за время подсветки перерисовался, сохранённая main уже вне документа и click() по ней
     ничего не открывал: варианты заблокированы, «Дальше» скрыта — студент застревал и открывал решение заново */
  const box=ask(host,gs.caps,gs.k,seed,()=>{ host.remove(); main.classList.remove('gs-hid'); try{ pl.querySelector('.pl-side').classList.remove('gs-tall'); }catch(e){}
      const m=main.isConnected?main:document.querySelector('.pl .pl-main.pl-next'); if(m){ m.classList.remove('gs-hid'); m.click(); } },{whys:gs.whys,pool:otherTasks(gs.caps),k:gs.k+1});
  if(!box){ host.remove(); try{ pl.querySelector('.pl-side').classList.remove('gs-tall'); }catch(e){} return; } main.classList.add('gs-hid');
  /* 19.12: было sc.scrollTop = 0 — при длинной подписи (телефон, карточка 318 px) вопрос оказывался ниже видимой части карточки, а «Дальше» скрыта:
     на экране не было ни одной кнопки вперёд. Теперь карточка прокручивается так, чтобы вопрос был виден целиком (начало подписи — выше, если не влезает) */
  try{ const sc=host.closest('.pl-scroll'); if(sc) setTimeout(()=>{ const r=host.getBoundingClientRect(), c=sc.getBoundingClientRect(); if(r.bottom>c.bottom) sc.scrollTop+=Math.min(r.bottom-c.bottom+8,Math.max(0,r.top-c.top)); else sc.scrollTop=0; },0); }catch(e){} }
/* квартира 2: подготовка к ДЗ — из new/dzbets.js; c = {sb, caps, i, N, last, adv, id, k} */
function prep(c){ try{ if(!c||!c.sb||!c.caps) return false; c.sb.classList.remove('gs-qon'); if(rk3()||!shown()||c.last||c.i+1>=c.caps.length) return false; css();
  const w=where(), seed=c.k+':'+c.id+'|'+(c.cur&&c.cur.sd||'')+'|'+c.i, holder=document.createElement('div'); c.sb.innerHTML=''; c.sb.classList.add('gs-qon'); c.sb.appendChild(holder);
  const back='<div class="gs-r" style="margin-top:6px"><button type="button" data-sstep="-1"'+(c.i?'':' disabled')+' style="height:36px;padding:0 10px;border:0;background:transparent;color:var(--mut,#667);font:600 14px var(--sans,system-ui)">← Назад</button></div>';
  const box=ask(holder,c.caps,c.i+1,seed,()=>{ c.adv&&c.adv(); },{html:back,pool:c.pool||[],k:c.i+1});
  if(!box){ holder.remove(); c.sb.classList.remove('gs-qon'); return false; } return true; }catch(e){ return false; } }
function showWhy(){ try{ if(!pendingWhy) return; const cap=document.querySelector('.pl-card, .pdz-step .rkp-solt p:last-child'), pw=pendingWhy; if(!cap||document.querySelector('.gs-why')) return;
  const stepNo=document.querySelector('.pdz-st')?(+(/Шаг (\d+)/.exec(document.querySelector('.pdz-st').textContent)||[])[1]-1):-1;
  const pl=document.querySelector('.pl'); const gsk=pl&&pl.parentNode&&pl.parentNode.__gs?pl.parentNode.__gs.k:null; const cur=gsk!=null?gsk:stepNo;   /* ключ шага (19.12 — одна нумерация с stp): плеер — номер экрана, ДЗ — номер на экране с 0 */
  if(cur!==pw.k) return; css(); const p=document.createElement('p'); p.className='gs-why'; p.textContent=pw.why; if(cap.classList.contains('pl-card')) cap.appendChild(p); else cap.parentNode.insertBefore(p,cap.nextSibling); pendingWhy=null; ev('why',{sec:pw.sec,id:pw.id,k:pw.k}); }catch(e){} }
let raf=0; function sched(){ if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; try{ player(); showWhy(); }catch(e){} }); }
try{ new MutationObserver(sched).observe(document.documentElement,{childList:true,subtree:true}); }catch(e){}
addEventListener('hashchange',()=>{ pendingWhy=null; for(const k in SD) delete SD[k]; });
window.GUESS={prep,options,lead,first,ROLLBACK,_:{options,lead,first,plain,shorten,player,showWhy,ask,setWhy:v=>{ pendingWhy=v; },hs}};
})();
