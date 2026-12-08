/* ═══════════ Звезда наставника и мягкое свечение его кнопки (08.12, решение автора: всё новое — через наставника) ═══════════
   1) TSTAR — ОДНА иконка наставника на всём сайте: четырёхлучевая звезда с вогнутыми сторонами и плавным градиентом
      бирюза → синий акцент сайта → коралл → янтарь. Один <symbol id="tstar"> с градиентом #tstar-g на странице,
      везде <use>: TSTAR.html(px, класс) → готовый <svg>. Не копия логотипа Gemini: другая палитра, наклон 14°, мягче вогнутость.
   2) TUTORGLOW — общий механизм для приёмов волны 2. Существующая кнопка наставника мягко загорается (1–2 пульса в цветах
      звезды, дальше тихий ореол), по нажатию в окне наставника появляется реплика с ответами-кнопками.
      Новых элементов на странице нет, раскладка не сдвигается. События сам НЕ шлёт — их шлют приёмы через onGo/onNo/onShow.
        TUTORGLOW.glow({id, text, onGo, onNo, onShow, onExpire, go, no, ttl}) → true (загорится или в очереди) | false
        TUTORGLOW.can()  → можно ли загореться прямо сейчас;  TUTORGLOW.why() → причина отказа ('' — можно)
   Всё в try/catch: сбой = обычный сайт. */
(function(){
'use strict';
const SID='tstar', GID='tstar-g';
/* четыре луча, вогнутые стороны (квадратичные кривые), наклон 14° */
const PATH='M12 1.6Q13.4 10.6 22.4 12Q13.4 13.4 12 22.4Q10.6 13.4 1.6 12Q10.6 10.6 12 1.6Z';
const COLORS=['#17b8c8','#2f7bea','#f0647c','#ffb13b'];   /* бирюза · синий акцент · коралл · янтарь */
function defs(){ try{ if(!document.body||document.getElementById(SID)) return;
  const d=document.createElement('div'); d.setAttribute('aria-hidden','true'); d.style.cssText='position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  d.innerHTML='<svg width="0" height="0" focusable="false"><defs><linearGradient id="'+GID+'" x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">'
    +'<stop offset="0" stop-color="'+COLORS[0]+'"/><stop offset=".36" stop-color="'+COLORS[1]+'"/><stop offset=".7" stop-color="'+COLORS[2]+'"/><stop offset="1" stop-color="'+COLORS[3]+'"/></linearGradient></defs>'
    +'<symbol id="'+SID+'" viewBox="0 0 24 24"><path d="'+PATH+'" fill="url(#'+GID+')" transform="rotate(14 12 12)"/></symbol></svg>';
  document.body.insertBefore(d,document.body.firstChild); }catch(e){} }
function html(px,cls){ px=px||22; defs(); return '<svg class="tstar'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" width="'+px+'" height="'+px+'" aria-hidden="true" focusable="false"><use href="#'+SID+'"/></svg>'; }
window.TSTAR={html,PATH,COLORS,id:SID};
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',defs); else defs();

/* ── стили: звезда и свечение (один раз) ── */
const CSS=`
.tstar{display:inline-block;flex:none;vertical-align:middle;overflow:visible}
/* кнопка наставника — спокойный светлый круг: цветная звезда читается на нём в обеих темах */
.rk3t-fab,.rk3t-ask{background:var(--surf,#fff)!important;color:var(--ink,#0e1730)!important;border:1px solid var(--line2,#c2d1e3)!important;animation:none!important;box-shadow:0 10px 24px -12px rgba(15,40,90,.45)}
.rk3t-fab svg,.rk3t-ask svg{filter:none!important}
.rk3t-ic{background:var(--surf2,#f3f7fc)!important;border:1px solid var(--line,#dbe4ef)}
.rk3t-c.pri .tstar{margin-right:-1px}
@keyframes tgPulse{0%{box-shadow:0 0 0 0 rgba(47,123,234,0),0 0 0 0 rgba(240,100,124,0)}
  45%{box-shadow:-3px -2px 18px 3px rgba(23,184,200,.55),3px 3px 18px 3px rgba(240,100,124,.5)}
  100%{box-shadow:-2px -1px 14px 1px rgba(23,184,200,.32),2px 2px 14px 1px rgba(255,177,59,.34)}}
@keyframes tgRing{0%{box-shadow:inset 0 0 0 0 rgba(47,123,234,0)}45%{box-shadow:inset 0 0 0 2px rgba(47,123,234,.75),inset 0 0 14px 2px rgba(240,100,124,.28)}100%{box-shadow:inset 0 0 0 1.5px rgba(47,123,234,.5),inset 0 0 10px 1px rgba(255,177,59,.2)}}
html .tg-glow{animation:tgPulse 1.7s ease-in-out 2 forwards!important;border-color:transparent!important}
html .rk3t-c.tg-glow{animation-name:tgRing!important}
@media (prefers-reduced-motion:reduce){
  html .tg-glow{animation:none!important;box-shadow:-2px -1px 14px 1px rgba(23,184,200,.32),2px 2px 14px 1px rgba(255,177,59,.34)}
  html .rk3t-c.tg-glow{box-shadow:inset 0 0 0 1.5px rgba(47,123,234,.5),inset 0 0 10px 1px rgba(255,177,59,.2)}}
.rk3t .tg-q{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rk3t .tg-q button[disabled]{opacity:.55;cursor:default}
`;
function css(){ try{ if(document.getElementById('tg-css')) return; const s=document.createElement('style'); s.id='tg-css'; s.textContent=CSS; document.head.appendChild(s); }catch(e){} }
css();

/* ═══════════ TUTORGLOW ═══════════ */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SEEN='tg_seen', FAILTAIL=15000, GAP=1500, MAXQ=4;
let cur=null, queue=[], failAt=0, obs=null, watch=0, off=false;
const day=()=>{ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); };
const seenGet=()=>{ try{ const o=JSON.parse(localStorage.getItem(SEEN)||'{}')||{}, t=day(), r={}; Object.keys(o).forEach(k=>{ if(o[k]===t) r[k]=t; }); return r; }catch(e){ return {}; } };
const seenSet=id=>{ try{ const o=seenGet(); o[id]=day(); localStorage.setItem(SEEN,JSON.stringify(o)); }catch(e){} };
const shown=el=>{ try{ if(!el||!el.isConnected) return false; const r=el.getBoundingClientRect(), s=getComputedStyle(el); return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!el.hidden; }catch(e){ return false; } };
/* кнопка наставника на текущем экране: угловая звезда → кнопка в строке под шагом → звезда у задачи билета */
function target(){ try{ const f=document.querySelector('.rk3t-fab'); if(shown(f)) return f;
  const c=[].find.call(document.querySelectorAll('.rk3t-row .rk3t-c.pri'),shown); if(c) return c;
  return [].find.call(document.querySelectorAll('.rk3t-ask'),shown)||null; }catch(e){ return null; } }
const winOpen=()=>{ try{ const w=document.querySelector('.rk3t'); return !!(w&&w.classList.contains('on')&&!w.classList.contains('min')); }catch(e){ return false; } };
/* момент после неверной сверки (H1, new/lab-ui.js: карточка [data-labfail]); держим ещё FAILTAIL после неё */
function failNow(){ try{ if(document.querySelector('[data-labfail]')){ failAt=Date.now(); return true; } }catch(e){} return Date.now()-failAt<FAILTAIL; }
function watchFail(){ if(obs||!window.MutationObserver||!document.body) return; let t=0;
  obs=new MutationObserver(()=>{ if(t) return; t=setTimeout(()=>{ t=0; failNow(); },250); }); obs.observe(document.body,{childList:true,subtree:true}); failNow(); }
/* почему нельзя загораться ('' — можно); busy в can() считается, в glow() — нет (очередь) */
function block(){ try{ if(off) return 'off';
  if(document.visibilityState==='hidden') return 'hidden';
  if(winOpen()) return 'window';
  if(failNow()) return 'fail';
  if(document.querySelector('.lab-nudge')) return 'nudge';
  if(!target()) return 'notarget'; return ''; }catch(e){ return 'error'; } }
const why=()=>{ try{ return block()||(cur?'busy':''); }catch(e){ return 'error'; } };
const can=()=>!why();

function stop(c,reason){ try{ if(!c||c.done) return; c.done=1; clearTimeout(c.timer); if(c.el) c.el.classList.remove('tg-glow');
  if(cur===c){ cur=null; clearInterval(watch); watch=0; }
  if(reason==='ttl'&&c.o.onExpire) try{ c.o.onExpire(); }catch(e){}
  setTimeout(next,GAP); }catch(e){} }
function next(){ try{ if(cur||!queue.length) return; if(block()) { if(queue.length&&!off) setTimeout(next,GAP*2); return; } light(queue.shift()); }catch(e){} }
function light(o){ try{ const el=target(); if(!el) return false; css(); seenSet(o.id);
  const c={o,el,timer:0,done:0}; cur=c; el.classList.add('tg-glow'); c.timer=setTimeout(()=>stop(c,'ttl'),o.ttl);
  clearInterval(watch); watch=setInterval(()=>{ try{ if(c.done) return; const b=block(); if(b&&b!=='notarget'||!c.el.isConnected||!shown(c.el)){
      const e2=b?null:target(); if(e2&&e2!==c.el){ c.el.classList.remove('tg-glow'); c.el=e2; e2.classList.add('tg-glow'); } else stop(c,'blocked'); } }catch(e){ stop(c,'error'); } },500);
  if(o.onShow) try{ o.onShow(); }catch(e){}
  return true; }catch(e){ return false; } }

/* нажатие на светящуюся кнопку: окно наставника с репликой и ответами-кнопками (тот же компонент, что ответы Мармелада — RK3T.lk) */
function say(c){ try{ const o=c.o, R=window.RK3T; stop(c,'click'); if(!R||!R.lk) return;
  if(typeof o.talk==='function'){ o.talk(R); return; }   /* свой разговор в окне (W0): приём сам кладёт реплику через RK3T.lk */
  let ans=0;
  const btns=(dis,pick)=>'<div class="tg-q lk-q"><button type="button" class="pri" data-tg="go"'+(dis?' disabled':'')+'>'+esc(o.go)+'</button><button type="button" data-tg="no"'+(dis?' disabled':'')+'>'+esc(o.no)+'</button></div>';
  const body='<p>'+esc(o.text)+'</p>';
  const bind=host=>{ try{ if(!host) return; host.querySelectorAll('[data-tg]').forEach(b=>{ if(ans) b.disabled=true; b.onclick=()=>{ if(ans) return; ans=1; host.querySelectorAll('[data-tg]').forEach(x=>{ x.disabled=true; });
      try{ (b.dataset.tg==='go'?o.onGo:o.onNo)&&(b.dataset.tg==='go'?o.onGo:o.onNo)(); }catch(e){} }; }); }catch(e){} };
  R.lk({h:body+btns(false),hs:body,bind}); }catch(e){} }
window.addEventListener('click',e=>{ try{ const c=cur; if(!c||c.done||!c.el.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); say(c); }catch(x){} },true);
document.addEventListener('keydown',e=>{ try{ if(e.key==='Escape'&&cur) stop(cur,'esc'); }catch(x){} });

function glow(o){ try{ if(!o||typeof o!=='object'||!o.id||!o.text) return false; const id=String(o.id); if(off) return false;
  if(seenGet()[id]||(cur&&cur.o.id===id)||queue.some(q=>q.id===id)) return false;
  const b=block(); if(b) return false;
  const q={id,text:String(o.text),onGo:o.onGo,onNo:o.onNo,onShow:o.onShow,onExpire:o.onExpire,talk:o.talk,go:o.go||'Да, давай',no:o.no||'Не сейчас',ttl:Math.max(1000,+o.ttl||20000)};
  watchFail();
  if(cur){ if(queue.length>=MAXQ) return false; queue.push(q); return true; }
  return light(q); }catch(e){ return false; } }

window.TUTORGLOW={glow,can,why,
  /* для приёмов и тестов: погасить, выключить, сбросить «уже было сегодня» */
  clear(){ try{ queue=[]; if(cur) stop(cur,'clear'); }catch(e){} },
  disable(v){ off=v!==false; if(off) this.clear(); },
  reset(){ try{ localStorage.removeItem(SEEN); }catch(e){} failAt=0; },
  get active(){ return cur?cur.o.id:null; }};
try{ watchFail(); }catch(e){}
})();
