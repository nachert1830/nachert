/* ═══ LABUI — экраны экспериментов недели РК3 (docs/PREREG-2026-12-07.md; ядро — ../lk/lib/lab.js, события — lab.js → LABC) ═══
   Вся логика волны 07.12 здесь; в new/index.html — только точки вызова с пометкой S4 (по 1–3 строки).
     H1 e2-socratic — «Решу сам» РК3, неверная сверка: ветвь plain «✗ Неверно», ветвь socratic — тёплый вопрос Мармелада
        по «Проверь себя» и «Частая ошибка» шага k* (тексты ядра, server/lib/rk3/explain.js), без ответа. В обеих — «Попробовать ещё раз»
        (тот же вариант: событие retry, НЕ res и НЕ журнал движка) и «Показать решение» (reveal → прежний экран с числом).
     H2 e3-plan — после первой сверки за день (МСК), ветвь plan: «План на завтра» (утро/день/вечер, файл .ics); на следующий день —
        строка «Твой план: тема → начать» на главной и на плане РК3.
     H3 e4-predict — «Смотрю», ветвь predict: перед шагами 2, 4, 6 «Как думаешь, что строим дальше?» (3 варианта), потом сам шаг.
     visit — раз в день (МСК) на раздел. Отказ: #/privacy, переключатель → localStorage lab_ok='0' (события не шлются, ветви — контроль).
     #/me — карточка «Эксперименты»: выгрузка GET /api/admin/lab/export → ../lk/lib/ab.js (те же числа, что tools/analyze-ab.js).
   События: k у pred/pred_skip — номер шага, перед которым вопрос (1-based: 2, 4, 6); sd — (seed>>>0).toString(36).
   Для показа: localStorage lab_force_<id> = ветвь (см. lab.js). */
(function(){ 'use strict';
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} }, del:k=>{ try{ localStorage.removeItem(k); }catch(e){} } };
const lab=()=>self.LAB||null;
const arm=id=>{ try{ if(self.LABC) return self.LABC.arm(id); }catch(e){} const x=lab()&&lab().byId(id); return x?x.control:null; };
const ev=(e,o)=>{ try{ if(self.LABC) self.LABC.ev(e,o); }catch(_){} };
const sdOf=s=>(Number(s)>>>0).toString(36);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MSK=3*3600e3, mday=t=>Math.floor(((t||Date.now())+MSK)/864e5);
/* первое предложение текста шага (как lead() в index.html) — тексты шагов с сервера, с разметкой <sub> и т. п. */
function lead(t){ t=String(t||''); const m=t.match(/^([\s\S]+?[.!?])\s+(?=[А-ЯЁA-Z0-9«(Α-Ω])/); return m?m[1]:t; }
const plain=t=>String(t||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
const lc1=t=>t&&/^[А-ЯЁ][а-яё]/.test(t)?t[0].toLowerCase()+t.slice(1):t;   /* имена точек (D, A″) не трогаем */
const noDot=t=>String(t||'').trim().replace(/[.!?…]+$/,'');
function css(){ if(document.getElementById('labUiCss')) return; const s=document.createElement('style'); s.id='labUiCss';
  s.textContent='.lab-card{margin:10px 0 0;padding:12px 14px;border-radius:14px;border:1px solid var(--line,#ddd);background:var(--surf,#fff);color:var(--ink,#222);font:500 14px/1.45 var(--sans,system-ui);animation:labIn .3s ease-out}'
   +'.lab-card .lab-h{margin:0 0 6px;font-weight:700}.lab-card .lab-h.no{color:var(--red,#c0392b)}.lab-card .lab-h.ok{color:var(--grn,#1e8a4c)}'
   +'.lab-mm{display:flex;gap:10px;align-items:flex-start;margin:6px 0 4px;padding:10px 12px;border-radius:12px;background:var(--soft,rgba(53,103,181,.07))}'
   +'.lab-mm>div>b{display:block;font-size:12.5px;color:var(--acc,#3567b5);margin-bottom:2px}.lab-mm p{margin:0}'
   +'.lab-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.lab-row button,.lab-row a{min-height:38px;padding:0 14px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 13.5px var(--sans,system-ui);cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}'
   +'.lab-row button.pri{background:var(--acc,#3567b5);color:#fff;border-color:transparent}.lab-row button.x{color:var(--mute,#777);font-weight:600;border-color:transparent;background:transparent}'
   +'.lab-opts{display:grid;gap:8px;margin-top:8px}.lab-opts button{text-align:left;min-height:42px;padding:8px 12px;border-radius:12px;border:1px solid var(--line,#ccc);background:var(--surf,#fff);color:var(--ink,#222);font:500 13.5px/1.35 var(--sans,system-ui);cursor:pointer}'
   +'.lab-opts button.right{border-color:var(--grn,#1e8a4c);box-shadow:inset 0 0 0 1px var(--grn,#1e8a4c)}.lab-opts button.wrong{border-color:var(--red,#c0392b)}'
   +'.lab-back{display:flex;align-items:center;gap:10px;margin:10px auto;max-width:720px;padding:10px 14px;border-radius:14px;border:1px solid var(--line,#ddd);background:var(--surf,#fff);font:500 14px/1.4 var(--sans,system-ui);color:var(--ink,#222)}'
   +'.lab-back span{flex:1}.lab-back a{font-weight:700;color:var(--acc,#3567b5)}.lab-back button{border:0;background:transparent;color:var(--mute,#777);font-size:18px;cursor:pointer}'
   +'.lab-sw{display:flex;gap:10px;align-items:center;margin-top:8px;font-size:14px}.lab-ow table{width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0 12px}.lab-ow td,.lab-ow th{padding:4px 6px;border-bottom:1px solid var(--line,#eee);text-align:left;vertical-align:top}'
   +'.lab-ow .lab-warn{padding:8px 10px;border-radius:10px;background:rgba(230,160,0,.12);font-weight:600}'
   +'@keyframes labIn{from{opacity:0;transform:translateY(4px)}}@media(prefers-reduced-motion:reduce){.lab-card{animation:none}}';
  document.head.appendChild(s); }
/* общий обработчик кнопок карточек: index.html отдаёт CUR и upd через bind (S4) */
let B=null;   /* {CUR, id, upd, v} — последний привязанный экран РК3 */
function bind(v,CUR,upd,id){ css(); B={v,CUR,upd,id}; }

/* ═════ H1 e2-socratic ═════ */
const E2='e2-socratic';
/* k* — последний шаг, где брал подсказку, иначе последний шаг построения (у которого есть «Проверь себя») */
function kStar(CUR){ const q=CUR.sq, N=q.steps.length, H=Object.keys(CUR.hint||{}).map(Number).filter(k=>k>=0&&k<N);
  if(H.length) return Math.max.apply(null,H);
  for(let k=N-1;k>=0;k--){ const x=q.steps[k].x; if(x&&(x.chk||x.err)) return k; } return N-1; }
/* искомое число в тексте — нельзя (ответ не выдаём): «34,5», «34.5», «34» */
function leaks(text,ans){ if(typeof ans!=='number'||!isFinite(ans)) return false; const r=Math.round(ans*10)/10, s=[String(r),String(r).replace('.',',')];
  if(Number.isInteger(r)) s.push(String(r)); return s.some(v=>new RegExp('(^|[^\\d.,])'+v.replace('.','\\.')+'(?![\\d])').test(text)); }
function socratic(CUR){ const q=CUR.sq, k=kStar(CUR), x=(q.steps[k]&&q.steps[k].x)||{}, chk=plain(x.chk), err=plain(x.err);
  let t='Ошибка — это данные: давай найдём, где разошлось. ';
  if(chk) t+='Проверь шаг '+(k+1)+': '+lc1(noDot(chk))+'. У тебя так? ';
  if(err) t+=(chk?'Если да — ':'')+'частая ошибка на этом шаге: '+lc1(noDot(err))+'. Нет ли этого на листе?';
  if(!chk&&!err) t+='Пройди шаги с конца: на каком твой лист впервые отличается от того, что ты сверял? Там и ищи.';
  if(leaks(t,q.ans)) t='Ошибка — это данные: давай найдём, где разошлось. Пройди шаг '+(k+1)+' ещё раз по пунктам «Проверь себя» — что на листе не так?';
  return {k,text:t,src:chk||err?'kb':'none'}; }
/* вызов из fin(ok) в index.html (S4). true — это повтор того же варианта: res и журнал движка не пишутся */
function onFin(CUR,id,ok,kind,mark,next){ const S=CUR.lab&&CUR.lab.seed===CUR.seed?CUR.lab:null, sd=sdOf(CUR.seed);
  if(S){ if(S.revealed) return true;
    S.n++; ev('retry',{t:id,sd,ok:ok?1:0,n:Math.min(9,S.n)}); S.open=!ok;
    try{ if(self.AGW) AGW.res(id,ok,Object.keys(CUR.hint||{}).length,{seed:CUR.seed>>>0,v:kind==='num'&&typeof CUR.num==='number'?CUR.num:undefined,x:CUR.hard,src:kind==='num'?1:0}); }catch(_){} if(ok&&mark){ try{ mark('sol'); mark('ok'); }catch(_){} } return true; }
  planNote(CUR,id,next);
  if(!ok){ const fb=arm(E2)==='socratic'?'socratic':'plain', s=fb==='socratic'?socratic(CUR):null;
    CUR.lab={seed:CUR.seed,open:true,n:0,fb,kind:kind==='num'?'num':'self',text:s?s.text:'',src:s?s.src:'none',k:s?s.k:-1};
    ev('fail',{t:id,sd,kind:CUR.lab.kind,fb,src:CUR.lab.src,k:CUR.lab.k}); }
  return false; }
const failOn=CUR=>!!(CUR&&CUR.self===false&&CUR.lab&&CUR.lab.seed===CUR.seed&&CUR.lab.open);
function failHTML(CUR){ const S=CUR.lab;
  return `<div class="rk3-q lab-card lab-fail" data-labfail role="status"><p class="lab-h no">✗ Неверно — ${S.kind==='num'?'число не сошлось с ответом':'построение не сошлось'}.${S.n?' Попытка '+(S.n+1)+'.':''}</p>`
   +(S.fb==='socratic'?`<div class="lab-mm"><div><b>Мармелад</b><p>${esc(S.text)}</p></div></div>`:'')
   +`<div class="lab-row"><button type="button" class="pri" data-labretry>Попробовать ещё раз</button><button type="button" data-labreveal>Показать решение</button></div></div>`; }

/* ═════ H2 e3-plan ═════ */
const E3='e3-plan', WN=['','утром','днём','вечером'], WH=[0,9,14,19];
const jget=k=>{ try{ return JSON.parse(ls.get(k)||'null'); }catch(e){ return null; } };
/* первая сверка за день (МСК): в ветви plan — карточка под результатом этого варианта */
function planNote(CUR,id,next){ const d=mday(); if(ls.get('lab_rday')===String(d)) return; ls.set('lab_rday',String(d));
  if(arm(E3)!=='plan') return; let n=null; try{ n=next&&next(); }catch(e){} n=n&&n.id?n:{id,t:''};
  ls.set('lab_pcard',JSON.stringify({d,seed:CUR.seed,t:n.id,name:plain(n.t)||'',a:0})); ev('plan',{t:n.id}); }
function planHTML(CUR){ const P=jget('lab_pcard'); if(!P||P.d!==mday()||P.seed!==CUR.seed||P.a===2) return '';
  const name=esc(P.name||'следующий шаг РК3');
  if(P.a===1){ const pl=jget('lab_plan')||{}; return `<div class="lab-card lab-plan" data-labplan><p class="lab-h ok">✓ План на завтра: ${name}, ${WN[pl.w]||''}.</p><p>Одна задача, минут на десять. Напомню строкой на сайте — или добавь в календарь.</p>`
    +`<div class="lab-row"><a href="${icsHref(pl)}" download="nachert-plan.ics" data-labics>Добавить в календарь (.ics)</a></div></div>`; }
  return `<div class="lab-card lab-plan" data-labplan><div class="lab-mm"><div><b>Мармелад</b><p>План на завтра: <b>${name}</b> — одна задача, минут на десять. Когда удобнее?</p></div></div>`
   +`<div class="lab-row"><button type="button" data-labw="1">Утром</button><button type="button" data-labw="2">Днём</button><button type="button" data-labw="3">Вечером</button><button type="button" class="x" data-labw="0">Не надо</button></div></div>`; }
function base(){ return location.origin+location.pathname; }
const pad=n=>String(n).padStart(2,'0');
function ics(pl,now){ now=now||new Date(); const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,WH[pl.w]||19,0,0);
  const loc=x=>x.getFullYear()+pad(x.getMonth()+1)+pad(x.getDate())+'T'+pad(x.getHours())+pad(x.getMinutes())+'00';
  const utc=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'), url=base()+'#/ng/rk3/p/'+encodeURIComponent(pl.t||'');
  const t=s=>String(s).replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nachert//lab//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:plan-'+utc(now)+'-'+Math.random().toString(36).slice(2,8)+'@nachert1830.ru',
    'DTSTAMP:'+utc(now),'DTSTART:'+loc(d),'DURATION:PT10M','SUMMARY:'+t('Начерт: '+(pl.name||'РК3')+' — одна задача'),'DESCRIPTION:'+t('План на сегодня, одна задача (минут десять): '+url),'URL:'+url,
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+t('Начерт: одна задача'),'TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n'); }
const icsHref=pl=>'data:text/calendar;charset=utf-8,'+encodeURIComponent(ics(pl));
function planPick(w){ const P=jget('lab_pcard'); if(!P) return; P.a=w?1:2; ls.set('lab_pcard',JSON.stringify(P));
  if(w){ ls.set('lab_plan',JSON.stringify({t:P.t,name:P.name,w,d:P.d})); ev('plan_ok',{t:P.t,w}); } else ev('plan_no',{t:P.t}); }
/* на следующий день (и ещё день после) — строка «Твой план» на главной и на плане РК3 */
function planBack(){ const pl=jget('lab_plan'); if(!pl||pl.done) return; const d=mday(); if(!(d>pl.d&&d-pl.d<=2)) return;
  if(!/^(#\/?|#\/ng\/rk3\/?|)$/.test(location.hash)) return; const v=document.getElementById('view'); if(!v||v.querySelector('.lab-back')) return;
  css(); const el=document.createElement('div'); el.className='lab-back'; el.setAttribute('role','status');
  el.innerHTML=`<span>Твой план: <b>${esc(pl.name||'шаг РК3')}</b>, одна задача.</span><a href="#/ng/rk3/p/${encodeURIComponent(pl.t||'')}" data-labback>Начать →</a><button type="button" aria-label="Скрыть" data-labbackx>×</button>`;
  v.insertBefore(el,v.firstChild); }

/* ═════ H3 e4-predict ═════ */
const E4='e4-predict', PK=[1,3,5];   /* индексы шагов 2, 4, 6 */
/* варианты: верный — первая фраза шага k, отвлекающие — первые фразы двух других шагов той же задачи (детерминированно по варианту) */
function options(q,k,seed){ const right=lead(q.steps[k].t), seen=new Set([plain(right)]), pool=[];
  const order=q.steps.map((_,j)=>j).filter(j=>j!==k).sort((a,b)=>(Math.abs(a-k)>1)-(Math.abs(b-k)>1)||(b>k)-(a>k)||a-b);
  for(const j of order){ const t=lead(q.steps[j].t), p=plain(t); if(!p||seen.has(p)) continue; seen.add(p); pool.push(t); }
  if(pool.length<2) return null;
  let h=(Number(seed)>>>0)^(k*2654435761>>>0); const rnd=()=>((h=Math.imul(h^(h>>>15),2246822507)>>>0)/4294967296);
  const two=[pool[Math.floor(rnd()*Math.min(4,pool.length))]]; const rest=pool.filter(x=>x!==two[0]); two.push(rest[Math.floor(rnd()*Math.min(3,rest.length))]);
  const o=[right].concat(two), idx=[0,1,2]; for(let i=2;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]]; }
  return {o:idx.map(i=>o[i]),c:idx.indexOf(0)}; }
/* перед шагом вперёд (index.html: step(+1), S4). true — показали вопрос вместо шага */
function gate(CUR,id,target,upd){ if(!CUR||!CUR.sq||CUR.mode==='try') return false; const q=CUR.sq;
  const P=CUR.pq&&CUR.pq.seed===CUR.seed?CUR.pq:null;
  if(P&&P.k===target){ if(P.a==null&&!P.skip) ev('pred_skip',{t:id,sd:sdOf(CUR.seed),k:target+1}); CUR.pq=null; (CUR.pdone=CUR.pdone||{})[CUR.seed+':'+target]=1; return false; }
  if(PK.indexOf(target)<0||target>=q.steps.length||arm(E4)!=='predict') return false;
  if(CUR.pdone&&CUR.pdone[CUR.seed+':'+target]) return false;
  const O=options(q,target,CUR.seed); if(!O) return false;
  CUR.pq={seed:CUR.seed,k:target,o:O.o,c:O.c,a:null}; if(upd) upd(); return true; }
const predOn=CUR=>!!(CUR&&CUR.pq&&CUR.pq.seed===CUR.seed&&CUR.pq.k===CUR.k+1);
function predHTML(CUR){ const P=CUR.pq, q=CUR.sq, L='АБВ';
  if(P.a==null) return `<div class="rk3-q lab-card lab-pred" data-labpred><p class="lab-h">Как думаешь, что строим дальше?</p><div class="lab-opts">${P.o.map((t,i)=>`<button type="button" data-labpa="${i}"><b>${L[i]}.</b> ${t}</button>`).join('')}</div>`
    +`<div class="lab-row"><button type="button" class="x" data-labpskip>Просто покажи</button></div></div>`;
  const ok=P.a===P.c, x=q.steps[P.k].x||{};
  return `<div class="rk3-q lab-card lab-pred" data-labpred><p class="lab-h ${ok?'ok':'no'}">${ok?'✓ Верно.':'Не совсем — вот почему.'}</p><div class="lab-opts">${P.o.map((t,i)=>i===P.c||i===P.a?`<button type="button" disabled class="${i===P.c?'right':'wrong'}"><b>${L[i]}.</b> ${t}</button>`:'').join('')}</div>`
    +(ok?'':`<p style="margin:8px 0 0">${x.goal?'Шаг '+(P.k+1)+': '+esc(x.goal):'Дальше по порядку — шаг '+(P.k+1)+'.'}</p>`)
    +`<div class="lab-row"><button type="button" class="pri" data-labpgo>Показать шаг ${P.k+1} →</button></div></div>`; }

/* ═════ watch / watch_end ═════ */
const W=new Set(), WE=new Set();
function open(CUR,id,mode){ if(mode!=='watch'||!CUR||CUR.seed==null) return; const key=id+':'+CUR.seed; if(W.has(key)) return; W.add(key); ev('watch',{t:id,sd:sdOf(CUR.seed)}); }
function end(CUR,id){ if(!CUR||CUR.mode==='try'||CUR.seed==null) return; const key=id+':'+CUR.seed; if(WE.has(key)) return; WE.add(key); ev('watch_end',{t:id,sd:sdOf(CUR.seed)}); }

/* ═════ клики карточек (делегирование) ═════ */
document.addEventListener('click',e=>{ const t=e.target.closest&&e.target.closest('[data-labretry],[data-labreveal],[data-labw],[data-labpa],[data-labpskip],[data-labpgo],[data-labback],[data-labbackx]'); if(!t) return;
  if(t.hasAttribute('data-labback')||t.hasAttribute('data-labbackx')){ const pl=jget('lab_plan'); if(pl){ pl.done=1; ls.set('lab_plan',JSON.stringify(pl)); if(t.hasAttribute('data-labback')) ev('plan_back',{t:pl.t}); }
    const b=t.closest('.lab-back'); if(b) b.remove(); return; }
  if(!B||!B.CUR) return; const {CUR,id,upd,v}=B, sd=sdOf(CUR.seed);
  if(t.hasAttribute('data-labretry')){ CUR.self=null; CUR.num=null; if(CUR.lab) CUR.lab.open=false; upd(); }
  else if(t.hasAttribute('data-labreveal')){ if(CUR.lab){ CUR.lab.open=false; CUR.lab.revealed=1; } ev('reveal',{t:id,sd}); upd(); }
  else if(t.hasAttribute('data-labw')){ planPick(+t.dataset.labw); upd(); }
  else if(t.hasAttribute('data-labpa')){ const P=CUR.pq; if(!P||P.a!=null) return; P.a=+t.dataset.labpa; ev('pred',{t:id,sd,k:P.k+1,ok:P.a===P.c?1:0}); try{ FX.buzz(8); }catch(_){} upd(); }
  else if(t.hasAttribute('data-labpskip')||t.hasAttribute('data-labpgo')){ const P=CUR.pq; if(!P) return; if(t.hasAttribute('data-labpskip')){ P.skip=1; ev('pred_skip',{t:id,sd,k:P.k+1}); }
    const nx=(v||document).querySelector('#rk3Sol [data-sstep="1"]'); if(nx) nx.click(); else { CUR.pq=null; upd(); } } });

/* ═════ visit: раз в день (МСК) на раздел ═════ */
function pgOf(h){ h=String(h||''); if(/^#\/ng\/rk3/.test(h)) return 'rk3'; if(/^#\/(dz|ng\d|ig\d)/.test(h)||/\/dz\//.test(h)) return 'dz';
  if(/^#\/ng/.test(h)) return 'ng'; if(/^#\/ig/.test(h)) return 'ig'; if(/^#?\/?$/.test(h)) return 'home'; return 'x'; }
function visit(){ const pg=pgOf(location.hash), d=mday(), V=jget('lab_vday')||{}; if(V[pg]===d) return; V[pg]=d; ls.set('lab_vday',JSON.stringify(V)); ev('visit',{pg}); }
function route(){ try{ visit(); }catch(e){} setTimeout(()=>{ try{ planBack(); }catch(e){} },400); }
addEventListener('hashchange',route); if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',route); else route();

/* ═════ #/privacy: абзац и переключатель отказа ═════ */
const labOn=()=>ls.get('lab_ok')!=='0';
function privacyHTML(){ return `<div id="lab-privacy"><h4>Сравнение вариантов подсказок</h4><p>Сайт анонимно сравнивает варианты подсказок в «Решу сам» и «Смотрю» к РК3, чтобы оставить те, что лучше учат.
 Каждому браузеру случайно достаётся один из двух вариантов — оба полные: решение всегда можно открыть. На сервер уходят только случайный номер браузера
 (не связан с кабинетом), вариант, тема, номер задачи, верно/неверно, число подсказок и раздел сайта — без имени, почты, IP и текста ответов. Хранится 400 дней.
 Отдельного согласия не спрашиваем: данные не позволяют узнать, кто вы. Можно отказаться — тогда вы видите обычный сайт, и ничего не отправляется.</p>
 <h4>Как сайт учится на поведении (с 15 декабря 2026 г.)</h4><p>Чтобы подсказки и помощник становились лучше, сайт анонимно записывает, как проходят шаги РК3 и подготовки к ДЗ, и как студенты пользуются помощником. Это те же случайный номер браузера и тема, плюс:
 сколько секунд прошло до первого касания шага и сколько вы на нём провели; в каком порядке открывали подсказки; сколько раз экран шага перерисовывался; чем кончился шаг (пошли дальше, открыли решение, нажали «Решу сам», ушли со страницы);
 про помощника — к какому шагу относился вопрос, <b>длина вопроса в знаках</b> (сам текст вопроса в эти записи не попадает), намерение, которое помощник распознал, идентификатор ответа, нажатие продолжения-подсказки, оценка 👍/👎 и причина из готового списка («не то», «непонятно», «слишком длинно», «дай подсказку проще», «ошибка»).
 Имени, почты, IP-адреса и текста ваших слов в этих записях нет. Они нужны для трёх вещей: подбирать параметры модели учебного процесса по всем студентам сразу, выбирать, каким стилем отвечать на каждый тип вопроса (коротко, по шагам, с аналогией, наводящим вопросом),
 и находить темы, где ответы чаще всего не помогают. Владелец видит только сводки, где не меньше 5 студентов. Хранится 400 дней. Отказаться можно тем же переключателем ниже или кнопкой «Нет» в уведомлении о cookie — тогда эти записи не отправляются.</p>
 <p><b>Вопросы ИИ-наставнику (с 16.12).</b> Текст вопроса и контекст задачи — без имени, почты и аккаунта — обрабатывает модель Claude Haiku (Anthropic) через сервис ProxyAPI; серверы модели находятся за рубежом. Если она не отвечает — модель Яндекса (серверы в РФ). Не пишите в вопросах личные данные. Перед первым вопросом окно наставника спрашивает согласие.</p>
 <label class="lab-sw"><input type="checkbox" data-labok${labOn()?' checked':''}> <span>Участвовать в сравнении подсказок</span></label></div>`; }
document.addEventListener('change',e=>{ const i=e.target.closest&&e.target.closest('[data-labok]'); if(!i) return; ls.set('lab_ok',i.checked?'1':'0'); });

/* ═════ #/me: карточка «Эксперименты» (только владельцу) ═════ */
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const tok=()=>{ const v=ls.get('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } };
function loadAB(){ if(self.LABAB) return Promise.resolve(self.LABAB);
  return new Promise((ok,no)=>{ const s=document.createElement('script'); s.src='../lk/lib/ab.js?v=1'; s.onload=()=>self.LABAB?ok(self.LABAB):no(new Error('ab.js')); s.onerror=()=>no(new Error('ab.js не загрузился')); document.head.appendChild(s); }); }
const f1=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1).replace('.',',')+' %', fpp=v=>v==null?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toFixed(1).replace('.',',')), fp=v=>v==null?'—':v<0.001?'<0,001':v.toFixed(3).replace('.',',');
function ownerTable(R){ return R.exps.map(r=>{ const tr=r.arms.find(a=>a!==r.control);
  return `<h3 style="margin:10px 0 2px;font-size:15px">${esc(r.id)}</h3><p class="ow-m" style="margin:0">студентов: ${r.arms.map(a=>esc(a)+' '+r.students[a]).join(', ')} · с триггером: ${r.arms.map(a=>esc(a)+' '+r.triggered[a]).join(', ')} · SRM p = ${fp(r.srm.p)}${r.srm.alarm?' — <b>перекос ветвей!</b>':''}</p>`
   +`<div style="overflow-x:auto"><table><tr><th>Метрика</th><th>${esc(r.control)}</th><th>${esc(tr)}</th><th>Разница, п. п. [95 % ДИ]</th><th>p</th><th>p Холм</th></tr>`
   +r.metrics.map(m=>{ const A=m.arms[r.control], Bm=m.arms[tr];
     return m.type==='bin'?`<tr><td><b>${m.metric}</b> <small>${esc(m.role)}</small></td><td>${A.k}/${A.n} = ${f1(A.p)}</td><td>${Bm.k}/${Bm.n} = ${f1(Bm.p)}</td><td>${m.diff?fpp(m.diff.d)+' ['+fpp(m.diff.lo)+'; '+fpp(m.diff.hi)+']':'—'}</td><td>${fp(m.p)}</td><td>${m.pHolm!=null?fp(m.pHolm):''}</td></tr>`
       :`<tr><td><b>${m.metric}</b> <small>${esc(m.role)}</small></td><td>n=${A.n}, ср. ${A.mean==null?'—':A.mean.toFixed(1)}</td><td>n=${Bm.n}, ср. ${Bm.mean==null?'—':Bm.mean.toFixed(1)}</td><td>${m.diff.d==null?'—':m.diff.d.toFixed(1)}</td><td>${fp(m.p)}</td><td></td></tr>`; }).join('')+'</table></div>'; }).join(''); }
/* «Что делают студенты» (владельцу): GET /api/admin/insights — только агрегаты (server/lib/agent/learn) */
function insights(el){ if(!el) return; css(); el.classList.add('lab-ow');
  el.innerHTML='<h2>Что делают студенты</h2><p class="ow-m">Сводка по анонимным событиям (группы меньше 5 студентов скрыты). Модель и бандит стиля учатся на них каждую ночь.</p><div data-insout class="ow-m">Загружаю…</div><button type="button" class="btn" data-insre>Обновить</button>';
  const out=el.querySelector('[data-insout]'), pc=v=>v==null?'—':String(v).replace('.',',')+' %', T=(h,rows)=>'<div style="overflow-x:auto"><table><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+(rows.length?rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c==null?'—':c)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+h.length+'">Пока мало данных</td></tr>')+'</table></div>';
  const run=()=>{ out.textContent='Загружаю…'; if(!API()){ out.textContent='Адрес сервера (CLUB_API) не задан.'; return; } const h={}, t=tok(); if(t&&/^[A-Za-z0-9_-]{20,64}$/.test(t)) h.authorization='Bearer '+t;
    fetch(API()+'/api/admin/insights',{headers:h,credentials:'omit',cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject(new Error(r.status===401||r.status===403?'нужен вход владельца':'ошибка '+r.status))).then(d=>{ const f=d.funnel||{}, L=d.learner||{}, n=d.night||{}, tn=n.tune||{}, cur=(L.versions||[]).find(v=>v.v===L.cur);
      out.innerHTML='<p class="ow-m">За '+d.days+' сут.: студентов '+d.students+'; вопросов помощнику '+(d.ask&&d.ask.n||0)+' (из них по подсказкам-кнопкам '+pc(d.ask&&d.ask.chip_pct)+'); 👍 '+(d.fb&&d.fb.up||0)+' / 👎 '+(d.fb&&d.fb.down||0)+'</p>'
       +'<h3 style="margin:10px 0 2px;font-size:15px">Воронка РК3</h3>'+T(['Открыли','Начали шаг','«Решу сам»','Решили','Решили без подсказок','Дошли до конца'],[[f.open,f.step,f.self,f.solved,f.solved_clean,f.fin]])
       +'<h3 style="margin:10px 0 2px;font-size:15px">Где застревают</h3>'+T(['Тема','Шаг','Студентов','Ушли','Решение','Подсказок','Повторов','Сек. на шаге'],(d.stuck||[]).map(x=>[x.t,x.k,x.students,x.leave+' ('+pc(x.leave_pct)+')',x.give,x.hints,x.repeats,x.med_s]))
       +'<h3 style="margin:10px 0 2px;font-size:15px">Намерения и оценки</h3>'+T(['Намерение','Студентов','Событий','👍','👎','Доля 👍'],(d.intents||[]).map(x=>[x.i,x.students,x.n,x.up,x.down,pc(x.up_pct)]))
       +'<h3 style="margin:10px 0 2px;font-size:15px">Стили ответа</h3>'+T(['Намерение','Стиль','👍','👎','Доля 👍'],(d.styles||[]).map(x=>[x.i,x.style,x.up,x.down,pc(x.up_pct)]))
       +T(['Бандит: намерение','Стиль','Наград','Побед, %'],(d.bandit||[]).map(x=>[x.i,x.style,x.n,pc(x.win_pct)]))
       +'<h3 style="margin:10px 0 2px;font-size:15px">Модель ученика, принятые параметры</h3><p class="ow-m">'+(cur?'Версия '+cur.v+' ('+new Date(cur.at).toLocaleDateString('ru-RU')+'): log-loss '+cur.m.base_ll+' → '+cur.m.ll+', ECE '+cur.m.base_ece+' → '+cur.m.ece+' на отложенных ('+cur.m.val_n+' набл.)':'Работает на параметрах по умолчанию')+'. Последняя ночь: '+(tn.accepted?'приняты новые':'без изменений ('+esc(tn.why||'—')+')')+(tn.cand?'; кандидат log-loss '+tn.cand.ll+', ECE '+tn.cand.ece:'')+'.</p>'; })
      .catch(e=>{ out.textContent='Не загрузилось: '+(e&&e.message||e); }); };
  el.querySelector('[data-insre]').addEventListener('click',run); run(); }
function owner(el){ if(!el) return; css(); el.classList.add('lab-ow');
  el.innerHTML=`<h2>Эксперименты</h2><p class="lab-warn">Срез — 14.12 (00:00 UTC). До этого решений не принимать: числа меняются, промежуточная значимость — шум (docs/PREREG-2026-12-07.md, раздел 5).</p>
   <p class="ow-m">H1 e2-socratic, H2 e3-plan, H3 e4-predict: доля по ветвям, 95 % ДИ, p (z / Фишер), p по Холму. Считается здесь из выгрузки, как <code>node tools/analyze-ab.js</code>.</p>
   <div data-labowout class="ow-m">Загружаю…</div><button type="button" class="btn" data-labowre>Обновить</button>`;
  const out=el.querySelector('[data-labowout]'), run=()=>{ out.textContent='Загружаю…';
    if(!API()){ out.textContent='Адрес сервера (CLUB_API) не задан.'; return; } const h={}; const t=tok(); if(t&&/^[A-Za-z0-9_-]{20,64}$/.test(t)) h.authorization='Bearer '+t;
    Promise.all([loadAB(),fetch(API()+'/api/admin/lab/export',{headers:h,credentials:'omit',cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject(new Error(r.status===401||r.status===403?'нужен вход владельца в кабинет (роль admin)':'ошибка '+r.status)))])
      .then(([AB,rows])=>{ const R=AB.analyzeAll(rows,{asof:Date.now()}); out.innerHTML=`<p class="ow-m">Событий: ${R.events} · на ${new Date().toLocaleString('ru-RU')}</p>`+ownerTable(R); })
      .catch(e=>{ out.textContent='Не загрузилось: '+(e&&e.message||e); }); };
  el.querySelector('[data-labowre]').addEventListener('click',run); run(); }

self.LABUI={insights,bind,onFin,failOn,failHTML,planHTML,gate,predOn,predHTML,open,end,privacyHTML,owner,
  _:{socratic,kStar,leaks,options,ics,pgOf,planNote,planPick,mday,sdOf}};
})();
