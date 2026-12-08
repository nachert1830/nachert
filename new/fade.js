/* ═══ F1UI — волна 2, F1 e11-fade «Пример с пропусками» (fading: Sweller; Atkinson, Renkl 2003) ═══
   docs/lab/WAVE2-SPEC.md §2; запись — lk/lib/lab.js, id e11-fade; правила — docs/WEEK-MAX-2026-12-07.md §5.
   Ветвь on (LABC.pick('e11-fade') === 'on'): на условии задачи (экран k = −1, сверху поля пояснения) третья кнопка-режим «Пример с пропусками» рядом с «Смотрю» и «Решу сам».
     Нажатие: режим «Решу сам» на этом же варианте, но первые k шагов уже показаны (CUR.rev — тот же механизм, что у «Открыть шаг N» репетитора),
     остальные студент строит сам и сверяет «Сверить». k убывает с каждым разом по теме: 3 → 2 → 1 → 0, не больше N − 1 (последний шаг всегда сам).
     Счётчик — localStorage f1-n-<тема>. «Смотрю» и «Решу сам» не меняются.
   Ветвь off, нет помощника LABC, нет записи, вне окна, служебный заход, любая ошибка — '' (сайт пиксель в пиксель).
   События (docs/lab/WAVE2-SPEC.md §2): LABC.ev('fade', {t, sd, k, a:'show'}) — кнопка показана (раз на страницу темы), {t, sd, k, a:'go'} — режим начат.
     Сверка — обычный res того же варианта, но h = подсказки + k и fd = k (index.html: fin → addRes). sd — (seed>>>0).toString(36), как у start.
   Классы — свой префикс f1-. В new/index.html — только <script defer>, точка вызова в solHTML (k < 0), F1UI.bind в bind() и h/fd в fin → addRes (пометка F1). */
(function(){ 'use strict';
const ID='e11-fade', KEY='f1-n-', KMAX=3;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sdOf=s=>(Number(s)>>>0).toString(36);
/* приём включён — только строго 'on' от помощника регистратора (new/lab.js); всё прочее — выкл */
function labOn(){ try{ const L=self.LABC; return !!(L&&typeof L.pick==='function'&&L.pick(ID)==='on'); }catch(e){ return false; } }
function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('fade',o); }catch(e){} }
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
const used=id=>{ const n=parseInt(ls.get(KEY+id),10); return n>0?Math.min(n,KMAX):0; };
/* сколько шагов показать сейчас: 3 → 2 → 1 → 0, не больше N − 1 */
const kFor=(id,N)=>Math.max(0,Math.min(KMAX-used(id),N-1));
/* показано шагов в текущем варианте (для h и fd в сверке); 0 — обычное «Решу сам» */
function k(CUR){ try{ return CUR&&CUR.f1&&CUR.f1.seed===CUR.seed&&CUR.mode==='try'?(CUR.f1.k|0):0; }catch(e){ return 0; } }
function css(){ try{ if(document.getElementById('f1Css')) return; const s=document.createElement('style'); s.id='f1Css';
  s.textContent='.rkp-solt .f1-row{display:block;margin:0 0 8px}'
   +'.f1-go{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:46px;margin:0;padding:7px 12px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 13px var(--sans,system-ui);text-align:left;cursor:pointer}'
   +'.f1-go:hover{border-color:var(--acc,#3567b5)}.f1-go:focus-visible{outline:2px solid var(--acc,#3567b5);outline-offset:2px}'
   +'.f1-tx{display:block;flex:1 1 auto;min-width:0}.f1-tx b{display:block;margin:0;font:700 13.5px/1.3 var(--sans,system-ui);color:var(--acc,#3567b5)}'
   +'.f1-tx small{display:block;margin:2px 0 0;font:500 12px/1.35 var(--sans,system-ui);color:var(--ink2,#555);white-space:normal}'
   +'.f1-dots{display:flex;flex:none;align-items:center;gap:3px;max-width:96px;flex-wrap:wrap;justify-content:flex-end}'
   +'.f1-d{width:8px;height:8px;box-sizing:border-box;border-radius:50%;border:1.5px solid var(--acc,#3567b5);background:transparent}'
   +'.f1-d.on{background:var(--acc,#3567b5)}';
  (document.head||document.documentElement).appendChild(s); }catch(e){} }
const pl=n=>{ const a=n%10, b=n%100; return a===1&&b!==11?'шаг':(a>=2&&a<=4&&(b<10||b>=20))?'шага':'шагов'; };
const SHOWN=new Set();
if(typeof addEventListener==='function') try{ addEventListener('hashchange',()=>{ if(!/^#\/ng\/rk3\/p\//.test(location.hash)) SHOWN.clear(); }); }catch(e){}
/* разметка кнопки. CUR — текущий вариант (index.html), id — тема. Вызывать только на условии задачи (k < 0) */
function html(CUR,id){ try{
  if(!CUR||!CUR.sq||!id||CUR.self!=null||!labOn()) return '';
  const N=CUR.sq.steps&&CUR.sq.steps.length; if(!(N>=2)) return '';
  const kk=kFor(id,N), sd=sdOf(CUR.seed);
  css(); if(!SHOWN.has(id)){ SHOWN.add(id); ev({t:id,sd,k:kk,a:'show'}); }
  const dots=Array.from({length:Math.min(N,12)},(_,i)=>`<i class="f1-d${i<kk?' on':''}"></i>`).join('');
  const sub=kk>0?`Покажу ${kk} ${pl(kk)} из ${N}, остальное — сам`:`Все ${N} ${pl(N)} — сам, без показанных`;
  return `<p class="f1-row"><button type="button" class="f1-go" data-f1-go aria-label="Пример с пропусками: ${esc(sub)}"><span class="f1-tx"><b>Пример с пропусками</b><small>${esc(sub)}</small></span><span class="f1-dots" aria-hidden="true">${dots}</span></button></p>`;
  }catch(e){ return ''; } }
let B=null;
function bind(v,CUR,upd,id){ B={v,CUR,upd,id}; }
/* нажатие: режим «Решу сам» этого же варианта, первые k шагов раскрыты */
document.addEventListener('click',e=>{ try{ const b=e.target&&e.target.closest&&e.target.closest('[data-f1-go]'); if(!b||!B||!B.CUR||!B.CUR.sq) return;
  const {CUR,upd,id}=B, N=CUR.sq.steps.length, kk=kFor(id,N), sd=sdOf(CUR.seed), was=CUR.mode;
  ls.set(KEY+id,String(used(id)+1));
  CUR.mode='try'; CUR.f1={seed:CUR.seed,k:kk}; CUR.hint={}; CUR.rev={}; for(let i=0;i<kk;i++) CUR.rev[i]=true; CUR.k=0;
  ev({t:id,sd,k:kk,a:'go'});
  if(was!=='try'){ try{ self.LABC&&self.LABC.ev('start',{t:id,sd}); }catch(_){} }
  upd(); }catch(_){} },true);
self.F1UI={html,bind,k,labOn,kFor,_shown:SHOWN};
})();
