/* Живая речь: ответ студенту простыми словами — только из фактов шага (facts.js) и ступени, которую разрешает лестница. 2–5 коротких фраз: сначала ответ, потом почему, в конце — одно действие.
   Способы «объяснить иначе» (ways) не повторяются подряд; у каждого остаётся содержание того же шага, меняется подача: просто → сравнение из жизни → по порядку → от ошибки → коротко. */
'use strict';
const F=require('./facts');
const {low,dot,cap}=F;

/* ── сравнения из жизни: первое подходящее по тексту шага ── */
const LIFE=[
 [/на\s+поверхности\s+тела|принадлеж\S*\s+поверхност|точка\s+лежит\s+на\s+поверхности|на\s+её\s+(параллел|образующ)/,'это как найти дом по улице: точка живёт на известной линии тела — найдёшь эту линию на виде, найдёшь и точку'],
 [/плоскост\S*\s+(зада|проход)|задаём\s+двумя|две\S*\s+(пересекающ|параллельн)\S*\s+прям/,'это как лист картона на двух карандашах: карандаши лежат — и лист уже никуда не качнётся'],
 [/видимост|конкурир|закрывает|видна\s+та/,'это как очередь к фотографу: на снимке видно того, кто ближе, а кто за ним — закрыт'],
 [/совмещ|вокруг\s+(прямой|mn|горизонтал|фронтал|линии уровня)|поверн|вращени[ея]\s+(вокруг|плоскост)|плоскост\S*\s+вращени/,'это как дверь на петлях: петли стоят на месте, а край двери едет по дуге'],
 [/x₁₄|x₄₅|π₄|π₅|замен\S*\s+плоскост|новая\s+плоскост|новую\s+плоскост|дополнительн\S*\s+вид/,'это как обойти деталь и посмотреть с другой стороны — туда, откуда она видна без искажения'],
 [/короче\s+сам|прямоугольн\S*\s+треугольник|натуральн\S*\s+(длин|величин)|настоящ\S*\s+длин|гипотенуз|Δz|Δy/i,'это как тень от палки: тень на земле короче самой палки, а по тени и высоте находят настоящую длину'],
 [/сфер\S*[-\s]*посредник|вспомогательн\S*\s+сфер|концентрическ|эксцентрическ|соосн/,'это как мыльный пузырь, надетый на оба тела сразу: каждое тело оставляет на нём круг, а где круги встретились — там общая точка'],
 [/посредник|заключ\S*\s+(прямую|ef|ab)|секущ\S*\s+плоскост|вспомогательн\S*\s+плоскост|плоскост\S*\s+уровня/,'это как разрезать оба тела одним ножом: линии разреза встретились — вот и общая точка'],
 [/касательн/,'это как доска, положенная на мяч: она касается его, но не режет'],
 [/нормал|перпендикуляр\S*\s+к\s+плоскост/,'это как гвоздь, вбитый прямо в наклонную доску: он под прямым углом к любой черте на ней, проведённой через шляпку'],
 [/прям\S*\s+угол|перпендикуляр|⟂/,'это как угольник: если одна его сторона лежит вровень со столом, сверху прямой угол виден прямым, а наклонишь обе — угол исказится'],
 [/горизонтал|фронтал|прям\S*\s+уровня|∥\s*x|∥\s*π|параллельн\S*\s+оси/,'это как линия воды на стене бассейна: она вся на одной высоте, поэтому на одном из видов идёт ровно'],
 [/образующ/,'это как спица зонта: прямая от вершины к краю, и вся она лежит на поверхности'],
 [/параллел[ьи]|окружност\S*\s+(на\s+)?(радиус|сечени)|радиус\S*\s+параллел/,'это как круг на гончарном изделии: режешь поперёк оси — всегда получается окружность'],
 [/очерк|контур/,'это как силуэт против света: видно только край, и на этом краю линия уходит на другую сторону'],
 [/разрез|сечени|штрихов|вырез/,'это как разрезать яблоко и посмотреть на срез: видно, что внутри'],
 [/характерн|опорн|промежуточн|плавн|соедин\S*\s+(точк|по порядку)|по точкам/,'это как рисунок по точкам: сначала крайние, потом между ними, а потом одна плавная линия'],
 [/размер/,'это как объяснить мастеру по телефону: по твоим числам он должен сделать точно такую же деталь'],
 [/вид\S*\s+(слева|сверху)|главн\S*\s+вид|ось\s+симметри|проекционн/,'это как три фотографии одной детали: высота на главном виде и слева одна и та же, глубина сверху и слева — тоже'],
 [/лини\S*\s+связи|проекци/,'это как тень от лампы сверху и сбоку: у одной точки две тени, и они всегда на одной линии связи'],
 [/./,'это как собирать по инструкции: каждая деталь держится на том, что уже стоит']];
/* сначала — по главной фразе и названию, потом по остальному тексту шага */
const lifeOf=(st,main,seen)=>{ const was=y=>!!seen&&seen.indexOf(low(y[1]).slice(0,40))>=0; for(const t of [main,st.title,st.goal.join(' '),st.short.join(' '),'?']){ const x=t&&LIFE.find(y=>!was(y)&&y[0].test(low(t))&&(y!==LIFE[LIFE.length-1]||t==='?')); if(x) return x[1]; } return LIFE[LIFE.length-1][1]; };

/* ── помощники ── */
const uniq=a=>a.filter((x,i)=>x&&a.indexOf(x)===i);
/* первые фразы в пределах длины: не меньше одной */
function take(list,n,max){ const out=[]; let len=0; for(const s of list){ if(out.length>=n||out.length&&len+s.length>max) break; out.push(s); len+=s.length; } return out; }
const lc=s=>/^[А-ЯЁ][а-яё]/.test(s)&&!/^(Монж|Фалес|Пифагор)/.test(s)?s[0].toLowerCase()+s.slice(1):s;
const quote=t=>t?' — «'+t.replace(/[«»]/g,'')+'»':'';
const objs=st=>uniq(st.objs.filter(l=>/^(?:[A-Zℓa-z][₀-₉]*[′″‴]?|\d{1,2}[′″]|[ΣΓ][′″]?)$/.test(l))).slice(0,4);
const near=(st,l)=>{ if(!l) return []; const b=x=>x.replace(/[′″‴]/g,''), has=s=>(s.match(F.RX_LAB)||[]).concat(s.match(/(?<![A-Za-z₀-₉])[A-Za-zΣΓ][₀-₉]?[′″]?(?![A-Za-z₀-₉])/g)||[]).some(x=>x===l||b(x)===b(l)); return st.goal.concat(st.why).filter(has); };
const pickOne=(a,seed)=>a[Math.abs(seed)%a.length];
/* повтор мысли: фраза, чьи слова уже прозвучали, не нужна (первая фраза остаётся всегда) */
const st6=t=>[...new Set(low(t).split(/[^а-яa-z0-9₀-₉′″]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6)))];
function tight(S,lim){ const seen=new Set(), out=[]; S.forEach(s=>{ const X=st6(s), n=X.filter(w=>seen.has(w)).length; if(out.length&&X.length>=3&&n/X.length>=(lim||0.72)) return; X.forEach(w=>seen.add(w)); out.push(s); }); return out; }
const CALM=['Понимаю, бесит — разберёмся спокойно.','Шаг правда неприятный, но короткий.','Злиться нормально, давай по-простому.'];
const TRY=['Попробуй сам; не выйдет — спроси ещё раз, скажу подробнее.','Начни с этого, а если застрянешь — спроси ещё раз, распишу подробнее.'];

/* шаг j: часть part; rung — ступень для «как»; o: {k, n, l — объект, seed, head} */
/* «X ты строишь на этом шаге» — только если X правда названа в шаге и не дана условием */
const bare=l=>String(l||'').replace(/[′″‴₀-₉]/g,'');
function mine(FX,st,l){ const b=bare(l), all=[st.title].concat(st.goal,st.why,st.short,st.how,st.objs).join(' ');
  if(!/^[A-Z]{1,2}$/.test(b)) return true;
  if(!new RegExp('(?<![A-Za-z])[A-Z₀-₉′″]{0,4}'+[...b].join('[₀-₉′″]*')+'(?![a-z])').test(all)) return false;
  /* точка уже встречалась раньше, а в названии шага её нет — строили не здесь */
  const one=new RegExp('(?<![A-Za-z])'+b+'(?![A-Za-z₀-₉])');
  if(l===b&&!one.test(st.title||'')&&FX.steps.slice(0,FX.steps.indexOf(st)).some(p=>one.test([p.title].concat(p.goal,p.short,p.how).join(' ')))) return false;
  return !(l===b&&[...b].every(c=>new RegExp('(?<![A-Za-z])'+c+'\\s?\\(|(?:[Тт]очк[аеиу]|[Тт]очек) '+c+'(?![A-Za-z₀-₉])').test(FX.cond||''))); }
function step(FX,j,part,rung,o){ const st=FX.steps[j], k=o.k, S=[], used=[], add=(a)=>{ a.forEach(s=>{ if(s&&S.indexOf(s)<0){ S.push(s); used.push(s); } }); };
  const head=j<k?'Это было на шаге '+(j+1)+quote(st.title)+'.':j>k?'Это будет на шаге '+(j+1)+quote(st.title)+'.':'';
  const about=near(st,o.l), G=st.goal, W=st.why.filter(s=>G.indexOf(s)<0), long=j<k;
  if(head) S.push(head);
  if(o.l&&j<=k&&part!=='how'&&mine(FX,st,o.l)){ S.push(o.l+(j===k?' ты строишь на этом шаге.':' построили на шаге '+(j+1)+'.')); if(head) S.splice(S.indexOf(head),1); }
  if(part==='why'){ const w=st.why.length?st.why:G; add(take(uniq(about.filter(s=>w.indexOf(s)>=0).concat(w)),3,430)); if(S.length<2+(head?1:0)) add(take(G,1,250)); if(o.else&&st.err.length){ S.push('Иначе выйдет типичная ошибка — '+lc(st.err[0])); used.push(st.err[0]); } }
  else if(part==='goal'){ add(take(G,2,380)); if(W.length) add(take(W,1,250)); else if(o.next&&j===k) S.push('Без этого не сделать следующий шаг'+(FX.steps[j+1]&&FX.steps[j+1].title?quote(FX.steps[j+1].title):'')+'.'); }
  else if(part==='what'){ if(j===k&&!o.l&&st.title&&st6(st.title).some(w=>st6(G.slice(0,2).join(' ')).indexOf(w)<0)) S.push('Сейчас — «'+st.title.replace(/[«»]/g,'')+'».'); add(take(uniq(about.concat(G)),2,400)); const O=objs(st); if(O.length&&!o.l&&j<=k) S.push('На чертеже '+(O.length>1?'появятся ':'появится ')+O.join(', ')+'.'); }
  else if(part==='how'){ if(rung>=3||long){ add(take(st.short,2,330)); if(st.how.length) add(take(st.how.filter(h=>!/^[A-Z][₀-₉]?\(/.test(h)),3,330)); }
    else if(rung===2){ add(take(st.short,3,430)); if(W.length||st.short!==G) add(take(W.length?W:G,1,220)); }
    else { add(take(uniq(about.concat(G)),3,430)); const O=objs(st); if(O.length) S.push('В итоге на чертеже '+(O.length>1?'появятся ':'появится ')+O.join(', ')+'.'); S.push(pickOne(TRY,o.seed)); } }
  else if(part==='chk'){ add(take(st.chk.length?st.chk:st.why,2,380)); S.push('Не сходится — напиши, что куда легло, найдём ошибку.'); }
  else if(part==='err'){ if(st.err.length) add(take(st.err,2,330)); else if(FX.mis&&FX.mis.length&&!st.chk.length) add([dot(FX.mis[0])]); if(st.err.length){ if(st.chk.length){ S.push('Поймать её легко: '+lc(st.chk[0])); used.push(st.chk[0]); } } else if(st.chk.length){ S.push('Частых ошибок именно по этому шагу у меня не записано, но проверить себя можно.'); add(take(st.chk,2,330)); } }
  else { add(take(G,2,380)); if(W.length) add(take(W,1,200)); if(j===k&&S.length<=3) S.push('Скажи, если расписать построение или проверку.'); }
  return {text:tight(S,part==='how'?0.88:0).join(' '), used}; }

/* «чему равно / сколько откладывать»: готового числа нет, есть путь к нему */
const RX_MEAS=/(измер|снима|сними|отклад|отлож|расстоян|радиус|разност|длин|угол|угл|размер|катет|гипотенуз|высот|глубин|циркул|натуральн|координат)/i;
function value(FX,k,rung,o){ const st=FX.steps[k], all=uniq(st.goal.concat(st.why,rung>=2?st.short:[],st.chk)), M=all.filter(s=>RX_MEAS.test(s)&&s.length<300), S=[], used=[];
  const dig=s=>/(мм|отлож|отклад|радиус|Δ|измер|натуральн|расстоян|сними|снима|под \d+°|гипотенуз|размер|глубин|высот)/i.test(s.title+' '+s.short.concat(s.how).join(' ')), none=!dig(st), at=none?FX.steps.find(s=>s.j>k&&dig(s)):null;
  S.push(none?'На этом шаге ничего мерить не нужно: здесь строят, а не считают.'+(at?' Размер понадобится на шаге '+(at.j+1)+'.':''):'Готовый ответ не назову — размер снимают с чертежа или считают самому.');
  take(none?st.goal:M.length?M:st.goal,2,380).forEach(s=>{ S.push(s); used.push(s); });
  if(!none) S.push(pickOne(['Сними размер со своего чертежа и напиши, что вышло, — сверю.','Посчитай и пришли число — скажу, сходится или нет.'],o.seed));
  return {text:S.join(' '), used}; }

/* ── «объясни иначе» ── */
const WAYS=['simple','life','order','trap','brief','more'];
const FIRST={again:['order','brief','simple','trap','life'], simpler:['simple','order','life','trap'], dont_get:['simple','order','trap','life'], other:['life','order','trap','simple'], example:['life','simple','order','trap'], steps:['order','simple','life','trap'],
  short:['brief','simple','life'], more:['more','order','trap','life'], noans:['order','simple','life','trap'], wrong:['trap','order','simple','life']};
const wayOrder=(kind,used)=>{ const L=uniq((FIRST[kind]||FIRST.dont_get).concat(WAYS)), u=used||[]; const fresh=L.filter(w=>u.indexOf(w)<0); return fresh.concat(L.filter(w=>u.indexOf(w)>=0)); };
/* шаг j способом way; prev — часть прошлого ответа (её содержание держим), rung — ступень «как» (не растёт) */
function again(FX,j,way,prev,rung,o){ const st=FX.steps[j], G=st.goal, W=st.why.filter(s=>G.indexOf(s)<0), S=[], used=[], put=(a)=>a.forEach(s=>{ S.push(s); used.push(s); });
  const core=prev==='why'&&st.why.length?st.why:prev==='how'&&rung>=2?st.short:prev==='chk'&&st.chk.length?st.chk:prev==='err'&&st.err.length?st.err:G, other=uniq(G.concat(st.why)).filter(s=>core.indexOf(s)<0);
  /* короткая фраза с главным */
  /* сначала то, чего студент ещё не читал: «не понял» — это про прошлый ответ */
  const seenT=(o.seen||[]).map(low).join(' | '), was=s=>seenT.indexOf(low(s).replace(/[.!?]+$/,'').slice(0,60))>=0, ok=s=>s.length<=200&&s.length>=35;
  const main=core.find(s=>ok(s)&&!was(s))||other.find(s=>ok(s)&&!was(s))||core.find(ok)||core.find(s=>s.length<=200)||core[0];
  if(way==='simple'){ if(!o.calm) S.push('Давай проще.'); put([main]); put(take(uniq(other.concat(core)).filter(s=>s!==main&&s.length<=200&&!was(s)),1,220)); S.push(F.cap(lifeOf(st,main,seenT))+'.'); }
  else if(way==='life'){ S.push(F.cap(lifeOf(st,main,seenT))+'.'); S.push('Здесь так же.'); put(take(uniq([other[0],main]),2,330)); }
  else if(way==='order'){ const A=prev!=='why'&&rung>=3&&st.how.length?st.how.filter(h=>!/^[A-Z][₀-₉]?\(/.test(h)):prev==='why'?uniq(st.why.concat(G)):rung>=2?st.short:uniq(G.concat(W)); const T=take(A,3,400), T2=tight(T,0.8); S.push('Давай по порядку.'); T2.forEach((s,i)=>{ S.push(T2.length>1?(i+1)+') '+s:s); used.push(s); }); if(st.chk.length&&T2.length<3){ S.push('В конце проверь себя: '+lc(st.chk[0])); used.push(st.chk[0]); } }
  else if(way==='trap'){ if(st.err.length){ S.push('Вот на чём тут спотыкаются: '+lc(st.err[0])); used.push(st.err[0]); } else S.push('Зайдём с другой стороны.'); put([main]); if(st.err.length&&st.chk.length){ S.push('Проверь себя: '+lc(st.chk[0])); used.push(st.chk[0]); } }
  else if(way==='brief'){ put([main]); }
  else { put(take(uniq(core.concat(other)),3,430)); if(st.chk.length){ S.push('Проверь себя: '+lc(st.chk[0])); used.push(st.chk[0]); } }
  return {text:(way==='order'?S:tight(S,0.8)).join(' '), used, way}; }

module.exports={step, value, again, wayOrder, lifeOf, CALM, WAYS, take, uniq, lc, quote, objs, pickOne};
