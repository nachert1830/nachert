/* ═══════════ Подготовка — картхолдер (копия /new/, 30.11.2026) ═══════════
   «Пройти подготовку» → по центру большое окно: темы лежат стопкой, как карты в Wallet. Нажал тему — она выезжает:
   название и «Изучить». «Изучить» — карточка переворачивается, на ней разбор задачи-примера по шагам; кнопки — под карточкой.
   Начерт: темы подготовки PREP.TOPICS (пример и шаги из темы, чертёж — PREP.draw). Инжа: задание тетради, которым тренируют
   навык (IGUI.buildBlock — те же шаги, что в разборе). Пройденный разбор засчитывает навык (PREP.K.setDone).
   Игровая карта подготовки (#/prep) в копии больше не открывается с пути. Стили — design.css («картхолдер»). */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const P=()=>window.PREP;
const COL=['#2F6BFF','#16307f','#3EC7FF','#5B8CFF','#1B3FD1','#0a79cc','#3a76ff','#2fb6ff'];
const buzz=k=>{ try{ window.FX&&FX.buzz&&FX.buzz(k||'tick'); }catch(e){} };
let W=null;

function skills(k){ const p=P()&&P().PLANS&&P().PLANS[k]; if(!p) return null; return {p,list:p.skills.map((s,i)=>({s,i,ok:!!(P().K&&P().K.stDone(k,i))}))}; }
function bar(done,n){ const pc=n?Math.round(done/n*100):0; return `<div class="pc-bar"><span class="pc-fill" style="width:${Math.max(pc,6)}%"></span><b>${done} из ${n}</b></div>`; }

function open(k){ if(/^ig/.test(String(k))) return false; const D=skills(k); if(!D) return false; close(true);
  W=document.createElement('div'); W.className='pc'; W.setAttribute('role','dialog'); W.setAttribute('aria-modal','true'); W.setAttribute('aria-label','Подготовка');
  document.body.appendChild(W); W.innerHTML='<div class="pc-bg" data-x></div><div class="pc-box"></div>';
  W.querySelector('.pc-bg').onclick=()=>close();
  stack(k); requestAnimationFrame(()=>W&&W.classList.add('on')); document.body.classList.add('pc-open'); buzz('light'); return true; }
function close(now){ if(!W) return; const w=W; W=null; document.body.classList.remove('pc-open'); if(now){ w.remove(); return; } w.classList.remove('on'); setTimeout(()=>w.remove(),280); }
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&W) close(); });
window.addEventListener('hashchange',()=>{ if(W) close(true); });

/* ── список навыков — как эталон РК2 (30.11, ночь): блок прогресса с одной кнопкой, ниже навыки строками и большая задача в конце ── */
function stack(k,sel){ const D=skills(k), box=W.querySelector('.pc-box'), N=D.list.length, done=D.list.filter(x=>x.ok).length, first=D.list.findIndex(x=>!x.ok);
  const d=window.DZR&&DZR.get(k), v=(()=>{ try{ return typeof dzMyN==='function'?dzMyN(d):(typeof dzVar==='function'?dzVar():0); }catch(e){ return 0; } })();
  const big=typeof HDZ==='function'?(v&&window.DZR&&DZR.has&&DZR.has(k,v)?HDZ(k,v):HDZ(k)):'#/dz', pc=N?Math.round(done/N*100):0;
  box.className='pc-box pc-list'; box.dataset.k=k;
  box.innerHTML=`<div class="pc-hd"><div><small>${esc(D.p.label)}${D.p.title?' · '+esc(D.p.title):''}</small><b>Подготовка</b></div><button type="button" class="pc-x" data-x aria-label="Закрыть">×</button></div>
    <div class="pc-scroll rkq">
    <section class="rkp-hero rkq-hero pc-hero"><h1>${N+1} ${(N+1)%10===1&&(N+1)%100!==11?'шаг':(N+1)%10>=2&&(N+1)%10<=4&&((N+1)%100<12||(N+1)%100>14)?'шага':'шагов'} к заданию</h1>
      <div class="rkq-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${done}"><div class="rkq-mt"><b>${first<0?'Все шаги пройдены':'Пройдено '+done+' из '+N+' шагов'}</b><span>${pc}%</span></div><div class="rkq-bar"><i style="width:${pc}%"></i></div></div>
      ${first>=0?`<button type="button" class="btn pri lg rkp-go" data-j="${first}">${done?'Продолжить':'Начать'}: шаг ${first+1} →</button>`:`<a class="btn pri lg rkp-go" href="${big}">Задание${v?' · вариант '+v:''} →</a>`}</section>
    <ol class="rkq-steps rkp-path">${D.list.map((x,j)=>`<li class="rkp-n${x.ok?' ok':''}${j===first?' now':''}"><a href="#" data-j="${j}"><span class="rkq-n">${x.ok?'✓':j+1}</span><b>${esc(x.s.t)}</b></a></li>`).join('')}
      <li class="rkp-n boss${first<0?' now':''}"><a href="${big}" data-big><span class="rkq-n">${N+1}</span><b>Задание${v?' · вариант '+v:''}</b></a></li></ol></div>`;
  box.querySelector('.pc-x').onclick=()=>close();
  /* 01.12 (вечер): шаг начерта — настоящий уровень подготовки: условие (попробуй сам) → разбор → тест (prep/world.js) */
  box.querySelectorAll('[data-j]').forEach(c=>c.onclick=e=>{ e.preventDefault(); buzz('tick'); const sk=D.list[+c.dataset.j].s;
    if(sk.topic){ close(true); location.hash='#/prep/'+k+'/'+sk.topic; return; } learn(k,+c.dataset.j); });
  box.querySelectorAll('[data-big],a.rkp-go').forEach(a=>a.addEventListener('click',()=>close(true))); }

/* ── разбор примера на карточке ── */
function learn(k,j){ const D=skills(k), x=D.list[j], sk=x.s, box=W.querySelector('.pc-box');
  box.className='pc-box learn';
  box.innerHTML=`<div class="pc-hd"><button type="button" class="pc-bk" aria-label="К темам">←</button><div><small>Шаг ${j+1} из ${D.list.length}</small><b>${esc(sk.t)}</b></div><button type="button" class="pc-x" aria-label="Закрыть">×</button></div>
    <div class="pc-flip"><div class="pc-sheet" style="--c:${COL[j%COL.length]}"><div class="pc-stage pp"></div><p class="pc-cap"></p></div></div>
    <div class="pc-ctl"><button type="button" class="pc-b ghost" data-prev aria-label="Назад">←</button><div class="pc-steps"></div><button type="button" class="pc-b pri" data-next>Дальше →</button></div>`;
  box.querySelector('.pc-x').onclick=()=>close(); box.querySelector('.pc-bk').onclick=()=>{ buzz('light'); stack(k); };
  const stage=box.querySelector('.pc-stage'), cap=box.querySelector('.pc-cap'), stp=box.querySelector('.pc-steps'), nx=box.querySelector('[data-next]'), pv=box.querySelector('[data-prev]');
  const finish=()=>{ try{ if(P().K&&!P().K.stDone(k,j)) P().K.setDone(k,j,{t:Date.now(),ok:1,stars:1,how:'cards'}); }catch(e){} buzz('success');
    const nxt=D.list.findIndex((y,q)=>q>j&&!(P().K&&P().K.stDone(k,q))); if(nxt>=0) learn(k,nxt); else stack(k); };
  /* начерт: тема подготовки с шагами */
  try{ P().K&&P().K.css&&P().K.css(); }catch(e){}   /* стили чертежей подготовки */
  const T=sk.topic&&P().TOPICS?P().TOPICS[sk.topic]:null;
  if(T&&T.watch){ const Wt=T.watch, N=Wt.steps.length; let V=null,S=null; for(let t=0;t<50&&!S;t++){ V=Wt.V?Wt.V.call(T):T.make.call(T); S=V&&T.scene(V,null); }
    const task=(P().TASK||{})[sk.topic]||{find:sk.t,given:''};
    stage.innerHTML=`<div class="pc-find"><span>Найти</span>${esc(task.find||sk.t)}</div><svg class="pc-svg" aria-label="Чертёж"></svg>`;
    const svg=stage.querySelector('svg'); let i=-1;
    const draw=()=>{ try{ if(i<0) P().draw(svg,S,(task.show||[])); else { const s0=Wt.steps[i], prev=i?Wt.steps[i-1].roles:[], fresh=s0.roles.filter(r=>!prev.includes(r)); P().draw(svg,S,s0.roles,fresh);
        if(i&&fresh.length) svg.querySelectorAll('[data-role]').forEach(n=>{ if(!fresh.includes(n.dataset.role)) n.classList.add('pp-old'); }); } }catch(e){ console.error(e); }
      cap.textContent=i<0?(task.given?'Дано: '+task.given:'Условие. Подумай, с чего начнёшь.'):Wt.steps[i].cap;
      stp.innerHTML=`<span class="pc-mini"><i style="width:${Math.round((i+1)/N*100)}%"></i></span><small>${i<0?'условие':'шаг '+(i+1)+' из '+N}</small>`;
      nx.textContent=i<0?'Начать разбор →':i===N-1?'Готово ✓':'Дальше →'; pv.disabled=i<0; };
    nx.onclick=()=>{ if(i<N-1){ i++; buzz('tick'); draw(); } else finish(); }; pv.onclick=()=>{ if(i>-1){ i--; buzz('tick'); draw(); } };
    let sx=null; stage.addEventListener('pointerdown',e=>{ sx=e.clientX; }); stage.addEventListener('pointerup',e=>{ if(sx==null) return; const d=e.clientX-sx; sx=null; if(Math.abs(d)>45) (d<0?nx:pv).click(); });
    draw(); return; }
  /* инжа: задание тетради, которым тренируют навык — те же шаги, что в разборе */
  const m=/^#\/ig\/wb\/(\d+)/.exec(sk.see||sk.href||sk.go||''), md=m&&(window.IG_WB||[]).find(t=>t.n===+m[1]);
  if(md&&window.IGUI&&IGUI.buildBlock){ box.querySelector('.pc-ctl').hidden=true; box.classList.add('ig');
    const L=IGUI.loading?IGUI.loading(stage,'Готовлю разбор по шагам','Строю виды по 3D-модели — пара секунд'):null; if(L) L.p(1,3);
    setTimeout(()=>{ if(!W) return; try{ IGUI.buildBlock(stage,md,{}); }catch(e){ console.error(e); stage.innerHTML=`<p class="pc-cap">Разбор не построился на этом устройстве. <a href="#/ig/wb/${md.n}">Открыть задание ${md.n}</a></p>`; } if(L) L.done();
      const ctl=document.createElement('div'); ctl.className='pc-ctl'; ctl.innerHTML=`<a class="pc-b ghost" href="#/ig/wb/${md.n}">Задание ${md.n}</a><button type="button" class="pc-b pri">Тема понятна ✓</button>`;
      box.appendChild(ctl); ctl.querySelector('button').onclick=finish; },60);
    return; }
  /* навык без разбора (защита точек, ГОСТ) — сразу в раздел */
  stage.innerHTML=`<div class="pc-empty"><b>${esc(sk.t)}</b><p>Этот навык тренируется в своём разделе.</p><a class="pc-b pri" href="${esc(sk.see||sk.href||'#/')}">Открыть</a></div>`;
  box.querySelector('.pc-ctl').innerHTML=`<button type="button" class="pc-b ghost" data-back>← К темам</button><button type="button" class="pc-b pri" data-ok>Тема понятна ✓</button>`;
  box.querySelector('[data-back]').onclick=()=>stack(k); box.querySelector('[data-ok]').onclick=finish; }

/* «Пройти подготовку» в колоде ДЗ и на странице задания — открывает картхолдер */
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('[data-prepk]'); if(!a) return; e.preventDefault(); e.stopPropagation(); open(a.dataset.prepk); },true);
/* карта подготовки (#/prep/<ключ>) — мультяшная, не в стиле копии: с уровня («Дальше» после теста, значок карты) возвращаемся
   не на неё, а к заданию, и поверх — окно шагов. Прямой адрес карты по-прежнему открывает карту. */
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('a[href^="#/prep/"]'); if(!a) return;
  const m=/^#\/prep\/([a-z]+\d*)\/?$/.exec(a.getAttribute('href')||''), from=/^#\/prep\/[a-z]+\d*\/[^/]+/.test(location.hash); if(!m||!from) return;
  const k=m[1], p=P()&&P().PLANS&&P().PLANS[k]; if(!p||p.subj==='ig') return;
  e.preventDefault(); e.stopPropagation(); location.hash=p.go||'#/dz'; setTimeout(()=>open(k),350); },true);
window.PREPCARDS={open,close};
})();
