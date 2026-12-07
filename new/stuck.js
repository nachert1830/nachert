/* ═══ STUCK — детектор застревания в РК3 (docs/RESEARCH-AGENT-2026-12-07.md, п. 2.5) ═══
   Сигналы считаются только в браузере, по тому, что сайт и так видит (на сервер ничего нового не уходит):
     errors — ≥ 2 неверные сверки за 10 мин (fail / retry ok=0 из LABC.sent);
     back   — откат: шаг k → k−1 → k не меньше 2 раз за 60 с;
     gaming — перебор подсказок: ≥ 3 ступени подсказки за 60 с.
   Реакция — одна мягкая строка агента под шагом (не окно, без звука), не чаще раза в 3 минуты; «Больше не предлагать» — stuck_off.
   Пока на экране карточка ошибки эксперимента H1 (lab-ui.js) — сигнал errors молчит: не смешиваем с предрегистрированным сравнением. */
(function(){ 'use strict';
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
const MIN=60e3, COOL=3*MIN;
/* развилка эксперимента e5-stuck: строка видна ТОЛЬКО при LABC.on('e5-stuck') === true.
   Нет помощника / нет записи / ошибка — строки нет, как на сегодняшнем сайте (до 07.12 её прятало правило «.stk-line{display:none}» в index.html). */
const labOn=id=>{ try{ return !!(window.LABC&&LABC.on&&LABC.on(id)===true); }catch(e){ return false; } };
/* чистая функция (для проверки): журнал [{t, e:'err'|'nav'|'hint', k}] → сигнал или null */
function detect(log,now){ const L=(log||[]).filter(x=>now-x.t<=10*MIN);
  if(L.filter(x=>x.e==='err').length>=2) return {sig:'errors'};
  const nav=L.filter(x=>x.e==='nav'&&now-x.t<=MIN); let back=0, kk=null;
  for(let i=2;i<nav.length;i++){ const a=nav[i-2].k, b=nav[i-1].k, c=nav[i].k; if(b===a-1&&c===a){ back++; kk=a; } }
  if(back>=2) return {sig:'back',k:kk};
  if(L.filter(x=>x.e==='hint'&&now-x.t<=MIN).length>=3) return {sig:'gaming'};
  return null; }
const TXT={errors:'Две ошибки подряд — это данные, не приговор. Разберём вместе, на каком шаге разошлось?',
  back:k=>'Возвращаешься к шагу '+k+'? Покажу, откуда там точки.',
  gaming:'Подсказки подождут: как думаешь, зачем этот шаг? Скажи наставнику одной фразой — так запомнится лучше.'};
let log=[], last=0, prev=null, seen=new WeakSet(), shownAt=+(ls.get('stuck_at')||0);
function css(){ if(document.getElementById('stuckCss')) return; const s=document.createElement('style'); s.id='stuckCss';
  s.textContent='.rkp-solt .stk-line,.stk-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:10px 0 0;padding:9px 12px;border-radius:12px;border:1px dashed var(--line,#ccc);color:var(--ink,#222);font:500 13.5px/1.35 var(--sans,system-ui)}'
   +'.stk-line span{flex:1 1 220px}.rkp-solt .stk-line b{display:inline;font-size:inherit;margin:0}.stk-line button{height:30px;padding:0 10px;border-radius:9px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 12.5px var(--sans,system-ui);cursor:pointer}'
   +'.stk-line button.x{color:var(--mute,#777);font-weight:600;border-color:transparent;background:transparent}';
  document.head.appendChild(s); }
function offer(S,C){ const sol=document.getElementById('rk3Sol'), at=sol&&sol.querySelector('.rkp-solt'); if(!at||sol.querySelector('.stk-line')) return false;
  css(); const p=document.createElement('p'); p.className='stk-line'; p.setAttribute('role','status'); p.dataset.sig=S.sig;
  const t=typeof TXT[S.sig]==='function'?TXT[S.sig](S.k+1):TXT[S.sig];
  p.innerHTML='<span><b>Наставник:</b> '+t+'</span><button type="button" data-st="ok">'+(S.sig==='gaming'?'Ответить':S.sig==='back'?'Показать':'Разобрать')+'</button><button type="button" class="x" data-st="no">Не сейчас</button><button type="button" class="x" data-st="off">Больше не предлагать</button>';
  at.appendChild(p);   /* внутрь окна пояснения, под шагом: вне окна раскладка не меняется (соседом .rkp-solt строка перестраивала сетку на компьютере и сжимала чертёж на телефоне) */
  try{ const A=at.getBoundingClientRect(), R=p.getBoundingClientRect(); if(R.bottom>A.bottom) at.scrollTop+=R.height>A.height?R.top-A.top:R.bottom-A.bottom; }catch(_){}   /* прокрутить только это окно, чтобы строку было видно (выше окна — с начала) */
  p.addEventListener('click',e=>{ const b=e.target.closest('[data-st]'); if(!b) return; const a=b.dataset.st; p.remove(); try{ window.TRACK&&TRACK('stuck',{sig:S.sig,a}); }catch(_){}
    if(a==='off'){ ls.set('stuck_off','1'); return; } if(a!=='ok') return; const T=window.RK3T;
    if(S.sig==='errors'&&T&&T.ask) T.ask('Не сходится — помоги найти, на каком шаге я ошибся, но не говори ответ.');
    else if(S.sig==='back'){ const g=document.querySelector('#rk3Sol [data-gap]'); if(g&&!/Скрыть/.test(g.textContent)) g.click(); else if(T&&T.ask) T.ask('Откуда точки на шаге '+(S.k+1)+'?'); }
    else if(T&&T.open) T.open({}); });
  try{ window.TRACK&&TRACK('stuck',{sig:S.sig,a:'show'}); }catch(_){} try{ window.LABC&&LABC.ev('stuck',{t:C.id,sd:(C.seed>>>0).toString(36),k:C.k}); }catch(_){} return true; }
function tick(){ if(!/^#\/ng\/rk3\/p\//.test(location.hash)){ prev=null; return; } if(ls.get('stuck_off')==='1') return;
  if(!labOn('e5-stuck')) return;   /* эксперимент e5-stuck (lk/lib/lab.js): ветвь off — без строки */
  let C=null; try{ C=window.RK3P&&RK3P.tutorCtx?RK3P.tutorCtx():null; }catch(e){} if(!C||C.kind!=='topic') return;
  const now=Date.now(), key=C.id+':'+C.seed, hl=Object.values(C.hint||{}).reduce((a,b)=>a+(+b||0),0);
  if(!prev||prev.key!==key){ log=[]; prev={key,k:C.k,hl}; return; }
  if(C.k!==prev.k) log.push({t:now,e:'nav',k:C.k}); for(let i=prev.hl;i<hl;i++) log.push({t:now,e:'hint',k:C.k});
  try{ (window.LABC&&LABC.sent||[]).forEach(x=>{ if(seen.has(x)) return; seen.add(x); if(x.e==='fail'||(x.e==='retry'&&!x.ok)) log.push({t:now,e:'err',k:C.k}); }); }catch(e){}
  prev={key,k:C.k,hl}; log=log.filter(x=>now-x.t<=10*60e3);
  if(now-shownAt<COOL||document.visibilityState!=='visible') return;
  const S=detect(log,now); if(!S) return; if(S.sig==='errors'&&document.querySelector('[data-labfail]')) return;
  if(offer(S,C)){ shownAt=now; ls.set('stuck_at',String(now)); log=[]; } }
setInterval(tick,1000);
self.STUCK={detect,labOn,_tick:tick,_log:()=>log};
})();
