/* РК3: «да / нет» про свойство построения — {предмет, свойство, проекция, количество}. Правда берётся из фраз шагов задачи (какая ось, какие плоскости,
   чем соединяют, что видно); нет в задаче опоры — молчим. Предмет и проекцию из живой речи даёт mean.js. judge(u, q, K) → {v, t} | null. */
'use strict';
const has=(u,...ids)=>ids.some(i=>u.subj.indexOf(i)>=0);
const all=K=>K.steps.flatMap(s=>s.L);
/* последняя по ходу фраза (ближе к текущему шагу) с этим признаком; err — только когда просят */
const find=(K,re,err)=>{ for(let j=K.steps.length-1;j>=0;j--){ const l=K.steps[j].L.find(x=>(err?x.src==='err':x.src!=='err')&&re.test(x.t)); if(l) return l; } return null; };
const not=/(^| )(не|нет|без|нельзя|мимо)( |$)/;
const out=(v,l)=>l?{v, line:l}:null;

/* ── форма сечения на названной проекции: окружность или отрезок — по тому, куда смотрит ось ── */
const CIRC=/(^| )(круг\S*|кружк\S*|кружоч\S*|окружност\S*|кольц\S*)( |$)/, SEG=/(^| )(отрез(ок|ком|ка|ки|ками|ку)|палоч\S*|прямой|прямая|прямую|прямыми|прямые|черточ\S*|полоск\S*)( |$)/;
function shape(u,q,K){ const said=q.replace(/(^| )а не( \S+){1,3}/,''), c=CIRC.test(said), s=SEG.test(said);   /* «кольцо, а не отрезок» — утверждают кольцо */ if(!u.proj||c===s||/очерк|основани|эллипс\S* или|радиус|центр|соедин/.test(q)) return null;
  if(/эллипс/.test(q)){ const l=find(K,/эллипсы видны кривыми/); return l&&s&&u.proj==='π₁'?out(false,l):null; }
  if(!(has(u,'parallel','cut','sphere','plane','cyl','cone','torus')||c||/лини\S* пересечени/.test(q))) return null;
  if(/лини\S* пересечени|(^| )лини(я|ю|и)( |$)/.test(q)){ const l=find(K,/проецируется на π₂ отрезком|двумя прямыми/); return l&&u.proj==='π₂'&&!c?out(true,l):null; }
  const two=find(K,/видны отрезками|на π₂ — отрезки|окружность видна отрезком/); if(two) return u.proj==='π₂'?out(s,two):null;
  const front=find(K,/Ось тора ⟂ π₂|окружности во фронтальных плоскостях/), l=front||find(K,/[Пп]араллел[ьи]/); if(!l||!(has(u,'parallel','cut','sphere','plane')||/параллел|сечени/.test(q))) return null;
  return out(c===(u.proj===(front?'π₂':'π₁')),l); }

/* ── нормаль: через что идёт ── */
const TARGET=[[/центр\S* (основани\S*|c( |$))/,/центр основания|через центр C/],[/вершин|через s( |$)/,/вершин/],[/(^| )(ос[ьи]|осью)( |$)/,/ос[ьи](?![а-я])|через ось/],[/радиус/,/радиус/],[/центр|через o( |$)/,/центр\S* O|через центр(?! основания)|по радиусу/]];
function normal(u,q,K){ if(!has(u,'n')||!/прохо|встрет|идет|идти|пересе|смотр|направл|через|по радиус|мимо|по оси|веду|проводим/.test(q)) return null; const t=TARGET.find(x=>x[0].test(q)); if(!t) return null;
  const about=/[Нн]ормал|(^|[^A-Za-z])n[′″]?(?![A-Za-z])/, pick=err=>{ for(let j=K.steps.length-1;j>=0;j--){ const L=K.steps[j].L; if(!L.some(x=>about.test(x.t))) continue; const l=L.find(x=>(x.src==='err')===err&&t[1].test(x.t)&&(about.test(x.t)||!err&&(x.src==='how'||x.src==='chk'))); if(l) return l; } return null; };
  const yes=pick(false), no=pick(true), flip=/(^| )(не|мимо)( |$)/.test(q); if(no&&(!yes||/вершин|основани/.test(q))) return out(flip,no); if(yes&&!no) return out(!flip,yes); return null; }

/* ── какими плоскостями режем ── */
const HPL=/[Гг]оризонтальн\S* плоскост|плоскост\S* уровня|[Пп]араллель — окружность в горизонтальной плоскости/;
function planes(u,q,K){ if(not.test(q)||!/плоскост|реж|резать|сечем/.test(q)||/проецир|сигм|посредник|касательн|перпендикуляр/.test(q)) return null; const h=/горизонтальн|уровня/.test(q), f=/фронтальн/.test(q); if(h===f) return null;
  const l=find(K,HPL); return l?out(h,l):null; }

/* ── центр сфер: общий или свой ── */
function centers(u,q,K){ if(!has(u,'sphere')||not.test(q)) return null; const one=/(^| )(один|одна|одной|общий|общим|общему|общем|общего|одинаковый|тот же)( |$)/.test(q), own=/(^| )(свой|свои|разн\S*|у каждой)( |$)/.test(q); if(one===own||!/центр|точк/.test(q)) return null;
  const c=find(K,/переменный центр|центр сферы на i₂ свой/), s=!c&&find(K,/Центр у всех сфер один|любая сфера из O/); return c?out(own,c):s?out(one,s):null; }

/* ── чем соединяют найденные точки: лекалом или по линейке ── */
function connect(u,q,K){ if(not.test(q)||!/соедин|лини|кривую|обвод|точки/.test(q)) return null; const straight=/отрезк|линейк|ломан|прямыми|прямой лини|угольником соедин/.test(q), smooth=/плавн|лекал/.test(q), arc=/дуг(ой|ами)|окружностью/.test(q); if(!straight&&!smooth&&!arc) return null;
  const L=K.steps[K.k].L, two=L.find(l=>l.src!=='err'&&/(проекци|проецир)[^.]*(двумя прямыми|два отрезка|отрезком)/.test(l.t));   /* «задаём плоскость двумя прямыми» — не о том, чем соединять точки */
  if(two&&u.proj!=='π₁'){ const best=L.find(l=>/отрезком/.test(l.t))||two; return out(straight&&!smooth&&!arc,best); }
  const l=find(K,/плавн(ой|ыми|о) крив|[Сс]оедини\S* плавно|плавной кривой/); return l?out(smooth&&!straight&&!arc,l):null; }

/* ── длину нельзя снять прямо с проекции ── */
function length(u,q,K){ if(!/длин|сторон|натуральн|отрезок/.test(q)||/высот|глубин|катет|радиус|дельта|δ/.test(q)) return null;
  const direct=/линейк|померить|померять|измерить|замерить|снять|снимаем|сним|берем|прямо|сразу|просто/.test(q)&&/проекци|план|фасад|чертеж/.test(q), tri=/треугольник/.test(q);
  if(direct===tri) return null; const l=find(K,/прямоугольн\S* треугольник|по натуральной величине|укороч/i); if(!l) return null; const flip=/(^| )(нельзя|не)( |$)/.test(q); return out(direct?flip:!flip,l); }

/* ── видна ли вся линия ── */
function visible(u,q,K){ if(!/видим|видн|штрих|пунктир|сплошн/.test(q)||/прям(ая|ую|ой) внутри|внутри|снаружи|участ/.test(q)) return null;
  const whole=/(^| )(вся|всю|вся линия|целиком|полностью|везде)( |$)|без штрих|без пунктир|все сплошн/.test(q), part=/(есть|будет|часть)\S*( \S+){0,3} (штрих|пунктир|невидим)|не вся/.test(q); if(whole===part) return null;
  const l=find(K,/[Вв]идна (только )?(та )?часть|невидим\S*[^.]{0,20}штрих/); if(!l) return null; return out(part,l); }

/* ── готовая проекция ── */
function ready(u,q,K){ const l=find(K,/проекция (линии )?уже (готова|есть)/); if(!l||!/проекци|часть|лини|фасад|план/.test(q)) return null;
  const yes=/(уже (дана|есть|готов\S*|задана))|не (надо|нужно) (ее )?(строить|искать)|строить не (надо|нужно)/.test(q), no=/(надо|нужно) (ее )?строить|строим по точкам|по точкам строить/.test(q)&&!/не (надо|нужно)/.test(q);
  if(yes===no) return null;
  /* какая проекция готова — из самой фразы (призма ⟂ π₁ → π₁); про другую правда обратная: её и надо строить */
  const at=(l.t.match(/на (π[₁₂₃])/)||[])[1]; if(u.proj&&!at) return null; return out(u.proj&&u.proj!==at?!yes:yes,l); }

/* ── перенос — по линиям связи ── */
function transfer(u,q,K){ if(not.test(q)||!/перенос|переносим|перенести|поднима|поднять|опуска|опустить/.test(q)) return null; const by=/лини\S* связи|по вертикал|вертикальн\S* лини/.test(q), wrong=/по горизонтал|горизонтальн\S* лини|циркулем|на глаз|параллельно (оси|x)/.test(q); if(by===wrong) return null;
  const l=find(K,/лини[ияю] связи|линиям связи/); return l?out(by,l):null; }

const ALL=[ready,shape,normal,planes,centers,connect,length,visible,transfer];
function judge(u,q,K){ const r=ALL.map(f=>f(u,q,K)).filter(Boolean); return r.length&&r.every(x=>x.v===r[0].v)?r[0]:null; }
/* ── прямоугольный треугольник: кто катет, кто гипотенуза. Роли заданы самим построением: проекция и Δz — катеты, отрезок — гипотенуза ── */
const ROLE_WORD=/^(это|же|тут|здесь|и|а|есть|как|раз|значит|то|получается|ведь|да|нет|не|так|является|будет|самой|самого|сама|сам|второй|вторая|первый|один|из|катет\S*|гипотенуз\S*|дельта|z|δz|разност\S*|высот|концов|проекци\S*|горизонтальная|горизонтальной|горизонтальную|отрез\S*|натуральн\S*|настоящ\S*|истинн\S*|длин\S*|величин\S*|треугольник\S*|в|на|плане|a[a-z]|верно|правильно)$/;
function role(q,K){ const leg=/(^| )катет/.test(q), hyp=/(^| )гипотенуз/.test(q); if(leg===hyp||q.split(' ').some(w=>w&&!ROLE_WORD.test(w))) return null;
  const who=[/дельта z|δz|разност\S* высот/.test(q)&&'leg', /проекци|на плане/.test(q)&&'leg', !/проекци|на плане|разност|дельта|δz/.test(q)&&/натуральн|настоящ|истинн|(^| )отрез|(^| )a[a-z]( |$)/.test(q)&&'hyp'].filter(Boolean); if(who.length!==1) return null;
  const l=find(K,/прямоугольн\S* треугольник/); if(!l) return null; const ok=(who[0]==='leg')===leg; return {v:/(^| )(не|нет)( |$)/.test(q)?!ok:ok, line:l}; }

module.exports={judge, role};
