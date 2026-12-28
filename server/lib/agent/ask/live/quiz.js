/* Опрос по просьбе студента («погоняй меня», «задай вопрос по шагу»): ОДИН короткий вопрос по записанным фактам шага (yn-facts.of), следующая реплика судится как ответ
   с предметом вопроса. Вердикт — только когда ответ разобран однозначно: верное значение из записи факта → «да», заведомо неверное (запись «!» или исключающее значение) → «нет»;
   судья yn.judge перепроверяет каждый вопрос при составлении — спорит с записью, значит такой вопрос не задаём. Факта без хорошей формулировки не спрашиваем.
   Память опроса — только в процессе, 15 минут, на задачу и шаг. Сам опрос не начинается. Моделей нет. */
'use strict';
const FACTS=require('./yn-facts'), YN=require('./yn'), F=require('./facts'), M=require('../sw/middle');
const TTL=15*6e4;

/* ── названия: [именительный, дательный, винительный, род (m|f|n|p), родительный] ── */
const N=(nom,dat,acc,g,gen)=>({nom,dat,acc:acc||nom,g,gen:gen||dat});
const SUB=s=>s.replace(/[0-9]/g,d=>'₀₁₂₃₄₅₆₇₈₉'[+d]), UP=s=>SUB(s.toUpperCase());
const ONE={
  h:N('горизонталь h','горизонтали h',null,'f'), h1:N('горизонталь h₁','горизонтали h₁',null,'f'), f:N('фронталь f','фронтали f',null,'f'),
  x:N('ось x','оси x',null,'f'), x14:N('ось x₁₄','оси x₁₄',null,'f'), x45:N('ось x₄₅','оси x₄₅',null,'f'),
  a:N('прямая a','прямой a','прямую a','f','прямой a'), b:N('прямая b','прямой b','прямую b','f','прямой b'), l:N('прямая l','прямой l','прямую l','f','прямой l'),
  n:N('прямая n','прямой n','прямую n','f','прямой n'), t:N('касательная t','касательной t','касательную t','f','касательной t'),
  t1:N('касательная t₁','касательной t₁','касательную t₁','f','касательной t₁'), t2:N('касательная t₂','касательной t₂','касательную t₂','f','касательной t₂'),
  alpha:N('плоскость α','плоскости α','плоскость α','f','плоскости α'), beta:N('плоскость β','плоскости β','плоскость β','f','плоскости β'),
  mu:N('плоскость μ','плоскости μ','плоскость μ','f','плоскости μ'), gamma:N('плоскость γ','плоскости γ','плоскость γ','f','плоскости γ'),
  sigma:N('плоскость Σ','плоскости Σ','плоскость Σ','f','плоскости Σ'), pi4:N('новая плоскость π₄','новой плоскости π₄','новую плоскость π₄','f','новой плоскости π₄'),
  pi5:N('новая плоскость π₅','новой плоскости π₅','новую плоскость π₅','f','новой плоскости π₅'),
  cone:N('конус','конусу',null,'m','конуса'), icone:N('наклонный конус','наклонному конусу',null,'m','наклонного конуса'), cyl:N('цилиндр','цилиндру',null,'m','цилиндра'),
  icyl:N('наклонный цилиндр','наклонному цилиндру',null,'m','наклонного цилиндра'), torus:N('тор','тору',null,'m','тора'), sphere:N('сфера','сфере','сферу','f','сферы'),
  prism:N('призма','призме','призму','f','призмы'), flare:N('раструб','раструбу',null,'m','раструба'), conoid:N('коноид','коноиду',null,'m','коноида'),
  parallel:N('параллель','параллели',null,'f'), meridian:N('главный меридиан','главному меридиану',null,'m','главного меридиана'), base:N('основание','основанию',null,'n','основания'),
  axis:N('ось поверхности','оси поверхности',null,'f'), yaxis:N('ось цилиндра','оси цилиндра',null,'f'), caxis:N('ось конуса','оси конуса',null,'f'), taxis:N('ось тора','оси тора',null,'f'),
  raxis:N('ось вращения','оси вращения',null,'f'), saxis:N('ось сферы','оси сферы',null,'f'),
  gen:N('образующая','образующей','образующую','f','образующей'), arc:N('дуга','дуге','дугу','f','дуги'), pf:N('фронтальная секущая плоскость','фронтальной секущей плоскости','фронтальную секущую плоскость','f','фронтальной секущей плоскости'),
  sec:N('сечение','сечению',null,'n','сечения'), inter:N('линия пересечения','линии пересечения','линию пересечения','f','линии пересечения'),
  diag:N('диагонали','диагоналям',null,'p','диагоналей'), rib:N('рёбра','рёбрам',null,'p','рёбер'), pvertex:N('плоскость через вершину','плоскости через вершину','плоскость через вершину','f','плоскости через вершину'),
  face:N('грань','грани',null,'f'), tline:N('касательная','касательной','касательную','f','касательной'), rad:N('радиус','радиусу',null,'m','радиуса'),
  height:N('высота','высоте','высоту','f','высоты'), perpline:N('перпендикуляр','перпендикуляру',null,'m','перпендикуляра')};
const PAIR={ 'base cone':N('основание конуса','основанию конуса',null,'n','основания конуса'), 'cyl gbody':ONE.cyl, 'sec cone':null, 'parallel torus':N('параллель тора','параллели тора',null,'f'),
  'parallel sphere':N('параллель сферы','параллели сферы',null,'f'), 'parallel circ':N('параллель','параллели',null,'f'), 'rang mn':N('прямой угол с MN','прямому углу с MN',null,'m','прямого угла с MN') };
function ent(tok){ if(ONE[tok]) return ONE[tok];
  let m=/^pt_([a-z])([0-9]?)$/.exec(tok); if(m){ const P=UP(m[1]+m[2]); return Object.assign(N('точка '+P,'точке '+P,'точку '+P,'f','точки '+P),{pt:P}); }
  if(tok==='aa1') return N('ребро AA₁','ребру AA₁',null,'n','ребра AA₁');
  if(/^(abcd|face)$/.test(tok)) return N('грань ABCD','грани ABCD',null,'f');
  if(tok==='se') return N('прямая SE','прямой SE','прямую SE','f','прямой SE');
  if(tok==='mn') return N('прямая MN','прямой MN','прямую MN','f','прямой MN');
  if(/^([a-wyz][0-9]?){2}$/.test(tok)&&!/^(ph|pf|pt)$/.test(tok)&&tok[0]!==tok.slice(-1)) return N('отрезок '+UP(tok),'отрезку '+UP(tok),null,'m','отрезка '+UP(tok));
  return null; }
/* один предмет по ключу записи → название | null */
function single(key){ const s=key.join(' '); if(PAIR[s]) return PAIR[s]; if(key.length===1) return ent(key[0]);
  if(key.length===2&&key[0]==='path'){ const p=ent(key[1]); return p&&p.pt?N('путь точки '+p.pt,'пути точки '+p.pt,null,'m','пути точки '+p.pt):null; }
  if(key.length===2&&key[1]==='x'){ return null; } return null; }
/* сечения: кто режет и что */
/* [кто режет (null — не назван), что (вин.), чьё сечение (род.)] */
const CUTTER={'ph cone':['горизонтальная плоскость','конус','конуса'], 'pf cone':['фронтальная плоскость','конус','конуса'], 'pf cyl':['фронтальная плоскость','цилиндр','цилиндра'], 'ph sphere':['горизонтальная плоскость','шар','шара'],
  'sec sphere':['секущая плоскость','шар','шара'], 'sec cone':[null,'конус','конуса'], 'sec cyl':[null,'цилиндр','цилиндра'], 'sec torus':[null,'тор','тора'], 'sec icyl':['горизонтальная плоскость','наклонный цилиндр','наклонного цилиндра'],
  'ph ellipsoid':['горизонтальная плоскость','эллипсоид','эллипсоида'], 'pvertex cone':['плоскость через вершину','конус','конуса'], 'pvertex':['плоскость через вершину','конус','конуса'],
  'plane sphere':['любая плоскость','сферу','сферы'], 'sigma cone':['плоскость Σ через вершину','конус','конуса'], 'sigma cyl':['плоскость Σ','цилиндр','цилиндра']};
const CUT_BY={'ph cone':'горизонтальной плоскостью', 'pf cone':'фронтальной плоскостью', 'pf cyl':'фронтальной плоскостью', 'ph sphere':'горизонтальной плоскостью', 'sec sphere':'секущей плоскостью', 'sec icyl':'горизонтальной плоскостью',
  'ph ellipsoid':'горизонтальной плоскостью', 'pvertex cone':'плоскостью через вершину', 'pvertex':'плоскостью через вершину', 'plane sphere':'плоскостью', 'sigma cone':'плоскостью Σ', 'sigma cyl':'плоскостью Σ'};
const WHERE={1:'на плане', 2:'на фасаде', 4:'на виде π₄', 5:'на виде π₅', 3:'на виде слева'};

/* ── значения: как спросить (вин. / твор. формы) и как узнать в ответе ── */
const W=(re)=>new RegExp('(?<![а-яa-z0-9])(?:'+re+')');
const RX={
  perp:W('перп\\S*|пирп\\S*|перед?пенд\\S*|⟂|прям\\S+ угл\\S*|под прямым|90|ортогонал\\S*'), par:W('пара?л+[еи]?л?\\S*|∥|вдоль|\\|\\|'),
  circle:W('окружн\\S*|акружн\\S*|круг\\S*|кружо\\S*|кружк\\S*'), ellipse:W('эл+ипс\\S*|элепс\\S*|элипс\\S*|овал\\S*'), seg:W('отрез\\S*|палк\\S*|палочк\\S*|черточк\\S*|прямой линией|прямая( линия)?(?![а-я])'),
  point:W('точк\\S*'), lines:W('прям(ым|ые|ыми|ой|ая|ую)(?![а-я])|по прям\\S+|двум образующ\\S*|образующ\\S*'), hyp:W('гипербол\\S*'), parab:W('парабол\\S*'), rtri:W('(прямоугольн\\S+ )?треуг\\S*'),
  rect:W('прямоугольник\\S*'), curve:W('лекал\\S*|плавн\\S*|крив\\S*'), ruler:W('линейк\\S*|ломан\\S*'),
  from1:W('(с )?план\\S*|сверху|вида? сверху|π1|пи? ?1|горизонтальн\\S*'), from2:W('фасад\\S*|спереди|(с )?главн\\S*|π2|пи? ?2|фронтальн\\S*'), from3:W('слева|вида? слева|профильн\\S*'),
  dz:W('высот\\S*|(δ|дельта ?|d ?)(z|зет\\S*)|зет\\S*|z(?![a-z])'), dy:W('глубин\\S*|(δ|дельта ?|d ?)(y|игрек\\S*|у(?![а-я]))|игрек\\S*|y(?![a-z])'),
  hidden:W('штрихов\\S*|штрихом|штрихами|штрихи|штрих(?!\\S)|пунктир\\S*|невидим\\S*|прерывист\\S*'), visible:W('сплошн\\S*|основн\\S*|жирн\\S*|толст\\S*|видим\\S*'), dashdot:W('штрих ?-? ?пункт\\S*|осев\\S*'),
  ph:W('паралл?ельн\\S* π1|горизонтальн\\S*|горизонтал\\S*'), pf:W('паралл?ельн\\S* π2|фронтальн\\S*|фасадн\\S*|фронтал\\S*'), csph:W('концентр\\S*|(с )?(одним|общим) центр\\S*'), esph:W('экс?центр\\S*|переменн\\S*|разн\\S+ центр\\S*'),
  one:W('один|одна|общ(ий|ая|ее|ие)|одинаков\\S*|тот же|единый'), own:W('(у )?кажд\\S+|свой|свои|разн\\S*'),
  true:W('(в )?нв|один к одному|1 к 1|(в )?реальн\\S*|натур\\S*|натуралк\\S*|без искаж\\S*|настоящ\\S*|истинн\\S*|не искаж\\S*'), distort:W('(?<!без )(?<!не )искаж\\S*|коро(че|тк)\\S*|не (в )?натур\\S*'),
  ready:W('уже (есть|дана|готов\\S*)|готов\\S*|есть|дана|не (надо|нужно) строить'), build:W('строят|строить|строим|еще нет|нет еще|по точкам'),
  int:W('пересек\\S*|персек\\S*|пересика\\S*'), skew:W('скрещ\\S*|не пересек\\S*'), 
  axout:W('(до )?очерк\\S*|до края'), topt:W('(до )?(самой )?точк\\S*'), ontrue:W('нв|натур\\S*|натуралк\\S*|гипотенуз\\S*|настоящ\\S*'), onproj:W('(на )?проекц\\S*'),
  halfsec:W('половин\\S*|наполовину|пополам'), fullsec:W('полн\\S*|целиком|весь разрез'), deg45:W('45|сорок пять'), degother:W('60|30|шестьдесят|тридцать'),
  atright:W('справа'), below:W('снизу|под (ним|главн\\S*)|внизу'), atT:W('сверху'), atL:W('слева'), atM:W('главн\\S*|фасад\\S*|спереди'),
  rmfront:W('передн\\S*'), rmleft:W('лев\\S*'), bylc:W('(по )?лини\\S+ связи|связ(и|ью|ями)'), byeye:W('на ?глаз\\S*'), eqdepth:W('глубин\\S*'), eqwidth:W('ширин\\S*'),
  skat:W('скат\\S*|наклон\\S*')};
const INS={circle:'окружностью', ellipse:'эллипсом', seg:'отрезком', point:'точкой', lines:'прямыми', hyp:'гиперболой', parab:'параболой', rect:'прямоугольником'};
const INSP={circle:'окружностями', ellipse:'эллипсами', seg:'отрезками', point:'точками', lines:'прямыми', hyp:'гиперболами', parab:'параболами', rect:'прямоугольниками'};
const BY={circle:'по окружности', ellipse:'по эллипсу', lines:'по прямым', hyp:'по гиперболе', parab:'по параболе', seg:'по отрезку'};
const RIVAL={circle:['seg','ellipse'], ellipse:['circle','seg'], seg:['circle','ellipse','point'], point:['seg','circle'], lines:['ellipse','circle','hyp'], hyp:['parab','ellipse','circle'], rect:['circle'], parab:['circle','hyp']};
const PERP={m:'перпендикулярен', f:'перпендикулярна', n:'перпендикулярно', p:'перпендикулярны'}, PAR={m:'параллелен', f:'параллельна', n:'параллельно', p:'параллельны'};
const HINT={ perp:'вспомни, где прямой угол виден без искажения: одна из прямых должна быть параллельна этой плоскости проекций.', shape:'подумай, параллельна эта фигура плоскости проекций или стоит к ней под углом.',
  cut:'вспомни таблицу сечений и то, как эта плоскость стоит к оси тела.', pos:'посмотри, какая из проекций этой прямой или плоскости идёт вдоль оси x или вырождается.',
  leg:'это та разность координат, которой не видно на проекции, где строят треугольник.', from:'подумай, на какой проекции этот размер виден без искажения.', line:'вспомни, видно это или спрятано внутри, и какая линия за это отвечает.',
  med:'посмотри, как расположены оси тел: от этого зависит, чем их удобно резать.', true:'натуральная величина получается, только когда объект параллелен плоскости проекций.', join:'подумай, какой формы линия между соседними точками.',
  ready:'найди тело, боковая поверхность которого перпендикулярна плоскости проекций.', other:'вернись к тексту шага и найди в нём это место.' };

/* ── из записи факта — вопросы ── */
const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
/* что говорят о том же предмете остальные записи на той же проекции */
function around(all,key,view){ const L=all.filter(g=>g.keys.some(k=>same(k,key))&&(view==null?g.views.includes('-'):g.views.includes(view)||g.views.includes('*'))); return {yes:L.flatMap(g=>g.yes), no:L.flatMap(g=>g.no)}; }
const wrong=(f,all,key,view,v)=>{ const A=around(all,key,view); return !f.yes.includes(v)&&!A.yes.includes(v)&&(f.no.includes(v)||f.yes.some(y=>YN.excl(y,v))||v==='byeye'); };
const viewOf=f=>f.views.includes('-')||f.views.includes('*')?null:['1','2','4','5','3'].find(v=>f.views.includes(v))||null;
const opt=(v,ok,say)=>({v, ok, say});

/* кандидаты: {sig, group, make(style, truth) → {q, simple, opts|null, open, hint, words(v)}} */
function candidates(f,all,C){ const out=[], view=viewOf(f), where=view?WHERE[view]:'', Wh=where?F.cap(where)+' ':'', wh=where?where+' ':'';
  const add=(sig,o)=>out.push(Object.assign({sig, f, view, hint:HINT.other},o));
  /* вопрос с двумя вариантами; тот же вопрос видом «верно ли» */
  const choice=(sig,v,r,text,yesno,hint,say,words,low)=>add(sig,{hint, words, choice:{q:text, opts:[opt(v,true,say[0]),opt(r,false,say[1])]}, yn:yesno});
  const Y=f.yes, sub=f.sub||null, ig=!!(C.site&&/ig/.test(C.site.d));
  /* запись «путь точки B | точка B» — о пути, а не о самой точке; «прямая a | сечение» — о сечении */
  const all0=f.keys||[], keys=all0.some(k=>k[0]==='path')?all0.filter(k=>k[0]==='path'):all0.some(k=>k[0]==='sec')?all0.filter(k=>k.some(t=>t==='sec')||CUTTER[k.join(' ')]):all0;
  /* ── действия студента (по тексту шага) ── */
  if(sub){ const v=Y[0], s=sub[0];
    const ask=(r,q,yes,no,hint,say)=>choice('act.'+v+'.'+s,v,r,q,[yes,no],hint,say,()=>null);
    if(v==='axout') ask('topt','Докуда берут радиус параллели: до очерка или до самой точки?','радиус параллели берут от оси до очерка','радиус параллели берут от оси до самой точки',HINT.from,['до очерка','до самой точки']);
    else if(v==='from1'&&s==='rad') ask('from2','Откуда снимают радиус параллели: с плана или с фасада?','радиус параллели снимают с плана','радиус параллели снимают с фасада',HINT.from,['с плана','с фасада']);
    else if(v==='from2'&&s==='height') ask('from1','Откуда переносят высоты: с главного вида или с вида сверху?','высоты переносят с главного вида','высоты переносят с вида сверху',HINT.from,['с главного вида','с вида сверху']);
    else if(v==='from1'&&s==='depth') ask('from2','Откуда берут глубины: с вида сверху или с главного вида?','глубины берут с вида сверху','глубины берут с главного вида',HINT.from,['с вида сверху','с главного вида']);
    else if(v==='bylc') ask('byeye','Как переносят точки с проекции на проекцию: по линиям связи или на глаз?','точки переносят по линиям связи','точки переносят на глаз',HINT.other,['по линиям связи','на глаз']);
    else if(v==='ontrue') ask('onproj','Где откладывают заданную длину: на натуральной величине отрезка или прямо на проекции?','заданную длину откладывают на натуральной величине','заданную длину откладывают прямо на проекции',HINT.true,['на натуральной величине','на проекции']);
    else if(v==='dz') ask('dy','Какой второй катет у треугольника на плане: Δy или Δz?','второй катет треугольника на плане — Δz','второй катет треугольника на плане — Δy',HINT.leg,['Δz','Δy']);
    else if(v==='hidden') ask('visible','Какой линией проводят контур элемента, спрятанного внутри детали: штриховой или сплошной?','элемент внутри детали проводят штриховой линией','элемент внутри детали проводят сплошной линией',HINT.line,['штриховой','сплошной']);
    else if(v==='rtri') add('act.rtri',{hint:HINT.true, words:()=>null, open:{q:'Какую фигуру строят, чтобы найти натуральную длину отрезка общего положения?', ok:['rtri'], bad:['circle','ellipse','rect']}});
    return out; }
  /* ── записи о предметах ── */
  const sig=(x)=>x+'.'+keys.map(k=>k.join('_')).join('|')+'.'+(view||'-');
  const K1=keys.find(k=>single(k)), S=K1&&single(K1);
  /* второй катет */
  if((Y.includes('dz')||Y.includes('dy'))&&keys.some(k=>k[0]==='leg')){ const v=Y.includes('dz')?'dz':'dy', r=v==='dz'?'dy':'dz', t=view==='1'?'треугольника на плане':view==='2'?'треугольника на фасаде':'этого прямоугольного треугольника', s={dz:'Δz',dy:'Δy'};
    if(keys.some(k=>wrong(f,all,k,view,r))) choice('leg.'+v+'.'+(view||'-'),v,r,'Какой катет берут вторым у '+t+': Δy или Δz?',['вторым катетом '+t+' берут '+s[v],'вторым катетом '+t+' берут '+s[r]],HINT.leg,[s[v],s[r]],x=>'второй катет '+(x==='dz'?'Δz':'Δy')); return out; }
  if((Y.includes('from2')||Y.includes('from1'))&&keys.some(k=>['leg','height','depth','width'].includes(k[0]))){ const v=Y.includes('from2')?'from2':'from1', k=keys.find(k=>['leg','height','depth','width'].includes(k[0])), t=k[0];
    const what={leg:'второй катет треугольника'+(where?' '+where:''), height:'высоты точек'+(view==='4'?' для вида π₄':''), depth:'глубины', width:'ширины для вида сверху'}[t];
    const s=ig?{from1:'с вида сверху', from2:'с главного вида', from3:'с вида слева'}:{from1:'с плана', from2:'с фасада'};
    const r=ig&&t==='width'?'from3':v==='from1'?'from2':'from1';
    if(wrong(f,all,k,view,r)) choice('from.'+t+'.'+v,v,r,'Откуда берут '+what+': '+s[v]+' или '+s[r]+'?',[what+' берут '+s[v],what+' берут '+s[r]],HINT.from,[s[v],s[r]],()=>null); return out; }
  if(Y.includes('from3')){ if(keys.some(k=>k[0]==='depth')&&wrong(f,all,['depth'],view,'from1')) choice('from3',"from3",'from1','Откуда берут глубины для разреза А–А: с вида слева или с вида сверху?',['глубины для разреза А–А берут с вида слева','глубины для разреза А–А берут с вида сверху'],HINT.from,['с вида слева','с вида сверху'],()=>null); return out; }
  /* посредники */
  const med=keys.find(k=>k[0]==='med'&&(k.length===1||k.join(' ')==='med plane'||k.length===3&&ONE[k[1]]&&ONE[k[2]]));
  if(med){ const named2=/для пары «(.+?) ∩ (.+?)»/.exec(f.t), pair=named2?' для пары «'+named2[1]+' и '+named2[2]+'»':med.length===3?' для пары «'+ONE[med[1]].nom+' и '+ONE[med[2]].nom+'»':'';
    if(Y.includes('ph')||Y.includes('pf')){ const v=Y.includes('ph')?'ph':'pf', r=v==='ph'?'pf':'ph', s={ph:'горизонтальные', pf:'фронтальные'};
      if(wrong(f,all,med,view,r)) choice('med.'+v+'.'+med.join('_'),v,r,'Какие плоскости-посредники берут'+(pair||' здесь')+': горизонтальные или фронтальные?',['посредники'+(pair||' здесь')+' — '+s[v]+' плоскости','посредники'+(pair||' здесь')+' — '+s[r]+' плоскости'],HINT.med,[s[v],s[r]],x=>'посредники '+s[x]+' плоскости'); return out; }
    if(Y.includes('csph')||Y.includes('esph')){ const v=Y.includes('csph')?'csph':'esph', r=v==='csph'?'esph':'csph', s={csph:'концентрические', esph:'эксцентрические'};
      if(wrong(f,all,med,view,r)) choice('med.'+v+'.'+med.join('_'),v,r,'Какие сферы-посредники берут'+(pair||' здесь')+': концентрические или эксцентрические?',['сферы'+(pair||' здесь')+' берут '+s[v],'сферы'+(pair||' здесь')+' берут '+s[r]],HINT.med,[s[v],s[r]],x=>'посредники '+s[x]+' сферы'); return out; } }
  if((Y.includes('csph')||Y.includes('esph'))&&keys.some(k=>k[0]==='sphere')){ const v=Y.includes('csph')?'csph':'esph', r=v==='csph'?'esph':'csph', s={csph:'концентрические', esph:'эксцентрические'};
    if(wrong(f,all,['sphere'],view,r)) choice('sph.'+v,v,r,'Какие сферы-посредники здесь берут: концентрические или эксцентрические?',['сферы здесь берут '+s[v],'сферы здесь берут '+s[r]],HINT.med,[s[v],s[r]],x=>s[x]+' сферы'); return out; }
  if((Y.includes('one')||Y.includes('own'))&&keys.some(k=>k.includes('center'))){ const v=Y.includes('one')?'one':'own', r=v==='one'?'own':'one', s={one:'один общий', own:'у каждой свой'};
    if(wrong(f,all,['center'],view,r)) choice('center.'+v,v,r,'Центр у сфер-посредников один общий или у каждой свой?',v==='one'?['центр у всех сфер-посредников один','у каждой сферы-посредника свой центр']:['у каждой сферы-посредника свой центр','центр у всех сфер-посредников один'],HINT.med,[s[v],s[r]],x=>'центр сфер '+(x==='one'?'один':'свой')); return out; }
  /* соединяют точки */
  if(Y.includes('curve')&&wrong(f,all,keys[0]||[],view,'ruler')){ choice('join',"curve",'ruler','Как соединяют точки линии пересечения: по лекалу или по линейке?',['точки линии пересечения соединяют по лекалу','точки линии пересечения соединяют по линейке'],HINT.join,['по лекалу','по линейке'],x=>x==='curve'?'точки по лекалу':'точки по линейке'); return out; }
  /* тип линии */
  if(Y.includes('hidden')||Y.includes('visible')&&keys.some(k=>k[0]==='visl')||Y.includes('dashdot')){ const has=t=>keys.some(k=>k[0]===t), v=Y.includes('dashdot')?'dashdot':Y.includes('hidden')?'hidden':'visible';
    const what=has('hidl')?['невидимый контур','проводят']:has('visl')?['видимый контур','обводят']:has('axis')?['оси симметрии','проводят']:has('inside')||has('k1k2')?['участок прямой внутри тела','проводят']:has('hole')?['контур отверстия внутри детали','проводят']:has('part')?['участки очерка, закрытые другими телами,','обводят']:null;
    const r=v==='visible'?'hidden':'visible', s={hidden:'штриховой', visible:'сплошной основной', dashdot:'штрихпунктирной'}, k=keys.find(k=>wrong(f,all,k,view,r));
    if(what&&k) choice('line.'+v+'.'+what[0],v,r,'Какой линией '+what[1]+' '+what[0].replace(/,$/,'')+': '+s[v]+' или '+s[r]+'?',[what[0]+' '+what[1]+' '+s[v]+' линией',what[0]+' '+what[1]+' '+s[r]+' линией'],HINT.line,[s[v],s[r]],x=>what[0].replace(/,$/,'')+' '+s[x]); return out; }
  if(Y.includes('halfsec')||Y.includes('fullsec')){ const v=Y.includes('halfsec')?'halfsec':'fullsec', r=v==='halfsec'?'fullsec':'halfsec', k=keys.find(k=>k[0]==='sym'||k[0]==='asym'), s={halfsec:'половину вида и половину разреза', fullsec:'полный разрез'};
    if(k&&wrong(f,all,k,view,r)){ const d=k[0]==='sym'?'симметричной':'несимметричной'; choice('sec.'+k[0],v,r,'Что показывают на изображении '+d+' детали: половину вида с половиной разреза или полный разрез?',['для '+d+' детали показывают '+s[v],'для '+d+' детали показывают '+s[r]],HINT.other,[s[v],s[r]],()=>null); } return out; }
  if(Y.includes('deg45')&&keys.length){ choice('deg45',"deg45",'degother','Под каким углом штрихуют разрезы: 45° или 60°?',['штриховку в разрезах наносят под 45°','штриховку в разрезах наносят под 60°'],HINT.other,['45°','60°'],()=>null); return out; }
  if(Y.includes('atright')&&keys.some(k=>k[0]==='vleft')){ choice('atright',"atright",'below','Где строят вид слева: справа от главного вида или под ним?',['вид слева строят справа от главного вида','вид слева строят под главным видом'],HINT.other,['справа','под главным'],()=>null); return out; }
  if(Y.includes('below')&&keys.some(k=>k[0]==='vtop')){ choice('below',"below",'atright','Где стоит вид сверху: под главным видом или справа от него?',['вид сверху стоит под главным видом','вид сверху стоит справа от главного вида'],HINT.other,['под главным','справа'],()=>null); return out; }
  if((Y.includes('atT')||Y.includes('atL')||Y.includes('atM'))&&keys.some(k=>k[0]==='asec'||f.now&&k[0]==='cutsec')){ const v=['atT','atL','atM'].find(x=>Y.includes(x)), r=v==='atT'?'atL':'atT', s={atT:'на место вида сверху', atL:'на место вида слева', atM:'на место главного вида'}, what=keys.some(k=>k[0]==='asec')?'разрез А–А':'этот разрез', k=keys.find(k=>wrong(f,all,k,view,r));
    if(k) choice('at.'+v+'.'+what,v,r,'Куда ставят '+what+': '+s[v]+' или '+s[r]+'?',[what+' ставят '+s[v],what+' ставят '+s[r]],HINT.other,[s[v],s[r]],()=>null); return out; }
  if(Y.includes('rmfront')||Y.includes('rmleft')){ const v=Y.includes('rmfront')?'rmfront':'rmleft', r=v==='rmfront'?'rmleft':'rmfront', s={rmfront:'переднюю часть', rmleft:'левую часть'}, sec=v==='rmfront'?'фронтальном':'профильном';
    choice(v,v,r,'Какую часть детали мысленно убирают на '+sec+' разрезе: переднюю или левую?',['на '+sec+' разрезе убирают '+s[v],'на '+sec+' разрезе убирают '+s[r]],HINT.other,[s[v],s[r]],()=>null); return out; }
  if(Y.includes('eqdepth')){ choice('eqdepth',"eqdepth",'eqwidth','Чему равна ширина вида слева: глубине вида сверху или ширине главного вида?',['ширина вида слева равна глубине вида сверху','ширина вида слева равна ширине главного вида'],HINT.from,['глубине вида сверху','ширине главного вида'],()=>null); return out; }
  if(Y.includes('ontrue')&&wrong(f,all,keys[0],view,'onproj')){ choice('ontrue',"ontrue",'onproj','Где откладывают заданную длину: на натуральной величине отрезка или прямо на проекции?',['заданную длину откладывают на натуральной величине','заданную длину откладывают прямо на проекции'],HINT.true,['на натуральной величине','на проекции'],()=>null); return out; }
  if(Y.includes('skat')){ add('skat',{hint:'вспомни, как называют прямую плоскости под прямым углом к прямой уровня.', words:()=>null, open:{q:'Отрезок AK перпендикулярен прямой уровня плоскости фигуры. Как называется такая линия плоскости?', ok:['skat'], bad:[]}}); return out; }
  /* пересечение, скрещивание */
  if(Y.includes('int')||Y.includes('skew')){ const v=Y.includes('int')?'int':'skew', r=v==='int'?'skew':'int', k=keys.find(k=>k.length===2&&ONE[k[0]]&&ONE[k[1]]&&ONE[k[0]].nom!==ONE[k[1]].nom);
    if(k&&wrong(f,all,k,view,r)){ const A=ONE[k[0]].nom, B=ONE[k[1]].nom, body=/^(cone|icone|cyl|icyl|torus|sphere|prism|flare)$/;
      if(body.test(k[0])&&body.test(k[1])) choice('int.'+k.join('_'),v,r,'Пересекаются ли здесь '+A+' и '+B+'?',v==='int'?[A+' и '+B+' здесь пересекаются',A+' и '+B+' здесь не пересекаются']:[A+' и '+B+' здесь не пересекаются',A+' и '+B+' здесь пересекаются'],'посмотри список пар тел в разборе этого шага.',v==='int'?['пересекаются','не пересекаются']:['не пересекаются','пересекаются'],x=>null);
      else if(!body.test(k[0])&&!body.test(k[1])) choice('int.'+k.join('_'),v,r,'Как расположены '+A+' и '+B+': пересекаются или скрещиваются?',[A+' и '+B+(v==='int'?' пересекаются':' скрещиваются'),A+' и '+B+(r==='int'?' пересекаются':' скрещиваются')],HINT.pos,v==='int'?['пересекаются','скрещиваются']:['скрещиваются','пересекаются'],x=>A+' '+B+(x==='int'?' пересекаются':' скрещиваются')); }
    return out; }
  if((Y.includes('ready')||Y.includes('build'))&&view&&keys.some(k=>k[0]==='inter')){ const v=Y.includes('ready')?'ready':'build', r=v==='ready'?'build':'ready', s={ready:'уже есть', build:'ещё строят по точкам'}, k=keys.find(k=>wrong(f,all,k,view,r));
    if(k) choice('ready.'+view,v,r,Wh+'линия пересечения уже есть или её ещё строят по точкам?',v==='ready'?[wh+'линия пересечения уже есть',wh+'линию пересечения ещё строят по точкам']:[wh+'линию пересечения ещё строят по точкам',wh+'линия пересечения уже есть'],HINT.ready,[s[v],s[r]],x=>'линия пересечения '+(x==='ready'?'уже есть':'строить по точкам'));
    return out; }
  /* форма */
  const shape=['circle','ellipse','lines','hyp','parab','point','rect','seg'].find(x=>Y.includes(x));
  if(shape){ const ck=keys.find(k=>CUTTER[k.join(' ')]), v=shape;
    /* само сечение (без проекции): по какой линии; отрезок тут не вариант */
    if(ck&&BY[v]&&!view){ const [who0,what,gen]=CUTTER[ck.join(' ')], who=/^Сфера-посредник/.test(f.t)?'сфера-посредник':who0, r=(RIVAL[v]||[]).find(r=>r!=='seg'&&BY[r]&&wrong(f,all,ck,view,r));
      if(r){ const q=who?'По какой линии '+who+' режет '+what+': '+BY[v]+' или '+BY[r]+'?':'Какой линией получается сечение '+gen+' на этом шаге: '+INS[v]+' или '+INS[r]+'?';
        choice('cut.'+ck.join('_'),v,r,q,who?[who+' режет '+what+' '+BY[v],who+' режет '+what+' '+BY[r]]:['сечение '+gen+' получается '+INS[v],'сечение '+gen+' получается '+INS[r]],HINT.cut,who?[BY[v],BY[r]]:[INS[v],INS[r]],()=>null); } return out; }
    const k=keys.find(k=>single(k)&&!/^(pf)$/.test(k.join(' '))&&!(k.join(' ')==='sec'&&!view));
    const s=ck&&view&&CUTTER[ck.join(' ')][0]?N('сечение '+CUTTER[ck.join(' ')][2]+' '+CUT_BY[ck.join(' ')],'',null,'n'):k&&single(k), key=ck&&view&&CUTTER[ck.join(' ')][0]?ck:k;
    if(!s||!INS[v]) return out;
    /* прямая эллипсом или окружностью не бывает: такая запись — о другом предмете */
    if(key.length===1&&/^(a|b|l|h|h1|f|n|t|t1|t2)$/.test(key[0])&&v!=='seg'&&v!=='point') return out;
    /* плоскость окружностью не изображается: запись — о том, что в ней лежит */
    if(key.length===1&&/^(alpha|beta|gamma|sigma|mu|plane)$/.test(key[0])&&v!=='seg'&&v!=='lines') return out;
    const r=(RIVAL[v]||[]).find(r=>wrong(f,all,key,view,r)), verb=s.g==='p'?'изображаются':'изображается';
    if(!r) return out;
    /* без проекции спрашиваем только о пути точки: «чем изображается» без проекции — не вопрос */
    if(!view){ if(key[0]!=='path'||!BY[v]) return out; const P=ent(key[1]||'')||{}, who='точка'+(P.pt?' '+P.pt:'');
      choice('path.'+key.join('_'),v,r,'По какой линии в пространстве движется '+who+' при вращении: '+BY[v]+' или '+BY[r]+'?',[who+' при вращении движется '+BY[v],who+' при вращении движется '+BY[r]],HINT.shape,[BY[v],BY[r]],()=>null); return out; }
    const I=s.g==='p'?INSP:INS;
    choice('shape.'+key.join('_')+'.'+view,v,r,'Чем '+wh+verb+' '+s.nom+': '+I[v]+' или '+I[r]+'?',[wh+s.nom+' '+verb+' '+I[v],wh+s.nom+' '+verb+' '+I[r]],HINT.shape,[I[v],I[r]],x=>ck?null:s.nom+' '+INS[x]);
    return out; }
  /* натуральная величина и искажение */
  if(Y.includes('true')||Y.includes('distort')){ const v=Y.includes('true')?'true':'distort', r=v==='true'?'distort':'true', s={true:'в натуральную величину', distort:'с искажением'};
    const general=keys.every(k=>/^(ad|ak|am|ab|ao)$/.test(k[0]))&&keys.length>1;
    if(general){ if(wrong(f,all,keys[0],'1','true')) choice('gen.distort','distort','true','Отрезок общего положения виден на проекциях в натуральную величину или с искажением?',['отрезок общего положения на проекциях искажён','отрезок общего положения виден на проекциях в натуральную величину'],HINT.true,['с искажением','в натуральную величину'],()=>null); return out; }
    const k=keys.find(k=>k[0]!=='hyp'&&single(k)&&!/^(x|sec|pf|circ)$/.test(k[0]));
    if(k&&view&&wrong(f,all,k,view,r)){ const s0=single(k), verb=s0.g==='p'?'выглядят':'выглядит';
      choice('true.'+k.join('_')+'.'+view,v,r,'Как '+wh+verb+' '+s0.nom+': в натуральную величину или с искажением?',[wh+s0.nom+' '+verb+' '+s[v],wh+s0.nom+' '+verb+' '+s[r]],HINT.true,[s[v],s[r]],x=>s0.nom+' '+(x==='true'?'в натуральную величину':'искажается')); } return out; }
  if(Y.includes('rtri')){ if(keys.some(k=>/^(ad|ak|am|ab|ao)$/.test(k[0]))) add('rtri',{hint:HINT.true, words:()=>null, open:{q:'Какую фигуру строят, чтобы найти натуральную длину отрезка общего положения?', ok:['rtri'], bad:['circle','ellipse','rect']}}); return out; }
  if(Y.includes('keep')||Y.includes('change')){ const v=Y.includes('keep')?'keep':'change', k=keys.find(k=>k[0]==='height'&&k.length===1||single(k));
    if(k&&wrong(f,all,k,view,v==='keep'?'change':'keep')){ const t=k[0]==='height'?'высота точки':/^pt_/.test(k[0])?'положение точки '+UP(k[0].slice(3)):k[0]==='mn'?'положение точек прямой MN':k[0]==='h'&&k.length===1?'положение горизонтали h':null;
      if(t) add('keep.'+k.join('_'),{hint:'вспомни, что при этом вращении стоит на месте, а что движется.', words:()=>null, yesq:{q:'Меняется ли '+t+' при этом вращении: да или нет?', truth:v==='change'}}); } return out; }
  /* положение к плоскости проекций */
  const pos=['par1','par2','perp1','perp2'].find(x=>Y.includes(x));
  if(pos){ const k=keys.find(k=>single(k)&&!/^(sec|inter|x)$/.test(k[0])&&!/^pt_/.test(k[0])), v=pos.slice(0,-1), n=pos.slice(-1), r=v==='par'?'perp':'par';
    if(k&&wrong(f,all,k,view,r+n)){ const s=single(k), P='π'+SUB(n), WD={par:PAR, perp:PERP};
      choice('pos.'+k.join('_')+'.'+n,pos,r+n,'Как '+(s.g==='p'?'расположены ':s.g==='m'?'расположен ':s.g==='n'?'расположено ':'расположена ')+s.nom+' относительно плоскости '+P+': параллельно или перпендикулярно?',[s.nom+' '+WD[v][s.g]+' плоскости '+P,s.nom+' '+WD[r][s.g]+' плоскости '+P],HINT.pos,v==='par'?['параллельно','перпендикулярно']:['перпендикулярно','параллельно'],x=>s.nom+' '+(x.startsWith('par')?'параллельно':'перпендикулярно')+' pi'+n,true); }
    return out; }
  /* перпендикулярно / параллельно друг другу */
  const rel=Y.includes('perp')?'perp':Y.includes('par')?'par':null;
  if(rel){ const r=rel==='perp'?'par':'perp', k=keys.find(k=>k.length===2&&ent(k[0])&&ent(k[1])&&!PAIR[k.join(' ')]&&ent(k[0]).nom!==ent(k[1]).nom&&!/^(height|path|pi1|pi2|pvertex|sec|perpline)$/.test(k[0])&&!/^pt_/.test(k[0])&&!/^pt_/.test(k[1])&&wrong(f,all,k,view,r));
    if(k){ const A=ent(k[0]), B=ent(k[1]), WD={par:PAR, perp:PERP}, ab=A.nom+' '+WD[rel][A.g]+' '+B.dat, no=A.nom+' '+WD[r][A.g]+' '+B.dat;
      choice('rel.'+k.join('_')+'.'+(view||'-'),rel,r,'Как '+wh+'расположены '+A.nom+' и '+B.nom+': перпендикулярно или параллельно?',[wh+ab,wh+no],rel==='perp'?HINT.perp:HINT.pos,rel==='perp'?['перпендикулярно','параллельно']:['параллельно','перпендикулярно'],x=>A.nom+' '+(x==='perp'?'перпендикулярно':'параллельно')+' '+B.dat,true);
      /* «чему перпендикулярна …?» — верные: все предметы, о которых так записано; неверные: о которых записано обратное */
      const partners=(v)=>[...new Set(all.filter(g=>g.yes.includes(v)&&(view==null?g.views.includes('-'):g.views.includes(view))).flatMap(g=>g.keys).filter(q=>q.length===2&&q[0]===k[0]&&ent(q[1])).map(q=>q[1]))];
      const ok=partners(rel), bad=partners(r).filter(x=>!ok.includes(x));
      if(ok.length&&k[1]!=='x') add('what.'+rel+'.'+k[0]+'.'+(view||'-'),{hint:rel==='perp'?HINT.perp:HINT.pos, words:()=>null, what:{q:'Чему '+wh+WD[rel][A.g]+' '+A.nom+'?', ok, bad}}); }
    return out; }
  /* принадлежность и прохождение */
  if(Y.includes('on')){ const k=keys.find(k=>k.length===2&&ent(k[0])&&ent(k[1])&&(ent(k[0]).pt||ent(k[1]).pt));
    if(k){ const a=ent(k[0]), b=ent(k[1]), P=a.pt?a:b, L=a.pt?b:a, lt=a.pt?k[1]:k[0];
      if(!L.pt&&/^(h|h1|f|sigma|mu|beta|plane)$/.test(lt)) add('through.'+lt,{hint:'посмотри, с какой точки это начинают строить на шаге.', words:()=>null, pt:{q:'Через какую точку проводят '+L.acc+'?', ok:points(all,lt)}});
      else if(!L.pt) add('where.'+P.pt,{hint:'вспомни, откуда взялась эта точка.', words:()=>null, what:{q:'На чём лежит '+P.nom+'?', ok:lies(all,a.pt?k[0]:k[1]), bad:[], on:true}}); } }
  return out; }
/* все точки, через которые записано прохождение прямой; все предметы, на которых записана точка */
const points=(all,l)=>[...new Set(all.filter(g=>g.yes.includes('on')).flatMap(g=>g.keys).filter(q=>q.length===2&&q.includes(l)).map(q=>q.find(x=>x!==l)).filter(x=>/^pt_/.test(x)).map(x=>x.slice(3)))];
const lies=(all,p)=>[...new Set(all.filter(g=>g.yes.includes('on')).flatMap(g=>g.keys).filter(q=>q.length===2&&q.includes(p)).map(q=>q.find(x=>x!==p)))];

/* ── список вопросов шага: сначала о текущем шаге, по одному на объяснение; виды чередуются ── */
const text0=(C,k)=>[C.q.cond].concat(C.q.steps.slice(0,k+1).map(s=>[s.t,s.title,s.x&&s.x.goal,s.x&&s.x.why,s.x&&[].concat(s.x.how).join(' ')].join(' '))).join(' ');
const memo=new Map();
function guarded(t,C,k,used,mode){ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:1, why:used}], concept:null},mode||'try'); return g.text&&g.text.replace(/\s+/g,'')===t.replace(/\s+/g,'')?g.text:null; }
/* судья не должен спорить с записью: верное значение он не отвергает, неверное не подтверждает */
function agrees(c,C,k){ if(!c.choice||!c.words) return true; for(const o of c.choice.opts){ const w=c.words(o.v); if(!w) continue; const y=YN.judge((c.view?WHERE[c.view]+' ':'')+w+'?',C,k); if(y&&y.v!==o.ok) return false; } return true; }
function list(C,k,mode){ const s=C.site, key=(s?s.d+'.'+s.n:C.q.type+'.'+C.q.seed+'.'+(C.q.kind||''))+':'+k+':'+(mode||'try'); if(memo.has(key)) return memo.get(key);
  const all=(FACTS.of(C,k)||[]), T=text0(C,k), seen=new Set(), sigs=new Set(), asked=new Set(), L=[], text=c=>(c.choice||c.open||c.what||c.pt||c.yesq).q;
  /* подписи вопроса есть в тексте этой задачи: чужих букв не называем */
  const own=q=>{ const A=new Set((T.replace(/[₀-₉′″‴]/g,'').match(/[A-Z]/g))||[]); return ((q.replace(/А–А/g,'').match(/[A-Z]/g))||[]).every(c=>A.has(c)); };
  for(const now of [true,false]) for(const f of all.filter(f=>!!f.now===now)){
    if(seen.has(f.t)) continue;
    const C0=candidates(f,all,C).filter(c=>!sigs.has(c.sig)&&!asked.has(text(c))&&own(text(c)+' '+(c.yn||[]).join(' '))&&agrees(c,C,k));
    if(!C0.length||!guarded(f.t,C,k,[f.t],mode)) continue;
    const c=C0[L.length%C0.length]; seen.add(f.t); asked.add(text(c)); C0.forEach(x=>sigs.add(x.sig)); L.push(Object.assign(c,{now})); }
  if(memo.size>400) memo.clear(); memo.set(key,L); return L; }

/* вопрос из кандидата: style 0 — «или», 1 — «верно ли» (truth — верное ли утверждение) */
function ask(c,style,truth){ if(c.choice){ if(style&&c.yn) return {c, type:'yn', truth, q:'Верно ли, что '+c.yn[truth?0:1]+'?'}; return {c, type:'choice', q:c.choice.q}; }
  if(c.yesq) return {c, type:'yesq', truth:c.yesq.truth, q:c.yesq.q}; if(c.what) return {c, type:'what', q:c.what.q}; if(c.pt) return {c, type:'pt', q:c.pt.q}; return {c, type:'open', q:c.open.q}; }

/* ── разбор ответа ── */
const norm=s=>' '+String(s||'').replace(/^\s*\+\s*$/,'да').replace(/^\s*[-−–]\s*$/,'нет').toLowerCase().replace(/ё/g,'е').replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d)).replace(/[^a-zа-я0-9α-ω⟂∥|′″?]+/g,' ').replace(/\s+/g,' ').trim()+' ';
const START=/(?<![а-я])(по(го|га)ня(й|йте)( меня)?|(по)?(на)?спраш(ивай|ай|ивайте)( меня)?|поспроси( меня)?|(с|з)адай(те)? (мне )?(еще )?(какой ?(нибудь|то) )?(вопрос|вапрос|вопросик|вопросы)|(по)?задавай(те)? (мне )?вопрос\S*|спроси(те)? (меня|что ?нибудь|чтонибудь|по (этому )?шагу)|спрашивай(те)?( меня)?$|опроси(те)?( меня)?|устрой (мне )?(опрос|экзамен|тест|допрос)|про(э|е)кзаменуй|(про)?тестируй меня|проверь (мои )?знани\S*|давай (квиз|опрос|вопросы|вопрос по)|хочу (опрос|вопросы по)|экзаменуй меня|вопрос мне по шагу)|^ (ну |давай )*(еще|следующий|другой) (вопрос|вопросик)( по шагу| по этому шагу)?( пожалуйста| давай)? $/;
const START2=/(?<![а-я])((можешь|можете|можно|давай|хочу|будешь|умеешь|можем|прошу) (ты )?(чтобы? ты )?(меня )?(еще )?(поспрашива\S*|погоня\S*|опрос\S*|опрашива\S*|потренир\S*|протестир\S*|проэкзамен\S*|поэкзамен\S*)|(потренируй|натаскай|поэкзаменуй|попытай|погоняешь|поспрашиваешь)( меня)?|давай (ка )?(тест(ик)?|викторин\S*|зачет|экзамен|квиз)|(с|з)адай(те)? (мне )?(какую ?(нибудь|то) )?задач\S*|спроси (у меня|по теме)|провер(ь|ить) (знаю|понял\S*|понимаю|усвоил\S*) ли я(?=( (этот |эту |все |весь )?(шаг|тему|материал)\S*)? $))(?![а-я])|(?<![а-я])(хочу (проверить себя|провериться)|поспрошай( меня)?|(проведи|сделай|организуй)( мне| со мной)? (опрос|тест\S*|экзамен|зачет|викторин\S*)|(опрос|тест|экзамен|зачет) (мне )?(устрой|проведи|сделай|давай)|(с|з)адай(те)? (мне )?(\S+ )?(вопрос\S*|вапрос\S*)|поигра\S+ в вопросы|провер\S* (меня )?вопрос(ами|иками)|проверь (как|насколько) я (понял\S*|усвоил\S*|знаю)( (эту |этот )?(тему|шаг|материал))? $)(?![а-я])|^ (квиз|викторин\S*|опрос|тест|тестик|вопросы( по (этому )?шагу)?( давай)?) $/;
/* просьба прекратить или сам вопрос студента — не просьба об опросе */
const NOSTART=/(?<![а-я])((?<!спроси )у меня|можно (мне )?(задать|спросить)|я (хочу )?(задам|спрошу|задать|спросить)|не (надо|задавай|спрашивай|хочу|гоняй|нужно)|хватит|перестань|прекрати)(?![а-я])/;
const MORE=/^ (а |ну |ок |окей |да |хорошо |теперь )*(давай )?(еще|ище|следующ\S*|дальше|другой|другое|новый|next)( давай)?( вопрос\S*| вопросик| один| раз| дальше| что ?нибудь)* (давай |пожалуйста |плиз )?$|^ (а |ну )?(давай|погнали|го|поехали)( еще| дальше| следующий)? $/;
const QUIT=/^ (ну |а |все |всё |ладно |ок )*(хватит|перестань|прекрати|стоп|достаточно|надоело|не хочу( больше)?|отстань|закончим|заканчивай|не надо( больше)?( вопросов)?)( спасибо| вопросов| опрос\S*| меня| спрашивать| гонять)* $/;
const DUNNO=/^ (я |ну |а |эм |хм |блин |вообще |честно |если честно )*(не знаю|незнаю|хз|без понятия|понятия не имею|сдаюсь|сдаюс|не помню|затрудняюсь|подскажи\S*|подсказк\S*|дай подсказку|намекни|помоги|не могу( ответить)?|не уверен\S*)( если честно| что то| чето| блин| пожалуйста| плиз| \?)* $/;
const AGAIN=/^ (а |что |чего |чо |не )*(пон(ял|има)\S* (вопрос\S*|о чем вопрос)|повтори\S*( вопрос)?|какой вопрос|что ты спросил\S*|еще раз вопрос) $|^ (что|чего|а|чо) \?? ?$/;
const CHAT=/^ (спасибо|спс|понял\S*|понятно|ясно|ок|окей|ладно|привет|здравствуй\S*|круто|класс|ого)( спасибо| большое)* $/;
const QW=/(?<![а-я])(почему|почиму|зачем|отчего|что такое|что значит|что это|как (это |тут |мне )?(понять|построить|сделать|найти|провести|начертить|узнать|проверить|определить|это)|а как|объясни\S*|расскажи\S*|не понимаю|в чем|чем отличается|покажи)(?![а-я])/;
const HEDGE='(?:ну |да ну |думаю |наверное |наверно |по моему |вроде |кажется |скорее всего |это |точно |конечно |однозначно )*';
const YES=new RegExp('^ '+HEDGE+'(да|ага|угу|верно|точно|конечно|правда|так и есть|именно|правильно|yes|ес)(?![а-я])'), NO=new RegExp('^ '+HEDGE+'(нет|не|неа|не а|неверно|неправда|не так|ложь|наоборот|no|нит)(?![а-я])');
/* «да» и «нет» вместе («да нет», «нет, верно», «не совсем») — не ответ; «точно нет» — «нет» */
const yes=q=>YES.test(q)&&!/ (нет|не|неа|неверно|неправда|ложь)(?![а-я])/.test(q), no=q=>NO.test(q)&&!/ (да|ага|угу|совсем|всегда|знаю|уверен\S*)(?![а-я])/.test(q)&&!/^ (нет|неа)(?= ).*(?<! не) (верно|правда|правильно|так)(?![а-я])/.test(q);
/* какие значения из списка названы: длинное слово перекрывает короткое («штрихпунктирной» — не «штриховой») */
function named(q,values){ let s=q; const hit=[]; const order=values.slice().sort((a,b)=>(b==='dashdot'?1:0)-(a==='dashdot'?1:0)||(b==='skew'?1:0)-(a==='skew'?1:0)||(b==='distort'?1:0)-(a==='distort'?1:0));
  for(const v of order){ const re=RX[v.replace(/^(par|perp)[123]$/,'$1')]; if(!re) continue; const g=new RegExp(re.source,'g'); if(!g.test(s)) continue; hit.push(v); s=s.replace(new RegExp(re.source,'g'),' ◊ '); } return hit; }
/* «не окружность, а отрезок» → «отрезок»; прочее отрицание названного значения — не разбираем */
function unneg(q){ const m=/ не .+? а (.+)$/.exec(q); return m?' '+m[1]:q; }
/* просьба о другом («проверь меня», «как дальше», «покажи», «я провёл…») — не ответ на вопрос */
const ELSE=/(?<![а-я])(проверь\S*|чекни|сверь|глянь|посмотри|покажи|скажи|дай|реши\S*|помоги мне (построить|сделать)|что (дальше|делать|мне)|я (правильно|верно|провел|провела|построил|построила|начертил|начертила|сделал|сделала|нарисовал|нарисовала))(?![а-я])/;
/* → true | false | null */
function judge(a,reply,C,k){ const c=a.c; let q=unneg(norm(reply)); /* «перпендикулярно, а не параллельно» — отвергнутый вариант убираем */
  if(a.type==='choice'&&/ не /.test(q)&&named(q,c.choice.opts.map(x=>x.v)).length===2){ const m=q.replace(/ (?:а |и )?не (?!искаж|натур|в натур)(?:по |с |со |под |на )?\S+/,' '); if(named(m,c.choice.opts.map(x=>x.v)).length===1&&!/ (не|нет) /.test(m)) q=m; }
  const neg=/ не /.test(q.replace(/ не (а|знаю) /g,' ').replace(/ не (мен|измен|пересек|искаж|натур|в натур|надо строить|нужно строить)/g,' ~$1'));
  if(a.type==='choice'){ const o=c.choice.opts, hit=named(q,o.map(x=>x.v)); if(hit.length===1&&!neg) return o.find(x=>x.v===hit[0]).ok;
    /* «да» на «A или B?» — не ответ; «первое / второе» — ответ по порядку в вопросе */
    if(!hit.length&&/^Пересекаются ли /.test(c.choice.q)){ const y=yes(q), n=no(q); if(y!==n&&q.trim().split(' ').length<=4) return o.find(x=>x.v===(y?'int':'skew')).ok; }
    if(!hit.length&&!neg){ const say=o.map(x=>x.say.toLowerCase()), Q=c.choice.q.toLowerCase(), first=Q.indexOf(say[0])<Q.indexOf(say[1]); if(/^ (перв\S+|1) (вариант )?$/.test(q)) return first; if(/^ (втор\S+|2) (вариант )?$/.test(q)) return !first; }
    return null; }
  if(a.type==='yn'){ const o=c.choice.opts, said=o[a.truth?0:1].v, hit=named(q,o.map(x=>x.v)), y=yes(q), n=no(q);
    if(hit.length===1&&!neg){ const right=o.find(x=>x.v===hit[0]).ok; if(y&&hit[0]!==said||n&&hit[0]===said) return null; return right; }
    if(hit.length) return null; if(y===n) return null;
    if(q.trim().split(' ').length>4) return null; return y===a.truth; }
  if(a.type==='yesq'){ if(q.trim().split(' ').length>5) return null; const still=/ (не (мен|измен)|остает|остают|сохраня|постоян|на месте)/.test(q); if(still) return yes(q)?null:a.truth===false; const y=yes(q)||/ (меняется|изменяется) /.test(q), n=no(q); return y===n?null:y===a.truth; }
  if(a.type==='open'){ const o=c.open, hit=named(q,o.ok.concat(o.bad)); if(neg||hit.length!==1) return null; return o.ok.includes(hit[0]); }
  if(a.type==='pt'){ const P=(q.replace(/ (через|точку|точка|точки|это|наверное|думаю) /g,' ').trim().match(/^[abcdefkmnstabc]$/i)||[])[0]; if(!P||neg) return null; return c.pt.ok.includes(P)?true:null; }
  if(a.type==='what'){ const w=c.what, hit=[...new Set(w.ok.concat(w.bad))].filter(t=>mentions(q,t)); if(neg||!hit.length) return null; if(hit.every(t=>w.ok.includes(t))) return true; if(hit.every(t=>w.bad.includes(t))) return false; return null; }
  return null; }
/* предмет назван в ответе: буквами («h», «к AB») или словом («горизонтали», «к оси») */
const WORDS={h:'горизонтал\\S*|h', h1:'горизонтал\\S*|h1', f:'фронтал\\S*|f', x:'оси x|ось x|икс\\S*|x|оси', x14:'x14|оси|ось', x45:'x45|оси|ось', n:'n|нормал\\S*', t:'t|касательн\\S*', t1:'t1|касательн\\S*', alpha:'альф\\S*|α', beta:'бет\\S*|β', mu:'мю|μ', gamma:'гамм\\S*|γ', sigma:'сигм\\S*|σ', base:'основани\\S*|окружност\\S*', trace:'trace|след\\S*', perpline:'perpline|перпендикуляр\\S*|нормал\\S*', plane:'plane|плоскост\\S*', pvertex:'pvertex|плоскост\\S*',
  rad:'радиус\\S*', yaxis:'оси цилиндра|ось цилиндра|^ ос[ьи] $', caxis:'оси конуса|ось конуса|^ ос[ьи] $', taxis:'оси тора|ось тора|^ ос[ьи] $', gen:'образующ\\S*', face:'гран\\S*', abcd:'abcd|гран\\S*', aa1:'aa1|ребр\\S*' };
function mentions(q,t){ let w=WORDS[t]; if(!w){ const m=/^pt_([a-z])([0-9]?)$/.exec(t); w=m?m[1]+m[2]:/^([a-z][0-9]?){2,4}$/.test(t)?t+'|'+(t.length===2?t[1]+t[0]:t):t; } return new RegExp('(?<![a-zа-я0-9])(?:'+w+')(?![a-zа-я0-9])').test(q); }

/* ── разговор ── */
function create(o){ o=o||{}; const now=o.now||Date.now, mem=new Map();
  const END='Вопросы по этому шагу у меня кончились. Идём дальше по шагу: построй его на чертеже, а если застрянешь — возьми подсказку.';
  const TAIL=' Ещё вопрос — напиши «ещё».';
  const get=(sid,key)=>{ const x=mem.get(sid); return x&&x.key===key&&now()-x.t<TTL?x:null; };
  const put=(sid,x)=>{ x.t=now(); if(mem.size>4000) mem.delete(mem.keys().next().value); mem.set(sid,x); };
  const keyOf=(C,k)=>(C.site?C.site.d+'.'+C.site.n:C.q.type+'.'+C.q.seed+'.'+(C.q.kind||''))+':'+k;
  /* о чём уже рассказали на этом шаге — не повторяем и после паузы опроса */
  function next(S,C,k,mode,head){ const L=list(C,k,mode), free=L.filter(c=>!S.used.has(c.f.t)&&!S.used.has(c.sig)), c=free.find(c=>c.now===free[0].now&&c.sig.split('.')[0]!==S.last)||free[0];
    if(!c){ S.cur=null; return {text:S.n?END:'По этому шагу готовых вопросов у меня нет, придумывать не буду. Построй шаг на чертеже или возьми подсказку, а на другом шаге напиши «погоняй меня».', kind:'end'}; }
    /* «или» и «верно ли» чередуются; верные и неверные утверждения — тоже */
    const style=c.choice?(S.n+S.off)%2:0; let truth=true; if(c.choice&&style){ truth=(S.m+S.off)%2===0; S.m++; }
    const a=ask(c,style,truth); if(!guarded(a.q,C,k,[c.f.t,a.q],mode)){ S.used.add(c.sig); return next(S,C,k,mode,head); }
    S.used.add(c.f.t); S.used.add(c.sig); S.n++; S.last=c.sig.split('.')[0]; S.cur=a; S.miss=0; S.hints=0; return {text:head+a.q, kind:'ask'}; }
  const simple=a=>a.type==='choice'?'Ответь одним из двух: «'+a.c.choice.opts.map(x=>x.say).sort().join('» или «')+'». '+a.q:a.type==='yn'||a.type==='yesq'?'Достаточно «да» или «нет». '+a.q:a.type==='pt'?'Достаточно одной буквы. '+a.q:'Ответь одним-двумя словами. '+a.q;
  const expl=a=>a.c.f.t;
  /* → {text, kind, v?} | null (реплика не про опрос — обычный ответ) */
  function turn(inp){ const C=inp.C; if(!C||!C.q||!C.q.steps) return null; const FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), sid=String(inp.sid||'anon'), key=keyOf(C,k), mode=inp.mode==='watch'?'watch':'try';
    const raw=String(inp.text||'').slice(0,300), q=norm(raw), S=get(sid,key), words=q.trim().split(' ').length;
    const start=(START.test(q)||words<=10&&START2.test(q))&&!NOSTART.test(q);
    if(start){ const s=S||{key, used:new Set(), n:0, m:0, off:[...key].reduce((a,c)=>a+c.charCodeAt(0),0)%2, cur:null}; const r=next(s,C,k,mode,s.n?'Следующий вопрос. ':'Давай. '); put(sid,s); return r; }
    if(!S) return null;
    if(QUIT.test(q)){ mem.delete(sid); return {text:'Хорошо, опрос окончен. Возвращаемся к построению; захочешь ещё — напиши «погоняй меня».', kind:'quit'}; }
    if(MORE.test(q)){ const r=next(S,C,k,mode,'Следующий вопрос. '); put(sid,S); return r; }
    const a=S.cur; if(!a){ if(/^ (да|ага|конечно|хочу) $/.test(q)){ const r=next(S,C,k,mode,'Следующий вопрос. '); put(sid,S); return r; } return null; }
    if(AGAIN.test(q)){ put(sid,S); return {text:simple(a), kind:'again'}; }
    if(DUNNO.test(q)){ S.hints++; put(sid,S); if(S.hints<2) return {text:'Подсказка: '+a.c.hint+' '+a.q, kind:'hint'}; S.cur=null; return {text:'Разберём. '+expl(a)+TAIL, kind:'tell'}; }
    if(CHAT.test(q)) return null;
    if(QW.test(q)||ELSE.test(q)) return null;
    let v=judge(a,raw,C,k);
    /* сказано вопросом из многих слов («а фронталь это что?») — это вопрос, а не ответ */
    if(/\? $/.test(q)&&(words>4||v===null&&(words>4||/(?<![а-я])(что|где|куда|откуда|как\S*|кто|сколько|когда|можно|нужно|надо|кон\S*)(?![а-я])/.test(q)))) return null;
    if(words>8) return null;
    if(v!==null){ S.cur=null; put(sid,S); return {text:(v?'Да, верно. ':'Нет, неверно. ')+expl(a)+TAIL, kind:'verdict', v}; }
    if(words>5) return null;
    S.miss++; put(sid,S); if(S.miss>2){ S.cur=null; return {text:'Так и не разобрал ответ, поэтому оценивать не буду. '+expl(a)+TAIL, kind:'tell'}; }
    /* назвал предмет, а запись шага этого ни подтверждает, ни опровергает — так и говорим */
    const named_=(a.type==='what'||a.type==='pt')&&/(?<![а-яa-z])([a-z][0-9]?|[a-z]{2,4}|горизонтал\S*|фронтал\S*|плоскост\S*|прям\S*|отрез\S*|ос[ьи])(?![а-яa-z])/.test(q);
    return {text:(named_?'По записи шага такой ответ ни подтвердить, ни опровергнуть не могу, поэтому не оцениваю. ':'Не разобрал ответ, поэтому не оцениваю. ')+simple(a), kind:'unclear'}; }
  const has=(C,k,mode)=>list(C,k,mode).length>0;
  return {turn, has, pending:sid=>{ const x=mem.get(String(sid||'anon')); return x&&x.cur||null; }}; }
module.exports={create, list, ask, judge, START, norm};
