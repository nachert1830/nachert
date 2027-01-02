/* ═══════════ Мармелад у чертежа (копия /new/) ═══════════
   Мини-желе (jelly.js, size:'mini') в левом нижнем углу чертежа — тот же агент, что на главной, и тот же движок ответов (brain.js).
   Нажал — облачко: готовые вопросы по текущему шагу и поле «спроси Мармелада». Отвечает в четыре ступени, от бесплатной к платной:
     1) кнопки — ответы из данных шага (решатель: шаг, «почему так», намёк, числа, «проверь себя»; словарь GLOSS; ошибки методики ДЗ);
     2) свой вопрос — BRAIN.match: норма текста, тип вопроса, точки и номер шага → уверенность 0…1;
     3) уверенность средняя — «Ты про это?»: 2–3 ближайших вопроса кнопками;
     4) уверенность низкая — ИИ: Мармелад на сервере (/api/tutor/chat, режим explain), ответ сверен с решением. Вне ДЗ или без входа —
        честное «не знаю точно» и «спросить владельца».
   Агент действует: «покажи на чертеже» (подсветка нового на шаге), «перейди на шаг 5», «открой 3D». Под каждым ответом — источник
   (шаг разбора, словарь, заготовка, методика). Память вкладки и «где застрял» — BRAIN.remember / BRAIN.stuck.
   Вопросы без заготовки копятся (localStorage luka_inbox, событие TRACK luka, POST /api/luka/miss) — из них растут заготовки.
   Файл и классы (.lk-b, .lk-w, .lk-q, .lk-in, .lk-say) сохранили имя «Лука» — так его знают плееры и проверки.
   Подключение: PLAYER.mount(…, {luka:{dz,n}|{task}}), buildBlock(…, {luka}) — плеер сам ставит агента на каждый шаг (LUKA.attach).
   30.11.2026 (методика, docs/METHOD-RESEARCH.md): режим по умолчанию — «Мармелад» (coach), переключатель «Подсказки / Разбор»;
   лесенка «намёк → почему → шаг → числа» одна у кнопок и у ИИ: в «Мармеладе» следующая ступень открывается после предыдущей;
   на входе в разбор варианта — «сначала попробуй шаг сам» (попытка засчитывается в картину студента, new/student.js);
   «проверь себя» — с ответом «сходится / не сходится», несошедшееся уходит в повторение; «объясни сам» — в картину студента;
   3D — «сначала представь, потом проверь»: модель открывается в нужном ракурсе с подсветкой точек шага (TASK3D.view/highlight);
   команды: «вид сверху», «спереди», «слева», «вдоль оси», «вдоль AB», «покрути», «где AB входит в поверхность», «приблизь K1». */
(function(){
'use strict';
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* ссылка из данных/ответа — только своя (#…, /…, ../…) или https: — никаких javascript:, data:, //чужой */
const safeHref=h=>/^(#|\/(?!\/)|\.\.?\/|https:\/\/)/.test(String(h==null?'':h).trim())?String(h).trim():'#';
const BR=()=>window.BRAIN;
/* 06.12: один агент — звезда Мармелада (rk3tutor.js). Своей кнопки и своего окна у чертежа больше нет: всё, что Мармелад говорит, уходит
   в окно Мармелада (RK3T.lk), а вопросы из него приходят сюда (LUKA.input). Без rk3tutor.js — старое облачко. */
const HEAD=()=>!!window.ONE_AGENT&&!window.MM_OFF;
const PL=[];let CUR=null;   /* чертежи с Мармеладом на странице; CUR — последний, с которым говорили */
/* журнал для обучения агента (server/lib/luka.js): без имени и аккаунта */
const toServer=o=>{try{const A=String(self.CLUB_API||'').replace(/\/$/,'');if(!A||!/^https:$/.test(location.protocol))return;
  fetch(A+'/api/luka/miss',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(o),keepalive:true,credentials:'omit'}).catch(()=>{});}catch(e){}};
const track=(ev,o)=>{try{window.TRACK&&TRACK('luka',Object.assign({ev},o||{}));}catch(e){}};

/* ── мини-Мармелад: настроение ── */
const JS=new Set();
function mood(el,m,ms){const j=el&&el.__j;if(!j)return;if(m==='talk'){j.talk(ms?ms/1000:0.9);return;}j.mood(m,ms||(m==='think'?0:1400));try{window.STUDENT&&m!=='think'&&STUDENT.mood(m);}catch(e){}}
const SX=(k,o)=>{try{window.STUDENT&&STUDENT.log(k,o);}catch(e){}};
/* режим: «Мармелад» (coach, лесенка) по умолчанию; «Разбор» (explain) — всё сразу. Выбор помнится (localStorage mm_mode) */
const MODE=()=>'explain';   /* 30.11 (вечер): один режим — без выбора «Подсказки / Разбор» */   /* 30.11: по умолчанию «Разбор» — отвечаю сразу, когда спросили */
const LADDER=['hint','why','what','nums'];

/* ── место: подпись для людей (память «где застрял») ── */
function placeLabel(c){if(c.dz){const ng=/^ng/.test(c.dz);return (ng?'Начерт':'ИГ')+' · ДЗ №'+c.dz.replace(/\D/g,'')+', вар. '+c.v+(c.k?', шаг '+c.k:'');}
  const m=/^task:([^:]+)/.exec(c.src||'');return m?(/^ig/.test(m[1])?'Тетрадь ИГ, задание '+m[1].replace(/\D/g,''):'Задача №'+m[1])+(c.k?', шаг '+c.k:''):'чертёж';}
const placeId=c=>c.dz?c.dz+'/'+c.v:(c.src||'').replace(/^task:([^:]+).*/,'задача $1');

/* ── данные шага → ответы ── */
const strip=h=>BR()?BR().strip(h):String(h||'');
function blocks(st){const o={what:'',why:'',hint:'',nums:'',check:''};if(!st)return o;
  if(/hw-ladder/.test(st.tbl||'')){const d=document.createElement('div');d.innerHTML=st.tbl;
    const g=c=>{const e=d.querySelector('details.'+c+'>div');return e?e.innerHTML:'';};
    o.what=g('l3');o.why=g('l2');o.hint=g('l1');o.nums=g('l4');o.check=g('l5');}
  else{o.what=st.d||'';o.why=st.why||'';if(st.tbl&&/<table/.test(st.tbl))o.nums=st.tbl;}
  return o;}
function replies(c){const st=c.st, b=blocks(st), R=[], kw=s=>BR().kw(s), where=placeId(c);
  const stepSrc=c.k?[{kind:'step',label:'шаг '+c.k+' разбора '+where,step:c.gstep||c.k}]:[{kind:'step',label:'условие '+where}];
  const add=(id,q,a,extra)=>{if(a)R.push(Object.assign({id,q,a,kw:kw(q+' '+a),sources:stepSrc,own:true},extra||{}));};   /* own — текст из данных шага: сверять его с ним же незачем */
  if(c.idea)add('idea','Главная мысль задания',c.idea,{sources:[{kind:'method',label:'методика ДЗ'}]});
  if(c.plan&&c.plan.length)add('plan','Весь порядок решения','<ol>'+c.plan.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>',{sources:[{kind:'method',label:'методика ДЗ: порядок решения'}]});
  if(c.about)add('about','Как получается ответ',c.about,{sources:[{kind:'step',label:'разбор '+where}]});
  if(c.k===0){add('what','Что тут дано?',c.intro||'Это условие: посмотри, что задано и что нужно найти. Жми «Начать» — пойдём по шагам.');
    add('next','С чего начнём?',c.first?('Первый шаг — <b>'+esc(c.first)+'</b>. Жми «Начать».'):'');}
  else{/* лесенка (docs/learning-methods.md): сначала намёк, потом «почему так», потом сам шаг — кнопки идут в этом порядке */
    add('hint','С чего начать?',b.hint);
    add('why','Почему так?',b.why);
    add('what','Что делаем?',(st.t?'<b>'+esc(st.t)+'.</b> ':'')+(b.what||''));
    add('show','Покажи на чертеже',c.newCount?'Подсветил то, что появилось на этом шаге'+(c.labels.length?': '+c.labels.slice(0,6).map(esc).join(', '):'')+'.':'',{act:'show'});
    add('nums','Покажи числа',b.nums);
    add('check','Как проверить себя?',b.check);
    /* объясни сам (self-explanation): своя фраза сверяется с ключевыми словами шага */
    if(b.what||b.why)R.push({id:'selfx',q:'Объясню сам одной фразой',a:'',act:'selfx',kw:[],sources:stepSrc});
    if(c.mistakes&&c.mistakes.length){const sk=new Set(kw((st&&st.t||'')+' '+b.what+' '+b.why));let best=null,bs=0;
      c.mistakes.forEach(m=>{const o=kw(m).filter(w=>w.length>3&&sk.has(w)).length;if(o>bs){bs=o;best=m;}});
      if(best)add('mistake','Где тут ошибаются?','Частая ошибка: '+best,{sources:[{kind:'method',label:'методика ДЗ: частые ошибки'}]});}
    if(c.nextT)add('next','Что дальше?','Дальше — <b>'+esc(c.nextT)+'</b>.',{act:'next'});
    else add('next','Что дальше?','Это последний шаг — готовый результат. Сверь с ним свой лист: все виды и разрезы на месте, линии связи не потерялись, видимость и штриховка верные, размеры и подписи как в задании.');}
  /* термины этого шага — из словаря сайта */
  try{const txt=strip((st&&st.t||'')+' '+b.what+' '+b.why);BR().gloss(txt,2).forEach(t=>R.push(BR().fromGloss(t)));}catch(e){}
  /* 3D: сначала представь, потом проверь (Keehner, Hegarty, Cohen 2008 — модель до попытки не тренирует воображение) */
  if(c.has3d)add('3d','Покажи в 3D','Сначала представь: закрой глаза на 5 секунд — как это выглядит в пространстве'+(c.labels.length?', где точки '+c.labels.slice(0,3).map(esc).join(', '):'')+'? Представил — проверь в 3D: открою в нужном ракурсе и подсвечу точки шага.',{act:'imagine',sources:[{kind:'site',label:'3D-модель шага'}]});
  BR().libFor(c.src||'').forEach(r=>R.push(BR().fromLib(r)));
  return R;}
/* команды: «перейди на шаг 5», «шаг 3», «открой 3d», «дальше» — действуют сразу */
function command(text,c){const s=String(text).toLowerCase().replace(/ё/g,'е');
  let m=/(?:перейд\S*|открой|покажи|давай)?\s*(?:на\s+)?шаг\S*\s*№?\s*(\d{1,2})(?!\d)/.exec(s);
  if(m&&/перейд|открой|покажи|давай|^\s*шаг/.test(s)){const n=+m[1];if(n>=1&&n<=c.steps)return {act:'go',k:n};}
  if(c.has3d){
    if(/(где|как).{0,30}(входит|выходит|пересека|протыка)|точк\S* (входа|выхода|пересечения)/.test(s))return {act:'3d',o:{view:'line',points:['K₁','K₂'],focus:'K₁'},say:'Смотри вдоль прямой AB: она видна точкой, а K₁ и K₂ — там, где она входит в поверхность и выходит из неё. Подсветил их.'};
    if(/вдоль (ос|оси)|по оси|с торца/.test(s))return {act:'3d',o:{view:'axis'},say:'Смотрю вдоль оси поверхности: тело вращения видно окружностью — так проще понять параллели и меридианы.'};
    if(/вдоль (прям|ab|аб)|вдоль линии/.test(s))return {act:'3d',o:{view:'line'},say:'Смотрю вдоль прямой AB: она видна точкой, а плоскость через неё — линией.'};
    if(/сверху|горизонтальн\S* проекц|план/.test(s))return {act:'3d',o:{view:'top'},say:'Вид сверху — это горизонтальная проекция: то, что на эпюре на π₁.'};
    if(/спереди|фронтальн\S* проекц|главн\S* вид/.test(s))return {act:'3d',o:{view:'front'},say:'Вид спереди — фронтальная проекция, как на π₂.'};
    if(/слева|профильн/.test(s))return {act:'3d',o:{view:'left'},say:'Вид слева — профильная проекция, как на π₃.'};
    if(/покрути|поверни|облет|облёт|вращай|с разных сторон/.test(s))return {act:'3d',o:{tour:true,points:c.labels},say:'Кручу модель туда и обратно и подсвечиваю точки этого шага.'};
    const f=/(приблиз|увелич|покажи)\S*\s+(?:точк\S*\s+)?([a-zа-я])\s?(\d)?/i.exec(String(text));if(f&&/3\s?d|3д|приблиз|увелич/.test(s)){const nm=f[2].toUpperCase()+(f[3]?'₀₁₂₃₄₅₆₇₈₉'[+f[3]]:'');return {act:'3d',o:{focus:nm,points:[nm]},say:'Приблизил точку '+esc(nm)+'.'};}
  }
  if(/(открой|покажи|включи)\S*\s.*3\s?d|в 3\s?d|3д/.test(s)&&c.has3d)return {act:'3d'};
  return null;}

/* ═══ ИИ (ступень 4): Мармелад на сервере ═══ */
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const ASK_HTML='<a href="#/ask" data-askauthor>Спросить владельца</a>';
/* место для Мармелада: ДЗ и вариант, а в тетрадях — пакет тетради и номер задачи (wb-ng 68–89, wb-ig с 7-го) */
function where(c){if(c.dz)return {dz:c.dz,n:c.v,step:c.gstep||null};const m=/^task:(ig)?(\d+)/.exec(c.src||'');if(!m)return null;
  return {dz:m[1]?'wb-ig':'wb-ng',n:+m[2],step:c.gstep||c.k||null};}
async function ai(c,text,signal){const t=(()=>{try{return localStorage.getItem('lk_tok');}catch(e){return '';}})(), W=where(c);
  if(!W&&window.MM)return {mm:true};
  if(!W||!API())return {text:'Не знаю точно — в шагах и словаре на это ответа нет. Записал вопрос. '+ASK_HTML+'?',miss:true};
  if(!t)return {mm:true};   /* без входа — движок сценариев и старшая модель через /api/mm/ask (new/mm/engine.js) */
  /* таймаут 30 с (AbortController); внешний signal (пользователь нажал «стоп») пробрасывается */
  const ctl=typeof AbortController==='function'?new AbortController():null; let late=false; const tm=setTimeout(()=>{late=true;if(ctl)ctl.abort();},30000);
  if(signal&&ctl){if(signal.aborted)ctl.abort();else signal.addEventListener('abort',()=>ctl.abort());}
  try{const r=await fetch(API()+'/api/marmelad',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t},cache:'no-store',
      body:JSON.stringify({about:'dz',dz:W.dz,n:W.n,text,step:W.step,mode:MODE()}),signal:ctl?ctl.signal:(signal||undefined)});
    const j=await r.json().catch(()=>({}));
    if(r.status===401)return {text:'Сессия закончилась — <a href="../lk/#/login">войди снова</a>.',login:true};
    if(j.needAiConsent)return {consent:true};
    /* 14.12: Мармелад ДЗ не подключён или отдыхает (503) — вопрос уходит старшей модели чата (Яндекс через рантайм Мармелада, MM_YA) */
    if(r.status===503&&window.MM)return {mm:true};
    if(!r.ok)return {text:esc(j.error||'Не получилось ответить.')+' '+ASK_HTML+'?',miss:true};
    /* сервер пропускает ответ через фильтр честности: verdict, sources */
    if(j.verdict==='unknown'||!String(j.reply||'').trim())return {text:'Не знаю точно. '+ASK_HTML+'?',miss:true};
    return {text:esc(j.reply||'').replace(/\n/g,'<br>'),actions:j.actions||[],id:j.id,ai:true,verified:!!j.verified,sources:(j.sources||[]).map(x=>typeof x==='string'?{label:x}:x)};}
  catch(e){if(late)return {text:'Сервер не ответил, спроси ещё раз.',miss:true};if(signal&&signal.aborted)return {aborted:true};return {text:'Нет связи. Проверь интернет и спроси ещё раз.',miss:true};}
  finally{clearTimeout(tm);}}
async function consent(){const t=(()=>{try{return localStorage.getItem('lk_tok');}catch(e){return '';}})();
  const ctl=typeof AbortController==='function'?new AbortController():null, tm=setTimeout(()=>{if(ctl)ctl.abort();},15000);
  try{const r=await fetch(API()+'/api/me/profile',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t},body:JSON.stringify({ai:true}),signal:ctl?ctl.signal:undefined});return !!r.ok;}catch(e){return false;}finally{clearTimeout(tm);}}

/* ═══ облачко ═══ */
let OPEN=null;   /* {el, paper, api, c, R} — одно облачко на странице */
function close(quiet){if(HEAD()){if(OPEN){try{OPEN.dlg&&OPEN.dlg.abort();}catch(e){}OPEN=null;}if(!quiet)try{RK3T.away();}catch(e){}return;}   /* окно Мармелада уступает место чертежу / 3D */
  document.documentElement.classList.remove('lk-open');if(OPEN){try{OPEN.dlg&&OPEN.dlg.abort();}catch(e){}OPEN.el.remove();OPEN=null;try{window.VOICE&&VOICE.stop();}catch(e){}}}
document.addEventListener('pointerdown',e=>{if(HEAD())return;if(OPEN&&!OPEN.el.contains(e.target)&&!e.target.closest('.lk-b')&&!e.target.closest('.t3d,#t3d,.igx-tabs')&&!(OPEN.api&&OPEN.api.origin&&OPEN.paper&&OPEN.paper.contains(e.target)&&e.target.closest('svg')))close();});   /* касание чертежа — вопрос «откуда точка», Помощник не закрываем (иначе панель справа уезжает из-под пальца) */
function ctxOf(api){const c=api.ctx();c.labels=c.labels||[];return c;}
const btnOf=()=>OPEN&&OPEN.paper.querySelector('.lk-b');
/* копия (01.12): окно — шторка снизу экрана (не внутри чертежа), разговор помнится: закрыл и открыл — история на месте
   (по странице, sessionStorage mm_hist); вопросы — весь пул строкой, без «ещё»; без «онлайн», динамика и подписей под ответом */
const HK=()=>'mm_hist:'+location.hash.replace(/\/\d+$/,'');
const HIST={get(){try{return JSON.parse(sessionStorage.getItem(HK())||'[]');}catch(e){return [];}},set(L){try{sessionStorage.setItem(HK(),JSON.stringify(L.slice(-12)));}catch(e){}}};
function open(paper,api){close(true);if(!BR())return;CUR={paper,api};const c=ctxOf(api), R=replies(c);
  if(HEAD()){try{if(api.newPoints&&window.ORIGIN&&api.newPoints().length)R.push({id:'origins',q:'Откуда точки этого шага?',a:'',act:'origins',kw:BR().kw('откуда точки как получили нашли построили точку'),own:true,sources:[]});}catch(e){}
    OPEN={el:document.createElement('div'),paper,api,c,R,used:new Set(),more:true,hist:[],head:1};try{if(window.MMS)MMS.use(api);if(window.MMD)OPEN.dlg=MMD.create({where:c.src,render:turn,noAuto:true});}catch(e){}return;}
  const el=document.createElement('div');el.className='lk-w lk-sheet';el.setAttribute('role','dialog');el.setAttribute('aria-label','Мармелад');
  try{if(api.newPoints&&window.ORIGIN&&api.newPoints().length)R.push({id:'origins',q:'Откуда точки этого шага?',a:'',act:'origins',kw:BR().kw('откуда точки как получили нашли построили точку'),own:true,sources:[]});}catch(e){}
  document.body.appendChild(el);document.documentElement.classList.add('lk-open');   /* 05.12: на компьютере окно — панелью справа, страница сдвигается (blue.css) */
  document.body.appendChild(el);OPEN={el,paper,api,c,R,used:new Set(),more:true,hist:HIST.get()};
  /* 02.12: модель диалога (new/mm/dialog.js) — у вопроса свой ход; ответ старшей модели или Мармелада не попадёт под следующий вопрос */
  try{if(window.MMS)MMS.use(api);if(window.MMD)OPEN.dlg=MMD.create({where:c.src,render:turn,noAuto:true});}catch(e){}
  const last=c.k>0&&c.k===c.steps;
  say(c.k>0?'Шаг '+c.k+(last?' — последний.':'.')+' Что объяснить?':'Что объяснить?',{greet:true});mood(btnOf(),'happy',900);track('open',{src:c.src});}
/* «Объясни» у подписи шага: что делаем и почему — одним ответом, новое на шаге подсвечено на чертеже */
function explain(paper,api){if(HEAD())try{RK3T.open();}catch(e){}open(paper,api);if(!OPEN)return;const c=OPEN.c, b=blocks(c.st);if(HEAD())OPEN.lastQ=c.k?'Объясни шаг '+c.k:'Что тут дано?';
  if(c.k===0){const r=OPEN.R.find(x=>x.id==='idea')||OPEN.R.find(x=>x.id==='what');if(r)answer(r,'button');return;}
  /* 05.12: под чертежом теперь только первая фраза шага — здесь весь шаг: что делаем, почему так и (у ДЗ) как найдена каждая точка */
  const nums=b.nums&&strip(b.nums).length<=1600&&!/<table/.test(b.nums)?b.nums:'';
  const a=(c.st&&c.st.t?'<b>'+esc(c.st.t)+'.</b> ':'')+(b.what||'')+(b.why?'<br><b>Почему так:</b> '+b.why:'')+(nums?'<br><b>По точкам:</b><br>'+nums:'');
  if(!strip(a)){say('Что объяснить?');return;}
  ['what','why','hint'].concat(nums?['nums']:[]).forEach(id=>OPEN.used.add(id));
  answer({id:'explain',own:true,q:'Объясни шаг',a,act:c.newCount?'show':null,kw:[],sources:c.k?[{kind:'step',label:'шаг '+c.k+' разбора '+placeId(c),step:c.gstep||c.k}]:[]},'button');
  track('explain',{src:c.src});}
/* ── вход в разбор варианта: «сначала попробуй шаг сам» (сначала попытка, потом готовое — docs/METHOD-RESEARCH.md, 1.1 и 1.4) ── */
function tryFirst(paper,api){if(/[?&]warm=1/.test(location.search))return;   /* прогрев офлайна (#/offline) — не тратить момент показа */
  const c=ctxOf(api);if(!c.dz||!c.v||c.k>1)return;const key=c.dz+':'+c.v, seen=LS.get('mm_tryoff',{});if(seen[key])return;seen[key]=Date.now();LS.set('mm_tryoff',seen);
  open(paper,api);if(!OPEN)return;OPEN.attempt=true;
  say('Прежде чем смотреть разбор — попробуй сам: скажи одной фразой, с чего начнёшь'+(c.first?' (первый шаг называется по-своему — не подглядывай)':'')+'. Или начерти первый шаг на листе.',{attempt:true});}
const srcHTML=S=>S&&S.length?`<div class="lk-src"><span>${OPEN&&OPEN.verified===false?'источник:':'✓ сверено:'}</span>${S.slice(0,3).map(s=>s.step!=null?`<button type="button" data-gostep="${+s.step}">${esc(s.label)}</button>`:s.href?`<a href="${esc(safeHref(s.href))}">${esc(s.label)}</a>`:`<i>${esc(s.label)}</i>`).join('')}</div>`:'';
function say(html,o){if(!OPEN)return;o=o||{};OPEN.go=o.go||null;if(OPEN.head)return sayHead(html,o);const {el,R,used}=OPEN;{const pl=el.querySelector('.lk-pool');if(pl)OPEN.poolX=pl.scrollLeft;}
  /* лесенка в «Мармеладе»: ступень видна, только когда взята предыдущая (намёк → почему → шаг → числа) */
  const coach=MODE()==='coach', has=id=>R.some(r=>r.id===id), lock=id=>{const i=LADDER.indexOf(id);if(!coach||i<1)return false;for(let j=i-1;j>=0;j--)if(has(LADDER[j]))return !used.has(LADDER[j]);return false;};
  const left=R.filter(r=>!used.has(r.id)&&!lock(r.id)&&(r.id.indexOf('lib:')!==0||r.btn)), show=left;
  const md=MODE();
  /* история: ответ (не приветствие и не «печатает») запоминается с вопросом, который его вызвал */
  /* 02.12: вопрос всегда стоит над своим ответом (раньше при повторе того же текста ответа вопрос пропадал, а «думаю» прятал прошлый ответ) */
  let curQ='', inHist=false;
  if(!o.typing&&!o.live&&!o.greet&&html&&strip(html)){const H=OPEN.hist, q=OPEN.lastQ||'';curQ=q;if(q||!H.length||H[H.length-1].a!==html){H.push({q,a:html});HIST.set(H);}inHist=true;OPEN.lastQ='';}
  else if(o.typing||o.live)curQ=OPEN.lastQ||'';
  const past=(inHist?OPEN.hist.slice(0,-1):OPEN.hist).slice(-5);
  const log=past.map(m=>`${m.q?`<div class="lk-me">${esc(m.q)}</div>`:''}<div class="lk-old">${m.a}</div>`).join('');
  el.innerHTML=`<div class="lk-h"><span class="lk-grab" aria-hidden="true"></span><b>Мармелад</b><span>${OPEN.c.k?'шаг '+OPEN.c.k+' из '+OPEN.c.steps:''}</span><button type="button" class="lk-x" aria-label="Свернуть">×</button></div>
   <div class="lk-body">${log}${curQ&&!o.greet?`<div class="lk-me">${esc(curQ)}</div>`:''}<div class="lk-say${o.typing?' typing':''}">${o.typing?'<i></i><i></i><i></i>':html}</div></div>
   ${o.attempt?`<div class="lk-q"><button type="button" data-att="say">Скажу, с чего начну</button><button type="button" data-att="paper">Начертил на листе</button><button type="button" data-att="skip">Сразу смотреть</button></div>`:''}
   ${o.check?`<div class="lk-q"><button type="button" data-chk="1">Сходится</button><button type="button" data-chk="0">Не сходится</button></div>`:''}
   ${o.open3d?`<button type="button" class="lk-go" data-o3="1">Представил — проверить в 3D</button>`:''}
   ${o.go?`<button type="button" class="lk-go" data-go="1">Покажи на чертеже</button>`:''}
   ${o.sugg&&o.sugg.length?`<div class="lk-sug"><span>Ты про это?</span>${o.sugg.map(r=>`<button type="button" data-q="${esc(r.id)}">${esc(r.q)}</button>`).join('')}<button type="button" data-ai="1">Нет, другое</button></div>`:''}
   ${o.consent?`<label class="lk-cons"><input type="checkbox" data-cons> Можно спросить Мармелада (без имени)</label>`:''}
   ${o.typing||o.consent||o.attempt?'':`<div class="lk-q lk-pool"><button type="button" class="lk-all" data-all>Все вопросы</button>${show.map(r=>`<button type="button" data-q="${esc(r.id)}">${esc(r.q)}</button>`).join('')}</div>`}
   <form class="lk-in"><input placeholder="Спроси своими словами" aria-label="Вопрос" maxlength="300"><button aria-label="Спросить">→</button></form>`;
  bindBubble();{const pl=el.querySelector('.lk-pool');if(pl&&OPEN.poolX)pl.scrollLeft=OPEN.poolX;}
  /* голос (new/voice.js): 🔊 читает ответ вслух, 🎤 — вопрос голосом */
  const bd=el.querySelector('.lk-body');if(bd)bd.scrollTop=bd.scrollHeight;}
/* ответ — в окно Мармелада: текст, источник и кнопки этого ответа (сверь, 3D, «ты про это?»); вопросы шага — в строке подсказок окна */
function extras(o){return `${o.attempt?`<div class="lk-q"><button type="button" data-att="say">Скажу, с чего начну</button><button type="button" data-att="paper">Начертил на листе</button><button type="button" data-att="skip">Сразу смотреть</button></div>`:''}
   ${o.check?`<div class="lk-q"><button type="button" data-chk="1">Сходится</button><button type="button" data-chk="0">Не сходится</button></div>`:''}
   ${o.open3d?`<button type="button" class="lk-go" data-o3="1">Представил — проверить в 3D</button>`:''}
   ${o.go?`<button type="button" class="lk-go" data-go="1">Покажи на чертеже</button>`:''}
   ${o.sugg&&o.sugg.length?`<div class="lk-sug"><span>Ты про это?</span>${o.sugg.map(r=>`<button type="button" data-q="${esc(r.id)}">${esc(r.q)}</button>`).join('')}<button type="button" data-ai="1">Нет, другое</button></div>`:''}
   ${o.consent?`<label class="lk-cons"><input type="checkbox" data-cons> Можно спросить Мармелада (без имени)</label>`:''}`;}
/* id ответа, намерение и «что дальше» от сервера (если вернул) — для оценки 👍/👎 и чипсов продолжения */
function metaOf(x){if(!x)return null;const sg=Array.isArray(x.suggest)?x.suggest.map(v=>String(v&&v.q||v||'').slice(0,60)).filter(Boolean).slice(0,3):null;return {rid:x.reply_id||x.decision_id||null,intent:String(x.intent||'').slice(0,24),strat:String(x.style||'').slice(0,10),sug:sg&&sg.length?sg:null};}
function sayHead(html,o){if(o.greet)return;const q=OPEN.lastQ||'';OPEN.lastQ='';
  if(o.typing)return RK3T.lk({q,pend:1});
  if(o.live)return RK3T.lk({q,live:html});
  if(strip(html)&&!o.check&&!o.attempt)remember(q||OPEN.lastText||'',html);
  const mm=o.mm||null;   /* подписи-источники под ответом убраны (решение автора, 01.12) */
  RK3T.lk({q,h:html+extras(o),hs:html,meta:metaOf(mm&&mm.x),expect:o.selfx?'Твоя фраза: что и почему':null,bind:el=>{if(!OPEN)return;OPEN.el=el;bindBubble();if(mm&&window.MM)MM.bind(el,mm.x,mm.cb);}});}
/* вопрос из окна Мармелада: своя фраза (объясни сам, попытка) или обычный вопрос */
function input(text,label){const L=here();if(!L)return false;if(!OPEN||OPEN.paper!==L.paper)open(L.paper,L.api);if(!OPEN)return false;
  if(OPEN.selfx){const m=OPEN.selfx;OPEN.selfx=false;OPEN.lastQ=label||text;if(m==='attempt')attemptCheck(text);else selfCheck(text);return true;}
  ask(text,label);return true;}
/* кнопка-подсказка окна: ответ из данных шага */
function pick(id,label){const L=here();if(!L)return;if(!OPEN||OPEN.paper!==L.paper)open(L.paper,L.api);if(!OPEN)return;if(id==='explain')return explain(L.paper,L.api);
  const r=OPEN.R.find(x=>x.id===id);if(!r)return;OPEN.selfx=false;OPEN.lastQ=label||r.q;answer(r,'button');}
/* вопросы шага для строки подсказок окна: «Объясни шаг» первым, потом лесенка и остальное (без заготовок сайта) */
function chips(){const L=here();if(!L)return [];if(!OPEN||OPEN.paper!==L.paper)open(L.paper,L.api);if(!OPEN)return [];
  const c=OPEN.c, R=OPEN.R.filter(r=>r.id.indexOf('lib:')!==0&&r.id.indexOf('term:')!==0&&!/^(idea|plan|about)$/.test(r.id)||r.btn);
  return (c.k?[{id:'explain',q:'Объясни шаг '+c.k}]:[]).concat(R.map(r=>({id:r.id,q:r.q})));}
/* чертёж, о котором разговор: последний, с которым говорили, если он ещё на странице и виден; иначе — видимый */
function here(){for(let i=PL.length-1;i>=0;i--)if(!PL[i].paper.isConnected)PL.splice(i,1);if(!PL.length)return null;
  const vis=x=>{const r=x.paper.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<innerHeight;};
  if(CUR&&CUR.paper.isConnected&&(vis(CUR)||!PL.some(vis)))return CUR;return PL.find(vis)||PL[PL.length-1];}
/* 15.12: окно Мармелада — «Шаг 3 · название», термин шага для чипса, ref задачи/шага (тот же src, что в событиях) */
function ux(){const L=here();if(!L)return null;try{const c=ctxOf(L.api),st=c.st||{},b=blocks(st);let term='';try{const g=BR().gloss(strip((st.t||'')+' '+b.what+' '+b.why),1);if(g&&g[0]&&g[0].t)term=String(g[0].t).replace(/\s*\(.*\)$/,'').trim();}catch(e){}
  const t=String(st.t||'').replace(/[.\s]+$/,'');return {line:c.k?'Шаг '+c.k+(t?' · '+t:''):(c.dz||/^task:/.test(c.src||'')?'Условие задачи':''),place:placeLabel(c),term:term.length<=28?term:'',ref:String(c.src||'').slice(0,60),k:c.k,has3d:!!c.has3d};}catch(e){return null;}}
function placeText(){const L=here();if(!L)return '';try{return placeLabel(ctxOf(L.api));}catch(e){return '';}}
function bindBubble(){const {el}=OPEN;
  {const x=el.querySelector('.lk-x');if(x)x.onclick=()=>close();}
  el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{LS.set('mm_mode',b.dataset.mode);track('mode',{m:b.dataset.mode,src:OPEN.c.src});
    say(b.dataset.mode==='coach'?'Режим «Подсказки»: подсказываю по ступенькам — намёк, почему, шаг, числа.':'Режим «Разбор»: всё сразу — для того, кто уже решил или готовится к защите.');});
  el.querySelectorAll('[data-att]').forEach(b=>b.onclick=()=>{const a=b.dataset.att, c=OPEN.c;
    if(a==='say'){OPEN.selfx='attempt';say('Твоя фраза: с чего начнёшь и почему?',{selfx:true});return;}
    if(a==='paper'){SX('try',{dz:c.dz,src:c.src,how:'paper'});say('Засчитал попытку. Теперь сверь свой первый шаг с разбором — жми «Начать» или «С чего начать?».');mood(btnOf(),'happy',1200);return;}
    SX('skip',{dz:c.dz,src:c.src});close();});
  el.querySelectorAll('[data-chk]').forEach(b=>b.onclick=()=>{const ok=b.dataset.chk==='1', c=OPEN.c, bl=blocks(c.st);SX('check',{dz:c.dz,src:c.src,ok});
    try{window.STUDENT&&STUDENT.card('chk:'+c.src,{q:'Проверь себя: '+strip(bl.check),a:(c.st&&c.st.t?'<b>'+esc(c.st.t)+'.</b> ':'')+(bl.what||bl.why),src:'шаг '+c.k+' разбора '+placeId(c),href:location.hash},ok);}catch(e){}
    say(ok?'Отлично — проверка сошлась. Вернусь к этому шагу через несколько дней, чтобы закрепить.':'Не беда. Давай найдём, где расходится: открой «Покажи числа» или «Где тут ошибаются?». Этот шаг вернётся завтра на повтор.',{sources:OPEN.lastSrc});mood(btnOf(),ok?'happy':'listen',1200);});
  const o3=el.querySelector('[data-o3]');if(o3)o3.onclick=()=>{const api=OPEN.api, c=OPEN.c;SX('imagine',{dz:c.dz,src:c.src});close();try{api.open3d({view:'home',points:c.labels,tour:false});}catch(e){}};
  const hw=el.querySelector('[data-how]');if(hw)hw.onclick=()=>{const v=OPEN.lastVet;if(!v)return;say(BR().marked(v.text,v.F),{sources:OPEN.lastSrc});};
  el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{OPEN.selfx=false;OPEN.lastQ=b.textContent;answer(OPEN.R.find(r=>r.id===b.dataset.q)||null,'button');});
  /* 01.12 (вечер): «Все вопросы» — весь пул списком поверх окна; выбрал — ответ, список закрылся, окно не прыгает */
  const al=el.querySelector('[data-all]');if(al)al.onclick=()=>{const L=OPEN.R.filter(r=>r.id.indexOf('lib:')!==0||r.btn), box=document.createElement('div');box.className='lk-list';
    box.innerHTML=`<div class="lk-list-h"><b>Вопросы к этому шагу</b><button type="button" aria-label="Закрыть">×</button></div><div class="lk-list-b">${L.map(r=>`<button type="button" data-lq="${esc(r.id)}"${OPEN.used.has(r.id)?' class="used"':''}>${esc(r.q)}</button>`).join('')}</div>`;
    el.appendChild(box);box.querySelector('.lk-list-h button').onclick=()=>box.remove();
    box.querySelectorAll('[data-lq]').forEach(b=>b.onclick=()=>{box.remove();OPEN.selfx=false;OPEN.lastQ=b.textContent;answer(OPEN.R.find(r=>r.id===b.dataset.lq)||null,'button');});};
  const m=el.querySelector('[data-more]');if(m)m.onclick=()=>{OPEN.more=true;say(el.querySelector('.lk-say').innerHTML,{sources:OPEN.lastSrc});};
  const gb=el.querySelector('[data-go]');if(gb)gb.onclick=()=>{const g=OPEN.go, api=OPEN.api;close();try{api.goGlobal(g.id,g.step);}catch(e){}};
  el.querySelectorAll('[data-or]').forEach(b=>b.onclick=()=>{OPEN.lastQ='Откуда точка '+b.dataset.or+'?';originAsk(b.dataset.or);});
  el.querySelectorAll('[data-orgo]').forEach(b=>b.onclick=()=>{const api=OPEN.api, paper=OPEN.paper, k=+b.dataset.orgo, q=b.dataset.q;try{api.goGlobal(null,k);}catch(e){}setTimeout(()=>{try{origin(paper,api,q);}catch(e){}},420);});
  el.querySelectorAll('[data-gostep]').forEach(b=>b.onclick=()=>{const api=OPEN.api, k=+b.dataset.gostep;close();try{api.goGlobal(null,k);}catch(e){}});
  const a=el.querySelector('[data-ai]');if(a)a.onclick=()=>askAi(OPEN.lastText||'');
  const cs=el.querySelector('[data-cons]');if(cs)cs.onchange=async()=>{if(!cs.checked)return;cs.disabled=true;await consent();askAi(OPEN.lastText||'');};
  /* «спросить владельца» — с контекстом места */
  el.querySelectorAll('[data-askauthor]').forEach(x=>x.onclick=()=>{try{sessionStorage.setItem('ask_ctx',JSON.stringify({where:placeLabel(OPEN.c),src:OPEN.c.src,q:OPEN.lastText||'',back:location.hash}));}catch(e){}});
  el.querySelectorAll('.lk-rate [data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g==='1', rid=b.parentNode.dataset.rid;
    track('rate',{rid,good:g?1:0,src:OPEN.c.src});toServer({src:OPEN.c.src,kind:g?'up':'down',rid,q:g?'':(OPEN.lastText||'').slice(0,300)});const log=LS.get('luka_rate',[]);log.push({rid,g,src:OPEN.c.src,t:Date.now()});LS.set('luka_rate',log.slice(-200));
    b.parentNode.innerHTML=g?'<span class="lk-ok">Спасибо!</span>':'<span class="lk-ok">Понял, переделаю.</span> '+ASK_HTML;mood(btnOf(),g?'happy':'sad',1200);});
  /* «войти» — в настоящий кабинет; после входа кабинет вернёт на этот же чертёж (lk_ret, lk/app.js goRet) */
  el.querySelectorAll('a[href*="lk/#/login"]').forEach(x=>x.onclick=()=>{try{localStorage.setItem('lk_ret','/new/'+location.hash);}catch(e){}});
  const f=el.querySelector('.lk-in');if(!f)return;if(OPEN.selfx){const i=f.querySelector('input');i.placeholder='Твоя фраза: что и почему';setTimeout(()=>{try{i.focus({preventScroll:true});}catch(e){}},50);}
  f.onsubmit=e=>{e.preventDefault();const v=f.querySelector('input').value.trim();if(!v)return;if(OPEN.selfx){const m=OPEN.selfx;OPEN.selfx=false;if(m==='attempt')attemptCheck(v);else selfCheck(v);}else ask(v);};}
/* попытка до разбора: своя фраза сверяется с намёком и первым шагом; засчитывается любая попытка, обратная связь — по ключевым словам */
function attemptCheck(text){const c=OPEN.c, b=blocks(c.st), key=[...new Set(BR().kw((c.first||'')+' '+strip(b.hint)+' '+strip(b.what)).filter(w=>w.length>=5))], m=new Set(BR().kw(text)), hit=key.filter(w=>m.has(w));
  SX('try',{dz:c.dz,src:c.src,how:'say',hit:hit.length});remember(text,'попытка: '+hit.length+'/'+key.length);
  if(hit.length>=2){say('Хорошее начало — ты идёшь туда же, куда разбор. Сверь: '+(b.hint||esc(c.first)),{sources:[{kind:'step',label:'шаг '+(c.k||1)+' разбора '+placeId(c),step:c.gstep||1}]});mood(btnOf(),'happy',1400);}
  else{say('Попытка засчитана. Разбор начинает иначе — открой «С чего начать?» и сравни со своей идеей.');mood(btnOf(),'listen',1200);}}
function remember(q,a){try{BR().remember(q,a,OPEN.c.src);BR().stuck(OPEN.c.src,location.hash,placeLabel(OPEN.c));}catch(e){}}
/* «объясни сам»: ключевые слова шага (корни из «что делаем» и «почему так») — сколько из них студент назвал */
function selfCheck(text){const c=OPEN.c, b=blocks(c.st), key=[...new Set(BR().kw((c.st&&c.st.t||'')+' '+strip(b.what)+' '+strip(b.why)).filter(w=>w.length>=5))];
  const mine=new Set(BR().kw(text)), hit=key.filter(w=>mine.has(w)), need=Math.min(3,Math.max(2,Math.round(key.length*0.15)));
  const words=strip(b.why||b.what).split(/\s+/).filter(w=>w.length>=6&&key.includes(BR().stem(w.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z]/g,'')))).slice(0,4);
  remember(text,'объясни сам: '+hit.length+'/'+key.length);track('selfx',{hit:hit.length,key:key.length,src:c.src});SX('selfx',{dz:c.dz,src:c.src,ok:hit.length>=need,hit:hit.length,key:key.length});
  if(hit.length>=need){say('Верно — главное ты назвал. Сверь с разбором: '+(b.why||b.what),{sources:OPEN.lastSrc||[{kind:'step',label:'шаг '+c.k+' разбора '+placeId(c),step:c.gstep||c.k}]});mood(btnOf(),'happy',1400);}
  else{say('Пока не хватает главного. Подсказка — слова из разбора: <b>'+esc(words.join(', ')||'почему так')+'</b>. Попробуй ещё раз или открой «Почему так?».',{selfx:true});mood(btnOf(),'think');}}
function answer(r,how){if(!OPEN||!r)return;OPEN.used.add(r.id);const pen=btnOf();
  if(r.act==='origins'){const ns=OPEN.api.newPoints();say(ns.length?'Какая точка? Нажми — расскажу, откуда она взялась. Можно и прямо на чертеже: коснись точки или её подписи.<div class="lk-q lk-or">'+ns.map(n=>'<button type="button" data-or="'+esc(n)+'">'+esc(n)+'</button>').join('')+'</div>':'На этом шаге новых подписанных точек нет. Коснись любой точки на чертеже — расскажу, откуда она.');track('answer',{rid:'origins',how,src:OPEN.c.src});return;}
  if(r.act==='selfx'){OPEN.selfx=true;say('Объясни своими словами одной фразой: что мы сделали на этом шаге и почему.',{selfx:true});return;}
  if(r.act==='show'||r.act==='3d')try{OPEN.api.show();}catch(e){}   /* 14.12: «Покажи» — одна кнопка: подсветить на чертеже и открыть 3D */
  if(r.act==='3d'){const api=OPEN.api;setTimeout(()=>{try{api.open3d(r.o3||null);}catch(e){}},600);}
  if(r.act==='imagine'){say(r.a,{open3d:true,sources:r.sources});mood(pen,'think');track('answer',{rid:r.id,how,src:OPEN.c.src});return;}
  if(r.id==='check'&&r.a){OPEN.lastSrc=r.sources;say('<b>Проверь себя:</b> '+r.a+'<br>Сделай проверку на своём листе. Сходится?',{check:true,sources:r.sources});mood(pen,'listen');track('answer',{rid:r.id,how,src:OPEN.c.src});return;}
  track('answer',{rid:r.id,how,src:OPEN.c.src});
  remember(OPEN.lastText||r.q,r.a);
  /* фильтр честности: ответ сверяется с текстами шага (решатель), словарём и заготовкой; не прошёл — «не знаю» */
  const c=OPEN.c, b=blocks(c.st), v=r.own?{ok:true,verdict:'own'}:BR().vet(r,{points:c.labels,steps:c.steps,texts:[(c.st&&c.st.t||'')+'. '+strip(b.what)+' '+strip(b.why)+' '+strip(b.hint)+' '+strip(b.nums)+' '+strip(b.check),(c.mistakes||[]).join(' '),strip(c.idea||'')+' '+(c.plan||[]).join('. ')+' '+strip(c.about||'')],src:['шаг '+(c.k||0)+' разбора '+placeId(c),'методика ДЗ: частые ошибки','методика ДЗ: порядок решения']});
  track('honesty',{ok:v.ok?1:0,verdict:v.verdict,src:c.src});
  /* 02.12: ответ сразу — без паузы «печатает» (было 280–450 мс) */
  OPEN.verified=v.ok;OPEN.lastSrc=r.sources;OPEN.lastVet=v.ok&&v.F?v:null;
  /* 14.12: свой вопрос, а заготовка не прошла фильтр честности — спросить старшую модель (askAi), а не «не знаю» */
  if(!v.ok&&how==='text'&&OPEN.lastText){track('honesty_ai',{src:c.src});return askAi(OPEN.lastText);}
  if(v.ok)say(r.a,{rate:r.id,sources:r.sources});else say('Не знаю точно. '+ASK_HTML+'?',{rate:'miss'});
  speak(v.ok?r.a:'');mood(pen,v.ok?'happy':'sad',900);if(v.ok)mood(pen,'talk',900);}
const speak=h=>{try{if(h&&window.VOICE&&VOICE.on&&VOICE.on())VOICE.speak(h);}catch(e){}};
/* ── 05.12: откуда точка (new/origin.js) — «как мы получили точку 7?», касание точки на чертеже, кнопки точек шага ── */
const PQ=/(?:точк\S*|т\.)\s*[«"]?([A-Za-zА-ЯЁа-яё]?\d{0,2}(?:[_₀-₉]\d?)*[₀-₉]*\s?(?:[′″‴]|'''|''|'|")?)(?=$|[\s?,.!»"])/i;
function pointQ(text){const s=String(text||'');if(!/(как|откуда|где|почему|зачем|что за|отку|получ|нашл|наход|постро|взял|появ|определ)/i.test(s))return null;
  const m=PQ.exec(s);if(m&&m[1]&&m[1].trim()&&!/^(на|в|и|а|с)$/i.test(m[1].trim()))return m[1].replace(/\s+/g,'');
  const m2=/(?:откуда|как\s+(?:мы\s+)?(?:получ|нашл|наш|постро|определ)\S*)\s+([A-ZА-ЯЁ](?:\d|[₀-₉])*\s?(?:[′″‴]|'''|''|')?|\d{1,2}(?:[₀-₉])*\s?(?:[′″‴]|'''|''|')?)(?=$|[\s?,.!])/.exec(s);return m2?m2[1].replace(/\s+/g,''):null;}
function originAsk(q){if(!OPEN||!OPEN.api.origin)return false;let r=null;try{r=OPEN.api.origin(q);}catch(e){console.error(e);}if(!r)return false;
  track('origin',{q:String(q).slice(0,8),ok:r.list&&r.list.length?1:0,src:OPEN.c.src});
  if(r.none){const ns=OPEN.api.newPoints?OPEN.api.newPoints():[];say('Точки «'+esc(q)+'» на этом чертеже нет.'+(ns.length?' Новые точки этого шага:<div class="lk-q lk-or">'+ns.map(n=>'<button type="button" data-or="'+esc(n)+'">'+esc(n)+'</button>').join('')+'</div>':' Коснись точки на чертеже — расскажу, откуда она.'));return true;}
  const html=r.list.map(x=>x.html+((x.step>r.k||r.goAny&&x.step!==r.k)?' <button type="button" class="lk-orgo" data-orgo="'+(r.off+x.step)+'" data-q="'+esc(x.name)+'">Перейти на шаг '+x.step+' →</button>':'')).join('<hr class="lk-orhr">');
  say(html,{rate:'origin'});mood(btnOf(),'happy',900);remember('откуда '+q,html);return true;}
function origin(paper,api,q){if(HEAD())try{RK3T.open();}catch(e){}if(!OPEN||OPEN.paper!==paper)open(paper,api);if(!OPEN)return;OPEN.lastQ='Откуда точка '+q+'?';originAsk(q);}
/* реплика о прошлом ответе («проще», «не понял», «а почему», мат) и запрет повтора — new/mm/engine.js, stepTalk; true — ответ уже показан */
function talk(text,c,best){try{const a=window.MM&&MM.stepTalk&&MM.stepTalk(text,{c,b:blocks(c.st),hidden:!!document.querySelector('.pl-reveal'),recent:BR().recent(),shown:[...OPEN.used],agentA:OPEN.agA,best});if(!a)return false;
  if(a.deep)askAi(text,true);else if(a.pick==='explain'){explain(OPEN.paper,OPEN.api);OPEN&&OPEN.used.add('explain');}else if(a.pick){const r=OPEN.R.find(x=>x.id===a.pick);if(!r)return false;answer(r,'text');}else if(OPEN.dlg)OPEN.dlg.ask(text,{answer:a});else mmShow(a,text);return true;}catch(e){console.error(e);return false;}}
function ask(text,label){if(!OPEN)return;try{OPEN.dlg&&OPEN.dlg.abort();}catch(e){}OPEN.lastText=text;OPEN.lastQ=label||text;const c=OPEN.c;
  /* «K₁ 105 71 86» — точка со своего чертежа: сверяет агент (ask/live/coords.js), а не карточка точки; без входа — прежний путь */
  /* «B взял посередине двух засечек, пойдёт?» — студент проверяет своё действие: отвечает агент, а не карточка точки */
  /* наставник-модель включён: заготовки молчат, вопрос ведёт он; команды («шаг 5», «открой 3D») остаются мгновенными */
  if(leads()&&agentReady(c)&&!command(text,c))return askAi(text,'pt');
  if((ptQ(text)||didQ(text)||giveQ(text))&&agentReady(c))return askAi(text,'pt');
  askLocal(text,c);}
const PT3=/(^|[^A-Za-zА-Яа-яЁё0-9])[A-Za-zА-Яа-я]\s?[₀-₉\d]?['′″]?\s*[=:(—–-]?\s*([а-яё]{2,12}\s+){0,2}\(?\s*[−-]?\d{1,3}([.,]\d+)?\s*[;,\s]\s*[−-]?\d{1,3}([.,]\d+)?\s*[;,\s]\s*[−-]?\d{1,3}/;
function ptQ(t){t=String(t||'');return !/постро|покаж|3d|3д|поставь|измени|задай/i.test(t)&&(PT3.test(t)||/[xх]\s*=\s*\d.*[yzу]\s*=\s*\d/i.test(t)||/(провер|свер)\S*\s+(мо\S+\s+)?(точк|координат)/i.test(t));}
const DID=/(^|[^а-яё])(взял|пров[её]л|построил|отложил|начертил|нарисовал|опустил|засек|засёк|отметил|соединил|пов[её]рнул|пов[её]л|измерил|померил|продлил|сделал)[аи]?(?![а-яё])/i, OKQ=/(^|[^а-яё])(пойд[её]т|сойд[её]т|верно|правильно|норм|нормально|прав|права|можно так|так можно|подойд[её]т)\s*[?.!)]*\s*$/i;
/* просьба назвать число или ответ: «скажи координаты B», «сколько получилось у B», «скажи ответ» — тоже агенту: там честный отказ и следующий шаг */
const GIVEQ=/(^|\s)(дай|дайте|скажи|скажите|назови|назовите|напиши|скинь|подскажи|какие|какая|какой|чему равн\S+)\s+(\S+\s+){0,2}(координат|числ|ответ|размер|длин|величин)|(^|\s)сколько\s+(\S+\s+){0,2}(получ|выш|выйд)/i;
function giveQ(t){t=String(t||'').trim();return GIVEQ.test(t)&&!/^(а\s+)?(откуда|как|почему|зачем)\s/i.test(t);}
function didQ(t){t=String(t||'').trim();return !/^(а\s+)?(откуда|как|почему|зачем|что|где|когда|кто|покаж|открой|построй)/i.test(t)&&(OKQ.test(t)&&t.split(/\s+/).length>=3||DID.test(t)&&/\?/.test(t));}
function askLocal(text,c){
  /* команда — сразу действие */
  const cmd=command(text,c);
  {const pq=cmd?null:pointQ(text);if(pq&&originAsk(pq))return;}
  if(cmd&&cmd.act==='go'){const api=OPEN.api;remember(text,'Шаг '+cmd.k);track('cmd',{act:'go',src:c.src});close();try{api.goGlobal(null,c.gstep!=null?c.gstep-c.k+cmd.k:cmd.k);}catch(e){}return;}
  if(cmd&&cmd.act==='3d'&&cmd.o){const api=OPEN.api;remember(text,cmd.say);track('cmd',{act:'3d',src:c.src});say(cmd.say,{sources:[{kind:'site',label:'3D-модель шага'}]});mood(btnOf(),'happy',900);
    setTimeout(()=>{try{if(window.TASK3D&&TASK3D.isOpen&&TASK3D.isOpen()){const o=cmd.o;if(o.view)TASK3D.view(o.view);if(o.points&&o.points.length)TASK3D.highlight(o.points);if(o.focus)setTimeout(()=>TASK3D.focus(o.focus),560);if(o.tour)TASK3D.tour();}
      else if(window.IG3D&&IG3D.ready()&&c.dz&&/^ig/.test(c.dz)){if(cmd.o.view)IG3D.view(cmd.o.view);if(cmd.o.tour)IG3D.tour();}else api.open3d(cmd.o);}catch(e){console.error(e);}},500);return;}
  if(cmd&&cmd.act==='3d'){const r=OPEN.R.find(x=>x.id==='3d');if(r){OPEN.used.add('3d');const api=OPEN.api;say('Открываю 3D этого шага — покрути пальцем.',{sources:r.sources});setTimeout(()=>{try{api.open3d({points:c.labels});}catch(e){}},500);return;}}
  if(!cmd&&talk(text,c))return;
  const m=BR().match(text,OPEN.R,c);OPEN.lastConf=m.conf;
  track('ask',{conf:Math.round(m.conf*100),rid:m.best&&m.best.id||'',src:c.src});
  if(m.best&&m.conf>=BR().HI)return talk(text,c,m.best)||answer(m.best,'text');
  if(m.alts.length&&m.conf>=BR().MID){mood(btnOf(),'think');return say('Я понял не до конца.',{sugg:m.alts});}
  askAi(text);}
async function askAi(text,told){if(!OPEN)return;const c=OPEN.c, pen=btnOf();
  if(told!=='pt')toServer({src:c.src,kind:'miss',q:text.slice(0,300),conf:Math.round((OPEN.lastConf||0)*100)});
  const inbox=LS.get('luka_inbox',[]);if(told!=='pt')inbox.push({q:text.slice(0,300),src:c.src,k:c.k,t:Date.now()});LS.set('luka_inbox',inbox.slice(-100));
  /* сначала — карта знаний и построения (теория курса, «покажи в 3D», «построй натуральную величину»): без сети и без входа */
  /* 14.12: развёрнутый вопрос «почему / зачем / объясни» (≥ 5 слов) — модели, а не заготовке словаря (заготовка отвечала не на тот вопрос) */
  const why=/(почему|зачем|объясни|как так|в ч[её]м смысл|для чего)/i.test(text)&&String(text).trim().split(/\s+/).length>=5;
  let mmL=null;
  try{const mm=!why&&!told&&window.MM&&MM.ask(text,{where:c.src});if(mm&&(mm.conf||0)>=0.45){if(AGQ[mm.via]&&agentReady(c))mmL=mm;else{track('mm',{via:mm.via,src:c.src});if(OPEN.dlg){OPEN.dlg.ask(text,{answer:mm});return;}return mmShow(mm,text);}}}catch(e){}
  /* Мармелад (вошедшим) или старшая модель — асинхронно, своим ходом: новый вопрос этот ответ отменит */
  if(OPEN.dlg){OPEN.dlg.ask(text,{remote:async signal=>{const ag=await agentFirst(c,text);if(ag){track('agent',{src:c.src});return ag;}if(mmL)return mmL;const r=await ai(c,text,signal);if(r.aborted)return null;if(r.mm)return {next:true};return {luka:r,t:'',via:r.ai?'tutor':'none'};}});return;}
  say('',{typing:true});mood(pen,'think');const ag=await agentFirst(c,text);if(!OPEN)return;if(ag){track('agent',{src:c.src});return agShown(ag)?undefined:mmShow(ag,text);}if(mmL)return mmShow(mmL,text);const r=await ai(c,text);if(!OPEN)return;
  if(r.mm)return mmShow(null,text);
  if(r.consent)return say('Этот вопрос передам Мармеладу.',{consent:true});
  track('ai',{ok:r.ai?1:0,src:c.src});
  const go=r.ai&&(r.actions||[]).find(a=>a.t==='show'&&(a.step!=null||a.id));
  /* Мармелад вызвал show_3d(k, view, points) — 3D открывается сам в этом ракурсе */
  const a3=r.ai&&(r.actions||[]).find(a=>a.t==='3d');if(a3){const api=OPEN.api;setTimeout(()=>{try{api.open3d({view:a3.view==='tour'?null:a3.view,tour:a3.view==='tour',points:a3.points||[]});}catch(e){}},900);}
  remember(text,r.text);
  OPEN.verified=r.ai?r.verified:undefined;
  if(OPEN){say(r.text,{rate:r.ai?'ai:'+(r.id||''):'miss',go,sources:r.ai?r.sources:null});mood(pen,r.ai?'happy':'sad',1400);}}

/* ход диалога (new/mm/dialog.js) → облачко: «думаю», текст по мере генерации, готовый ответ под своим вопросом */
function mmShow(x,qq){if(!OPEN||!window.MM)return;x=x||MM.unknown(qq||'');const cb=OPEN.dlg?OPEN.dlg.cb:mmShow;say('<b>'+esc(x.t)+'</b>'+MM.html(x),{sources:x.sources,rate:x.via==='none'?'miss':null,mm:{x,cb}});if(!OPEN)return;if(!OPEN.head)MM.bind(OPEN.el,x,cb);mood(btnOf(),x.via==='none'?'think':'happy',1200);if(x.auto)MM.run(x.auto,OPEN.dlg?OPEN.dlg.cb:mmShow);}
function turn(t){if(!OPEN||!OPEN.dlg||OPEN.dlg.cur!==t)return;
  /* 14.12: вопрос хода показывается один раз — «думаю», поток и ответ дописывают тот же пузырь (раньше вопрос дублировался с «Прервано») */
  const Q=()=>{if(!t.qShown){t.qShown=1;OPEN.lastQ=t.q;}else OPEN.lastQ='';};
  if(t.state==='thinking'){Q();say('',{typing:true});mood(btnOf(),'think');return;}
  if(t.state==='streaming'){Q();say('<b>Ответ</b><p>'+esc(t.text)+'</p>',{live:true});return;}
  if(t.state!=='done')return;Q();OPEN.lastText=t.q;
  if(t.a&&t.a.consent){say('Этот вопрос передам Мармеладу.',{consent:true});return;}
  if(agShown(t.a)){mood(btnOf(),'happy',1200);return;}
  if(t.a&&t.a.luka)return tutorShow(t.a.luka,t.q);
  mmShow(t.a,t.q);}
function tutorShow(r,text){if(!OPEN)return;const c=OPEN.c, pen=btnOf();
  if(r.consent)return say('Этот вопрос передам Мармеладу.',{consent:true});
  track('ai',{ok:r.ai?1:0,src:c.src});
  const go=r.ai&&(r.actions||[]).find(a=>a.t==='show'&&(a.step!=null||a.id));
  const a3=r.ai&&(r.actions||[]).find(a=>a.t==='3d');if(a3){const api=OPEN.api;try{api.open3d({view:a3.view==='tour'?null:a3.view,tour:a3.view==='tour',points:a3.points||[]});}catch(e){}}
  remember(text,r.text);OPEN.verified=r.ai?r.verified:undefined;
  say(r.text,{rate:r.ai?'ai:'+(r.id||''):'miss',go,sources:r.ai?r.sources:null});speak(r.text);mood(pen,r.ai?'happy':'sad',1400);}
/* ═══ подключение к чертежу ═══ */
/* Мармелад на пошаговых решениях сайта (тетрадь НГ/ИГ, ДЗ): тихо ставим «студент здесь» — задача, шаг, режим; страница не меняется.
   Сервер сам решает, ведёт ли он этот шаг (задачи без пакета и шаги без KC — тишина). Только вошедшему: без входа Marmelad.where ничего не шлёт. */
let AGK='';
function agentWhere(api){try{const M=window.Marmelad,W=window.AGW;if(!M||!M.where||!W||!W.site||!api||!api.ctx)return;const c=api.ctx(),t=W.site({dz:c.dz,n:c.v,task:(/^task:([^:]+):/.exec(c.src||'')||[])[1]});if(!t)return;
  const k=c.gstep!=null?Math.max(0,c.gstep-1):0,mode=c.mode==='try'?'try':'watch',key=t+':'+k+':'+mode;if(key===AGK)return;AGK=key;M.where({t,seed:1,k,mode});}catch(e){}}
/* ответ агента уже показал в этом же окне подписчик ui (shtorka.js, с кнопками хода) — второй пузырь с тем же текстом не нужен (было задвоение у всех вошедших) */
function agShown(a){return !!(a&&a.via==='agent'&&a.raw&&window.AG_SHOWN===a.raw);}
/* вопрос вошедшего студента — сначала агенту на этом шаге (/turn), нет ответа или ошибка — прежний путь (Мармелад ДЗ → старшая модель) */
const AGQ={theory:1,term:1,lib:1,learned:1,method:1,followup:1,suggest:1,clarify:1,none:1};   /* виды ответа местного движка, которые можно отдать агенту (как mm/engine.js) */
function leads(){try{const M=window.Marmelad;return !!(M&&M.leads&&M.leads());}catch(e){return false;}}
function agentReady(c){try{const M=window.Marmelad,W=window.AGW;if(!M||!M.canAsk||!M.here||!W||!W.site||!M.canAsk())return false;const h=M.here();return !!h&&h.t===W.site({dz:c.dz,n:c.v,task:(/^task:([^:]+):/.exec(c.src||'')||[])[1]});}catch(e){return false;}}
async function agentFirst(c,text){if(!agentReady(c))return null;try{const h=window.Marmelad.here(),r=await window.Marmelad.ask(h,{text:(window.AG_SHOWN=null,String(text).slice(0,1500))}),t=String(r&&r.text||'').trim();
  if(t&&OPEN){if(OPEN.agA&&window.MMTALK&&MMTALK.same(t,OPEN.agA))return null;OPEN.agA=t;}   /* агент повторил прежний ответ — отвечаем иначе */
  return t?{raw:t,t:'Мармелад',d:'<p>'+esc(t).replace(/\n/g,'<br>')+'</p>',via:'agent',conf:1,sources:[{kind:'site',label:'Мармелад по шагу'}],actions:[],decision_id:r.decision_id||null,reply_id:r.reply_id||null,intent:r.intent||'',suggest:Array.isArray(r.suggest)?r.suggest.slice(0,3):null}:null;}catch(e){return null;}}
function attach(paper,api){agentWhere(api);if(window.MM_OFF||!paper||paper.querySelector('.lk-b'))return;   /* агент выключен (02.12) — без желе у чертежа */
  if(HEAD()){paper.__lkOn=1;const o=PL.find(x=>x.paper===paper);if(o)o.api=api;else PL.push({paper,api});if(OPEN&&OPEN.paper===paper)open(paper,api);goCmd(api);try{RK3T.sync();}catch(e){}return;}
  /* чертёж перерисован — старые мини-желе остановить */
  JS.forEach(j=>{if(!j.cv.isConnected){j.j.destroy();JS.delete(j);}});
  const b=document.createElement('button');b.type='button';b.className='lk-b';b.setAttribute('aria-label','Спросить про этот шаг');
  b.innerHTML='<canvas class="lk-mz" aria-hidden="true"></canvas>';
  b.onclick=e=>{e.stopPropagation();if(OPEN&&OPEN.paper===paper&&!OPEN.attempt){close();return;}explain(paper,api);};   /* копия (30.11, ночь): касание желе = «Объясни этот шаг» — отдельной кнопки нет */paper.appendChild(b);
  const cv=b.firstChild;try{if(window.JELLY){b.__j=JELLY.mount(cv,{size:'mini'});if(b.__j){JS.add({j:b.__j,cv});if(window.STUDENT)b.__j.mood(STUDENT.mood(),1200);}}}catch(e){}
  goCmd(api);}
/* команда с главной («вариант 12 дз 5 в 3D», «… шаг 4»): MM.run кладёт её в sessionStorage mm_go и открывает разбор */
function goCmd(api){
  try{const gq=JSON.parse(sessionStorage.getItem('mm_go')||'null');if(gq&&Date.now()-gq.t<90000&&String(location.hash).indexOf(gq.h)===0){sessionStorage.removeItem('mm_go');
    setTimeout(()=>{try{if(gq.step)api.goGlobal(null,gq.step);if(gq.o3d)setTimeout(()=>{api.open3d(null);if(gq.nar)setTimeout(()=>{try{TASK3D.narrate(true);}catch(e){}},700);if(gq.pts&&gq.pts.length)setTimeout(()=>{try{TASK3D.highlight(gq.pts);TASK3D.view('home');}catch(e){}},700);},gq.step?450:0);   /* «Проверь мой лист» → точки замечаний в 3D */}catch(e){}},350);}}catch(e){}
  /* вход в разбор варианта ДЗ — один раз на вариант Мармелад сам предлагает сначала попробовать */
  /* сам не открываюсь: знания — только по запросу (кнопка «Объясни» у шага или касание желе) */}
self.LUKA={ux,attach,close,explain,origin,open:(p,a)=>open(p,a),ask:(t,l)=>ask(t,l),input,pick,chips,here,placeText,get head(){return HEAD();},_match:(t,R,c)=>BR().match(t,R,c),_replies:replies,_command:command,_open:()=>OPEN};
/* чертежи, отрисованные до загрузки этого файла */
document.querySelectorAll('.pl-paper,.igb-pic').forEach(p=>{if(p.__lk)attach(p,p.__lk);});
})();
