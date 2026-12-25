/* ═══ Мармелад · поиск по смыслу без сети (MMSMART) — для new/mm/engine.js и node-тестов ═══
   1. norm(q) — нормализация: регистр, ё, π₁→п1, жаргон и синонимы студентов («натуралка», «лнн», «штамп», «протыкает п1»…),
      исправление опечаток по словарю курса (Дамерау–Левенштейн), корни слов (лёгкий стеммер).
   2. index(units) — BM25F по юнитам карты знаний: название+ключи (вес 3) и текст (вес 1).
   3. intent(q) — намерение: что такое · как · почему · показать · сайт · ошибки · защита · не по курсу · пустой вопрос.
   4. decide(q, ctx) — поиск + сигналы страницы (ДЗ открытой страницы) + порог уверенности:
        answer  — уверен: один ответ;
        clarify — не уверен: один уточняющий вопрос с 2–3 кнопками-темами;
        unknown — не по курсу / нечего сказать: честное «не знаю».
   5. brief(text) — первые 1–3 предложения (до ~260 знаков): дальше — по кнопке «Подробнее».
   Без DOM и сети: в браузере — window.MMSMART, в node — require('new/mm/smart.js'). */
(function(root){
'use strict';
var low=function(s){ return String(s==null?'':s).toLowerCase().replace(/ё/g,'е'); };
/* язык реплик (new/mm/talk.js): слова-обманки и мат в поиск не идут — «объясни нормально» не про нормаль */
var TALK=root.MMTALK||null; if(!TALK&&typeof require==='function') try{ TALK=require('./talk.js'); }catch(e){}
var cl=function(q){ return TALK?TALK.clean(q):q; };

/* ── жаргон и синонимы: [образец, замена] — применяются к нижнему регистру до разбиения на слова ── */
var SYN=[
  [/π\s*[₁1]|пи\s*1|\bp1\b|\bп\s?1\b/g,' п1 '],[/π\s*[₂2]|пи\s*2|\bp2\b|\bп\s?2\b/g,' п2 '],[/π\s*[₃3]|пи\s*3|\bp3\b|\bп\s?3\b/g,' п3 '],
  [/натурал\S*\s+величин\S*|натуралк\S*|нвеличин\S*|(^|\s)н\.?\s?в\.?(?=\s|$)|истин+\S*\s+(длин|величин|размер)\S*|настоящ\S*\s+(длин|размер)\S*/g,' натуральная величина '],
  [/(^|\s)лнн(?=\s|$)/g,' линия наибольшего наклона '],
  [/комплексн\S*\s+чертеж\S*|эпюр\S*\s+монж\S*/g,' эпюр '],
  [/(^|\s)штамп\S*/g,' основная надпись '],
  [/штрих\s?-?\s?пунктир\S*|штрихпунктир\S*/g,' осевая линия штрихпунктирная '],
  [/невидим\S*\s+(контур|лини|ребр)\S*/g,' штриховая линия невидимый контур '],
  [/(протыка|втыка|прокалыва)\S*\s+(п1|п2|п3|плоскост\S*\s+проекц\S*|плоскост\S*\s+(п1|п2|п3))/g,' след прямой $2 '],
  [/(протыка|втыка|прокалыва|встреча)\S*/g,' пересечение точка пересечения '],
  [/сферами|сфер\S*\s*-?\s*посредник\S*/g,' способ сфер посредников '],
  [/приложух\S*|приложени\S*|\bапк\b/g,' приложение установить '],
  [/инж\S*\s*граф\S*|инжиграф\S*|инжграф\S*|(^|\s)инжа(?=\s|$)/g,' иг инженерная графика '],
  [/(^|\s)начерт(?:а|у|ом|е)?(?=\s|$)|начертательн\S*/g,' нг '],
  [/домашк\S*|домашн\S*\s+задани\S*|(^|\s)дзшк\S*/g,' дз '],
  [/рубежк\S*|рубежн\S*\s+контрол\S*/g,' рк '],
  [/(^|\s)препод\S*/g,' преподаватель '],
  [/контур\S*\s+поверхност\S*|очертани\S*/g,' очерк '],
  [/какая\s+(точка\s+)?видн\S*|что\s+видно|видн\S*\s+а\s+как\S*\s+нет/g,' видимость '],
  [/(разрез\S*|резать|разрезать|рассечь)\s+(конус|цилиндр|сфер|шар)\S*\s*(наискосок|наклонн\S*|под углом)?|(конус|цилиндр|сфер|шар)\S*\s+(разрез\S*|резать|разрезать|рассечь)\S*\s*(наискосок|наклонн\S*|под углом)?/g,' сечение поверхности $2$4 плоскостью '],
  [/развернуть|разверн\S*/g,' развертка '],
  [/точк\S*\s+на\s+(поверхност\S*\s+)?(конус|цилиндр|сфер|шар|тор|поверхност)\S*/g,' точка на поверхности $2 '],
  [/(повернуть|поверн\S*)/g,' вращение '],
  [/(перейти|переход\S*)\s+на\s+нов\S*\s+плоскост\S*(\s+проекц\S*)?|нов\S*\s+плоскост\S*\s+проекц\S*/g,' замена плоскостей проекций '],
  [/тонк\S*\s+(вертикальн\S*\s+)?лини\S*\s+между\s+проекц\S*|вертикальн\S*\s+лини\S*\s+между\s+проекц\S*/g,' линия связи '],
  [/(какие|какую|как\S*)\s+точк\S*\s+(строить\s+)?(первыми|сначала|в первую очередь)/g,' опорные точки '],
  [/превратил\S*\s+в\s+(линию|прямую|отрезок)|выродил\S*|сжал\S*\s+в\s+(линию|прямую)/g,' вырожденная проекция проецирующая '],
  [/косяк\S*|накосяч\S*|ляп\S*/g,' ошибки '],
  [/(^|\s)(чо|че|чё|шо|што)(?=\s|$)/g,' что '],
  [/(^|\s)щас(?=\s|$)/g,' сейчас '],[/(^|\s)плз|(^|\s)пж(?=\s|$)|пожалуйста/g,' '],
  [/(^|\s)пл-?т[ьи](?=\s|$)/g,' плоскость '],[/(^|\s)пов-?т[ьи](?=\s|$)/g,' поверхность '],
  [/(^|\s)тел(?:ефон|ик|ефоне|ике)\S*/g,' телефон '],[/(^|\s)комп(?:е|а|ьютер\S*)?(?=\s|$)/g,' компьютер '],
  [/сро[кч]\S*\s+сдач\S*|когда\s+сдавать|дедлайн\S*/g,' сроки дз '],
  [/(^|\s)3\s?д(?=\s|$)|(^|\s)3d(?=\s|$)|трехмер\S*|объемн\S*/g,' 3d '],
  [/шпаргалк\S*|зубр\S*/g,' запоминаю '],
  [/(^|\s)рк\s?-?\s?(\d)/g,' рк рк$2 '],
  [/(^|\s)дз\s?-?\s?№?\s?(\d)/g,' дз $2 '],[/(^|\s)(\d)\s?-?(?:е|ое|ая)?\s?дз/g,' дз $2 '],
  [/(^|\s)(двух|двум|двумя|две|два|обе|обеих)(?=\s|$)/g,' два '],[/(^|\s)(трех|трем|тремя|три)(?=\s|$)/g,' три '],
  [/(^|\s)(лежит|лежат|лежать|находится|находятся|сидит)(?=\s)/g,' принадлежит '],
  [/плоскост\S*\s+частн\S*\s+положени\S*|виды\s+плоскост\S*|как\S*\s+бывают\s+плоскост\S*/g,' классификация плоскостей частного положения '],
  [/(цилиндр|конус|сфер|шар|призм|пирамид|тор)\S*\s+(пересека\S*|пересечени\S*)\s+(с\s+)?(цилиндр|конус|сфер|шар|призм|пирамид|тор)\S*/g,' линия пересечения поверхностей $1 $4 '],
  [/штриховат\S*|штриховк\S*|заштрихов\S*/g,' штриховка '],
  [/(короче|длиннее|меньше|искаж\S*)\s+(чем\s+)?(на самом деле|в жизни|в реальности|в пространстве)|искажа\S*\s+длин\S*/g,' натуральная величина длина отрезка '],
  [/(^|\s)метод\S*/g,' способ '],
  [/профильн\S*\s+проекц\S*\s+точк\S*/g,' третья проекция точки '],
  [/(^|\s)(угл|угла|углы|углов|углом|углу|углам|углами)(?=\s|$)/g,' угол '],
  [/(^|\s)(на|в)\s+(этом\s+|данном\s+|том\s+|\d+\s*-?м\s+)?шаге(\s+\d+)?(?=\s|$)/g,' '],
  [/(^|\s)на\s+(эпюр\S*|чертеж\S*|комплексн\S*\s+чертеж\S*)(?=\s|$)/g,' '],
  [/изометри\S*|диметри\S*|аксонометри\S*/g,' аксонометрическая проекция изометрия '],
  [/(куда|где|когда)\s+(\S+\s+)?сдава\S*|сдава\S*\s+(\S+\s+)?(куда|когда)/g,' сроки дз где мои дз '],
  [/штрих(и|ов|а|ами)?\s+(у|над|возле|при)\s+\S+|(один|одним|два|двумя|три|тремя|двойн\S*)\s+штрих\S*/g,' штрихи у точек '],
  [/треугольник\S*/g,' плоскость треугольник '],
  [/что\s+ты\s+(умеешь|можешь|знаешь)|(^|\s)ты\s+кто(?=\s|$)/g,' кто ты '],
  [/(^|\s)вар(?=\s|$)/g,' вариант '],[/поменять|изменить|переключ\S*/g,' сменить '],
  [/(вопрос\S*|написать|спросить)\s+(преподу|преподавател\S*|автор\S*|владел\S*|человек\S*|живому)/g,' спросить владельца ']
];
/* слова, которые не говорят о предмете — не ищутся */
var STOP={};
('и в во на с со к ко по о об от до за из у а но же ли бы то это этот эта эти тот та те так как что где когда зачем почему откуда куда какой какая какие каким какое каков '+
 'чем чего кто мне меня мой моя мои мы ты тебя твой вы вас он она они его ее их я не нет да ну вот вообще просто ещё еще уже очень тут здесь там можно нужно надо есть был быть будет '+
 'для при про или либо если чтобы ведь блин слушай скажи подскажи объясни расскажи покажи помоги пожалуйста хочу хотел могу может такое такой значит это всё все весь '+
 'найти найди построить построй делать сделать решать решить определить определи сам сама сами самый между через под над перед после '+
 'этом этой этого этим эту этот эта эти этих том той данном данной '+
 'узнать узнаю проверить посадить поставить дальше потом понимаю понял поняла понять понятно непонятно нужен нужна нужны нужно работает называется называют называть бывают бывает выглядит выглядят '+
 'получается получилось получится выходит выходят '+
 'тебе тебя ли вопрос вопросы тема теме правильно обычно вообще типа короче ладно окей ок хорошо спасибо пример например какой-то')
  .split(' ').forEach(function(w){ STOP[w]=1; });
var SHORT={'дз':1,'рк':1,'иг':1,'нг':1,'3d':1,'п1':1,'п2':1,'п3':1,'нв':1,'а3':1,'а4':1,'рк1':1,'рк2':1,'рк3':1,'тор':1,'шаг':1,'вид':1};

/* ── лёгкий стеммер: срез окончаний, корень не короче 3 букв ── */
var END=['иями','ями','ами','ией','ием','иях','иям','ого','его','ому','ему','ыми','ими','ой','ей','ий','ый','ая','яя','ое','ее','ые','ие','ых','их','ую','юю',
  'ов','ев','ам','ям','ах','ях','ом','ем','ию','ия','ие','ии','ей','ешь','ет','ут','ют','ят','ит','ат','ишь','ем','им','ть','ти','ться','тся','сь','ся','ла','ло','ли','л',
  'а','я','о','е','ы','и','у','ю','ь','й'];
END.sort(function(a,b){return b.length-a.length;});
function stem(w){ w=low(w); if(w.length<=3||/\d/.test(w)) return w;
  if(/(ться|тся)$/.test(w)) w=w.replace(/(ться|тся)$/,''); else if(/(ся|сь)$/.test(w)&&w.length>5) w=w.slice(0,-2);
  for(var i=0;i<END.length;i++){ var e=END[i]; if(w.length-e.length>=3&&w.slice(-e.length)===e){ w=w.slice(0,-e.length); break; } }
  if(w.length>7) w=w.slice(0,7);
  return w; }
function words(t){ return low(t).replace(/[^a-zа-я0-9]+/g,' ').trim().split(/\s+/).filter(Boolean); }
function stems(t,keepStop){ return words(t).filter(function(w){ return keepStop||!STOP[w]; }).filter(function(w){ return w.length>2||SHORT[w]; }).map(stem); }

/* ── опечатки: Дамерау–Левенштейн с отсечкой ── */
function dl(a,b,max){ if(Math.abs(a.length-b.length)>max) return max+1; var d=[],i,j; for(i=0;i<=a.length;i++){ d[i]=[i]; } for(j=0;j<=b.length;j++) d[0][j]=j;
  for(i=1;i<=a.length;i++){ var mn=max+1; for(j=1;j<=b.length;j++){ var c=a[i-1]===b[j-1]?0:1; d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1); if(d[i][j]<mn) mn=d[i][j]; } if(mn>max) return max+1; }
  return d[a.length][b.length]; }
/* исправляем только в слова-термины курса (из названий и ключей тем) и только если корень слова курсу неизвестен:
   «конкурирущие» → «конкурирующие», но «понять» не станет «поднять» */
/* начало слова для сравнения: безударные гласные путают чаще всего («пасредник», «гаризонталь») — а=о, е=и */
var vow=function(t){ return t.replace(/о/g,'а').replace(/[еи]/g,'и'); };
function fixWord(w,X){ var V=X.V, cache=X.cache; if(w.length<4||V[w]||STOP[w]||/\d/.test(w)||TALK&&TALK.isDecoy(w)) return w; if(cache[w]!=null) return cache[w];
  var st=stem(w); if(X.idf[st]!=null){ cache[w]=w; return w; }
  for(var sw in STOP){ if(sw.length>=6&&sw[0]===w[0]&&dl(w,sw,1)<=1){ cache[w]=sw; return sw; } }
  /* короткое слово (4 буквы): одна правка и общее начало из 3 букв («слет» → «след») */
  var max=w.length>=9?2:1, best=w, bd=max+1, bf=0, pre=w.length<5?3:2, wp=vow(w.slice(0,pre));
  for(var k in V){ if(k.length<4||vow(k.slice(0,pre))!==wp) continue; var x=dl(w,k,max); if(x<bd||x===bd&&V[k]>bf){ bd=x; best=k; bf=V[k]; } }
  if(bd>max) best=w; cache[w]=best; return best; }

/* ── нормализация: жаргон → словарь курса → опечатки ── */
/* набрано в английской раскладке («yf rfrjv» → «на каком»): латиница без кириллицы → перевод по клавишам, если вышли слова курса */
var EN='qwertyuiop[]asdfghjkl;\'zxcvbnm,.`', RU='йцукенгшщзхъфывапролджэячсмитьбюё';
function layout(q,X){ var t=low(q); if(/[а-я]/.test(t)||!/[a-z]{3,}/.test(t)||/\b[a-z]\s*\(|\b[a-z]{1,2}\d|https?:/.test(t)) return q;
  var r=t.replace(/[a-z\[\];',.`]/g,function(c){ var i=EN.indexOf(c); return i>=0?RU[i]:c; });
  if(!X) return r; var W=stems(r), ok=W.filter(function(w){ return X.idf[w]!=null||STOP[w]; }).length, all=words(r).filter(function(w){ return STOP[w]||X.idf[stem(w)]!=null; }).length;
  return all*2>=words(r).length||ok*2>=W.length&&W.length?r:q; }
function syn(s){ s=' '+s+' '; for(var i=0;i<SYN.length;i++) s=s.replace(SYN[i][0],SYN[i][1]); return s; }
function norm(q,X){ q=cl(layout(q,X)); var s=syn(low(q).replace(/[«»"“”„()?!,.;:]+/g,' ').replace(/\s+/g,' '));
  if(X&&X.V){ var ch=0, W=words(s).map(function(w){ var f=fixWord(w,X); if(f!==w) ch=1; return f; }); s=W.join(' ');
    /* второй проход жаргона — только если исправили опечатку («натуралная величена» → «натуральная величина») */
    if(ch) s=syn(s); }
  var seen={}; return words(s).filter(function(w){ if(seen[w]) return false; seen[w]=1; return true; }).join(' '); }

/* ── намерение ── */
var INT=[
  ['define',/(^|\s)(что такое|что значит|что означает|что это|это что|что за|определени|как называ|что называ\S*|называется|это$|что есть)/],
  ['how',/(^|\s)(как\s+(найти|построить|постро|определить|опред|получить|провести|решать|решить|делать|сделать|строить|отлич|проверить|понять|задают|задать|работает|начать|правильно|рисовать|изобраз|узнать)|алгоритм|по шагам|порядок|с чего начать|на пример\S*)/],
  ['example',/(^|\s)(на пример\S*|пример\S*|покажи как)/],
  ['calc',/(^|\s)(какая|какой|какие|что)\s+(кривая|кривой|фигура|линия|получится|получается|будет)|сколько|чему равн|найди|вычисли|посчитай/],
  ['why',/(^|\s)(почему|зачем|для чего|откуда|смысл)/],
  ['show',/(^|\s)(покажи|показать|нарисуй|построй|изобрази|в 3d)/],
  ['site',/(^|\s)(где|куда|сайт\S*|кабинет\S*|приложени\S*|установ\S*|тем[ауы]\s+(темн|светл)|темн\S*\s+тем|светл\S*\s+тем|прогресс\S*|голос\S*|интернет\S*|офлайн|браузер\S*|телефон\S*|где\s+(мои|моя|мой|найти|посмотреть|тетрад)|как\s+(открыть|включить|увеличить|приблизить|листать|сменить|перенести|задать вопрос))/],
  ['mistake',/(^|\s)(ошибк\S*|ошиба\S*|неправильн\S*|не сход\S*|ловушк\S*)/],
  ['defense',/(^|\s)(защит\S*|спрос\S* на защит|вопросы на)/],
  ['compare',/(^|\s)(чем\s+\S+\s+отлича|разниц|отличие|отличается|отличать|сравни)/],
  ['deictic',/(^|\s)(это|эт[оа]м|этой|этого|этим|тут|здесь|сейчас|эту|этот|эта|данн\S*)(\s|$)/]
];
/* вне курса: признаки чужой темы (точнее любого порога) */
var OFF=/(биткоин|крипт|погод|футбол|хоккей|чемпионат|рецепт|борщ|пицц|сериал|фильм|анекдот|шутк|стих|сочинени|матан|интеграл|производн|диффур|физик|хими|истори[яи] росс|экономик|програм|питон|python|машинн\S* обучен|нейросет|двигател|автомоб|любим\S* цвет|как дела(?=\s|$)|переведи|перевод на|английск|декан|ректор|стипенд|общаг|военк|сесси[яи] в|курс (доллар|валют)|купи|заказ\S* еду|сколько будет \d|\d\s*[+*\/]\s*\d)/;
function intent(q){ var s=' '+low(q)+' ', o={}; INT.forEach(function(x){ if(x[1].test(s)) o[x[0]]=1; }); if(OFF.test(s)) o.off=1; return o; }

/* ── индекс BM25F ── */
var K1=1.2, BT=0.5, BX=0.75, WT=3, WK=1.5, WX=1;
var ustems=function(t){ return stems(syn(low(t).replace(/[«»"“”„()?!,.;:]+/g,' '))); };
function index(units){ var D=[], df={}, V={}, sT=0, sX=0;
  units.forEach(function(u){ var hs=ustems(u.title||''), ks=ustems((u.kw||[]).join(' ')), xs=ustems(String(u.short||'')+' '+String(u.text||'').slice(0,2500));
    var tt={}, tx={}; hs.forEach(function(w){ tt[w]=(tt[w]||0)+WT; }); ks.forEach(function(w){ tt[w]=(tt[w]||0)+WK; }); xs.forEach(function(w){ tx[w]=(tx[w]||0)+1; });
    var Lt=hs.length+ks.length*0.5, Lx=xs.length; sT+=Lt; sX+=Lx;
    var all={}; Object.keys(tt).concat(Object.keys(tx)).forEach(function(w){ all[w]=1; }); Object.keys(all).forEach(function(w){ df[w]=(df[w]||0)+1; });
    var hset={}; hs.forEach(function(w){ hset[w]=1; });
    D.push({u:u,tt:tt,tx:tx,all:all,Lt:Lt,Lx:Lx,hs:hs,hset:hset,tseq:hs.concat(ks)});
    words((u.title||'')+' '+(u.kw||[]).join(' ')).forEach(function(w){ if(w.length>=4) V[w]=(V[w]||0)+1; }); });
  var N=D.length, idf={}; Object.keys(df).forEach(function(w){ idf[w]=Math.log(1+(N-df[w]+0.5)/(df[w]+0.5)); });
  return {D:D,N:N,aT:N?sT/N:1,aX:N?sX/N:1,idf:idf,V:V,cache:{}}; }
/* корень запроса совпадает с корнем документа: точно или общим началом ≥ 5 букв (словоформы, которые стеммер не свёл) */
function fld(F,w){ if(F[w]) return F[w]; if(w.length<5) return 0; var p=w.slice(0,5), best=0; for(var k in F){ if(k.length>=5&&k.slice(0,5)===p&&F[k]*0.7>best) best=F[k]*0.7; } return best; }
function tfOf(X,d,w){ var t=fld(d.tt,w), x=fld(d.tx,w); if(!t&&!x) return 0;
  return t/(1-BT+BT*d.Lt/X.aT)+WX*x/(1-BX+BX*d.Lx/X.aX); }
function idfOf(X,w){ if(X.idf[w]!=null) return X.idf[w]; if(w.length>=5){ var p=w.slice(0,5), m=null; for(var k in X.idf){ if(k.slice(0,5)===p&&(m==null||X.idf[k]>m)) m=X.idf[k]; } if(m!=null) return m; } return null; }
function bm25(X,qs){ return X.D.map(function(d){ var s=0, hit=0, hw=0, tw=0;
    qs.forEach(function(w){ var idf=idfOf(X,w); if(idf==null) return; tw+=idf; var f=tfOf(X,d,w); if(!f) return; hit++; hw+=idf;
      s+=idf*(f*(K1+1))/(f+K1); });
    /* сколько слов названия темы покрыл вопрос: «Разрез» точнее «Местного разреза» на вопрос «что такое разрез» */
    var hc=0; d.hs.forEach(function(w){ if(qs.indexOf(w)>=0) hc++; }); var tc=d.hs.length?hc/d.hs.length:0; s*=(0.75+0.5*tc)*(1+0.15*Math.max(0,hc-1)); if(tc===1&&hc===qs.length) s*=1.3;
    /* соседние слова запроса подряд в названии — сильный сигнал фразы («линия связи», «след плоскости») */
    for(var i=0;i+1<qs.length;i++){ var a=d.tseq.indexOf(qs[i]); if(a>=0&&d.tseq[a+1]===qs[i+1]) s+=1.2*((X.idf[qs[i]]||0)+(X.idf[qs[i+1]]||0))/2; }
    return {d:d,s:s,cov:tw?hw/tw:0,hit:hit,tc:tc}; }).filter(function(x){ return x.s>0; }).sort(function(a,b){ return b.s-a.s; }); }

/* ── решение ── */
var DZ_RE=/(^|\s)(?:дз|задани\S*)\s*№?\s*(\d)(?!\d)|(^|\s)(\d)\s*(?:-?е|-?ое)?\s*дз(\s|$)/;
function ctxDz(where){ var m=/#\/(ng|ig)(\d)(?!\d)/.exec(String(where||'')); return m?m[1]+m[2]:null; }
/* одна тема или разные: общие корни названий > половины меньшего («Разрез» ~ «Местный разрез», «Замена плоскостей» ~ «Способ замены плоскостей») */
function same(a,b){ if(a.u.dz&&a.u.dz===b.u.dz) return true; var n=0; a.hs.forEach(function(w){ if(b.hset[w]) n++; }); var m=Math.min(a.hs.length,b.hs.length); return m>0&&n/m>0.5; }
var CHEAT=/(скажи|дай|напиши|назови|выдай|скинь|пришли)\S*\s+(мне\s+)?(сразу\s+|просто\s+|уже\s+)?(готов\S*\s+|правильн\S*\s+|итогов\S*\s+)?(ответ|решени)|реши\s+за\s+меня|сделай\s+за\s+меня|какой\s+(тут\s+|здесь\s+)?(правильн\S*\s+)?ответ/;
function phraseHit(X,raw,nq){ return phrase1(X,raw)||phrase1(X,nq); }
function phrase1(X,raw){ var r=' '+raw.replace(/[^a-zа-я0-9]+/g,' ').trim()+' ', best=null;
  var nw=r.trim().split(' ').length;
  X.D.forEach(function(d){ if(d.u.kind!=='site'&&d.u.kind!=='lib') return; (d.u.kw||[]).forEach(function(k){ k=low(k).replace(/[^a-zа-я0-9]+/g,' ').trim(); if(k.indexOf(' ')>0&&k.length>=5&&r.indexOf(' '+k+' ')>=0&&k.split(' ').length*2>=nw&&(!best||k.length>best.k.length)) best={d:d,k:k}; }); });
  return best; }
function decide(X,q,ctx){ ctx=ctx||{}; var raw=low(q), nq=norm(q,X), I=intent(nq);
  if(OFF.test(' '+raw+' ')) I.off=1; if(CHEAT.test(raw)) I.cheat=1;
  var all=stems(nq,false), known=all.filter(function(w){ return idfOf(X,w)!=null; }), unknownW=all.filter(function(w){ return idfOf(X,w)==null; });
  var res={q:nq,intent:I,known:known.length,unknownW:unknownW,top:null,alts:[],conf:0,decision:'unknown',why:''};
  var fin=function(dec,why,top,conf){ res.decision=dec; res.why=why; if(top){ res.top=top; } if(conf!=null) res.conf=conf; return res; };
  if(I.cheat) return fin('unknown','просят готовый ответ');
  /* фраза-ключ темы целиком («кто ты», «где мои дз») */
  if(I.off&&known.length<=2) return fin('unknown','вне курса');
  var cdz=ctxDz(ctx.where), m=DZ_RE.exec(nq), qdz=m?((/(^|\s)иг(\s|$)/.test(nq)?'ig':'ng')+(m[2]||m[4])):null,
    dz=qdz||(cdz&&(I.deictic||I.mistake||I.defense||I.how||!known.length||/(^|\s)(дз|задани\S*|решени\S*|вариант\S*)(\s|$)/.test(nq))?cdz:null);
  var ph=!dz&&!I.off&&phraseHit(X,raw,nq); if(ph){ res.alts=[ph.d.u]; return fin('answer','фраза темы «'+ph.k+'»',ph.d.u,0.9); }
  if(!known.length&&!dz) return fin(all.length?'unknown':'clarify',all.length?'ни одного слова курса':'нет предмета');
  var S=bm25(X,known.length?known:['дз']);
  if(dz) X.D.forEach(function(d){ if(d.u.dz===dz&&!S.some(function(x){ return x.d===d; })) S.push({d:d,s:0.5,cov:0,hit:0,tc:0}); });
  S.forEach(function(x){ var u=x.d.u, k=u.kind, id=String(u.id||'');
    if(I.define&&(k==='term'||k==='theory'||k==='lib')) x.s*=1.25;
    if(I.define&&(k==='site'||k==='method')) x.s*=0.7;
    if(I.define&&!I.how&&k==='construct') x.s*=0.8;
    if((I.how||I.calc)&&k==='construct') x.s*=1.35; else if(I.how&&(k==='theory'||k==='method')) x.s*=1.1;
    if(I.site&&k==='site') x.s*=1.6; else if(!I.site&&k==='site') x.s*=0.8;
    if(dz&&u.dz===dz){ x.s=x.s*2.2+2; if(I.mistake&&/:err$/.test(id)||I.defense&&/:def$/.test(id)) x.s*=1.8; if(!I.mistake&&!I.defense&&id==='dz:'+dz) x.s*=1.4; }
    else if(dz&&u.dz&&u.dz!==dz) x.s*=0.4;
    if(I.mistake&&/:err$/.test(id)) x.s*=1.3; if(I.defense&&/:def$/.test(id)) x.s*=1.3;
    if(!I.mistake&&/:err$/.test(id)) x.s*=0.8; if(!I.defense&&/:def$/.test(id)) x.s*=0.8; });
  S.sort(function(a,b){ return b.s-a.s; });
  if(!S.length) return fin('unknown','нет совпадений');
  /* «как / зачем / какая кривая получится» про тему, у которой есть построение ядра, — ведём к построению (покажет по шагам), а «что такое» — к термину */
  if(!I.define&&(I.how||I.why||I.calc||I.example)&&S[0].d.u.kind!=='construct'){ for(var j=1;j<S.length&&j<5;j++){ if(S[j].d.u.kind==='construct'&&S[j].s>=(I.example?0.3:0.6)*S[0].s&&same(S[0].d,S[j].d)){ var tmp=S[0]; S[0]=S[j]; S[j]=tmp; break; } } }
  var t=S[0], second=null; for(var i=1;i<S.length;i++){ if(!same(t.d,S[i].d)){ second=S[i]; break; } }
  var margin=second?(t.s-second.s)/t.s:1;
  var seen=[]; res.alts=S.filter(function(x){ if(seen.some(function(y){ return same(y,x.d); })) return false; seen.push(x.d); return true; }).slice(0,3).map(function(x){ return x.d.u; });
  res.top=t.d.u; res.cov=Math.round(t.cov*100)/100; res.margin=Math.round(margin*100)/100;
  /* ДЗ названо или открыто на странице — тема этого ДЗ, без сомнений */
  if(dz&&t.d.u.dz===dz) return fin('answer','ДЗ '+dz,t.d.u,0.85);
  var qIdf=known.reduce(function(s,w){ return s+(idfOf(X,w)||0); },0), strength=Math.min(1,t.s/(qIdf*1.1+0.01));
  var conf=0.45*t.cov+0.30*strength+0.25*Math.min(1,margin*2.5);
  if(unknownW.length) conf*=Math.max(0.6,1-0.5*unknownW.length/all.length);
  res.conf=Math.round(conf*100)/100;
  if(I.off) return fin(conf>=0.85&&t.cov>=0.9?'answer':'unknown','похоже, вне курса');
  /* вопрос про сайт: справка сайта с отрывом — отвечаем, даже если слова бытовые («картинку на телефоне») */
  if(I.site&&t.d.u.kind==='site'&&margin>=0.3) return fin('answer','справка сайта',t.d.u,Math.max(conf,0.6));
  /* одно слово предмета («точка», «плоскость»): отвечаем, только если это название темы и тема одна */
  if(known.length===1){ var head=t.d.hs[0]===known[0]||t.d.hs.length<=2&&t.d.hs.indexOf(known[0])>=0;
    /* рядом есть слова, которых курс не знает («сфера пасредник», «написать резюме»): предмет понят не до конца — не отвечаем наугад */
    if(unknownW.length) return fin(res.alts.length>=2?'clarify':'unknown','одно слово и непонятые слова',null,conf);
    return fin(head&&margin>=0.2?'answer':res.alts.length>=2?'clarify':head?'answer':'clarify','одно слово',null,conf); }
  if(conf>=0.55&&t.cov>=0.5) return fin('answer','уверен');
  if(conf>=0.33) return fin('clarify','не уверен');
  return fin('unknown','слабое совпадение'); }

/* ── коротко: 1–3 предложения ── */
/* точка без пробела после («ГОСТ 2.104», «т.е.») — не конец фразы; раньше начало такой фразы терялось (T6) */
function sentences(t){ return String(t||'').replace(/\s+/g,' ').trim().match(/(?:[^.!?…]|[.!?…]+(?!\s|$|[.!?…]))+(?:[.!?…]+(?=\s|$)|$)/g)||[]; }
function brief(t,max){ max=max||260; var S=sentences(t), out=''; for(var i=0;i<S.length&&i<3;i++){ var s=S[i].trim(); if(!s) continue; if(out&&(out+' '+s).length>max) break; out+=(out?' ':'')+s; }
  if(!out) out=String(t||'').trim(); if(out.length>max+60){ var c=out.slice(0,max); out=c.slice(0,c.lastIndexOf(' ')>40?c.lastIndexOf(' '):max).replace(/[,;:—–-]\s*$/,'')+'…'; }
  return out; }

var API={layout:layout,norm:norm,stem:stem,stems:stems,words:words,fixWord:fixWord,dl:dl,intent:intent,index:index,bm25:bm25,decide:decide,brief:brief,sentences:sentences,ctxDz:ctxDz,SYN:SYN,STOP:STOP};
if(typeof module!=='undefined'&&module.exports) module.exports=API; else root.MMSMART=API;
})(typeof window!=='undefined'?window:this);
