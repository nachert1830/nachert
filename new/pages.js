/* ═══════════ Страницы ночной сессии 30.11.2026 (копия /new/) ═══════════
   NIGHT.honesty(v) — #/honesty: «как сверяется ответ» — живые ответы модели (сырой текст до фильтра), каждое утверждение размечено:
     зелёное — сверено с решением (шаг N), красное — не сошлось и почему, серое — общий совет; итог после фильтра. Работает без сети
     (new/honesty-examples.json) и на своём тексте: «проверь сам» — тот же фильтр (honesty.js) в браузере.
   NIGHT.teach(v) — #/teach: преподавателю — где студенты застревают, частые вопросы, доля «не знаю». Без ключа журнала — пример с пометкой.
   NIGHT.method(v) — #/method: «Как мы учим» — принципы по docs/METHOD-RESEARCH.md: что делает сайт и проверенная ссылка.
   Стили — new/night.css (.hns-*, .tc-*), страницы — в общей обёртке сайта (.wrap.page). */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const crumbs=t=>{ try{ return crumbHTML([[t]]); }catch(e){ return ''; } };
let EX=null;
const loadEx=()=>EX||(EX=fetch('honesty-examples.json?v=2',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null));
const factsOf=e=>window.HONESTY?HONESTY.facts({points:e.facts.points,steps:e.facts.steps,numbers:e.facts.numbers,quoted:[],texts:e.facts.texts.map(x=>x.t),src:e.facts.texts.map(x=>x.src),numbersFromTexts:false}):null;
const VERD={verified:'✓ сверено с решением',general:'общий совет без фактов',cut:'вырезано несошедшееся',unknown:'«Не знаю точно»'};

/* ── #/honesty ── */
function honesty(v){
  v.innerHTML=`<div class="wrap page hns"><div class="ptop">${crumbs('Как сверяется ответ')}</div>
    <h1>Как Мармелад сверяет ответ</h1>
    <p class="mt-lead">Задачи решает точное ядро сайта — решатель строит каждый вариант. Модель только объясняет. Перед тем как ты увидишь ответ,
      фильтр честности разбирает его на утверждения — числа, точки, шаги, способы, видимость — и сверяет каждое с решением твоего варианта.
      Не сошлось — модель переписывает ответ; снова не сошлось — фраза вырезается; опоры не осталось — Мармелад говорит «не знаю точно».</p>
    <div id="hnStat"></div>
    <h2>Живые ответы модели</h2>
    <p>Слева направо: вопрос студента → сырой ответ модели (до фильтра), каждая фраза размечена → что увидел студент.
      <span class="hns-ok">зелёное</span> — сверено с решением, <span class="hns-bad">красное</span> — не сошлось (вырезается), <span class="hns-gen">серое</span> — общий совет без чисел и подписей.</p>
    <div id="hnEx"><p>Загружаю примеры…</p></div>
    <h2>Проверь сам</h2>
    <div class="hns-card hns-try"><p>Напиши любой ответ про вариант — фильтр сверит его тут же, в браузере, с решением этого варианта.</p>
      <label>Место: <select id="hnPlace"></select></label>
      <textarea id="hnTxt" aria-label="Текст ответа">Точка K₁ находится на шаге 5. Её высота z = 99 мм.</textarea>
      <div id="hnOut" aria-live="polite"></div></div>
    <p class="mt-note">Как устроен фильтр — server/lib/tutor/honesty.js (тот же файл работает в браузере — new/honesty.js). Замеры — docs/PITCH-FACTS.md.</p></div>`;
  loadEx().then(D=>{ if(!D||!window.BRAIN){ v.querySelector('#hnEx').innerHTML='<p>Примеры не загрузились.</p>'; return; }
    const s=D.stats||{}, st=v.querySelector('#hnStat'), b=s.bench, l=s.live;
    st.innerHTML=`<div class="hns-stat">
      <div><b>${esc(s.test.right)}</b><span>верных ответов из фактов ядра фильтр пропускает целиком (тест)</span></div>
      <div><b>${esc(s.test.plants)}</b><span>подсаженных ошибок ловит: чужая точка, сдвиг числа, несуществующий шаг, неверный способ (тест)</span></div>
      ${l?`<div><b>${l.verified} из ${l.claims}</b><span>утверждений в ${l.answers} живых ответах наставника сверены; фраз сохранено ${esc(l.kept)} (${esc(l.date)})</span></div>`:''}
      ${b?`<div><b>${b.agent.right} из ${b.n}</b><span>верно у агента с фильтром на бенчмарке, уверенно неверных — ${b.agent.wrongSure}, «не знаю» — ${b.agent.unknown}</span></div>`:''}
      ${s.traps?`<div><b>${s.traps.agent.right} из ${s.traps.agentDone}</b><span>ловушек без опоры (вариант без условия, несуществующая точка K₃) Мармелад решил верно; модель без сайта честно сказала «не знаю» в ${s.traps.bare.unknown} из ${s.traps.bareDone}</span></div>`:''}</div>
      <p class="mt-note">Источники: ${esc(s.test.src)}${l?'; '+esc(l.src):''}${b?'; '+esc(b.src):''}. ${b?'Для сравнения та же модель без агента (с размышлением): '+b.bare.right+' верно из '+b.bareDone+', уверенно неверных — '+b.bare.wrongSure+'. На этом наборе точность почти одинаковая; разница — агент называет шаг решения, откуда ответ, и его фразы сверены.':''}</p>`;
    v.querySelector('#hnEx').innerHTML=D.examples.map((e,i)=>{ const F=factsOf(e);
      return `<div class="hns-card"><p class="hns-q">${e.kind==='plant'?'<span class="tc-ex">подсадка</span> ':''}${esc(e.dz)}/${e.n}${e.step?', шаг '+e.step:''} · «${esc(e.q)}»</p>
        <div class="hns-k">Сырой ответ модели${e.kind==='live'?' · '+esc(e.model)+' · '+esc(e.date):' · в живой ответ вставлена ошибка'}</div>${F?BRAIN.marked(e.raw,F):esc(e.raw)}
        <div class="hns-k">${e.kind==='live'?'Что увидел студент · '+esc(VERD[e.verdict]||e.verdict):'Что увидит студент'}</div>
        <div class="hns-fin">${e.kind==='live'?esc(e.text).replace(/\n/g,'<br>'):esc(F?HONESTY.reviewSync(e.raw,F).text:'')}</div></div>`; }).join('');
    const sel=v.querySelector('#hnPlace'), seen=new Set();
    D.examples.forEach((e,i)=>{ const k=e.dz+'/'+e.n; if(seen.has(k)) return; seen.add(k); sel.insertAdjacentHTML('beforeend',`<option value="${i}">${esc(e.dz)} · вариант ${e.n}</option>`); });
    const run=()=>{ const e=D.examples[+sel.value], F=factsOf(e), t=v.querySelector('#hnTxt').value, r=HONESTY.reviewSync(t,F);
      v.querySelector('#hnOut').innerHTML=`<div class="hns-k">Разметка</div>${BRAIN.marked(t,F)}<div class="hns-k">Итог · ${esc(VERD[r.verdict]||r.verdict)}</div><div class="hns-fin">${esc(r.text)}</div>`; };
    sel.onchange=run; v.querySelector('#hnTxt').addEventListener('input',run); run(); });
  NEXT=null; return 'Как сверяется ответ'; }

/* ── #/teach ── */
const SAMPLE={stuck:[['Начерт · ДЗ №5','вар. 7, шаг 5 — точки K₁, K₂',14],['Начерт · ДЗ №4','вар. 13, шаг 3 — сферы-посредники',11],['ИГ · ДЗ №5','вар. 2, шаг 4 — разрез',8],['Начерт · ДЗ №5','вар. 21, шаг 3 — параллели',6]],
  asks:[['Почему плоскость через вершину?',9],['Как найти видимость прямой?',7],['Что такое очерк?',6],['Зачем касательная плоскость?',5]],unknown:'8 %',n:120};
function teach(v){ const inbox=(()=>{ try{ return JSON.parse(localStorage.getItem('luka_inbox')||'[]')||[]; }catch(e){ return []; } })();
  const mine=inbox.length>=5;
  const by={}; inbox.forEach(x=>{ const k=String(x.src||'').replace(/:\d+$/,''); by[k]=(by[k]||0)+1; });
  const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,6), max=top.length?top[0][1]:1, smax=SAMPLE.stuck[0][2];
  v.innerHTML=`<div class="wrap page"><div class="ptop">${crumbs('Преподавателю')}</div>
    <h1>Как Начерт помогает преподавателю</h1>
    <p class="mt-lead">Начерт — платформа самостоятельной работы студента между лекцией и семинаром. Материал — кафедры; порядок, практика, проверка и повторы — на сайте. Лекции, семинары, приём работ и оценки остаются за кафедрой.</p>
    <p class="mt-lead">Сайт не сдаёт задание за студента. Он ведёт по методичке: подготовка → метод → свой вариант → самопроверка → защита.
      Решение варианта открыто, но Мармелад сначала просит попробовать самому и объяснить шаг своими словами.</p>
    <ul>
      <li>Видно, <b>где застревают</b>: на каком задании, варианте и шаге студенты чаще всего просят помощи — без имён.</li>
      <li>Видно, <b>что спрашивают</b>: частые вопросы Мармеладу и доля ответов «не знаю точно» — сигнал, где методичку стоит дописать.</li>
      <li>Ответы наставника <b>сверены с решением</b>: фильтр честности не пропускает чисел и точек, которых нет в решении варианта (<a href="#/honesty">как это работает</a>).</li>
      <li>Что сайт не делает: не ставит оценок, не проверяет лист вместо преподавателя и не знает, кто какой студент.</li></ul>
    <h2>Где застревают ${mine?'':'<span class="tc-ex">пример</span>'}</h2>
    <p class="mt-note">${mine?'Вопросы без готового ответа в этом браузере (localStorage luka_inbox).':'Журнал сервера (lukamiss, tutorlog) доступен только с ключом журнала; без него — <b>пример</b> того, как выглядит сводка. Цифры ниже не настоящие.'}</p>
    <div class="hns-tbl-w"><table class="hns-tbl"><thead><tr><th>Задание</th><th>Место</th><th>Вопросов</th><th></th></tr></thead><tbody>
      ${mine?top.map(([k,n])=>`<tr><td>${esc(k.split(':')[0])}</td><td>${esc(k)}</td><td>${n}</td><td><div class="tc-bar"><i style="width:${Math.round(n/max*100)}%"></i></div></td></tr>`).join('')
        :SAMPLE.stuck.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${r[2]}</td><td><div class="tc-bar"><i style="width:${Math.round(r[2]/smax*100)}%"></i></div></td></tr>`).join('')}</tbody></table></div>
    <h2>Частые вопросы Мармеладу ${mine?'':'<span class="tc-ex">пример</span>'}</h2>
    <div class="hns-tbl-w"><table class="hns-tbl"><tbody>${(mine?inbox.slice(-6).reverse().map(x=>[x.q,'']):SAMPLE.asks).map(r=>`<tr><td>${esc(r[0])}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table></div>
    ${mine?'':`<p class="mt-note">Пример: доля «не знаю точно» — ${SAMPLE.unknown} из ${SAMPLE.n} вопросов.</p>`}
    <h2>Что нужно, чтобы видеть настоящие данные</h2>
    <p>Включить журнал на сервере кабинета (docs/LUKA.md, «Включение журнала»: ключ LUKA_KEY и развёртывание club.yml). После этого сводка строится по журналу
      <code>/api/luka/inbox</code> и пульту наставника — без имён и аккаунтов.</p></div>`;
  NEXT=null; return 'Преподавателю'; }

/* ── #/method — по docs/METHOD-RESEARCH.md: только то, что на сайте есть, и только проверенные ссылки ── */
function method(v){
  const step=(n,t,p,h,l)=>`<li><span class="mt-n">${n}</span><div><b>${t}</b><p>${p}</p>${h?`<a href="${h}">${l} →</a>`:''}</div></li>`;
  const pr=(t,p,src)=>`<div class="mt-pr"><b>${t}</b><p>${p}</p><small>${src}</small></div>`;
  v.innerHTML=`<div class="wrap page mt"><div class="ptop">${crumbs('Как мы учим')}</div>
    <h1>Как мы учим</h1>
    <p class="mt-lead">Начерт — методичка, а не решебник. Задача сайта — чтобы ты построил своё задание сам и понимал каждый шаг. Готовое решение
      открыто всегда, но это последняя ступень, а не первая. Мармелад — помощник методики: ведёт по ступенькам, просит объяснить самому,
      проверяет и напоминает повторить.</p>
    <p class="mt-lead">Лекции и семинары ведёт кафедра. Начерт отвечает за самостоятельную часть: материал — кафедры, а что решать сегодня,
      в каком порядке, когда повторить и где ошибка — подбирает сайт.</p>
    <h2>Путь к заданию</h2>
    <ol class="mt-st">
      ${step(1,'Подготовка','Навыки, из которых складывается решение: короткая задача → разбор по шагам → тест «где верно».','#/prep','Карта подготовки')}
      ${step(2,'Метод','Методичка задания: главная мысль, алгоритм твоего типа (шаги — чек-лист, «Почему так?» сначала объясни сам), пример по шагам.','#/dz','Задания')}
      ${step(3,'Свой вариант — сначала сам','Мармелад на входе в разбор предлагает попробовать первый шаг самому. Подсказки — по ступенькам: намёк → почему → шаг → числа.')}
      ${step(4,'Самопроверка','«Проверь себя» после шага, «объясни сам» своими словами, типичные ошибки, нормоконтроль листа по ИГ.')}
      ${step(5,'Защита и повтор','Вопросы защиты по одному — ответь, потом сверь. Незнакомое возвращается через 1 → 3 → 7 → 16 → 35 дней.','#/ng/learn','Тренировка дня')}
    </ol>
    <h2>Почему так — что говорят исследования</h2>
    <div class="mt-prs">
      ${pr('Сначала разобранный пример, потом — убираем шаги','Новичку нужен полный пример, затем шаги убираются по одному. На сайте: разбор варианта и пример в методичке, потом «Решаю сам» со скрытым шагом.','Sweller, Cooper, 1985 (Cognition and Instruction); Atkinson, Renkl, Merrill, 2003 (Journal of Educational Psychology)')}
      ${pr('Объясни сам','Кто объясняет себе каждый шаг, понимает глубже. На сайте: «Объясню сам одной фразой» у шага, «Почему так?» в алгоритме закрыто, пока не попробуешь.','Chi и др., 1994 (Cognitive Science); Aleven, Koedinger, 2002 (Cognitive Science)')}
      ${pr('Проверка себя вместо перечитывания','Попытка вспомнить укрепляет память сильнее, чем ещё один просмотр. На сайте: «проверь себя» в шагах, карточки защиты.','Roediger, Karpicke, 2006 (Psychological Science); Dunlosky и др., 2013')}
      ${pr('Повторение с интервалами','Тот же материал через растущие промежутки, а не много раз за вечер. На сайте: задачи тетради и карточки защиты возвращаются по лесенке дней.','Cepeda и др., 2006 (Psychological Bulletin)')}
      ${pr('Типы вперемешку','Задачи разных типов подряд учат выбирать способ, а не только выполнять его. На сайте: «Узнай тип» в тетради и в методичке ДЗ.','Rohrer, Taylor, 2007 (Instructional Science)')}
      ${pr('Сначала попытка','То, что додумал сам, помнится лучше увиденного, — если попытка посильная. На сайте: «сначала попробуй шаг сам», режим «Наставник» по умолчанию.','Bjork, 1994; Sinha, Kapur, 2021 (Review of Educational Research)')}
      ${pr('Подсказка на каждом шаге','Пошаговые компьютерные тьюторы почти догоняют живого репетитора; главное — обратная связь на шаге, а не на ответе.','VanLehn, 2011 (Educational Psychologist)')}
      ${pr('Пространство тренируется','Видеть за чертежом предмет — навык: тренировка даёт заметный и устойчивый рост. На сайте: тренажёр пространства и «представь, потом проверь в 3D».','Uttal и др., 2013 (Psychological Bulletin); Sorby, 2009 (International Journal of Science Education)')}
      ${pr('ИИ — с ограничениями','ИИ, который выдаёт готовый ответ, ухудшает результат без него; наставник, который ведёт по шагам и опирается на проверенное решение, помогает.','Bastani и др., 2025 (PNAS); Kestin, Miller и др., 2025 (Scientific Reports)')}
    </div>
    <h2>Честность</h2>
    <p>Мармелад старается не придумывать чисел: числа, точки и шаги в ответе сверяются с решением твоего варианта, нет опоры — «не знаю точно». Фильтр ловит не всё: ответ ИИ может быть ошибочным.
      <a href="#/honesty">Как сверяется ответ →</a></p>
    <h2>Откуда содержание</h2>
    <p>Условия задач, теория и методика — по учебным изданиям МГТУ им. Н.Э. Баумана (список — на странице <a href="#/about">«О проекте»</a>). Каждый чертёж — вычисленное построение, а изменения сайта проверяются автоматически. Проект неофициальный и не связан с МГТУ им. Н.Э. Баумана.</p>
    <p class="mt-note">Разборы ДЗ и тетради открыты бесплатно. Сайт лишь предлагает сначала разобраться — решать, как учиться, тебе. Ссылки проверены 30.11.2026.</p>
  </div>`;
  NEXT=null; return 'Как мы учим'; }

window.NIGHT={honesty,teach,method};
/* ── #/offline — подготовить к показу без сети ──
   Сайт уже работает офлайн через ../sw.js: всё, что открывалось, лежит в кэше («сначала сеть, без сети — кэш»). Но открывалось не всё.
   Кнопка проходит экраны сценария показа (docs/DEMO.md) в скрытом окне — их файлы ложатся в кэш — и докачивает данные (заготовки,
   примеры витрины, модули ДЗ). Потом можно включить «В самолёте» и проверить. */
const WARM=['#/','#/dz','#/ng5','#/ng5/7','#/ng4','#/ng4/13','#/ig5/7','#/honesty','#/method','#/teach','#/ng/learn','#/ng/learn/space/mix','#/ng/tasks/70','#/prep'];
function offline(v){ const sw='serviceWorker' in navigator, ctl=sw&&navigator.serviceWorker.controller;
  v.innerHTML=`<div class="wrap page mt"><div class="ptop">${crumbs('Без сети')}</div>
    <h1>Подготовить к показу без сети</h1>
    <p class="mt-lead">Нажми один раз при хорошем интернете — сайт сохранит экраны сценария показа: главную, методичку и разбор ДЗ №5, 3D, ИГ, витрину честности.
      После этого Мармелад, кнопки, 3D и витрина работают и без сети. Свободный вопрос наставнику без сети — честное «не знаю точно».</p>
    <div class="hns-card"><p id="ofSt">${!sw?'Этот браузер не умеет работать без сети.':ctl?'Офлайн-режим включён.':'Офлайн-режим включится после перезагрузки страницы (или сайт открыт не по https).'}</p>
      <button type="button" class="btn pri" id="ofGo"${sw?'':' disabled'}>Сохранить для показа без сети</button>
      <p class="mt-note" id="ofLog"></p></div>
    <p class="mt-note">Проверить: после «Готово» включи режим «В самолёте» и открой <a href="#/ng5/7">разбор ДЗ №5, вариант 7</a>.</p></div>`;
  v.querySelector('#ofGo').onclick=async()=>{ const b=v.querySelector('#ofGo'), log=v.querySelector('#ofLog'); b.disabled=true;
    const extra=['luka-lib.json?v=4','honesty-examples.json?v=2','night.css?v=2','voice.js?v=1','student.js?v=1','guide.js?v=4','pages.js?v=1','honesty.js?v=2'];
    /* сама страница и всё, что она подключила при первом заходе (до того, как service worker взял страницу, — мимо кэша) */
    const own=[location.pathname,location.pathname.replace(/\/?$/,'/')+'index.html'].concat([...document.querySelectorAll('script[src],link[rel=stylesheet][href]')].map(e=>e.src||e.href).filter(u=>u.indexOf(location.origin)===0));
    let n=0; for(const u of own.concat(extra)){ try{ log.textContent='Сохраняю файлы: '+(++n); await fetch(u,{cache:'reload'}); }catch(e){} }
    for(let i=0;i<WARM.length;i++){ log.textContent='Сохраняю экран '+(i+1)+' из '+WARM.length+': '+WARM[i];
      await new Promise(res=>{ const f=document.createElement('iframe'); f.style.cssText='position:fixed;left:-9999px;top:0;width:390px;height:844px;border:0'; f.setAttribute('aria-hidden','true'); f.tabIndex=-1;
        f.src=location.pathname+'?warm=1'+WARM[i]; const done=()=>{ try{ (f.contentWindow.performance.getEntriesByType('resource')||[]).forEach(()=>n++); }catch(e){} f.remove(); res(); };
        f.onload=()=>setTimeout(done,2600); setTimeout(done,9000); document.body.appendChild(f); }); }
    let cached=0; try{ for(const k of await caches.keys()){ const c=await caches.open(k); cached+=(await c.keys()).length; } }catch(e){}
    log.textContent='Готово: экранов '+WARM.length+', в кэше файлов — '+cached+'. Можно проверять без сети.'; b.disabled=false; b.textContent='Сохранить ещё раз';
    try{ localStorage.setItem('mm_offline',String(Date.now())); }catch(e){} };
  NEXT=null; return 'Без сети'; }
window.NIGHT.offline=offline;

})();
