/* Разговор: реплика вслед («а почему там?», «а вторая проекция?», «а если наоборот?», «точно?») понимается через прошлые реплики того же шага.
   Из прошлого вопроса берутся предмет и проекция (только слова из словаря курса, не реплика), из прошлого ответа — то, о чём он был. Ответ собирается из уже записанных
   фактов шага: тексты шага и пройденных шагов, карта шага (acts.js), факты судьи (dzfacts.js, wbfacts.js). Сказанное второй раз не выдаётся; нет факта о последствии —
   так и говорим и даём правило шага. Память — только в процессе, 15 минут, на задачу и шаг; смена шага или задачи начинает заново. Моделей нет. */
'use strict';
const F=require('./facts'), MEAN=require('./mean'), ACTS=require('./acts'), DZF=require('./dzfacts');
const TTL=15*6e4;

/* ── слова ── */
const STOP=new Set(('что это как так там тут здесь его она они оно для или при без над под про уже еще все всё вот тогда потом дальше надо нужно можно нельзя будет если чтобы почему зачем откуда куда где какой какая какую какие каком каким чего чем кто кому '+
  'правильно получится получиться выйдет выходит мне меня мой моя наш ваш тоже также только именно вообще просто очень значит точно правда серьезно уверен блин ладно окей хорошо понял ясно есть нет даже разве ведь или же бы ли то а и но ну на по из от до за во со к в с о у').split(' '));
/* одно и то же разными словами: ключ → основы */
const SYN=[['пересеч','встреч'],['перпендикуляр','прям угл','90'],['параллел','вдоль'],['откуда','бер','берут','снима','переносят','отклад','мерить'],['искаж','короче','неверн'],['видно','видимые','невидим','штрихом','пунктир'],['окружность','круг'],['отрезок','линию','прямую'],['плохо','хуже','неточной','кривую','подбирать'],['крив','лекал','эллипс','гиперб','парабол'],['высот','z'],['глубин','y'],['соедин','обвод'],['план','сверху'],['фасад','спереди','главн']];
const stem=w=>/^[a-z0-9]+$/.test(w)?w:w.slice(0,w.length<=4?Math.max(3,w.length-1):4);
const norm=t=>MEAN.norm(t);
/* «штрихуем» (штриховка сечения) и «штриховая» (невидимая линия) — разные вещи */
const terms=t=>[...new Set(norm(t).replace(/(^| )(за|на)?штрих(у\S*|овк\S*|овать|уют)/g,'$1hatch').split(' ').filter(w=>w&&!STOP.has(w)&&(w.length>=3||/^[a-z]/.test(w))).map(stem))];
const expand=W=>{ const out=new Set(W); for(const g of SYN){ const G=g.map(x=>x.split(' ')[0]).map(stem); if(W.some(w=>G.indexOf(w)>=0)) G.forEach(x=>out.add(x)); } return [...out]; };
const views=t=>{ const q=norm(t), out=[]; if(/(^| )(план(а|е|у|ом)?|π1)( |$)|горизонтальн\S+ проекц/.test(q)) out.push('план'); if(/(^| )(фасад(а|е|у|ом)?)( |$)|главн\S+ вид|фронтальн\S+ проекц/.test(q)) out.push('фасад'); return out; };
const sv=t=>{ const q=norm(t), out=[]; if(/(^| )(на план\S*|сверху|вид\S* сверху)( |$)/.test(q)) out.push('план'); if(/(^| )(на фасад\S*|спереди|на главном|главном виде)( |$)/.test(q)) out.push('фасад'); return out; };
const OTHER={'план':'фасад','фасад':'план'};

/* повтор: тот же текст или больше 60 % пятёрок слов уже прозвучали */
const words=t=>F.low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), out=[]; for(let i=0;i+5<=w.length;i++) out.push(w.slice(i,i+5).join(' ')); return out; };
function repeats(a,before,lim){ const n=words(a).join(' '), G=grams(a), T=new Set(); before.forEach(b=>grams(b).forEach(g=>T.add(g)));
  return before.some(b=>words(b).join(' ')===n)||G.length>0&&G.filter(g=>T.has(g)).length/G.length>(lim||0.6); }

/* ── память разговора ── */
function store(now){ const M=new Map();
  const get=(sid,key)=>{ const x=M.get(sid); return x&&x.key===key&&now()-x.t<TTL?x:null; };
  return {get, drop:sid=>M.delete(sid),
    put(sid,key,turn){ const x=get(sid,key), L=(x?x.L:[]).concat(turn).slice(-6); if(M.size>4000) M.delete(M.keys().next().value); M.set(sid,{key, t:now(), L}); }}; }

/* ── какая это реплика ── */
const LEAD=/^(а|и|ну|но|то есть|тогда|значит|так|ок|окей|хорошо|ладно|понял\S*|ясно|тоесть|аа+)( |$)/;
const ASK=/^(почему|почиму|зачем|откуда|из за чего|с чего|чем|какой|какая|какую|какие|каким|точно|правда|серьезно|уверен\S*|чего|чо так|что так)( |$)/;
const ANA=/(^| )(он|она|оно|они|это|эти|эту|этой|этот|этим|них|там|тут|ее|его|их|им|ими|нее|ней|ним|так|такой|такие|такая|тогда|именно)( |$)/;
const KIND=[
  ['confirm',/^(а |ну |и |так )?(точно|правда|серьезно|уверен\S*|да ладно|разве|прям так|это точно)( ли| что ли| так)?$/],
  ['next',/^(а |ну а |и |ну |окей а )?(потом|дальше|далее|затем)( что| чо| то что| что делать| чё| с \S+ \S+ (делать|сделать)| с \S+ (что )?(делать|сделать))?$|^а что (потом|дальше) с /],
  ['whatif',/^(?!.*(^| )правильно( |$)).*(^| )(если|наоборот)( |$)|(^| )не (так|через|под|перпендикуляр\S*|параллельн\S*|туда|по)( |$)|(^| )(нельзя|на глаз)( |$)|(^| )почему не /],
  ['why',/(^| )(почему|почиму|зачем|нафиг\S*|нахрен|из за чего|отчего|с чего бы|для чего|на кой)( |$)|^(а )?(с чего|чо так|чего так|что так)|зачем/],
  ['from',/(^| )(откуда|от чего|где (ее|его|их)? ?(брать|искать|взять)|с какой проекции брать)( |$)/],
  ['tool',/(^| )чем (\S+ )?(черт|рис|мер|измер|провод|провести|отклад|пользова|строить|задать|задают|перенос)|(^| )(чем тогда|каким инструментом)( |$)|^(а )?чем$/],
  ['which',/(^| )(какой|какая|какую|какие|каким|что за)( |$)/],
  ['result',/(^| )(что|чего) (\S+ ){0,2}(выйдет|получится|получим|получается|выходит)( |$)/],
  ['count',/(^| )(сколько|скока)( |$)/],
  ['sowhat',/(^| )(ну и что|и что|и чо|ну и чо|что дает|что с того|чо с того)( |$)/]];
function view2(q){ return /(^| )(втор\S+|друг\S+|остальн\S+) (проекци\S+|вид\S*|картинк\S+)|(^| )на (втором|другом|второй|другой)( |$)/.test(q); }
function kindOf(text){ const q=norm(text); if(view2(q)) return 'view2'; for(const [k,re] of KIND) if(re.test(q)) return k;
  if(/^(а |и |ну а |ну )?(на )?(план\S*|фасад\S*)( что| как| чо| так же| тоже)?$|^(а |и )(на )?(план\S*|фасад\S*) /.test(q)) return 'view';
  return /^то есть|^тоесть|^значит|^получается|^то бишь/.test(q)?'sum':'what'; }
/* реплика вслед: короткая и начинается с союза или вопросительного слова, либо ссылается на прошлое («он», «там», «так») */
function isFollow(text){ const q=norm(text), n=q.split(' ').length; if(!q||n>10) return false;
  if(/^(спасибо|спс|понял\S*|ясно|ок|окей|ага|понятно|ладно|хорошо)( (спасибо|понял\S*|ясно|понятно|теперь|все))*$/.test(q)) return false;
  return LEAD.test(q)||ASK.test(q)||n<=7&&ANA.test(q)||n<=2; }

/* ── факты шага ── */
const sents=t=>F.sents(String(t||'')).map(s=>s.trim()).filter(s=>s.length>=20&&s.length<=330);
const COORD=/^[A-Z][₀-₉]?\s?\(|^Запись:/;
const FORM={circle:'окружность', lines:'прямой отрезок', tri:'треугольник', ellipse:'эллипс'};
/* таблица сечений тел плоскостью — общая для курса */
const TABLE=[['конус','Таблица сечений конуса: через вершину — по двум образующим, поперёк оси — по окружности, наклонно через все образующие — по эллипсу, параллельно одной образующей — по параболе, ещё круче — по гиперболе.'],
  ['цилиндр','Таблица сечений цилиндра: вдоль оси — по двум образующим, поперёк оси — по окружности, наклонно — по эллипсу.'],
  ['сфер','Таблица сечений сферы: любая плоскость режет её по окружности, а на наклонной к ней проекции эта окружность видна эллипсом.']];
/* описание ошибки — не совет: без пометки «строят там, где искажена» читается как указание */
const errs=L=>{ const t=(L||[]).join(' ').trim(); return !t?[]:[/ошибк|ошибаю|спотык/i.test(t)?t:'Частая ошибка — '+(/^[А-ЯЁ]([а-яё]|\s+[а-яё])/.test(t)?t[0].toLowerCase()+t.slice(1):t)]; };
function units(C,k,FX,rung,next){ const out=[], seen=new Set(), add=(t,src,w,j,whole)=>{ t=String(t||'').replace(/(^|[.!]\s+)[^.!?]*\?\s*/g,'$1'); for(const s of (whole&&String(t||'').length<=330?[F.sents(String(t||'')).map(x=>x.trim()).filter(x=>!/\?$/.test(x)).join(' ')].filter(x=>x.length>=20):sents(t))){ const id=words(s).join(' '); if(seen.has(id)||COORD.test(s)||/\?\s*$/.test(s)) continue; seen.add(id); out.push({t:F.dot(s), src, w, j:j==null?k:j}); } };
  const st=FX.steps[k];
  st.why.forEach(s=>add(s,'why',1)); st.goal.forEach(s=>add(s,'goal',0.9)); st.chk.forEach(s=>add(s,'chk',0.6)); errs(st.err).forEach(s=>add(s,'err',0.7,null,true)); st.short.forEach(s=>add(s,'short',0.7));
  if(rung>=3) st.how.forEach(s=>add(s,'how',0.6));
  let K=null; try{ K=ACTS.card(C,k); }catch(e){}
  if(K){ for(const f of ['why','from','connect','start','compass','check','simple']) if(typeof K[f]==='string') add(K[f],f,f==='why'?1.1:f==='simple'?0.5:0.85,null,true);
    ((K.qa&&K.qa.facts)||[]).forEach(f=>add(f.t,'fact',1.1,null,true)); ((K.qa&&K.qa.claims)||[]).concat(K.claims||[]).forEach(c=>add(c.text,'claim',0.9,null,true));
    ((K.qa&&K.qa.shapes)||[]).forEach(c=>{ add(c.t,'shape',1,null,true); for(const [p,v] of [['π₁','план'],['π₂','фасад']]){ const f=c.view&&c.view[p]; if(FORM[f]) add('На '+p+' это сечение видно как '+FORM[f]+'.','shape',1); } });
    if(K.texts) Object.values(K.texts).forEach(t=>add(typeof t==='string'?t:t&&t.t,'texts',0.95,null,true)); }
  let X=null; try{ X=DZF.of(C,k); }catch(e){}
  if(X) X.facts.forEach(f=>add(f.t,'dzf',1));
  for(let j=k-1;j>=0&&j>=k-3;j--){ const p=FX.steps[j]; p.why.forEach(s=>add(s,'past',0.45,j)); p.goal.forEach(s=>add(s,'past',0.4,j)); errs(p.err).forEach(s=>add(s,'past',0.35,j,true)); }
  if(next&&FX.steps[k+1]) FX.steps[k+1].goal.forEach(s=>{ if(!/\d+(?:,\d+)?\s*(мм|°)|\d,\d/.test(s)) add(s,'ahead',0.9,k+1); });   /* то же, что ответ на «что дальше» */
  const all=F.low([FX.steps[k].title].concat(FX.steps[k].goal,FX.steps[k].why,out.filter(u=>u.src!=='past').map(u=>u.t)).join(' '));
  TABLE.forEach(([w,t])=>{ if(all.indexOf(w)>=0) out.push({t, src:'table', w:0.4, j:k}); });
  return out; }

/* подсказки вида ответа: чем фраза похожа на ответ такого рода */
const CUE={ why:/потому|чтобы|поэтому|иначе|только так|только тогда|без этого|без искажени|проецируется|дала? бы|прост(ым|ые)/i,
  whatif:/иначе|если|дала? бы|не (получ|будет|стан|прое|случ|виден|сход|леж)|нельзя|искаж|короче|крив|лекальн|ошиб|дала бы|пришлось|только/i,
  from:/бер[уёе]|берут|снима|перенос|отклад|с фасада|с плана|с главного|с вида|линии связи|от оси/i,
  tool:/линейк|угольник|циркул|линиями связи|линией связи|гипотенуз|треугольник/i,
  which:/горизонтальн|фронтальн|проецирующ|прямоугольн|сфер|вспомогательн/i, count:/дв[ае]|один|одна|три|столько|нескольк/i, result:/режет|стан|превра|получ|окружност|отрез|точк|эллипс/i, sowhat:/поэтому|значит|чтобы|тогда|даёт|дает|видн/i,
  next:/потом|затем|после|дальше|соедин|отмет|перенос|проверь/i, confirm:/потому|всегда|только|значит|—/i, sum:/значит|—|только/i, view:/план|фасад|π₁|π₂|сверху|спереди|главн|слева/i, view2:/план|фасад|π₁|π₂|линии связи|сверху|спереди/i, what:/—|это/i };
const PRIOR={ why:{why:0.6,fact:0.4,dzf:0.2,claim:0.1}, whatif:{err:0.6,why:0.3,claim:0.3,fact:0.2,shape:0.1}, from:{from:0.6,dzf:0.2,fact:0.2}, next:{short:0.6,chk:0.4,how:0.6,ahead:1.2}, view:{dzf:0.3}, view2:{dzf:0.3}, tool:{compass:0.4,short:0.2}, confirm:{why:0.3,chk:0.3}, sowhat:{why:0.4,goal:0.2}, result:{shape:0.6,fact:0.3,dzf:0.2} };

/* фраза говорит о последствии: что будет, если сделать не так */
const CONSEQ=/не случится|дал[аои]? бы|(^|[^а-я])иначе|не получ|не выйдет|не станет|не превратит|короче|пришлось бы|искаж|неточн/i;
const BODY=/^(кону|цили|сфер)/;
/* rank(units, фокус) — фокус: Map основа → вес; редкие в шаге основы весят больше */
function rank(U,focus,kind,view,vw,deic,curve){ const T=U.map(u=>new Set(terms(u.t))), df=new Map(); T.forEach(s=>s.forEach(w=>df.set(w,(df.get(w)||0)+1)));
  const idf=w=>Math.log(1+U.length/((df.get(w)||0)+1))/Math.log(1+U.length), tot=[...focus].reduce((a,[w,x])=>a+(df.has(w)?x*idf(w):0),0)||1;
  return U.map((u,i)=>{ let hit=0; focus.forEach((x,w)=>{ if(T[i].has(w)) hit+=x*idf(w); });
      let s=hit/tot*3+u.w*0.5+(CUE[kind]&&CUE[kind].test(u.t)?0.55:0)+((PRIOR[kind]||{})[u.src]||0)-(u.t.length>240?0.15:0);
      if(view&&u.src==='shape'&&[...focus.keys()].some(w=>/^(окру|круг|сече)/.test(w))) s+=deic?2:1;
      if(kind==='whatif'&&CONSEQ.test(u.t)&&hit>0) s+=1.2;
      if(u.src==='table') s+=curve&&[...focus.keys()].some(w=>BODY.test(w)&&T[i].has(w))?1.1:-1;
      if(view){ const v=sv(u.t); if(v.indexOf(view)>=0) s+=vw; else if(v.length) s-=vw*0.7; }
      return {u, s, hit:hit/tot, terms:T[i]}; }).sort((a,b)=>b.s-a.s); }

/* фокус: слова самой реплики (главное), предмет прошлого вопроса, при нехватке — прошлого ответа */
function focusOf(text,hist,kind){ const m=new Map(), put=(W,x)=>W.forEach(w=>m.set(w,Math.max(m.get(w)||0,x)));
  const own=terms(text).filter(w=>!/^(план|фасад)/.test(w)); put(expand(own),2.5);
  /* «а фронталь?», «а отверстие?» — новый предмет, а свойство прошлое; «а если …?» и «а почему?» — предмет прошлый */
  const prev=hist[hist.length-1], w=!own.length||kind==='whatif'||kind==='why'?1.6:own.length===1?1.3:0.9; if(prev){ put(expand(prev.q),w); put(prev.f||[],w*0.6); put(terms(prev.a),0.3); put(terms(F.sents(prev.a)[0]||''),prev.q.length+own.length<3?0.6:0.4); }
  const first=hist[0]; if(first&&first!==prev) put(first.q,0.4);
  return m; }
/* проекция, о которой шла речь: из прошлых вопросов, потом из прошлого ответа */
function lastView(hist){ for(let i=hist.length-1;i>=0;i--){ if(hist[i].view) return hist[i].view; } const a=hist.length?views(F.sents(hist[hist.length-1].a)[0]||''):[]; return a[0]||null; }

/* предмет, о котором шёл вопрос, — чтобы понять «то есть он перпендикулярен плану?» */
const SUBJ=[[/посредник/,'посредник'],[/нов\S+ ос[ьи]|ось x ?1/,'новая ось'],[/нов\S+ плоскост/,'новая плоскость'],[/касательн\S+ плоскост/,'касательная плоскость'],[/касательн/,'касательная'],[/нормал|(^| )n( |$)/,'нормаль'],[/горизонтал(ь|и|ью)( |$)/,'горизонталь'],[/фронтал(ь|и|ью)( |$)/,'фронталь'],[/образующ/,'образующая'],[/(^| )(гамм\S*)( |$)/,'гамма'],[/(^| )(мю)( |$)/,'плоскость мю'],[/(^| )mn( |$)/,'mn'],[/высот\S* ak|(^| )ak( |$)/,'ak']];
const subjOf=t=>{ const q=norm(t), L=SUBJ.filter(x=>x[0].test(q)); return L.length?L[0][1]:null; };
/* «то есть он …?», «значит она …?», «а он …?» → та же реплика с названным предметом | null */
function named(text,hist){ const prev=hist[hist.length-1]; if(!prev||!prev.subj||subjOf(text)||!/\?\s*$/.test(text)&&!/^\s*(то есть|тоесть|значит|получается)/i.test(text)) return null;
  const t=String(text).replace(/^\s*((а|и|ну|то есть|тоесть|значит|получается|выходит)\s+)+/i,''); if(/(^|\s)(почему|зачем|как|где|куда|откуда|какой|какая|какие|чем|что|сколько|если|или)(?![а-яё])/i.test(t)) return null;
  const m=/(^|\s)(он|она|оно)(?=\s|$)/i.exec(t); return m?t.replace(m[0],m[1]+prev.subj):null; }

/* что сохранить о реплике: только слова, которые есть в фактах шага, и проекция */
function remember(C,k,FX,text,answer,prev){ const U=units(C,k,FX,3), vocab=new Set(); U.forEach(u=>terms(u.t).forEach(w=>vocab.add(w))); FX.steps[k].title&&terms(FX.steps[k].title).forEach(w=>vocab.add(w));
  const q=terms(text).filter(w=>vocab.has(w)||/^[a-z]/.test(w)), v=views(text), follow=isFollow(text);
  return {subj:subjOf(text)||(follow&&prev?prev.subj:null), kind:follow&&prev&&/(^| )тогда( |$)/.test(norm(text))&&prev.kind==='whatif'?'whatif':kindOf(text), q, view:v.length===1?v[0]:follow&&prev?(view2(norm(text))?OTHER[prev.view]||null:prev.view):null, f:follow&&prev?[...new Set(prev.q.concat(prev.f||[]))].slice(0,12):[], a:answer}; }

const PRE={ whatif:'', view:'', view2:'', confirm:'', sum:'' };
/* answer → {text, used} | null. o: {text, hist, C, k, FX, rung, pass(text, used) → текст после стража | null, main: ответ прежнего пути} */
function answer(o){ const {text,hist,C,k,FX,rung,pass}=o, before=hist.map(h=>h.a), prev=hist[hist.length-1];
  /* «а какая кривая тогда?» после «а если …?» — всё ещё о последствии */
  const kind=prev&&prev.kind==='whatif'&&/(^| )тогда( |$)/.test(norm(text))?'whatif':o.kind||kindOf(text);
  /* «почему» и новый вопрос — из объяснений, а не из порядка построения */
  const U=units(C,k,FX,rung,kind==='next').filter(u=>!repeats(u.t,before,0.5)&&(u.src!=='short'||!/^(why|which|result|sowhat|confirm)$/.test(kind))); if(!U.length) return null;
  const focus=focusOf(text,hist,kind), ownN=terms(text).filter(w=>!/^(план|фасад)/.test(w)).length;
  let view=null; if(kind==='view2'){ view=OTHER[lastView(hist)||'план']; } else if(kind==='view') view=views(text)[0]||null; else { const v=views(text); if(v.length===1) view=v[0]; }
  if(view) focus.set(stem(view),1);
  if(kind==='whatif') expand([stem('кривую'),stem('окружность')]).forEach(w=>focus.set(w,Math.max(focus.get(w)||0,0.8)));
  const R=rank(U,focus,kind,view,ownN>=2?0.6:1.4,/(^| )это( |$)/.test(norm(text)),/(^| )(крив\S*|лини\S*|фигур\S*)( |$)/.test(norm(text))&&(kind==='whatif'||kind==='which')); if(!R.length) return null;
  /* названа подпись или «теорема» — фраза без неё на вопрос не отвечает */
  const named=terms(text).filter(w=>/^[a-z][0-9]?$/.test(w)&&w!=='x'), thm=/теорем/.test(norm(text));
  if(named.length||thm) R.forEach(r=>{ if(named.length) r.s+=named.some(w=>r.terms.has(w))?1:-0.8; if(thm) r.s+=/теорем/i.test(r.u.t)?2:0; }); R.sort((a,b)=>b.s-a.s);
  /* разбор реплики назвал часть шага («почему», «проверить», «ошибка») — объяснение этой части впереди */
  if(/^(why|chk|err)$/.test(o.part||'')) R.forEach(r=>{ if(r.u.src===o.part&&r.u.j===k) r.s+=2; }); R.sort((a,b)=>b.s-a.s);
  const out=[], used=[]; let len=0; const top=R[0].s;
  for(const r of R){ if(out.length>=(kind==='confirm'?1:2)) break; if(out.length&&(r.s<top*0.65||len+r.u.t.length>380)) continue;
    if(out.length&&/^Частая ошибка/.test(r.u.t)&&/^Частая ошибка/.test(out[0])) continue;
    if(out.length&&repeats(r.u.t,out,0.45)) continue; if(out.length){ const a=new Set(terms(out[0])); const n=[...r.terms].filter(w=>a.has(w)).length; if(r.terms.size&&n/r.terms.size>0.7) continue; }
    const g=pass(r.u.t,[r.u.t],r.u.j); if(!g) continue; out.push(g); used.push(r.u.t); len+=g.length; }
  if(!out.length) return null;
  let head='';
  if(kind==='confirm'){ const p=F.low(prev.a); head=/^да(?![а-я])/.test(p)?'Да, точно. ':/^нет(?![а-я])/.test(p)?'Нет, так не выйдет — это точно. ':'Точно. '; }
  else if(kind==='whatif'){ const known=used.some(t=>CONSEQ.test(t)||/крив|нельзя|ошиб|по эллипс/i.test(t));
    head=known?'':'Про такой вариант у меня отдельно не записано, а правило здесь такое. '; }
  else if(kind==='next') head='Дальше на этом же шаге. ';
  else if(kind==='view2'||kind==='view') head=out.some(s=>views(s).indexOf(view)>=0||kind==='view2'&&/проекц|линии связи/i.test(s))?'':'Про '+(view==='фасад'?'фасад':'план')+' отдельно здесь не записано; вот что есть по шагу. ';
  return {text:head+out.join(' '), used, kind, score:top, hit:R[0].hit}; }

/* всё сказано: уточняющий вопрос, каждый раз другой */
const LAST=['Всё, что у меня записано про это, уже сказано. Напиши, что именно у тебя на чертеже сейчас, — разберу это место.',
  'Другими словами тут добавить нечего. Что не сходится: какую линию или точку не получается провести?',
  'Давай руками: проведи это на чертеже и напиши, где застрял, — тогда скажу точнее.',
  'Уточни, про что вопрос: про построение, про причину или про проверку?'];
const stuck=before=>LAST.find(t=>!repeats(t,before))||LAST[before.length%LAST.length];

/* «то есть параллельно горизонтали?» — о чём речь, в реплике не сказано: вердикт по ней одной не выносим */
const elliptic=text=>/^((а|и|ну|то есть|тоесть|значит|получается|так|тогда|тоже) )*(параллельн|перпендикуляр|под|вдоль|одинаков|так же|тоже|на |в |из |с |по |от |к )/.test(norm(text));
/* ответ говорит о том, что названо в реплике: все её предметные слова есть в первых двух фразах */
function about(text,ans,kind){ if(!/^(what|from)$/.test(kind)||/^Давай (по порядку|проще)/.test(ans)) return false; const own=terms(text).filter(w=>!/^(план|фасад)/.test(w)); if(!own.length) return false;
  const T=new Set(terms(F.sents(ans).slice(0,2).join(' '))); return own.every(w=>expand([w]).some(x=>T.has(x))); }
module.exports={units, about, named, store, answer, elliptic, remember, isFollow, kindOf, repeats, terms, views, stuck};
