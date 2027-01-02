/* ═══════════ Мармелад — один ИИ-агент сайта: РК3, РК2 и ДЗ (копия /new/, docs/AGENT.md, docs/RK3-TUTOR.md, docs/TUTOR.md) ═══════════
   Ведёт студента по его задаче, как преподаватель на консультации: объясняет любой шаг, линию и слово, «почему так», как начертить,
   теорию, проверяет идею, показывает на чертеже и в 3D, помнит студента. Одно окно и одна кнопка «Спросить» на всех страницах с задачей:
     РК3 по начерту — шаги подготовки и пробный билет (RK3P.tutorCtx, сервер POST /api/rk3/ask: задача пересчитывается по номеру);
     РК2 по начерту — 9 тем с разбором и пробный РК2 (RKP.tutorCtx, тот же /api/rk3/ask с {rk2}: задача — из пакета сервера);
     ДЗ — начерт №1–5, ИГ №3–6 (вариант на #/ngN/<n>, #/igN/<n>; сервер /api/tutor/*: агент с инструментами, лесенка подсказок,
       сверка каждого числа, память по варианту, «спросить автора»). Руки на чертеже ДЗ — ../lk/tutor.js (TUTOR_HEADLESS).
   Ответ РК идёт потоком, числа сверяются с задачей; без модели — ответ из разбора на странице.
   Разговор помнится на вкладке (sessionStorage rk3t), у ДЗ — ещё и на сервере. Согласие на зарубежную модель — одно на сайт (ask-once.js).
   Имя файла и классы rk3t-* остались от «Репетитора РК3»: на них завязаны проверки. Стили — rk3tutor.css. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const tok=()=>{ try{ const v=localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } }catch(e){ return ''; } };
const track=(ev,o)=>{ try{ window.TRACK&&TRACK('rk3t',Object.assign({ev},o||{})); }catch(e){} };
/* 15.12: события лаборатории (agq — вопрос без текста, agfb — оценка ответа); ref — src чертежа/шага из luka.js */
const lab=(e,o)=>{ try{ window.LABC&&LABC.ev&&LABC.ev(e,o); }catch(_){} };
const uxd=()=>{ try{ return window.LUKA&&LUKA.here&&LUKA.here()&&LUKA.ux?LUKA.ux():null; }catch(e){ return null; } };
const refOf=C=>{ const u=uxd(); if(u&&u.ref) return u.ref; return String((function(){ try{ return keyOf(C); }catch(e){ return ''; } })()||'').slice(0,60); };
const TU=()=>window.TUTOR&&TUTOR.here?TUTOR:null;   /* ../lk/tutor.js: руки на чертеже ДЗ */
const ctx0=()=>{ try{ const a=window.RK3P&&RK3P.tutorCtx?RK3P.tutorCtx():null; if(a) return a;
    const b=window.RKP&&RKP.tutorCtx?RKP.tutorCtx():null; if(b) return b;
    const T=TU(), w=T&&T.here(); if(w) return {kind:'dz',dz:w.dz,n:w.n,step:T.step(),title:(T.DZN&&T.DZN[w.dz])||'ДЗ'};
  }catch(e){} return null; };
/* 06.12: один агент. Мармелад — единственная кнопка (звезда) и единственное окно на сайте; в нём же отвечает Мармелад:
   у чертежа (luka.js: шаг, «почему так», «откуда точка», проверь себя, 3D, команды), на страницах (guide.js: путь по ДЗ, защита,
   повторение) и движок сайта (mm/engine.js: переходы, построения в 3D и на эпюре, теория, защита точек, старшая модель).
   Вопрос идёт по ступеням: Мармелад отвечает сразу из разбора и данных сайта → Мармелад на сервере (ДЗ, РК3, РК2) →
   старшая модель (MM.deep). Вне задачи — «site»: разговор по странице. */
const LK=()=>window.LUKA&&LUKA.here&&LUKA.head?LUKA:null, lkHere=()=>{ try{ const l=LK(); return l?l.here():null; }catch(e){ return null; } };
const AIH=()=>/^#\/ai\b/.test(location.hash||''), HOMEP=()=>/^(#\/?)?$/.test(location.hash||'');
const pageKey=()=>String(location.hash||'#/').replace(/\/pt$/,'').slice(0,60);
/* 08.12: на странице подготовки к ДЗ звезду показывает только ветвь «on» ставок e15/e17 (new/dzbets.js); в off — как было */
const fabDz=()=>{ try{ return !!(window.DZBETS&&DZBETS.fab&&DZBETS.fab()); }catch(e){ return false; } };
const ctx=()=>ctx0()||(window.MM_OFF?null:{kind:'site',key:pageKey(),fab:fabDz()});
/* 07.12 (решение автора): звезда только у самих чертежей — шаг РК3/РК2, чертёж ДЗ, чертёж с Мармеладом (luka.js); на остальных
   страницах кнопки нет, но окно открывается как раньше (поиск на главной, #/ai) */
const fabHere=C=>!!C&&(!isSite(C)||!!lkHere()||!!C.fab);
const isSite=C=>!!C&&C.kind==='site';
const onPage=()=>{ const h=location.hash||''; if(/^#\/ng\/rk3\/(p\/[a-z0-9]+|x)\/?$/.test(h)||/^#\/ng\/rk2\/(p\/[a-z]+(\/[a-z0-9]+)?|x)\/?$/.test(h)) return true;
  try{ return !!(TU()&&TU().here()); }catch(e){ return false; } };
const isDz=C=>!!C&&C.kind==='dz', isTk=C=>!!C&&(C.kind==='ticket'||C.kind==='rk2x');
const wide=()=>window.matchMedia&&matchMedia('(min-width:900px)').matches;

/* ── разговоры: по задаче (тип + номер) и по задаче билета ── */
const SK='rk3t';
let TH=(()=>{ try{ return JSON.parse(sessionStorage.getItem(SK)||'{}')||{}; }catch(e){ return {}; } })();
Object.keys(TH).forEach(k=>((TH[k]&&TH[k].m)||[]).forEach(m=>{ if(m&&m.pend){ delete m.pend; delete m.hl; if(!m.t&&!m.h&&!m.hs) m.fail=1; } }));   /* вкладку обновили посреди ответа — «Повторить», а не вечное «думаю» */
const save=()=>{ try{ const keys=Object.keys(TH).sort((a,b)=>(TH[b].t||0)-(TH[a].t||0)).slice(0,6), o={}; keys.forEach(k=>o[k]=TH[k]); TH=o; sessionStorage.setItem(SK,JSON.stringify(o)); }catch(e){} };
let L=null;   /* буква задачи билета, о которой разговор */
function keyOf(C){ if(!C) return null; if(C.kind==='site') return 's:'+C.key; if(C.kind==='dz') return 'd:'+C.dz+':'+C.n; if(C.kind==='rk2') return 'r2:'+C.id+':'+C.j; if(C.kind==='rk2x') return 'r2x:'+C.seed+':'+(L||'А');
  return C.kind==='ticket'?'x:'+C.seed+':'+(L||'А'):'t:'+C.id+':'+C.seed; }
function thread(C){ const k=keyOf(C); if(!k) return null; return TH[k]||(TH[k]={t:Date.now(),m:[]}); }
function tq(C){ return isTk(C)?(C.qs||[]).find(q=>q.L===(L||'А'))||null:null; }

/* ── где студент: строка в шапке окна ── */
function whereText(C){ if(!C) return '';
  if(C.kind==='site'){ const t=lkHere()&&LUKA.placeText(); return t||String(document.title||'').replace(/\s*·\s*Начерт.*$/,''); }
  if(C.kind==='dz') return C.title+' · вариант '+C.n+(C.step?' · шаг '+C.step:'');
  if(C.kind==='rk2') return 'РК2 · '+C.title+(C.j<0?'':C.k<0?' · условие':C.k>=C.N?' · ответ':' · шаг '+(C.k+1)+' из '+C.N);
  if(C.kind==='rk2x') return 'Пробный РК2 · задача '+(L||'А')+(C.open?' · ответы открыты':' · решаешь сам');
  if(C.kind==='ticket'){ const q=tq(C); return 'Пробный билет · задача '+(L||'А')+(C.open?' · ответы открыты':' · решаешь сам'); }
  return C.title+' · '+(C.k<0?'условие':(C.mode==='try'&&!C.rev?'строишь сам · ':'')+'шаг '+(C.k+1)+' из '+C.N); }

const whereLine=C=>{ const u=uxd(); if(isDz(C)){ const t=u&&u.line&&u.line.indexOf(' · ')>0?u.line.split(' · ').slice(1).join(' · '):''; return whereText(C)+(t?' — '+t:''); } return (u&&u.line)||whereText(C)||''; };
function seesText(C){ if(!C) return ''; if(isSite(C)) return uxd()?'Вижу только этот шаг и его чертёж':''; if(isTk(C)) return 'Вижу только эту задачу'; return 'Вижу только этот шаг и его чертёж'; }
function setWhere(C){ if(!W) return; const w=W.querySelector('[data-where]'), se=W.querySelector('[data-sees]'), t=whereLine(C), s2=seesText(C); w.textContent=t; w.hidden=!t; se.textContent=s2; se.hidden=!s2; }

/* ── подсказки-кнопки по месту ── */
function chips(C){ const lk=lkHere()&&(isSite(C)||isDz(C))?lkChips(C):null; if(lk) return lk; if(isSite(C)) return siteChips(C);
  const a=chips0(C); const ct=contChips(C); if(ct.length) return ct.concat(a.slice(0,2));
  /* 3D — где модель есть и шаг уже открыт (в «Решу сам» до сверки — только то, что построено раньше) */
  /* 14.12: «Представь в пространстве» и «Покажи в 3D» — одна кнопка: есть модель — 3D, нет — словами */
  const sp=a.findIndex(x=>x&&x[0]==='Представь в пространстве'); if(sp>=0&&C&&C.d3) a.splice(sp,1);
  if(C&&C.d3) a.push(['Покажи в 3D',C.kind==='ticket'?'Покажи задачу '+(L||'А')+' в 3D: как всё расположено в пространстве и куда смотреть.':C.k<0?'Покажи условие в 3D: как всё расположено в пространстве и куда смотреть.':C.mode==='try'&&!C.rev?'Покажи в 3D то, что уже построено: как это расположено в пространстве. Шаг '+(C.k+1)+' не раскрывай.':'Покажи шаг '+(C.k+1)+' в 3D: что мы строим в пространстве и куда смотреть.']);
  return a; }
function chips0(C){ if(!C) return [];
  if(C.kind==='dz') return [['С чего начать?','С чего начать мой вариант? Дай план.'],['Не понимаю этот шаг','Не понимаю текущий шаг. Объясни.'],['Готовлюсь к защите','Готовлюсь к защите этого ДЗ — задай мне вопрос и проверь ответ.']];
  if(C.kind==='rk2x'){ const l=L||'А';
    return C.open?[['Разбери ход решения '+l,'Разбери ход решения задачи '+l+' этим способом по шагам.'],['Почему этот способ?','Почему задачу '+l+' решают именно этим способом?'],['Где я мог ошибиться?','Где чаще всего ошибаются в задаче '+l+'? На что смотреть, сверяя ответ?']]
      :[['С чего начать?','С чего начать задачу '+l+'? Дай план, но не решай за меня.'],['Какой первый шаг?','Какой первый шаг в задаче '+l+' этим способом?'],['Подсказка','Я застрял в задаче '+l+'. Дай одну подсказку, что делать дальше.']]; }
  if(C.kind==='rk2'){ const n=C.k+1;
    if(C.j<0||C.k<0) return [['С чего начать?','С чего начать эту задачу? Что здесь главное?'],['Какой способ выбрать?','Какой способ здесь удобнее и почему?'],['Представь в пространстве','Опиши эту задачу в пространстве простыми словами: что дано и что ищем.']];
    if(C.k>=C.N) return [['Где ошибаются','Где чаще всего ошибаются в этой задаче на РК2?'],['А другим способом?','Как решить эту задачу другим способом и чем он отличается?'],['Проверь меня','Задай мне один вопрос на понимание этой задачи, потом проверь мой ответ.']];
    return [['Объясни подробнее','Объясни подробно шаг '+n+': что строим, на какой проекции и почему так.'],['Почему так?','Почему на шаге '+n+' делаем именно так? Какое свойство здесь работает?'],['Как начертить?','Как выполнить шаг '+n+' на листе: какими линиями, в каком порядке?']]; }
  if(C.kind==='ticket'){ const l=L||'А', q=tq(C)||{};
    return C.open?[['Разбери решение '+l+' по шагам','Разбери решение задачи '+l+' билета по шагам: что строим и почему.'],['Почему так?','Почему задача '+l+' решается именно этим способом?'],q.th?['Теория к '+l,'Как ответить на вопрос теории задачи '+l+' на листе?']:null,['Где я мог ошибиться?','Где чаще всего ошибаются в задаче '+l+'? На что смотреть, сверяя свой лист?']].filter(Boolean)
      :[['С чего начать?','С чего начать задачу '+l+' билета? Дай план, но не решай за меня.'],['Какой способ?','Какой способ нужен в задаче '+l+' и почему?'],q.th?['Теория к '+l,'Как ответить на вопрос теории задачи '+l+'?']:null,['Подсказка','Я застрял в задаче '+l+'. Дай одну подсказку, что делать дальше.']].filter(Boolean); }
  const n=C.k+1, last=C.k===C.N-1;
  if(C.k<0) return [['С чего начать?','С чего начать эту задачу? Что здесь главное?'],['Что дано?','Объясни условие: что дано на чертеже, что нужно построить и что получится в ответе.'],['Представь в пространстве','Опиши эту задачу в пространстве: как всё расположено и что мы ищем — простыми словами.']];
  if(C.mode==='try'&&!C.rev) return [['Подсказка','Дай одну подсказку к шагу '+n+', не раскрывая построение целиком.'],['Проверь мою идею',null]].concat(ptOn()?[PT]:[]);
  const a=[['Объясни подробнее','Объясни подробно шаг '+n+': что именно строим, на какой проекции и почему так.'],['Почему так?','Почему на шаге '+n+' делаем именно так? Какое свойство здесь работает?'],['Как начертить?','Как выполнить шаг '+n+' на листе: какими линиями, в каком порядке, чем?']];
  if(ptOn()) a.push(PT);
  if(last) a.push(['Проверь меня','Задай мне один вопрос на понимание этой задачи, потом проверь мой ответ.']);
  return a; }

/* у чертежа — вопросы шага Мармелада (ответ сразу, из разбора), у ДЗ — ещё защита; [подпись, вопрос|null, особое] */
const LKKEEP=['explain','what','next','why','show','3d'];   /* 14.12: у чертежа — минимум: что делаем, почему так, покажи на чертеже, 3D (на условии — что дано и с чего начнём) */
/* 15.12: быстрые ответы под полем ввода — по шагу и по последнему ответу. Подписи — как у Мармелада: ответ ищется по ним (reply.q в luka.js) */
/* сверка точки со своего чертежа: сервер просит x, y, z и отвечает «сошлось / не сошлось» (server/lib/agent/ask/live/coords.js); без входа агента нет — кнопки тоже */
const PT=['Проверь мою точку','Проверь мою точку'], ptOn=()=>{ try{ return !!(window.Marmelad&&Marmelad.canAsk&&Marmelad.canAsk()); }catch(e){ return false; } };
const CH={hint:['Подсказка','С чего начать?'],why:['Почему так?','Почему так?'],check:['Проверь мой шаг','Как проверить себя?'],lost:['Я запутался','Я запутался. Объясни этот шаг проще, по одному действию.'],
  more:['Ещё подсказку','Дай ещё одну подсказку, чуть конкретнее.'],show:['Покажи на чертеже','Покажи на чертеже'],next:['Что дальше?','Что дальше?'],d3:['Покажи в 3D','Покажи в 3D']};
function contChips(C){ const T=thread(C); if(!T||!T.m.length) return []; const la=T.m[T.m.length-1]; if(!la||la.role!=='ai'||la.pend||la.fail||!la.t) return [];
  const sg=la.meta&&la.meta.sug||la.sug; if(sg&&sg.length) return sg.slice(0,3).map(q=>[q,q]);   /* сервер сам подсказал продолжения */
  const pv=T.m[T.m.length-2], s=String(pv&&(pv.q||pv.t)||'').toLowerCase().replace(/ё/g,'е'); let a;
  if(/ещ[её] подсказ|подсказ|с чего начать/.test(s)) a=[CH.more,CH.why,CH.check];
  else if(/почему|зачем/.test(s)) a=[CH.show,CH.check,CH.next];
  else if(/провер/.test(s)) a=[CH.next,CH.hint,CH.why];
  else if(/запутал|проще|не понял|иначе/.test(s)) a=[CH.hint,CH.show,CH.next];
  else if(/покажи|3d|3д/.test(s)) a=[CH.why,CH.check,CH.next];
  else a=[CH.why,CH.show,CH.next];
  const seen=s; const drawable=lkHere()||C.kind==='topic'||C.kind==='rk2';
  return a.filter(x=>(drawable||x!==CH.show)&&x[0].toLowerCase()!==seen).slice(0,3).concat(lkHere()?[CH.lost]:[]); }
function lkChips(C){ const u=uxd(), cont=contChips(C); if(cont.length) return cont;
  const a=u&&u.k===0?[['Что тут дано?','Что тут дано?'],['С чего начнём?','С чего начнём?']]:[CH.hint,CH.why,CH.check];
  if(u&&u.k>0&&/^ng[1-5]$/.test(C&&C.dz||'')&&ptOn()) a.push(PT);
  if(u&&u.term) a.push(['Что значит «'+u.term+'»?','Что значит '+u.term+'?']);
  a.push(CH.lost);
  if(isDz(C)){ if(/^ig[56]$/.test(C.dz)) a.push(['Защита точек','Научи защищать точки']); a.push(['Готовлюсь к защите','Готовлюсь к защите этого ДЗ — задай мне вопрос и проверь ответ.']); }
  return a; }
function lkChipsOld(C){ let L=[]; try{ L=LUKA.chips(); }catch(e){} const seen={}; L=L.filter(x=>LKKEEP.includes(x.id)&&x.q!=='Что дальше?'&&!seen[x.q]&&(seen[x.q]=1)).sort((a,b)=>LKKEEP.indexOf(a.id)-LKKEEP.indexOf(b.id)); if(L.some(x=>x.id==='3d')) L=L.filter(x=>x.id!=='show'); if(L.some(x=>x.id==='explain')) L=L.filter(x=>x.id!=='what');   /* «Объясни шаг» и «Что делаем?» — одно и то же */   /* 14.12: «Покажи на чертеже» и «Покажи в 3D» — одна кнопка «Покажи»: 3D сам подсвечивает точки шага */
  const a=L.map(x=>[x.id==='3d'||x.id==='show'?'Покажи':x.q,null,'lk:'+x.id]);
  if(isDz(C)){ if(/^ig[56]$/.test(C.dz)) a.push(['Защита точек','Научи защищать точки']); a.push(['Готовлюсь к защите','Готовлюсь к защите этого ДЗ — задай мне вопрос и проверь ответ.']); }
  return a; }
function siteChips(C){ const a=[]; const g=window.GUIDE; let p=null; try{ p=g&&g.place(); }catch(e){}
  if(g&&window.STUDENT) a.push([p&&p.kind==='rkx'?'Темы и ловушки':'Что дальше?',null,'gd:open']);
  if(window.STUDENT&&STUDENT.due&&(()=>{ try{ return STUDENT.due().length; }catch(e){ return 0; } })()) a.push(['Повторить карточки',null,'gd:review']);
  if(/^#\/ig[56]\//.test(location.hash||'')) a.push(['Защита точек','Научи защищать точки']);
  if(!a.some(x=>x[2]==='gd:review')) a.push(['Что мне повторить?','Что мне повторить?']);
  return a; }
/* строка под пояснением шага (RK3P.solHTML) */
function rowHTML(C){ C=C||ctx(); if(!C||C.kind!=='topic'||C.probe) return '';   /* проба «реши сам» — без кнопок Мармелада на странице */
  const b=(k,l,pri)=>`<button type="button" class="rk3t-c${pri?' pri':''}" data-rk3t="${k}">${l}</button>`;
  const ic=STAR(15);
  if(C.k<0) return `<div class="rk3t-row">${b('start',ic+'С чего начать?',1)}${b('cond','Что дано?')}${b('open','Свой вопрос…')}</div>`;
  if(C.mode==='try'&&!C.rev) return `<div class="rk3t-row">${b('hint',ic+'Подсказка Мармелада',1)}${b('open','Свой вопрос…')}</div>`;
  /* «Как начертить» — раскрыть подробное объяснение шага (без модели, server/lib/rk3/explain.js): на телефоне оно свёрнуто под текстом */
  return `<div class="rk3t-row">${b('explain',ic+'Объясни подробнее',1)}${C.x?b('how','Как начертить'):''}${b('why','Почему так?')}${b('open','Свой вопрос…')}</div>`; }
const ASK3D=/(^|[^а-яёa-z])(3d|3д)([^а-яёa-z]|$)|в\s+пространств|объ[её]мн|покрут|поверн|в\s+объ[её]ме|модел/i;
const ROWQ={start:0,cond:1,hint:0,explain:0,why:1};

/* ── разметка ответа: **жирный**, списки «1.» и «-», абзацы ── */
/* ДЗ: «шаг 5» в ответе — ссылка, открывает шаг на чертеже (только в тексте, не внутри тегов) */
const stepLinks=h=>h.replace(/(^|>)([^<]*)/g,(m,a,t)=>a+t.replace(/([Шш]аг(?:е|а|у)?)\s+(\d{1,2})(?![\d,.])/g,(x,w,k)=>`<button type="button" class="rk3t-st" data-act="dzstep" data-step="${k}">${w} ${k}</button>`));
function md(t){ const lines=String(t||'').replace(/\r/g,'').split('\n'); let out='', list=null;
  const inl=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:!?)]|$)/g,'$1<i>$2</i>');
  const close=()=>{ if(list){ out+='</'+list+'>'; list=null; } };
  lines.forEach(l=>{ const s=l.trim(); let m;
    if(!s){ close(); return; }
    if((m=/^(\d{1,2})[.)]\s+(.*)$/.exec(s))){ if(list!=='ol'){ close(); out+='<ol>'; list='ol'; } out+='<li>'+inl(m[2])+'</li>'; return; }
    if((m=/^[-•–]\s+(.*)$/.exec(s))){ if(list!=='ul'){ close(); out+='<ul>'; list='ul'; } out+='<li>'+inl(m[1])+'</li>'; return; }
    close(); out+='<p>'+inl(s)+'</p>'; });
  close(); return out; }

/* ── ответ без модели — из разбора на странице ── */
function local(q,C){ const s=String(q||'').toLowerCase().replace(/ё/g,'е'), T=C&&C.T||{}, Q=C&&C.Q||{}, out=[];
  if(isSite(C)) return '';
  if(C&&C.kind==='dz') return '';   /* ДЗ: разбор варианта — на странице, ответ без модели Мармелад не выдумывает */
  if(C&&C.kind==='rk2x'){ const x=tq(C)||{}; return 'Задача '+(L||'А')+' — «'+x.title+'». '+x.cond+(C.open&&x.ans?'\nОтвет: '+x.ans:'\nОткрой эту тему в «РК2 за 9 шагов» — там разбор такой же задачи по шагам.'); }
  if(C&&C.kind==='rk2'){ const x=C.x;
    if(x&&/почему|зачем|свойств|теорем/.test(s)) return '**Шаг '+(C.k+1)+'. '+x.t+'.**\n**Почему так.** '+x.s;
    if(x) return '**Шаг '+(C.k+1)+'. '+x.t+'.**\n**Построение.** '+x.v+'\n**Почему так.** '+x.s;
    if(/ошиб|ловуш/.test(s)&&(C.err.length||C.traps.length)) return C.err.concat(C.traps).map(t=>'- '+t).join('\n');
    return (C.cond?'**Условие.** '+C.cond+'\n':'')+'**Главное.** '+C.idea+(C.k>=C.N&&C.ans?'\n**Ответ.** '+C.ans:''); }
  if(C&&C.kind==='ticket'){ const x=tq(C)||{};
    if(/теори/.test(s)&&x.th) return '**'+strip(x.th.q)+'**\n'+(C.open&&x.th.a?x.th.a.map(strip).join('\n'):'Ответ на теорию откроется вместе с ответами билета. Подсказка: определения, алгоритм, на чём основан способ, область применения.');
    return C.open&&x.answer?'Ответ задачи '+(L||'А')+': '+strip(x.answer)+'. Сверь свой лист с решением красным на чертеже.':'Задача '+(L||'А')+': '+strip(x.cond||'')+'\nНачни с типа задачи — по нему вспомни шаг подготовки и его алгоритм.'; }
  if(!C) return '';
  const st=C.k>=0?strip(C.step):'', x=C.k>=0&&(C.mode!=='try'||C.rev)?C.x:null;
  /* «Как начертить и почему» шага — ответ без модели по существу вопроса */
  if(x&&x.goal){ const how=()=>(x.how||[]).map((h,i)=>(i+1)+'. '+h).join('\n');
    if(/объясни|не получается|не понял|подробн|проще/.test(s)) return '**Шаг '+(C.k+1)+'.** '+st+'\n**Зачем.** '+x.goal+'\n'+how()+(x.why?'\n**Почему так.** '+x.why:'');
    if(/как\s+(начертить|построить|провести|чертить)|какими линиями|по\s+шагам|порядок/.test(s)&&x.how) return '**Как начертить шаг '+(C.k+1)+'.**\n'+how()+(x.chk?'\n**Проверь себя.** '+x.chk:'');
    if(/почему|зачем|свойств|теорем/.test(s)&&x.why) return '**Зачем.** '+x.goal+'\n**Почему так.** '+x.why;
    if(/ошиб|ловуш|провер/.test(s)&&(x.err||x.chk)) return (x.err?'**Частая ошибка.** '+x.err:'')+(x.chk?'\n**Проверь себя.** '+x.chk:'');
    }
  if(/теори|определени|билет/.test(s)&&T.th) return '**'+strip(T.th.q)+'**\n'+(T.th.a||[]).map(strip).join('\n');
  if(/ошиб|ловуш/.test(s)&&T.traps) return T.traps.map(x=>'- '+strip(x)).join('\n');
  if(/объясни|не получается|не понял/.test(s)&&st){ out.push('**Шаг '+(C.k+1)+'.** '+st); if(Q.why&&Q.why.k===C.k) out.push('**Почему так.** '+strip(Q.why.e)); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }
  if(/почему|зачем|свойств|теорем/.test(s)){ if(Q.why&&Q.why.k===C.k) out.push('**'+strip(Q.why.q)+'**\n'+strip(Q.why.e)); else if(st) out.push(st); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }
  if(/начать|план|алгоритм|порядок|дано/.test(s)||C.k<0){ if(C.k<0) out.push('**Условие.** '+strip(C.cond)); if(Q.pre&&Q.pre.e) out.push(strip(Q.pre.e)); if(T.alg) out.push(T.alg.map((x,i)=>(i+1)+'. '+strip(x)).join('\n')); return out.join('\n'); }
  if(/подсказ/.test(s)&&st){ const m=/^(.+?[.!?])\s/.exec(st+' '); return 'Подсказка: '+(m?m[1]:st); }
  if(st) out.push('**Шаг '+(C.k+1)+'.** '+st); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }

/* ── сервер ── */
function readSSE(r,onDelta,onWait){ const rd=r.body.getReader(), dec=new TextDecoder(); let buf='', txt='', done=null;
  const ev=chunk=>{ let e='message', d=''; chunk.split('\n').forEach(l=>{ if(l.indexOf('event:')===0) e=l.slice(6).trim(); else if(l.indexOf('data:')===0) d+=l.slice(5).trim(); }); if(!d) return; let j=null; try{ j=JSON.parse(d); }catch(_){ return; }
    if(e==='delta'&&j.t){ txt+=j.t; try{ onDelta(txt); }catch(_){} } else if(e==='wait'&&j.t&&!txt&&onWait){ try{ onWait(j.t); }catch(_){} } else if(e==='done') done=j; };
  const pump=()=>rd.read().then(x=>{ if(x.value){ buf+=dec.decode(x.value,{stream:true}); let i; while((i=buf.indexOf('\n\n'))>=0){ ev(buf.slice(0,i)); buf=buf.slice(i+2); } }
    if(x.done){ if(buf.trim()) ev(buf); return done||(txt?{answer:txt,actions:[],partial:true}:{error:'Ответ оборвался.'}); } return pump(); });
  return pump(); }
function ask0(C,q,hist,outer,onDelta,onWait){ const a=API(); if(!a) return Promise.reject(Object.assign(new Error('Нет связи с сервером.'),{status:0}));
  const body={q,consent:!!(window.AskOnce&&AskOnce.yes()),stream:true,hist,about:/^rk2/.test(C.kind)?'rk2':'rk3'};   /* один вход Мармелада: POST /api/marmelad (server/lib/marmelad.js) */
  if(C.kind==='ticket') body.ticket={seed:C.seed,L:L||'А',open:!!C.open};
  else if(C.kind==='rk2') Object.assign(body,{rk2:{id:C.id,j:C.j},k:C.k});
  else if(C.kind==='rk2x'){ const x=tq(C)||{}; body.rk2={id:x.id,x:true,cond:x.cond}; }
  else Object.assign(body,{id:C.id,seed:C.seed,hard:!!C.hard,k:C.k,mode:C.mode,rev:!!C.rev});
  if(C.me) body.me=C.me;   /* профиль: номера пройденных шагов, ответы на вопросы шага, подсказки — тексты собирает сервер */
  const h={'content-type':'application/json',accept:'text/event-stream, application/json'}, t=tok(); if(t&&/^[A-Za-z0-9_-]{20,64}$/.test(t)) h.authorization='Bearer '+t;
  /* таймаут 30 с без байта/дельты (сброс на каждый delta/wait); по таймауту — status 0, как обрыв связи → fallback('') */
  const ctl=typeof AbortController==='function'?new AbortController():null; let late=false, tm=0; const arm=()=>{ clearTimeout(tm); tm=setTimeout(()=>{ late=true; if(ctl) ctl.abort(); },30000); };
  if(outer&&ctl){ if(outer.aborted) ctl.abort(); else outer.addEventListener('abort',()=>ctl.abort()); }
  const signal=ctl?ctl.signal:outer; arm();
  const onD=t=>{ arm(); if(onDelta) onDelta(t); }, onW=t=>{ arm(); if(onWait) onWait(t); };
  const lateErr=()=>Object.assign(new Error('Сервер не ответил, спроси ещё раз.'),{status:0,timeout:true});
  return fetch(a+'/api/marmelad',{method:'POST',headers:h,body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal}).then(r=>{ arm(); const ct=String(r.headers.get('content-type')||'');
    if(r.ok&&/event-stream/.test(ct)&&r.body&&r.body.getReader) return readSSE(r,onD,onW);
    return r.json().catch(()=>({})).then(j=>{ if(!r.ok) throw Object.assign(new Error(j.error||'Ошибка '+r.status),{status:r.status,data:j}); return j; }); },
    e=>{ if(late) throw lateErr(); if(e&&e.name==='AbortError') throw e; throw Object.assign(new Error('Нет связи с сервером.'),{status:0}); })
    .then(j=>{ clearTimeout(tm); return j; },e=>{ clearTimeout(tm); if(late&&!(e&&e.timeout)) throw lateErr(); throw e; }); }
/* ДЗ: агент Мармелада (/api/tutor/*) — ответ целиком, с действиями на чертеже и пометкой «сверено» */
const DZS={};   /* состояние Мармелада по варианту: {on, consent, ru, mode, msgs, err} */
function dzKey(C){ return C.dz+':'+C.n; }
function dzLoad(C){ const k=dzKey(C), T=TU(); if(DZS[k]&&DZS[k].ld) return Promise.resolve(DZS[k]); if(!T||!tok()) return Promise.resolve(DZS[k]={ld:0,login:!tok()});
  return T.req('GET','/api/tutor/state?dz='+C.dz+'&n='+C.n).then(st=>{ DZS[k]=Object.assign(st,{ld:1}); return DZS[k]; },e=>{ DZS[k]={ld:0,err:e.message,login:e.status===401}; return DZS[k]; }); }
const dzActs=a=>(a||[]).filter(x=>x&&/^(show|3d|ask)$/.test(x.t)).map(x=>({do:'dz',a:x}));
function dzAsk(C,q,photo){ const T=TU(); if(!T) return Promise.reject(Object.assign(new Error('Мармелад по ДЗ не загрузился — обнови страницу.'),{status:0}));
  const st=DZS[dzKey(C)]||{}; const go=ref=>T.req('POST','/api/marmelad',{about:'dz',dz:C.dz,n:C.n,text:q,step:C.step||null,mode:st.mode||undefined,photo:photo||undefined,ref:ref||undefined});
  return (photo?T.reference(C.n,C.dz).catch(()=>''):Promise.resolve('')).then(go).then(r=>{ if(r.mode) st.mode=r.mode; return {answer:r.reply,actions:dzActs(r.actions),lid:r.id,ver:!!r.verified,reply_id:r.reply_id,intent:r.intent,style:r.style}; }); }
function dzAct(a,auto){ const T=TU(); if(!T||!a) return; Promise.resolve(T.act(a)).catch(()=>{}); if(a.t==='3d') park(); else if(a.t==='show'&&!wide()) minimize(true); track('dzact',{t:a.t,auto:auto?1:0}); }
function rate(lid,good,dz){ if(dz){ const T=TU(); if(T&&lid) T.req('POST','/api/marmelad/rate',{about:'dz',id:lid,good}).catch(()=>{}); return; }
  const a=API(); if(!a||!lid) return; fetch(a+'/api/marmelad/rate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({about:'rk3',lid,good}),credentials:'omit'}).catch(()=>{}); }

/* ── окно ── */
let W=null, FAB=null, BUSY=null;
/* 08.12: одна общая звезда Мармелада (new/tutorstar.js, TSTAR); без неё — прежняя */
const STAR=(px,c)=>{ try{ if(window.TSTAR) return TSTAR.html(px,c); }catch(e){} return '<svg viewBox="0 0 24 24" width="'+px+'" height="'+px+'" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.2 6.6 6.8 2.4-6.8 2.4L12 20.5l-2.2-6.6L3 11.5l6.8-2.4z"/></svg>'; };
const ICON=STAR(22);
function fab(){ if(FAB) return FAB; FAB=document.createElement('button'); FAB.type='button'; FAB.className='rk3t-fab'; FAB.setAttribute('aria-label','Мармелад'); FAB.title='Мармелад';
  FAB.innerHTML=ICON;   /* 03.12: одна звезда-логотип Мармелада на всём сайте — без подписи «Спросить» (решение автора) */ FAB.addEventListener('click',e=>{ if(DRAG){ DRAG=0; e.preventDefault(); return; } if(W&&W.classList.contains('on')&&!W.classList.contains('min')) close(); else open(); }); document.body.appendChild(FAB); fabMove(); return FAB; }
/* 27.12: звезду можно перетащить пальцем (или стрелками с клавиатуры) — прилипает к ближнему краю, место помнится в этом браузере.
   p={r:1|0 — правый край, y:0…1 — доля высоты между шапкой и нижней панелью}; нет записи — прежнее место из CSS */
let DRAG=0; const FK='rk3t_fab', root=document.documentElement;
function fabRange(){ const h=FAB.offsetHeight||48, hd=document.getElementById('hdr'), top=Math.max(8,Math.min(120,hd?hd.getBoundingClientRect().bottom:0)+8);
  const bar=[...document.querySelectorAll('.nav-bot,.pl-ctrl')].map(e=>e.getBoundingClientRect()).filter(r=>r.height>0&&r.height<120&&r.bottom>=innerHeight-4&&r.top>innerHeight/2).reduce((a,r)=>Math.min(a,r.top),innerHeight);
  return [top,Math.max(top,bar-h-10)]; }
function fabGet(){ try{ const p=JSON.parse(localStorage.getItem(FK)||'null'); return p&&p.y>=0&&p.y<=1?p:null; }catch(e){ return null; } }
function fabSet(l,t){ const s=FAB.style; s.setProperty('left',Math.round(l)+'px'); s.setProperty('top',Math.round(t)+'px'); s.setProperty('right','auto'); s.setProperty('bottom','auto','important'); }
function fabPlace(){ if(!FAB||FAB.hidden||FAB.classList.contains('drag')) return; const p=fabGet(); root.classList.toggle('rk3t-star',!p); if(!p) return;
  const [a,b]=fabRange(), w=FAB.offsetWidth||48; fabSet(p.r?root.clientWidth-w-10:10,a+(b-a)*p.y); }
function fabSave(l,t){ const [a,b]=fabRange(), w=FAB.offsetWidth; try{ localStorage.setItem(FK,JSON.stringify({r:l+w/2>root.clientWidth/2?1:0,y:+(b>a?Math.max(0,Math.min(1,(t-a)/(b-a))):1).toFixed(3)})); }catch(e){} fabPlace(); }
function fabMove(){ let s=null; const end=e=>{ if(!s) return; const m=s.m; s=null; FAB.classList.remove('drag'); if(!m) return; const r=FAB.getBoundingClientRect(); fabSave(r.left,r.top); if(e.type==='pointerup'){ DRAG=1; setTimeout(()=>{ DRAG=0; },80); } };
  FAB.addEventListener('pointerdown',e=>{ if(e.button) return; const r=FAB.getBoundingClientRect(); s={x:e.clientX,y:e.clientY,l:r.left,t:r.top,m:0}; try{ FAB.setPointerCapture(e.pointerId); }catch(_){} });
  FAB.addEventListener('pointermove',e=>{ if(!s) return; const dx=e.clientX-s.x, dy=e.clientY-s.y; if(!s.m&&Math.hypot(dx,dy)<8) return; s.m=1; FAB.classList.add('drag'); const [a,b]=fabRange();
    fabSet(Math.max(6,Math.min(root.clientWidth-FAB.offsetWidth-6,s.l+dx)),Math.max(a,Math.min(b,s.t+dy))); });
  FAB.addEventListener('pointerup',end); FAB.addEventListener('pointercancel',end); FAB.addEventListener('dragstart',e=>e.preventDefault());
  FAB.addEventListener('keydown',e=>{ const d={ArrowUp:[0,-32],ArrowDown:[0,32],ArrowLeft:[-innerWidth,0],ArrowRight:[innerWidth,0]}[e.key]; if(!d) return; e.preventDefault(); const r=FAB.getBoundingClientRect(); fabSave(r.left+d[0],r.top+d[1]); });
  window.addEventListener('resize',()=>fabPlace()); }
function panel(){ if(W) return W; W=document.createElement('section'); W.className='rk3t'; W.setAttribute('role','dialog'); W.setAttribute('aria-label','Мармелад');
  W.innerHTML=`<header class="rk3t-h"><div class="rk3t-ht"><b class="rk3t-brand">Мармелад</b><small data-where></small><small data-sees class="rk3t-sees"></small></div>
    <button type="button" class="rk3t-hb" data-new title="Новый разговор" aria-label="Новый разговор"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/></svg></button>
    <button type="button" class="rk3t-hb" data-x title="Закрыть" aria-label="Закрыть">×</button></header>
    <div class="rk3t-tabs" data-tabs hidden></div>
    <div class="rk3t-log" data-log role="log" aria-live="off" aria-label="Разговор"></div><div class="rk3t-sr" data-sr aria-live="polite" aria-atomic="true"></div>
    <div class="rk3t-chips" data-chips></div>
    <div class="rk3t-pv" data-pv hidden></div>
    <form class="rk3t-in" data-form><textarea rows="1" maxlength="600" placeholder="Спроси меня" aria-label="Вопрос Мармеладу"></textarea><button type="submit" class="rk3t-send" aria-label="Спросить"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>`;
  document.body.appendChild(W);
  W.querySelector('[data-x]').onclick=e=>{ e.preventDefault(); e.stopPropagation(); close(); };   /* 14.12: крестик закрывает только чат, задача остаётся */
  W.querySelector('[data-new]').onclick=()=>{ const C=ctx(), k=keyOf(C); fbFlush(); wdStop(); try{ const o=window.LUKA&&LUKA._open&&LUKA._open(); o&&o.dlg&&o.dlg.abort(); }catch(e){} LKM=null; if(BUSY) BUSY.abort(); if(k){ delete TH[k]; save(); } render(); };
  const f=W.querySelector('[data-form]'), ta=f.querySelector('textarea');
  const fit=()=>{ ta.style.height='auto'; ta.style.height=Math.min(120,ta.scrollHeight)+'px'; };
  ta.addEventListener('input',()=>{ fit(); f.classList.toggle('has',!!ta.value.trim()); });
  ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true})); } });
  f.addEventListener('submit',e=>{ e.preventDefault(); const v=ta.value.trim(); if(!v) return; const kb=document.activeElement===ta; ta.value=''; fit(); f.classList.remove('has'); ask(v,{}); if(kb&&!wide()){ try{ ta.focus({preventScroll:true}); }catch(_){} } });
  /* 14.12: голосовой ввод убран, пока не работает */
  W.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b) return; act(b); });
  W.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } });
  ta.addEventListener('focus',()=>{ setTimeout(()=>{ vvFit(); toEnd(); },250); });
  try{ if(window.visualViewport){ visualViewport.addEventListener('resize',vvFit); visualViewport.addEventListener('scroll',vvFit); } }catch(_){}
  return W; }
/* 15.12: телефон — экранная клавиатура сужает видимую область: окно ровно по ней, поле ввода и последний ответ остаются на виду */
function vvFit(){ if(!W||!W.classList.contains('on')) return; const v=window.visualViewport;
  if(!v||wide()||W.classList.contains('min')){ W.style.height=''; W.style.top=''; W.style.bottom=''; return; }
  const kb=Math.round(innerHeight-v.height-v.offsetTop)>80; if(kb){ W.style.top=v.offsetTop+'px'; W.style.height=v.height+'px'; W.style.bottom='auto'; toEnd(); } else { W.style.height=''; W.style.top=''; W.style.bottom=''; } }
function toEnd(){ try{ const l=W.querySelector('[data-log]'); l.scrollTop=l.scrollHeight; }catch(_){} }
let PHOTO=null;
function pv(err){ if(!W) return; const b=W.querySelector('[data-pv]'); b.hidden=!PHOTO&&!err;
  b.innerHTML=err?'<span class="rk3t-err">'+esc(err)+'</span>':''; }
function open(o){ o=o||{}; const C=ctx(); if(!C) return; if(o.L) L=o.L; else if(isTk(C)&&!L) L='А';
  panel(); const was=W.classList.contains('on'); if(!was) window.MarmaladeFX?.open(); W.classList.add('on'); W.classList.remove('min'); if(o.full!=null||!was) W.classList.toggle('full',!!o.full); document.documentElement.classList.toggle('rk3t-full',W.classList.contains('full'));
  if(W.classList.contains('full')&&!AIH()&&!FULLH){ try{ history.pushState({rk3tFull:1},'',location.href); FULLH=1; }catch(e){} } document.documentElement.classList.add('rk3t-open'); render(); vvFit(); if(window.AskOnce) AskOnce.load();   /* что уже отвечено — узнаём заранее, без карточки */
  if(isDz(C)&&tok()&&!(DZS[dzKey(C)]&&DZS[dzKey(C)].ld)) dzLoad(C).then(()=>{ if(W&&W.classList.contains('on')&&!BUSY) render(); });
  if(!o.q&&wide()) setTimeout(()=>{ try{ W.querySelector('textarea').focus({preventScroll:true}); }catch(e){} },60);
  track('open',{kind:C.kind,id:C.id||'x',k:C.k}); }
let FULLH=0;   /* во весь экран добавлена запись истории: «Назад» на телефоне закрывает окно, а не страницу */
function close(nav){ if(!W) return; fbFlush(); if(BUSY) BUSY.abort(); const full=W.classList.contains('full'); W.classList.remove('on','min','full'); document.documentElement.classList.remove('rk3t-open','rk3t-full');
  if(full&&nav!==false){ if(FULLH&&history.state&&history.state.rk3tFull){ FULLH=0; history.back(); } else if(AIH()) location.hash='#/'; } FULLH=0; }   /* назад — только своя запись истории; со страницы задачи не уходим */
window.addEventListener('popstate',()=>{ if(FULLH&&W&&W.classList.contains('full')){ FULLH=0; close(false); } });
function minimize(v){ if(W&&v) close(false); }   /* 14.12: свёрнутой полоски больше нет — окно уступает место, закрываясь (звезда остаётся) */
/* Мармелад открыл шаг, 3D или ушёл на другую страницу — окно уступает место (на телефоне сворачивается, на компьютере остаётся сбоку) */
function away(){ if(!W||!W.classList.contains('on')) return; if(W.classList.contains('full')){ W.classList.remove('full'); document.documentElement.classList.remove('rk3t-full'); FULLH=0; } if(document.querySelector('.t3d')) park(); else if(!wide()) minimize(true); }
/* ответ Мармелада в окно: {q — вопрос над ответом, pend — «думаю», live — текст по мере генерации, h — ответ с кнопками,
   hs — он же без кнопок (для истории), bind(el) — оживить кнопки, expect — ждём своей фразы (подсказка в поле), onText(фраза)} */
let LKM=null, EXPECT=null;
function lk(o){ const C=ctx(); if(!C) return; if(!W||!W.classList.contains('on')) open({q:1}); const T=thread(C); if(!T) return;
  if(o.q){ const pm=LKM&&LKM.m; if(pm&&pm.pend){ delete pm.pend; delete pm.hl; pm.h=pm.hs='<p><i>Прервано — отвечаю на новый вопрос.</i></p>'; pm.t='Прервано'; }   /* новый вопрос — прошлый «Думаю…» не висит */
    T.m.push({role:'me',t:o.q,q:o.q,w:whereLine(C)}); LKM=null; }
  let m=LKM&&LKM.T===T&&T.m[LKM.i]===LKM.m&&LKM.m.pend?LKM.m:null;
  if(!m){ T.m.forEach(x=>{ delete x.bind; }); m={role:'ai',t:'',loc:1,lk:1,rq:lastText()}; T.m.push(m); LKM={T,m,i:T.m.length-1}; }
  if(o.pend){ m.pend=1; m.h=''; if(!WD||WD.m!==m) wdStart(m); }
  else if(o.live!=null){ m.pend=1; m.hl=o.live; if(!WD||WD.m!==m) wdStart(m); }
  else { delete m.pend; delete m.hl; delete m.slow; delete m.fail; wdStop(); if(o.meta){ m.meta=o.meta; aint(o.meta); } m.ref=refOf(C); m.h=o.h||''; m.hs=o.hs!=null?o.hs:m.h; m.bind=o.bind||null; m.t=String(m.hs).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,1500); announce(m.t); }
  EXPECT=o.expect?{ph:o.expect,f:o.onText||null}:null;
  T.t=Date.now(); save(); render(); }
const lastText=()=>{ try{ const o=window.LUKA&&LUKA._open&&LUKA._open(); return o&&o.lastText?String(o.lastText).slice(0,600):''; }catch(e){ return ''; } };
/* ожидание ответа: через 6 с — «думаю над твоим шагом…», через 45 с — «Повторить» (окно не виснет, запрос прерывается, поздний ответ отбрасывается) */
let WD=null;
function wdStop(){ if(WD){ clearTimeout(WD.s); clearTimeout(WD.f); WD=null; } }
function wdUpd(m){ if(!W) return; const T=thread(ctx()), i=T?T.m.indexOf(m):-1; if(i>=0) upd(i,m,true); }
function wdStart(m){ wdStop(); WD={m,s:setTimeout(()=>{ if(m.pend&&!m.t&&!m.hl){ m.slow=1; wdUpd(m); } },6000),f:setTimeout(()=>{ if(m.pend) wdFail(m); },45000)}; }
function wdFail(m){ wdStop(); m.fail=1; if(!m.lk) m.err='Ответ не пришёл — связь или сервер подвисли.';
  try{ if(m.abortFn) m.abortFn(); else { const o=window.LUKA&&LUKA._open&&LUKA._open(); o&&o.dlg&&o.dlg.abort(); } }catch(e){}
  if(m.lk){ delete m.pend; delete m.hl; delete m.slow; LKM=null; save(); wdUpd(m); } }
const SRT=()=>W&&W.querySelector('[data-sr]'); let ANN='';
function announce(t){ const e=SRT(); if(!e) return; t=String(t||'').slice(0,500); if(!t||t===ANN) return; ANN=t; e.textContent=''; setTimeout(()=>{ e.textContent=t; },60); }
/* оценка ответа: 👍 уходит сразу, 👎 — после выбора причины (или через 20 с / при новом вопросе) */
let FBP=null;
const REAS=[['wrong','не то'],['unclear','непонятно'],['long','слишком длинно'],['simpler','дай подсказку проще'],['error','ошибка']];
function fbSend(m,v,r){ const o={t:m.kref||m.ref||refOf(ctx()),i:(m.meta&&m.meta.intent)||m.intent||'',v,r:r||''}; const rid=String((m.meta&&m.meta.rid)||m.lid||'').slice(0,64); if(/^[A-Za-z0-9_.:-]{1,64}$/.test(rid)) o.rid=rid; lab('agfb',o); }   /* id журнала с «#» сервер лаборатории не примет — тогда оценка уходит без rid, а не теряется целиком */
function fbFlush(){ if(!FBP) return; clearTimeout(FBP.tm); const m=FBP.m; FBP=null; if(m.fb&&!m.fb.sent){ m.fb.sent=1; fbSend(m,-1,m.fb.r||''); save(); const T=thread(ctx()), i=T?T.m.indexOf(m):-1; if(i>=0) upd(i,m,true); } }
function rateHTML(m,i){ const f=m.fb;
  if(!f) return `<div class="rk3t-rt" role="group" aria-label="Оцени ответ"><button type="button" class="rk3t-f ic" data-act="good" data-i="${i}" aria-label="Помогло" title="Помогло">👍</button><button type="button" class="rk3t-f ic" data-act="bad" data-i="${i}" aria-label="Не помогло" title="Не помогло">👎</button></div>`;
  if(f.v===1) return '<div class="rk3t-rt"><span class="rk3t-thx">👍 Спасибо!</span></div>';
  if(!f.sent) return `<div class="rk3t-rt why" role="group" aria-label="Что не так?"><span class="rk3t-thx">Что не так?</span>${REAS.map(([r,l])=>`<button type="button" class="rk3t-ch sm" data-act="why" data-r="${r}" data-i="${i}">${l}</button>`).join('')}</div>`;
  return '<div class="rk3t-rt"><span class="rk3t-thx">Спасибо, учту.</span></div>'; }
const dotsHTML=m=>`<div class="rk3t-dots" aria-label="Думаю"><i></i><i></i><i></i><span>${esc(m.wt||(m.slow?'думаю над твоим шагом…':'печатает…'))}</span></div>`;
const retryHTML=(m,i)=>(m.fail||m.err&&m.rq&&!m.links&&!m.loc)?`<div class="rk3t-acts"><button type="button" class="rk3t-a pri big" data-act="retry" data-i="${i}">Повторить</button></div>`:'';
function lkBind(){ if(!W) return; const C=ctx(), T=thread(C); if(!T) return;
  W.querySelectorAll('.rk3t-m.lkm').forEach(el=>{ const m=T.m[+el.dataset.i]; if(m&&m.bind&&!m.pend) try{ m.bind(el.querySelector('.lk-host')); }catch(e){ console.error(e); } });
  const ta=W.querySelector('textarea'); if(ta) ta.placeholder=EXPECT?EXPECT.ph:'Спроси меня'; }

function msgHTML(m,i,C){ if(m.role==='me') return `<div class="rk3t-m me"><p>${esc(m.t)}</p></div>`;
  if(m.lk) return `<div class="rk3t-m ai loc lkm${m.pend?' pend':''}" data-i="${i}">${m.fail?'<p class="rk3t-err">Ответ не пришёл — связь или сервер подвисли.</p>'+retryHTML(m,i):m.pend&&!m.hl?dotsHTML(m):`<div class="rk3t-txt lk-host">${m.pend?m.hl:m.bind?m.h:(m.hs||m.h)}</div>`}${!m.pend&&!m.fail&&m.t?rateHTML(m,i):''}</div>`;
  const acts=[]; (m.acts||[]).forEach((a,j)=>{
    if(a.do==='dz'){ const x=a.a; if(x.t==='show') acts.push(`<button type="button" class="rk3t-a pri" data-act="dz" data-i="${i}" data-j="${j}">Шаг ${x.step} на чертеже${x.points&&x.points.length?' · '+esc(x.points.slice(0,5).join(', ')):''}</button>`);
      if(x.t==='3d') acts.push(`<button type="button" class="rk3t-a pri d3" data-act="dz" data-i="${i}" data-j="${j}">${CUBE}3D${x.step?' · шаг '+x.step:''}</button>`);
      if(x.t==='ask') acts.push(`<a class="rk3t-a" href="#/ask/${encodeURIComponent(x.id||'')}">Вопрос передан — открыть</a>`); return; }
    if(a.do==='step'&&C&&(C.kind==='topic'||C.kind==='rk2')) acts.push(`<button type="button" class="rk3t-a pri" data-act="step" data-k="${a.k}">${a.k===0?'Открыть условие':'Открыть шаг '+a.k}</button>`);
    if(a.do==='show') acts.push(`<button type="button" class="rk3t-a" data-act="show" data-l="${esc(a.labels.join(' '))}">Показать на чертеже: ${esc(a.labels.join(', '))}</button>`);
    if(a.do==='3d'&&C&&C.d3) acts.push(`<button type="button" class="rk3t-a pri d3" data-act="d3" data-j="${esc(JSON.stringify(a))}">${CUBE}${esc(d3Label(a))}</button>`); });
  const done=!m.pend&&m.t;
  return `<div class="rk3t-m ai${m.pend?' pend':''}${m.loc?' loc':''}" data-i="${i}">
    ${m.t?`<div class="rk3t-txt">${m.dz?stepLinks(md(m.t)):md(m.t)}</div>`:m.pend?dotsHTML(m):''}
    ${m.ver&&!m.pend?'<p class="rk3t-ok" title="Каждое число и номер точки сверены с точным решением">✓ сверено с решением</p>':''}
    ${m.note&&!m.pend?`<p class="rk3t-note">${esc(m.note)}</p>`:''}
    ${m.err?`<p class="rk3t-err">${esc(m.err)}</p>`:''}${!m.pend?retryHTML(m,i):''}

    ${m.links?`<div class="rk3t-acts">${m.links.map(l=>`<a class="rk3t-a pri" href="${esc(l.href)}">${esc(l.l)}</a>`).join('')}</div>`:''}
    ${done&&acts.length?`<div class="rk3t-acts">${acts.join('')}</div>`:''}
    ${done&&!m.fail&&!m.probe?`<div class="rk3t-fb"><button type="button" class="rk3t-f" data-act="more" data-i="${i}">Подробнее</button><button type="button" class="rk3t-f" data-act="simpler" data-i="${i}">Проще</button></div>${rateHTML(m,i)}`:''}
  </div>`; }
function render(){ if(!W) return; const C=ctx(); setWhere(C);
  /* билет: вкладки задач А / Б / В */
  const tabs=W.querySelector('[data-tabs]');
  if(isTk(C)){ tabs.hidden=false; tabs.innerHTML=(C.qs||[]).map(q=>`<button type="button" class="${q.L===(L||'А')?'on':''}" data-act="tab" data-l="${q.L}">Задача ${q.L}</button>`).join(''); }
  else if(isDz(C)){ const st=DZS[dzKey(C)]||{}; tabs.hidden=!st.ld||!!dzGate(C); tabs.innerHTML=[['coach','Наводи подсказками'],['explain','Объясняй решение']].map(([v,l])=>`<button type="button" class="${(st.mode||'coach')===v?'on':''}" data-act="mode" data-v="${v}" title="${v==='coach'?'Сначала намёк, потом идея, потом решение — чтобы ты дошёл сам':'Объясняет решение шаг за шагом'}">${l}</button>`).join(''); }
  else { tabs.hidden=true; tabs.innerHTML=''; }
  /* проверки по фото нет (решение автора, 06.12) */
  const T=thread(C), log=W.querySelector('[data-log]'), gate=isDz(C)&&!lkHere()?dzGate(C):'';
  if(isDz(C)&&T&&!T.m.length){ const st=DZS[dzKey(C)]; if(st&&st.msgs&&st.msgs.length&&!T.srv){ T.srv=1; T.m=st.msgs.map(x=>x.from==='u'?{role:'me',t:x.text||'…',q:x.text}:{role:'ai',t:x.text,acts:dzActs(x.actions),lid:x.id,ver:x.verified,good:x.rate==null?undefined:x.rate,dz:1}); } }
  if(gate) log.innerHTML=gate;
  else if(!T||!T.m.length){ log.innerHTML=`<div class="rk3t-hi"><h2 class="rk3t-hello">Что разберём <span>сегодня?</span></h2></div>`; }   /* 14.12: пустой экран — одно приветствие по центру (макет владельца) */
  else { let lw=''; log.innerHTML=T.m.map((m,i)=>{ let sp=''; if(m.role==='me'&&m.w&&m.w!==lw){ lw=m.w; sp=`<div class="rk3t-sep"><span>${esc(m.w)}</span></div>`; } return sp+msgHTML(m,i,C); }).join(''); }
  W.querySelector('[data-form]').hidden=!!gate; W.querySelector('[data-chips]').hidden=!!gate;
  { const lm=log.lastElementChild, lr=lm&&lm.getBoundingClientRect(), br=log.getBoundingClientRect();   /* новый длинный ответ — с его начала, а не с конца */
    if(lm&&lm.classList.contains('ai')&&!lm.classList.contains('pend')&&lr.height>br.height-24) log.scrollTop=lr.top-br.top+log.scrollTop-20; else log.scrollTop=log.scrollHeight; }
  W.querySelector('[data-chips]').innerHTML=(C&&C.probe?[]:chips(C)).map(([l,q],i)=>`<button type="button" class="rk3t-ch" data-act="chip" data-i="${i}">${esc(l)}</button>`).join(''); lkBind();
  try{ window.PROBE&&PROBE.paint(W,C); }catch(e){} }   /* проба «реши сам» (probe.js): карточка над разговором */
function hiHTML(C){
  if(isSite(C)) return lkHere()?'<p><b>Спрашивай про этот шаг.</b></p><p>Отвечу сразу из разбора: что делаем, почему так, откуда каждая точка (коснись её на чертеже), как проверить себя; покажу на чертеже и в 3D. Чего нет в разборе — подскажу, как передать вопрос автору.</p>'
    :'<p><b>Чем помочь?</b></p><p>Открою задачу или вариант ДЗ, построю в 3D и на эпюре («построй натуральную величину AB»), объясню теорию, проведу защиту и подскажу, что повторить. Чего нет в материалах — подскажу, как передать вопрос автору.</p>';
  if(isDz(C)) return '<p><b>Веду тебя по твоему варианту '+esc(C.title.replace(/^.* · /,''))+'.</b></p><p>Спроси, где застрял: открою нужный шаг на чертеже, подсвечу точки, покажу в 3D. Каждое число в ответе сверяется с точным решением.</p>';
  if(C&&(C.kind==='rk2'||C.kind==='rk2x')) return '<p><b>Разберу с тобой эту задачу РК2, как преподаватель на консультации.</b></p><p>Спрашивай про любой шаг: что строим, почему так, как это начертить, чем другой способ лучше или хуже. Вижу задачу и шаг, на котором ты сейчас.</p>';
  return '<p><b>Разберу с тобой эту задачу, как преподаватель на консультации.</b></p><p>Спрашивай про любой шаг, линию или слово: что строим, зачем, почему именно так, как это начертить и что сказать на РК. Вижу твою задачу и шаг, на котором ты сейчас.</p>'+plusHTML(); }
/* 08.12: расширенный Мармелад (модель) — подарок заплатившим к РК3; без доступа — проверенные подсказки из разбора (сервер: /api/rk3/ask → src free).
   Одинаково для всех ветвей экспериментов. Сбой — без плашки, всё как раньше */
function plusHTML(){ return '';   /* 08.12: модель выключена (решение владельца) — плашки «улучшенный Мармелад» нет */
  try{ const pd=!!(window.RK3P&&RK3P.paid&&RK3P.paid());
  if(pd) return '<div class="rk3t-plus" role="note"><b>🎁 Улучшенный Мармелад (бета) — подарок к РК3</b><ul><li>свои вопросы любыми словами — отвечает модель и сверяет числа с твоей задачей</li><li>Мармелад в пробном РК3 и на шагах 7–11</li><li>помнит, где тебе было трудно, и объясняет иначе</li><li>до 150 вопросов в день</li></ul><p>Если ответ показался неточным — нажми 👎, проверенные подсказки работают всегда.</p></div>';
  return '<p class="rk3t-plus-f">Здесь — проверенные подсказки из разбора шага. Свои вопросы любыми словами разбирает улучшенный Мармелад — он в <a href="#/ng/rk3/buy">полной подготовке</a>.</p>'; }catch(e){ return ''; } }
/* ДЗ: вход, Мармелад выключен — вместо разговора карточка с одним действием */
function dzGate(C){ const st=DZS[dzKey(C)];
  if(!tok()||st&&st.login) return '<div class="rk3t-gate"><b>Войди, и начнём</b><p>Мармелад помнит, где ты застревал по этому варианту, и ведёт по шагам. Вход — тот же, что в личном кабинете.</p><button type="button" class="rk3t-a pri" data-act="login">Войти</button></div>';
  if(!st) return '<div class="rk3t-gate"><div class="rk3t-dots"><i></i><i></i><i></i></div></div>';
  if(st.err&&!st.ld) return '<div class="rk3t-gate"><b>Мармелад не ответил</b><p>'+esc(st.err)+'</p><button type="button" class="rk3t-a pri" data-act="reload">Попробовать ещё раз</button></div>';
  if(!st.on) return '<div class="rk3t-gate"><b>Мармелад по ДЗ сейчас выключен</b><p>Разбор твоего варианта — по шагам на странице. Застрял — задай вопрос автору.</p><a class="rk3t-a pri" href="#/ask">Задать вопрос</a></div>';
  return ''; }
/* 08.12: ответ печатается плавно, как у чат-ботов: целый кусок с сервера раскрывается по словам, курсор мигает до конца */
/* 08.12 (v2): печать без скачков — весь текст ответа сразу раскладывается на свои места (невидимым), слова проявляются по очереди.
   Уже напечатанное не сдвигается и не перерисовывается; окно подкручивается мягко, только когда новые слова уходят ниже края */
function typer(i,m){ let goal='',shown=0,raf=0,end=null,dirty=false,W_=[]; const rm=(()=>{ try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){ return false; } })();
  const wrap=()=>{ W_=[]; const log=W&&W.querySelector('[data-log]'), el=log&&log.querySelector('.rk3t-m[data-i="'+i+'"] .rk3t-txt'); if(!el) return;
    const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT), nodes=[]; while(tw.nextNode()) nodes.push(tw.currentNode);
    nodes.forEach(t=>{ const parts=t.nodeValue.split(/(\s+)/); if(parts.length<2&&!parts[0]) return; const f=document.createDocumentFragment();
      parts.forEach(p=>{ if(!p) return; if(/^\s+$/.test(p)){ f.appendChild(document.createTextNode(p)); return; } const sp=document.createElement('span'); sp.className='tw'; sp.textContent=p; f.appendChild(sp); W_.push(sp); });
      t.parentNode.replaceChild(f,t); });
    el.classList.add('typing'); for(let k=0;k<Math.min(Math.floor(shown),W_.length);k++) W_[k].classList.add('on','now'); };
  const follow=sp=>{ try{ const log=W.querySelector('[data-log]'), r=sp.getBoundingClientRect(), L=log.getBoundingClientRect(); const d=r.bottom-L.bottom+14; if(d>0) log.scrollTop+=Math.min(d,6); }catch(_){} };
  const tick=()=>{ raf=0; if(dirty){ dirty=false; m.t=goal; upd(i,m,true); wrap(); }
    const N=W_.length; if(shown<N){ const left=N-shown, s0=Math.floor(shown); shown=Math.min(N,shown+Math.max(.35,Math.min(2.5,left/28))); for(let k=s0;k<Math.floor(shown);k++) W_[k].classList.add('on'); if(W_[Math.floor(shown)-1]) follow(W_[Math.floor(shown)-1]); }
    if(dirty||shown<W_.length){ raf=requestAnimationFrame(tick); return; } if(end){ const f=end; end=null; f(); } };
  return { set(t){ t=String(t||''); if(t===goal) return; goal=t; if(rm||typeof requestAnimationFrame!=='function'){ m.t=goal; upd(i,m); return; } dirty=true; if(!raf) raf=requestAnimationFrame(tick); },
    done(f){ end=f; if(!raf){ if(rm||typeof requestAnimationFrame!=='function'){ const g=end; end=null; g(); } else raf=requestAnimationFrame(tick); } } }; }
function upd(i,m,keep){ if(!W) return; const log=W.querySelector('[data-log]'), el=log.querySelector('.rk3t-m[data-i="'+i+'"]'); const near=!keep&&log.scrollHeight-log.scrollTop-log.clientHeight<80, st0=log.scrollTop;
  if(el){ const t=document.createElement('div'); t.innerHTML=msgHTML(m,i,ctx()); el.replaceWith(t.firstElementChild); lkBind(); } else render();
  if(near) log.scrollTop=log.scrollHeight; else if(keep) log.scrollTop=st0; }

function act(b){ const C=ctx(), a=b.dataset.act, T=thread(C);
  if(a==='chip'){ const c=chips(C)[+b.dataset.i]; if(!c) return;
    if(c[2]&&c[2].indexOf('lk:')===0){ if(BUSY){ BUSY.abort(); BUSY=null; } EXPECT=null; try{ LUKA.pick(c[2].slice(3),c[0]); }catch(e){ console.error(e); } return; }
    if(c[2]==='gd:open'){ EXPECT=null; try{ GUIDE.open(c[0]); }catch(e){ console.error(e); } return; }
    if(c[2]==='gd:review'){ try{ GUIDE.review(); }catch(e){} return; }
    if(!c[1]){ const ta=W.querySelector('textarea'); ta.value='Я думаю, что '; ta.focus(); return; } ask(c[1],{label:c[0],chip:1}); return; }
  if(a==='tab'){ L=b.dataset.l; render(); return; }
  if(a==='login'){ try{ localStorage.setItem('lk_ret',JSON.stringify('/new/'+(location.hash||''))); }catch(_){} location.href='../lk/#/login'; return; }
  if(a==='reload'&&isDz(C)){ delete DZS[dzKey(C)]; dzLoad(C).then(render); render(); return; }
  if(a==='mode'&&isDz(C)){ const st=DZS[dzKey(C)]; if(!st||st.mode===b.dataset.v) return; st.mode=b.dataset.v; render(); TU().req('POST','/api/tutor/mode',{dz:C.dz,n:C.n,mode:st.mode}).catch(()=>{}); track('mode',{v:st.mode}); return; }
  if(a==='unphoto'){ PHOTO=null; pv(); return; }
  if(a==='dzstep'){ dzAct({t:'show',step:+b.dataset.step}); return; }
  if(a==='dz'){ const m=T&&T.m[+b.dataset.i], x=m&&m.acts&&m.acts[+b.dataset.j]; if(x) dzAct(x.a); return; }
  if(a==='step'){ const k=+b.dataset.k; if(C&&C.go){ C.go(k-1); track('step',{k}); if(!wide()) minimize(true); setTimeout(render,50); } return; }
  if(a==='show'){ show(b.dataset.l.split(' ')); if(!wide()) minimize(true); return; }
  if(a==='d3'){ let j=null; try{ j=JSON.parse(b.dataset.j); }catch(_){} if(d3(j)) park(); return; }
  const i=+b.dataset.i, m=T&&T.m[i]; if(!m) return;
  if(a==='retry'){ const pv=T.m[i-1], q=m.rq||(pv&&pv.q); if(!q) return; const label=pv&&pv.role==='me'?pv.t:q; T.m.splice(pv&&pv.role==='me'?i-1:i,pv&&pv.role==='me'?2:1); save(); render(); ask(q,{label,chip:1,retry:1}); return; }   /* убираем неудавшуюся пару — повторный ответ не дублируется */
  if(a==='more'){ ask('Объясни подробнее, по шагам, что ты сейчас сказал.',{label:'Подробнее',chip:1}); return; }
  if(a==='simpler'){ ask('Не понял. Объясни то же самое проще — через пространство, по одному действию.',{label:'Проще',chip:1}); return; }
  if(a==='good'||a==='bad'){ if(m.fb&&m.fb.sent) return; fbFlush(); m.good=a==='good'?1:0; track('rate',{good:m.good}); rate(m.lid,a==='good',m.dz);
    if(a==='good'){ m.fb={v:1,sent:1}; fbSend(m,1,''); } else { m.fb={v:-1,r:''}; FBP={m,tm:setTimeout(fbFlush,20000)}; }
    save(); upd(i,m,true); return; }
  if(a==='why'){ if(!m.fb||m.fb.sent) return; const r=b.dataset.r; m.fb.r=r; fbFlush(); upd(i,m,true);
    if(r==='simpler') ask('Дай подсказку проще: коротко, по одному действию, без сложных слов.',{label:'Подсказка проще',chip:1});
    else if(r==='unclear') ask('Не понял. Объясни иначе — другими словами и с другой стороны.',{label:'Объясни иначе',chip:1}); } }

/* 3D: открыть модель задачи с тем, что назвал Мармелад. Имена — точки, прямые, плоскости, поверхности (TASK3D сам знает, что есть что) */
const CUBE='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9.2"/></svg>';
const VIEWN={front:'спереди',top:'сверху',home:'общий вид',axis:'вдоль оси'};
function d3Label(a){ const p=[]; if(a.names&&a.names.length) p.push(a.names.slice(0,4).join(', '));
  if(a.along) p.push('вдоль '+a.along.join('')); else if(a.edge) p.push(a.edge+' ребром'); else if(a.view&&VIEWN[a.view]) p.push(VIEWN[a.view]);
  return 'Показать в 3D'+(a.k!=null?(a.k?' · шаг '+a.k:' · условие'):'')+(p.length?': '+p.join(' · '):''); }
function d3(a){ const C=ctx(); if(!C||!C.d3) return false; a=a||{};
  const o={by:'tutor',names:a.names||[],cap:a.cap}; if(a.k!=null) o.k=a.k;
  if(a.along) o.view={along:a.along}; else if(a.edge) o.view={edge:a.edge}; else if(a.view) o.view=a.view;
  const ok=C.kind==='ticket'?C.d3(L||'А',o):C.d3(o); track('d3',{n:o.names.length,v:a.view||(a.along?'along':a.edge?'edge':''),ok:ok?1:0}); return ok; }

/* пока открыто 3D — окно Мармелада уходит в сторону (не закрывает управление моделью), после закрытия 3D возвращается с тем же разговором */
let PARK=null; const upd0=()=>{ try{ const l=W.querySelector('[data-log]'); l.scrollTop=l.scrollHeight; }catch(_){} };
function park(){ if(!W) return; clearInterval(PARK); W.classList.add('park'); let seen=false;   /* rk3t-open остаётся: кнопка «Спросить» не всплывает поверх 3D */
  PARK=setInterval(()=>{ const on=!!document.querySelector('.t3d'); if(on){ seen=true; return; } if(!seen) return; clearInterval(PARK); PARK=null;
    if(W){ W.classList.remove('park','min'); if(W.classList.contains('on')) document.documentElement.classList.add('rk3t-open'); upd0(); } },400);
  setTimeout(()=>{ if(PARK&&!seen){ clearInterval(PARK); PARK=null; if(W) W.classList.remove('park'); } },3000); }

/* подсветить подписи на чертеже: текст подписи мигает, чертёж прокручивается в вид */
function show(labels){ const C=ctx(); let root=null;
  if(C&&C.kind==='ticket') root=document.querySelector('[data-q="'+(L||'А')+'"] .rk3-fig')||document.querySelector('[data-q="Б"] .rk3-fig');
  else if(C&&C.kind==='rk2') root=document.querySelector('#rkpEpx');
  else root=document.querySelector('#rk3Sol .rk3-fig');
  if(!root) return; const set=new Set(labels.map(x=>x.trim())), hit=[];
  root.querySelectorAll('text').forEach(t=>{ if(set.has(t.textContent.trim())) hit.push(t); });
  document.querySelectorAll('.rk3t-hl').forEach(x=>x.classList.remove('rk3t-hl'));
  hit.forEach(t=>t.classList.add('rk3t-hl'));
  const r=root.getBoundingClientRect(); if(r.top<0||r.bottom>innerHeight) root.scrollIntoView({block:'center',behavior:'smooth'});
  setTimeout(()=>hit.forEach(t=>t.classList.remove('rk3t-hl')),6500); track('show',{n:hit.length}); }

let DUP=null;
/* петля обучения: agint — какое намерение и какая стратегия у ответа (reply_id), agsug — нажато продолжение-подсказка. Текста нет */
let LASTI=null;
function aint(me){ try{ const rid=me&&me.rid; if(!rid) return; LASTI={i:String(me.intent||'').slice(0,24),rid:String(rid).slice(0,64)}; const o={i:LASTI.i,rid:LASTI.rid,st:String(me.strat||'').slice(0,10),sg:(me.sug||[]).length}; if(me.t) o.t=String(me.t).slice(0,60); lab('agint',o); }catch(_){} }
/* 19.12: петля обучения на живом Мармеладе — сервер (/api/rk3/ask, /api/tutor/chat) выбрал стиль ответа и прислал reply_id показа:
   agint с ним (исход — первая сверка шага после ответа), 👍/👎 — agfb с тем же reply_id; ref — шаг 'rk3:<тема>:<номер>' (майнинг по темам) */
function liveMeta(m,j){ if(!j||!j.reply_id) return; m.meta={rid:String(j.reply_id).slice(0,64),intent:j.intent||''}; if(j.ref) m.kref=String(j.ref).slice(0,60); aint({rid:m.meta.rid,intent:m.meta.intent,strat:j.style||'',t:m.kref||''}); }
function agq(C,q,o){ lab('agq',{t:refOf(C),i:'',n:String(q||'').length,ch:o.chip?1:0}); if(o.chip&&LASTI) lab('agsug',{i:LASTI.i,rid:LASTI.rid}); }
function ask(q,o){ o=o||{}; let C=ctx(); if(!C) return; if(!W||!W.classList.contains('on')) open({q:1}); C=ctx();
  /* первый СВОЙ вопрос: одна карточка согласия на весь сайт (ask-once.js); ответил — этот же вопрос уходит сам */
  if(window.AskOnce&&!o.chip&&!o.btn&&!o.gated&&!EXPECT&&!C.probe&&AskOnce.state()==null){ AskOnce.ensure(q).then(()=>ask(q,Object.assign({},o,{gated:1}))); return; }
  { const n=Date.now(); if(DUP&&DUP.q===q&&n-DUP.t<900&&!o.retry) return; DUP={q,t:n}; }   /* двойной тап — один вопрос */
  /* проба «реши сам» (probe.js): пока решает — без подсказок; сервер тоже не узнает о вопросе */
  if(C&&C.probe){ const T=thread(C); if(T){ T.m.push({role:'me',t:o.label||q},{role:'ai',probe:1,t:'Это проба «реши сам» — сейчас без подсказок, так видно, чему ты уже научился. Сверь ответ, и я разберу с тобой всё, что захочешь.'}); save(); render(); } return; }
  fbFlush(); if(!EXPECT) agq(C,q,o);
  if(BUSY){ BUSY.abort(); BUSY=null; }
  /* ждём своей фразы (объясни сам, ответ на вопрос защиты) */
  if(EXPECT){ const e=EXPECT; EXPECT=null; if(e.f){ lk({q:o.label||q,pend:1}); try{ e.f(q); }catch(er){ console.error(er); } return; } if(lkHere()&&!(isDz(C)&&PHOTO)){ LUKA.input(q,o.label); return; } }
  /* у чертежа (задача, тетрадь, ДЗ) — Мармелад: шаг, точки, команды, движок сайта; что он не знает — сам спросит Мармелада (вошедшим) или модель */
  if(lkHere()&&(isSite(C)||isDz(C))&&!(isDz(C)&&PHOTO)){ try{ if(LUKA.input(q,o.label)) return; }catch(e){ console.error(e); } }
  if(isSite(C)) return askSite(C,q,o);
  if(isDz(C)) return askDz(C,q,o);
  /* РК: переходы и команды сайта («защита точек дз 5», «открой вариант 7») — сразу; остальное — Мармеладу */
  try{ const a=window.MM&&MM.ask(q,{where:location.hash}); if(a&&a.auto&&/^(route|site|cam)$/.test(a.via||'')){ mmPost(a,o.label||q); return; } }catch(e){}
  const T=thread(C); T.t=Date.now();
  const hist=[]; for(let j=0;j+1<T.m.length;j++){ const a=T.m[j], b=T.m[j+1]; if(a.role==='me'&&b.role==='ai'&&b.t&&!b.loc&&!b.err) hist.push({q:a.q||a.t,a:b.t.slice(0,1500)}); }
  T.m.push({role:'me',t:o.label||q,q,w:whereLine(C)}); const m={role:'ai',t:'',pend:1,rq:q,ref:refOf(C)}; T.m.push(m); const i=T.m.length-1; render();
  const ctl=typeof AbortController==='function'?new AbortController():null; BUSY=ctl; const t0=Date.now(); m.abortFn=()=>{ try{ ctl&&ctl.abort(); }catch(e){} }; wdStart(m);
  const TY=typer(i,m), fin0=()=>{ wdStop(); delete m.pend; delete m.slow; delete m.abortFn; if(BUSY===ctl) BUSY=null; save(); { let same=true; try{ const C2=ctx(); same=!!C2&&keyOf(C2)===keyOf(C); }catch(e){} if(same) upd(i,m); else render(); }   /* задачу сменили во время ответа: журнал и заголовок — на текущую, а не на ту, где спросили */ announce(m.err||m.t); }, fin=()=>{ if(!m.t){ fin0(); return; } const g=m.t; TY.set(g); TY.done(()=>{ m.t=g; fin0(); }); };
  /* сбой модели, бюджет, выключатель — без слов «недоступен»: ответ из разбора этого шага, а нет его — подсказка, где смотреть */
  const fallback=why=>{ const t=local(q,C); if(t){ m.t=t; m.loc=1; } else if(why) m.err=why; else { m.t='Это разобрано в «Как начертить и почему» к шагу — открой его под чертежом. А если спросишь про конкретную точку или линию, отвечу точнее.'; m.loc=1; }
    /* без модели «покажи в 3D» всё равно открывает модель на этом шаге */
    if(C.d3&&ASK3D.test(q)){ m.acts=[{do:'3d'}]; setTimeout(()=>{ if(d3({})) park(); },250); }
    fin(); };
  track('ask',{kind:C.kind,id:C.id||'x',k:C.k,chip:o.label?1:0});
  /* сервер без согласия не зовёт модель (needConsent): вопрос кнопкой — спрашиваем один раз и повторяем; отказ — ответ из разбора, без напоминаний */
  const AO=window.AskOnce; let agreed=false;
  const send=()=>{ agreed=!!(AO&&AO.yes()); return ask0(C,q,hist.slice(-6),ctl?ctl.signal:undefined,txt=>{ delete m.wt; TY.set(txt); },w=>{ m.wt=w; upd(i,m); }); };
  send().catch(e=>{ if(!(AO&&!agreed&&e&&e.data&&e.data.needConsent&&AO.state()!=='no')) throw e; wdStop(); return AO.ensure(q).then(v=>{ if(v!=='yes') throw e; wdStart(m); return send(); }); }).then(j=>{ delete m.wt;
    if(j.error&&!j.answer){ fallback(j.error); return; }
    m.t=j.answer||m.t; m.acts=j.actions||[]; m.lid=j.lid||null; liveMeta(m,j); if(j.note) m.note=j.note; if(j.src&&j.src!=='model'&&j.src!=='cache') m.loc=1;   /* ответ из данных шага (сервер, без модели) — как ответ из разбора, но с 👍/👎 */   /* лимит дня и т. п. — ответ всё равно есть, из разбора шага; пометка мелко */
    if(!m.t){ m.t='Не нашёл точного ответа. Спроси иначе — например, про конкретную точку или линию на чертеже.'; }
    if(j.partial) m.t+='\n\n_(ответ оборвался — спроси «продолжи»)_'.replace(/_/g,'');
    if(C.d3&&ASK3D.test(q)&&!(m.acts||[]).some(x=>x&&x.do==='3d')) m.acts=(m.acts||[]).concat([{do:'3d'}]);   /* 08.12: ответ без модели (гость) — «покажи в 3D» всё равно открывает модель */
    let d3now=false; { const a3=(m.acts||[]).find(a=>a.do==='3d'); if(a3&&(o.d3||ASK3D.test(q))&&C.d3){ d3now=true; setTimeout(()=>{ if(d3(a3)) park(); },250); } }   /* 3D — сразу, не дожидаясь, пока допечатается ответ */
    const acts=m.acts, g=m.t; m.acts=[]; TY.set(g); TY.done(()=>{ m.t=g; m.acts=acts; fin0(); after(); });
    track('ans',{ms:Date.now()-t0,cut:j.cut||0}); function after(){
    const sh=(m.acts||[]).find(a=>a.do==='show');
    /* S4: SAP v1 — проверенный сервером показ на чертеже через камеру (new/sap.js); без камеры — как раньше, подсветка подписей */
    if(j.scene&&j.scene.length&&window.SAP&&SAP.run&&window.CAM) setTimeout(()=>SAP.run(j.scene.filter(a=>a.do!=='step'),{show,root:()=>document.querySelector('#rk3Sol .rk3-fig')}),200); else if(sh&&wide()) setTimeout(()=>show(sh.labels),200);
    /* просили показать в пространстве — модель открывается сама (окно Мармелада на телефоне сворачивается) */
    const a3=(m.acts||[]).find(a=>a.do==='3d'); if(!d3now&&a3&&(o.d3||ASK3D.test(q))&&C.d3) setTimeout(()=>{ if(d3(a3)) park(); },250); } },
  e=>{ if(e&&e.name==='AbortError'){ if(!m.t&&!m.fail) m.t='(остановлено)'; fin(); return; }
    const st=e&&e.status, d=e&&e.data||{};
    if(st===401){ const t=d.kicked?'':local(q,C); if(t){ m.t=t; m.loc=1; } m.err=d.kicked?e.message:t?'':'Этот шаг — в полной подготовке к РК3.'; m.links=d.kicked?[{l:'Войти',href:'../lk/#/login'}]:t?[]:[{l:'Открыть доступ',href:'#/ng/rk3/buy'}]; try{ localStorage.setItem('lk_ret',JSON.stringify('/new/'+(location.hash||''))); }catch(_){} fin(); return; }
    if(st===402||(st===429&&d.pay)){ const t=local(q,C); m.t=t||''; m.loc=t?1:0; m.err=st===402?'Мармелад по этому шагу — в полной подготовке к РК3.':e.message; m.links=[{l:'Открыть доступ',href:'#/ng/rk3/buy'}]; fin(); return; }
    fallback(d.needConsent||d.quiet||!st||st>=500?'':e.message); }); }

/* вне задачи: движок сайта (MM.ask) сразу, иначе — старшая модель потоком (MM.deep), ответ сверен ядром сайта */
function askSite(C,q,o){ const label=o.label||q;
  let a=null; try{ a=window.MM&&MM.ask(q,{where:location.hash}); }catch(e){ console.error(e); }
  if(a&&(a.conf||0)>=0.45){ mmPost(a,label); track('ask',{kind:'site',via:a.via||''}); return; }
  if(!window.MM){ lk({q:label,h:'<p>Не знаю точно. <a href="#/ask">Спросить владельца</a>?</p>'}); return; }
  lk({q:label,pend:1}); const ctl=typeof AbortController==='function'?new AbortController():null; const my={abort(){ try{ ctl&&ctl.abort(); }catch(e){} }}; BUSY=my;
  MM.deep(q,{signal:ctl?ctl.signal:undefined,onDelta:t=>{ if(BUSY===my) lk({live:'<p>'+esc(t)+'</p>'}); }}).then(x=>{ if(BUSY!==my) return; BUSY=null; if(x&&!x.aborted) mmPost(x,''); },()=>{ if(BUSY===my){ BUSY=null; lk({h:'<p>Нет связи. Спроси ещё раз.</p>'}); } });
  track('ask',{kind:'site',via:'deep'}); }
function mmPost(a,label){ const cb=(x,qq)=>{ if(x) mmPost(x,qq||''); }, h='<b>'+esc(a.t||'')+'</b>'+MM.html(a);
  lk({q:label||'',h,hs:h.replace(/<div class="mm-act[\s\S]*$/,''),bind:el=>{ MM.bind(el,a,cb); el.querySelectorAll('[data-mm],a[href^="#"]').forEach(b=>b.addEventListener('click',()=>setTimeout(away,60))); }});
  if(a.auto){ try{ MM.run(a.auto,cb); }catch(e){} if(/^(go|pt|stage|train|sheet|measure)$/.test(a.auto.t)) setTimeout(away,80); } }
/* ДЗ: один запрос — целый ответ агента; первое «покажи на чертеже» выполняется само, 3D — если о нём просили */
function askDz(C,q,o){ const st=DZS[dzKey(C)];
  if(!tok()){ const g=dzGate(C); lk({q:o.label||q,h:g,hs:'<p>Нужен вход.</p>'}); return; }
  if(!st||!st.ld){ dzLoad(C).then(()=>{ const s2=DZS[dzKey(C)]; if(s2&&s2.ld) askDz(C,q,o); else lk({q:o.label||q,h:dzGate(C)||'<p>Мармелад не ответил. Спроси ещё раз.</p>'}); }); return; }
  { const g=dzGate(C); if(g){ lk({q:o.label||q,h:g,hs:g}); return; } }
  const T=thread(C); T.t=Date.now(); const photo=PHOTO; PHOTO=null; pv();
  T.m.push({role:'me',t:(photo?'📷 ':'')+(o.label||q),q,w:whereLine(C)}); const m={role:'ai',t:'',pend:1,dz:1,rq:q,ref:refOf(C),wt:photo?'Смотрю твой лист и сверяю с решением…':'Думаю и сверяю с решением…'}; T.m.push(m); const i=T.m.length-1; render();
  const tk={}; BUSY={abort(){ tk.dead=1; if(!m.t) m.t='(остановлено)'; delete m.pend; BUSY=null; save(); upd(i,m); }}; const my=BUSY, t0=Date.now();
  const fin=()=>{ delete m.pend; delete m.wt; if(BUSY===my) BUSY=null; save(); upd(i,m); };
  track('ask',{kind:'dz',id:C.dz,k:C.step||0,chip:o.label?1:0,ph:photo?1:0});
  dzAsk(C,q,photo).then(j=>{ if(tk.dead) return; m.t=j.answer||'Не нашёл точного ответа. Спроси иначе — про конкретный шаг или точку.'; m.acts=j.actions; m.lid=j.lid; m.ver=j.ver; liveMeta(m,j); fin(); track('ans',{ms:Date.now()-t0});
      /* что агент сделал инструментами (открыть шаг, подсветить, 3D) — выполняется по порядку, как он решил */
      const run=j.actions.filter(a=>a.a.t!=='ask'); setTimeout(async()=>{ for(const a of run){ await Promise.resolve(TU()&&TU().act(a.a)).catch(()=>{}); }
        if(run.some(a=>a.a.t==='3d')) park(); else if(run.length&&!wide()) minimize(true); },200); },
    e=>{ if(tk.dead) return; const d=e&&e.data||{};
      if(e.status===401){ st.login=true; st.ld=0; T.m.splice(i-1,2); fin(); render(); return; }
      /* без согласия и без российской модели: вопрос кнопкой — спросим один раз и повторим; после отказа — спокойный ответ без напоминаний */
      if(d.needAiConsent){ const AO=window.AskOnce, no=()=>{ m.t='Не знаю точно — открой нужный шаг в разборе на странице.'; m.links=[{l:'Задать вопрос',href:'#/ask'}]; fin(); };
        if(!AO||o.gated2) return no(); if(AO.yes()) AO.reset();
        AO.ensure(q).then(v=>{ if(v!=='yes') return no(); T.m.splice(i-1,2); fin(); askDz(C,q,Object.assign({},o,{gated2:1})); }); return; }
      if(photo&&!PHOTO){ PHOTO=photo; pv(); }
      m.err=e&&e.message||'Не получилось спросить.'; if(d.budget) m.links=[{l:'Задать вопрос',href:'#/ask'}]; fin(); }); }

/* ── связь со страницей ── */
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-rk3t]'); if(!b) return; e.preventDefault(); e.stopPropagation();
  const k=b.dataset.rk3t, C=ctx(); if(!C) return;
  if(k==='open'){ open(); return; }
  if(k==='how'){ const d=document.querySelector('#rk3Sol .rk3-x'); if(d){ const on=!d.open; d.open=on; try{ localStorage.setItem('rk3x',on?'1':'0'); }catch(_){} if(on) d.scrollIntoView({block:'start',behavior:'smooth'}); } return; }
  if(k==='L'){ open({L:b.dataset.l}); return; }
  const c=chips(C)[ROWQ[k]]; if(c&&c[1]) ask(c[1],{label:c[0],btn:1}); else open(); },true);
function sync(){ const C=ctx(); if(AIH()&&C&&!(W&&W.classList.contains('on'))){ open({full:1}); return; }
  if(fabHere(C)){ fab(); FAB.hidden=false; FAB.classList.toggle('row',C.kind==='topic'); fabPlace(); } else if(FAB){ FAB.hidden=true; root.classList.remove('rk3t-star'); }
  if(!C){ if(W&&W.classList.contains('on')) close(); return; }
  /* первый показ шага мог случиться раньше, чем загрузился этот файл, — строка кнопок дописывается на место */
  if(C.kind==='topic'){ const sol=document.querySelector('#rk3Sol'), tx=sol&&sol.querySelector('.rkp-solt'); if(tx&&!sol.querySelector('.rk3t-row')) tx.insertAdjacentHTML('afterend',rowHTML(C)); }
  if(isTk(C)&&!(C.qs||[]).some(q=>q.L===L)) L='А';
  if(W&&W.classList.contains('on')&&!BUSY) render(); else if(W&&W.classList.contains('on')) setWhere(C); }
let PG0=pageKey();
window.addEventListener('hashchange',()=>{ if(W&&W.classList.contains('full')&&!AIH()) close(false);   /* ушли с #/ai — окно во весь экран закрывается */
  const k=pageKey(); if(k!==PG0&&W&&W.classList.contains('min')&&!/^#\/(ng|ig)\/rk/.test(location.hash||'')){ const a=PG0.replace(/\/\d+$/,''), b=k.replace(/\/\d+$/,''); if(a!==b||!lkHere()) close(); } PG0=k; setTimeout(sync,60); });
document.addEventListener('click',e=>{ if(!/^#\/ng\/rk2\/x/.test(location.hash||'')||W&&W.contains(e.target)) return; setTimeout(sync,80); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&W&&W.classList.contains('on')) close(); });
window.RK3T={one:true,lk,away,sync,open,close,ask,rowHTML,show,ctx,_:{md,local,chips,whereText,segments:null}};   /* ctx — askteach.js: что прикрепить к вопросу преподавателю */
setTimeout(sync,300);
})();
