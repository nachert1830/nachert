/* ═══ BKUI — W4 e8-back «Оглянись назад» (Пойа): экран ВЕРНОГО результата сверки «Решу сам» РК3 ═══
   docs/HYPOTHESES-2026-12-07.md §2 (W4), docs/HISTORIC-PRODUCT-2026-12-07.md §13, §14.3; запись — lk/lib/lab.js, id e8-back.
   Ветвь on (LABC.on('e8-back') === true): под итогом и под карточкой плана H2 (если она есть) — одна строка
     «Где ещё работает этот приём?» + ответ по теме из данных, что сайт уже получил вместе с задачей (T.wb — номера рабочей тетради
     с тем же приёмом, сервер server/lib/rk3/gen.js → /api/rk3/task → T) — без модели и без сети;
     кнопка «Попробовать на другом варианте» — тот же механизм, что «Другая задача этого типа» (data-snew → fresh('try') в index.html).
   Ветвь off, нет помощника LABC, нет записи, вне окна, служебный заход, любая ошибка — '' (сегодняшний сайт пиксель в пиксель).
   В момент ошибки (неверная сверка) — ничего: там H1. Верный «Попробовать ещё раз» того же варианта (H1) — тоже ничего: это retry, не res.
   События: LABC.ev('back', {t, sd, k}) — показ (раз на вариант); {t, sd, k, a:'go'} — нажата кнопка. sd — (seed>>>0).toString(36), как у start.
   Классы — свой префикс bkw- (в new/index.html есть .bk-card и ~30 правил display:none!important — их не задевать).
   В new/index.html — только <script defer> и точка вызова с пометкой S4 в solHTML. */
(function(){ 'use strict';
const ID='e8-back';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sdOf=s=>(Number(s)>>>0).toString(36);
/* приём включён — только строго true от помощника регистратора (new/lab.js); всё прочее — выкл */
function labOn(){ try{ const L=self.LABC; return !!(L&&typeof L.on==='function'&&L.on(ID)===true); }catch(e){ return false; } }
function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('back',o); }catch(e){} }
/* ответ «где ещё» — из T.wb: [[номер, '№ 79: квадрат без преобразования'], …]; нет данных — только вопрос */
function where(T){ const L=(T&&Array.isArray(T.wb)?T.wb:[]).map(x=>Array.isArray(x)?String(x[1]||'').trim():'').filter(Boolean).slice(0,4);
  return L.length?'В рабочей тетради — '+L.join('; ')+'.':''; }
function css(){ try{ if(document.getElementById('bkwCss')) return; const s=document.createElement('style'); s.id='bkwCss';
  s.textContent='.bkw-line{display:block;margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px dashed var(--line,#ccc);color:var(--ink,#222);font:500 14px/1.45 var(--sans,system-ui)}'
   +'.bkw-line .bkw-q{margin:0}.bkw-line .bkw-q b{font-weight:700}'
   +'.bkw-line .bkw-go{display:inline-flex;align-items:center;min-height:38px;margin-top:8px;padding:0 14px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 13.5px var(--sans,system-ui);cursor:pointer}';
  (document.head||document.documentElement).appendChild(s); }catch(e){} }
const SHOWN=new Set();
/* разметка строки. CUR — текущий вариант (index.html), id — тема, T — данные темы. Вызывать только на экране итога «Решу сам» */
function html(CUR,id,T){ try{
  if(!CUR||CUR.mode!=='try'||CUR.self!==true||!CUR.sq||!id) return '';
  if(CUR.lab&&CUR.lab.seed===CUR.seed) return '';   /* повтор варианта после ошибки (H1, lab-ui.js onFin: retry, не res) — не триггер W4 */
  if(!labOn()) return '';
  const sd=sdOf(CUR.seed), k=typeof CUR.k==='number'?CUR.k:null, ans=where(T);
  css(); const key=id+':'+sd; if(!SHOWN.has(key)){ SHOWN.add(key); const o={t:id,sd}; if(k!=null) o.k=k; ev(o); }
  return `<div class="bkw-line" role="note" data-bkw><p class="bkw-q"><b>Где ещё работает этот приём?</b>${ans?' '+esc(ans):''}</p>`
   +`<button type="button" class="bkw-go" data-snew data-bkw-go data-bkw-t="${esc(id)}" data-bkw-sd="${esc(sd)}"${k!=null?` data-bkw-k="${k}"`:''}>Попробовать на другом варианте</button></div>`;
  }catch(e){ return ''; } }
/* нажатие: событие go (тема и вариант — из кнопки: обработчик index.html тут же заменит вариант) */
function onClick(e){ try{ const b=e.target&&e.target.closest&&e.target.closest('[data-bkw-go]'); if(!b) return;
  const o={t:b.getAttribute('data-bkw-t'),sd:b.getAttribute('data-bkw-sd'),a:'go'}, k=b.getAttribute('data-bkw-k'); if(k!=null&&k!=='') o.k=+k; ev(o); }catch(_){} }
try{ document.addEventListener('click',onClick,true); }catch(e){}
self.BKUI={html,labOn,where,_shown:SHOWN};
})();
