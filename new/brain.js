/* Мармелад — общий движок ответов (копия /new/). Им пользуются главная (agent.js) и облачко у чертежа (luka.js): один персонаж —
   одни и те же ответы. Без модели и без сервера.
   • текст вопроса → норма: строчные, ё→е, синонимы студентов (luka-lib.json syn), корни слов без окончаний;
   • тип вопроса (почему / что делать / где / числа / ошибка / термин / проверь / дальше / с чего начать);
   • подписи точек в вопросе (A′, 5″, 12);
   • заготовки luka-lib.json по месту (where: «ng4:13:3», «ng4:*:*», «task:70:*», «*»), словарь GLOSS;
   • match(текст, ответы, контекст) → {best, alts, conf 0…1};
   • route(текст) → действие на главной: задача тетради, вариант ДЗ, тетрадь ИГ;
   • answer(текст) → ответ главной {t, d, sources, actions} | null — у каждого ответа есть источник;
   • память вкладки: последние 5 реплик (sessionStorage mm_talk) и где студент застрял (localStorage mm_stuck).
   BRAIN.ready — обещание: заготовки загружены. */
(function(){
'use strict';
var LIB={syn:{},replies:[]};
var ready=(function(){try{var src=document.currentScript&&document.currentScript.src||location.href;
  return fetch(new URL('luka-lib.json?v=4',src)).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j) LIB={syn:j.syn||{},replies:j.replies||[]};return LIB;}).catch(function(){return LIB;});}
  catch(e){return Promise.resolve(LIB);}})();
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};

/* ── норма текста ── */
var END=/(иями|ями|ами|ого|ему|ому|ыми|ими|ией|ия|ие|ий|ый|ой|ая|яя|ое|ее|ые|ов|ев|ей|ам|ям|ах|ях|ом|ем|ую|юю|ешь|ет|ут|ют|ит|ат|ят|ть|ся|сь|а|я|о|е|ы|и|у|ю|ь)$/;
function stem(w){var s=w;for(var i=0;i<2&&s.length>4;i++){var t=s.replace(END,'');if(t===s||t.length<3) break;s=t;}return s;}
var STOP={};('и в во на а но не ни что это как так то же ли бы ты я мне у к с со по за из от до о об при для или да ну вот там тут где вообще просто '+
  'такое такой какой какая какие мой моя мое мои его ее их все всё он она они оно был была было будет есть надо нужно можно').split(' ').forEach(function(w){STOP[w]=1;});
function norm(text){var raw=String(text||'').toLowerCase().replace(/ё/g,'е');
  var toks=raw.replace(/[^a-zа-я0-9′″‴'"₀-₉π]+/gi,' ').split(' ').filter(Boolean).map(function(t){return (LIB.syn&&LIB.syn[t])||t;});
  return {raw:raw,toks:toks,stems:toks.filter(function(t){return !STOP[t];}).map(stem)};}

/* ── тип вопроса ── */
var INT={
  why:['почему','зачем','смысл','для чего','откуда','обоснова','с чего бы','логик','какой смысл'],
  what:['что дела','что тут','что здесь','как дела','как постро','как сдела','объясн','поясн','не поним','непонят','не понял','не поняла','не вдупля','что происход','что значит этот шаг','что вообще','как это'],
  show:['где','покаж','показ','найди','найти','на чертеж','какая точк','какую точк','какой точк','не вижу','подсвет'],
  nums:['скольк','числ','координат','размер','мм','радиус','расстоян','длин','высот','глубин','значени'],
  mistake:['ошиб','не сход','не получ','неправильн','не туда','криво','не так','косяк','не совпада','промах','переделы'],
  term:['что такое','что знач','это что','определени','термин','как называ','что за'],
  check:['провер','правильно ли','верно ли','так ли','как понять что'],
  next:['дальше','следующ','потом','что после'],
  hint:['с чего нач','подскаж','намек','намёк','застрял','не знаю как','с чего']};
function intents(n){var out={};for(var k in INT){var s=0;INT[k].forEach(function(w){if(n.raw.indexOf(w)>=0) s=Math.max(s,w.length>5?1:0.8);});if(s) out[k]=s;}return out;}
function labelsIn(raw){var m=String(raw).match(/(?:^|[^a-zа-я])([a-zа-я]?\d{1,2}|[a-z][₀-₉0-9]?)(?=[′″'"]|\s|$|[,.?!])/gi)||[];
  return m.map(function(x){return x.replace(/^[^a-zа-я0-9]/i,'').toLowerCase();});}

/* ── заготовки и словарь ── */
function globRe(g){return new RegExp('^'+String(g).split('*').map(function(x){return x.replace(/[.+?^${}()|[\]\\]/g,'\\$&');}).join('.*')+'$');}
/* тип варианта по месту «ng5:13:4» — для заготовок с полем type */
function typeAt(src){var m=/^(\w+):(\d+)/.exec(src||'');if(!m||!window.DZR) return null;try{var t=DZR.typeOf(m[1],+m[2]);return t&&t.code||null;}catch(e){return null;}}
function libFor(src){src=src||'*';var ty;return (LIB.replies||[]).filter(function(r){if(![].concat(r.where||'*').some(function(w){return w==='*'||globRe(w).test(src);})) return false;
  if(r.type){if(ty===undefined) ty=typeAt(src);return ty===r.type;}return true;});}
function strip(h){return String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();}
function kwOf(s){return norm(strip(s)).stems;}
/* слова-обманки («объясни нормально» — не про нормаль) в словарь не идут: new/mm/talk.js */
function gloss(text,max){try{return window.GLOSS?GLOSS.find(window.MMTALK&&String(text).length<400?MMTALK.clean(text):text,max||1):[];}catch(e){return [];}}
/* ответ из словаря и из заготовки — в общем виде ответа (источник обязателен) */
function fromGloss(g){return {id:'term:'+g.t,q:'Что такое «'+g.t.replace(/\s*\(.*\)$/,'')+'»?',a:'<b>'+esc(g.t)+'.</b> '+g.d,intent:'term',kw:[],
  sources:[{kind:'gloss',label:'словарь: '+g.t.replace(/\s*\(.*\)$/,'')}]};}
function fromLib(r){return {id:'lib:'+r.id,q:r.q,a:r.a,intent:r.intent||'what',btn:r.btn===true,kw:kwOf(r.q+' '+r.a+' '+(r.kw||[]).join(' ')),
  sources:[{kind:'lib',label:'заготовка: '+r.id}]};}

/* ── уверенность: тип вопроса + совпадение слов + точки из вопроса ──
   R — ответы места (у каждого id, q, a, kw, intent?); c — {labels} */
var HI=0.55, MID=0.3;
function match(text,R,c){c=c||{};var n=norm(text), I=intents(n), labs=labelsIn(n.raw), labels=(c.labels||[]).map(function(x){return String(x).toLowerCase();});
  /* термин спросили напрямую — словарь знает термины всего курса, не только этого шага */
  var gl=null;var f=gloss(text,1);if(f.length&&(I.term||n.stems.length<=4)) gl=f[0];
  var ov=function(r){return r.kw&&r.kw.length?n.stems.filter(function(w){return w.length>2&&r.kw.indexOf(w)>=0;}).length:0;};
  /* сильная заготовка (≥ 2 общих корня) важнее словаря: «как получаются проекции точки» — развёрнутый ответ, а не определение */
  var pre=R.filter(function(r){return r.id.indexOf('lib:')===0&&(!I.term||r.intent==='term');}).map(function(r){return {r:r,o:ov(r)};}).filter(function(x){return x.o>=2;}).sort(function(a,b){return b.o-a.o;})[0];
  if(pre) return {best:pre.r,alts:[],conf:0.8,why:'lib'};
  if(gl){var id='term:'+gl.t, r0=R.filter(function(x){return x.id===id;})[0]||fromGloss(gl);return {best:r0,alts:[],conf:0.9,why:'term'};}
  var sc=R.map(function(r){var base=r.intent||r.id.split(':')[0], s=(I[base]||0)*0.6;s+=Math.min(0.35,ov(r)*0.09);
    if(labs.length&&(base==='show'||base==='what')&&labs.some(function(l){return labels.indexOf(l)>=0;})) s+=0.25;
    return {r:r,s:s};}).sort(function(a,b){return b.s-a.s;});
  if(!sc.length) return {best:null,alts:[],conf:0};
  /* покрытие: сколько слов вопроса мы вообще узнали. Длинный вопрос про своё с одним «почему» — не про этот шаг */
  var known={};R.forEach(function(r){(r.kw||[]).forEach(function(w){known[w]=1;});});
  var meaningful=n.stems.filter(function(w){return w.length>2;}), hit=meaningful.filter(function(w){return known[w]||Object.keys(INT).some(function(k){return INT[k].some(function(x){return x.indexOf(w)===0||w.indexOf(x.split(' ')[0])===0;});});}).length;
  var cover=meaningful.length?hit/meaningful.length:1, top=sc[0], gap=top.s-(sc[1]?sc[1].s:0);
  var conf=Math.max(0,Math.min(1,top.s+(gap>0.25?0.1:0)));
  if(meaningful.length>4&&cover<0.5) conf*=cover+0.2;
  return {best:top.r,alts:sc.slice(0,3).filter(function(x){return x.s>0.05;}).map(function(x){return x.r;}),conf:conf,intents:Object.keys(I)};}

/* ── действия на главной: номер задачи, вариант ДЗ, тетрадь ИГ ── */
var hz=function(id,n){try{if(typeof HDZ==='function') return HDZ(id,n);}catch(e){}return '#/'+id+(n!=null?'/'+n:'');};
var hn=function(a,b,c){try{if(typeof H==='function') return H(a,b,c);}catch(e){}return '#/'+[a,b,c].filter(function(x){return x!=null;}).join('/');};
var short=function(s,n){s=strip(s);return s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s;};
function route(q){var s=String(q||'').toLowerCase().replace(/ё/g,'е').replace(/[,.!?]/g,' ').replace(/\s+/g,' ').trim(), out=[];if(!s) return null;
  /* вариант ДЗ: «вариант 12 дз 5», «дз 5 вариант 12», «дз5 в12», «5 дз 12 вар» */
  /* «дз 5» важнее «5 дз»: во фразе «вариант 7 дз 5» иначе берётся «7 дз» (ошибка, найдена сценарием показа 30.11.2026) */
  var dz=/(?:^|\s)(?:дз|домашк\S*|домашн\S* задани\S*)\s*№?\s*(\d)(?!\d)/.exec(s)||/(?:^|\s)()(\d)\s*(?:-?е|-?ое)?\s*дз(?:\s|$)/.exec(s),
    vr=/(?:вариант\S*|вар|в)\s*\.?\s*№?\s*(\d{1,2})(?!\d)/.exec(s), subj=/начерт|\bнг\b/.test(s)?'ng':/инж|\bиг\b|график/.test(s)?'ig':'';
  if(dz&&vr&&window.DZR){var num=+(dz[1]||dz[2]), n=+vr[1];
    ['ng','ig'].forEach(function(c){if(subj&&subj!==c) return;var d=DZR.get(c+num);if(!d||!DZR.has(d.id,n)) return;var ty=null;try{ty=DZR.typeOf(d.id,n);}catch(e){}
      out.push({kind:'variant',dz:d.id,n:n,t:(c==='ng'?'Начерт':'Инж. графика')+' · ДЗ №'+num+', вариант '+n,d:short((ty&&ty.name)||d.title||'',110),
        actions:[{label:'Открыть разбор',href:hz(d.id,n),pri:true},{label:'Методичка',href:hz(d.id)}],sources:[{kind:'solver',label:'решатель: '+d.id+'/'+n,href:hz(d.id,n)}]});});
    if(out.length) return out;}
  /* тетрадь ИГ: «задание 7 иг», «тетрадь иг 7» */
  var ig=/(?:иг|инж\S*|график\S*)\D{0,12}(\d{1,2})(?!\d)|(?:задани\S*)\s*№?\s*(\d{1,2})\D{0,6}(?:иг|инж)/.exec(s);
  if(ig&&!dz&&/тетрад|задани/.test(s)){var k=+(ig[1]||ig[2]), W=window.IG_WB||[], w=W.filter(function(x){return +x.n===k||+x.id===k;})[0];
    if(w||k) return [{kind:'igwb',n:k,t:'Тетрадь ИГ · задание '+k,d:w?short(w.t||w.title||w.q||'',110):'',actions:[{label:'Открыть задание '+k,href:hn('ig','wb',k),pri:true}],sources:[{kind:'site',label:'тетрадь ИГ, задание '+k,href:hn('ig','wb',k)}]}];}
  /* задача тетради начерта: «задача 47», «№47», «47» */
  var m=/^(?:задач\S*\s*|номер\s*)?№?\s*(\d{1,2})$/.exec(s)||(!dz&&!vr?/задач\S*\s*№?\s*(\d{1,2})(?!\d)/.exec(s):null);
  var wb=null;try{wb=window.WB3||(typeof WB3!=='undefined'?WB3:null);}catch(e){}
  if(m&&wb){var t=wb.get(+m[1]);if(t) return [{kind:'task',n:+m[1],t:'Задача №'+m[1],d:short(t.q,120),actions:[{label:'Открыть задачу №'+m[1],href:hn('ng','tasks',+m[1]),pri:true}],
    sources:[{kind:'site',label:'тетрадь начерта, задача '+m[1],href:hn('ng','tasks',+m[1])}]}];}
  return null;}

/* ── фильтр честности (../server/lib/tutor/honesty.js — тот же файл, что на сервере) для ответов без модели.
   ans — {a: html, sources}; o.texts/o.src — тексты-источники (шаг разбора, словарь); заготовкам числа запрещены (числа — из решателя).
   → {ok, verdict, text, sources}. Нет файла — ответ показывается как есть (источник у него всё равно есть) ── */
function vet(ans,o){o=o||{};var H=window.HONESTY, plain=strip(ans.a||ans.d||'');if(!H) return {ok:true,verdict:'verified',sources:ans.sources||[]};
  var lib=(ans.sources||[]).some(function(x){return x.kind==='lib';});
  var F=H.facts({points:o.points||[],steps:o.steps||0,texts:(o.texts||[]).concat(lib?[]:[plain]),src:(o.src||[]).concat(lib?[]:[((ans.sources||[])[0]||{}).label||'решение']),numbersFromTexts:!lib});
  if(lib) F.texts.push({t:plain,src:((ans.sources||[])[0]||{}).label,st:new Set(plain.toLowerCase().split(/[^a-zа-яё]+/).filter(function(w){return w.length>=5;}).map(function(w){return w.slice(0,6);}))});
  var r=H.reviewSync(plain,F);
  return {ok:r.verdict==='verified'||r.verdict==='general',verdict:r.verdict,text:r.text,sources:ans.sources||[],F:F,plain:plain};}

/* ── «как сверено»: разметка ответа по фразам — зелёное (сверено), красное (не сошлось — вырезается), серое (общий совет).
   Тот же фильтр (HONESTY), что режет ответ. parts(text, F) → [{s, cls, claims:[{kind, what, ok}]}]; marked(text, F) → HTML ── */
var KIND={number:'число',point:'точка',label:'точка',step:'шаг',method:'способ',vis:'видимость',rel:'отношение'};
function parts(text,F){var H=window.HONESTY;if(!H) return [];return H.sentences(String(text||'')).map(function(x){var r=H.check(x.s,F), cs=r.claims;
  var cls=!r.ok?'bad':cs.some(function(c){return c.ok===true;})?'ok':'gen';
  return {s:x.s,cls:cls,claims:cs.map(function(c){return {kind:c.kind,what:c.what,ok:c.ok==null?null:c.ok};}),why:!r.ok?(r.bad[0]&&r.bad[0].why):null};});}
function marked(text,F){var P=parts(text,F);if(!P.length) return esc(text);
  var line=function(c){return '<li><i>'+(c.ok===true?'✓':c.ok===false?'✗':'·')+'</i><span>'+esc(KIND[c.kind]||c.kind)+' <b>'+esc(c.what)+'</b> — '+(c.ok===true?'есть в решении':c.ok===false?'не сходится с решением':'нечем проверить')+'</span></li>';};
  var all=[];P.forEach(function(p){p.claims.forEach(function(c){all.push(c);});});
  return '<p class="hns-raw">'+P.map(function(p){return '<span class="hns-'+p.cls+'">'+esc(p.s)+'</span>';}).join(' ')+'</p>'+
    (all.length?'<ul class="hns-why">'+all.slice(0,10).map(line).join('')+'</ul>':'<p class="hns-why">Чисел и подписей нет — общий совет, сверять нечего.</p>');}

/* ── ответ главной: действие → заготовка → словарь. Ответа без источника нет ── */
function answer(q){q=String(q||'').trim();if(q.length<2) return null;
  var r=route(q);if(r&&r.length){var a=r[0];
    /* вариант есть у обоих предметов — две кнопки разбора с названием предмета */
    if(r.length>1) return {t:a.t.replace(/^[^·]+·\s*/,''),d:r.map(function(x){return '<b>'+esc(x.t.split(' · ')[0])+'</b> — '+esc(x.d);}).join('<br>'),k:a.kind,
      actions:r.map(function(x){return {label:x.t.split(' · ')[0]+': разбор',href:x.actions[0].href,pri:true};}),sources:[].concat.apply([],r.map(function(x){return x.sources;}))};
    return {t:a.t,d:esc(a.d),k:a.kind,actions:a.actions,sources:a.sources};}
  if(q.length<3||/^\d+$/.test(q)) return null;
  var R=libFor('*').map(fromLib), m=match(q,R,{});
  if(m.best&&(m.why==='lib'||m.why==='term')){var b=m.best, v=vet(b);if(!v.ok) return null;   /* не прошёл фильтр — не показываем */
    return {t:m.why==='term'?b.q.replace(/^Что такое «(.*)»\?$/,'$1'):b.q,d:b.a.replace(/^<b>[^<]*<\/b>\s*/,m.why==='term'?'':'$&'),k:m.why,sources:b.sources,verdict:v.verdict};}
  return null;}

/* ── память вкладки ── */
var SS={get:function(k,d){try{var v=sessionStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{sessionStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
/* реплика: {q, a (текст без разметки), src — место} — храним 5 последних */
function remember(q,a,src){var L=SS.get('mm_talk',[]);L.push({q:String(q||'').slice(0,200),a:strip(a).slice(0,240),src:src||'home',t:Date.now()});SS.set('mm_talk',L.slice(-5));}
function recent(){return SS.get('mm_talk',[]);}
/* застрял: место (ng4:13:3) — сколько раз спрашивал; где был последним — для «вернуться» на главной */
function stuck(src,href,label){if(!src) return;var M=LS.get('mm_stuck',{});var x=M[src]||{n:0};x.n++;x.t=Date.now();if(href) x.h=href;if(label) x.l=label;M[src]=x;
  var keys=Object.keys(M).sort(function(a,b){return M[b].t-M[a].t;}).slice(0,20), o={};keys.forEach(function(k){o[k]=M[k];});LS.set('mm_stuck',o);}
function lastStuck(){var M=LS.get('mm_stuck',{}), k=Object.keys(M).sort(function(a,b){return M[b].t-M[a].t;})[0];return k?Object.assign({src:k},M[k]):null;}

window.BRAIN={ready:ready,lib:function(){return LIB;},norm:norm,stem:stem,intents:intents,labelsIn:labelsIn,libFor:libFor,gloss:gloss,fromGloss:fromGloss,fromLib:fromLib,kw:kwOf,
  strip:strip,esc:esc,match:match,route:route,answer:answer,vet:vet,parts:parts,marked:marked,remember:remember,recent:recent,stuck:stuck,lastStuck:lastStuck,HI:HI,MID:MID};
})();
