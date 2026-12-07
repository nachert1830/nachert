/* ═══ BANK — W5 e9-bank «Копилка ошибок»: блок «Твои ошибки» на странице раздела РК3 (#/ng/rk3) ═══
   docs/HYPOTHESES-2026-12-07.md §2 (W5), docs/HISTORIC-PRODUCT-2026-12-07.md §13; запись — lk/lib/lab.js, id e9-bank.
   Копилка (у всех, невидимо): исход «Решу сам» (addRes в index.html, кроме пробного РК3 src=2) → localStorage bnk_v1:
     {t:{<тема>:{f:[[sd, ms], …]}}, b:1} — неверные сверки темы с последнего чистого решения.
     ok=0 → сверка в тему; ok=1 и h=0 на ДРУГОМ варианте (sd не из f) → тема снята; тот же вариант чисто (повтор после H1) или с подсказкой — без изменений.
     Первый запуск: из готового журнала rk3p (st.r: [день, ok, h, x, sec, src], без варианта) — темы, где последняя сверка «Решу сам» неверная (sd '?').
   Показ — только ветвь on (LABC.on('e9-bank') === true): под главной кнопкой раздела — карточка «Твои ошибки: N» по темам копилки,
     у каждой — «Повторить»: новый вариант темы в «Решу сам» тем же механизмом, что у главной кнопки (PICK → topicView → fresh('try')).
   В момент ошибки — ничего (там H1). Нет ошибок, раздел под стеной доступа, ветвь off, ошибка — блока нет (сегодняшний сайт).
   События: LABC.ev('bank', {n}) — показ (раз за заход на страницу), {n, a:'go', t} — нажата тема t.
   Классы — свой префикс bnk-. В new/index.html — только <script defer> и две точки вызова с пометкой S4 (addRes и hubView). */
(function(){ 'use strict';
const ID='e9-bank', K='bnk_v1', MAXF=5;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
function load(){ try{ const j=JSON.parse(ls.get(K)||'null'); if(j&&typeof j==='object'&&j.t&&typeof j.t==='object') return j; }catch(e){} return {t:{}}; }
function save(S){ ls.set(K,JSON.stringify(S)); }
/* чистая логика копилки (юнит-тест): S — состояние, r = {t, ok, h, sd, src, at} */
function apply(S,r){ if(!r||!r.t||r.src===2) return S; const id=String(r.t), sd=r.sd==null?'':String(r.sd), cur=S.t[id];
  if(!r.ok){ const f=(cur&&cur.f||[]).concat([[sd||'?',+r.at||Date.now()]]).slice(-MAXF); S.t[id]={f}; return S; }
  if(cur&&!r.h&&!(sd&&cur.f.some(x=>x[0]===sd))) delete S.t[id];
  return S; }
/* темы в копилке — по последней ошибке, свежие сверху */
function list(S){ return Object.keys(S.t||{}).map(t=>{ const f=S.t[t].f||[]; return {t,n:f.length,at:f.length?f[f.length-1][1]:0}; }).filter(x=>x.n>0).sort((a,b)=>b.at-a.at); }
/* первый запуск: из журнала rk3p — последняя сверка «Решу сам» темы неверная (без варианта) */
function boot(S,P,today){ if(S.b) return S; S.b=1; try{ const T=P&&P.t||{};
  Object.keys(T).forEach(id=>{ const r=(T[id]&&T[id].r||[]).filter(x=>Array.isArray(x)&&x[5]!==2); const L=r[r.length-1];
    if(L&&!L[1]&&!S.t[id]) S.t[id]={f:[['?',(L[0]||today||0)*864e5]]}; }); }catch(e){} return S; }
function state(){ const S=load(); if(!S.b){ let P=null; try{ P=JSON.parse(ls.get('rk3p')||'null'); }catch(e){} boot(S,P); save(S); } return S; }
/* точка вызова в addRes (у всех) */
function res(id,ok,hints,o){ try{ o=o||{}; if(o.src===2) return; const S=state(); apply(S,{t:id,ok:ok?1:0,h:hints||0,sd:o.sd,src:o.src,at:Date.now()}); save(S); }catch(e){} }

function labOn(){ try{ const L=self.LABC; return !!(L&&typeof L.on==='function'&&L.on(ID)===true); }catch(e){ return false; } }
function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('bank',o); }catch(e){} }
function css(){ try{ if(document.getElementById('bnkCss')) return; const s=document.createElement('style'); s.id='bnkCss';
  s.textContent='.bnk-card{display:block;flex:none;margin:0 0 14px;padding:14px 14px 12px;border-radius:22px;background:var(--surf,#fff);box-shadow:inset 0 0 0 1px var(--line,#ddd);color:var(--ink,#222)}'
   +'.bnk-card .bnk-h{margin:0 2px;font:800 17px/1.25 var(--sans,system-ui);color:var(--ink,#222)}'
   +'.bnk-card .bnk-p{margin:3px 2px 10px;font:500 13.5px/1.35 var(--sans,system-ui);color:var(--ink2,#555)}'
   +'.bnk-card .bnk-l{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}'
   +'.bnk-card .bnk-a{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 8px 8px 12px;border-radius:16px;background:var(--blue-s,#eef3fb);color:var(--ink,#222);text-decoration:none}'
   +'.bnk-card .bnk-a span{flex:1;min-width:0}.bnk-card .bnk-a b{display:block;font:700 15px/1.3 var(--sans,system-ui)}'
   +'.bnk-card .bnk-a small{display:block;margin-top:1px;font:500 12.5px/1.3 var(--sans,system-ui);color:var(--ink2,#555)}'
   +'.bnk-card .bnk-a em{flex:none;font:800 13.5px/1 var(--sans,system-ui);font-style:normal;padding:9px 12px;border-radius:999px;background:var(--acc,#3567b5);color:#fff}';
  (document.head||document.documentElement).appendChild(s); }catch(e){} }
const DAY=864e5, dnum=ms=>Math.floor((ms-new Date(ms).getTimezoneOffset()*60000)/DAY);
const MON=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
function when(ms,now){ const k=dnum(now)-dnum(ms); if(k<=0) return 'сегодня'; if(k===1) return 'вчера'; const d=new Date(ms); return d.getDate()+' '+MON[d.getMonth()]; }
function tries(n){ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?'раз':m>=2&&m<=4&&(h<12||h>14)?'раза':'раз'); }
/* разметка блока: L — темы копилки, TOP — {id: {num, t}}; ссылки — адрес шага (#/ng/rk3/p/<тема>) */
function html(L,TOP,now){ const rows=L.filter(x=>TOP[x.t]); if(!rows.length) return '';
  return `<section class="bnk-card" data-bnk aria-labelledby="bnkH"><h2 class="bnk-h" id="bnkH">Твои ошибки: ${rows.length}</h2>`
   +`<p class="bnk-p">Темы, где сверка не сошлась. Реши новый вариант без подсказок — тема уйдёт из списка.</p><ul class="bnk-l">`
   +rows.map(x=>{ const T=TOP[x.t]; return `<li><a class="bnk-a" href="#/ng/rk3/p/${encodeURIComponent(x.t)}" data-bnk-t="${esc(x.t)}"><span><b>Шаг ${esc(T.num)}. ${esc(T.t)}</b>`
     +`<small>Не сошлось ${x.n>1?tries(x.n)+', последний — ':''}${when(x.at,now)}</small></span><em>Повторить</em></a></li>`; }).join('')+`</ul></section>`; }
function topics(){ const o={}; try{ const R=self.RK3P; (R&&R.MAIN||[]).forEach((T,i)=>{ if(T&&T.id) o[T.id]={num:i+1,t:T.t}; }); }catch(e){} return o; }
/* точка вызова в hubView (после отрисовки): v — #view, pick(id) — выбрать «Решу сам» новой задачи темы id для topicView */
let seen='';
function hub(v,pick){ try{
  if(!v||!labOn()) return;
  if(v.querySelector('[data-rk3wall]')) return;   /* раздел под стеной доступа — блок не показывать */
  const hero=v.querySelector('.rkq-hero'); if(!hero) return;
  const L=list(state()), box=html(L,topics(),Date.now()); if(!box) return;
  css(); const old=v.querySelector('[data-bnk]'); if(old) old.remove();
  hero.insertAdjacentHTML('afterend',box); const el=v.querySelector('[data-bnk]'), n=el.querySelectorAll('[data-bnk-t]').length;
  el.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('[data-bnk-t]'); if(!a) return; const t=a.getAttribute('data-bnk-t');
    try{ if(typeof pick==='function') pick(t); }catch(_){} ev({n,a:'go',t}); });
  /* показ — раз за заход на страницу (перерисовки hubView без ухода — не новый показ) */
  if(seen!==location.hash){ seen=location.hash; ev({n}); }
  }catch(e){ try{ const x=v&&v.querySelector('[data-bnk]'); if(x) x.remove(); }catch(_){} } }
try{ addEventListener('hashchange',()=>{ if(!/^#\/ng\/rk3\/?$/.test(location.hash)) seen=''; }); }catch(e){}
self.BANK={res,hub,labOn,_:{apply,list,boot,html,when,tries,load,save,K}};
})();
