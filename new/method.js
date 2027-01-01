/* ═══════════ Страница задания — только копия /new/ ═══════════
   Страница ДЗ — две вещи и ничего лишнего:
     1) ПУТЬ — навыки подготовки узлами на тропе (подпись — что делаем), узел открывает уровень карты подготовки (#/prep/<ДЗ>/…);
     2) РЕШЕНИЕ — в конце пути: свой вариант по шагам (#/ng4/13), лист, черновик.
   Всё, что объясняет (суть, главная мысль, порядок решения, ошибки, оформление, проверка, защита), — не на странице, а у Мармелада
   (new/guide.js): он отвечает, только когда студент спросил. Данные для него — METHOD.topics(d) из методики ДЗ (d.method).

   Адреса:  #/ng4           — страница задания
            #/ng4/how       — та же страница, Мармелад сразу открывает «Порядок решения»
            #/ng4/faq       — та же страница, Мармелад — «Частые ошибки»
            #/ng4/m/<тема>  — та же страница, Мармелад — тема (task, idea, algo, err, sheet, check, def)

   Хранение — localStorage nch_mk = {ng4:{q:{№:1|0}}} (ответы защиты; пишет guide.js), прогресс пути — PREP (prep/engine.js). */
(function(){
'use strict';
const KEY='nch_mk';
const load=()=>{ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } };
function S(id){ const a=load(), o=a[id]||{}; o.r=o.r||{}; o.c=o.c||{}; o.q=o.q||{}; return o; }
const esc=x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ARR='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
const PLAY='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const MAP='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>';

/* правила листа — для ответа Мармелада «Оформление листа» */
const RULES=[['Лист','каждая задача — на отдельном листе (обычно А3), рамка и основная надпись — ГОСТ 2.301, 2.104.'],
  ['Построения','тонко карандашом, линии построения не стирать.'],
  ['Обводка','заданное и найденное — основной, построения — тонкой, невидимое — штриховой (ГОСТ 2.303).'],
  ['Надписи','шрифт 5 и 3,5 (ГОСТ 2.304).']];

/* ── контекст задания: мой вариант, его тип и методика этого типа ── */
function ctx(d){
  const types=dzTypesOf(d), m=d.method||{}, T=m.types||{}, n=dzMyN(d), has=!!(n&&DZR.has(d.id,n));
  let type=n?(DZR.typeOf(d.id,n)||null):null;
  if(!type&&types.length===1) type=types[0];
  const x=type&&T[type.code]||(types.length===1?T[types[0].code]:null)||null;
  const P=window.PREP&&PREP.PLANS&&PREP.PLANS[d.id]||null;
  return {d,ng:d.course==='ng',types,m,T,n,has,type,x,P,multi:types.length>1};
}
function defOf(c){ return (c.m.defense||[]).concat(c.x&&c.x.defense||[]); }

/* ── знания для Мармелада: темы по запросу. {k, l — кнопка, html — ответ}. Пустые темы не выводятся ── */
function topics(d){ const c=ctx(d), {m,x,type}=c, L=[];
  const ess=m.essence||d.text||'', sheet=d.sheet||[];
  if(ess||sheet.length) L.push({k:'task',l:'Что сдать',html:(ess?`<p>${ess}</p>`:'')+(c.multi&&type?`<p><b>Твой тип:</b> ${esc(dzTyName(type))}.</p>`:'')+(sheet.length?`<ul>${sheet.map(s=>`<li>${s}</li>`).join('')}</ul>`:'')});
  if(m.idea||x&&x.idea) L.push({k:'idea',l:'Главная мысль',html:(m.idea?`<p>${m.idea}</p>`:'')+(x&&x.idea?`<p>${x.idea}</p>`:'')});
  if(x&&x.plan) L.push({k:'algo',l:'Порядок решения',html:`<ol>${x.plan.map(a=>`<li><b>${esc(a.t)}</b></li>`).join('')}</ol>`+(x.answer?`<p><b>В ответе:</b> ${x.answer}</p>`:''),
    more:x.plan.map((a,i)=>({q:(i+1)+'. '+a.t,a:'<b>'+esc(a.t)+'.</b> '+a.d+(a.why?'<br><b>Почему:</b> '+a.why:'')}))});
  else if(m.extra) L.push({k:'algo',l:'Порядок решения',html:m.extra});
  const mis=(m.mistakes||[]).concat(x&&x.mistakes||[]);
  if(mis.length) L.push({k:'err',l:'Частые ошибки',html:`<ul>${mis.map(s=>`<li>${s}</li>`).join('')}</ul>`});
  L.push({k:'sheet',l:'Оформление листа',html:`<ul>${(m.sheet||[]).map(s=>`<li>${s}</li>`).join('')}${RULES.map(([a,b])=>`<li><b>${a}:</b> ${b}</li>`).join('')}</ul>`});
  const ck=(x&&x.check||[]).concat(m.check||[]);
  if(ck.length) L.push({k:'check',l:'Проверь себя',html:`<ul>${ck.map(s=>`<li>${s}</li>`).join('')}</ul>`});
  if(defOf(c).length) L.push({k:'def',l:'Проведи защиту',act:'def'});
  if(m.theory&&m.theory.length) L.push({k:'theory',l:'Теория',html:`<ul>${m.theory.map(t=>`<li><a href="${t.h}">${esc(t.t)}</a></li>`).join('')}</ul>`});
  return L; }

/* ── путь: навыки подготовки; done — пройден, cur — следующий ── */
/* 01.12 (вечер): у инжи подготовки нет — только задание и решение */
function pathOf(d){ if(/^ig/.test(d.id)) return null;   /* 03.12: подготовка к ДЗ по инже убрана — только задание и решение */
  const P=window.PREP&&PREP.PLANS&&PREP.PLANS[d.id]; if(!P) return null;
  const sk=P.skills.map((s,i)=>({t:s.t,ok:PREP.stDone(d.id,i),href:s.topic?`#/prep/${d.id}/${s.topic}`:s.see||`#/prep/${d.id}`}));
  const cur=sk.findIndex(s=>!s.ok); return {sk,cur,done:sk.filter(s=>s.ok).length,n:sk.length}; }

/* тропа: узлы зигзагом, линия — svg под ними (координаты в процентах ширины, высота строки фиксирована) */
const ROW=78;
function trail(d,pa,sol){ const N=pa.sk.length+1, H=N*ROW, X=i=>i===N-1?50:[16,34,22,40][i%4], Y=i=>i*ROW+ROW/2;
  let path=`M${X(0)},${Y(0)}`; for(let i=1;i<N;i++){ const ym=(Y(i-1)+Y(i))/2; path+=` C${X(i-1)},${ym} ${X(i)},${ym} ${X(i)},${Y(i)}`; }
  const done=pa.cur<0?N-1:pa.cur;
  let dpath=`M${X(0)},${Y(0)}`; for(let i=1;i<=done;i++){ const ym=(Y(i-1)+Y(i))/2; dpath+=` C${X(i-1)},${ym} ${X(i)},${ym} ${X(i)},${Y(i)}`; }
  return `<div class="dzp-trail" style="height:${H}px">
    <svg class="dzp-road" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/>${done?`<path class="on" d="${dpath}"/>`:''}</svg>
    <ol class="dzp-nodes">${pa.sk.map((s,i)=>`<li class="${s.ok?'ok':i===pa.cur?'cur':''}" style="top:${Y(i)}px;--x:${X(i)}%">
      <a href="${s.href}" aria-label="Навык ${i+1}: ${esc(s.t)}${s.ok?' — пройден':''}"><span class="dzp-n">${s.ok?'✓':i+1}</span><b>${esc(s.t)}</b></a></li>`).join('')}
      <li class="fin${pa.cur<0?' cur':''}" style="top:${Y(N-1)}px;--x:50%">${sol}</li></ol></div>`; }

/* ── экран задания ── */
/* подошёл день повтора темы (new/fp.js кладёт список в браузер) — говорим об этом на карточке */
function lstDue(){ try{ const q=JSON.parse(localStorage.getItem('nch_fpq')||'null'), past=q?(Date.now()-q.t)/864e5:0, L=q?q.L.filter(x=>x[1]-past<=0):[]; return L.length?'Пора повторить: '+esc(L[0][0])+(L.length>1?' и ещё '+(L.length-1):''):''; }catch(e){ return ''; } }
function view(v,d,focus){
  const c=ctx(d), due=dzDue(d), pa=pathOf(d), n=c.n, ig=!c.ng;
  const solHref=c.has?HDZ(d.id,n):null;
  /* 03.12: у ДЗ по инже — одна кнопка «Открыть решение», сразу в решение (без окна с 3D и подготовки) */
  const sol=c.has?(ig?`<a class="dzp-sol" href="${solHref}"><span class="dzp-pl">${PLAY}</span><span><small>Вариант ${n}</small><b>Открыть решение</b></span></a>`:`<a class="dzp-sol" href="${solHref}" data-mklsol="${d.id}"><span class="dzp-pl">${PLAY}</span><span><small>Решение</small><b>Вариант ${n}</b></span></a>`)
    :n?`<p class="dzp-soon">Разбор варианта ${n} скоро. <button type="button" class="dzp-chg" data-mkpick>Другой вариант</button></p>`
    :`<form class="dzp-vin" autocomplete="off"><label for="dzpV">Твой вариант</label><div class="dzp-vrow"><input id="dzpV" type="number" inputmode="numeric" min="1" max="${dzCount(d)}" placeholder="№" enterkeyhint="go"><button type="submit">Открыть</button></div></form>`;   /* 02.12: вместо красной кнопки — поле ввода варианта */
  const chips=c.has?[c.ng?['Лист',HDZ(d.id,n,'list')]:null,c.ng?['Черновик',HDZ(d.id,n,'draft')]:null,c.ng&&d.id==='ng3'?['Как на листе',HDZ(d.id,n,'sheet')]:null,dzHasSec(d,'3d')?['3D',HDZ(d.id,'3d')]:null].filter(Boolean):[];
  v.innerHTML=pageHTML({crumbs:null,next:null,noBottom:true,cls:'dzx dzp'+(ig?' igx':''),body:`
    <div class="dzp-top">${dzBackHTML('#/dz/'+d.course)}${dzShareHTML(HDZ(d.id),d.label+' — путь и решение')}</div>
    <div class="dzp-hd ${d.course}">
      <span class="dzp-k">${esc(d.label)} · ${d.course==='ng'?'Начерт':'Инж. графика'}</span>
      <h1>${esc(d.title)}</h1>
      <div class="dzp-meta">${due?`<span class="dzp-due ${due.st}">${due.st==='past'?'срок был':'до'} ${due.txt.replace(/^[а-я]+, /,'')}${due.left>=0?' · '+(due.left===0?'сегодня':due.left+' дн.'):''}</span>`:''}
        <button type="button" class="dzp-var${n?'':' no'}" data-mkpick aria-label="Сменить вариант">вар. <b>${n||'?'}</b> ▾</button></div>
    </div>
    <div class="mk-pickbox" hidden>${numsHTML(d)}</div>
    ${pa?`<section class="dzp-sec dzp-only" aria-label="Подготовка и решение">
      <button type="button" class="dzp-prep" data-prepk="${d.id}"><span class="ddl-t"><i style="width:${Math.max(8,Math.round(pa.done/pa.n*100))}%"></i><em>${pa.done} из ${pa.n}</em></span><b>${pa.done?(pa.done===pa.n?'Подготовка пройдена':'Продолжить подготовку'):'Пройти подготовку'}</b></button>
      ${sol}</section>`
    :`<section class="dzp-sec dzp-only">${sol}</section>`}   <!-- копия: игровой путь (trail) убран, подготовка — картхолдер (new/prepcards.js) -->
    ${dzHasSec(d,'lst')?`<a class="dzp-prep dzp-lst" href="${HDZ(d.id,'lst')}"><b>Проверь свой лист</b><small>${lstDue()||'Реши на бумаге — найду ошибку и покажу, чего ты не понял'}</small></a>`:''}
    ${chips.length?`<nav class="dzp-chips" aria-label="Решение">${chips.map(([t,h])=>`<a href="${h}">${t}</a>`).join('')}</nav>`:''}`});
  bind(v,c);
  /* рисунок задания — из колоды (dzdeck.js); на прямом заходе колода грузится позже */
  /* 01.12 (вечер): рисунок в шапке задания убран (был «стикером не в тему») */
  setLast({s:d.course,kind:'dz',id:d.id+'/m',href:HDZ(d.id),label:d.label,sub:dzCourse(d.course)+' · ДЗ'});
  /* адрес с темой (#/ng4/how, /faq, /m/<тема>) — Мармелад открывает её сам: студент сам пришёл за этим */
  if(focus) setTimeout(()=>{ try{ window.GUIDE&&GUIDE.topic&&GUIDE.topic(d.id,focus); }catch(e){} },500);
  return d.label; }

function numsHTML(d){ const N=dzCount(d);
  return `<div class="mk-nums" role="group" aria-label="Номер варианта">${Array.from({length:N},(_,i)=>i+1).map(k=>`<button type="button" data-mkv="${k}"${DZR.has(d.id,k)?'':' class="off"'}>${k}</button>`).join('')}</div>
    ${d.course==='ig'&&DZR.numbers?`<details class="mk-pics"><summary>Найти по картинке</summary><div class="mk-pg">${DZR.numbers(d.id).map(k=>`<button type="button" data-mkv="${k}"><img alt="" loading="lazy" decoding="async" src="${dzThumb(d,k)}"><b>${k}</b></button>`).join('')}</div></details>`:''}`; }

function bind(v,c){ const d=c.d;
  v.addEventListener('click',e=>{
    if(e.target.closest('[data-mkpick]')){ const box=v.querySelector('.mk-pickbox'); box.hidden=!box.hidden; try{ FX.buzz('tick'); }catch(_){ } return; }
    const nb=e.target.closest('[data-mkv]'); if(nb){ const k=+nb.dataset.mkv; dzSetVar(k); try{ FX.buzz('tick'); }catch(_){ } view(v,d,null); return; }
  });
  const f=v.querySelector('.dzp-vin'); if(f) f.addEventListener('submit',e=>{ e.preventDefault(); const i=f.querySelector('input'), k=Math.round(+i.value), N=dzCount(d);
    if(!(k>=1&&k<=N)){ i.classList.add('bad'); i.setCustomValidity&&i.setCustomValidity('От 1 до '+N); i.reportValidity&&i.reportValidity(); setTimeout(()=>{ i.classList.remove('bad'); i.setCustomValidity&&i.setCustomValidity(''); },1500); return; }
    dzSetVar(k); try{ FX.buzz('tick'); }catch(_){ } try{ i.blur(); }catch(_){ } view(v,d,null); }); }

/* ── список ДЗ предмета (главная предмета): ДЗ по сроку → страница задания; решение — сбоку ── */
function progOf(d){ const p=pathOf(d); return p?{r:p.done,n:p.n}:{r:0,n:0}; }
function dzList(cr){ const L=DZR.list(cr); if(!L.length) return ''; const v=dzVar();
  const due=L.map(d=>({d,due:dzDue(d)})), nx=due.filter(x=>x.due&&x.due.left>=0).sort((a,b)=>a.due.left-b.due.left)[0];
  return `<section class="mkl" data-c="${cr}" aria-label="ДЗ · ${dzCourse(cr)}">
    <div class="mkl-hd"><div><span class="mkl-k">ДЗ · ${dzCourse(cr)}</span></div>
      <button type="button" class="mkl-v${v?'':' no'}" data-mklv>${v?'<small>вариант</small><b>'+v+'</b>':'<small>вариант</small><b>?</b>'}</button></div>
    <div class="mkl-pick" hidden><div class="mk-nums">${Array.from({length:30},(_,i)=>i+1).map(k=>`<button type="button" data-mklset="${k}"${k===v?' aria-pressed="true"':''}>${k}</button>`).join('')}</div></div>
    <ul class="mkl-list">${due.map(({d,due:u})=>{ const p=progOf(d), n=dzMyN(d), has=n&&DZR.has(d.id,n), now=nx&&nx.d===d;
      return `<li class="${now?'now':''}${u&&u.st==='past'?' past':''}"><a class="mkl-main" href="${HDZ(d.id)}"><span class="mkl-no">${d.num}</span><span class="mkl-t"><b>${esc(d.title)}${now?'<em>Сейчас</em>':''}</b>
        <small>${u?(u.st==='past'?'срок был '+u.txt:'до '+u.txt+(u.left===0?' · сегодня':' · '+u.left+' дн.')):''}${p.n?' · путь '+p.r+'/'+p.n:''}</small></span></a>
        ${has?`<a class="mkl-sol" href="${HDZ(d.id,n)}" data-mklsol="${d.id}" aria-label="${esc(d.label)}: решение варианта ${n}"><small>решение</small><b>вар. ${n}</b></a>`:''}</li>`; }).join('')}</ul></section>`; }
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-mklv]'); if(b){ const s=b.closest('.mkl'), p=s&&s.querySelector('.mkl-pick'); if(p) p.hidden=!p.hidden; return; }
  const k=e.target.closest&&e.target.closest('[data-mklset]'); if(k){ dzSetVar(+k.dataset.mklset); try{ FX.buzz('tick'); }catch(_){ } document.querySelectorAll('.mkl').forEach(s=>{ s.outerHTML=dzList(s.dataset.c); }); return; }
  /* «Решение» — сразу разбор: без экрана «подготовка или решение», режим «Смотрю» */
  const so=e.target.closest&&e.target.closest('[data-mklsol]'); if(so){ const id=so.dataset.mklsol; try{ window.PREP&&PREP.skipGate&&PREP.skipGate(id); }catch(_){ }
    if(/^ng/.test(id)) try{ const o=JSON.parse(localStorage.getItem('nch_dzmode')||'{}')||{}; o[id]='watch'; localStorage.setItem('nch_dzmode',JSON.stringify(o)); }catch(_){ } }
});

/* ── главная: «Сдаётся скоро» — ближайшее ДЗ каждого предмета: путь и решение ── */
function homeNow(){ if(!window.DZR) return '';
  const rows=['ng','ig'].map(cr=>DZR.list(cr).map(d=>({d,u:dzDue(d)})).filter(x=>x.u&&x.u.left>=0).sort((a,b)=>a.u.left-b.u.left)[0]).filter(Boolean);
  if(!rows.length) return '';
  return `<section class="mkh" aria-label="Сдаётся скоро"><h2 class="mkh-h">Сдаётся скоро</h2>${rows.map(({d,u})=>{ const n=dzMyN(d), has=n&&DZR.has(d.id,n), p=progOf(d);
    return `<div class="mkh-c ${d.course}"><a class="mkh-main" href="${HDZ(d.id)}"><span class="mkh-k">${dzCourse(d.course)} · ${esc(d.label)} · <span class="${u.st}">${u.left===0?'сегодня':u.left+' дн.'}</span></span>
      <b>${esc(d.title)}</b>${p.n?`<span class="mkh-p"><span class="mk-bar"><i style="width:${Math.round(p.r/p.n*100)}%"></i></span><small>путь ${p.r}/${p.n}</small></span>`:''}</a>
      <div class="mkh-a"><a class="mkh-b" href="${HDZ(d.id)}">Путь</a>${has?`<a class="mkh-b2" href="${HDZ(d.id,n)}" data-mklsol="${d.id}">Решение · вар. ${n}</a>`:`<a class="mkh-b2" href="${HDZ(d.id)}">Выбрать вариант</a>`}</div></div>`; }).join('')}</section>`; }

/* ── колода «ДЗ» (dzdeck.js): раскрытая карточка — путь точками и две кнопки ── */
window.dzDeckCard=function(d){ const n=dzMyN(d), has=n&&DZR.has(d.id,n), pa=pathOf(d);
  /* дизайн 30.11.2026: прогресс подготовки — линией загрузки; есть подготовка — «Пройти подготовку», нет — просто «Открыть» */
  if(/^ig/.test(d.id)) return `<a class="go" href="${has?HDZ(d.id,n):HDZ(d.id)}">Открыть решение</a>`;   /* 03.12: у инжи — одна кнопка, сразу в решение */
  if(!pa) return `<a class="go" href="${HDZ(d.id)}">Открыть</a>`+(has?`<a class="go2" href="${HDZ(d.id,n)}" data-mklsol="${d.id}">Решение · вариант ${n}</a>`:'');
  const pc=Math.round(pa.done/pa.n*100);   /* 0 из N — полоса пустая (ширина 0, без min-width из gem.css), подпись остаётся */
  return `<a class="ddl" href="${HDZ(d.id)}" data-prepk="${d.id}" aria-label="Подготовка: ${pa.done} из ${pa.n}"><span class="ddl-t"><i style="${pa.done?`width:${Math.max(pc,8)}%`:'width:0;min-width:0'}"></i><em>${pa.done} из ${pa.n}</em></span></a>`+
    `<a class="go" href="${HDZ(d.id)}" data-prepk="${d.id}">${pa.done?(pa.done===pa.n?'Подготовка пройдена':'Продолжить подготовку'):'Пройти подготовку'}</a>`+
    (has?`<a class="go2" href="${HDZ(d.id,n)}" data-mklsol="${d.id}">Решение · вариант ${n}</a>`:''); };
window.dzDeckGo=function(d){ return window.dzDeckCard(d); };

/* плашка в разборе варианта — больше не показывается: разбор — только чертёж */
function strip(){ return ''; }

self.METHOD={view,dzList,homeNow,strip,progress:progOf,defense:d=>defOf(ctx(d)),ctx,topics,path:pathOf};
})();
