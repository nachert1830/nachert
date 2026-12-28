/* РК3: ответ на живой вопрос о шаге — из самой задачи (q.steps, что посчитал генератор), а не пересказом шага.
   Карта шага = фразы его разбора (how, why, chk, err, goal) без чисел ответа; под намерение вопроса (mean.parse) и его предмет берётся одна-две фразы.
   Общее для всех тем: что за вопрос → в каких фразах ответ → по каким словам их выбрать. «Да / нет» — только когда это доказывает фраза шага
   (отношение «h′ ⟂ n′» или правило RULES с опорной фразой). Будущие шаги не читаются; прошлый — только когда предмет есть лишь там. Моделей нет. */
'use strict';
const MEAN=require('./mean'), F=require('./facts'), S=require('./say'), CL=require('./claims3');

/* ── фразы шага ── */
const NUM=[[/\s*(?:[=≈]\s*[\d]+(?:,\d+)?(?:·[A-Z]{2})?)+\s*(?:мм|°)?/g,''],[/\s*(?:на расстоянии\s+)?\d+(?:,\d+)?(?:–\d+)?\s*(?:мм|°)(?![а-яё])/g,''],[/\s*\((?:[zdyx]|z\s*)?\)/g,''],[/\s+([,.;:])/g,'$1']];
const clean=s=>NUM.reduce((t,[re,to])=>t.replace(re,to),String(s||'')).trim();
/* фраза — до точки перед заглавной, подписью или проекцией; «π₁: …» остаётся со своим хвостом */
const split=s=>clean(s).split(/(?<=[.!?])\s+(?=[А-ЯЁA-Zπ«\d])/).map(x=>x.trim()).filter(x=>x.length>6);
const SRC=['how','why','chk','err','goal'];
const memo=new Map();
function card(C,k){ const key=C.q.type+':'+C.q.seed+':'+(C.q.hard?1:0)+':'+k; let K=memo.get(key); if(K&&K.q===C.q) return K;
  const steps=C.q.steps.slice(0,k+1).map((s,j)=>{ const x=s.x||{}, L=[]; SRC.forEach(src=>[].concat(x[src]||[]).forEach(t=>split(t).filter(p=>!/следующ\S* шаг|дальше на них/.test(p)).forEach((p,i)=>L.push({src, i, j, t:p, w:stems(p)}))));
    return {j, L, labels:(s.it||[]).map(a=>a&&a.l).filter(Boolean)}; });
  K={q:C.q, k, steps}; if(memo.size>400) memo.clear(); memo.set(key,K); return K; }

/* ── слова: основа в 5 букв, подписи латиницей; синонимы сводятся к одному слову ── */
const SYN=[[/^(нож|цирк|раств|радиу)/,'радиу'],[/^(спере|фасад)/,'фасад'],[/^(сверх|плане?$|плана)/,'план'],[/^(пункт|штрих)/,'штрих'],[/^ломан/,'ломан'],[/^(наибо|больш|крупн)/,'больш'],[/^(наиме|меньш|малень)/,'меньш'],
  [/^(ближн|ближе)/,'ближн'],[/^(даль)/,'дальн'],[/^(глуби)/,'глуби'],[/^(высот)/,'высот'],[/^(окруж|круг)/,'окруж'],[/^(цилин)/,'цилин'],[/^(конус|конич)/,'конус'],[/^(шар|сфер)/,'сфер'],[/^(видим|видно|невид)/,'видим']];
const STOP=/^(точк|точе|шаг|как|что|где|куда|откуд|почем|зачем|чего|чему|какой|какая|какие|какую|тут|здесь|это|этот|эта|эти|так|надо|нужно|можно|тогда|потом|теперь|вообще|сначала|сперва|или|если|чтоб|чтобы|уже|еще|был|была|было|мне|нам|наш|мой|его|она|они|оно|все|всех|строи|постр|черти|черт|прове|делат|сдела|рисов|нарис|взять|брать|берем|беру|берет|найти|ищем|искат|получ|стави|поста|отклад|отлож|правил|верно|норм(?!ал)|пожал|объяс|скажи|подск|расск|помни|напом|понят|понял|понима)/;
function stems(text){ const q=MEAN.norm(text), out=new Set(); for(let w of q.split(' ')){ if(!w) continue; if(/^[a-z][0-9]?$|^[a-z]{2,3}[0-9]?$|^[0-9]{1,2}$/.test(w)){ out.add('@'+w); continue; } if(/^горизонтал(?!ьн)/.test(w)) out.add('@h'); if(/^фронтал(?!ьн)/.test(w)) out.add('@f'); if(/^нормал(ь|и|ью|ей)$/.test(w)) out.add('@n'); if(w.length<3) continue; const s=SYN.find(x=>x[0].test(w)); if(s){ out.add(s[1]); continue; } if(w.length<4||STOP.test(w)) continue; out.add(w.slice(0,5)); } return out; }

/* ── отношения «X ⟂ Y», «X ∥ Y» ── */
const LB='(?:[a-z](?:[₀-₉])?[′″]?|[A-Z][₀-₉]?[′″]?(?:[A-Z][₀-₉]?[′″]?)?|[A-Z]{2}[′″])';
const REL=new RegExp('(?<![A-Za-zА-Яа-яЁё])('+LB+')(?:\\s+через\\s+'+LB+')?\\s*(?:—\\s*)?(?:строго\\s+)?(⟂|∥|параллельн[аоы]?|перпендикулярн[аоы]?)\\s*(?:к\\s+)?(?:радиусу\\s+|отрезку\\s+|образующей\\s+)?(оси\\s+x|x(?![A-Za-z])|'+LB+')(?![a-zа-я])','g');
const kind=r=>/⟂|перпенд/.test(r)?'⟂':'∥';
const lab=s=>s.replace(/^оси\s+/,'');
function relations(text){ const out=[]; let m; REL.lastIndex=0; while((m=REL.exec(text))) out.push({x:m[1], r:kind(m[2]), y:lab(m[3])}); return out; }
const bare=l=>l.replace(/[′″]/g,''), pr=l=>/″/.test(l)?2:/′/.test(l)?1:0;
/* проекции сравниваются строго: «n ⟂ h» в пространстве ничего не говорит про h″ и n″ */
const same=(a,b)=>bare(a)===bare(b)&&pr(a)===pr(b);
/* «h'' параллельна оси x» → h″; «на фасаде n перпендикулярна f» → проекция из слов */
const primes=t=>String(t||'').replace(/(?<=[A-Za-z0-9₀-₉])(''|"|”)/g,'″').replace(/(?<=[A-Za-z0-9₀-₉″])['’`]/g,'′');
const NAMED=[[/касательн(ая|ую|ой)/gi,'t′'],[/нормал(ь|и)(?![а-я])/gi,'n'],[/горизонтал(ь|и)(?![а-я])/gi,'h'],[/фронтал(ь|и)(?![а-я])/gi,'f'],[/радиус[уа]?\s+(?=[A-Z])/gi,'']];
function relJudge(src,K){ let t=primes(src); NAMED.forEach(([re,l])=>{ t=t.replace(re,l); }); const said=relations(t); if(said.length!==1) return null; const u=said[0], mark=MEAN.parse(src).proj; if(mark) ['x','y'].forEach(f=>{ if(u[f]!=='x'&&!pr(u[f])) u[f]+=mark==='π₁'?'′':'″'; });
  const facts=[], ORD=['chk','goal','why','how','err']; K.steps.forEach(s=>s.L.forEach(l=>relations(l.t).forEach(f=>facts.push(Object.assign({no:l.src==='err', src:l.src, t:l.t, line:l},f)))));
  facts.sort((a,b)=>ORD.indexOf(a.src)-ORD.indexOf(b.src));
  const hit=f=>same(u.x,f.x)&&same(u.y,f.y)||same(u.x,f.y)&&same(u.y,f.x);
  const yes=facts.filter(f=>!f.no&&hit(f)), bad=facts.filter(f=>f.no&&hit(f)&&f.r===u.r), good=f=>({v:true, t:closed(f.line,K)}), no=f=>({v:false, t:closed(f.line,K)});
  if(yes.some(f=>f.r===u.r)) return yes.some(f=>f.r!==u.r)?null:good(yes.find(f=>f.r===u.r));
  if(yes.length) return no(yes[0]);
  if(bad.length){ const own=facts.find(f=>!f.no&&same(u.x,f.x)); return no(own||bad[0]); }
  /* h″ ∥ x по построению, а названа «⟂ x» */
  const axis=facts.find(f=>!f.no&&same(u.x,f.x)&&f.y==='x'&&pr(u.x)); return axis&&u.y==='x'&&u.r!==axis.r?no(axis):null; }

/* ── правила «да / нет»: [опорная фраза шага, что в вопросе — значит «да», что — значит «нет»]. Нет опорной фразы в шагах — правило молчит, поэтому оно верно для любого варианта ── */
const RULES=[
  [/n″ ⟂ очерковой/, null, /(?=.*n( |$))(?=.*перпендикуляр)(?=.*(образующ|очерк))/],
  [/от оси до очерка|не до [A-Z][″′]?/, /(?=.*радиус|.*раствор|.*ρ)(?=.*до очерка)|(?=.*радиус|.*раствор)(?=.*от (своей )?оси)(?!.*(до (точки|а |a )|центра))/, /(радиус|раствор)\S*.*(до (самой )?(точки|a( |$)|а( |$))|от центра цилиндра|весь диаметр|на глаз)|от оси другой|(радиус|раствор)\S*.*(от (одного |левого |правого )?очерка до|между очерк)/],
  [/ближнюю|бери ближн/, /ближн/, /дальн/],
  [/сплошной половине/, /(сплошн|видим)\S* (половин|сторон)/, /(штрихов|невидим)\S* (половин|сторон)/],
  [/проходит через центр O|идёт по радиусу/, /нормал\S*.*(через (центр|o( |$)|о( |$))|по радиусу)/, /нормал\S*.*(мимо центра|по касательной)/],
  [/(конце образующей|в её конце|не в A)/, /касательн\S*.*(в (точке )?b( |$)|в конце образующ)/, /касательн\S*.*(в (точке )?(a|а)( |$))/],
  [/образующ.*(нет параллел|по прямой)|Параллели здесь нет/i, /по образующ/, /по параллел|по окружност/],
  [/нормаль.*(через вершину|вдоль оси)|через вершину S или/, null, /нормал\S*.*(через (вершину|s( |$)|ось конуса)|вдоль оси)/],
  [/через центр основания C/, null, /нормал\S*.*через (центр основания|c( |$)|с( |$))|через центр основания/],
  [/сторону точки A|за C′/, /за c( |$)|от a|в другую сторону/, /в сторону (точки )?(a|а)( |$)/],
  [/по окружностям.*⟂|режет (его|поверхность) по окружности/, /(?=.*(сфер|плоскост|уровн))(?=.*(круг|окружност))(?!.*(фасад|отрезк))/, /(сфер|плоскост)\S*.*реж\S*.*(эллипс|прямым)/],
  [/видны отрезками|видна отрезком|видны отрезк/, /(?!.*(соедин|линейк))(?=.*фасад)(?=.*отрезк)/, /(?=.*фасад)(?=.*(кругами|окружностями|по кругу))/],
  [/по образующим|две образующие/, /реж\S*.*(по прямым|по образующ)|посредник\S*.*по прямым/, /реж\S*.*(по кругу|по окружност|по эллипс)/],
  [/больший из|бери больший/, /(бер\S*|нужен|это) .*больш/, /(бер\S*|нужен|это) .*меньш/],
  [/плавной кривой|плавно/, /плавн|лекал/, /ломан|по линейке соедин/],
  [/проецируется на π₂ отрезком/, /(?=.*(отрезк|прямыми))(?=.*(лини|соедин|фасад))/, /дугой|дугами|окружностью|(соедин|лини)\S*.*кривой/],
  [/Равны — проведи|Одинаковые радиусы/, /радиус\S*.*равн|равн\S*.*радиус/, /радиус\S*.*(разн|не равн)/],
  [/центр сферы на i₂ свой|переменный центр/, /(у каждой|свой|разн\S*)\s.*центр|центр\S*.*(свой|разн)/, /(один|общий|тот же) (и тот же )?центр|центр\S* (\S+ ){0,3}(один|общий)/],
  [/перпендикуляр к отрезку|⟂ отрезку-окружности/, /центр\S*.*перпендикуляр/, /центр\S*.*пересечени\S* осей/],
  [/Центр у всех сфер один|любая сфера из O/, /(один|общий) центр|центр\S* (\S+ ){0,3}(один|общий)/, /(разные|свой) центр|центр\S* (меня|разн)/],
  [/не основание|плоскости основания/, /след\S*.*основани/, /очерк\S*.*(e1|e2|след)|(e1|e2|след)\S*.*очерк/],
  [/внутри тела — штрих|невидимое — штрихом/, /(внутри|невидим)\S*.*штрих|штрих\S*.*(внутри|невидим)/, /(внутри|невидим)\S*.*сплошн|всю .*одним типом|все сплошн/],
  [/ближе или дальше — видно только на π₁|посмотри на π₁/, /(?=.*видим)(?=.*фасад)(?=.*по плану)/, /(?=.*видим)(?=.*фасад)(?=.*по (самому )?фасаду)/],
  [/берём ⟂ π₁/, /горизонтально проецирующ/, /фронтально проецирующ/],
  [/2 или 4/, /(2|две|два) или (4|четыре)|(^| )не больше (4|четыр)/, /(^| )(одна|1) точк|(^| )(6|шесть) точ/],
  [/нужен именно Δz/, /(δz|дельта z|разност\S* высот)/, /(δy|дельта y|разност\S* глубин)/],
  [/пересекает h″|a″ пересекает|b″ пересекает/, /(1|2)( |$).*фасад/, /(1|2)( |$).*(там )?где [ab] (пересека|на план)/],
  [/угольником он не прямой|угол не прямой|прямой угол.*искажён/, null, /(построй|провед|строю|сразу)\S*.*прям\S* угол.*(проекц|план|фасад)/],
  [/Противоположные стороны|AD ∥ BC/, /ad.*параллельн\S* bc|bc.*параллельн\S* ad/, /ad.*перпендикулярн\S* bc/],
  [/проекция укорочена|a′ — укороченная/, /проекци\S*.*(укороч|короче|искаж)/, /(прямо|сразу) по (a|проекци)\S*.*(отлож|отклад)|(отлож|отклад)\S*.*(прямо|сразу) по (a|проекци)/],
];
function ruleJudge(q,K){ const out=[]; for(const [anchor,yes,no] of RULES){ const y=yes&&yes.test(q), n=no&&no.test(q); if(!y&&!n) continue; let line=null; for(let j=K.k;j>=0&&!line;j--) line=['chk','goal','why','how'].map(x=>K.steps[j].L.find(l=>l.src===x&&anchor.test(l.t))).find(Boolean)||K.steps[j].L.find(l=>anchor.test(l.t)); if(!line) continue; /* «да» не объясняют «частой ошибкой»: берём из того же шага, почему так и есть */
    const own=!n&&line.src==='err'&&K.steps[line.j].L.find(l=>l.src==='why'||l.src==='chk'); out.push({v:!n, t:explain(own||line,K)}); }
  return out.length&&out.every(x=>x.v===out[0].v)?out[0]:null; }
/* объяснение вердикта: фраза-опора; если это «частая ошибка» — названа как ошибка и рядом проверка того же шага */
function explain(line,K){ if(line.src!=='err') return closed(line,K); const chk=K.steps[line.j].L.find(l=>l.src==='chk'); return 'Так делать не надо: '+S.lc(line.t)+(chk?' Правильно так: '+S.lc(chk.t):''); }

const closed=(line,K)=>{ const L=K.steps[line.j].L; return line.src==='how'&&line.j===K.k&&(line.i>0||K.strict)?(L.find(l=>l.src==='chk')||L.find(l=>l.src==='why')||line).t:line.t; };

/* ── какие фразы отвечают на это намерение ── */
const ASK={
  why:{re:/(^| )(почему|зачем|нафиг\S*|для чего|на кой|с какой стати|в чем смысл|что дает)( |$)/, src:['why','goal']},
  check:{re:/((по чему|как) (видно|понять) что (все )?(верно|правильно)|как (мне )?(себя )?провер|как это проверить|чем проверить|проверить себя|как (мне )?(понять|узнать|убедиться|проверить))/, src:['chk']},
  start:{re:/с чего (начать|начинать)|как (тут )?начать|первым делом|что (тут )?(делать )?(сначала|сперва|первым)|какие точки (сначала|сперва|первыми)|что сначала|что (сначала|первым) (искать|строить|делать)/, src:['how']},
  compass:{re:/циркул|раствор|радиус|(^| )(где|куда|какой|откуда)( \S+){0,3} центр|ножк/, src:['how'], boost:/окружност|радиус|циркул|раствор|отлож|засечк|[Ии]з [A-ZА-Я]/},
  connect:{re:/соедин|соеденя|что с чем|в каком порядке/, src:['how'], boost:/соедин|проведи|обведи/},
  visible:{re:/штрих|пунктир|сплошн|видим|невидим/, src:['how','chk','why'], boost:/штрих|видн|видим|сплошн/},
  make:{re:/(^| )как( \S+){0,3} (стро\S*|постро\S*|провести|проводить|проводим|найти|искать|соедин\S*|перенести|переносить|чертить|получить)( |$)/, src:['how']},
  where:{re:/(^| )(где|куда|откуда|на какой проекции|на каком виде)( |$)/, src:['how','goal','why'], boost:/линия связи|линии связи|[Ии]з |отметь|на π/i},
  simple:{re:/на пальцах|проще|попроще|простыми словами|по человечески|для чайник|разжуй/, src:['goal','why']},
  how:{re:/(^| )(как|какой|какая|какие|какую|что|сколько|откуда|где|куда|какая)( |$)/, src:['how','why','goal','chk']},
};
const BARE=/^(а |и |ну |но |блин |слушай )*((что|как) )?((тут|здесь|этот|на этом|это|мне|вообще|теперь|дальше) )*(делать|шаг\S*|строить)?( (тут|здесь))?$/;
const REQUEST=/(^| )(реши|за меня|ответ\S*|координат\S*|построй за|сделай за|готов\S+ чертеж)( |$)|сколько (мм|градус)/;
const NOTSTEP=/(^| )(погод\S*|экзамен\S*|зачет\S*|балл\S*|сайт\S*|препод\S*|анекдот\S*|фильм\S*|питон\S*|борщ\S*)( |$)|что называ\S*|что такое(?! ([0-9]{1,2}|[a-z][0-9]?)( |$))|что значит|чем .*отлича|(^| )это (что|чо)$|^что за /;

const FIRST=/(^| )(план|фасад)( |$)/;
function reply(src,C,k,o){ if(C.site||!C.q.steps||!C.q.steps[k]||!C.q.steps[k].x) return null; const u=MEAN.parse(src), q=u.q; if(q.length<4||q.length>160||REQUEST.test(q)||NOTSTEP.test(q)||BARE.test(q)) return null;
  if(/(^| )(шаг\S* \d|\d+ шаг|следующ\S+)( |$)/.test(q)) return null;
  /* «откуда 1,5 взялось» — число из условия: называем фразу условия, ответа в нём нет */
  const n=/(откуда|почему|что за)/.test(q)&&/(?<![\d,.])\d+[,.]\d+(?![\d,.])/.exec(src), cond=String(C.q.cond||'');
  if(n&&cond.indexOf(n[0].replace('.',','))>=0) return {intent:'why', v:null, text:'Это число дано в условии задачи: «'+cond.split(/(?<=\.)\s+/).find(s=>s.indexOf(n[0].replace('.',','))>=0)+'»'};
  const K=Object.assign({},card(C,k),{strict:!!(o&&o.strict)}), W=stems(src), cur=K.steps[k];
  let type=Object.keys(ASK).find(t=>ASK[t].re.test(q))||null;
  /* подпись, которой на этом и прошлых шагах нет, — не наш вопрос (будущие шаги не раскрываем) */
  const known=new Set(); K.steps.forEach(s=>s.L.forEach(l=>l.w.forEach(w=>known.add(w)))); const about=[...W].filter(w=>known.has(w));
  const yn=(u.yn||/,[^,]{3,30}\?\s*$/.test(src))&&!/(^| )(или)( |$)/.test(q), qr=MEAN.norm(String(src).replace(/Δ/g,' дельта '));
  { const w=CL.role(qr,K); if(w&&!/(^| )(почему|зачем|какой|где|как это)( |$)/.test(q)) return {intent:'claim', v:w.v, text:(w.v?'Да, верно. ':'Нет, неверно. ')+'В прямоугольном треугольнике построения катеты — проекция отрезка и разность высот его концов (Δz), а сам отрезок в натуральную длину — гипотенуза.'}; }
  if(yn&&!u.neg){ const p=CL.judge(u,qr,K), c=relJudge(src,K)||p&&{v:p.v, t:explain(p.line,K)}||(/(^| )(только|всегда|везде|любой|любую)( |$)/.test(q)?null:ruleJudge(qr,K)); if(c) return {intent:'claim', v:c.v, text:(c.v?'Да, верно. ':'Нет, неверно. ')+c.t}; }
  /* вопрос на «да / нет», который фразы шага не решают, — не наш: его сверит check.js */
  if(yn) return null;
  /* точки входа и выхода прямой появляются, когда найдены сечение и пересечение с ним; раньше — только цель текущего шага */
  if(/(^| )(входит|выходит|входа|выхода|протыка\S*)( |$)/.test(q)&&!K.steps.some(s=>s.L.some(l=>/входа|выхода|где a пересекает|прямой с поверхностью/.test(l.t)))){ const g=cur.L.filter(l=>l.src==='goal'||l.src==='why')[0]; if(g) return {intent:'where', v:null, text:'Где прямая входит в тело и выходит, увидим позже: это точки на сечении посредником. Сейчас — к ним: '+S.lc(g.t)}; }
  const sure=type&&/^(check|start|compass|connect)$/.test(type);
  /* «а как потом нормаль строить» — про то, чего на этом шаге ещё нет: не наше, скажет прежний путь (будущие шаги не раскрываем) */
  if(/(^| )(потом|позже)( |$)/.test(q)&&!about.some(w=>cur.L.some(l=>l.src==='how'&&l.w.has(w)))) return null;
  if(!sure&&!about.length) return null; if(!type) return null;
  /* «какая линия тут главная» — кроме общего слова предмета нет: отвечает весь шаг */
  if(type==='how'&&/(^| )(это|значит|означает|называ\S*|для чего)( |$)/.test(q)) return null;
  if(type==='how'&&about.every(w=>/^(лини|прям|плоск)/.test(w))) return null;
  if(type==='start'){ const L=cur.L.filter(l=>l.src==='how'); if(!L.length) return null; return {intent:'start', v:null, text:'Начни так. '+L[0].t+(L[1]&&L[0].t.length<90?' '+L[1].t:'')}; }
  const past=/(^| )(получил\S*|нашл\S*|нашел|брали|строили|взяли|напомни|было|был|была|взял\S*|появил\S*|проводили)( |$)/.test(q);
  const names=(String(src).match(/(?<![A-Za-zА-Яа-я])(Rmin|Rmax|[A-Z][₀-₉]?|\d{1,2}(?![\d.,]))/g)||[]);
  const A=type==='why'&&/нельзя|почему не /.test(q)?{re:ASK.why.re, src:['err','why','goal']}:ASK[type], df=new Map(); K.steps.forEach(s=>s.L.forEach(l=>l.w.forEach(w=>df.set(w,(df.get(w)||0)+1))));
  const score=l=>{ let s=0, hit=0; for(const w of W) if(l.w.has(w)){ hit++; s+=(w[0]==='@'?2.5:1)*(1+2/(df.get(w)||1)); }
    const src=A.src.indexOf(l.src); if(src>=0) s+=(A.src.length-src)*(type==='why'||type==='check'||type==='make'?2.5:0.7); else if(l.src==='err') s-=1.5; else s-=0.7;
    if(A.boost&&A.boost.test(l.t)) s+=3;
    /* «откуда K?», «как получили Rmin?» — фраза, где объект вводится: «K — точка…», «…— это K» */
    if((type==='where'||type==='make'||past)&&names.some(n=>new RegExp('(?:(?:это|точка|точки|—)\\s+'+n+'[″′]?(?![A-Za-z0-9₀-₉])|(?<![A-Za-z])'+n+'[″′]?\\s+—)').test(l.t))) s+=4; if(u.proj&&(l.t.indexOf(u.proj)>=0||[...W].some(w=>w[0]==='@'&&new RegExp('(?<![A-Za-z])'+w.slice(1)+(u.proj==='π₁'?'′':'″'),'i').test(l.t)))) s+=2.5; return {l, s, hit}; };
  const rank=j=>K.steps[j].L.filter(l=>type!=='why'||l.src!=='how'&&(l.src!=='err'||/нельзя|почему не /.test(q))).map(score).filter(x=>x.hit||type==='check'&&x.l.src==='chk'||sure&&A.boost&&A.boost.test(x.l.t)&&x.l.src==='how').sort((a,b)=>b.s-a.s);
  /* текущий шаг; прошлый — когда предмета вопроса здесь нет вовсе или там он назван заметно полнее */
  const cover=r=>{ const got=new Set(); r.slice(0,3).forEach(x=>about.forEach(w=>{ if(x.l.w.has(w)) got.add(w); })); return got.size; };
  let best=rank(k), cv=cover(best); for(let j=k-1;j>=0;j--){ const r=rank(j), c=cover(r); if(c>cv&&(!cv||about.some(w=>w[0]==='@'&&!cur.L.some(l=>l.w.has(w))))||past&&c>=cv&&c>0&&r[0].s>(best[0]?best[0].s:0)){ best=r; cv=c; } }
  if(!best.length) return null;
  /* «напомни, как строили h и f» — действия шага, где эти объекты впервые появились */
  const marks=[...W].filter(w=>w[0]==='@').map(w=>w.slice(1));
  if(type==='make'&&!past&&!u.proj&&marks.length&&cur.labels.some(l=>marks.indexOf(l.replace(/[′″‴]/g,'').toLowerCase())>=0)){ const how=cur.L.filter(l=>l.src==='how'); if(how.length) return {intent:'how', v:null, text:how.slice(0,2).map(l=>l.t).join(' ')}; }
  if((past||type==='make'||u.proj&&type==='how')&&marks.length){ const low1=l=>l.replace(/[′″‴]/g,'').toLowerCase(), j=K.steps.findIndex(s=>s.labels.some(l=>marks.indexOf(low1(l))>=0));
    if(j>=0){ const how=K.steps[j].L.filter(l=>l.src==='how'), onP=l=>u.proj&&marks.some(m=>new RegExp('(?<![A-Za-z])'+m+(u.proj==='π₁'?'′':'″'),'i').test(l.t))?1:0, hit=how.filter(l=>marks.some(m=>l.w.has('@'+m))).sort((a,b)=>onP(b)-onP(a)); if(hit.length) return {intent:'how', v:null, text:hit.slice(0,2).map(l=>l.t).join(' ')}; } }
  if(type==='make'||past){ const j=best[0].l.j, how=K.steps[j].L.filter(l=>l.src==='how');
    /* действия шага по порядку, заканчивая тем, где названное появляется */
    const at=how.findIndex(l=>names.some(n=>l.t.indexOf(n)>=0&&new RegExp('(?:это|точка|точки|—)\\s+'+n).test(l.t))), end=at>=0?at:names.length?-1:Math.min(1,how.length-1);
    if(end>=0&&how.length) return {intent:'how', v:null, text:how.slice(Math.max(0,end-1),end+1).map(l=>l.t).join(' ')}; }
  const a=best[0].l, picked=[a], b=best.slice(1).find(x=>x.l.j===a.j&&x.hit&&x.s>=best[0].s*0.7&&x.l.src!=='err');
  if(b&&a.t.length+b.l.t.length<340) picked.push(b.l);
  else if(a.t.length<70){ const nx=K.steps[a.j].L.find(l=>l.src===a.src&&l.i===a.i+1); if(nx) picked.push(nx); }
  picked.sort((x,y)=>SRC.indexOf(x.src)-SRC.indexOf(y.src)||x.i-y.i);
  let text=picked.map(x=>x.src==='err'?'Так делать не надо: '+S.lc(x.t):x.t).join(' ');
  if(type==='simple') text+=' Проще: '+S.lifeOf({title:'', goal:picked.map(x=>x.t), short:[]},picked[0].t)+'.';
  return {intent:type==='visible'||type==='where'?'how':type, v:null, text}; }

module.exports={reply, card, relations, RULES, clean};
