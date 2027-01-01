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
/* ═══ «Сначала сам» по шагам (?own=1, new/index.html — OWN) ═══
   Тексты закрытого шага: goal — что нужно получить (без «как» и без чисел ответа), o/c — три варианта «что делать» и номер верного, hint — подсказка,
   what — половина шага словами. Сам замок, кнопки и память открытых шагов — в new/index.html; без этого файла шаг всё равно открывается («Сделал на листе»). */
const low=t=>{ t=String(t||''); return /^[А-ЯЁ][а-яё]/.test(t)?t[0].toLowerCase()+t.slice(1):t; };
const uniq=a=>a.filter((x,i)=>x&&a.indexOf(x)===i);
const andJ=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' и '+a[a.length-1];
const few=a=>a.length>4?a.slice(0,3).join(', ')+' и другие':andJ(a);
/* начерталка: цель — по тому, что появляется на шаге */
function goalNG(st){ const A=(st&&st.add||[]).filter(Boolean), L=i=>plain(i.l), M=[];
  if(!A.length) return 'Разбери условие и составь план';
  const res=i=>/^(res|resd)/.test(i.k||'');
  A.forEach(i=>{ const l=L(i); if(i.t==='seg'&&/[=≈]/.test(l)){ const n=l.split(/[=≈]/)[0].trim(); M.push(n==='H'?'высоту H':n&&n.length<12?n:'длину отрезка'); }
    if(i.t==='ang'&&res(i)) M.push(l&&!/\d/.test(l)&&l.length<6?'угол '+l:'величину угла'); });
  if(M.length) return 'Найди '+andJ(uniq(M));
  const pts=f=>uniq([].concat(...A.filter(i=>i.t==='pt'&&i.l&&f(i)).map(i=>L(i).split(/\s*[≡=]\s*/))).map(x=>x.replace(/[″′‴]/g,'').trim()));
  const P=pts(res).length?pts(res):null, one=p=>/^[a-zа-яα-ω]/.test(p[0])?'Построй '+few(p):'Найди '+(p.length>1?'точки ':'точку ')+few(p);
  if(P) return one(P);
  const ax=A.filter(i=>i.t==='line'||i.t==='seg').map(L).filter(Boolean), x=uniq(ax.filter(l=>/^x/.test(l)));
  if(x.length) return 'Проведи новую ось '+andJ(x);
  const hid=A.some(i=>/^(resd|hid)/.test(i.k||''));
  if(hid) return 'Покажи видимость и обведи результат';
  if(pts(()=>true).length) return '';   /* вспомогательная точка (D на горизонтали) в условии не названа — цель из подписи шага */
  const ln=uniq(ax.map(l=>l.replace(/[″′‴]/g,'').trim()).filter(l=>l&&!/\d\s*мм/.test(l)));
  if(ln.length) return 'Построй '+few(ln);
  if(A.some(res)&&A.filter(res).length>2) return 'Построй и обведи результат';
  return ''; }
/* на шаге нет новых подписей — цель берём из начала подписи шага, до «как»: «Плоскость μ ⟂ BC через K» → «Нужно: плоскость μ» */
const headNG=t=>{ const h=plain(t).replace(/^Идея:\s*/,'').split(/\s*(?:[⟂∥⊃⊥=:(]|\s[—–]\s)/)[0].trim(); return !h||/^[А-ЯЁа-яё]+(?:м|ем|им)\s/.test(h)?'Сделай следующее построение':'Нужно: '+low(h); };
const ladder=(st,c)=>{ try{ const d=document.createElement('div'); d.innerHTML=st.tbl||''; const e=d.querySelector('details.'+c+'>div'); return e?e.innerHTML.trim():''; }catch(e){ return ''; } };
/* линия пересечения двух тел (ДЗ 4): подпись шага сама называет цель, поэтому «что делать» — своими словами */
const LINE4=[[/опорные/,'Найди опорные точки линии ','Взять точки на очерках тел, самую высокую и самую низкую','Начать с любых промежуточных точек','Взять точки пересечения осей тел'],
  [/промежуточные/,'Найди промежуточные точки линии ','Взять посредники между опорными точками','Соединить опорные точки отрезками','Взять середины отрезков между опорными точками'],
  [/видимост/,'Соедини точки и покажи видимость линии ','Соединить по порядку; видимо то, что видно на обоих телах','Соединить всё сплошной линией','Штриховой обвести то, что ближе к нам']];
const line4=(t,seed)=>{ const m=/^Линия («[^»]+»):\s*(.+)$/.exec(plain(t)), T=m&&LINE4.find(x=>x[0].test(m[2])); if(!T) return null; return Object.assign({goal:T[1]+m[1]},mix(T.slice(2),seed)); };
/* ДЗ 3 (замена плоскостей, вращение): вопрос о самом ходе, а не о названии шага. Верный — первым; сверено с «почему так» шагов (dz/ng/3) */
const METH3=[[/^Новая ось x₁₄ ⟂/,'Перпендикулярно горизонтали на π₁','Параллельно горизонтали на π₁','Перпендикулярно фронтальной проекции горизонтали'],
  [/^(Основание ABC превращается|Вершина S на новом виде|Вид на π₄)/,'Линии связи ⟂ новой оси, расстояния — с π₂, от оси x','Линии связи ⟂ новой оси, расстояния — с π₁, от оси x','Линии связи ∥ новой оси, расстояния — с π₂'],
  [/^Высота — расстояние/,'Опустить перпендикуляр из S₄ на отрезок основания','Соединить S₄ с ближней вершиной основания','Измерить расстояние от S₄ до новой оси'],
  [/^Вторая ось x₄₅ ⟂ A₄B₄/,'Перпендикулярно A₄B₄','Параллельно A₄B₄','Параллельно оси x₁₄'],
  [/^Вид на π₅/,'Расстояния взять с π₁, от оси x₁₄','Расстояния взять с π₂, от оси x','Расстояния взять с π₄, от оси x₄₅'],
  [/^Угол между гранями/,'Измерить угол между отрезками, в которые встали грани','Измерить угол между осями x₁₄ и x₄₅','Измерить угол между рёбрами SA и SB'],
  [/^Новое положение [ABC]₁/,'Отложить от центра натуральный радиус на следе плоскости вращения','Отложить радиус таким, каким он виден на π₁','Отложить натуральный радиус вдоль оси вращения'],
  [/^Точка [ABC]₁ — через неподвижную/,'Провести прямую через неподвижную точку оси','Отложить тот же радиус, что у первой точки','Оставить точку на месте: она на оси']];
/* верный ход — первым в списке → случайное, но постоянное для шага место */
function mix(o,seed){ const w=o.slice(1), h=hs(seed+'|pos'), c=h%3; if(h&8) w.reverse(); w.splice(c,0,o[0]); return {o:w,c}; }
/* parts — пункты задачи, pi, k (с 1), shown — открытые шаги {'pi:k':1}. Неверные — подписи других задач тетради и закрытых шагов других пунктов */
function ownNG(parts,pi,k,shown,seed){ const p=parts[pi]||{}, S=p.steps||[], st=S[k-1]||{}, caps=S.map(x=>x&&x.t), pool=otherTasks(caps);
  parts.forEach((q,i)=>{ if(i!==pi) (q.steps||[]).forEach((x,j)=>{ if(x&&x.t&&!(shown||{})[i+':'+(j+1)]) pool.push({cap:x.t}); }); });
  const M3=METH3.find(x=>x[0].test(plain(st.t))), X=line4(st.t,seed), idea=/^Идея:/.test(plain(st.t)), g=X?X.goal:idea?(k>1?'Придумай следующий ход':'Придумай, с чего начать'):goalNG(st), Q=X||M3&&mix(M3.slice(1),seed)||g&&(st.add||[]).length?options(caps,k-1,seed,pool):null;   /* цель из подписи — вариант угадывался бы по словам */
  return {goal:g||headNG(st.t),o:Q&&Q.o,c:Q&&Q.c,hint:ladder(st,'l1')||'Посмотри, что уже построено: новое ведут от готовых точек — линиями связи и по условию задачи.',what:plain(st.t),paper:!!(st.add||[]).length}; }
/* инженерная графика: вид шага → цель, верный ход (первым) и два неверных, подсказка. s — {id, t, hid, vis}; sp — igSpec(model): что на каком месте листа */
const CUTQ={half:0,halfD:0,stepH:0,full:1,step:1,view:2}, CUTO=['Половина вида и половина разреза','Полный разрез','Вид без разреза, внутреннее — штриховыми'];
const cutQ=v=>{ const c=CUTQ[v]; return c==null?null:{o:CUTO.slice(),c,fix:1}; };
const DEPTH=['Высоту взять с главного вида, глубину — с вида сверху, от оси','Высоту взять с вида сверху, глубину — с главного вида','И высоту, и глубину взять с главного вида'];
const IG={
  anal:{g:()=>'Определи форму детали',h:'Назови тело целиком, потом — что из него вырезано. Какие плоскости выреза видны на главном виде линией?',np:1},
  top:{g:()=>'Построй вид сверху',o:['Ширину взять с главного вида вертикальными линиями связи','Высоту с главного вида отложить на виде сверху','Повторить главный вид под ним'],h:'Виды стоят в проекционной связи: что общего у главного вида и вида сверху?'},
  axis:{g:()=>'Проведи ось вида слева',o:['Сначала ось: от неё отложу глубины','Сначала контур, ось — в самом конце','Ось не нужна: глубины возьму с главного вида'],h:'От какой линии удобно откладывать глубины точек на виде слева?'},
  topk:{g:s=>'Дострой вид сверху: '+low(s.t.replace(/^Вид сверху:\s*/,'')),o:['Ширину взять с главного вида вертикальными линиями связи','Ширину взять с вида слева','Отложить на виде сверху высоту отверстия'],h:'Этот элемент уже есть на главном виде. Какой его размер общий с видом сверху?'},
  feat:{g:s=>'Построй слева: '+low(s.t),o:DEPTH,h:'У каждой точки две мерки: высота и глубина. На каком виде видна каждая из них?'},
  cut:{g:()=>'Выполни разрезы',q:sp=>cutQ(sp.F),h:'Деталь симметрична слева направо? От этого зависит, что будет на месте главного вида.'},
  cutF:{g:()=>'Построй фронтальный разрез',q:sp=>cutQ(sp.F),h:'Деталь симметрична слева направо? От этого зависит, половина разреза или целый.'},
  cutL:{g:()=>'Построй профильный разрез',q:sp=>cutQ(sp.L),h:'Деталь симметрична спереди назад? От этого зависит, половина разреза или целый.'},
  sec:{g:s=>'Построй '+low((/Сечение\s+\S+/.exec(s.t)||['сечение'])[0]),o:['Точки переносить перпендикулярно следу, глубину — с вида сверху','Точки переносить вертикально вниз, как на вид сверху','Глубину точек взять с главного вида'],h:'Фигура нужна в натуральную величину. В каком направлении на неё смотрят?'},
  body:{g:s=>'Построй тело на виде слева'+part(s.t),o:DEPTH,h:'У каждой вершины две мерки: высота и глубина. На каком виде видна каждая из них?'},
  kP:{g:s=>'Найди сверху и слева точки выреза K'+part(s.t),o:['Взять точки на главном виде и перенести линиями связи','Взять точки на виде слева: там виден весь вырез','Перенести только вершины K, без точек на рёбрах тела'],h:'На каком виде вырез K уже начерчен? Отметь на нём вершины и места, где стороны K выходят на рёбра тела.'},
  kLines:{g:()=>'Соедини точки выреза K',o:['Соединять соседние точки контура, закрытое телом — штриховой','Соединить крайние точки одной прямой','Соединить каждую точку с каждой'],h:'Пройди по контуру K на главном виде: какие точки там соседние?'},
  erase:{g:()=>'Убери лишние линии тела',o:['Стереть рёбра там, где вырез унёс материал','Оставить рёбра целыми: вырез чертят поверх','Стереть линии выреза внутри тела'],h:'Какого куска рёбер на детали больше нет?'},
  secL:{g:s=>'Построй профильный разрез'+part(s.t),o:['Фигуру сечения построить по точкам, заштриховать только материал','Заштриховать весь вид слева','Заштриховать и вырез: плоскость идёт через него'],h:'Где секущая плоскость проходит по материалу, а где — по пустоте?'},
  secV:{g:()=>'Оформи половину вида слева',o:['Убрать штриховые: внутреннее видно на разрезе','Оставить штриховые на обеих половинах','Заштриховать и половину вида'],h:'Внутреннее устройство уже показано разрезом. Нужны ли на половине вида невидимые линии?'},
  aa:{g:s=>'Построй фигуру сечения '+(/\S+–\S+/.exec(s.t)||[''])[0].replace(/:$/,'')+part(s.t),o:['Точки — где след плоскости пересекает контур тела и выреза','Точки — вершины тела на виде сверху','Точки — где след пересекает ось'],h:'Найди на главном виде след плоскости. Через какие линии он проходит?'},
  aa2:{g:s=>'Поставь разрез '+(/\S+–\S+/.exec(s.t)||['А–А'])[0]+' на место вида сверху',q:sp=>cutQ(sp.H),h:'Симметричен ли вид сверху? От этого зависит, половина разреза или целый.'},
  dims:{g:()=>'Поставь размеры',o:['Каждый размер — один раз, где элемент виден лучше','Повторить каждый размер на всех видах','Ставить размеры от штриховых линий'],h:'Сколько раз размер ставят на чертеже и на каком виде?'},
  sheet:{g:()=>'Собери готовый лист',h:'Проверь лист: проекционная связь, оси, разрезы, размеры, основная надпись.'}};
IG.secp=IG.sec;
/* разрез А–А у ДЗ 5 и 6 — один шаг (вид 'aa' без точек): спрашиваем, что на месте вида сверху */
const IGA1={g:s=>'Построй '+low(s.t)+' на месте вида сверху',q:sp=>cutQ(sp.H),h:'Найди на главном виде след плоскости и мысленно убери всё, что выше него.'};
function part(t){ const m=/\((\d+ из \d+)\)\s*$/.exec(t||''); return m?' ('+m[1]+')':''; }
/* L — все шаги [{id,t,d,hid,vis,one}], k — с 1. Вопрос задаём один раз на вид шага; у повторных тел — какими линиями чертить */
function ownIG(L,k,sp,seed){ const s=L[k-1]||{id:'',t:''}, T=s.id==='aa'&&s.one?IGA1:IG[s.id], rep=L.slice(0,k-1).some(x=>x.id===s.id); let Q=null;
  if(T&&!rep){ if(T.q) Q=T.q(sp||{}); else if(T.o) Q={o:T.o.slice(),c:0}; }
  else if(s.id==='feat'&&(s.hid||s.vis||s.mix)) Q={o:['Сплошными: контур виден слева','Штриховыми: он внутри детали','Часть — сплошной, часть — штриховой'],c:s.hid?1:s.vis?0:2,fix:1};
  if(Q&&!Q.fix) Q=mix(Q.o,seed);
  return {goal:T?T.g(s):low(s.t),o:Q&&Q.o,c:Q&&Q.c,hint:rep&&s.id==='feat'?'Закрыт ли этот элемент телом, если смотреть слева? Точки — как раньше: высота с главного вида, глубина от оси.':T?T.h:'Посмотри, что уже построено, и продолжи от готовых точек.',what:s.t,paper:!(T&&T.np)}; }
window.GUESS={own:{ng:ownNG,ig:ownIG,goal:goalNG,IG},prep,options,lead,first,ROLLBACK,_:{options,lead,first,plain,shorten,player,showWhy,ask,setWhy:v=>{ pendingWhy=v; },hs}};
try{ window.dispatchEvent(new Event('own-ready')); }catch(e){}
})();
