/* ═══════════ U3 «Объясни себе» (08.12; docs/WEEK-MAX-2026-12-07.md, самообъяснение — Chi) — запасное исследование волны 2 ═══════════
   После разбора — тихо, один тап: «Почему этот шаг?» и 3 варианта. Ветвь — LABC.pick('e19-explain') === 'on' (по студенту, одна на весь сайт; нет записи или off — файл ничего не делает).
   Где: общий плеер разборов (НГ, поверхности, ДЗ) на последнем шаге, перед кнопкой «Готово». Подписи шагов плеер сам не отдаёт — файл запоминает те, что студент увидел
   (.pl-cap «Шаг k из n · текст»). Вопрос: о случайном виденном шаге j (не последнем): «Шаг j — … Для чего он нужен?»; верный ответ — подпись шага j + 1 (то, ради чего шаг делали:
   следующее построение опирается на него), два неверных — подписи других шагов этой же задачи. Нужны три разные подписи, иначе вопроса нет.
   Варианты и порядок — по зерну (id задачи), верный не всегда первый. Решение не блокируется; «Пропустить» нет — блок можно просто не трогать.
   Не больше одного нового элемента: пока на экране блок U1 (new/think.js), U3 не показывается. События: LABC.ev('xself', {sec, id, ok}) — раздел, id задачи, ответ верен (1/0). */
(function(){
'use strict';
const ID='e19-explain';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const on=()=>{ try{ return !!(window.LABC&&LABC.on&&LABC.on(ID)===true); }catch(e){ return false; } };
const ev=o=>{ try{ if(window.LABC&&LABC.ev) LABC.ev('xself',o); }catch(e){} };
const H=()=>String(location.hash||'');
const secOf=h=>window.THINK&&THINK.secOf?THINK.secOf(h):'other';
const hs=s=>{ s=String(s); let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; };
const short=s=>{ s=String(s||'').replace(/\s+/g,' ').trim(); if(s.length<=70) return s; const c=s.slice(0,70); return c.replace(/\s\S*$/,'')+'…'; };
const CAPS={}, DONE={};   /* CAPS[id][k] — подпись шага; DONE[id] — отвечено */
const idOf=()=>{ const n=(document.querySelector('.pl-num')||{}).textContent; return H().replace(/^#\/?/,'')+'|'+String(n||'').replace(/\s+/g,' ').trim().slice(0,12); };
function css(){ try{ if(document.getElementById('xsCss')) return; const s=document.createElement('style'); s.id='xsCss'; s.textContent=
  '.xself{display:block;grid-column:1/-1;flex:1 0 100%;order:-1;margin:0 0 8px;padding:10px 12px;border-radius:12px;border:1px dashed var(--line,#ccd);color:var(--ink,#222);font:500 14px/1.35 var(--sans,system-ui);animation:xsIn .3s ease-out;box-sizing:border-box;width:100%}'
 +'.xself .xs-h{margin:0 0 6px;font:700 13.5px/1.3 var(--sans,system-ui)}.xself .xs-h.ok{color:var(--grn,#1e8a4c)}.xself .xs-h.no{color:var(--mut,#667)}.xself .xs-s{margin:0 0 6px;color:var(--mut,#667);font:500 13px/1.3 var(--sans,system-ui)}'
 +'.xself .xs-o{display:grid;gap:6px}.xself .xs-o button{text-align:left;min-height:38px;padding:6px 12px;border-radius:12px;border:1px solid var(--line,#ccd);background:var(--surf,#fff);color:var(--ink,#222);font:500 13.5px/1.3 var(--sans,system-ui);cursor:pointer}'
 +'.xself .xs-o button b{display:inline;color:var(--mut,#667);margin-right:5px}.xself .xs-o button.right{border-color:var(--grn,#1e8a4c);box-shadow:inset 0 0 0 1px var(--grn,#1e8a4c)}.xself .xs-o button.wrong{border-color:var(--red,#c0392b);opacity:.8}.xself .xs-o button[disabled]{cursor:default}'
 +'@media(max-width:899px){.xself{padding-right:68px}}@keyframes xsIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.xself{animation:none}}';
  document.head.appendChild(s); }catch(e){} }
function build(id){ const c=CAPS[id]||{}, ks=Object.keys(c).map(Number).sort((a,b)=>a-b); if(ks.length<3) return null;
  const cand=ks.filter(k=>c[k+1]!=null); if(!cand.length) return null; const j=cand[hs(id+'|j')%cand.length], right=short(c[j+1]);
  const wrong=[]; ks.filter(k=>k!==j+1).map(k=>short(c[k])).sort((a,b)=>hs(id+'|'+a)-hs(id+'|'+b)).forEach(t=>{ if(wrong.length<2&&t&&t!==right&&!wrong.includes(t)) wrong.push(t); });
  if(!right||wrong.length<2) return null; const pos=hs(id+'|pos')%3; wrong.splice(pos,0,right); return {j,text:short(c[j]),o:wrong,c:pos}; }
function render(id){ const main=document.querySelector('.pl.is-last .pl-main'); if(!main||document.querySelector('.xself')||document.querySelector('.think')) return;
  const Q=build(id); if(!Q) return; css(); const box=document.createElement('div'); box.className='xself'; box.setAttribute('role','group'); box.setAttribute('aria-label','Объясни себе');
  box.innerHTML='<p class="xs-h">Почему этот шаг?</p><p class="xs-s">Шаг '+Q.j+' — '+esc(Q.text)+'. Для чего он нужен?</p><div class="xs-o">'+Q.o.map((t,i)=>'<button type="button" data-xs="'+i+'"><b>'+'АБВ'[i]+'.</b>'+esc(t)+'</button>').join('')+'</div>';
  main.parentNode.insertBefore(box,main.parentNode.firstElementChild||main); const sec=secOf(H());
  box.addEventListener('click',e=>{ const b=e.target.closest('[data-xs]'); if(!b||DONE[id]) return; DONE[id]=1; const i=+b.dataset.xs, ok=i===Q.c?1:0;
    box.querySelectorAll('[data-xs]').forEach((x,n)=>{ x.disabled=true; if(n===Q.c) x.classList.add('right'); else if(n===i) x.classList.add('wrong'); });
    const h=box.querySelector('.xs-h'); h.textContent=ok?'✓ Верно':'Не совсем — верный подсвечен'; h.classList.add(ok?'ok':'no'); ev({sec,id,ok}); }); }
function tick(){ try{ if(!/^#\/(ng|dz|ig)/.test(H())) return; const pl=document.querySelector('.pl'); if(!pl) return; const id=idOf();
  const cap=(document.querySelector('.pl-cap')||{}).textContent||''; const m=/Шаг (\d+) из (\d+) · (.+)/.exec(cap); if(m){ (CAPS[id]=CAPS[id]||{})[+m[1]]=m[3]; }
  if(!pl.classList.contains('is-last')||DONE[id]||!on()) return; render(id); }catch(e){} }
setInterval(tick,500);
window.EXPLAINSELF={_:{build,CAPS,DONE,hs,short,tick}};
})();
