/* Инженерная графика, ДЗ 3–6 и тетрадь wig7–11: вопрос о СВОЕЙ детали и СВОЁМ шаге — сколько отверстий, какой разрез, где секущая плоскость,
   обозначать ли, совмещать ли половины, волнистая, штриховка, что видно, какой формы линия. Первая фраза — прямой ответ, вторая — почему.
   Паспорт (ig-data.json, tools/parts/make.js) снят с тех же 3D-моделей и того же чертёжного кода, что рисует лист на сайте. Чего в нём нет — не утверждаем.
   match(text, C, k, prev) → {kind, text?, st} | null; text нет — только запомнить предмет реплики. Моделей нет, текст не хранится. */
'use strict';
let data=null; const DATA=()=>data||(data=require('./ig-data.json'));

const norm=s=>String(s==null?'':s).toLowerCase().replace(/ё/g,'е').replace(/[«»"″′‴]/g,' ').replace(/[?!.,;:()]+/g,' ').replace(/(^|\s)к(?=\s+(на |с )?(вид|это|видно|скв))/g,'$1k').replace(/\s+/g,' ').trim();
const has=(t,re)=>re.test(t);
const up=s=>s.charAt(0).toUpperCase()+s.slice(1), low=s=>s.charAt(0).toLowerCase()+s.slice(1);
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' и '+a[a.length-1];
const NUM=['','Одно','Два','Три','Четыре','Пять','Шесть','Семь','Восемь','Девять','Десять'], num=n=>NUM[n]||String(n);

function keyOf(C){ const s=C&&C.site; if(!s) return null; if(/^ig[3-6]$/.test(s.d)) return s.d+'.'+s.n; if(s.d==='wb-ig') return 'wig.'+s.n; return null; }

/* ── чего не касаемся ── поддакивание, рассказ о своём действии, готовое, другой шаг, не по предмету */
const SILENT=[
  /^(ну )?(ок|окей|ага|угу|да|нет|понял\S*|понятно|ясно|ладно|хорошо|готово|спасибо|спс)( (понял\S*|ясно|спс|спасибо))?$/,
  /(^| )(я )?(уже |не стал |не стала )?(провел\S?|заштриховал\S?|поставил\S?|нарисовал\S?|начертил\S?|сделал\S?|построил\S?|убрал\S?|отметил\S?|соединил\S?|стал\S? подписывать)( |$)/,
  /(^| )(дай|скинь|пришли|покажи|напиши|начерти|нарисуй) (мне )?(\S+ )?(ответ|решени|чертеж|картинк|готов|профильн|разрез)|реши( |\S* за)|за меня|координат|сколько мм|готов(ый|ое|ую) (ответ|решени|чертеж)/,
  /следующ\S* шаг|прошл\S* шаг|предыдущ\S* шаг|перв\S* шаг|на шаге \d|что (будет )?дальше|после этого шага|шагов (осталось|еще)|что мы (уже )?(сделали|делали)|с чего начать|план (всей )?(работы|задачи)/,
  /(^| )(да|так|ок|норм|нормально|правда|же)$|верно|правильно|проверь/,   /* сверка утверждения — не наш ответ */
  /(^| )(если|откуда|точек|точки|точку|точка|вершин\S*|порядк\S*|размер\S*|длин\S*|расстояни\S*|натуральн\S*|границ\S*)( |$)|с какой стороны/,
  /получил|вышл|вышел|ерунд|излом|совпал|поменял/,
  /(^| )не (?!видн|видим|пойму|понятно|сквозн|насквозь)/,
  /погод|анекдот|фильм|стих|матан|подписк|экзамен|как дела|ты кто|кто ты|аксонометр|(^| )гост($| )|шрифт|что такое|что называ|определени|чем отличается|в чем разница/];

/* общие вопросы курса («почему…», «когда…», «какой толщины», правило про симметричную деталь) — не о своей детали; реплика вслед разбирается раньше */
const GENERAL=/(^| )(почему|зачем|отчего|для чего|когда|чем|обязательно)( |$)|толщин|градус|под 30|под 45|под каким|высот\S* букв|участк|(^| )кривой( |$)|симметричн/;

/* ── предмет ── */
const VIEW=t=>{ const v=[]; if(has(t,/слева|сбоку|профильн\S* вид|боков\S* вид/)) v.push('L'); if(has(t,/сверху|в плане|на плане|горизонтальн\S* (вид|проекц)/)) v.push('T');
  if(has(t,/спереди|на главн|главный вид|главном виде|фасад|фронтальн\S* (вид|проекц)/)) v.push('F'); return v.length===1?v[0]:null; };
const VW={F:'на главном виде',T:'на виде сверху',L:'на виде слева'};
const cutWord=t=>has(t,/фронтальн|на главн|спереди/)?'F':has(t,/профильн|слева|сбоку/)?'L':has(t,/горизонтальн|сверху|(^| )а ?-? ?а($| )|а[-–—]а/)?'H':null;

function stepOf(C,k,P){ const st=(C.q.steps||[])[k]||{}, t=String(st.title||''), o={title:t, cut:null, el:-1, kind:'other', text:String(st.t||'')};
  if(/^Разрез А/.test(t)) Object.assign(o,{kind:'cut',cut:'H'});
  else if(/^Фронтальный разрез/.test(t)) Object.assign(o,{kind:'cut',cut:'F'});
  else if(/^Профильный разрез/.test(t)) Object.assign(o,{kind:'cut',cut:'L'});
  else if(/^Разрезы/.test(t)) Object.assign(o,{kind:'cut',cut:'FL'});
  else { const top=/^Вид сверху: (.+)$/.exec(t), nm=top?top[1]:t; const i=P.feats.findIndex(f=>f.name.toLowerCase()===nm.toLowerCase());
    if(i>=0) Object.assign(o,{kind:top?'top':'feat', el:i}); else if(/^Вырез K/.test(t)) Object.assign(o,{kind:'feat', el:P.feats.findIndex(f=>f.kind==='sub')}); }
  return o; }

const subs=P=>P.feats.map((f,i)=>i).filter(i=>P.feats[i].kind==='sub');
const adds=P=>P.feats.map((f,i)=>i).filter(i=>P.feats[i].kind==='add');
/* отверстие K: «сквозное …» по названию, иначе то, что достраивают на виде сверху */
const kOf=P=>{ const a=subs(P).filter(i=>/сквозное/i.test(P.feats[i].name)); return a.length?a:P.topk.length?P.topk:subs(P).length===1?subs(P):[]; };
/* названные в реплике элементы → номера; null — ничего не названо; [] — названо то, чего в детали нет */
function named(t,P){
  const F=P.feats, by=re=>F.map((f,i)=>re.test(f.name)?i:-1).filter(i=>i>=0), dia=/(?:ø|диаметр\S* )(\d{1,3})/.exec(t);
  if(dia) return by(new RegExp('Ø'+dia[1]+'(?!\\d)'));
  if(has(t,/квадратн/)) return by(/квадратн/i);
  if(has(t,/коническ/)) return by(/коническ/i);
  if(has(t,/прямоугольн/)) return by(/прямоугольн/i);
  if(has(t,/поперечн/)) return by(/поперечн/i);
  if(has(t,/(^| )(k|к это|отверстие к|отверстия к)($| )/)) return kOf(P);
  if(has(t,/полост/)) return by(/полост/i);
  if(has(t,/(^| )паз/)) return by(/^паз/i);
  if(has(t,/вырез/)){ const a=by(/^вырез/i); return a.length?a:kOf(P); }
  if(has(t,/ребр(о|а|у|ом|ышк)/)&&has(t,/жестк/)) return F.map((f,i)=>f.rib?i:-1).filter(i=>i>=0);
  for(const [re,n] of [[/призм/,/призм|параллелепипед/i],[/конус/,/^(усеченный )?конус/i],[/(^| )шар/,/^шар/i],[/пирамид/,/пирамида/i],[/цилиндр/,/^цилиндр|^отверстие ø/i]])
    if(has(t,re)){ const a=by(n); return a.length||!/конус/.test(t)?a:by(/коническ/i); }
  return null; }
/* о каком элементе речь: названный → элемент шага (пустота) → единственный → прошлый */
function element(t,P,S,prev){ const n=named(t,P); if(n) return n;
  if(has(t,/отверсти|дыр|(^| )(его|их|оно|она|он)($| )|линии (от )?вырез/)){ if(S.el>=0&&P.feats[S.el].kind==='sub') return [S.el]; if(prev&&prev.el&&prev.el.length) return prev.el; const s=subs(P); return s.length===1?s:kOf(P); }
  if(S.el>=0) return [S.el]; if(prev&&prev.el&&prev.el.length) return prev.el; return []; }
const nameOf=(P,els)=>{ const k=kOf(P); return els.length===k.length&&els.every(i=>k.includes(i))&&els.length>1?'отверстие K':list(els.map(i=>'«'+P.feats[i].name+'»')); };

/* ── разрезы ── */
const CN={F:'фронтальный разрез (на месте главного вида)', L:'профильный разрез (на месте вида слева)', H:'горизонтальный А–А (на месте вида сверху)'};
const has3=P=>['F','L','H'].filter(c=>c==='F'?P.sp.F!=='view':c==='L'?P.sp.L!=='view':!!P.hz);
const isHalf=(P,c)=>c==='F'?/half|stepH/i.test(P.sp.F):c==='L'?P.sp.L==='half':/half/.test(P.sp.H);
const typeWord=(P,c)=>c==='F'?{half:'половинный',full:'полный',stepH:'ступенчатый, совмещённый с половиной вида',step:'ступенчатый',view:''}[P.sp.F]:isHalf(P,c)?'половинный':'полный';
const CUTN={F:'Фронтальный разрез',L:'Профильный разрез',H:'Разрез А–А (горизонтальный)'};
const whyType=(P,c)=>{ if(c==='F'){ if(P.sp.F==='stepH') return 'Отверстия не лежат в одной плоскости, поэтому плоскость ломают ступенями, а деталь симметрична слева направо — слева оставляют вид.';
      if(P.sp.F==='step') return 'Отверстия не лежат в одной плоскости, поэтому плоскость ломают ступенями; слева и справа деталь разная — половину вида не оставляют.';
      return P.sp.F==='half'?'Деталь симметрична слева направо, поэтому половину вида и половину разреза совмещают.':'Деталь несимметрична слева направо, поэтому половину вида и половину разреза совмещать нельзя.'; }
  if(c==='L') return P.sp.L==='half'?'Деталь симметрична спереди назад, поэтому половину вида и половину разреза совмещают.':'Деталь несимметрична спереди назад, поэтому половину вида и половину разреза совмещать нельзя.';
  return P.sp.H==='half'?'Слева остаётся половина вида, справа половина разреза, граница — по вертикальной оси.':P.sp.H==='halfD'?'Граница идёт по горизонтальной оси: сверху остаётся вид, снизу разрез.':'По осям вида сверху совместить вид с разрезом здесь нельзя, изображение несимметрично.'; };
const typeLine=(P,c)=>CUTN[c]+' — '+typeWord(P,c)+'.';
const shortAll=P=>has3(P).map(c=>low(CUTN[c])+' — '+typeWord(P,c)).join('; ');
/* обозначение */
const letter=(P,c)=>c==='F'?P.lt.f:c==='L'?P.lt.p:P.lt.h;
const whyDes=(P,c)=>{ const L=letter(P,c); if(!L) return 'Секущая плоскость — плоскость симметрии детали, и разрез стоит в проекционной связи.';
  if(c==='H') return 'Эта плоскость не плоскость симметрии: на главном виде чертят разомкнутую линию со стрелками, над разрезом пишут «'+L+'–'+L+'».';
  if(c==='F'&&/step/.test(P.sp.F)) return 'Ступенчатый разрез обозначают всегда: разомкнутая линия со стрелками на виде сверху и «'+L+'–'+L+'» над разрезом.';
  return 'Плоскость не является плоскостью симметрии детали: чертят разомкнутую линию со стрелками и над разрезом пишут «'+L+'–'+L+'».'; };
const wavyOf=(P,c)=>!!(c==='F'?P.sp.xb:c==='L'?P.sp.yb:P.sp.tb);
const WAVY_WHY='На оси лежит ребро: ось — штрихпунктирная, а ребро должно остаться на чертеже, поэтому вид и разрез разделяют волнистой линией в обход него.';
const planeOf=(P,c,S)=>{ const z=c==='H'&&/на высоте (\d+) мм/.exec(S.text); if(c==='F') return /step/.test(P.sp.F)?'фронтальная ступенчатая — ломается уступами, чтобы пройти через оси отверстий':'фронтальная — через ось детали, параллельно главному виду; переднюю часть мысленно убирают';
  if(c==='L') return 'профильная — через ось детали; левую часть мысленно убирают';
  return 'горизонтальная — '+(z?'на высоте '+z[1]+' мм':'на уровне, показанном на главном виде')+'; сам разрез ставят на место вида сверху'; };
/* что пересекает плоскость */
function inside(P,c){ const a=[], b=[], out=[]; P.feats.forEach((f,i)=>{ const x=f.cut[c]; if(!f.rib&&(x===true||x==null&&i===0&&f.kind==='add')){ const to=f.kind==='add'?a:b; if(!to.includes(f.name)) to.push(f.name); } }); return {a,b}; }   /* тонкое ребро вдоль не штрихуют — в списке его нет */

/* ── видимость ── */
function seen(P,els,V){ let v=0, h=0; els.forEach(i=>{ const o=P.feats[i].v[V]||{}; v+=o.vis||0; h+=o.hid||0; }); return v||h?(h===0?'vis':v===0?'hid':'mix'):null; }

/* ── форма линии: что даёт пустота на поверхностях ── */
const SURF={sph:'по шару',cyl:'по цилиндру',cone:'по конусу',hcyl:'по поперечному отверстию',flat:'по плоским граням'};
const LINE={line:'прямые', circ:'дуги окружностей', ell:'части эллипсов', hyp:'гиперболы', par:'параболы', space:'пространственные кривые'};
function lines(P,els){ const o={}, add=(s,l)=>{ (o[s]=o[s]||new Set()).add(l); };
  P.cuts.forEach(c=>{ if(els.includes(c.a)) add(c.s,c.line); else if(els.includes(c.b)&&P.feats[c.b].kind==='sub') add((P.feats[c.a].prims.map(p=>p.t).find(x=>/^(sph|cyl|cone|hcyl)$/.test(x)))||'flat',c.line); });
  const flatBody=adds(P).some(i=>P.feats[i].prims.some(p=>/box|ngon|npyr|prism/.test(p.t))), types=els.map(i=>P.feats[i].prims.map(p=>p.t)).reduce((a,x)=>a.concat(x),[]);
  const flatHole=types.length&&types.every(t=>/box|ngon|npyr|prism|hp/.test(t));
  if(flatBody){ if(flatHole) add('flat','line'); else if(types.every(t=>t==='cyl')) add('flat','circ'); else return {}; }
  return o; }
const lineText=o=>Object.keys(o).map(s=>SURF[s]+' — '+list([...o[s]].map(x=>s==='flat'&&x==='circ'?'окружности и их дуги':LINE[x]))).join('; ');

/* ── намерение ── порядок важен: сначала то, что узнаётся однозначно */
function intent(t){
  if(has(t,/(скольк|скок|всего)\S*.*(отверст|дыр|дырок|вырез)|(отверст|дыр|дырок)\S* .*(скольк|скок)/)) return 'count';
  if(has(t,/сквозн|насквозь|глух|навылет/)) return 'through';
  if(has(t,/волнист|(на оси|на ось)\S* ребро|ребро на оси/)) return 'wavy';
  if(has(t,/штрихов(ые|ых|ую|ой|ая|ую лини\S*) .*половин\S* вида|половин\S* вида .*штрихов(ые|ых|ую|ой|ая)($| )/)) return 'nodash';
  if(has(t,/штрихуют|штрихуетс|штрихуем|штриховать|штриховк|заштрихов|штрихую($| )/)) return 'hatch';
  if(has(t,/подпис|обознач|букв|стрелк|надпис/)) return 'des';
  if(has(t,/видн|видим|невидим|штрихов|пунктир|сплошн/)) return 'vis';
  if(has(t,/попада\S* в (разрез|сечен|а)|разрежет|режет (секущая )?плоскост|плоскост\S* (раз)?режет|в разрез\S* попад/)) return 'insec';
  if(has(t,/соедин|совмещ|соединять|пол ?-?вида|половин\S* вида|полразрез/)) return 'join';
  if(has(t,/половин|полный|полн\S+ разрез|разрез\S* полн/)) return 'type';
  if(has(t,/секущ|где (резать|режем|разрезать)|резать где|как (тут |здесь )?(резать|режем)|провести (секущ\S* )?плоскост|плоскост\S* .*(провести|идет|проходит)|идет плоскост|проходит плоскост/)) return 'plane';
  if(has(t,/(какой|какие|что за|это какой|как\S+ (тут|здесь))\S* .*разрез|разрез\S* .*(какой|какие|нужен|надо|получается)|какой разрез|разрез какой/)) return 'cut';
  if(has(t,/какой формы|какая форма|что за форма|что (это )?за (отверст|дыр|вырез)|форма (отверст|вырез)/)) return 'shape';
  if(has(t,/прям(ая|ые|ой|ую|ыми)($| )|крив|дуг[аиу]?($| )|эллипс|гипербол|парабол|окружност|что за лини|какие линии|линия пересечен|что получается/)) return 'line';
  return null; }
const WHY=/^((а|ну|и|это|так|же|а это) )*(почему|отчего|с чего|зачем|для чего)( (так|это|он|она|они|его|ее|их|надо|нужно|нужен|нужна|именно|фронтальн\S*|профильн\S*|половинн\S*|полн\S*|тут|здесь|разрез|волнист\S*|же|вообще))*$/;
const ELSE=/^(а |ну )?(можно|нельзя)?( ли)? ?(как ?-?то )?(иначе|по другому|по-другому|другим способом)( можно| нельзя)?$|^(а )?(по другому|иначе) (можно|нельзя)$/;
const ELSE2=/(^| )(иначе|по другому|по-другому|другим способом)($| )/, DOQ=/^(а )?(что|чё|че) ?(мне )?(тут|здесь)? ?(мне )?(тут |здесь )?(с)?делать$/;

/* паспорт варианта и элементы, что достраивают на виде сверху (шаги «Вид сверху: …») */
const P_=C=>{ const k=keyOf(C), d=k&&DATA()[k]; if(!d) return null; const top=(C.q.steps||[]).map(x=>/^Вид сверху: (.+)$/.exec(String(x.title||''))).filter(Boolean).map(m=>m[1].toLowerCase());
  return Object.assign({topk:subs(d).filter(i=>top.includes(d.feats[i].name.toLowerCase()))},d); };

function follow(t,P,S,C,prev){
  const why=WHY.test(t), other=ELSE.test(t)||ELSE2.test(t)&&t.length<40; if(!why&&!other) return null;
  if(!prev||!prev.topic) return null;
  const c=prev.cut, out=text=>({kind:'why', text, st:prev});
  if(prev.topic==='do'){ const i=prev.el&&prev.el[0]; if(i==null||!P.feats[i]) return null; const n='«'+P.feats[i].name+'»';
    if(other) return out('Способ можно взять другой (через вспомогательные плоскости или параллели), но точки '+n+' получатся те же: высота с главного вида, глубина с вида сверху от оси.');
    return out(prev.kind==='top'?'Чтобы вид сверху был полным: без '+n+' на нём неоткуда взять глубины его точек для вида слева.':'Чтобы показать '+n+' на виде слева: без этих линий по виду не понять форму детали, а дальше их же обведут в разрезе.'); }
  if(prev.topic==='type'||prev.topic==='join'||prev.topic==='cut'){ if(!c||c==='FL') return null; return out(other?'По ГОСТ 2.305 здесь так: '+low(whyType(P,c))+' Другой вариант этому правилу не отвечает.':whyType(P,c)); }
  if(prev.topic==='des'){ if(!c||c==='FL') return null; return out(other?'Нет, это не на выбор, а по ГОСТ 2.305. '+whyDes(P,c):whyDes(P,c)); }
  if(prev.topic==='wavy'){ if(!c||c==='FL') return null; return out(wavyOf(P,c)?WAVY_WHY:'На ось здесь ребро не попадает, поэтому границей вида и разреза служит сама ось, без волнистой.'); }
  if(prev.topic==='plane'){ if(!c||c==='FL') return null; return out('Плоскость проводят там, где она вскрывает отверстия и идёт через ось: так внутренняя форма видна без искажения.'+(other?' Смещать её без причины не стоит.':'')); }
  return null; }

function match(text,C,k,prev){
  const P=P_(C); if(!P) return null; const t=norm(text); if(!t||t.length>160||SILENT.some(re=>re.test(t))) return null;
  const S=stepOf(C,k,P);
  const f=follow(t,P,S,C,prev); if(f) return f; if(GENERAL.test(t)) return null;
  if(DOQ.test(t)) return S.el>=0?{kind:'do', st:{topic:'do', el:[S.el], kind:S.kind}}:null;
  let I=intent(t); if(!I) return null;
  /* вопрос «где / как / каким» про оформление — это про способ, а не «да или нет» */
  if(/^(des|wavy|hatch|join|type)$/.test(I)&&has(t,/(^| )(где|куда|как|каким|какими|какой буквой)( |$)/)&&!has(t,/секущ|резать/)) return null;
  if(I==='vis'&&has(t,/(на|в) разрез/)) return null;
  if(I==='type'&&has(t,/(^| )можно( |$)/)||I==='join'&&has(t,/что за|что такое/)) return null;
  if(I==='hatch'&&(!has(t,/что|где|отверст|дыр|ребр|полост|пустот|паз|вырез|материал|внутри|заштрихов/)||has(t,/сторон|разные|одинаков|наклон/))) return null;
  /* «а его подписывать» — о разрезе прошлой реплики */
  let c=cutWord(t)||(S.kind==='cut'?S.cut:null)||(prev&&has(t,/^(а |и )?(его|ее|этот|она|он)($| )/)?prev.cut:null);
  if(!cutWord(t)&&prev&&prev.cut&&prev.cut!=='FL'&&has(t,/(^| )(его|ее|она|он|этот)($| )|^а /)) c=prev.cut;
  if(c&&c!=='FL'&&!has3(P).includes(c)) c=cutWord(t)?c:null;
  const cs=c==='FL'?['F','L']:c?[c]:has3(P);
  const R=(kind,text,extra)=>({kind, text, st:Object.assign({topic:kind, cut:c, el:null},extra||{})});
  const none=c&&c!=='FL'&&!has3(P).includes(c);
  const solo=cs.length===1?cs[0]:null;
  const each=fn=>cs.map(x=>low(CUTN[x])+' — '+fn(x)).join('; ');

  if(I==='count'){ const holes=[], rest={}; let n=0; const kk=kOf(P), wb=/^wig/.test(keyOf(C)||'');
    const one=wb&&kk.length>1; if(one){ n++; holes.push('сквозное K (из двух частей)'); }
    subs(P).forEach(i=>{ const f=P.feats[i]; if(one&&kk.includes(i)) return; const m=/\((\d+) шт\.\)/.exec(f.name), q=m?+m[1]:1; if(/тверст/i.test(f.name)){ n+=q; holes.push(low(f.name)); } else { const b=low(f.name).replace(/ \(\d+ шт\.\)/,''); rest[b]=(rest[b]||0)+q; } });
    if(!n) return null; return R('count',num(n)+(n===1?' отверстие':n<5?' отверстия':' отверстий')+': '+list(holes)+'.'+(Object.keys(rest).length?' Кроме них есть ещё '+list(Object.keys(rest).map(x=>x+(rest[x]>1?' ('+rest[x]+' шт.)':'')))+'.':'')); }

  if(I==='through'){ if(has(t,/(глухие|сквозные) .*есть|есть (ли )?(тут )?(глухие|сквозные)|какие/)) return null; const els=has(t,/снизу|нижн|сверху|верхн|боков|сбоку/)&&!named(t,P)?[]:S.el<0&&!named(t,P)&&subs(P).length>1&&!(prev&&prev.el&&prev.el.length)?[]:element(t,P,S,prev); if(!els.length||els.some(i=>P.feats[i].kind!=='sub')) return null;
    const nm=nameOf(P,els), cond=String(C.q.cond||''), dia=/Ø(\d+)/.exec(P.feats[els[0]].name), blindAsk=has(t,/глух/);
    const blindCond=dia&&new RegExp('глух[^.]*Ø'+dia[1]+'(?!\\d)','i').test(cond);
    const isK=els.length>1&&els.length===P.topk.length&&els.every(i=>P.topk.includes(i));
    if(!blindCond&&!isK&&!els.every(i=>/отверсти|^паз/i.test(P.feats[i].name))) return null;
    let v; if(blindCond) v='blind'; else if(isK||els.every(i=>/сквозное/i.test(P.feats[i].name))) v='thru';
    else { const E=[]; els.forEach(i=>(P.feats[i].ends||[]).forEach((e,j)=>{ const pr=P.feats[i].prims, p=pr[j]||pr[0]; const axes=p.t==='hcyl'?[p.ax]:p.t==='box'?['x','y','z']:['z']; const A=axes.filter(a=>e[a]);
          E.push(!A.length?null:A.some(a=>!e[a].includes('mat'))?(A.some(a=>e[a].every(x=>x==='out'))?'thru':'inner'):'blind'); }));
      v=!E.length||E.includes(null)?null:E.every(x=>x==='thru')?'thru':E.every(x=>x==='blind')?'blind':E.includes('blind')?null:'inner'; }
    if(!v) return null;
    const many=!isK&&(els.length>1||/шт\./.test(P.feats[els[0]].name)), go=many?' проходят':' проходит';
    const why=v==='thru'?nm+go+' деталь насквозь, концы выходят наружу.':v==='inner'?nm+go+' стенку насквозь и '+(many?'выходят':'выходит')+' внутрь, в другую пустоту.':blindCond?nm+' — глухое по условию: насквозь деталь не проходит.':nm+(many?' заканчиваются':' заканчивается')+' в материале: есть дно.';
    return R('through',(v==='blind'?(blindAsk?'Да, глухое: ':'Нет, не насквозь: '):(blindAsk?'Нет, дна нет: ':'Да, насквозь: '))+why,{el:els}); }

  if(I==='wavy'){ if(none) return null; const yes=cs.filter(x=>wavyOf(P,x));
    if(solo) return R('wavy',yes.length?'Да, волнистая нужна: '+low(CUTN[solo])+'. '+WAVY_WHY:isHalf(P,solo)?'Нет, волнистая не нужна: на ось ребро не попадает, вид и разрез разделяет сама ось.':'Нет, волнистая не нужна: разрез полный, совмещать вид с разрезом не приходится.');
    return R('wavy',yes.length?'Да, волнистая нужна, но не везде: '+each(x=>wavyOf(P,x)?'нужна (на оси ребро)':'не нужна')+'.':'Нет, волнистая не нужна ни на одном разрезе: ребро на ось границы не попадает.'); }

  if(I==='nodash') return R('nodash','Нет, на половине вида штриховые не проводят: внутреннее устройство уже показано разрезом (ГОСТ 2.305).');

  if(I==='hatch'){
    if(has(t,/ребр/)) return R('hatch',P.feats.some(f=>f.rib)?'Нет, тонкое ребро жёсткости, разрезанное вдоль, не штрихуют (ГОСТ 2.305): его показывают в разрезе без штриховки.':'Тонких рёбер жёсткости в этой детали нет; штрихуют материал, по которому прошла секущая плоскость.');
    if(has(t,/отверст|дыр|полост|пустот|паз|вырез/)) return R('hatch','Нет, пустоту не штрихуют. Штриховка — только там, где секущая плоскость прошла по материалу.');
    const q=solo?inside(P,solo):null, body=q&&q.a.length?' Здесь это '+list(q.a.map(low))+'.':'';
    return R('hatch','Штрихуют только материал, по которому прошла секущая плоскость.'+body+' Отверстия и другие пустоты остаются чистыми.'); }

  if(I==='des'){ if(none) return null;
    if(solo){ const L=letter(P,solo); return R('des',(L?'Да, обозначают буквой '+L+': ':'Нет, не обозначают: ')+low(CUTN[solo])+'. '+whyDes(P,solo)); }
    const yes=cs.filter(x=>letter(P,x));
    return R('des',yes.length===cs.length?'Да, обозначают: '+each(x=>letter(P,x)+'–'+letter(P,x))+'. Ни одна из этих плоскостей не обходится без обозначения.':yes.length?'Да, но не все: '+each(x=>letter(P,x)?letter(P,x)+'–'+letter(P,x):'без обозначения')+'. Без букв остаётся разрез по плоскости симметрии.':'Нет, не обозначают: '+list(cs.map(x=>low(CUTN[x])))+' идут по плоскостям симметрии и стоят в проекционной связи.'); }

  if(I==='join'){ if(none) return null;
    if(has(t,/оставля|нужна|остается/)&&solo||solo) return R('join',(isHalf(P,solo)?'Да, половину вида соединяют с половиной разреза: ':'Нет, здесь разрез полный, половину вида не оставляют: ')+low(CUTN[solo])+'. '+whyType(P,solo));
    const yes=cs.filter(x=>isHalf(P,x)); return R('join',yes.length===cs.length?'Да, на всех разрезах: половина вида и половина разреза.':yes.length?'Да, но не везде: '+each(x=>isHalf(P,x)?'половина вида и половина разреза':'полный')+'.':'Нет, все разрезы здесь полные, половину вида не оставляют.'); }

  if(I==='type'){ if(none) return null; const askHalf=has(t,/половинн|половинч/), askFull=has(t,/полный|полн\S+ разрез|разрез\S* полн/);
    if(solo){ const h=isHalf(P,solo), both=askHalf&&askFull||has(t,/ или /), head=both||!askHalf&&!askFull?up(h?'половинный':'полный'):(askHalf?h:!h)?'Да, '+(h?'половинный':'полный'):'Нет, '+(h?'половинный':'полный');
      return R('type',head+': '+low(CUTN[solo])+(solo==='F'&&/step/.test(P.sp.F)?' здесь ступенчатый':'')+'. '+whyType(P,solo)); }
    const hs=cs.map(x=>isHalf(P,x)); if(hs.every(x=>x===hs[0])&&askHalf!==askFull){ const yes=askHalf?hs[0]:!hs[0]; return R('type',(yes?'Да, ':'Нет, ')+(hs[0]?'половинные':'полные')+': '+list(cs.map(x=>low(CUTN[x])))+'.'); }
    return R('type','По разрезам по-разному: '+shortAll(P)+'.'); }

  if(I==='plane'){ if(none) return null;
    if(solo) return R('plane','Секущая плоскость '+planeOf(P,solo,S)+'.'+(S.kind!=='cut'?'':' Это '+low(CUTN[solo])+'.'));
    return R('plane','Плоскости такие: '+cs.map(x=>planeOf(P,x,S).split(';')[0]).join('; ')+'.'); }

  if(I==='cut'){ if(none) return null;
    if(solo) return R('cut',typeLine(P,solo)+' '+whyType(P,solo));
    return R('cut',(S.kind==='cut'?'Здесь: ':'На этом шаге разрез ещё не делают, а в задаче их '+(has3(P).length===3?'три':'два')+': ')+(S.kind==='cut'?each(x=>typeWord(P,x)):shortAll(P))+'.'); }

  if(I==='insec'){ const els=named(t,P);
    if(els&&els.length&&solo){ const xs=els.map(i=>P.feats[i].cut[solo]); if(xs.some(x=>x==null)) return null; const y=xs.some(x=>x);
      return R('insec',(y?'Да, попадает: ':'Нет, не попадает: ')+low(CUTN[solo])+(y?' проходит через ':' проходит мимо — ')+nameOf(P,els)+'.',{el:els}); }
    const set=cs.filter(x=>P.feats.some(f=>f.cut[x]!=null)); if(!set.length) return null;
    const a=new Set(), b=new Set(); set.forEach(x=>{ const q=inside(P,x); q.a.forEach(n=>a.add(n)); q.b.forEach(n=>b.add(n)); });
    if(!a.size) return null;
    return R('insec','В разрез попадают: '+list([...a].map(low))+' (их штрихуем)'+(b.size?', а из пустот — '+list([...b].map(low))+' (не штрихуем)':'')+'.'); }

  if(I==='shape'){ let els=element(t,P,S,prev); if(!els.length){ if(named(t,P)) return null; els=kOf(P); } if(!els.length) return null; const whole=els.length>1&&!named(t,P);
    const w=/K — сквозное отверстие\.[\s\S]*Отверстие K — ([а-я]+угольное)/i.exec(String(C.q.cond||''))||/Отверстие K — ([а-я]+угольное)/i.exec(String(C.q.cond||''));
    return R('shape',(whole?'Отверстие K складывается из нескольких: ':'Это ')+list(els.map(i=>low(P.feats[i].name)))+(w&&els.every(i=>kOf(P).includes(i))?', в сечении '+w[1].toLowerCase():'')+'.',{el:els}); }

  if(I==='vis'){ let els=element(t,P,S,prev); if(!els.length) return null; const V=VIEW(t)||(prev&&prev.V)||(S.kind==='top'?'T':S.kind==='feat'?'L':null); if(!V) return null;
    const s=seen(P,els,V); if(!s) return null; const nm=nameOf(P,els)+' '+VW[V];
    const head=s==='vis'?'Видно':s==='hid'?'Не видно':'Видно частично', body=s==='vis'?'сплошной основной линией':s==='hid'?'проводим штриховой':'часть линий сплошные, часть штриховые';
    return R('vis',head+': '+nm+' — '+body+'.'+(S.kind==='cut'?' Это на виде без разреза; открытое разрезом обводят сплошной.':''),{el:els, V}); }
  if(I==='line'){ const nm0=named(t,P); if(nm0&&!nm0.length) return null; let els=element(t,P,S,prev); const Vw=VIEW(t);
    /* сам контур тела на названном виде — из чертежа модели */
    if(Vw&&els.length&&els.every(i=>P.feats[i].kind==='add')&&!has(t,/пересеч|отверст|вырез|сечени|(^| )от /)){ const got=new Set(); els.forEach(i=>Object.keys(P.feats[i].v[Vw]||{}).forEach(x=>{ const w={seg:'отрезки',arc:'дуги окружностей',circ:'окружности',ell:'эллипсы',curve:'кривые по точкам'}[x]; if(w) got.add(w); }));
      return got.size?R('line',(has(t,/эллипс/)&&!got.has('эллипсы')?'Нет, это не эллипс: ':'')+up(nameOf(P,els))+' '+VW[Vw]+': '+list([...got])+'.',{el:els, V:Vw}):null; }
    const surf=has(t,/по шар|на шар|шара/)?'sph':has(t,/по конус|на конус|конуса/)?'cone':has(t,/по цилиндр|на цилиндр/)?'cyl':has(t,/по призм|на призм|по граням/)?'flat':null;
    if(has(t,/грань|грани(?!ям)|сторон/)||!surf&&!has(t,/прям|дуг|эллипс|гипербол|окружност|пересечен/)) return null;
    if(!els.length||els.every(i=>P.feats[i].kind==='add')){ if(els.length&&!has(t,/отверст|вырез|пересеч|k|от |сечени/)) return null; els=kOf(P); }
    if(!els.length) return null; let L=lines(P,els); if(surf&&!L[surf]&&!named(t,P)){ els=kOf(P); if(!els.length) return null; L=lines(P,els); }   /* элемент шага этой поверхности не касается — всё отверстие K */
    if(surf&&L[surf]) Object.keys(L).forEach(s=>{ if(s!==surf) delete L[s]; }); else if(surf) return null;
    const keys=Object.keys(L); if(!keys.length) return null; const all=new Set(); keys.forEach(s=>L[s].forEach(x=>all.add(x))); const only=all.size===1?[...all][0]:null;
    const what=nameOf(P,els)+': '+lineText(L)+'.';
    if(has(t,/эллипс/)) return R('line',(only==='ell'?'Да, эллипс: ':all.has('ell')?'Не везде эллипс: ':'Нет, это не эллипс: ')+what,{el:els});
    if(has(t,/гипербол/)) return R('line',(only==='hyp'?'Да, гипербола: ':all.has('hyp')?'Не везде гипербола: ':'Нет, гиперболы тут нет: ')+what,{el:els});
    if(has(t,/дуг|окружност/)) return R('line',(only==='circ'?'Да, дуги окружностей: ':all.has('circ')?'Да, дуги есть, но не только: ':'Нет, дуг здесь нет: ')+what,{el:els});
    if(has(t,/крив/)) return R('line',(only==='line'?'Нет, не кривые: ':all.has('line')?'Да, есть и кривые: ':'Да, кривые: ')+what,{el:els});
    if(has(t,/прям/)) return R('line',(only==='line'?'Да, прямые: ':all.has('line')?'Не везде прямые: ':'Нет, не прямые: ')+what,{el:els});
    return R('line',up(nameOf(P,els))+': '+lineText(L)+'.',{el:els}); }
  return null; }

module.exports={match, keyOf, stepOf, DATA, norm, intent};
