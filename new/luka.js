/* ═══════════ Мармелад у чертежа (копия /new/) ═══════════
   Мини-желе (jelly.js, size:'mini') в левом нижнем углу чертежа — тот же агент, что на главной, и тот же движок ответов (brain.js).
   Нажал — облачко: готовые вопросы по текущему шагу и поле «спроси Мармелада». Отвечает в четыре ступени, от бесплатной к платной:
     1) кнопки — ответы из данных шага (решатель: шаг, «почему так», намёк, числа, «проверь себя»; словарь GLOSS; ошибки методики ДЗ);
     2) свой вопрос — BRAIN.match: норма текста, тип вопроса, точки и номер шага → уверенность 0…1;
     3) уверенность средняя — «Ты про это?»: 2–3 ближайших вопроса кнопками;
     4) уверенность низкая — ИИ: наставник на сервере (/api/tutor/chat, режим explain), ответ сверен с решением. Вне ДЗ или без входа —
        честное «не знаю точно» и «спросить автора».
   Агент действует: «покажи на чертеже» (подсветка нового на шаге), «перейди на шаг 5», «открой 3D». Под каждым ответом — источник
   (шаг разбора, словарь, заготовка, методика). Память вкладки и «где застрял» — BRAIN.remember / BRAIN.stuck.
   Вопросы без заготовки копятся (localStorage luka_inbox, событие TRACK luka, POST /api/luka/miss) — из них растут заготовки.
   Файл и классы (.lk-b, .lk-w, .lk-q, .lk-in, .lk-say) сохранили имя «Лука» — так его знают плееры и проверки.
   Подключение: PLAYER.mount(…, {luka:{dz,n}|{task}}), buildBlock(…, {luka}) — плеер сам ставит агента на каждый шаг (LUKA.attach). */
(function(){
'use strict';
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const BR=()=>window.BRAIN;
/* журнал для обучения агента (server/lib/luka.js): без имени и аккаунта */
const toServer=o=>{try{const A=String(self.CLUB_API||'').replace(/\/$/,'');if(!A||!/^https:$/.test(location.protocol))return;
  fetch(A+'/api/luka/miss',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(o),keepalive:true,credentials:'omit'}).catch(()=>{});}catch(e){}};
const track=(ev,o)=>{try{window.TRACK&&TRACK('luka',Object.assign({ev},o||{}));}catch(e){}};

/* ── мини-Мармелад: настроение ── */
const JS=new Set();
function mood(el,m,ms){const j=el&&el.__j;if(!j)return;if(m==='talk'){j.talk(ms?ms/1000:0.9);return;}j.mood(m,ms||(m==='think'?0:1400));}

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
  const add=(id,q,a,extra)=>{if(a)R.push(Object.assign({id,q,a,kw:kw(q+' '+a),sources:stepSrc},extra||{}));};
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
  if(c.has3d)add('3d','Покажи в 3D','Открыл этот шаг в 3D — покрути пальцем, посмотри с разных сторон.',{act:'3d',sources:[{kind:'site',label:'3D-модель шага'}]});
  BR().libFor(c.src||'').forEach(r=>R.push(BR().fromLib(r)));
  return R;}
/* команды: «перейди на шаг 5», «шаг 3», «открой 3d», «дальше» — действуют сразу */
function command(text,c){const s=String(text).toLowerCase().replace(/ё/g,'е');
  let m=/(?:перейд\S*|открой|покажи|давай)?\s*(?:на\s+)?шаг\S*\s*№?\s*(\d{1,2})(?!\d)/.exec(s);
  if(m&&/перейд|открой|покажи|давай|^\s*шаг/.test(s)){const n=+m[1];if(n>=1&&n<=c.steps)return {act:'go',k:n};}
  if(/(открой|покажи|включи)\S*\s.*3\s?d|в 3\s?d|3д/.test(s)&&c.has3d)return {act:'3d'};
  return null;}

/* ═══ ИИ (ступень 4): наставник на сервере ═══ */
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const ASK_HTML='<a href="#/ask" data-askauthor>Спросить автора</a>';
/* место для наставника: ДЗ и вариант, а в тетрадях — пакет тетради и номер задачи (wb-ng 68–89, wb-ig с 7-го) */
function where(c){if(c.dz)return {dz:c.dz,n:c.v,step:c.gstep||null};const m=/^task:(ig)?(\d+)/.exec(c.src||'');if(!m)return null;
  return {dz:m[1]?'wb-ig':'wb-ng',n:+m[2],step:c.gstep||c.k||null};}
async function ai(c,text){const t=(()=>{try{return localStorage.getItem('lk_tok');}catch(e){return '';}})(), W=where(c);
  if(!W||!API())return {text:'Не знаю точно — в шагах и словаре на это ответа нет. Записал вопрос. '+ASK_HTML+'?',miss:true};
  if(!t)return {text:'Свободные вопросы я разбираю после входа: <a href="../lk/#/login">войти</a>. Кнопки ниже работают и без входа.',login:true};
  try{const r=await fetch(API()+'/api/tutor/chat',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t},cache:'no-store',
      body:JSON.stringify({dz:W.dz,n:W.n,text,step:W.step,mode:'explain'})});
    const j=await r.json().catch(()=>({}));
    if(r.status===401)return {text:'Сессия закончилась — <a href="../lk/#/login">войди снова</a>.',login:true};
    if(j.needAiConsent)return {consent:true};
    if(!r.ok)return {text:esc(j.error||'Не получилось ответить.')+' '+ASK_HTML+'?',miss:true};
    /* сервер пропускает ответ через фильтр честности: verdict, sources */
    if(j.verdict==='unknown'||!String(j.reply||'').trim())return {text:'Не знаю точно. '+ASK_HTML+'?',miss:true};
    return {text:esc(j.reply||'').replace(/\n/g,'<br>'),actions:j.actions||[],id:j.id,ai:true,verified:!!j.verified,sources:(j.sources||[]).map(x=>typeof x==='string'?{label:x}:x)};}
  catch(e){return {text:'Нет связи. Проверь интернет и спроси ещё раз.',miss:true};}}
async function consent(){const t=(()=>{try{return localStorage.getItem('lk_tok');}catch(e){return '';}})();
  try{await fetch(API()+'/api/me/profile',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+t},body:JSON.stringify({ai:true})});return true;}catch(e){return false;}}

/* ═══ облачко ═══ */
let OPEN=null;   /* {el, paper, api, c, R} — одно облачко на странице */
function close(){if(OPEN){OPEN.el.remove();OPEN=null;}}
document.addEventListener('pointerdown',e=>{if(OPEN&&!OPEN.el.contains(e.target)&&!e.target.closest('.lk-b'))close();});
function ctxOf(api){const c=api.ctx();c.labels=c.labels||[];return c;}
const btnOf=()=>OPEN&&OPEN.paper.querySelector('.lk-b');
function open(paper,api){close();if(!BR())return;const c=ctxOf(api), R=replies(c);
  const el=document.createElement('div');el.className='lk-w';el.setAttribute('role','dialog');el.setAttribute('aria-label','Мармелад — ИИ-агент');
  paper.appendChild(el);OPEN={el,paper,api,c,R,used:new Set(),more:false};
  say(c.k>0?'Шаг '+c.k+' из '+c.steps+'. Что непонятно?':'Привет, я Мармелад. Что непонятно?');mood(btnOf(),'happy',900);track('open',{src:c.src});}
const srcHTML=S=>S&&S.length?`<div class="lk-src"><span>${OPEN&&OPEN.verified===false?'источник:':'✓ сверено:'}</span>${S.slice(0,3).map(s=>s.step!=null?`<button type="button" data-gostep="${+s.step}">${esc(s.label)}</button>`:s.href?`<a href="${esc(s.href)}">${esc(s.label)}</a>`:`<i>${esc(s.label)}</i>`).join('')}</div>`:'';
function say(html,o){if(!OPEN)return;o=o||{};OPEN.go=o.go||null;const {el,R,used}=OPEN;
  const left=R.filter(r=>!used.has(r.id)&&(r.id.indexOf('lib:')!==0||r.btn)), show=OPEN.more?left:left.slice(0,3);
  el.innerHTML=`<div class="lk-h"><b>Мармелад</b><span>ИИ-агент</span><button type="button" class="lk-x" aria-label="Закрыть">×</button></div>
   <div class="lk-say${o.typing?' typing':''}">${o.typing?'<i></i><i></i><i></i>':html}</div>
   ${o.typing?'':srcHTML(o.sources)}
   ${o.go?`<button type="button" class="lk-go" data-go="1">Покажи на чертеже</button>`:''}
   ${o.rate?`<div class="lk-rate" data-rid="${esc(o.rate)}"><button type="button" data-g="1" aria-label="Помогло">👍</button><button type="button" data-g="0" aria-label="Не помогло">👎</button></div>`:''}
   ${o.sugg&&o.sugg.length?`<div class="lk-sug"><span>Ты про это?</span>${o.sugg.map(r=>`<button type="button" data-q="${esc(r.id)}">${esc(r.q)}</button>`).join('')}<button type="button" data-ai="1">Нет, другое</button></div>`:''}
   ${o.consent?`<label class="lk-cons"><input type="checkbox" data-cons> Можно спросить ИИ (без имени)</label>`:''}
   ${o.typing||o.sugg||o.consent||o.selfx?'':`<div class="lk-q">${show.map(r=>`<button type="button" data-q="${esc(r.id)}">${esc(r.q)}</button>`).join('')}${!OPEN.more&&left.length>3?'<button type="button" class="more" data-more="1">ещё</button>':''}</div>`}
   <form class="lk-in"><input placeholder="Спроси своими словами" aria-label="Вопрос Мармеладу" maxlength="300"><button aria-label="Спросить">→</button></form>`;
  bindBubble();}
function bindBubble(){const {el}=OPEN;
  el.querySelector('.lk-x').onclick=close;
  el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>answer(OPEN.R.find(r=>r.id===b.dataset.q)||null,'button'));
  const m=el.querySelector('[data-more]');if(m)m.onclick=()=>{OPEN.more=true;say(el.querySelector('.lk-say').innerHTML,{sources:OPEN.lastSrc});};
  const gb=el.querySelector('[data-go]');if(gb)gb.onclick=()=>{const g=OPEN.go, api=OPEN.api;close();try{api.goGlobal(g.id,g.step);}catch(e){}};
  el.querySelectorAll('[data-gostep]').forEach(b=>b.onclick=()=>{const api=OPEN.api, k=+b.dataset.gostep;close();try{api.goGlobal(null,k);}catch(e){}});
  const a=el.querySelector('[data-ai]');if(a)a.onclick=()=>askAi(OPEN.lastText||'');
  const cs=el.querySelector('[data-cons]');if(cs)cs.onchange=async()=>{if(!cs.checked)return;cs.disabled=true;await consent();askAi(OPEN.lastText||'');};
  /* «спросить автора» — с контекстом места */
  el.querySelectorAll('[data-askauthor]').forEach(x=>x.onclick=()=>{try{sessionStorage.setItem('ask_ctx',JSON.stringify({where:placeLabel(OPEN.c),src:OPEN.c.src,q:OPEN.lastText||'',back:location.hash}));}catch(e){}});
  el.querySelectorAll('.lk-rate [data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g==='1', rid=b.parentNode.dataset.rid;
    track('rate',{rid,good:g?1:0,src:OPEN.c.src});toServer({src:OPEN.c.src,kind:g?'up':'down',rid,q:g?'':(OPEN.lastText||'').slice(0,300)});const log=LS.get('luka_rate',[]);log.push({rid,g,src:OPEN.c.src,t:Date.now()});LS.set('luka_rate',log.slice(-200));
    b.parentNode.innerHTML=g?'<span class="lk-ok">Спасибо!</span>':'<span class="lk-ok">Понял, переделаю.</span> '+ASK_HTML;mood(btnOf(),g?'happy':'sad',1200);});
  /* «войти» — в настоящий кабинет; после входа кабинет вернёт на этот же чертёж (lk_ret, lk/app.js goRet) */
  el.querySelectorAll('a[href*="lk/#/login"]').forEach(x=>x.onclick=()=>{try{localStorage.setItem('lk_ret','/new/'+location.hash);}catch(e){}});
  const f=el.querySelector('.lk-in');if(OPEN.selfx){const i=f.querySelector('input');i.placeholder='Твоя фраза: что и почему';setTimeout(()=>{try{i.focus({preventScroll:true});}catch(e){}},50);}
  f.onsubmit=e=>{e.preventDefault();const v=f.querySelector('input').value.trim();if(!v)return;if(OPEN.selfx){OPEN.selfx=false;selfCheck(v);}else ask(v);};}
function remember(q,a){try{BR().remember(q,a,OPEN.c.src);BR().stuck(OPEN.c.src,location.hash,placeLabel(OPEN.c));}catch(e){}}
/* «объясни сам»: ключевые слова шага (корни из «что делаем» и «почему так») — сколько из них студент назвал */
function selfCheck(text){const c=OPEN.c, b=blocks(c.st), key=[...new Set(BR().kw((c.st&&c.st.t||'')+' '+strip(b.what)+' '+strip(b.why)).filter(w=>w.length>=5))];
  const mine=new Set(BR().kw(text)), hit=key.filter(w=>mine.has(w)), need=Math.min(3,Math.max(2,Math.round(key.length*0.15)));
  const words=strip(b.why||b.what).split(/\s+/).filter(w=>w.length>=6&&key.includes(BR().stem(w.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z]/g,'')))).slice(0,4);
  remember(text,'объясни сам: '+hit.length+'/'+key.length);track('selfx',{hit:hit.length,key:key.length,src:c.src});
  if(hit.length>=need){say('Верно — главное ты назвал. Сверь с разбором: '+(b.why||b.what),{sources:OPEN.lastSrc||[{kind:'step',label:'шаг '+c.k+' разбора '+placeId(c),step:c.gstep||c.k}]});mood(btnOf(),'happy',1400);}
  else{say('Пока не хватает главного. Подсказка — слова из разбора: <b>'+esc(words.join(', ')||'почему так')+'</b>. Попробуй ещё раз или открой «Почему так?».',{selfx:true});mood(btnOf(),'think');}}
function answer(r,how){if(!OPEN||!r)return;OPEN.used.add(r.id);const pen=btnOf();
  if(r.act==='selfx'){OPEN.selfx=true;say('Объясни своими словами одной фразой: что мы сделали на этом шаге и почему.',{selfx:true});return;}
  if(r.act==='show')try{OPEN.api.show();}catch(e){}
  if(r.act==='3d'){const api=OPEN.api;setTimeout(()=>{try{api.open3d();}catch(e){}},600);}
  say('',{typing:true});mood(pen,'think');track('answer',{rid:r.id,how,src:OPEN.c.src});
  remember(OPEN.lastText||r.q,r.a);
  /* фильтр честности: ответ сверяется с текстами шага (решатель), словарём и заготовкой; не прошёл — «не знаю» */
  const c=OPEN.c, b=blocks(c.st), v=BR().vet(r,{points:c.labels,steps:c.steps,texts:[(c.st&&c.st.t||'')+'. '+strip(b.what)+' '+strip(b.why)+' '+strip(b.hint)+' '+strip(b.nums)+' '+strip(b.check),(c.mistakes||[]).join(' ')],src:['шаг '+(c.k||0)+' разбора '+placeId(c),'методика ДЗ: частые ошибки']});
  track('honesty',{ok:v.ok?1:0,verdict:v.verdict,src:c.src});
  setTimeout(()=>{if(!OPEN)return;OPEN.verified=v.ok;OPEN.lastSrc=r.sources;
    if(v.ok)say(r.a,{rate:r.id,sources:r.sources});else say('Не знаю точно. '+ASK_HTML+'?',{rate:'miss'});
    mood(pen,v.ok?'happy':'sad',900);if(v.ok)mood(pen,'talk',900);},how==='button'?280:450);}
function ask(text){if(!OPEN)return;OPEN.lastText=text;const c=OPEN.c;
  /* команда — сразу действие */
  const cmd=command(text,c);
  if(cmd&&cmd.act==='go'){const api=OPEN.api;remember(text,'Шаг '+cmd.k);track('cmd',{act:'go',src:c.src});close();try{api.goGlobal(null,c.gstep!=null?c.gstep-c.k+cmd.k:cmd.k);}catch(e){}return;}
  if(cmd&&cmd.act==='3d'){const r=OPEN.R.find(x=>x.id==='3d');if(r)return answer(r,'text');}
  const m=BR().match(text,OPEN.R,c);OPEN.lastConf=m.conf;
  track('ask',{conf:Math.round(m.conf*100),rid:m.best&&m.best.id||'',src:c.src});
  if(m.best&&m.conf>=BR().HI)return answer(m.best,'text');
  if(m.alts.length&&m.conf>=BR().MID){mood(btnOf(),'think');return say('Я понял не до конца.',{sugg:m.alts});}
  askAi(text);}
async function askAi(text){if(!OPEN)return;const c=OPEN.c, pen=btnOf();
  toServer({src:c.src,kind:'miss',q:text.slice(0,300),conf:Math.round((OPEN.lastConf||0)*100)});
  const inbox=LS.get('luka_inbox',[]);inbox.push({q:text.slice(0,300),src:c.src,k:c.k,t:Date.now()});LS.set('luka_inbox',inbox.slice(-100));
  say('',{typing:true});mood(pen,'think');const r=await ai(c,text);if(!OPEN)return;
  if(r.consent)return say('Этот вопрос разберу через ИИ.',{consent:true});
  track('ai',{ok:r.ai?1:0,src:c.src});
  const go=r.ai&&(r.actions||[]).find(a=>a.t==='show'&&(a.step!=null||a.id));
  remember(text,r.text);
  OPEN.verified=r.ai?r.verified:undefined;
  if(OPEN){say(r.text,{rate:r.ai?'ai:'+(r.id||''):'miss',go,sources:r.ai?r.sources:null});mood(pen,r.ai?'happy':'sad',1400);}}

/* ═══ подключение к чертежу ═══ */
function attach(paper,api){if(!paper||paper.querySelector('.lk-b'))return;
  /* чертёж перерисован — старые мини-желе остановить */
  JS.forEach(j=>{if(!j.cv.isConnected){j.j.destroy();JS.delete(j);}});
  const b=document.createElement('button');b.type='button';b.className='lk-b';b.setAttribute('aria-label','Мармелад — спросить про этот шаг');
  b.innerHTML='<canvas class="lk-mz" aria-hidden="true"></canvas>';
  b.onclick=e=>{e.stopPropagation();if(OPEN&&OPEN.paper===paper){close();return;}open(paper,api);};paper.appendChild(b);
  const cv=b.firstChild;try{if(window.JELLY){b.__j=JELLY.mount(cv,{size:'mini'});if(b.__j)JS.add({j:b.__j,cv});}}catch(e){}}
self.LUKA={attach,close,_match:(t,R,c)=>BR().match(t,R,c),_replies:replies,_command:command};
/* чертежи, отрисованные до загрузки этого файла */
document.querySelectorAll('.pl-paper,.igb-pic').forEach(p=>{if(p.__lk)attach(p,p.__lk);});
})();
