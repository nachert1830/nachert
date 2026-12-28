/* Факты ДЗ 1–5 начертательной для судьи утверждений (wbclaim.verdictDz). Записаны по теме шага, а не по вариантам: у вариантов одного ДЗ шаги общие. Где у вариантов
   по-разному (горизонталь или фронталь, фигура, тела и посредники, точки шага) — из данных самого варианта; нет данных — нет факта. Факты будущих шагов не берутся.
   Запись {k: предметы, g: группа, v: верные значения ('-' — ни одно из группы), p: проекция 1|2|4|5|'*'|null (пространственное), t: что сказать}. Моделей нет. */
'use strict';
const PK=require('../../../tutor/pack'), {coreDz}=require('./wbclaim');

/* 'a b|c d' — разные наборы слов об одном и том же; p: '1 -' — на плане и без проекции */
function add(out,keys,g,v,p,t){ for(const k of keys.split('|')) for(const q of String(p).split(' ')) out.push({k:coreDz(k.split(' ').filter(Boolean)).join(' '), g, v, p:q==='-'?null:q==='*'?'*':+q, t}); }
const planes=H=>({P:H?1:2, Q:H?2:1, PN:H?'π₁':'π₂', QN:H?'π₂':'π₁'});

/* ── ДЗ 1: фигура на прямой уровня MN ── */
function dz1(o,c){ const {has}=c, turned=/Совмещение|в натуральную/.test(c.titles[c.k]), on=((/Запись: ([A-D]), ([A-D]) ∈ MN/.exec((c.vs.steps[4]||{}).short||'')||[]).slice(1)).map(x=>x.toLowerCase()), H=/горизонтал/.test(c.steps[0].t), {P,Q,PN,QN}=planes(H), lv=H?'горизонталь':'фронталь';
  const a=(k,g,v,p,t)=>add(o,k,g,v,p,t);
  if(has(/MN/)){ const t=`MN — ${lv}: прямая уровня, параллельна ${PN}. На ${PN} она в натуральную величину, на ${QN} идёт вдоль оси x.`;
    a('mn','type',H?'hg':'fg','- '+P+' '+Q,t);
    a('mn x','rel','par',Q,t); a('mn x','rel','-',P,`На ${PN} проекция MN идёт наклонно к оси x, а вдоль оси x — на ${QN}.`);
    a('mn '+(H?'pi1':'pi2'),'rel','par','-',t); a('mn','true','true',P,t); a('mn','true','distort',Q,t); }
  if(has(/Высота AK/)){ const t=`MN — ${lv}, поэтому прямой угол с ней без искажения виден на ${PN}: там и строят перпендикуляр из A. На ${QN} угол искажён.`;
    a('ak mn|height mn','rel','perp','- '+P,t); a('ak mn|height mn','rel','-',Q,t); }
  if(has(/Натуральная величина высоты/)){ const ob=/общего положения/.test(((c.steps.find(s=>/Натуральная величина высоты/.test(s.title))||{}).x||{}).goal||'')||/обе (его |её )?проекции короче/.test(JSON.stringify(c.steps.map(s=>s.x||'')));
    if(ob) a('ak|height ak','true','distort','1 2','AK — отрезок общего положения: обе проекции короче самой высоты, настоящую длину даёт гипотенуза прямоугольного треугольника.'); const leg=H?'Δz — разность высот':'Δy — разность глубин', t=`Второй катет — ${leg} точек A и K: её снимают с ${QN} и откладывают под прямым углом к проекции AK.`;
    a('leg','leg',H?'dz':'dy','- '+P,t); a(H?'leg height':'leg depth','from',H?'from2':'from1','- '+P,t); a('leg','from',H?'from2':'from1','- '+P,t);
  }
  if(has(/Совмещение/)){ const t=`Плоскость фигуры вращают вокруг MN до положения, параллельного ${PN}: точки MN стоят на месте, A идёт по окружности в плоскости, перпендикулярной MN, и на ${PN} эта окружность видна отрезком перпендикуляра.`;
    a('a path|path pt a|a|pt a','fig','circle|arc','-',t); a('a path|a','fig','seg',P,t);
    a('mn|mn pt|mn path','move','keep','- '+P,t); a('a|a path','move','move','-',t);
    if(turned){ a('fig','true','true',P,t); a('fig '+(H?'pi1':'pi2'),'rel','par','-',t); } }
  if(has(/точки на MN/)&&on.length){ const [x,y]=on, t=`${x.toUpperCase()} и ${y.toUpperCase()} — вершины на прямой MN, поэтому при совмещении они остаются на месте.`; a(`${x} mn|${y} mn|${x} ${y} mn`,'on','on','- *',t); a(`${x}|${y}|${x} ${y}|mn ${x} ${y}`,'move','keep','- '+P,t); }
  if(has(/Треугольник|Параллелограмм|Трапеция|Квадрат|Ромб|Прямоугольник/)){ const T=c.titles.find(x=>/^(Треугольник|Параллелограмм|Трапеция|Квадрат|Ромб|Прямоугольник) /.test(x))||'';
    const shape={Треугольник:'tri',Параллелограмм:'pgram',Трапеция:'trap',Квадрат:'square',Прямоугольник:'rect'}[T.split(' ')[0]];
    if(shape) a('fig','fig',shape+(shape==='square'?'|rect|pgram':shape==='rect'?'|pgram':''),'-',`По условию фигура — ${T.split(' ')[0].toLowerCase()} ${T.split(' ')[1]}.`); }
  /* линия уровня плоскости фигуры: у горизонтальной MN — фронталь, у фронтальной — горизонталь */
  if(has(/^(Фронталь|Горизонталь) плоскости/)){ const k=H?'fg':'hg', name=H?'фронталь':'горизонталь', t=`${name[0].toUpperCase()+name.slice(1)} плоскости: на ${H?'π₁':'π₂'} её проекция параллельна оси x, поэтому прямой угол с ней без искажения виден на ${H?'π₂':'π₁'}.`;
    a(k+' x','rel','par',H?1:2,t); } }

/* ── прямые уровня плоскости и перпендикуляр к ней: общие для ДЗ 2, 3, 5 ── */
function levels(o,h,f){ const th='Горизонталь параллельна π₁: на фасаде её проекция идёт параллельно оси x.', tf='Фронталь параллельна π₂: на плане её проекция идёт параллельно оси x.';
  if(h){ add(o,h+' x','rel','par',2,th); add(o,h+' pi1','rel','par','-',th); }
  if(f){ add(o,f+' x','rel','par',1,tf); add(o,f+' pi2','rel','par','-',tf); } }
/* n ⟂ плоскости: на плане ⟂ горизонтали, на фасаде ⟂ фронтали */
function normal(o,n,h,f){ const t='Перпендикуляр к плоскости: на плане он под прямым углом к горизонтали, на фасаде — к фронтали; с другой линией уровня на этой проекции прямого угла нет.';
  add(o,n+' '+h,'rel','perp','- 1',t); add(o,n+' '+f,'rel','perp','- 2',t); add(o,n+' '+h,'rel','-',2,t); add(o,n+' '+f,'rel','-',1,t); }
function compete(o){ add(o,'|pt','top','higher',1,'Из двух точек, чьи проекции на плане совпали, видна та, что выше.'); add(o,'|pt','near','nearer',2,'Из двух точек, чьи проекции на фасаде совпали, видна та, что ближе к наблюдателю.'); }

/* ── ДЗ 2: пирамида, призма, куб — без преобразования чертежа ── */
function dz2(o,c){ const {has}=c, a=(k,g,v,p,t)=>add(o,k,g,v,p,t), cube=has(/куба|грань ABCD/), prism=has(/BC через K|Середина K/);
  if(has(/Горизонталь и фронталь|горизонталь и фронталь/)&&!cube){ levels(o,'hg','fg'); }
  if(has(/Перпендикуляр n/)){ normal(o,'n','hg','fg'); a('n base|n alpha|n fig','rel','perp','-','Прямая n — перпендикуляр к плоскости основания: на плане n′ ⟂ h′, на фасаде n″ ⟂ f″.'); }
  if(has(/Плоскость β ∥ α/)){ const t='Плоскость β параллельна α: её горизонталь и фронталь параллельны горизонтали и фронтали α.'; a('beta alpha','rel','par','-',t); }
  if(has(/Вершина S = EF|посредник γ|Вершина [ABС] = EF|Вершина B = EF/)){ const t='Посредник γ, в который заключают прямую EF, горизонтально проецирующий: он перпендикулярен π₁, и его след на плане совпадает с E′F′.';
    a('gamma|med gamma|med','proj','proj1','- 1',t); a('gamma pi1|med pi1|med gamma pi1','rel','perp','-',t); }
  const vx=(c.titles.slice(0,c.k+1).map(t=>/^Вершина ([A-Z]) = EF/.exec(t)).find(Boolean)||[])[1]; if(vx) a(vx.toLowerCase()+' ef','on','on','- *',`Вершина ${vx} по условию лежит на прямой EF, поэтому её проекции — на одноимённых проекциях EF.`);
  if(has(/видимость/)) compete(o);
  if(prism&&has(/Середина K/)){ const t='K — середина BC: деление отрезка пополам сохраняется на обеих проекциях.'; a('k bc','mid','mid','- *',t); }
  if(has(/Плоскость μ ⟂ BC/)){ const t='Плоскость μ перпендикулярна BC: на плане её горизонталь под прямым углом к B′C′, на фасаде фронталь — к B″C″.';
    a('mu bc','rel','perp','-',t); a('hg mu bc','rel','perp',1,t); a('fg mu bc','rel','perp',2,t); if(!has(/горизонталь и фронталь плоскости/)){ a('hg bc','rel','perp',1,t); a('fg bc','rel','perp',2,t); } }
  if(prism&&has(/A₁|Второе основание/)){ const t='Призма прямая: боковые рёбра лежат на перпендикулярах к основанию и параллельны друг другу.';
    a('sedge base','rel','perp','-',t); a('sedge perpline|sedge n','rel','par','-',t); a('sedge','rel','par','-',t); }
  if(prism&&has(/Второе основание/)) a('base','rel','par','-','Основания призмы равны и параллельны.');
  if(has(/Плоскость μ ⟂ AK/)&&!has(/фронталь грани/)){ const t='Плоскость μ перпендикулярна AK: на плане её горизонталь под прямым углом к A′K′, на фасаде фронталь — к A″K″.';
    a('mu ak','rel','perp','-',t); a('hg ak|hg mu ak','rel','perp',1,t); a('fg ak|fg mu ak','rel','perp',2,t); }
  if(has(/грань ABCD/)) a('fig|face fig|face','fig','square|rect|pgram','-','ABCD — грань куба, то есть квадрат.');
  if(cube&&has(/AA₁|Верхняя грань/)){ const t='У куба боковые рёбра перпендикулярны грани ABCD, параллельны и равны друг другу.';
    a('aa1 face|sedge face|aa1 fig|sedge fig|sedge base','rel','perp','-',t); a('sedge','rel','par','-',t); } }

/* ── ДЗ 3: замена плоскостей и вращение ── */
function dz3(o,c){ const {has,k}=c, a=(key,g,v,p,t)=>add(o,key,g,v,p,t), all=c.titles.join(' | ');
  /* ось вращения и точка, которую вращают, у вариантов разные — из названий шагов */
  const ax=(/Ось вращения — горизонталь h = ([A-D])([A-D])/.exec(all)||[]).slice(1).map(x=>x.toLowerCase()), mv=((/радиус вращения точки ([A-D])/.exec(all)||[])[1]||'').toLowerCase(), MV=mv.toUpperCase();
  if(has(/Горизонталь h = /)) levels(o,'hg',null);
  if(has(/Новая ось x₁₄ ⟂/)){ const t='Новую плоскость π₄ берут перпендикулярно π₁ и горизонтали h: ось x₁₄ идёт под прямым углом к h′.';
    if(!has(/Идея: сделать ребро/)){ a('x14 hg','rel','perp','- 1',t); } a('pi4 pi1','rel','perp','-',t); if(!has(/Идея: сделать ребро/)) a('pi4 hg','rel','perp','-',t);
    const h='При замене π₂ на π₄ расстояния точек до π₁ сохраняются: высоты берут с фасада.'; /* на второй замене (π₅) откладывают уже расстояния с плана до x₁₄ — правило про высоты там не действует */
    if(!/Вторая ось|ребро — точка/.test(c.titles[k])) a('height|height pt|height s|height s4|dist|height a b c','from','from2','- 4',h); a('height|height pt|dist pi1','move','keep','-',h); }
  const hl=(/Горизонталь h = ([A-Z])([A-Z])/.exec(all)||[]).slice(1).join('').toLowerCase(); if(hl&&has(/Горизонталь h = /)) a(hl+' x','rel','par',2,'h = '+hl.toUpperCase()+' — горизонталь: на фасаде её проекция идёт вдоль оси x.'), a(hl,'type','hg','-','h = '+hl.toUpperCase()+' — горизонталь плоскости основания: на фасаде она идёт вдоль оси x.');
  if(has(/превращается в отрезок/)){ const t='Горизонталь h перпендикулярна π₄, поэтому плоскость основания проецируется на π₄ в прямую: основание там — отрезок.';
    a('fig|fig base|base','fig','seg',4,t); a('fig|fig base|base','true','distort',4,t); }
  if(has(/Высота — расстояние/)){ const t='Высота — перпендикуляр из S₄ на прямую, в которую спроецировалось основание.'; a('height a4b4c4|height s4 a4b4c4|height base|perpline a4b4c4','rel','perp','- 4',t); }
  if(has(/Идея: сделать ребро/)&&!has(/Вторая ось/)){ const t='Для двугранного угла первую новую плоскость берут параллельно общему ребру AB: ось x₁₄ идёт параллельно A′B′.'; a('x14 ab','rel','par','- 1',t); a('pi4 ab','rel','par','-',t); }
  if(has(/AB в натуральную/)){ const t='Ребро AB параллельно π₄, поэтому на π₄ оно видно в натуральную величину.'; a('ab','true','true',4,t); if(/AB в натуральную/.test(c.titles[k])) a('ab','true','true','-',t); }
  if(has(/Вторая ось/)){ const t='Вторую плоскость π₅ берут перпендикулярно ребру AB: ось x₄₅ идёт под прямым углом к A₄B₄.';
    a('x45 a4b4|x45 ab','rel','perp','- 4',t); a('pi5 ab','rel','perp','-',t); a('pi5 pi4','rel','perp','-',t); }
  if(has(/ребро — точка/)){ const t='Ребро AB перпендикулярно π₅, поэтому на π₅ оно проецируется в точку, а грани — в отрезки.'; a('ab|edge ab','fig','point',5,t); if(/ребро — точка/.test(c.titles[k])) a('ab|edge ab','fig','point','-',t); a('face|face fig','fig','seg',5,t); }
  const base=!has(/Идея: угол через перпендикуляр/);
  if(base&&has(/Ось вращения — горизонталь/)&&ax.length){ const [x,y]=ax, t='Вращают вокруг горизонтали: её точки стоят на месте, а остальные идут по окружностям в плоскостях, перпендикулярных оси.', on=`Точки ${x.toUpperCase()} и ${y.toUpperCase()} лежат на оси вращения и остаются на месте.`;
    a('rotaxis','type','hg','- 1',t); a(`${x}|${y}|${x} ${y}|${x} rotaxis|${y} rotaxis|${x} ${y} rotaxis`,'move','keep','-',on); a(`${x} rotaxis|${y} rotaxis|${x} hg|${y} hg|${x} ${y} hg`,'on','on','-',on); a(`${x} ${y} path|${x} path|${y} path`,'fig','-','- 1',on); }
  if(base&&has(/Центр и радиус/)&&mv){ const t=`Точка ${MV} идёт по окружности в плоскости, перпендикулярной оси вращения; на плане след этой плоскости — прямая под прямым углом к h′.`;
    a(`${mv} path|path pt ${mv}`,'fig','circle|arc','-',t); a(`${mv} path`,'fig','seg',1,t); a(`${mv}|${mv} path`,'move','move','-',t);
    a(`${mv} path rotaxis|${mv} path hg|rotplane rotaxis|rotplane hg`,'rel','perp','-',t); a('rotplane hg|rotplane rotaxis|trace hg|trace rotaxis','rel','perp',1,t); }
  if(base&&has(/Новое положение/)&&mv){ const t=`После поворота плоскость основания горизонтальна: ${MV}₁ оказывается на высоте оси, и на фасаде ${MV}₁″ лежит на h″.`;
    a(`${mv}1 hg|${mv}1 rotaxis`,'on','on','- 2',t); a(`${mv}1 height|${mv} height|height ${mv}1|height ${mv}`,'move','move','- 2',t); }
  if(/Истинный вид/.test(c.titles[k])){ const t='После поворота основание лежит в горизонтальной плоскости через h: на плане оно в натуральную величину, на фасаде — отрезок на h″.';
    a('fig|base|fig base','true','true',1,t); a('fig|base|fig base','fig','tri',1,t); a('fig|base|fig base','fig','seg',2,t); }
  if(has(/горизонталь h₁ = AT/)) a('rotaxis','type','hg','- 1','И здесь вращают вокруг горизонтали — h₁ = AT.');
  if(has(/Перпендикуляр n из S/)) normal(o,'n','hg','fg'); }

/* ── ДЗ 4: пересечение поверхностей — всё из пакета варианта ── */
const BODY=[[/усеч[её]нн\S+ конус/,'cone'],[/наклонн\S+ конус/,'icone'],[/конус/,'cone'],[/наклонн\S+ цилиндр/,'icyl'],[/(полу)?цилиндр/,'cyl'],[/(полу)?тор/,'torus'],[/(полу)?сфер|шар/,'sphere'],[/призм/,'prism'],[/раструб/,'flare']];
const bodyOf=s=>{ const x=BODY.find(b=>b[0].test(String(s).toLowerCase())); return x?x[1]:null; };
const CUT=s=>/по (двум концентрическим )?окружност/.test(s)?'circle':/по полуокружности/.test(s)?'arc|circle':/по двум (прямым|образующим)/.test(s)?'lines':/по треугольнику/.test(s)?'tri':/по эллипсу/.test(s)?'ellipse':null;
const NAME={cone:'конус', icone:'наклонный конус', cyl:'цилиндр', icyl:'наклонный цилиндр', torus:'тор', sphere:'сфера', prism:'призма', flare:'раструб'};
function dz4(o,c){ const {vs,k}=c, V=vs.steps, pairs=[];
  const meds=(/Посредники: ([^.]*)\./.exec(V[0].short)||[])[1]||''; if(!meds) return;
  for(const part of meds.split(';')){ const m=/^\s*(.+?) ∩ (.+?) — (.+?)\s*$/.exec(part); if(!m) continue; const a=bodyOf(m[1]), b=bodyOf(m[2]); if(!a||!b) continue;
    const med=/фронтальн/.test(m[3])?'pf':/горизонтальн/.test(m[3])?'ph':/эксцентрическ/.test(m[3])?'esph':/сфера с центром/.test(m[3])?'csph':null; if(med) pairs.push({a,b,med,name:m[1]+' ∩ '+m[2], say:m[3]}); }
  /* шаги пары: только уже открытые */
  const all=pairs.flatMap(p=>[p.a,p.b]), alias={}; if(!all.includes('cone')&&all.includes('icone')) alias.cone='icone'; if(!all.includes('cyl')&&all.includes('icyl')) alias.cyl='icyl'; c.alias=alias;
  let cur=null; const open=[];
  for(const p of pairs){ const at=V.findIndex(s=>s.title.includes('«'+p.name+'»')); if(at<0||at>k) continue; open.push(p); p.at=at; if(V[k].title.includes('«'+p.name+'»')) cur=p; }
  const anal=k===0?pairs:open;
  for(const p of anal){ const key=p.a+' '+p.b, T=`Посредник для пары «${p.name}» — ${p.say}.`, ks=[key, key+' med', key+' curve', key+' med curve'].concat(cur===p||k===0&&pairs.length===1?['','med','curve','med curve']:[]).join('|');
    const v=p.med==='esph'?'esph|sphere':p.med==='csph'?'csph|sphere':p.med+'|lvl'; add(o,ks,'med',v,'-',T); }
  for(const p of open){ const idea=V.slice(p.at,p.at+2).map(s=>s.idea).join(' '), med=p.med, mk=/sph/.test(med)?med:med;
    for(const [body] of [[p.a],[p.b]]){ const word={cone:'конус', icone:'конус', cyl:'(?:полу)?цилиндр', icyl:'(?:наклонный )?цилиндр', torus:'(?:полу)?тор', sphere:'(?:полу)?сферу', prism:'призму', flare:'раструб'}[body];
      let shape=null; if(/sph$/.test(med)&&med!=='sphere') shape=/соосна обоим/.test(idea)||med==='esph'&&body===bodyOf(p.b)&&/по горизонтальной окружности/.test(idea)?'circle':null;
      else { const m=new RegExp('(?:режет |[,—] )(?:усеч[её]нный |наклонный )?'+word+'[а-я]* (?:— )?(по [^,.;]*)').exec(idea); shape=m?CUT(m[1]):null; }
      if(!shape) continue; const what={ph:'Горизонтальная плоскость', pf:'Фронтальная плоскость', csph:'Сфера-посредник', esph:'Сфера-посредник'}[med], form={circle:'по окружности','arc|circle':'по дуге окружности', lines:'по прямым', tri:'по треугольнику', ellipse:'по эллипсу'}[shape];
      const T=`${what} режет ${NAME[body]==='призма'?'призму':NAME[body]==='сфера'?'сферу':NAME[body]} ${form}.`, m2=med==='csph'||med==='esph'?[med,'sphere','med']:[med];
      for(const q of m2) add(o,q+' '+body+'|'+q+' '+body+' '+p.a+'|'+q+' '+body+' '+p.b,'fig',shape,'-',T); }
    if(/sph$/.test(med)){ const T=med==='csph'?'Оси тел пересекаются — берут концентрические сферы с центром в точке пересечения осей.':'Здесь сферы эксцентрические: у каждой свой центр на оси конуса.';
      if(med==='csph') add(o,'center sphere axint|center axint|center csph axint','on','on','-',T); } }
  /* проецирующее тело: на своей проекции оно вырождено в тот же контур, что и сечение */
  for(const p of k===0?pairs:open){ const at=V.findIndex(s=>s.title.includes('«'+p.name+'»')), idea=at<0?'':V[at].idea, m=/([А-ЯЁ][а-яё ]+?) — проецирующая поверхность: на (π[₁₂]) /.exec(idea); if(!m) continue; const body=bodyOf(m[1]), pr=m[2]==='π₁'?1:2; if(!body) continue;
    const T=`${m[1]} — проецирующая поверхность: на ${m[2]} линия пересечения совпадает с её вырожденной проекцией.`;
    add(o,body,'proj','proj'+pr,'- '+pr,T); add(o,body+' pi'+pr,'rel','perp','-',T);
    if(body==='cyl') add(o,body,'fig','circle',pr,T); if(body==='prism') add(o,body,'fig','tri',pr,T); }
  /* соединяют плавно: после того как открыт шаг соединения */
  if(V.slice(0,k+1).some(s=>/соединяем/.test(s.title))){ const T='Точки линии пересечения соединяют плавной кривой по лекалу, в порядке их следования по поверхности.';
    add(o,'|pt|curve|pt curve','join','curve','- 1 2',T); }
  /* какая точка опорная, какая промежуточная — по шагам варианта */
  const seen=V.slice(0,k+1); for(const s of seen) { const rank=/опорные/.test(s.title)?'opor':/промежуточные/.test(s.title)?'midpt':null; if(rank) for(const q of s.points||[]) add(o,String(q.n),'rank',rank,'-','Точка '+q.n+' — '+(rank==='opor'?'опорная':'промежуточная')+': так она построена на шаге «'+s.title+'».'); } }

/* ── ДЗ 5: прямая и поверхность, касательная плоскость, нормаль ── */
function dz5(o,c){ const {has}=c, a=(k,g,v,p,t)=>add(o,k,g,v,p,t), cone=has(/через вершину/), cyl=has(/параллельно образующим/), rev=has(/посредник γ ⊃ AB/);
  const lines=cone?'Плоскость через вершину режет конус по образующим — по прямым.':'Плоскость, параллельная образующим, режет цилиндр по образующим — по прямым.';
  if(cone){ a('pvertex|pvertex cone|sigma cone|pvertex sigma cone','fig','lines','-',lines); a('pvertex vertex|pvertex s|sigma vertex|sigma s|plane vertex|plane s|pvertex ab cone','on','on','-','Секущую плоскость берут через вершину S и прямую AB.'); }
  if(has(/След плоскости/)&&cone) a('trace se|trace sigma se','rel','par','- 1','След Σ на плоскости основания параллелен SE: SE — горизонталь плоскости Σ.');
  if(has(/Образующие SP/)) a('sp sigma|sq sigma|sp sq sigma|gen sigma','on','on','-','Обе образующие лежат в Σ вместе с AB.');
  if(cyl){ a('pgen|pgen cyl|sigma cyl|sigma|sigma cyl gen','fig','lines','-',lines);
    a('l cylaxis|l gen','rel','par','- 1 2','Прямую l проводят параллельно оси цилиндра.'); a('sigma gen|sigma cylaxis','rel','par','-',lines); }
  if(cyl&&has(/Образующие через/)) a('gen cylaxis|gen','rel','par','- 1 2','Образующие цилиндра параллельны его оси.');
  if(has(/Видимость прямой/)) a('kk|kk inside|kk inside cone|kk inside cyl|kk inside surface|line inside cone|line inside cyl|line inside surface|ab inside cone|ab inside cyl|ab inside surface|line inside|ab inside','vis','dash','- 1 2 *','Участок прямой между точками пересечения идёт внутри тела и не виден — его проводят штрихом.');
  if(has(/Образующая через|Касательная t к основанию/)&&!rev){ a('ptan cone|ptan cyl|ptan cone gen|ptan cyl gen','touch','gen1','-','Касательная плоскость касается поверхности вдоль всей образующей.'); }
  if(has(/Касательная t к основанию/)){ const t='Касательная t к окружности основания перпендикулярна радиусу в точке касания; основание горизонтально, поэтому t — горизонталь.';
    a('t','type','hg','- 1 2',t); a('t rad','rel','perp','- 1',t);
    a('t rad','rel','!perp',2,t);
    if(cone) a('t st|t gen','rel','perp','- 1',t);
    if(cone) levels(o,'t',null); else a('t x','rel','par',2,'Основание лежит в горизонтальной плоскости, поэтому t″ идёт вдоль оси x.'); }
  if(cone&&has(/Касательная плоскость/)) a('ptan vertex|ptan s','on','on','-','Касательная плоскость содержит образующую ST, поэтому проходит через вершину S.');
  if(cone&&has(/^Образующие: P и Q|Образующие SP/)) a('p trace base|q trace base','on','on',2,'Основание перпендикулярно π₂: P″ и Q″ лежат на его следе.');
  if(has(/^Точки пересечения/)) a('k gen|k1 gen|k2 gen|k ab|k1 ab|k2 ab','on','on','- 1 2','Точки пересечения лежат сразу на прямой AB и на образующей поверхности.');
  if(has(/Касательная плоскость/)&&!rev) a('t ptan','on','on','-','Касательную плоскость задают образующая и касательная t.');
  if(has(/Фронталь касательной/)) levels(o,null,'fg');
  if(has(/Нормаль n в точке/)) { normal(o,'n','t','fg'); normal(o,'n','hg','fg'); }
  if(rev){ const par='Горизонтальная плоскость режет поверхность вращения с вертикальной осью по параллели: на плане это окружность, на фасаде — отрезок параллельно оси x.';
    a('ph|ph surface|parallel|parallel surface','fig','circle','-',par); a('parallel|ph|ph surface','fig','circle',1,par); a('parallel|ph|ph surface','fig','seg',2,par); a('parallel x','rel','par',2,par);
    if(has(/Линия сечения/)) a('|pt|curve|pt curve','join','curve','- 1 2','Точки линии сечения соединяют лекальной кривой.');
    if(has(/Касательная t₁/)){ const t='t₁ — касательная к параллели: на плане она под прямым углом к радиусу, на фасаде идёт вдоль оси x.';
      a('t1 rad|t rad','rel','perp',1,t); a('t1 x|t x','rel','par',2,t); a('t1|t','type','hg','-',t); }
    if(has(/Нормаль через центр/)){ const t='Нормаль к поверхности вращения лежит в плоскости меридиана и проходит через центр его дуги.'; a('n center arcword meridian|n center meridian|n center','on','on','- *',t); }
    if(has(/Касательная t₂/)) a('t2 n','rel','perp','-','Касательная к меридиану перпендикулярна нормали.'); } }

const DZ={ng1:dz1, ng2:dz2, ng3:dz3, ng4:dz4, ng5:dz5};
/* факты открытых шагов варианта: → {facts, alias} | null */
function of(C,k){ const s=C&&C.site; if(!s||s.kind==='wb'||!DZ[s.d]) return null; const vs=PK.variant(s.d,s.n); if(!vs||!vs.steps[k]) return null;
  const steps=C.q.steps.slice(0,k+1), titles=C.q.steps.map(x=>x.title), seen=steps.map(x=>x.title);
  const c={C, k, vs, steps, titles, alias:{}, has:re=>seen.some(t=>re.test(t))}, o=[]; DZ[s.d](o,c); return {facts:o, alias:c.alias}; }
module.exports={of};
