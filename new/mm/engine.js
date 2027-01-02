/* ═══ Мармелад · движок сценариев (MM) — отвечает на вопрос, показывает на чертеже и в 3D, учится ═══
   Каскад (дешёвое — первым, у каждого ответа источник, docs/MARMALADE.md):
     1. Действие сайта — вариант ДЗ, задача тетради, «вариант 12 дз 5 в 3D», «шаг 4» (BRAIN.route + своё);
     2. Построение — «натуральная величина AB, A(…) B(…)»: точный расчёт (GEO) и сцена «3D + эпюр» по шагам;
     3. Карта знаний — теория (РК1), словарь, методички всех ДЗ, заготовки, справка по сайту, построения: намерение × объект
        (что такое · как построить · почему · покажи · в 3D · ошибки · пример · проверь себя · подробнее);
     4. Выученное — ответы старшей модели, прошедшие фильтр честности и продвинутые сервером (/api/mm/learned, mm/learned.json),
        и выученные в этом браузере (localStorage mm_learned) — отвечаются без сети;
     5. Старшая модель — MM.deep(): сервер /api/mm/ask (Yandex AI Studio, как у Мармелада) с контекстом из карты знаний, фильтр честности ядра; ответ
        запоминается (шаг 4) — в следующий раз без модели.
   Диалог: «а почему?», «покажи в 3D», «подробнее», «пример» без объекта — про прошлую тему (sessionStorage mm_ctx).
   MM.ask(текст, {where}) → ответ {t, d, sources, actions, via, conf, unit} | null; MM.deep(текст) → Promise<ответ>;
   MM.run(действие) — выполнить кнопку ответа; MM.coverage() — сколько сценариев знает. */
(function(){
'use strict';
var BR=function(){return window.BRAIN;}, GE=function(){return window.GEO;};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var strip=function(h){return String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();};
var g=function(f){try{return f();}catch(e){return undefined;}};
var SS={get:function(k,d){try{var v=sessionStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{sessionStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
var API=function(){return String(self.CLUB_API||'').replace(/\/$/,'');};
var track=function(ev,o){try{window.TRACK&&TRACK('mm',Object.assign({ev:ev},o||{}));}catch(e){}};

/* ── намерения: что студент хочет сделать с объектом ── */
var INT={
  define:['что такое','что значит','что за ','это что','определени','что называ','как называ','термин','значит ли'],
  how:['как постро','как найти','как определ','как сдела','как решать','как реш','как получ','как провести','как нарис','алгоритм','порядок','по шагам','способ','метод','как начерт','как изобраз','как строит'],
  why:['почему','зачем','смысл','для чего','откуда','с чего бы','обоснуй','объясни почему'],
  show:['покажи','показать','нарисуй','на чертеж','на эпюр','построй','построить','где на','изобрази','начерти'],
  d3:['3d','3д','в 3 д','трехмер','объемн','в пространств','покрути','вращать модел','модел'],
  calc:['найди','найти','вычисли','посчитай','сколько','чему равн','определи','какая длин','какой угол','расстояни','какая кривая','что получится','какая фигура','какой будет','что будет'],
  mistake:['ошиб','косяк','не сход','неправильн','частые','ловушк','что не так'],
  example:['пример','например','на примере','покажи пример'],
  check:['проверь меня','проверь себя','проверить себя','проверить меня','проверь мои','проверь знани','протестируй','спроси меня','тест','вопрос на защит','погоняй','проверка','экзамен меня','поспрашивай'],
  more:[' подробн',' ещё ',' еще ',' детальн',' развернут',' больше '],   /* с границей слова: «наибольшего» — не «больше» */
  compare:['чем отлича','разниц','отличие','в чем разница','сравни','отличается от','отличаются'],
  next:['дальше','следующ','а потом','что потом']};
function intents(raw){ var s=' '+raw+' ', out={}; for(var k in INT){ INT[k].forEach(function(w){ if(s.indexOf(w)>=0) out[k]=Math.max(out[k]||0,w.length>4?1:0.8); }); } return out; }

/* ── справка по сайту: любое действие — что это и куда нажать ── */
var SITE=[
  {id:'dz',q:'Где мои домашние задания и сроки?',a:'Экран «ДЗ» — колода карточек по сроку сдачи: прошедшие сверху, ближайшее несданное раскрыто. Нажми карточку — путь подготовки и «Решение» своего варианта.',kw:['дз','мои дз','домашк','срок','сдать','колод','задани'],href:'#/dz'},
  {id:'variant',q:'Как открыть свой вариант?',a:'Напиши мне «вариант 12 дз 5» — открою разбор. Или на карточке ДЗ нажми «вар. N ▾» и выбери номер: сайт запомнит вариант для всех заданий.',kw:['вариант','мой вариант','сменить вариант','выбрать вариант','номер варианта'],href:'#/dz'},
  {id:'steps',q:'Как листать решение по шагам?',a:'В разборе под чертежом — подпись шага и «Объясни». Стрелки или свайп листают шаги; кнопка «Прошлые шаги» оставляет от прошлых шагов только результат.',kw:['шаг','листать','следующий шаг','прошлые шаги','разбор'],href:null},
  {id:'b3d',q:'Как посмотреть решение в 3D?',a:'В разборе ДЗ кнопка «3D» у чертежа открывает пространственную картину этого шага — тяни пальцем, чтобы крутить. Или скажи мне «покажи в 3D» прямо у чертежа. Любое типовое построение покажу в 3D и на эпюре сам: «построй натуральную величину AB».',kw:['3d','3д','объем','модел','покрутить','пространств'],href:null},
  {id:'zoom',q:'Как приблизить чертёж?',a:'Кнопки «＋» и «－» у чертежа, щипок двумя пальцами или колесо мыши; «⛶» — на весь экран, рамка — вернуть весь чертёж.',kw:['приблиз','увелич','масштаб','весь экран','мелко','zoom'],href:null},
  {id:'tasks',q:'Где рабочая тетрадь по начерту?',a:'«Тетрадь» начерта — кольцо карточек с номерами задач. Напиши номер («задача 47») — открою сразу.',kw:['тетрад','задач','рабоч тетрад','номер задачи'],href:'#/ng/tasks'},
  {id:'igwb',q:'Где тетрадь по инженерной графике?',a:'Тетрадь ИГ — задания по номерам; напиши «задание 7 ИГ».',kw:['тетрад иг','инженерн','инжа','график'],href:'#/ig/wb'},
  {id:'prep',q:'Как подготовиться к ДЗ или РК?',a:'«Подготовка» — карта навыков: каждое задание семестра зоной, в зоне уровни по одному навыку (условие → разбор → тест). В конце пути — само задание.',kw:['подготов','навык','уровн','карта','готовиться'],href:'#/prep'},
  {id:'rk',q:'Как готовиться к рубежному контролю?',a:'Раздел РК: для каждого РК — шаги, пример по шагам и задачи. Суть, ловушки и план — спроси меня на странице РК.',kw:['рк','рубежн','контрольн','рк1','рк2','рк3','подготовиться к рк','к рк'],href:'#/ng/rk2'},
  {id:'theoryig',q:'Где теория по инженерной графике?',a:'Теорию спрашивай у меня словами — «что такое разрез», «как обозначать резьбу». Список тем ИГ тоже есть отдельной страницей.',kw:['теори','иг','госта','ескд','стандарт'],href:'#/ig/theory'},
  {id:'ask',q:'Как задать вопрос владельцу?',a:'«Спросить владельца» — вопрос с местом, где ты застрял, уходит Андрею. Если я не знаю ответа, сам предложу передать вопрос.',kw:['автор','владел','спросить автор','спросить владел','препод','человек','написать'],href:'#/ask'},
  {id:'lk',q:'Зачем входить в кабинет?',a:'Вход нужен для синхронизации прогресса между устройствами, для Мармелада по варианту ДЗ и «Спросить владельца». Сайт работает и без входа: прогресс хранится в браузере.',kw:['кабинет','войти','вход','регистрац','аккаунт','логин'],href:'../lk/'},
  {id:'save',q:'Как перенести прогресс на другое устройство?',a:'Войди в кабинет — прогресс синхронизируется. Без входа: «Тренировка дня» → «Сохранить в файл», на другом устройстве — «Загрузить из файла».',kw:['перенест','сохранит','прогресс','другое устройств','телефон','файл'],href:null},
  {id:'offline',q:'Работает ли сайт без интернета?',a:'Да: страница «Показ без сети» одной кнопкой сохраняет нужные экраны в кэш. Чертежи считаются в браузере — сеть нужна только кабинету.',kw:['без интернет','офлайн','без сети','offline','wi-fi'],href:'#/offline'},
  {id:'install',q:'Как поставить сайт как приложение?',a:'Страница «Установить»: на iPhone — «Поделиться» → «На экран Домой», на Android — «Установить приложение» в меню браузера.',kw:['установ','приложени','иконк','на экран','ярлык'],href:'#/install'},
  {id:'voice',q:'Можно ли говорить с Мармеладом голосом?',a:'Да: 🔊 в моём облачке читает ответы вслух, 🎤 — вопрос голосом. По умолчанию выключено.',kw:['голос','вслух','микрофон','озвуч','говорить'],href:null},
  {id:'theme',q:'Как включить светлую или тёмную тему?',a:'Переключатель темы — в меню сайта. Выбор запоминается.',kw:['тема','темн','светл','ночн','цвет сайта'],href:null},
  {id:'honesty',q:'Можно ли верить ответам Мармелада?',a:'Каждое число, точка и шаг в моём ответе сверяются с решением ядра сайта; не сошлось — фраза вырезается, опоры нет — честно говорю «не знаю». Под ответом — источник. Как это устроено — на странице «Как сверяется ответ».',kw:['верить','правильн ли','честн','источник','сверен','ошибается'],href:'#/honesty'},
  {id:'method',q:'Как здесь учат?',a:'Путь к заданию: подготовка по навыкам → метод → свой вариант → самопроверка → защита. Подсказки лесенкой: намёк → почему → шаг. Подробно — «Как мы учим».',kw:['как учат','методик','как устроен','учиться'],href:'#/method'},
  {id:'teach',q:'Я преподаватель — что здесь для меня?',a:'Страница «Преподавателю»: как сайт ведёт студента и что видно в журнале.',kw:['преподавател','учител','кафедр'],href:'#/teach'},
  {id:'epure',q:'Где 3D-модель с эпюром?',a:'Страница «3D-модель»: точка, прямая, плоскость в пространстве и их эпюр рядом. А любое построение по своим данным покажу я: «построй точку A(20;30;40)».',kw:['эпюр','модель','3d модель','пространств'],href:'#/epure'},
  {id:'surf',q:'Как образуются поверхности?',a:'«Поверхности»: образующая движется по направляющим и «заметает» поверхность; там же — проекции и точка на поверхности.',kw:['образ поверхност','поверхност','образующ','направляющ'],href:'#/ng/surf'},
  {id:'about',q:'Кто сделал сайт?',a:'Авторский учебный проект Андрея Матханова, бесплатный. Условия задач и теория — по изданиям МГТУ им. Н. Э. Баумана.',kw:['автор сайт','кто сделал','о проекте','создател','чей сайт'],href:'#/about'},
  {id:'who',q:'Кто ты, Мармелад?',a:'Я Мармелад — один помощник сайта: объясняю теорию, любое построение показываю на эпюре и в 3D по шагам, веду по ДЗ. Почти всё отвечаю сам; если не знаю — спрашиваю старшую модель, сверяю ответ с ядром и запоминаю.',kw:['кто ты','ты кто','что умеешь','мармелад','что ты можешь','помощник','агент'],href:null}];

/* ═══ карта знаний ═══ */
var U=null, SX=null, MORE={}, MOREN=0, VOC={}, IDF={}, LEARN={items:[],alias:[]}, readyP=null;
var SHORT={'дз':1,'рк':1,'иг':1,'нг':1,'3d':1,'3д':1,'π1':1,'π2':1,'π3':1};
function stemsOf(t){ var B=BR(); return B?B.norm(strip(t)).stems.filter(function(w){return w.length>2||SHORT[w];}):strip(t).toLowerCase().split(/[^a-zа-я0-9]+/).filter(function(w){return w.length>2;}); }
/* символьные триграммы названия и ключей: ловят перефразы и формы слов, которых нет в словаре корней */
function tri(t){ var S={}; String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).forEach(function(w){ if(w.length<4) return; w=' '+w+' '; for(var i=0;i<w.length-2;i++) S[w.substr(i,3)]=1; }); return S; }
function unit(o){ o.ks=stemsOf((o.title||'')+' '+(o.kw||[]).join(' ')); o.ts=stemsOf(o.text||''); o.tg=tri((o.title||'')+' '+(o.kw||[]).join(' ')); return o; }
var NG=true;
function demoOf(text){ var G=GE(); if(!G) return null; var w=G.which(text); return w&&w.sc>=2?w.id:null; }
function buildUnits(){ var L=[];
  /* теория: 28 вопросов курса */
  (g(function(){return ALL_THEORY;})||[]).forEach(function(t){ L.push(unit({id:'th:'+t.id,kind:'theory',title:strip(t.q),short:strip(t.short),html:t.a,text:strip(t.short+' '+t.a),kw:[t.block].concat(t.tags||[]),
    src:{kind:'theory',label:'теория: '+(t.block||'')+(t.ref?' '+t.ref:'')},demo:demoOf(t.q+' '+t.short+' '+(t.tags||[]).join(' '))})); });
  /* словарь: термины всего курса */
  (g(function(){return GLOSS.all;})||[]).forEach(function(x){ var t=x.t||x[1]; L.push(unit({id:'gl:'+t,kind:'term',title:t,short:x.d||x[2],text:x.d||x[2],kw:[t],re:x.re,src:{kind:'gloss',label:'словарь: '+t.replace(/\s*\(.*\)$/,'')},demo:demoOf(t+' '+(x.d||''))})); });
  /* заготовки (luka-lib.json, общие) */
  (g(function(){return BR().lib().replies;})||[]).forEach(function(r){ if([].concat(r.where||'*').indexOf('*')<0) return; L.push(unit({id:'lib:'+r.id,kind:'lib',title:r.q,short:strip(r.a),html:r.a,text:strip(r.a),kw:r.kw||[],src:{kind:'lib',label:'заготовка: '+r.id},demo:demoOf(r.q+' '+(r.kw||[]).join(' '))})); });
  /* построения */
  (GE()?GE().CAT:[]).forEach(function(c){ L.push(unit({id:'geo:'+c.id,kind:'construct',title:c.l,short:'',text:c.kw.join(' '),kw:c.kw.concat([c.l]),src:{kind:'geo',label:'построение: '+c.l},demo:c.id})); });
  /* методички ДЗ: суть, идея, план по типу варианта, ошибки, защита */
  (g(function(){return DZR.all();})||[]).forEach(function(d){ var m=d.method; if(!m) return; var lab=(/^ng/.test(d.id)?'Начерт':'Инж. графика')+' · ДЗ №'+String(d.id).replace(/\D/g,''), h=g(function(){return HDZ(d.id);})||'#/'+d.id;
    var flat=function(x){ return x==null?'':typeof x==='string'?x:Array.isArray(x)?x.map(flat).join(' '):typeof x==='object'?[x.t,x.d,x.why,x.q,x.a].filter(Boolean).map(flat).join(' '):''; };
    if(m.essence||m.idea) L.push(unit({id:'dz:'+d.id,kind:'method',title:lab+': '+(d.title||'суть задания'),short:strip(m.essence||m.idea),text:strip(flat([m.essence,m.idea])),kw:[lab,'дз '+String(d.id).replace(/\D/g,''),d.title||''],src:{kind:'method',label:'методика '+lab,href:h},href:h,dz:d.id}));
    Object.keys(m.types||{}).forEach(function(k){ var T=m.types[k]; L.push(unit({id:'dz:'+d.id+':'+k,kind:'method',title:lab+': как решать ('+k+')',short:strip(T.idea||''),steps:(T.plan||[]).map(function(p){return typeof p==='string'?{t:p}:p;}),
      text:strip(flat([T.idea,T.plan,T.answer])),kw:[lab,'дз '+String(d.id).replace(/\D/g,''),k],src:{kind:'method',label:'методика '+lab+', тип '+k,href:h},href:h,dz:d.id,mist:flat(T.mistakes||m.mistakes||'')})); });
    var mi=flat(m.mistakes||''); if(mi) L.push(unit({id:'dz:'+d.id+':err',kind:'method',title:lab+': частые ошибки',short:strip(mi).slice(0,600),text:strip(mi),kw:[lab,'ошибк'],src:{kind:'method',label:'ошибки '+lab,href:h},href:h,dz:d.id}));
    var df=m.defense||m.faq; if(df) L.push(unit({id:'dz:'+d.id+':def',kind:'method',title:lab+': вопросы защиты',short:strip(flat(df)).slice(0,600),text:strip(flat(df)),kw:[lab,'защит','вопрос'],src:{kind:'method',label:'защита '+lab,href:h},href:h,dz:d.id,qa:Array.isArray(df)?df:null})); });
  /* справка по сайту */
  SITE.forEach(function(s){ L.push(unit({id:'site:'+s.id,kind:'site',title:s.q,short:s.a,text:s.a,kw:s.kw,href:s.href,src:{kind:'site',label:'справка сайта'}})); });
  /* выученное: продвинутые сервером и выученные здесь */
  LEARN.items.concat(LS.get('mm_learned',[])).forEach(function(x){ if(!x||!x.a||!x.q) return; L.push(unit({id:'learn:'+(x.id||x.q),kind:'learned',title:x.q,short:x.a,text:x.a,kw:(x.kw||[]).concat([x.q]),demo:x.demo||null,
    src:{kind:'learned',label:x.local?'выучено в этом браузере':'выучено (сверено ядром)'}}));});
  /* дистилляция маршрутизатора: формулировки студентов → тема (метки старшей модели) */
  var byId={}; L.forEach(function(u){ byId[u.id]=u; });
  LEARN.alias.concat(LS.get('mm_alias',[])).forEach(function(a){ var u=byId[a.to]; if(u&&a.q){ u.ks=u.ks.concat(stemsOf(a.q)); } });
  /* idf */
  var df={}; L.forEach(function(u){ var s={}; u.ks.concat(u.ts).forEach(function(w){ s[w]=1; }); Object.keys(s).forEach(function(w){ df[w]=(df[w]||0)+1; }); });
  IDF={}; Object.keys(df).forEach(function(w){ IDF[w]=Math.log(1+L.length/df[w]); }); IDF._n=L.length;
  /* словарь слов курса — для исправления опечаток: слово → сколько раз встречается */
  VOC={}; var addW=function(t){ String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).forEach(function(w){ if(w.length>=4) VOC[w]=(VOC[w]||0)+1; }); };
  L.forEach(function(u){ addW(u.title); addW((u.kw||[]).join(' ')); addW(u.short); addW(strip(u.html||'')); });
  (GE()?GE().CAT:[]).forEach(function(c){ addW(c.kw.join(' ')); }); Object.keys(INT).forEach(function(k){ addW(INT[k].join(' ')); }); SITE.forEach(function(x){ addW(x.kw.join(' ')); });
  U=L; SX=null; KS=null; return L; }
function units(){ return U||buildUnits(); }
/* язык реплик (new/mm/talk.js): обычные слова, совпавшие с терминами по корню («нормально», «прямо», «точно», «короче»), и мат в поиск не идут */
var TK=function(){ return window.MMTALK||null; };
var cl=function(q){ var T=TK(); return T?T.clean(q):String(q||''); };
/* совпадение корней: точное или по началу (морфология: «проекци» ~ «проекций»); расходятся больше чем на конец — это разные слова («расстроен» ≠ «расстояние») */
function near(w,a){ if(w.length<5||a.length<5) return false; var n=Math.min(w.length,a.length), i=0; while(i<n&&w[i]===a[i]) i++; return i>=5&&i>=n-1; }
function hit(w,arr){ for(var i=0;i<arr.length;i++){ var a=arr[i]; if(a===w) return 1; if(near(w,a)) return 0.7; } return 0; }
/* знает ли курс слово: корень есть в названиях и ключах тем (не в текстах) */
var KS=null; function known(w){ units(); if(!KS){ KS={}; U.forEach(function(u){ if(u.kind==='learned') return; u.ks.forEach(function(k){ KS[k]=1; }); }); KS._=Object.keys(KS); } var t=stemsOf(w)[0]; return !!t&&(!!KS[t]||hit(t,KS._)>0); }
function search(q,kind){ q=cl(q); var qs=stemsOf(q).filter(function(w){return !/^(как|что|где|покаж|построй|найд|объясн|почему|зачем)/.test(w);}); if(!qs.length) return [];
  var raw=' '+String(q).toLowerCase().replace(/ё/g,'е')+' ', nav=/(^|\s)(где|куда|как открыть|как попасть|как включить|как сохранить)(\s|$)/.test(raw);
  var tot=qs.reduce(function(s,w){return s+(IDF[w]||Math.log(1+(IDF._n||100)));},0), qg=tri(qs.join(' '));
  return units().filter(function(u){return !kind||u.kind===kind;}).map(function(u){ var s=0; qs.forEach(function(w){ var idf=IDF[w]||Math.log(1+(IDF._n||100)), k=hit(w,u.ks), t=k?0:hit(w,u.ts); s+=idf*(k*3+t*0.8); });
    if(u.re&&g(function(){return u.re.test(q);})) s+=tot*1.6;
    /* фраза-ключ целиком в вопросе («кто ты», «где мои дз») — сильный сигнал */
    if(s>0&&(u.kw||[]).some(function(k){ k=String(k).toLowerCase(); return k.indexOf(' ')>0&&k.length>=5&&raw.indexOf(' '+k)>=0; })) s+=tot*0.8;
    if(u.kind==='site'&&nav) s*=1.6;
    if(NG&&u.tg){ var hitn=0, tot3=0; for(var k3 in qg){ tot3++; if(u.tg[k3]) hitn++; } var sim=tot3?hitn/tot3:0; if(sim>0.4) s+=tot*1.4*(sim-0.4); }
    /* покрытие: сколько слов вопроса узнали — «сколько стоит биткоин» не про «Сколькими проекциями…» */
    var got=qs.filter(function(w){return hit(w,u.ks)||hit(w,u.ts);}).length, cov=got/qs.length, pen=qs.length>=2&&cov<0.6?cov+0.15:1;
    return {u:u,s:s,conf:Math.min(1,s/(tot*2.4))*pen}; }).filter(function(x){return x.s>0;}).sort(function(a,b){return b.s-a.s;}).slice(0,5); }

/* ═══ ответы ═══ */
var srcOf=function(u){return [u.src];};
function stageAct(id,params,label,step){ return {label:label||'Показать на эпюре и в 3D',do:{t:'stage',id:id,params:params||{},step:step||null},pri:true}; }
function constructAnswer(id,params,I,q,stepHint){ var G=GE(); if(!G) return null;
  /* данных не хватает — честно, какие нужны (а не пример с чужими числами) */
  var miss=G.need?G.need(id,params):[], cat=G.CAT.filter(function(x){return x.id===id;})[0];
  if(miss.length) return {t:'Не хватает данных',d:'<p>Для построения «'+esc(cat?cat.l:id)+'» недостаточно данных: не задано '+esc(miss.join(', '))+'. Допиши их — построю и покажу в 3D.</p>',via:'construct',conf:0.95,sources:[{kind:'geo',label:'проверка данных ядром'}],actions:[stageAct(id,{},'Показать на примере')],unit:'geo:'+id,answer:null};
  var c=G.build(id,params); if(!c) return null;
  var hasData=Object.keys(params).some(function(k){return /^[A-Z]$/.test(k);})||params.phi!=null||params.surf;
  var steps='<ol class="mm-steps">'+c.steps.map(function(s){return '<li>'+esc(s.t)+'</li>';}).join('')+'</ol>';
  var d=(hasData?'<p><b>Ответ:</b> '+esc(c.answer.text)+'</p>':'<p>'+(I.why?esc(c.steps.map(function(s){return s.why;}).filter(Boolean).slice(0,3).join(' ')):'Покажу на примере: '+esc(c.given||'')+'. Свои данные можно вписать в окне построения.')+'</p>')+(I.calc&&hasData&&!I.how?'':steps);
  var sk=stepHint==='last'?c.steps.length:stepHint||null;
  if(sk&&c.steps[sk-1]) d='<p>'+esc(c.steps[sk-1].t)+(c.steps[sk-1].why?' '+esc(c.steps[sk-1].why):'')+'</p>'+d;
  return {t:c.title,d:d,via:'construct',conf:0.95,sources:[{kind:'geo',label:'точный расчёт ядра: '+c.title}],actions:[stageAct(id,params,hasData?'Построить в 3D и на эпюре':'Показать на примере в 3D',sk)],unit:'geo:'+id,answer:c.answer,
    /* попросил «покажи / в 3D» — открываем сразу, без лишнего нажатия */
    auto:(I.show||I.d3)?{t:'stage',id:id,params:params,step:sk}:undefined}; }
/* ═══ объект чертежа: «что за плоскость на этом шаге», «покажи плоскость Σ в 3D», «где линия пересечения» ═══
   Объект выбирается из списка страницы (MMS.page: задача, шаг, объекты 3D и чертежа), а не строится по догадке.
   Несколько подходящих — «Ты про эту плоскость?» кнопками (при наведении — подсветка в 3D). Нет объектов на странице — построение ядра по типу. */
var TNAME={plane:'плоскость',line:'прямая',trace:'след',surface:'поверхность',point:'точка',section:'сечение',intersection:'линия пересечения',nv:'натуральная величина'};
var THIS={plane:'эту плоскость',line:'эту прямую',trace:'этот след',surface:'эту поверхность',point:'эту точку',section:'это сечение',intersection:'эту линию',nv:'этот объект'};
function projWhy(x){ var k=x.kind||''; if(x.type!=='plane') return '';
  if(k==='hp') return 'Она ⟂ π₁: все её точки проецируются на π₁ в одну прямую — вырожденную проекцию. Поэтому её удобно брать посредником: на π₁ «сечение» ею уже видно.';
  if(k==='fp') return 'Она ⟂ π₂: все её точки проецируются на π₂ в одну прямую — вырожденную проекцию. Поэтому на π₂ линия пересечения с ней уже есть, остаётся найти её на π₁.';
  if(k==='pp') return 'Она ⟂ π₃: на профильной плоскости вырождается в прямую.';
  if(k==='H'||k==='F'||k==='P') return 'Это плоскость уровня — она параллельна плоскости проекций, а значит, перпендикулярна двум другим: на них видна прямой.';
  if(k==='g') return 'Она не проецирующая: общего положения — ни на одну плоскость проекций не вырождается в прямую. Проецирующей её делают заменой плоскостей (новая плоскость ⟂ горизонтали).';
  return ''; }
function objAnswer(R,I,q,o,P){ var M=window.MMS; if(!M||!R) return null; P=P||o.page||M.page(); if(!P||!P.objects||!P.objects.length) return null;
  var r=M.resolve(R,P); if(!r) return null; var src=[{kind:'scene',label:'чертёж '+(P.task?'«'+String(P.task).slice(0,40)+'»':'задачи')+(P.step!=null?', шаг '+P.step:'')}];
  if(r.cands&&r.cands.length){ var tp=R.type==='nv'?'plane':R.type; return {t:'Ты про '+(THIS[tp]||'этот объект')+'?',d:'<p>На чертеже '+(r.cands.length>1?'несколько подходящих':'есть такой')+' — выбери, покажу в 3D. Наведи на кнопку — подсвечу.</p>',via:'suggest',conf:0.7,sources:src,
      actions:r.cands.map(function(c){ return {label:(TNAME[c.type]&&c.type!=='point'?'':'')+c.name+(c.step?' · шаг '+c.step:' · дано'),do:{t:'scene',id:c.id,traces:!!r.traces},hover:c.id}; }),objType:R.type,cands:r.cands.map(function(c){return c.id;})}; }
  var x=r.pick, edge=x.type==='plane'&&(R.projecting||/вдоль|ребром|линией/.test(q.toLowerCase())), why=(R.why||R.projecting)&&x.type==='plane'?projWhy(x):'';
  var d='<p>'+esc(x.text||'')+'</p>'+(why?'<p>'+esc(why)+'</p>':'')+(edge?'<p>Смотрю вдоль плоскости — она видна линией.</p>':'');
  var acts=[{label:edge?'Посмотреть вдоль плоскости':'Показать в 3D',do:{t:'scene',id:x.id,edge:edge,traces:!!r.traces},pri:true}];
  if(x.type==='plane'&&!edge) acts.push({label:'Посмотреть вдоль плоскости',do:{t:'scene',id:x.id,edge:true}});
  if(x.step&&P.step!==x.step) acts.push({label:'К шагу '+x.step,do:{t:'step',k:x.step}});
  var title=(TNAME[x.type]||'объект'); title=title.charAt(0).toUpperCase()+title.slice(1)+' '+x.name;
  if(x.type==='line'&&(x.kind==='section'||x.kind==='intersection')) title=x.name.charAt(0).toUpperCase()+x.name.slice(1);
  if(x.type==='surface') title='Поверхность: '+x.name; if(x.type==='trace'&&/^след/.test(x.name)) title='След '+x.name.replace(/^след\s*/,'');
  var auto=(I.show||I.d3||R.ref||edge||/(где|покажи|подсвет)/.test(q.toLowerCase()))&&M.where3d()?{t:'scene',id:x.id,edge:edge,traces:!!r.traces}:(I.show||I.d3)?{t:'scene',id:x.id,edge:edge,traces:!!r.traces}:undefined;
  return {t:title,d:d,via:'scene',conf:0.95,sources:src,actions:acts,unit:'scene:'+x.id,obj:{id:x.id,type:x.type,name:x.name,step:x.step},auto:auto}; }
/* построение ядра по типу объекта — когда на странице такого объекта нет («покажи плоскость» на главной) */
function typeConstruct(R,q,P,I){ var s=q.toLowerCase(), pts=Object.keys(P).filter(function(k){return /^[A-Z]$/.test(k);}).length, t=R.type, A=R.also||[];
  if(t==='plane') return R.projecting?{id:'linePlane',step:2}:{id:'plane'}; if(t==='trace') return /плоскост|[σγδ]/i.test(s)||R.name?{id:'plane',step:'last'}:{id:'traces'};
  if(t==='nv') return A.indexOf('plane')>=0||pts>=3?{id:'nvTriangle'}:{id:'segment'};
  if(t==='intersection') return /(конус|цилиндр|сфер|шар|поверхност)/.test(s)&&/(прям|отрез)/.test(s)?{id:'lineSurface'}:/(поверхност|конус|цилиндр|сфер|тел)/.test(s)?{id:'surfaces'}:/плоскост\S*\s.*плоскост|двух плоскост|плоскостей/.test(s)?{id:'twoPlanes'}:{id:'linePlane'};
  if(t==='section') return {id:'section'}; if(t==='surface') return A.indexOf('section')>=0||/сечени/.test(s)?{id:'section'}:{id:'surfacePoint'};
  if(t==='line') return pts>=4&&!/плоскост/.test(s)?{id:'twoLines'}:{id:'segment'}; if(t==='point') return {id:'point'}; return null; }
function unitAnswer(u,I,q){ var acts=[], d='', t=u.title;
  if(u.kind==='construct') return constructAnswer(u.demo,GE()?GE().parse(q):{},I,q);
  if(u.kind==='site'){ d='<p>'+esc(u.short)+'</p>'; if(u.href) acts.push({label:'Открыть',href:u.href,pri:true}); }
  else if(u.kind==='method'){ d='<p>'+esc(u.short)+'</p>';
    if(u.steps&&u.steps.length&&(I.how||I.more||!I.mistake)) d+='<ol class="mm-steps">'+u.steps.map(function(s){return '<li><b>'+esc(strip(s.t))+'</b>'+(s.d&&(I.more||I.how)?' — '+esc(strip(s.d)):'')+'</li>';}).join('')+'</ol>';
    if(I.mistake&&u.mist) d+='<p><b>Частые ошибки:</b> '+esc(strip(u.mist).slice(0,500))+'</p>';
    if(u.href) acts.push({label:'Открыть задание',href:u.href,pri:true}); }
  else { d='<p>'+(u.kind==='term'?'<b>'+esc(u.title)+'.</b> ':'')+esc(u.short||strip(u.html).slice(0,400))+'</p>';
    if(u.html&&(I.more||I.why||I.how)&&u.kind!=='term') d='<div class="mm-full">'+u.html+'</div>'; }
  /* показ на чертеже — когда уместно: просили показать / как построить / пример (на «что такое» — без сцены) */
  if(u.demo&&(!smartOn()||I.show||I.d3||I.how||I.example||I.more||u.kind==='construct')){ acts.unshift(stageAct(u.demo,GE()?GE().parse(q):{},I.d3?'Показать в 3D':'Показать на эпюре и в 3D')); }
  if(u.html&&!(I.more||I.why||I.how)) acts.push({label:'Подробнее',do:{t:'ask',q:'подробнее'}});
  if(u.kind==='theory') acts.push({label:'Проверь меня',do:{t:'quiz',id:u.id}});
  return {t:t,d:d,via:u.kind==='learned'?'learned':u.kind,sources:srcOf(u),actions:acts,unit:u.id}; }

/* «Проверь меня» по теме теории: вопрос → ответ по кнопке */
function quiz(id){ var u=units().filter(function(x){return x.id===id;})[0]; if(!u) return null;
  return {t:'Проверь себя',d:'<p><b>'+esc(u.title)+'</b></p><p class="mm-hide">Ответь своими словами, потом открой ответ и честно отметь.</p><details><summary>Открыть ответ</summary><p>'+esc(u.short)+'</p></details>',via:'quiz',sources:srcOf(u),
    actions:[{label:'Знал',do:{t:'grade',id:id,ok:1,label:u.title}},{label:'Не знал',do:{t:'grade',id:id,ok:0,label:u.title}}],unit:id}; }
function randTheory(not){ var T=units().filter(function(u){return u.kind==='theory'&&u.id!==not;}); return T.length?T[Math.floor(Math.random()*T.length)].id:not; }

/* вариант ДЗ + «3D», «шаг N»: открыть разбор и выполнить команду у чертежа (luka.js читает mm_go) */
function routeAnswer(q,I){ var B=BR(); if(!B) return null; var r=B.route(q); if(!r||!r.length) return null; var a=r[0], step=/шаг\S*\s*№?\s*(\d{1,2})/.exec(q), acts=(a.actions||[]).slice();
  var nar=/(расскаж|объясни|проведи|покажи весь|по шагам)/.test(q.toLowerCase());
  if(a.kind==='variant'&&(I.d3||step||nar)){ acts.unshift({label:nar?'▶ Рассказать в 3D':I.d3?'Открыть в 3D':'Открыть шаг '+step[1],do:{t:'go',href:a.actions[0].href,step:step?+step[1]:null,o3d:!!(I.d3||nar),nar:nar},pri:true}); acts.forEach(function(x,i){ if(i) x.pri=false; }); }
  var ans=B.answer(q); if(!ans) return null; ans.actions=r.length>1?ans.actions:acts; ans.via='route'; ans.conf=1; return ans; }

/* сравнение двух понятий: «чем отличается разрез от сечения» */
function compare(q){ var m=/(?:чем|в чем)\s+(?:разниц\S*|отлича\S*)\s+(.+?)\s+(?:от|и)\s+(.+?)[?.!]*$/.exec(q)||/чем\s+(.+?)\s+отлича\S*\s+от\s+(.+?)[?.!]*$/.exec(q)||/разниц\S*\s+между\s+(.+?)\s+и\s+(.+?)[?.!]*$/.exec(q); if(!m) return null;
  var a=search(m[1])[0], b=search(m[2])[0]; if(!a||!b||a.u.id===b.u.id||a.conf<0.25||b.conf<0.25) return null;
  return {t:'Сравним: '+a.u.title+' и '+b.u.title,d:'<p><b>'+esc(a.u.title)+'.</b> '+esc(a.u.short||strip(a.u.html).slice(0,300))+'</p><p><b>'+esc(b.u.title)+'.</b> '+esc(b.u.short||strip(b.u.html).slice(0,300))+'</p>',
    via:'compare',conf:Math.min(a.conf,b.conf),sources:srcOf(a.u).concat(srcOf(b.u)),actions:[]}; }

/* слова вопроса, которые не про намерение: «а почему?» — 0 слов, «что такое горизонталь» — 1 */
var IW=null; function intentWord(w){ if(!IW){ IW={}; Object.keys(INT).forEach(function(k){ INT[k].forEach(function(p){ p.trim().split(/\s+/).forEach(function(x){ if(x.length>1) IW[x.slice(0,4)]=1; }); }); });
  ['меня','теории','теорию','теория','курсу','курс','предмету','а','это','мне','тут','здесь','его','её','ее','как','что','где','так','ну','давай','можно','теперь','тогда','еще','ещё','вот','этот','эту','этого'].forEach(function(x){ IW[x.slice(0,4)]=1; }); }
  return !!IW[String(w).slice(0,4)]; }
function content(q){ return String(q||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9π₁₂₃]+/).filter(function(w){return w&&!intentWord(w)&&(w.length>2||SHORT[w]);}); }
/* «дз 4», «ошибки дз 5», «защита дз 3 иг» — методичка задания по намерению */
function dzAnswer(q,I){ var m=/(?:^|\s)(?:дз|домашк\S*)\s*№?\s*(\d)(?!\d)/.exec(q)||/(?:^|\s)(\d)\s*(?:-?е|-?ое)?\s*дз(?:\s|$)/.exec(q); if(!m||!window.DZR) return null;
  var c=/(^|\s)(иг|инж\S*|график\S*)/.test(q)?'ig':'ng', d=g(function(){return DZR.get(c+m[1]);}); if(!d||!d.method) return null;
  var L=units().filter(function(u){return u.dz===d.id;}), pick=function(sfx){return L.filter(function(u){return u.id==='dz:'+d.id+sfx;})[0];};
  var u=I.mistake?pick(':err'):(I.check||/защит/.test(q))?pick(':def'):null, types=L.filter(function(x){return x.steps;});
  if(!u&&I.how&&types.length===1) u=types[0];
  u=u||pick('')||L[0]; if(!u) return null;
  var a=unitAnswer(u,I,q); a.conf=0.9; a.via='method';
  if(!I.mistake&&u.id==='dz:'+d.id&&types.length) a.d+='<p>Порядок решения зависит от типа варианта ('+types.map(function(t){return esc(t.id.split(':')[2]);}).join(', ')+') — открой свой вариант или спроси «как решать дз '+m[1]+'» у страницы задания.</p>';
  [['Частые ошибки',':err','ошибки дз '+m[1]],['Вопросы защиты',':def','защита дз '+m[1]]].forEach(function(x){ if(pick(x[1])&&u.id!=='dz:'+d.id+x[1]) a.actions.push({label:x[0],do:{t:'ask',q:x[2]+(c==='ig'?' иг':'')}}); });
  return a; }
/* ═══ камера словами — для любого 3D сайта: сцена построений (STAGE), 3D шага разбора (TASK3D), 3D детали ИГ (IG3D) ═══
   «покрути», «вид сверху / спереди / слева», «как было», «вдоль AB», «приблизь», «отдали», «стоп», «раскрой в эпюр», «собери» */
function camCmd(q){ var s=' '+String(q||'').toLowerCase().replace(/ё/g,'е')+' ', m;
  if(/(покрути|покрутить|обведи|облет|вращай|крути|поверни .*кругом|со всех сторон)/.test(s)) return 'orbit';
  if(/(^| )(стоп|замри|хватит крутить|не крути|останови)( |$)/.test(s)) return 'stop';
  if((m=/вдоль\s+([a-zа-я])\s*([a-zа-я])(?![a-zа-я])/i.exec(s))) return {along:[m[1].toUpperCase(),m[2].toUpperCase()].map(function(c){return ({'А':'A','В':'B','С':'C','Д':'D','Е':'E','К':'K'})[c]||c;})};
  if(/(сверху|вид на π1|на пи1|вид на п1|план)/.test(s)&&/(вид|покажи|смотр|сверху)/.test(s)) return 'top';
  if(/(спереди|фронтальн\S* вид|вид на π2|главн\S* вид)/.test(s)) return 'front';
  if(/(слева|сбоку|профил\S* вид|вид на π3)/.test(s)) return 'left';
  if(/(как было|исходн|по умолчанию|верни вид|домой)/.test(s)) return 'home';
  if(/(расскажи|проведи по шагам|объясняй сам|веди сам|покажи все шаги)/.test(s)) return 'play';
  if(/(приблиз|ближе|крупнее|увеличь)/.test(s)) return 'in'; if(/(отдали|подальше|мельче|уменьш)/.test(s)) return 'out';
  if(/(раскрой|разверни в эпюр|покажи эпюр|в эпюр)/.test(s)) return 'unfold'; if(/(собери|сложи|обратно в пространство|в пространство)/.test(s)) return 'fold';
  return null; }
var CAMSAY={orbit:'Кручу вокруг — смотри со всех сторон. «Стоп» — остановлю.',stop:'Остановил. Крути пальцем сам.',top:'Вид сверху — как на π₁.',front:'Вид спереди — как на π₂.',left:'Вид слева — как на π₃.',home:'Вернул вид.',in:'Приблизил.',out:'Отдалил.',unfold:'Раскрываю плоскости — пространство становится эпюром.',fold:'Собираю обратно в пространство.',play:'Рассказываю по шагам — сам листаю и поворачиваю. «Стоп» — пауза.'};
function cam3d(c){ if(!c) return false; var g=function(f){try{return f();}catch(e){return false;}};
  if(window.STAGE&&STAGE.state()){ if(c==='play'){ STAGE.play(true); return true; } return STAGE.cmd(c); }
  if(window.TASK3D&&g(function(){return TASK3D.isOpen();})){ var v=c.along?{along:c.along}:c==='left'?'left':c; if(c==='orbit') return g(function(){TASK3D.tour();return true;}); if(c==='play') return g(function(){return TASK3D.narrate(true);}); if(c==='stop') return g(function(){return TASK3D.narrate(false);}); if(/^(in|out|unfold|fold)$/.test(c)) return false; return g(function(){TASK3D.view(v);return true;}); }
  if(window.IG3D&&g(function(){return IG3D.ready();})){ if(c==='orbit') return g(function(){return IG3D.tour();}); if(typeof c==='string') return g(function(){return IG3D.view(c);}); }
  return false; }
var CTX=function(){return SS.get('mm_ctx',null);};
function remember(ans,q){ if(ans&&ans.unit){ var c=CTX()||{}, keep=c.unit===ans.unit; SS.set('mm_ctx',{unit:ans.unit,q:q,t:Date.now(),params:ans.params||null,a:c.a||'',used:keep?c.used||[]:[],hist:c.hist||[],cloud:0}); } }
/* ── главный вход ── */
/* ── опечатки и сокращения: «пряммой» → «прямой», «растояние» → «расстояние», «вар» → «вариант».
   Слово, которого нет в словаре курса, заменяется ближайшим словарным (расстояние Левенштейна ≤ 1, для длинных ≤ 2);
   при равенстве — более частое. Числа, подписи точек и короткие слова не трогаем. ── */
var ABBR={'вар':'вариант','варик':'вариант','домашка':'домашнее задание','домашку':'домашнее задание','домашки':'домашние задания','нв':'натуральная величина','натуралка':'натуральная величина','препод':'преподаватель','преподу':'преподавателю','чо':'что','чё':'что','че':'что','што':'что','шо':'что','пл-ть':'плоскость','плоск':'плоскость','инжа':'инженерная графика','начерт':'начертательная геометрия','3д':'3d'};
function lev(a,b,max){ if(Math.abs(a.length-b.length)>max) return max+1; var p=[],i,j; for(j=0;j<=b.length;j++) p[j]=j;
  for(i=1;i<=a.length;i++){ var c=[i], m=i; for(j=1;j<=b.length;j++){ c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); if(c[j]<m) m=c[j]; } if(m>max) return max+1; p=c; } return p[b.length]; }
var FIX={};
function fixWord(w){ if(w.length<5||VOC[w]||/\d/.test(w)||TK()&&TK().isDecoy(w)) return w; if(FIX[w]!=null) return FIX[w];
  var max=w.length>=10?2:1, best=w, bd=max+1, bf=0;
  /* сначала — схлопнуть удвоенные буквы («пряммой») */
  var col=w.replace(/(.)\1+/g,'$1'); if(VOC[col]){ FIX[w]=col; return col; }
  Object.keys(VOC).forEach(function(v){ if(Math.abs(v.length-w.length)>max||v.slice(0,3)!==w.slice(0,3)) return;   /* общее начало — иначе «поменять» станет «поднять» */ var d=lev(w,v,max); if(d<bd||d===bd&&VOC[v]>bf){ bd=d; best=v; bf=VOC[v]; } });
  FIX[w]=bd<=max?best:w; return FIX[w]; }
function fixText(q){ units(); return String(q).replace(/[A-Za-zА-Яа-яЁё0-9-]+/g,function(t){ var l=t.toLowerCase().replace(/ё/g,'е'); if(ABBR[l]) return ABBR[l]; if(/[A-Z]/.test(t)&&t.length<=3) return t; var f=fixWord(l); return f===l?t:f; }); }
/* ═══ поиск по смыслу (new/mm/smart.js): нормализация жаргона и опечаток, BM25, намерение, контекст страницы, порог уверенности ═══ */
/* флаг умного поиска M1 (по умолчанию ВЫКЛ.): window.MM_SMART=true, localStorage mm_smart=1 или ?mm_smart=1 в адресе.
   Выключен — прежний путь (поиск по словам, без «Подробнее», старшая модель выключена, DEEP=false) */
function smartOn(){ try{ return self.MM_SMART===true||localStorage.getItem('mm_smart')==='1'||/[?&]mm_smart=1(&|$)/.test(location.search); }catch(e){ return self.MM_SMART===true; } }
function sx(){ if(!smartOn()) return null; if(!SX&&window.MMSMART) SX=MMSMART.index(units()); return SX; }
function smart(q,o){ var X=sx(); if(!X) return null; try{ return MMSMART.decide(X,q,{where:o&&o.where||g(function(){return location.hash;})||''}); }catch(e){ return null; } }
var unitBy=function(id){ return units().filter(function(u){return u.id===id;})[0]; };
/* один уточняющий вопрос и 2–3 кнопки-темы вместо простыни наугад */
function clarify(sm,q,o){ var L=(sm&&sm.alts||[]).slice(0,3), dz=MMSMART.ctxDz(o&&o.where||g(function(){return location.hash;})||'');
  if(L.length<2){ var gen=dz?['dz:'+dz,'dz:'+dz+':err','dz:'+dz+':def']:['lib:where-start','site:prep','site:variant']; L=gen.map(unitBy).filter(Boolean); }
  return {t:'Уточни',d:'<p>'+(sm&&sm.alts&&sm.alts.length>=2?'Не уверен, что понял. Ты про что?':'О чём именно? Выбери тему — или назови объект: отрезок, плоскость, ДЗ №…')+'</p>',via:'clarify',conf:0.5,sources:[],
    actions:L.map(function(u){ return {label:u.title.replace(/^(Начерт|Инж\. графика) · /,'').slice(0,60),do:{t:'unit',id:u.id,unit:u.id,q:q}}; }),btnUnits:L.map(function(u){return u.id;})}; }
var OFFA={t:'Это не про курс',d:'<p>Я помогаю с начертательной геометрией, инженерной графикой и сайтом. Спроси о них — например, «как найти натуральную величину отрезка».</p>',via:'none',conf:1,sources:[],actions:[]};
var CHEATA={t:'Готовый ответ не скажу',d:'<p>Ответ своего варианта ты получишь сам — я поведу по шагам: открой вариант («вариант 12 дз 5») и жми «Подсказка».</p>',via:'none',conf:1,sources:[],actions:[{label:'Как открыть свой вариант',do:{t:'unit',id:'site:variant',unit:'site:variant'}}]};
/* коротко: 1–3 предложения; остальное — по кнопке «Подробнее» (полный ответ хранится здесь же, без нового поиска) */
var LONG=300, SHORTV={theory:1,term:1,lib:1,learned:1,method:1,construct:1,followup:1,site:1};
function brief(a,q){ if(!a||!a.d||!SHORTV[a.via]||!window.MMSMART||!smartOn()) return a; var I=intents(String(q||'').toLowerCase());
  if(I.more) return a; var txt=strip(a.d.replace(/<details[\s\S]*?<\/details>/g,' ')); if(txt.length<=LONG) return a;
  var full=Object.assign({},a,{actions:(a.actions||[]).filter(function(x){return !(x.do&&x.do.t==='ask'&&x.do.q==='подробнее');})}), k='m'+(++MOREN);
  MORE[k]=full; var ks=Object.keys(MORE); if(ks.length>40) delete MORE[ks[0]];
  var ans=/<p><b>Ответ:<\/b>[\s\S]*?<\/p>/.exec(a.d), first=/<p>([\s\S]*?)<\/p>/.exec(a.d), base=ans?strip(ans[0]):strip(first&&strip(first[1]).length>=40?first[1]:a.d);
  var d=ans?'<p><b>Ответ:</b> '+esc(MMSMART.brief(base.replace(/^Ответ:\s*/,''),220))+'</p>':'<p>'+(a.via==='term'?'<b>'+esc(a.t)+'.</b> ':'')+esc(MMSMART.brief(base.replace(new RegExp('^'+String(a.t||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\.\\s*'),''),240))+'</p>';
  var acts=full.actions.filter(function(x){return x.pri;}).slice(0,1).concat([{label:'Подробнее',do:{t:'more',k:k}}]).concat(full.actions.filter(function(x){return !x.pri&&!(x.do&&x.do.t==='quiz');}).slice(0,1));
  return Object.assign({},a,{d:d,actions:acts,full:k}); }
function ask(q,o){ return converse(q,o||{}); }
/* ═══ РАЗГОВОР (new/mm/talk.js, другие слова — new/mm/ways.js) ═══
   Реплика о самом ответе («объясни нормально», «проще», «а почему», «ты не ответил», мат) — про прошлый ответ, а не поиск по словам.
   Каждая следующая попытка — другим способом: проще → пример → по шагам → наводящий вопрос → «где теряется мысль». Способы кончились или
   прошлый ответ дала модель — null: вопрос с прошлым обменом уходит серверу (MM.deep); без сервера — всё здесь.
   Тот же ответ второй раз подряд не показывается никогда.
   Память — sessionStorage mm_ctx {unit, q, a — что студент видел последним, used — какими способами уже объясняли, hist — 4 хода, cloud,
   expect — наводящий вопрос, на который ждём ответ}. */
var FRESH=30*60e3, SAMEOK={cam:1,route:1,quiz:1,scene:1};
var live=function(){ var c=CTX(); return c&&Date.now()-c.t<FRESH?c:null; };
var plain=function(a){ return strip(String(a&&a.d||'').replace(/<details[\s\S]*?<\/details>/g,' ')); };
var WY=function(id){ return window.MMWAYS&&id?MMWAYS.of(id):null; }, para=function(t){ return '<p>'+esc(t)+'</p>'; };
/* старшая модель сейчас доступна: адрес сервера есть, сеть есть */
function canDeep(){ return deepOn()&&/^https?:/.test(API()||'')&&navigator.onLine!==false; }
function note(a,q){ if(!a) return a; var c=CTX()||{}, tx=plain(a).slice(0,700), h=(c.hist||[]).concat(tx?[{q:String(q).slice(0,300),a:tx}]:[]).slice(-4);
  var used=a.fresh?[]:(c.used||[]).slice(); (a.ways||[]).concat(a.way||[]).forEach(function(w){ if(used.indexOf(w)<0) used.push(w); });
  SS.set('mm_ctx',{unit:a.unit!==undefined?a.unit:c.unit||null,q:a.via==='talk'?c.q||q:q,t:Date.now(),params:a.params||(a.unit===c.unit?c.params:null)||null,a:tx,used:used,hist:h,cloud:a.via==='cloud'||a.cloud?1:0,expect:a.expect||null,step:a.step?1:0}); return a; }
/* страница с шагом задачи: опора для «почему так?» есть на сервере (stepOf) */
function pageStep(o){ if(/^((ng|ig)\d:\d{1,2}:\d{1,2}|task:(ig)?\d{1,3}:\d{1,2})$/.test(String(o&&o.where||''))) return true; var P=window.MMS?g(function(){ return MMS.page(); }):null; return !!(P&&(P.g!=null||P.step!=null)&&(P.dz&&P.v||P.tid)); }
var unitBtn=function(label,id){ return {label:label,do:{t:'unit',id:id,unit:id,q:label}}; }, AUTHOR={label:'Спросить автора',href:'#/ask'};
/* нет темы — один короткий вопрос с вариантами; второй раз подряд — другими словами */
function which(R,o,last){ var dz=/#\/(ng|ig)(\d)(?!\d)/.exec(String(o&&o.where||g(function(){return location.hash;})||'')), d=dz?dz[1]+dz[2]:'', n=(last&&last.used||[]).indexOf('which')>=0?1:0;
  var L=d&&unitBy('dz:'+d)?[['Суть этого задания','dz:'+d],['Частые ошибки','dz:'+d+':err'],['Вопросы защиты','dz:'+d+':def']]:n?[['Что такое эпюр','gl:Эпюр (комплексный чертёж)'],['След плоскости','gl:След плоскости'],['Сечение','gl:Сечение']]:[['С чего вообще начать','lib:where-start'],['Не понимаю эпюр','gl:Эпюр (комплексный чертёж)'],['Длина отрезка','geo:segment']];
  return {t:n?'Нужно одно слово':'Про что именно?',d:para((R&&R.angry?'Разберёмся спокойно. ':'')+(n?'Напиши, на чём застрял: термин («очерк», «след»), номер ДЗ или шаг. По одному слову уже найду, что объяснить.':'Назови тему или шаг — или выбери:')),via:'talk',way:n?'which2':'which',fresh:n?1:0,clarify:true,conf:0.9,sources:[],unit:null,
    actions:L.filter(function(x){return unitBy(x[1]);}).map(function(x){ return unitBtn(x[0],x[1]); }).concat(n?[AUTHOR]:[])}; }
var LEAD={angry:['Согласен, объяснил плохо. Скажу иначе.','Опять не помогло — зайду с другой стороны.','Понял, так не заходит. Попробую ещё иначе.','Принято: объяснение не сработало.'],
  simple:'Проще:',example:'На примере:',steps:'По шагам:',why:'Почему так:',ask:'Проверим, где застряло.',next:'Дальше — проверь, что мысль держится.',proof:'Проверил ещё раз.'};
/* другой способ сказать то же: null — этим способом про тему сказать нечего */
function render(way,u,last,R,o){ var acts=[], d='', G=GE(), X=WY(u.id)||{}, used=last.used||[], ex={}, act=R&&R.act;
  /* построение годится примером, только если оно про эту тему (по названию), а не про слово из определения */
  var dm=u.kind==='construct'?u.demo:G&&G.which(u.title)&&G.which(u.title).sc>=2?u.demo:null, gs=function(){ return u.steps&&u.steps.length?u.steps.map(function(s){ return strip(s.t); }):dm&&G?(G.build(dm,{})||{steps:[]}).steps.map(function(s){ return s.t; }):[]; };
  if(way==='simple'){ if(!X.s) return null; d=para(X.s); }
  else if(way==='example'){ if(X.e) d=para(X.e); else { var c=dm&&G&&G.build(dm,{}); if(!c) return null; d=para('Смотри на готовом построении «'+c.title+'»: '+(c.given||'')+'.')+para(c.answer.text); } if(dm&&G) acts=[stageAct(dm,last.params||{},'Показать в 3D и на эпюре')]; }
  else if(way==='steps'){ var S=gs(); if(S.length<2){ if(act!=='steps'||!X.s) return null; S=['Что это. '+X.s,X.e?'Как увидеть. '+X.e:'',X.w?'Зачем. '+X.w:''].filter(Boolean); if(S.length<2) return null; }
    d='<ol class="mm-steps">'+S.slice(0,7).map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ol>'; if(dm) acts=[stageAct(dm,last.params||{},'Пройти шаги в 3D')]; }
  else if(way==='why'){ if(X.w) d=para(X.w); else if(u.kind==='theory'&&u.html) d='<div class="mm-full">'+u.html+'</div>'; else return null; }
  else if(way==='more'){ if(u.kind==='theory'&&u.html) d='<div class="mm-full">'+u.html+'</div>'; else { var M=[['why',X.w],['example',X.e]].filter(function(m){ return m[1]&&used.indexOf(m[0])<0; }); if(!M.length) return null; d=M.map(function(m){ return para(m[1]); }).join(''); ex.ways=M.map(function(m){ return m[0]; }); } }
  else if(way==='short'){ var f=(String(u.short||'').match(/^.*?[.!?](?=\s|$)/)||[''])[0], lim=strip(last.a).length*0.8; if(!f||f.length>=lim) f=(String(X.s||'').match(/^.*?[.!?](?=\s|$)/)||[''])[0]; if(!f||f.length>=lim) return null; d=para(f); }
  else if(way==='ask'||way==='next'){ if(!X.q) return null; d=para(X.q)+'<details class="mm-ans"><summary>Показать ответ</summary>'+para(X.a)+'</details>'; ex.expect={q:X.q,a:X.a}; ex.ways=['ask','next']; }
  else if(way==='proof'){ var la=String(last.a||'').toLowerCase(), pf=[(String(u.short||'').match(/^.*?[.!?](?=\s|$)/)||[''])[0],X.s,X.w].filter(function(x){ return x&&la.indexOf(x.toLowerCase().slice(0,40))<0; })[0]; if(!pf) return null; d=para('По материалам курса так: '+pf)+para('Если у тебя выходит иначе, напиши, что именно не сходится, — найдём, где ошибка.'); }
  else if(way==='where'){ var tx=stemsOf(String(u.short||'')+' '+strip(u.html||'')), L=units().filter(function(v){ if(!/^gl:/.test(v.id)||v.id===u.id) return false; var t=stemsOf(v.title.replace(/\s*\([^()]*\)\s*$/,'')); return t.length&&t.every(function(w){ return tx.indexOf(w)>=0; }); }).slice(0,3);
    d=para('Давай найдём место, где теряется мысль. '+(L.length?'Какое слово здесь непонятно?':'Напиши фразу, на которой перестаёт быть понятно.')); acts=L.map(function(v){ return unitBtn(v.title.replace(/\s*\([^()]*\)\s*$/,''),v.id); }).concat([AUTHOR]); ex.clarify=true; }
  else if(way==='author'){ d=para('Разными словами я это уже объяснил, и не помогло — значит, нужен человек. Напиши автору, что именно не сходится: он ответит. Или начнём с самого простого ещё раз.'); acts=[AUTHOR]; ex.fresh=1; ex.clarify=true; }
  else return null;
  return Object.assign({t:u.title,d:d,via:'talk',way:way,conf:0.8,sources:srcOf(u),actions:acts,unit:u.id,params:last.params||null},ex); }
/* следующая попытка по лесенке; серверу (null) — если прошлый ответ его, нужен смысл самой реплики или местные способы кончились */
function other(act,R,last,o){ var T=TK(), D=!(o&&o.local)&&canDeep(), u=last&&last.unit&&unitBy(last.unit); if(!u||last.cloud&&D||act==='noans'&&D) return null;
  if(act==='noans') return miss(last,R)||other('other',R,last,o);
  var used=last.used||[], L=[], more1={example:1,why:1,more:1}[act]&&used.indexOf(act)>=0; if(more1&&D) return null;   /* ещё один пример — новый, от модели */
  T.ways(act,used).forEach(function(w){ if(w==='ask'&&act!=='next'&&used.indexOf('why')<0&&L.indexOf('why')<0) L.push('why'); L.push(w); }); ['where','author'].forEach(function(w){ if(used.indexOf(w)<0) L.push(w); });
  for(var i=0;i<L.length;i++){ if(L[i]==='author'&&D) return null; var a=render(L[i],u,last,R,o); if(a&&!T.same(plain(a),last.a||'')) {
    var n=used.length, ld=/^(where|author)$/.test(L[i])?'':R&&R.angry?LEAD.angry[Math.min(n,3)]:LEAD[L[i]]||''; if(more1&&!(R&&R.angry)) ld={example:'Второго примера под рукой нет — зайду иначе.',why:'Причину уже назвал — покажу с другой стороны.',more:'Подробнее уже рассказал — проверим, что держится.'}[act]; if(ld) a.d=para(ld)+a.d; return a; }
    if(!a&&L[i]==='why'&&act==='why'&&D) return null; }
  return null; }
/* «ты не ответил» без сервера: признать промах и дать темы рядом с исходным вопросом */
function nearBtns(q,not){ return search(q).filter(function(x){ return x.conf>=0.12&&x.u.id!==not&&x.u.kind!=='learned'; }).slice(0,3).map(function(x){ return unitBtn(x.u.title.replace(/^(Начерт|Инж\. графика) · /,'').slice(0,60),x.u.id); }); }
function miss(last,R){ var L=nearBtns(last.q||'',last.unit); if(!L.length||(last.used||[]).indexOf('noans')>=0) return null;
  return {t:'Промахнулся',d:para((R&&R.angry?'Да, ответил не на то. ':'Похоже, ответил не на то. ')+'Ты спрашивал: «'+String(last.q||'').slice(0,120)+'». Ближе всего вот это — выбери или скажи другими словами:'),via:'talk',way:'noans',clarify:true,conf:0.8,sources:[],unit:last.unit,actions:L}; }
/* ответ студента на наводящий вопрос: сам не оцениваю (ядро такое не сверяет) — показываю, с чем сверить */
var QST=/(^|\s)(что|как|где|куда|откуда|какой|какая|какие|какое|сколько|почему|зачем|покажи|открой|построй|найди|посчитай|объясни|расскажи)(?=\s|$)|\?/i;
function reply(q,R,last){ var E=last&&last.expect; if(!E) return null; var u=last.unit&&unitBy(last.unit), give=R.act==='dont_get'&&!R.subj.length;
  if(!give){ if(R.act&&R.act!=='why'||QST.test(q)&&!/^(потому|чтобы|так как)/i.test(q)) return null; var A=stemsOf(E.a+' '+E.q), W=stemsOf(q), hit=W.filter(function(w){ return A.indexOf(w)>=0; }).length;
    if(W.length>16||!(hit||/^(потому|наверн|думаю|кажется|чтобы|так как|да|нет|никак|никуда|обе|оба|одн|дв)/i.test(q.trim()))) return null; }
  return {t:u?u.title:'Сверим',d:para(give?'Ничего страшного, вот ответ:':'Сверь со своим:')+para(E.a)+(give?'':para('Совпало — идём дальше. Нет — напиши, в каком слове разошлось.')),via:'talk',way:'checked',conf:0.9,sources:u?srcOf(u):[],unit:last.unit,params:last.params||null,actions:[]}; }
function converse(q,o){ q=String(q||'').trim(); var T=TK(); if(!T){ var a0=ask0(q,o); return toAgent(q,o,a0)||brief(a0,q); }
  var R=T.read(q,{known:known}), last=live(), a=reply(q,R,last);
  /* «чёт мутно», «я поплыл» — реплика, только если это не команда и не вопрос, на который есть ответ */
  var s0=null; if(!a&&R.soft){ s0=ask0(q,o); if(s0&&((s0.conf||0)>=0.45||/^(cam|route|scene)$/.test(s0.via))||!last&&!pageStep(o)&&!R.bare) R.act=null; }
  if(a) track('talk',{act:'reply',way:a.way});
  else if(R.act&&!R.subj.length){
    if(R.act==='ack') a={t:'Отлично',d:para('Хорошо. Захочешь закрепить — проверю тебя парой вопросов.'),via:'talk',conf:0.9,sources:[],actions:[{label:'Проверь меня',do:{t:'quiz',id:last&&/^th:/.test(last.unit||'')?last.unit:randTheory()}}],unit:last?last.unit:null};
    else { if(last&&/^scene:/.test(last.unit||'')){ a=ask0(q,o); if(a&&T.same(plain(a),last.a||'')) a=null; }   /* объект чертежа: «а почему?» — про него */
      if(!a&&last) a=other(R.act,R,last,o); if(!a&&!(last&&last.unit)&&!pageStep(o)&&!(last&&last.a&&!/which/.test((last.used||[]).join())&&canDeep())) a=which(R,o,last); }
    track('talk',{act:R.act,way:a&&a.way||'',angry:R.angry?1:0});
    if(!a) return toAgent(q,o,null); }
  else { a=R.soft?s0:ask0(q,o); var b=a&&brief(a,q);
    /* «объясни эпюр проще», «приведи пример следа» — сразу нужным способом */
    var w0=a&&a.via==='term'&&a.unit&&{simpler:'simple',example:'example'}[R.act], a2=w0&&render(w0,unitBy(a.unit),{used:[]},R,o); if(a2){ a=a2; a.conf=Math.max(a.conf,0.8); b=a; }
    if(b&&last&&last.a&&!SAMEOK[a.via]&&T.same(plain(b),last.a)){ track('repeat',{unit:a.unit||''}); var a3=other('other',R,last,o); if(!a3) return toAgent(q,o,null)||(canDeep()?null:note(which(R,o,last),q)); a=a3; } }
  var ag=toAgent(q,o,a); if(ag) return ag;
  return note(brief(a,q),q); }
/* ── у чертежа: реплика о шаге на экране (вызывает new/luka.js) ──
   S={c — шаг плеера, b — его части {what, why, hint, nums, check}, hidden — шаг ещё закрыт («Решаю сам»), recent — прошлые обмены вкладки, shown — что из шага уже открыто,
   best — готовый ответ, который собираются показать: второй раз подряд он не показывается}.
   Прошлый ответ был про термин — разговор продолжает термин; иначе речь о шаге: мысль шага → сравнение → по действиям → почему → наводящий вопрос.
   «Решаю сам» — только мысль шага и вопрос: ни действий, ни чисел. → null (обычный путь) | {deep:1} — модели | {pick:id} — готовый ответ шага | ответ */
/* вопрос о самом шаге без предмета: «что делаем на этом шаге», «объясни шаг», «хз что делать», «зачем это» */
var STEPW=/^(шаг\S*|дела(ем|ть|ешь|ют|ется|л[аи]?)|сдела\S*|(по)?стро(им|ить|ят|ится|или|ил|или)|нарис\S*|происход\S*|чертеж\S*|рисун\S*|картин\S*|этап\S*|текущ\S*|данн(ый|ом)|находим|получ\S*|экран\S*|нужн\S*|задач\S*)$/;
function stepAsk(R){ var s=R.q, L=R.subj.filter(function(w){ return !STEPW.test(w); }); if(L.length) return null;
  if(/(зачем|почему|для чего|нахуя|нафига|нахрена|смысл)/.test(s)&&/(шаг|дела|стро|это|так|нужн)/.test(s)) return 'why';
  if(/(^|\s)что\s.{0,24}(дела|стро|происход|наход|нарис|получ)|что .{0,16}(шаг|чертеж|рисун|экран)|(объясн|поясн|разбер|расскаж|разжуй)\S*\s.{0,16}(шаг|чертеж|рисун)|не поня\S*.{0,12}шаг|суть шага|как (это )?(дела|сдела|постр|стро)/.test(s)) return 'what'; return null; }
function stepTalk(q,S){ var T=TK(), c=S&&S.c; if(!T||!c) return null; q=String(q||'').trim(); var R=T.read(q,{known:known}), solo=c.mode==='try'&&S.hidden!==false, rec=(S.recent||[]).slice(-1)[0], M=live();
  if(rec&&Date.now()-rec.t>FRESH) rec=null;
  var ra=rec?strip(rec.a):'', sa=stepAsk(R), s0=R.soft&&!(S.best)?ask0(q,{where:c.src}):null, talk=R.act&&!R.subj.length&&!(s0&&((s0.conf||0)>=0.45||/^(cam|route|scene)$/.test(s0.via)))||!!sa, again=S.best&&(ra&&T.same(strip(S.best.a).slice(0,240),ra)||solo&&/^(what|why|nums|show|about|check)$/.test(S.best.id));
  if(S.best&&!again) return null; if(!talk&&!again&&!(M&&M.expect)) return null;
  if(M&&M.step&&M.expect){ var rp=reply(q,R,M); if(rp){ rp.t=c.k?'Шаг '+c.k:'Условие'; rp.step=1; return note(rp,q); } }
  /* последним был ответ о термине или теории, а не о шаге */
  var mm=!sa&&M&&M.a&&!M.step&&(!rec||T.same(ra.replace(new RegExp('^'+String((unitBy(M.unit)||{}).title||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),''),M.a.slice(0,240))||M.t>=rec.t-1500&&M.t<=rec.t+1500);
  /* термин шага показали кнопкой или из словаря плеера — дальше говорим о нём */
  if(!mm&&!sa&&talk&&!again&&rec){ var gu=units().filter(function(v){ var t=v.title.replace(/\s*\([^()]*\)\s*$/,''); return /^gl:/.test(v.id)&&ra.toLowerCase().indexOf(t.toLowerCase()+'.')===0||ra.toLowerCase().indexOf(v.title.toLowerCase()+'.')===0; })[0]; if(gu){ note({unit:gu.id,d:esc(ra),via:'term',fresh:1},rec.q); mm=true; } }
  if(mm&&!again){ var ma=MM.ask(q,{where:c.src}); return ma||(talk?{deep:1}:null); }
  if(!talk&&!again) return null;
  if(S.agentA&&!again&&T.same(strip(S.agentA).slice(0,240),ra)) return {deep:1};   /* последним отвечал агент — реплика ему: он помнит свой ответ */
  var st=SS.get('mm_step',null), key=c.src+(solo?':s':''); if(!st||st.key!==key||Date.now()-st.t>FRESH) st={key:key,used:[]};
  if(R.act==='ack'&&!again) return solo?null:{pick:'next'}; if(R.act==='next'&&!sa&&!again) return {pick:'next'};
  if(sa==='what'&&!solo&&!again&&!R.angry&&st.used.indexOf('steps')<0&&(S.shown||[]).indexOf('explain')<0){ st.used.push('steps','why'); st.t=Date.now(); SS.set('mm_step',st); return {pick:'explain'}; }
  var b=S.b||{}, title=String(c.st&&c.st.t||''), cl0=function(h){ return strip(String(h||'').replace(/<br\s*\/?>/g,' ')); }, sent=function(t){ return (cl0(t).match(/[^.!?;]+(?:[.!?;]+(?=\s|$)|$)/g)||[]).map(function(x){return x.trim();}).filter(Boolean); };
  /* в «Решаю сам» — фразы без чисел и координат */
  var safe=function(L){ return solo?L.filter(function(x){ return !/\d+[.,]?\d*\s*(мм|°)|[=≈]\s*[−-]?\d|\([^()]*\d[^()]*;[^()]*\)/.test(x); }):L; };
  /* опорное слово шага: из названия, иначе из намёка, действия и «почему»; самые общие слова — последними */
  var GEN=/^(Проекция точки|Линия связи|Сечение|Точка|Прямая|Плоскость|Эпюр|Ось x|Цилиндр|Конус|Сфера|Пирамида|Призма|(Горизонтальная|Фронтальная|Профильная) плоскость)$/i, terms=[title,cl0(b.hint),cl0(b.what),cl0(b.why)].reduce(function(L,t){ return L.concat(t&&BR()&&BR().gloss?BR().gloss(t,3):[]); },[]).map(function(x){ return {t:x.t.replace(/\s*\([^()]*\)\s*$/,''),x:WY('gl:'+x.t)}; }).filter(function(x){ return x.x; });
  var term=terms.filter(function(x){ return !GEN.test(x.t); })[0]||terms[0];
  var idea=safe(sent(b.hint||(solo?'':sent(b.what)[0])||'')), sh=S.shown||[], used=st.used.slice(); if(!solo){ if(sh.indexOf('hint')>=0&&sh.indexOf('explain')<0&&b.hint) used.push('simple'); if(sh.indexOf('why')>=0||sh.indexOf('explain')>=0) used.push('why'); }
  var W={ simple:function(){ return idea.length?(solo?'':'<p>Сейчас одно действие: '+esc(title.replace(/\.+$/,''))+'.</p>')+para(idea.join(' ')):solo&&title?para('Мысль шага: '+title+'. Посмотри, что для этого уже есть на чертеже, — и пробуй.'):null; },
    example:function(){ return term&&term.x.e?para('Опора шага — «'+term.t+'». '+term.x.e):null; },
    steps:function(){ var L=solo?[]:sent(b.what); return L.length>1?'<ol class="mm-steps">'+L.slice(0,7).map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ol>':null; },
    why:function(){ var L=solo?[]:sent(b.why); return L.length?para(L.join(' ')):null; },
    check:function(){ return !solo&&b.check?para('Сверим так: '+cl0(b.check))+para('Что именно не сходится у тебя — напиши, найдём место.'):null; },
    short:function(){ var L=solo?idea:sent(b.what); return L.length?para(L[0]):null; },
    ask:function(){ return term?para(term.x.q)+'<details class="mm-ans"><summary>Показать ответ</summary>'+para(term.x.a)+'</details>':null; },
    where:function(){ return para('Давай найдём, где застряло: какое слово или линия на этом шаге непонятны? Напиши — например, «'+(term?term.t.toLowerCase():'линия связи')+'».'); } };
  var ORD={simple:['simple','example','steps','why','ask','where'],why:['why','simple','example','ask','where'],steps:['steps','simple','example','why','ask','where'],example:['example','simple','steps','ask','where'],short:['short','simple','ask','where'],more:['why','steps','example','ask','where'],wrong:['check','why','example','ask','where']};
  if(R.act==='noans'&&!again&&canDeep()) return {deep:1};
  var L=ORD[sa==='why'?'why':{why:'why',steps:'steps',example:'example',short:'short',more:'more',wrong:'wrong'}[talk?R.act:'']||'simple'], n=st.n||0;
  /* «почему» без записанного «почему» шага — это к модели: она видит шаг */
  if(talk&&(R.act==='why'||sa==='why')&&!solo&&(!W.why()||used.indexOf('why')>=0)&&canDeep()) return {deep:1};
  for(var i=0;i<L.length;i++){ if(used.indexOf(L[i])>=0) continue; if(L[i]==='where'&&canDeep()&&!solo) break; var d=W[L[i]](); if(!d||T.same(strip(d.replace(/<details[\s\S]*?<\/details>/g,' ')).slice(0,240),ra)||again&&T.same(d,S.best.a)) continue;
    var ld=L[i]==='where'?'':R.angry?LEAD.angry[Math.min(n,3)]:LEAD[{check:'proof'}[L[i]]||L[i]]||''; st.used.push(L[i]); st.n=n+1; st.t=Date.now(); SS.set('mm_step',st); track('talk',{act:R.act||'again',way:L[i],step:1,angry:R.angry?1:0});
    var a={t:c.k?'Шаг '+c.k:'Условие',d:(ld?para(ld):'')+d,via:'talk',way:L[i],conf:0.9,sources:[{kind:'step',label:'шаг '+c.k,step:c.gstep||c.k}],actions:[],unit:null,step:1};
    if(L[i]==='ask') a.expect={q:term.x.q,a:term.x.a}; if(L[i]==='steps'&&c.newCount) a.actions=[{label:'Показать на чертеже',do:{t:'pick',id:'show',label:'Покажи на чертеже'}}];
    note(Object.assign({fresh:1},a),q); return a; }
  /* всё сказано: дальше — модель (она видит шаг) или, без сети, человек; круг начинается заново */
  st.used=[]; st.n=0; st.t=Date.now(); SS.set('mm_step',st); if(canDeep()) return {deep:1};
  return note({t:c.k?'Шаг '+c.k:'Условие',d:para('Разными словами я этот шаг уже объяснил. Напиши автору, что именно не сходится, — он ответит.'+(solo?'':' Или открой шаг в 3D и посмотри, откуда берётся каждая линия.')),via:'talk',way:'author',fresh:1,conf:0.9,sources:[],actions:[AUTHOR],unit:null,step:1},q); }
/* ═══ T6 (AGENT_ASK, по умолчанию выкл.): вопрос по задаче — в шторку Мармелада (window.Marmelad.ask → /api/agent/turn) ═══
   Только когда: сервер включил вопросы (Marmelad.canAsk() — cfg.ask:1), студент на шаге задачи (Marmelad.here()), вызывающий умеет ждать ответ
   (o.remote — диалог MMD) и местный каскад не нашёл действия сайта (камера, переход, тренажёр, сцена, построение, сравнение — остаются здесь).
   Ответ — {via:'agent', remote(signal) → Promise<ответ>}: текст агента только как текст (esc), кнопки уточнения — темы базы (do.t 'agentq').
   Сервер не ответил — местный ответ (local), как раньше. Флаг выкл. — ничего не меняется. */
var AGQ={talk:1,theory:1,term:1,lib:1,learned:1,method:1,followup:1,suggest:1,clarify:1,none:1};
function agentOn(o){ var M=window.Marmelad; try{ return !!(o&&o.remote&&M&&typeof M.canAsk==='function'&&typeof M.here==='function'&&M.canAsk()&&M.here()); }catch(e){ return false; } }
function fromAgent(r){ var u=r&&r.ui, t=String(r&&r.text||u&&u.text||'').trim(); if(!t) return null;
  var acts=((u&&u.choices)||[]).slice(0,3).map(function(x){ return {label:String(x.label||'').slice(0,60),do:{t:'agentq',topic:String(x.topic||''),q:String(x.label||'')}}; });
  return {t:'Мармелад',d:'<p>'+esc(t)+'</p>',via:'agent',conf:1,sources:[{kind:'site',label:'Мармелад по шагу'}],actions:acts,ask:u&&u.ask||null,decision_id:r.decision_id||null,reply_id:r.reply_id||null,intent:r.intent||'',suggest:Array.isArray(r.suggest)?r.suggest.slice(0,3):null}; }
function agentTurn(x,local){ var M=window.Marmelad, p=M.here(); return Promise.resolve().then(function(){ return M.ask(p,x); }).then(function(r){ return fromAgent(r); },function(){ return null; }).then(function(a){
  /* ответ агента — тоже ход разговора; прежними словами второй раз подряд — тогда свой, другим способом */
  var T=TK(), l=live(), q=x.text||x.topic||''; if(!T) return a||local||null; if(a&&l&&l.a&&T.same(plain(a),l.a)&&(local||x.text)){ a=null; if(!local){ if(canDeep()) return {next:true}; local=which(T.read(q,{known:known}),{},l); } } if(a) note(Object.assign({},a,{unit:null,cloud:1,fresh:1}),q); else if(local) note(local,q); return a||local||null; }); }
function toAgent(q,o,a){ if(!agentOn(o)) return null; if(a&&!AGQ[a.via]) return null; q=String(q||'').trim(); if(q.length<2) return null;
  var local=a?brief(a,q):null, where=String(o.where||g(function(){return location.hash;})||'');
  return {t:'Мармелад',d:'',via:'agent',conf:1,sources:[],actions:[],local:local,remote:function(){ return agentTurn({text:q,where:/^#\//.test(where)?where:undefined},local); }}; }
function ask0(q,o){ o=o||{}; q=String(q||'').trim(); if(q.length<2) return null; q=cl(q); if(q.length<2) return null; var q0=q; q=fixText(q); var SM0, SM=function(){ if(SM0===undefined) SM0=smart(q0,o); return SM0; };
  /* смысл уверенно указал не на построение — сцена и построения не перехватывают («скольки проекциями задаётся точка» — теория) */
  var SMother=function(geoId){ var s=SM(); return !!(s&&s.decision==='answer'&&s.top&&!/^geo:/.test(s.top.id)&&s.top.id!==geoId&&!(s.intent&&s.intent.deictic)); };
  /* 0. камера: открыто 3D — повернуть; нет — открыть построение прошлой темы и повернуть там */
  var OR=window.MMS?g(function(){return MMS.parse(q);}):null, objQ=OR&&OR.type&&(OR.name||OR.ref||OR.step||/^(plane|trace|intersection|section|surface|nv)$/.test(OR.type));
  var cc=objQ?null:camCmd(q);
  if(cc&&cam3d(cc)) return {t:'Готово',d:'<p>'+esc(CAMSAY[cc]||'Поворачиваю.')+'</p>',via:'cam',conf:1,sources:[{kind:'site',label:'3D сайта'}],actions:[]};
  if(cc&&!GE().which(q)){ var lc=CTX(), lu=lc&&units().filter(function(u){return u.id===lc.unit;})[0]; if(lu&&lu.demo) return {t:lu.title,d:'<p>Открываю построение и '+esc((CAMSAY[cc]||'поворачиваю').toLowerCase())+'</p>',via:'cam',conf:0.9,sources:srcOf(lu),actions:[Object.assign(stageAct(lu.demo,lc.params||{},'Открыть в 3D'),{})],unit:lu.id,auto:{t:'stage',id:lu.demo,params:lc.params||{},cam:cc}}; } var raw=q.toLowerCase().replace(/ё/g,'е'), I=intents(raw), G=GE();
  /* продукт: тренажёр; платной подписки нет (07.12) */
  /* 03.12: проверка листа по фото убрана совсем (new/mm/pro.js — SHEETCHK не подключается) */
  if(/(тренаж|потренир|дай (мне )?задач|порешать|задачк\S* на|натаскай|подготовь меня к рк)/.test(raw)) return {t:'Тренажёр',d:'<p>Задачи ровно на твои слабые места: ядро сайта считает ответ, ошибёшься — разберу в 3D.</p>',via:'site',conf:1,sources:[{kind:'site',label:'задачи ядра сайта'}],actions:[{label:'🎯 Начать',do:{t:'train'},pri:true}],auto:{t:'train'}};
  if(/(^| )(pro|про версия|подписк|премиум|тариф|сколько стоит мармелад|купить)( |$)/.test(raw)) return {t:'Всё бесплатно',d:'<p>Платной подписки нет: Мармелад, тренажёр, разборы и 3D — бесплатно для всех.</p>',via:'site',conf:1,sources:[{kind:'site',label:'сайт'}],actions:[{label:'🎯 Тренажёр',do:{t:'train'},pri:true}]};
  /* модель знаний: «что мне повторить», «мои слабые места», «замер» */
  if(window.MASTERY&&/(замер|провер\S* (мо[её] )?пространств|тест (на )?чтени\S* эпюр|измер\S* (мой )?прогресс|насколько я вырос)/.test(raw)) return {t:'Замер: чтение эпюра',d:'<p>8 задач по картинкам эпюров — ответы посчитаны ядром сайта. Пройди сейчас и после подготовки: я покажу прирост.</p>',via:'site',conf:1,sources:[{kind:'site',label:'NachertBench'}],actions:[{label:'Начать замер',do:{t:'measure'},pri:true}],auto:{t:'measure'}};
  if(window.MASTERY&&/(что (мне )?повторить|слаб\S* мест|что я (не )?знаю|мо[йи] прогресс|план на сегодня|что подтянуть)/.test(raw)){ var rp=MASTERY.report();
    if(!rp) return {t:'Пока не знаю, что ты знаешь',d:'<p>Пройди пару уровней подготовки или «Проверь меня» — и я начну вести учёт по каждому навыку.</p>',via:'site',conf:1,sources:[{kind:'site',label:'модель знаний'}],actions:[{label:'Проверь меня',do:{t:'quiz',id:randTheory()}},{label:'Замер',do:{t:'measure'}}]};
    return {t:'Что подтянуть',d:'<p>Навыков в учёте: '+rp.n+', уверенно — '+rp.good+'. Слабее всего сейчас:</p><ol>'+rp.weak.map(function(w){return '<li>'+esc(w.label)+' — '+Math.round(w.p*100)+' %</li>';}).join('')+'</ol>'+(rp.tests.length?'<p>Замеров: '+rp.tests.length+', последний — '+rp.tests[rp.tests.length-1].score+' из '+rp.tests[rp.tests.length-1].n+'.</p>':''),
      via:'site',conf:1,sources:[{kind:'site',label:'модель знаний (BKT, этот браузер)'}],actions:rp.weak.filter(function(w){return w.href;}).slice(0,2).map(function(w){return {label:w.label.slice(0,40),href:w.href};}).concat([{label:'Проверь меня',do:{t:'quiz',id:randTheory()}}])}; }
  /* 1. действие сайта */
  var r=routeAnswer(q,I); if(r){ track('route',{q:q.slice(0,80)}); return r; }
  if(/^\d+$/.test(q)) return null;
  /* 1а. объект на чертеже/в 3D этой страницы: «что за плоскость на этом шаге», «покажи плоскость Σ», «где линия пересечения» */
  if(objQ||OR&&OR.type&&(I.show||I.d3||I.define||I.why)){ var oa=objAnswer(OR,I,q,o); if(oa){ remember(oa,q); track('scene',{type:OR.type,via:oa.via}); return oa; }
    /* «эта плоскость», «на шаге 3» — а чертежа задачи на странице нет: честно сказать и предложить пример того же типа */
    if((OR.ref||OR.step)&&window.MMS&&!(MMS.page().objects||[]).length&&!/^(point)$/.test(OR.type)&&!(SMother()&&!/(покаж|показ|3d|3д)/.test(raw))){ var tc0=typeConstruct(OR,q,{},I);
      if(tc0) return {t:'Не вижу чертежа задачи',d:'<p>На этой странице нет разбора с шагами — не знаю, '+(OR.type==='plane'?'о какой плоскости':'о каком объекте')+' речь. Открой свой вариант («вариант 12 дз 5») и спроси у чертежа — покажу именно её. Или посмотри на примере.</p>',
        via:'scene',conf:0.9,sources:[{kind:'site',label:'контекст страницы'}],actions:[stageAct(tc0.id,{},'Показать на примере в 3D',tc0.step==='last'?null:tc0.step)],unit:'geo:'+tc0.id,objType:OR.type}; } }
  /* 2. построение по данным */
  if(G){ var P=G.parse(q), w=G.which(q), pts=Object.keys(P).filter(function(k){return /^[A-Z]$/.test(k);});
    var named=/(^|[^A-Za-z])[A-Z]{2,3}([^A-Za-z]|$)/.test(q)&&!/(^|\s)(что такое|что значит)/.test(raw);   /* «отрезок AB», «плоскость ABC» — про построение */
    var noData=!pts.length&&P.phi==null&&!named&&!/(покаж|показ|нарису|построй|изобраз|начерти|3d|3д)/.test(raw);
    if(w&&noData&&SM()&&SM().decision==='answer'&&SM().top&&/^geo:/.test(SM().top.id)&&SM().top.id!=='geo:'+w.id) w={id:SM().top.id.slice(4),sc:w.sc};
    if(w&&noData&&(SMother('geo:'+w.id)||SM()&&SM().decision!=='answer'&&!(I.calc||I.how)&&w.sc<3)) w=null;
    if(w&&(pts.length||P.phi!=null||(I.show||I.d3)&&w.sc>=1||(I.calc||I.how||I.example||named)&&w.sc>=2)){ var a=constructAnswer(w.id,P,I,q); if(a){ a.params=P; remember(a,q); track('construct',{id:w.id,data:pts.length}); return a; } }
    /* тип построения — по объекту вопроса; «точка» — только когда спросили про точку (раньше «покажи плоскость» без букв давало точку) */
    if(!w&&pts.length&&(I.show||I.d3||I.calc)){ var tc=OR&&OR.type?typeConstruct(OR,q,P,I):null, id=tc?tc.id:pts.length>=5?'linePlane':pts.length===4?'twoLines':pts.length===3?'plane':pts.length===2?'segment':OR&&OR.type==='point'||!OR?'point':null, a2=id&&constructAnswer(id,P,I,q,tc&&tc.step); if(a2){ a2.params=P; if(OR&&OR.type) a2.objType=OR.type; remember(a2,q); return a2; } }
    /* «покажи плоскость», «покажи след плоскости на π₁», «натуральная величина треугольника в 3D» — объекта на странице нет: построение ядра того же типа */
    /* только явная просьба показать («покажи», «построй», «в 3D»): «что такое сечение на чертеже», «как задают плоскость» — к карте знаний */
    var showV=/(покаж|показ|нарису|построй|постро|изобраз|начерти|подсвет|3d|3д)/.test(raw)&&!(I.define&&!/(покаж|3d|3д)/.test(raw))&&!(I.how&&!/(покаж|3d|3д)/.test(raw));
    /* у 3D детали ИГ построения начерта не к месту — пусть ответит карта знаний (разрезы, сечения ИГ) */
    if(OR&&OR.type&&!(window.MMS&&MMS.where3d()==='ig3d')&&!(!showV&&SMother())&&(showV||OR.type==='nv'&&(I.how||I.calc)&&!I.define||OR.projecting&&OR.type==='plane'&&(I.why||I.define))&&!(w&&w.sc>=2&&!OR.projecting)){ var tc2=typeConstruct(OR,q,P,I), a3=tc2&&constructAnswer(tc2.id,P,I,q,tc2.step); if(a3){ a3.params=P; a3.objType=OR.type; if(OR.type==='plane'&&tc2.id==='plane'&&a3.auto) a3.auto.show='pl:ABC'; remember(a3,q); track('construct',{id:tc2.id,by:'type'}); return a3; } } }
  /* 3. сравнение */
  if(I.compare){ var c=compare(raw); if(c) return c; }
  /* 4. методичка задания: «как решать дз 4», «ошибки дз 5» */
  var dz=dzAnswer(raw,I); if(dz){ remember(dz,q); return dz; }
  /* 5. продолжение разговора: реплика без своего предмета («а почему?», «покажи в 3D», «подробнее») — про прошлую тему */
  var S=search(q), top=S[0], last=CTX(), cw=content(q);
  if(I.check&&!cw.length) return quiz(last&&/^th:/.test(last.unit)?last.unit:randTheory());
  if(last&&/^scene:/.test(last.unit)&&Date.now()-last.t<30*60e3&&!cw.length&&Object.keys(I).length&&window.MMS){ var PS=MMS.page(), lo=(PS.objects||[]).filter(function(x){return 'scene:'+x.id===last.unit;})[0];
    if(lo){ var fo=objAnswer({type:lo.type==='line'&&(lo.kind==='section'||lo.kind==='intersection')?lo.kind:lo.type,name:lo.name,why:!!I.why,projecting:!!I.why},Object.assign({},I),q,o,{objects:[lo],step:PS.step,task:PS.task}); if(fo){ fo.via='followup'; fo.conf=0.8; if(I.d3||I.show) fo.auto={t:'scene',id:lo.id}; return fo; } } }
  if(last&&Date.now()-last.t<30*60e3&&!cw.length&&Object.keys(I).length){ var lu=units().filter(function(u){return u.id===last.unit;})[0];
    if(lu){ if((I.d3||I.show)&&lu.demo) return {t:lu.title,d:'<p>Открываю построение — листай шаги, крути пространство пальцем, ползунок «Раскрыть» превращает 3D в эпюр.</p>',via:'followup',conf:0.8,sources:srcOf(lu),actions:[stageAct(lu.demo,last.params||{},'Открыть в 3D и на эпюре')],unit:lu.id,auto:{t:'stage',id:lu.demo,params:last.params||{}}};
      if(I.check) return quiz(lu.kind==='theory'?lu.id:randTheory());
      var fa=unitAnswer(lu,Object.assign({more:1},I),last.q); fa.conf=0.7; fa.via='followup'; return fa; } }
  /* 6. карта знаний — поиск по смыслу и порог уверенности: уверен — ответ; не уверен — один уточняющий вопрос; не по курсу — честно */
  var sm=SM();
  if(sm){ if(sm.intent&&sm.intent.cheat){ track('cheat',{}); return CHEATA; }
    /* «проверь меня», «погоняй по теории» — вопрос на самопроверку по теме (или случайной теории) */
    if(I.check&&!(sm.decision==='answer'&&sm.top&&sm.top.kind!=='theory')) return quiz(sm.top&&sm.top.kind==='theory'?sm.top.id:randTheory());
    if(sm.decision==='answer'&&sm.top){ var C=[sm.top].concat((sm.alts||[]).slice(1).filter(function(x){return x.kind!=='learned';})), ans=null;
      for(var ci=0;ci<C.length&&!ans;ci++){ var u=C[ci]; ans=unitAnswer(u,I,q); if(!ans) continue;
        /* выученное (ответы модели) — через фильтр честности ядра: числа и подписи без опоры не пройдут; не прошло — следующая тема */
        if(u.kind==='learned'&&BR()&&BR().vet){ var v=BR().vet({a:ans.d,sources:ans.sources}); if(!v.ok){ ans=null; continue; } ans.verdict=v.verdict; } }
      if(!ans) return null; ans.conf=Math.max(0.6,sm.conf||0);
      remember(ans,q); track('answer',{unit:ans.unit,conf:Math.round(ans.conf*100)}); return ans; }
    if(sm.decision==='clarify'){ track('suggest',{q:q.slice(0,80)}); return clarify(sm,q,o); }
    if(sm.intent&&sm.intent.off){ track('off',{}); return OFFA; }
    track('miss',{q:q.slice(0,80)}); return null; }
  /* флаг выключен (или нет smart.js) — прежний путь без изменений */
  if(top&&top.conf>=0.3){ var u0=top.u, ans0=unitAnswer(u0,I,q); ans0.conf=top.conf;
    if((u0.kind==='lib'||u0.kind==='learned')&&BR()&&BR().vet){ var v0=BR().vet({a:ans0.d,sources:ans0.sources}); if(!v0.ok) return null; ans0.verdict=v0.verdict; }
    if(top.conf<0.45&&S[1]) ans0.alts=S.slice(1,3).filter(function(x){return x.conf>=0.25;}).map(function(x){return {label:x.u.title,do:{t:'ask',q:x.u.title}};});
    remember(ans0,q); track('answer',{unit:u0.id,conf:Math.round(top.conf*100)}); return ans0; }
  var near=S.filter(function(x){return x.conf>=0.2;}).slice(0,3);
  if(near.length&&cw.length) { track('suggest',{q:q.slice(0,80)}); return {t:'Ты про это?',d:'<p>Не уверен, что понял. Выбери тему — или спрошу старшую модель.</p>',via:'suggest',conf:near[0].conf,sources:[],
    actions:near.map(function(x){return {label:x.u.title,do:{t:'ask',q:x.u.title}};}).concat(deepOn()?[{label:'Спросить старшую модель',do:{t:'deep',q:q}}]:[])}; }
  track('miss',{q:q.slice(0,80)}); return null; }

/* ═══ старшая модель: /api/mm/ask (Yandex AI Studio; ProxyAPI — запасной) → фильтр честности ядра → запоминаем ═══ */
/* согласие на модель — одно на сайт (ask-once.js): без нажатия «Согласен» вопрос отсюда никуда не уходит; отказался — не предлагаем */
function refused(){ return !!(window.AskOnce&&AskOnce.state()==='no'); }
/* контекст для модели: 4 ближайших знания карты (текст до 700 знаков) — сервер добавляет своё из server/lib/mm/kb.json */
function context(q){ var sm=smart(q,{}), seen={}, L=(sm&&sm.alts||[]).map(function(u){return {u:u};}).concat(search(q)).filter(function(x){ if(seen[x.u.id]) return false; seen[x.u.id]=1; return true; });
  return L.slice(0,4).map(function(x){return {id:x.u.id,title:x.u.title,text:(x.u.short+' '+strip(x.u.html||'')).slice(0,700)};}); }
/* поток ответа (text/event-stream): event: delta {t} — сверенные фразы по мере генерации; event: done {…} — итог как у JSON-ответа.
   Сервер без потока (старый JSON) тоже понимается. */
function readSSE(r,onDelta){ var rd=r.body.getReader(), dec=new TextDecoder(), buf='', txt='', done=null;
  var ev=function(chunk){ var e='message', d=''; chunk.split('\n').forEach(function(l){ if(l.indexOf('event:')===0) e=l.slice(6).trim(); else if(l.indexOf('data:')===0) d+=l.slice(5).trim(); }); if(!d) return; var j=null; try{ j=JSON.parse(d); }catch(_){ return; }
    if(e==='delta'&&j.t){ txt+=j.t; if(onDelta) try{ onDelta(txt); }catch(_){} } else if(e==='done') done=j; else if(e==='error') done={error:j.error||'Ошибка',status:j.status||502}; };
  var pump=function(){ return rd.read().then(function(x){ if(x.value){ buf+=dec.decode(x.value,{stream:true}); var i; while((i=buf.indexOf('\n\n'))>=0){ ev(buf.slice(0,i)); buf=buf.slice(i+2); } }
    if(x.done){ if(buf.trim()) ev(buf); return done||(txt?{answer:txt,verdict:'partial',sources:[]}:{error:'Ответ оборвался.'}); } return pump(); }); };
  return pump(); }
/* действия старшей модели: только над объектами из списка страницы (нет такого id — действие отбрасывается) */
var ACT_DO={highlight:1,view:1,focus:1,step:1,tour:1,unfold:1};
function checkActs(L,P){ var ids={}; ((P&&P.objects)||[]).forEach(function(o){ ids[o.id]=o; });
  return (Array.isArray(L)?L:[]).filter(function(x){ if(!x||!ACT_DO[x.do]) return false;
    if(x.do==='highlight'||x.do==='focus') return !!ids[x.target]; if(x.do==='view') return x.target?!!ids[x.target]:/^(top|front|left|home|edge)$/.test(x.view||'');
    if(x.do==='step') return +x.k>=0&&(!P||P.n==null||+x.k<=P.n); return true; }).slice(0,4); }
var DEEP_MS=25000;
/* ответ модели — тоже ход разговора: тема прежняя, если это продолжение; способ, которым объяснила, — в used */
function noteCloud(q,j,a){ var c=live(), fu=j.fu&&c; if(!TK()) return a; a.cloud=1; note(Object.assign({},a,{unit:fu?c.unit:a.unit,via:'cloud',way:j.way||null}),fu?c.q:q); return a; }
/* 08.12, решение владельца: вопросы за границу не уходят. 13.12: старшая модель — Yandex AI Studio (РФ), как у Мармелада: снова включена.
   Только вместе с умным поиском (флаг mm_smart, по умолчанию выкл.); выключен — ответ «не нашёл» сразу */
var DEEP=true, PREVX=null;   /* 14.12, решение владельца: старшая модель (Яндекс через рантайм Мармелада, сервер MM_YA=on) — вкл. и без умного поиска */
function deepOn(){ return (DEEP||smartOn())&&!refused(); }
function noDeep(q){ return {t:'Не нашёл в материалах',d:'<p>В разборах и теории сайта ответа на этот вопрос нет. Спроси иначе — например, назови задачу или шаг, — или передай вопрос автору: он ответит.</p>',via:'none',sources:[],actions:[{label:'Спросить автора',href:'#/ask',pri:true}]}; }
/* сервер не ответил или честно сказал «не знаю»: реплику об ответе закрываем своими словами (лесенка), вопрос — ближайшими темами и подсказкой шага;
   один и тот же отказ два раза подряд не показываем */
var MISSD=['Точной опоры не нашёл — гадать не буду.','И на это точного ответа у меня нет: опоры в материалах курса не нашлось. Назови объект или шаг — «след плоскости», «ДЗ 3, шаг 4» — так найду быстрее.'];
function softMiss(q,a,nr){ var T=TK(); if(!a||a.aborted||a.via!=='none'&&!a.miss||!T) return a; var R=T.read(q,{known:known}), last=live(), talk=R.act&&!R.subj.length;
  if(talk&&R.act!=='ack'&&last&&last.unit){ var l=other(R.act,R,last,{local:true}); if(l) return note(l,q); }
  var c=CTX()||{}, n=c.miss||0, near=(nr&&nr.length?nr.map(function(u){ return unitBy(u.id); }).filter(Boolean).map(function(u){ return unitBtn(u.title.replace(/^(Начерт|Инж\. графика) · /,'').slice(0,60),u.id); }):talk?[]:nearBtns(q,null)).slice(0,3);
  if(a.miss) a.d=para(MISSD[n%2])+(near.length?para('Рядом по теме:'):''); else if(a.d===c.missd) a.d=para('Всё ещё не получается. Пока спроси о термине или шаге — на это отвечу и без сервера.');
  var PG=window.MMS&&g(function(){ return MMS.page(); }), st=PG&&PG.step>=1&&window.LUKA&&g(function(){ return LUKA.here(); })?(function(h){ var l=(h?'Подсказка к шагу ':'Объясни шаг ')+PG.step; return [{label:l,do:{t:'pick',id:h?'hint':'explain',label:l}}]; })(g(function(){ return LUKA.chips().some(function(x){ return x.id==='hint'; }); })):[];
  a.actions=st.concat(near).concat(a.actions||[]).slice(0,5); c.miss=n+1; c.missd=a.d; c.t=c.t||Date.now(); SS.set('mm_ctx',c); return a; }
function deep(q,o){ var nr=null, go=function(){ return deep0(q,o,function(j){ nr=j&&j.near; }).then(function(a){ return softMiss(q,a,nr); }); };
  var a=API(); if(!deepOn()||!a||!/^https?:/.test(a)) return go();
  if(!window.AskOnce) return Promise.resolve(softMiss(q,noDeep(q),null));
  return AskOnce.ensure(q).then(function(v){ return v==='yes'?go():softMiss(q,noDeep(q),null); }); }
function deep0(q,o,onJ){ o=o||{}; if(!deepOn()) return Promise.resolve(noDeep(q)); var a=API(); if(!a||!/^https?:/.test(a)) return Promise.resolve({t:'Не знаю точно',d:'<p>Старшая модель недоступна (нет связи с сервером). Спроси иначе или передай вопрос владельцу.</p>',via:'none',actions:[{label:'Спросить владельца',href:'#/ask'}],sources:[]});
  var PG=window.MMS?g(function(){return MMS.page();}):null, brief=PG&&window.MMS?g(function(){return MMS.brief(PG);}):null;
  var body={about:'free',q:String(q).slice(0,400),where:o.where||String(location.hash||'#/').slice(0,48),ctx:context(q),last:(CTX()||{}).unit||null,consent:true,stream:true,page:brief||undefined};
  /* 15.12: прошлый обмен со старшей моделью (15 мин) — «не понял», «а пример?» продолжают ту же тему */
  /* прошлый обмен — и местный ответ тоже: «не понял» после определения из словаря продолжает его */
  var TC=live(), THQ=TC&&TC.hist||[]; if(THQ.length){ body.hist=THQ.slice(-4); body.prev={q:TC.q||THQ[THQ.length-1].q,a:THQ[THQ.length-1].a}; if(TC.used&&TC.used.length) body.used=TC.used.slice(0,8); }
  else if(PREVX&&Date.now()-PREVX.t<9e5) body.prev={q:PREVX.q,a:PREVX.a};
  /* вошедший студент — с токеном: сервер считает дневной лимит */
  var hd={'content-type':'application/json',accept:'text/event-stream, application/json'}; try{ var tk=localStorage.getItem('lk_tok'); try{ tk=JSON.parse(tk)||tk; }catch(_){} if(tk&&/^[A-Za-z0-9_-]{20,64}$/.test(tk)) hd.authorization='Bearer '+tk; }catch(e){}
  /* отмена: новый вопрос (o.signal) или таймаут — ожидание не виснет */
  var ctl=typeof AbortController==='function'?new AbortController():null, outer=o.signal, late=false;
  if(ctl&&outer){ if(outer.aborted) ctl.abort(); else outer.addEventListener('abort',function(){ ctl.abort(); }); }
  var lim=o.timeout||self.MM_DEEP_MS||DEEP_MS, tm=setTimeout(function(){ late=true; if(ctl) ctl.abort(); },lim);
  return fetch(a+'/api/marmelad',{method:'POST',headers:hd,body:JSON.stringify(body),credentials:'omit',signal:ctl?ctl.signal:undefined}).then(function(r){ var ct=String(r.headers&&r.headers.get&&r.headers.get('content-type')||'');
      if(/event-stream/.test(ct)&&r.body&&r.body.getReader) return readSSE(r,o.onDelta).then(function(j){ return {ok:r.ok&&!j.error,status:j.error?(j.status||502):r.status,j:j}; });
      return r.json().then(function(j){ return {ok:r.ok,status:r.status,j:j}; }); }).then(function(x){ clearTimeout(tm); var j=x.j||{}; if(onJ) onJ(j);
    if(x.status===402||j.pro) return {t:'На сегодня ответов много',d:'<p>Подробные ответы модели на сегодня закончились — завтра снова. Разборы, тренажёр и 3D работают как обычно.</p>',via:'none',sources:[],actions:[{label:'🎯 Тренажёр',do:{t:'train'},pri:true},{label:'Спросить владельца',href:'#/ask'}]};
    if(!x.ok) return {t:'Не получилось спросить',d:'<p>'+esc(j.error||'Сервер не ответил.')+'</p>',via:'none',sources:[],actions:[{label:'Спросить ещё раз',do:{t:'deep',q:q}},{label:'Спросить владельца',href:'#/ask'}]};
    if(j.verdict==='unknown'||!j.answer) return {t:'Не знаю точно',d:'<p>Опоры в ядре не нашлось — не буду гадать. Передать вопрос владельцу?</p>',via:'cloud',miss:1,sources:[],actions:[{label:'Спросить владельца',href:'#/ask'}],id:j.id};
    PREVX={q:j.fu&&PREVX?PREVX.q:String(q).slice(0,300),a:String(j.answer).slice(0,700),t:Date.now()};
    var u=j.topic&&units().filter(function(x){return x.id===j.topic;})[0], acts=[];
    var demo=j.demo&&GE()&&GE()._B[j.demo]?j.demo:(u&&u.demo); if(demo) acts.push(stageAct(demo,GE()?GE().parse(q):{}));
    /* действия в 3D — ещё раз по списку объектов страницы (сервер уже проверил) */
    var ma=checkActs(j.actions,PG); if(ma.length) acts.unshift({label:'Показать в 3D',do:{t:'model',list:ma},pri:true});
    /* выучить здесь: ответ сверен ядром — в следующий раз без модели; тема — в маршрутизатор */
    if(!j.fu&&!j.step&&(j.verdict==='verified'||j.verdict==='general')){ var L=LS.get('mm_learned',[]); L.push({id:'loc'+Date.now().toString(36),q:String(q).slice(0,200),a:j.answer,demo:demo||null,local:1,t:Date.now()}); LS.set('mm_learned',L.slice(-200));
      if(j.topic){ var A=LS.get('mm_alias',[]); A.push({q:String(q).slice(0,200),to:j.topic}); LS.set('mm_alias',A.slice(-400)); } U=null; }
    track('cloud',{verdict:j.verdict,cached:!!j.cached,acts:ma.length});
    return noteCloud(q,j,{t:'Ответ',d:'<p>'+esc(j.answer).replace(/\n+/g,'</p><p>')+'</p>',via:j.cached?'learned':'cloud',verdict:j.verdict,id:j.id,
      sources:(j.sources||[]).map(function(s){return {kind:'kb',label:s};}).concat([{kind:'model',label:j.cached?'выучено (сверено ядром)':'старшая модель, сверено ядром'}]),actions:acts,unit:j.topic||null,auto:ma.length?{t:'model',list:ma}:undefined}); })
    .catch(function(e){ clearTimeout(tm); if(outer&&outer.aborted) return {t:'',d:'',via:'none',aborted:true,sources:[],actions:[]};
      if(late) return {t:'Старшая модель не успела',d:'<p>Ответа нет '+Math.max(1,Math.round(lim/1000))+' с — я перестал ждать. Спроси короче или иначе: многое отвечу сам, без модели.</p>',via:'none',timeout:true,sources:[],actions:[{label:'Спросить ещё раз',do:{t:'deep',q:q}},{label:'Спросить владельца',href:'#/ask'}]};
      return {t:'Нет связи',d:'<p>Не дозвался сервера. Спроси иначе — многое отвечу без сети.</p>',via:'none',sources:[],actions:[{label:'Спросить ещё раз',do:{t:'deep',q:q}}]}; }); }
function rate(id,good){ var a=API(); if(!a||!id) return; try{ fetch(a+'/api/marmelad/rate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({about:'free',id:id,good:!!good}),credentials:'omit',keepalive:true}).catch(function(){}); }catch(e){} }

/* ── выполнить действие кнопки ответа ── */
/* шаг задачи: сцена построения, 3D разбора или сам чертёж (номер шага — в пределах пункта задачи) */
function goStep(k){ k=+k; if(!(k>=0)) return false; var G3=function(f){try{return f();}catch(e){return false;}};
  if(window.STAGE&&G3(function(){return STAGE.state();})){ STAGE.go(Math.max(1,k)); return true; }
  if(window.TASK3D&&G3(function(){return TASK3D.isOpen();})){ TASK3D.step(k); return true; }
  var api=window.MMS&&MMS.player(), c=api&&G3(function(){return api.ctx();}); if(c){ api.goGlobal(null,(c.gstep!=null?c.gstep-c.k:0)+k); return true; } return false; }
function runAct(x){ if(!x) return; var M=window.MMS;
  if((x.do==='highlight'||x.do==='focus')&&M) M.show(x.target,{});
  else if(x.do==='view'){ if(x.target&&M) M.show(x.target,{edge:true}); else cam3d(x.view==='edge'?'home':x.view||'home'); }
  else if(x.do==='step') goStep(x.k); else if(x.do==='tour') cam3d('orbit'); else if(x.do==='unfold') cam3d('unfold'); }
function run(d,cb){ if(!d) return; if(d.t==='scene'&&window.MMS){ MMS.show(d.id,{edge:!!d.edge}); return; }
  if(d.t==='model'){ (d.list||[]).forEach(function(x,i){ setTimeout(function(){ runAct(x); },i*650); }); return; }
  if(d.t==='step'){ goStep(d.k); return; }
  if(d.t==='pick'){ if(window.LUKA&&LUKA.pick) LUKA.pick(d.id,d.label); return; }
  if(d.t==='stage'&&window.STAGE){ STAGE.open(d.id,d.params||{},{step:d.step}); if(d.show) setTimeout(function(){ try{ STAGE.show(d.show,{edge:!!d.edge}); }catch(e){} },40); if(d.cam) setTimeout(function(){ STAGE.cmd(d.cam); },300); }
  else if(d.t==='go'){ SS.set('mm_go',{h:String(d.href||'').replace(/^.*#/,'#'),step:d.step||null,o3d:!!d.o3d,nar:!!d.nar,t:Date.now()}); location.hash=String(d.href||'').replace(/^.*#/,'#'); }
  else if(d.t==='ask'&&cb) cb(ask(d.q)||null,d.q);
  else if(d.t==='agentq'&&cb&&window.Marmelad&&Marmelad.here&&Marmelad.here()) agentTurn({topic:d.topic}).then(function(a){ if(a) cb(a,d.q); });
  else if(d.t==='more'&&cb){ var mf=MORE[d.k]; cb(mf||ask('подробнее')||null,'подробнее'); }
  else if(d.t==='unit'&&cb){ var uu=unitBy(d.id); if(uu){ var ua=unitAnswer(uu,intents(String(d.q||'').toLowerCase()),d.q||uu.title); if(ua){ remember(ua,uu.title); cb(brief(ua,d.q),uu.title); } } }
  else if(d.t==='quiz'&&cb) cb(quiz(d.id),'проверь меня');
  else if(d.t==='grade'){ var p=window.MASTERY?MASTERY.observe(d.id,!!d.ok,{label:d.label,href:null}):null; if(cb){ var nx=quiz(randTheory(d.id)); nx.d='<p class="mm-ok">'+(d.ok?'Отлично':'Запомнил — вернусь к этому')+(p!=null?' · владение темой '+Math.round(p*100)+' %':'')+'.</p>'+nx.d; cb(nx,'проверь меня'); } }
  else if(d.t==='measure'&&window.MASTERY) MASTERY.test();

  else if(d.t==='train'&&window.TRAINER) TRAINER.open();
  else if(d.t==='deep'&&cb){ if(cb.dlg) cb.dlg.ask(d.q,{deep:true,replace:true}); else deep(d.q).then(function(a){ if(!a.aborted) cb(a,d.q); }); } }
/* разметка ответа для облачка: текст, кнопки (data-mm — индекс действия), источники, «как сверено» */
/* ссылка из ответа — только своя (#…, /…, ../…) или https:; иначе '#' */
function safeHref(h){ h=String(h==null?'':h).trim(); return /^(#|\/(?!\/)|\.\.?\/|https:\/\/)/.test(h)?h:'#'; }
function html(a){ if(!a) return ''; return (a.d||'')+((a.actions||[]).concat(a.alts||[]).length?'<div class="mm-act mm-do">'+(a.actions||[]).concat(a.alts||[]).map(function(x,i){ return x.href&&!x.do?'<a href="'+esc(safeHref(x.href))+'"'+(x.pri?' class="pri"':'')+'>'+esc(x.label)+'</a>':'<button type="button" data-mm="'+i+'"'+(x.hover?' data-hover="'+esc(x.hover)+'"':'')+(x.pri?' class="pri"':'')+'>'+esc(x.label)+'</button>'; }).join('')+'</div>':'')+
  (a.id&&(a.via==='cloud'||a.via==='learned')?'<span class="mm-rate">Помог ответ? <button type="button" data-r="1" aria-label="Помог">👍</button><button type="button" data-r="0" aria-label="Не помог">👎</button></span>':'')+
  '<span class="mm-via">'+esc(({route:'действие сайта',construct:'точный расчёт ядра',theory:'теория курса',term:'словарь',method:'методика ДЗ',lib:'заготовка',learned:'выучено, сверено ядром',site:'справка сайта',cloud:'старшая модель, сверено ядром',scene:'объект чертежа',followup:'продолжаю тему',talk:'продолжаю тему',compare:'сравнение',quiz:'проверка',suggest:'уточняю',cam:'управляю 3D'})[a.via]||'')+'</span>'; }
function bind(el,a,cb){ if(!el||!a) return; var L=(a.actions||[]).concat(a.alts||[]); el.querySelectorAll('[data-mm]').forEach(function(b){ b.onclick=function(e){ e.preventDefault(); run((L[+b.dataset.mm]||{}).do,cb); };
    /* «Ты про эту плоскость?» — кандидат подсвечивается в 3D при наведении / фокусе */
    var hv=b.getAttribute('data-hover'); if(hv&&window.MMS){ var on=function(){ MMS.hover(hv,true); }, off=function(){ MMS.hover(hv,false); }; b.addEventListener('mouseenter',on); b.addEventListener('focus',on); b.addEventListener('mouseleave',off); b.addEventListener('blur',off); } });
  el.querySelectorAll('[data-r]').forEach(function(b){ b.onclick=function(){ rate(a.id,b.dataset.r==='1'); var r=b.parentNode; r.textContent=b.dataset.r==='1'?'Спасибо — запомню.':'Понял — этот ответ не закрепится.';
    if(b.dataset.r==='0'){ LS.set('mm_learned',LS.get('mm_learned',[]).filter(function(x){return x.a!==strip(a.d);})); U=null; } }; }); }
/* «не знаю» сам — предложение спросить старшую модель (спросить согласие — дело ask-once.js) */
function unknown(q){ if(!deepOn()) return noDeep(q); return {t:'Сам не знаю',d:'<p>Могу спросить старшую модель и сверить ответ с ядром сайта.</p>',
  via:'none',sources:[],actions:[{label:'Спросить',do:{t:'deep',q:q},pri:true},{label:'Спросить владельца',href:'#/ask'}]}; }

/* ── сколько сценариев знает: объект × применимые намерения (честный счёт по загруженному) ── */
function coverage(){ var L=units(), by={}, sc=0, per={theory:6,term:4,lib:3,method:4,site:2,learned:2,construct:6};
  L.forEach(function(u){ by[u.kind]=(by[u.kind]||0)+1; sc+=per[u.kind]||2; if(u.demo&&u.kind!=='construct') sc+=2; });
  var vars=0; g(function(){ DZR.all().forEach(function(d){ for(var n=1;n<=40;n++) if(DZR.has(d.id,n)) vars++; }); });
  return {units:L.length,byKind:by,topicScenarios:sc,variants:vars,constructions:GE()?GE().CAT.length:0,parametric:'любые координаты'}; }

/* загрузка выученного: файл дистилляции (mm/learned.json) + живые продвинутые ответы сервера (раз в сутки) */
readyP=(function(){ var src=g(function(){return document.currentScript.src;})||location.href, B=BR(), jobs=[B&&B.ready||Promise.resolve()];
  jobs.push(fetch(new URL('learned.json',src),{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).then(function(j){ if(j){ LEARN.items=LEARN.items.concat(j.items||[]); LEARN.alias=LEARN.alias.concat(j.alias||[]); } }).catch(function(){}));
  var c=LS.get('mm_srv',null), a=API();
  if(c&&Date.now()-c.t<864e5){ LEARN.items=LEARN.items.concat(c.items||[]); LEARN.alias=LEARN.alias.concat(c.alias||[]); }
  else if(a&&/^https:/.test(location.protocol)) jobs.push(fetch(a+'/api/mm/learned',{credentials:'omit'}).then(function(r){return r.ok?r.json():null;}).then(function(j){ if(j){ LS.set('mm_srv',{t:Date.now(),items:j.items||[],alias:j.alias||[]}); LEARN.items=LEARN.items.concat(j.items||[]); LEARN.alias=LEARN.alias.concat(j.alias||[]); } }).catch(function(){}));
  /* индекс строится заранее, в простое: первый вопрос не ждёт сборки карты знаний */
  return Promise.all(jobs).then(function(){ U=null; var warm=function(){ try{ if(!U) units(); }catch(e){} };   /* 07.12: не во время загрузки страницы — через 20 с, в простое; первый вопрос и так строит карту сам */
    setTimeout(function(){ if(window.requestIdleCallback) requestIdleCallback(warm,{timeout:4000}); else warm(); },20000); }); })();

window.MM={ready:readyP,ask:ask,stepTalk:stepTalk,known:known,deep:deep,checkActs:checkActs,runAct:runAct,goStep:goStep,objAnswer:objAnswer,rate:rate,run:run,html:html,bind:bind,unknown:unknown,quiz:quiz,search:search,units:units,coverage:coverage,intents:intents,context:context,SITE:SITE,_reset:function(){U=null;SX=null;FIX={};},smart:smart,brief:brief,_ng:function(v){ if(v!=null) NG=!!v; return NG; },fix:fixText,camCmd:camCmd,cam3d:cam3d};
})();
