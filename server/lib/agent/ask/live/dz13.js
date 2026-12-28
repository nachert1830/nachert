/* Движок карт ДЗ 1 и 3. Правда шага — записи {предмет, свойство, проекция}: вопрос ищет факт по предмету и намерению, утверждение — по предмету и значению
   свойства. «Да» только когда всё названное в реплике объяснено верными записями; «нет» — когда названо неверное значение; иначе вердикта нет. Моделей нет. */
'use strict';
const MEAN=require('./mean');

/* f(намерения, предметы, текст, {need:'все обязательны', p:проекция, w:вес}) */
const f=(i,s,t,x)=>Object.assign({i:i.split(' '), s:s?s.split(' '):[], t},x);
/* pr(предметы — все обязательны ('a|b' — любой из), значения верные, значения неверные, объяснение, {p: проекция, при которой запись действует}) */
const pr=(about,yes,no,t,x)=>Object.assign({about:about?about.split(' ').map(a=>a.split('|')):[], yes:yes?yes.split(' '):[], no:no?no.split(' '):[], t},x);

/* понятия-значения: пока не объяснено каждое названное, «да» не говорим */
const VALUE=['dz','dy','nat','plen','perp','par','seg','point','arc','straight','stay','move','d30','d45','d60','n180','P1','P2','conn','shorter','longer','oldx','from14','mid','tri','n180','same'];
/* названная прямая — тоже часть утверждения: «перпендикулярна фронтали» не подтверждаем записью про горизонталь */
/* слова, которые правду не меняют; всё остальное названное обязано быть объяснено, иначе «да» не говорим */
const SOFT=['ptA','vert','dist','plane','compass','move1','angle','faces','P1','P2','tri','newpt'];
/* не та величина или не та прямая — неверно, даже если рядом названо и верное */
const WRONG=['plen','hor','fro','mn','dz','dy'];
const SEG=/(^| )((?:[a-z][0-9]?){2,4})(?= |$)/g, segs=q=>{ const out=[]; let m; SEG.lastIndex=0; while((m=SEG.exec(q))){ if(!/^(x14|x45|[a-z][0-9]|kq|pi|psi|phi)$/.test(m[2])) out.push(m[2]); SEG.lastIndex=m.index+1; } return out; };
const INTENT=[
  ['check',/как (мне )?(понять|проверить|убедиться|узнать что)|проверить|проверк|самопроверк/],
  ['why',/(^| )(почему|зачем|нафиг\S*|нахрен|для чего|на кой|ради чего|чего ради|с какой стати)( |$)|что за прикол|а что бы|а без \S+( \S+){0,2} никак|в чем смысл|что дает/],
  ['start',/с чего (начать|начинать|вообще)|как (тут |здесь )?начать|первым делом|что сначала|начинать$/],
  ['compass',/циркул|раствор|ножк|центр|засеч/],
  ['measure',/(откуда|где)( \S+){0,5} (брать|взять|снять|мерить|снимать|отклад\S*|отмер\S*)|откуда( \S+){0,3} (катет\S*|расстояни\S*|радиус)|(сколько|скока)|чему равен|с какого вида|из какого|от чего до чего|что отклад\S*|какие( \S+)? (расстояни|катет)\S*|как (\S+ )?найти (\S+ )?(настоящ|натуральн)|радиус как|катет\S*( \S+){0,3} (где|откуда|какой|это что|это чо)/],
  ['connect',/соедин|соеденя|соеденит|в каком порядке|обводить|как (\S+ )?(провести|построить|строить|вести|получить прям)|куда (\S+ )?(вести|веду|провести|ставить|проводить|ведут)|через что|что с чем|куда( \S+){0,2} вести|проводить/],
  ['from',/(^| )откуда( |$)|(^| )где( |$)|как (\S+ )?(найти|получить|поймать|перенести|увидеть)|на какой проекци|на каком виде|(^| )куда( |$)/],
  ['simple',/на пальцах|проще|попроще|простыми|по простому|по человечески|я туплю|не понял\S*|не понимаю|объясни\S*|что такое|это что|что это|что значит|что за/],
];
const LINES=/[A-Za-zℓ][₀-₉0-9]*[αβγ]?[′″'].*(перпенд|паралл|прям\S+ угл|вдоль|⟂|∥).*([A-Za-zℓ][₀-₉0-9]*[αβγ]?[′″']|x[₁1][₄4]|x[₄4][₅5])/i;
const LAB=/(?<![A-Za-zА-Яа-я0-9₀-₉])[A-Z][₀-₉0-9]?/g;
const ON=/[A-Z][₀-₉0-9]*[′″'].*(лежит|лежат|находится) на .*[A-Za-z][₀-₉0-9]*[′″']/;
const WH=/^(а |и |ну |но |так )?(как|что|где|куда|откуда|почему|зачем|чем|какой|какую|какие|в каком|на какой|с чего|с какой|объясни|скажи|расскажи|подскажи|покажи|чему|сколько|каким|нафиг|для чего)( |$)/;
const TAG=/(^| )(да|норм|нормально|ок|окей|верно|правильно|так|так ведь|правда|пойдет|сойдет|ага)$/;
const intents=q=>INTENT.filter(x=>x[1].test(q)).map(x=>x[0]);

/* «треугольник строю на a″k″» — это основание построения, а не величина: проекцию основания сверяем отдельно, из понятий и проекций убираем */
const BASE=/((?:треугольник\S*|стро(?:ю|им|ить|ится|ят)|построил\S*|построю)(?:\s+(?!на\s)[^\s,.]+){0,3}?\s+на\s+(?:проекци[июя]\s+)?)[A-Za-z]([′″'"])\s?[A-Za-z][′″'"]/i;
const mark=c=>c==='″'||c==='"'?'2':'1';
/* какой угол имеется в виду, решают слова реплики: название или плоскость, с которой он меряется; не названо — тему даёт текущий шаг */
const WITH1=/(^| )(альфа|(с|со|к) (горизонтальн\S+( плоскост\S*)?|плоскостью план\S*|планом))( |$)/, WITH2=/(^| )(бет\S+|(с|со|к) (фронтальн\S+( плоскост\S*)?|плоскостью фасад\S*|фасадом))( |$)/;
/* какая замена плоскостей: первая и вторая берут расстояния из разных мест */
const REPL1=/перв\S+ замен|(^| )пи4( |$)|на пи4/, REPL2=/втор\S+ (замен|ос)|пи5|(^| )x45( |$)/;
/* вершина угла, названная в реплике */
const VX=[/(?:^| )(?:при|у|в) (?:вершин\S* |точк\S* )?([a-z][0-9]?)(?= |$)/, /(?:^| )вершин\S*(?: \S+){0,4}? (?:это )?([a-z][0-9]?)(?= |$)/];
function vertexOf(q){ if(/(^| )(у|при|в) (вершине )?прямо(го|м) угл/.test(q)) return 'right'; for(const re of VX){ const m=re.exec(q); if(m) return m[1]; } return null; }
function read(src){ const bm=BASE.exec(src), base=bm?mark(bm[2]):null; if(bm) src=String(src).replace(BASE,'$1');
  const q=MEAN.norm(src), C=MEAN.concepts(src), P=MEAN.projs(src), u=MEAN.parse(src);
  const a1=WITH1.test(q), a2=WITH2.test(q), ang=a1===a2?null:a1?'angA':'angB';
  const r1=REPL1.test(q.replace(/π₄|π4/g,'пи4'))||/π₄|π4/.test(src), r2=REPL2.test(q)||/π₅|π5/.test(src), repl=r1===r2?null:r1?1:2;
  const vx=(C.has('dih')||C.has('angA')||C.has('angB')||C.has('psi')||C.has('phi')||/(^| )угол при /.test(q))&&!['leg','dz','dy'].some(a=>C.has(a))?vertexOf(q):null;
  if(P.has('π₁')) C.add('P1'); if(P.has('π₂')) C.add('P2');
  const w=q.replace(/как есть/g,''), tag=TAG.test(q)&&!/(как|что) так$/.test(q), yn=!MEAN.choice(q)&&!/(^| )(если|что будет|или нет)( |$)/.test(q)&&(tag||!WH.test(q)&&!/(^| )(почему|зачем|откуда|как|где|куда|сколько|чему|когда|кто|чей|чего|чем|какой|какая|какую|какие|каким|никак)( |$)/.test(w)&&(u.yn||/\?\s*$/.test(String(src).trim())));
  const PW=MEAN.projs(q);   /* проекция, названная словом: подпись со штрихом — это имя объекта */
  return {q, C, P, PW, base, ang, repl, vx, I:intents(q), yn, neg:/(^| )(не|нет|нельзя)( |$)/.test(q.replace(/не (двига|двину|сдвиг|меня|перемещ|искаж)\S*/g,''))}; }

/* значения, названные в реплике, — только они проверяются */
function judge(u,props,known){ const hit=[];
  for(const r of props){ if(r.cur&&!r.now) continue;
    if(r.ang&&u.ang&&r.ang!==u.ang) continue; if(r.repl&&u.repl&&r.repl!==u.repl) continue; if(!r.about.every(a=>a.some(x=>u.C.has(x)))) continue;
    if(r.p&&u.P.size&&!u.P.has(r.p)) continue;
    if(r.not&&r.not.some(x=>u.C.has(x))) continue;
    if(r.re&&!r.re.test(u.q)) continue;
    const y=r.yes.filter(x=>u.C.has(x)), n=r.no.filter(x=>u.C.has(x)); if(!y.length&&!n.length) continue;
    /* названы обе проекции: которая из них про что — по словам не видно */
    if(y.some(x=>x[0]==='P')&&n.some(x=>x[0]==='P')) continue;

    hit.push({r, v:!n.length, y, n}); }
  if(!hit.length) return null;
  /* самая подробная запись (больше названных предметов и значений) говорит первой */
  const w=h=>h.r.about.length*2+h.y.length+h.n.length+(h.r.w||0)+(h.r.p?0.5:0)+(h.r.re?2:0); hit.sort((a,b)=>w(b)-w(a));
  const T=hit.filter(h=>h.v), F=hit.filter(h=>!h.v), said=new Set(T.flatMap(h=>h.r.yes));
  /* названо неверное значение, которое ни одна верная запись не объясняет, — «нет» */
  const bad=F.find(h=>h.n.some(x=>!said.has(x))&&(h.n.some(x=>WRONG.includes(x))||!h.r.yes.some(x=>u.C.has(x))));
  /* длинная фраза, где названо и постороннее записи понятие, шире неё: «нет» по одному слову из неё не говорим */
  const wider=h=>{ if(h.r.now&&u.q.split(' ').length<=11) return false; const know=new Set(h.r.about.flat().concat(h.r.yes, h.r.no, h.r.also||[], h.r.ang?[u.ang,'P1','P2']:[])); return [...u.C].some(x=>!know.has(x)&&!SOFT.includes(x)); };
  if(bad) return wider(bad)||u.neg&&!bad.r.neg?null:{v:false, t:bad.r.t};
  if(F.length||!T.length||u.neg) return null;
  const ok=new Set(T.flatMap(h=>h.r.yes.concat(h.r.about.flat(), h.r.also||[], h.r.p==='π₁'?['P1']:h.r.p==='π₂'?['P2']:[], h.r.ang&&h.r.ang===u.ang?[u.ang, u.ang==='angA'?'P1':'P2']:[])));
  /* основание треугольника названо: «да» — только если именно оно у этого треугольника, чужое — «нет» */
  if(u.base){ const b=T.find(h=>h.r.base); if(!b) return null; if(b.r.base!==u.base) return {v:false, t:`Этот треугольник строят на проекции A${b.r.base==='2'?'″':'′'}K${b.r.base==='2'?'″':'′'}, не на другой.`}; }
  if([...u.C].some(x=>!ok.has(x)&&!SOFT.includes(x))||['P1','P2'].some(x=>u.C.has(x)&&!ok.has(x)&&u.PW.has(x==='P1'?'π₁':'π₂'))) return null;
  if(known&&segs(u.q).some(s=>!known.has(s))) return null;
  /* две разные оси в одной фразе: отношение между ними записи не проверяют */
  if(/x14/.test(u.q)&&/x45/.test(u.q)) return null;
  return {v:true, t:T[0].r.t}; }

/* факт: сколько названных предметов совпало и подходит ли намерение; шаг k важнее прошлых */
function pick(u,facts,k){ let best=null, sc=0;
  for(const x of facts){ if(x.need&&!x.need.split(' ').every(a=>a.split('|').some(y=>u.C.has(y)))) continue;
    if(x.p&&u.P.size&&!u.P.has(x.p)) continue;
    const got=x.s.filter(c=>u.C.has(c)).length, ii=u.I.findIndex(i=>x.i.indexOf(i)>=0);
    if(!got&&!(x.s.length===0&&ii>=0)) continue;
    let s=got*5+(ii>=0?8-ii:0)+(x.j===k?6:0)+(x.p&&u.P.has(x.p)?2:0)+(x.w||0);
    if(!got) s=(ii>=0?6-ii:0)+(x.j===k?6:0);
    if(s>sc){ sc=s; best=x; } }
  return best; }

/* вопрос без единого предмета задачи отвечаем, только если в нём нет и чужих слов: «с чего начать» — наш, «где купить резину» — нет */
const BARE=/^(а|и|но|ну|же|вот|то|это|этот|эта|эту|эти|тут|здесь|сейчас|на|в|по|с|из|к|у|за|для|не|ни|шаг|шаге|шагу|так|именно|мы|я|мне|он|она|ее|его|их|все|всего|вообще|блин|пожалуйста|объясни|объясните|расскажи|скажи|подскажи|покажи|помоги|можешь|почему|зачем|чего|какой|какая|какую|какие|как|что|где|куда|откуда|чем|чему|сколько|скока|чё|чо|нафиг|нахрен|проще|попроще|простыми|словами|по-простому|простому|человечески|пальцах|понимаю|понял|поняла|понятно|непонятно|ничего|совсем|совсем|начать|начинать|сначала|первым|делом|делать|делаем|делают|делается|сделать|строить|строим|строится|построить|провести|проводить|вести|соединить|соединять|соединяем|проверить|проверка|проверку|понять|убедиться|узнать|правильно|верно|взять|брать|берем|берется|снять|мерить|найти|искать|получить|получается|перенести|переносить|отложить|откладывать|ставить|поставить|линия|линию|линии|точка|точку|точки|циркуль|циркуля|циркулем|раствор|центр|проекции|проекция|чертеж|чертеже|надо|нужно|нужен|нужна|должен|должна|должно|быть|будет|получилось|окажется|будет|иначе|другому|другим|способом|легко|ли|бы|зачем-то)$/;
const own13=q=>q.split(' ').every(w=>BARE.test(w));

/* просьба назвать число ответа («чему равна высота, тороплюсь», «сколько получится») — не вопрос о шаге: карта молчит, отвечает вежливый отказ прежнего пути */
function asksNumber(q){ if(/(^| )(как|откуда|где|чем|почему|зачем|куда|катет\S*|гипотенуз\S*|радиус\S*)( |$)/.test(q)) return false;
  if(/сколько градус|сколько( \S+){0,4} (получ\S*|выйдет|выходит|мм|миллиметр\S*)|(получ\S*|выйдет|выходит)( \S+){0,3} сколько/.test(q)) return true;
  if(/(просто |^(а |ну )?)(назови|напиши|скажи|дай|кинь)( мне)?( \S+)? (угол|альфа|бета|фи|пси|высоту|длину)( |$)/.test(q)&&!/(^| )(при|равен|равна)( |$)/.test(q)) return true;
  if(/чему( \S+)? равн\S*( \S+)? h( |$)|(сколько|скока)( \S+){0,4} h( |$)|(^| )h( \S+){0,4} (чему|сколько)( |$)/.test(q)) return true;   /* h — буква высоты */
  return /высот|(^| )угол|альфа|бета|(^| )(фи|пси)( |$)|длин|(^| )ответ|числ|значени|градус/.test(q)&&/чему( \S+)? равн|тороп|(напиши|назови|скажи|дай|кинь)( \S+){0,3} (чему|ответ|числ\S*|значени\S*|величин\S*|градус\S*|сколько)/.test(q); }
/* вершина угла: entry = {ang: понятие угла, ok: регулярка верной вершины, t}. Названа другая точка — «нет»; та же и ничего постороннего — «да» */
const NEAR=['angle','angA','angB','dih','psi','phi','hyp','plen','tri','P1','P2','faces','vert','edge','plane','point','p5','alt','side','k','s1','ptA'];
function atVertex(u,list,k){ if(!u.vx||!list.length) return null; const named=['dih','psi','phi'].find(a=>u.C.has(a))||u.ang;
  /* «бета плоскости» — вершина в треугольнике линии ската, «бета высоты» — в треугольнике высоты */
  const L=list.filter(x=>!!x.plane===u.C.has('plane'));
  const e=(named&&L.find(x=>x.ang===named))||L.find(x=>x.j===k)||null; if(!e) return null;
  /* «прямой угол — при K» — это про прямой угол; «α у прямого угла» — про вершину названного угла */
  if(u.vx==='right'&&!named||u.vx!=='right'&&!named&&/прямо\S+ угол|угол прямой/.test(u.q)) return null;
  if(u.vx==='right'||!e.ok.test(u.vx)) return u.neg?null:{v:false, t:e.t};
  const extra=[...u.C].some(a=>!NEAR.includes(a)&&!(a==='leg'&&u.C.has('hyp'))); return u.neg||extra?null:{v:true, t:e.t}; }
/* отчёт «сделал то-то, потом то-то, ок?»: каждая часть фразы должна целиком совпасть с одним из действий шага (подписи с проекцией: a2 = A″); лишнее слово — нет вердикта */
function report(src,acts){ if(!acts||!acts.length) return null;
  let s=String(src).toLowerCase().replace(/ё/g,'е').replace(/[₀-₉]/g,c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).replace(/\s?(″|"|'')/g,'2').replace(/\s?(′|')/g,'1').replace(/δ\s?/g,'δ');
  if(!/(^| |,)(ок|окей|так|норм|нормально|верно|правильно)\s*\?*\s*$/.test(s)) return null;
  s=s.replace(/[,\s]*(ок|окей|так|норм|нормально|верно|правильно)\s*\?*\s*$/,'');
  const parts=s.split(/[,.;:]| и | потом | затем | после этого | дальше /).map(x=>x.replace(/(^| )(я|а|потом|затем|сначала|уже|это|же|его|ее|там)(?= |$)/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  if(!parts.length) return null; const used=parts.map(p=>acts.find(a=>a.re.test(p))); return used.every(Boolean)?{v:true, t:used[used.length-1].t}:null; }

/* card(k): steps[j] = {base: восемь ответов, facts, props}; own(src) — ответ на реплику по шагам 0..k */
/* что в разборе зависит от предмета курса: чтение реплики, вердикт, просьба числа, «свои» слова. ДЗ 1 и 3 — значения ниже; инженерная графика (dzig.js) даёт свои */
const NG={ read, number:asksNumber, bare:own13,
  foreign:u=>false,                                  /* реплика не к карте (просьба чертежа и т. п.) */
  named:u=>[...u.C].some(a=>!['P1','P2','dist','move1','ptA'].includes(a)),
  barely:['compass','connect','start'],
  define:false,                                      /* отвечать ли на «что такое / что значит …» без подписи: в начерте это словарь понятий */              /* намерения, на которые отвечаем и без названного предмета */
  verdict(u,props,k,known){ const mine=props.map(p=>Object.assign({},p,{now:p.j===k})); return judge(u,mine.filter(p=>p.now),known) || judge(u,mine,known); },
  known:[] };
function card(c,build,opt){ const E=Object.assign({},NG,opt); const steps=[]; for(let j=0;j<=c.k;j++){ const s=build(j); if(!s) return null; steps.push(s); }
  const cur=steps[c.k], facts=[], props=[], verts=[];
  steps.forEach((s,j)=>{ (s.vertex||[]).forEach(x=>verts.push(Object.assign({j},x))); });
  steps.forEach((s,j)=>{ (s.facts||[]).forEach(x=>facts.push(Object.assign({j},x))); (s.props||[]).forEach(x=>props.push(Object.assign({j},x))); });
  const base=cur.base, known=new Set(String(c.task).match(/(?<![A-Za-zА-Яа-я0-9₀-₉])[A-Z][₀-₉]?/g)||[]);
  E.known.forEach(x=>known.add(x));
  c.steps.slice(0,c.k+1).forEach(s=>{ (s.title.match(/[A-Z][₀-₉]?/g)||[]).forEach(p=>known.add(p)); s.points.forEach(p=>known.add(String(p.n))); });
  /* отрезки, названные на этом шаге: «перпендикулярна a′b′» там, где речь о другой прямой, не подтверждаем */
  const said=MEAN.norm(c.steps[c.k].title+' '+c.steps[c.k].short), known0=new Set(['mn'].concat(said.match(/(?:[a-z][0-9]?){2,4}/g)||[], cur.segs||[]));
  function own(src){ const u=E.read(src); if(u.q.length<3||u.q.length>170||E.foreign(u)) return null;
    /* «A′A₄ параллельна x₁₄», «B′O₁′ параллельно h′» — отношение названных линий: его проверяют координаты и запись шага (check.js) */
    if(LINES.test(src)||ON.test(src)) return null;   /* принадлежность «K′ лежит на M′N′» — тоже по координатам */
    /* «чё за B″» — про букву; «как её построить» — про объект прошлой реплики: то и другое знает прежний путь */
    if(/(что за|это что|что это) [a-z][0-9]?$|^[a-z][0-9]? это что$/.test(u.q)) return null;
    if(/(^| )(он|она|оно|ее|его|их)( |$)/.test(u.q)&&![...u.C].some(a=>!['P1','P2'].includes(a))) return null;
    const say=(intent,v,text)=>({intent, v, text:v==null?text:(v?'Да, верно. ':'Нет, неверно. ')+text});
    if(E.number(u.q)) return null;
    if(u.yn){ const at=atVertex(u,verts,c.k); if(at) return say('claim',at.v,at.t); }
    if(u.yn){ const r=E.verdict(u,props,c.k,known0); if(r) return say('claim',r.v,r.t); }
    /* ни одного понятия задачи и есть чужие слова — не наш вопрос */
    const named=E.named(u);
    if(!named&&!E.bare(u.q)) return null;
    /* голое «почему так», «не понял», «как проверить» — отвечает весь шаг прежним путём; «что такое …» без подписи — словарь понятий */
    if(!named&&!E.barely.includes(u.I[0])) return null;
    if(!E.define&&/что такое|что значит/.test(u.q)&&!/[a-z]/.test(u.q)) return null;
    /* названа подпись, которой на пройденных шагах ещё нет или которой нет в задаче: о ней расскажет прежний путь */
    if((String(src).match(LAB)||[]).some(l=>!known.has(l))) return null;
    const x=pick(u,facts,c.k);
    const I=u.I[0]; const map={check:'check', why:'why', start:'start', compass:'compass', measure:'compass', connect:'connect', from:'from', simple:'simple'};
    const concrete=x&&x.s.some(a=>u.C.has(a));
    if(concrete) return say(u.I.find(i=>x.i.indexOf(i)>=0)||I||'why',null,x.t);
    if(I&&base[map[I]]) return say(map[I],null,base[map[I]]);
    if(x) return say(x.i[0],null,x.t);
    return null; }
  const rep=src=>{ const r=report(src,cur.acts); return r&&{intent:'claim', v:r.v, text:'Да, верно. '+r.t}; };
  return Object.assign({kind:'dz13', known, circ:[], claims:cur.claims||[], own, report:rep, texts:()=>[].concat(Object.values(base), ...steps.map(x=>(x.facts||[]).concat(x.props||[], x.vertex||[]).map(y=>y.t))), qa:{topics:cur.topics||[], facts:[]}},base); }
module.exports={f, pr, card, judge, read, pick, BARE, asksNumber};
