/* ═══ B0 — замер на всём сайте (решение владельца 08.12; docs/WEEK-MAX-2026-12-07.md «ГЛАВНОЕ ПРАВИЛО ВОЛНЫ 2»; docs/lab/BETS-SPEC.md §8) ═══
   Нейтральные события, только раздел и id задачи — без текста, без ответа студента:
     open {sec, id}   — открыл задачу или разбор (по адресу страницы);
     next {sec, id}   — открыл ДРУГУЮ задачу того же раздела в той же сессии (≤ 30 мин после прошлой);
     reveal {sec, id} — открыл решение / построение / ответ («Показать построение», «Показать ответ»);
     self {sec, id, ok} — ответил на проверку (вариант ответа) или отметил «сошлось / не сошлось».
   Разделы sec: tasks (разборы НГ #/ng/tasks, #/ng/path/tN), rk2, surf (поверхности), check («Проверь себя»), dz (вариант ДЗ #/ngN/V, #/igN/V),
   prep (подготовка к ДЗ #/prep/ngN/<навык>), ig (инжа: тетрадь, точки, разборы), rk3 (шаги РК3, в т. ч. бесплатный шаг 1).
   Одна функция B0.ev (через LABC.ev — очередь, пачки, отказ от статистики, служебные заходы — как у всех событий); раздел и id — B0.where(hash).
   Ни одной правки разметки: адрес — по hashchange, ответы и «показать» — делегированно по нажатию (селекторы SEL ниже).
   Экраны приёмов U1/U3 (claude/bets) встают в те же точки: B0.where() — где студент, событие open — момент «перед открытием разбора». */
(function(){ 'use strict';
if(!self.LABC||!self.LAB) return;
const ID=/[^a-z0-9_.:\/-]/g, cut=s=>String(s==null?'':s).toLowerCase().replace(ID,'').slice(0,40);
/* адрес → {sec, id}; не страница задачи — null */
function where(h){ h=String(h==null?location.hash:h); let m;
  if((m=/^#\/ng\/(?:tasks|path)\/t?(\d+)/.exec(h))) return {sec:'tasks',id:m[1]};
  if((m=/^#\/ng\/rk2\/(.+)$/.exec(h))) return {sec:'rk2',id:cut(m[1])};
  if((m=/^#\/ng\/surf\/([^/?#]+)/.exec(h))) return {sec:'surf',id:cut(m[1])};
  if((m=/^#\/ng\/check\/([^?#]+)$/.exec(h))) return {sec:'check',id:cut(m[1])};
  if((m=/^#\/(ng[1-5]|ig[2-6])\/(\d+)/.exec(h))) return {sec:'dz',id:m[1]+'/'+m[2]};
  if((m=/^#\/prep\/((?:ng|ig)\d)\/([a-z0-9_-]+)/.exec(h))&&!/^(go|test\d+)$/.test(m[2])) return {sec:'prep',id:m[1]+':'+m[2]};
  if((m=/^#\/ng\/rk3\/p\/([a-z0-9]+)/.exec(h))) return {sec:'rk3',id:m[1]};
  if((m=/^#\/ig\/([a-z0-9]+)\/([^?#]+)$/.exec(h))&&!/^(rk3|rk2|rk)$/.test(m[1])) return {sec:'ig',id:cut(m[1]+'/'+m[2])};
  return null; }
const SESSION=30*60e3, SAME=10*60e3;
let last=null;   /* {sec, id, at} — прошлое open */
function ev(e,o){ try{ if(!o||!o.sec||!o.id) return false; const x={sec:o.sec,id:cut(o.id)}; if(e==='self') x.ok=o.ok?1:0; self.LABC.ev(e,x); return true; }catch(err){ return false; } }
function onHash(){ try{ const w=where(location.hash); if(!w) return; const now=Date.now();
  if(last&&last.sec===w.sec&&last.id===w.id&&now-last.at<SAME){ last.at=now; return; }   /* перерисовка, подшаг того же разбора */
  if(last&&last.sec===w.sec&&last.id!==w.id&&now-last.at<SESSION) ev('next',w);
  ev('open',w); last={sec:w.sec,id:w.id,at:now}; }catch(e){} }
/* нажатия: что считать «показал решение» и «ответил на проверку» */
const SEL={reveal:'.pl-reveal,[data-act="reveal"],[data-thact="show"],[data-mans],.rkp-ansb',
  self:'.opt,[data-qa],[data-self],[data-sself]'};
document.addEventListener('click',e=>{ try{ const t=e.target&&e.target.closest?e.target:null; if(!t) return; const w=where(location.hash); if(!w) return;
  if(t.closest(SEL.reveal)){ ev('reveal',w); return; }
  const b=t.closest(SEL.self); if(!b||b.disabled) return;
  if(b.matches('[data-self],[data-sself]')){ ev('self',Object.assign({ok:(b.dataset.self||b.dataset.sself)==='1'},w)); return; }
  if(b.matches('[data-qa]')){ ev('self',Object.assign({ok:b.dataset.qa==='0'},w)); return; }   /* РК3: верный — исходный индекс 0 (new/index.html → rk3q) */
  /* .opt — верность ставит страница классом ok / no сразу после нажатия; уже отвеченный вопрос (lk) — не ответ */
  if(b.classList.contains('lk')) return;
  setTimeout(()=>{ try{ if(b.classList.contains('ok')) ev('self',Object.assign({ok:1},w)); else if(b.classList.contains('no')) ev('self',Object.assign({ok:0},w)); }catch(_){} },60);
}catch(err){} },true);
addEventListener('hashchange',onHash); if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',onHash); else onHash();
self.B0={ev,where,SEL,_hash:onHash};
})();
