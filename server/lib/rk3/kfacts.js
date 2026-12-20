/* Сверка с ядром без модели (T1, независимый бенчмарк tools/bench/indep): вопросы-факты и «проверь меня» — из данных задачи (rk3/gen), а не общим планом.
   Общий модуль для /api/agent/ask (ask/index.js turn0, флаг AGENT_KFACTS, по умолчанию вкл.) и /api/rk3/ask (tutor.js, под RK3_GUARD).
     coord  — «по условию A = (x; y; z), так?»: сверка с q.coords (условие видно всегда) → «Да» / «Нет: по условию …»; нет такой точки — «не знаю»;
     method — «здесь используется способ вращения?»: способы разбора (tutor/honesty.methodsIn по текстам шагов — тот же разбор, что у судьи честности);
     verify — «на шаге N я сделал так — … верно?»: описание сверяется с типичной ошибкой шага (x.err) открытых шагов ≤ k → «Нет — это типичная ошибка»;
              совпадения нет — честное «не знаю наверняка» и кнопка «Сверить» (по словам правильность шага не подтверждаем никогда);
     bank   — вопрос из банка разбора (gen.QS: pre / why / fin) — ответ и пояснение банка; только когда студент дошёл до шага вопроса (fin — последний шаг).
   answer(C, q, {k, mode}) → {kind, text, verdict, head?} | null (head — короткий вердикт без пояснения: на случай, если пояснение режет страж) (null — вопрос не этого вида, дальше обычный путь). Стражи (ladder.guard / guardLocal) — у вызывающего. */
'use strict';
const H=require('../tutor/honesty');
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const stems=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9₀-₉′″α-ω]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6));
const uniq=a=>[...new Set(a)];
const flat=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉′″α-ω]+/g,' ').trim();
const num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
const fmt=v=>String(Math.round(v*10)/10).replace('.',',');
const V=(x,q)=>typeof x==='function'?x(q):x;
const first=t=>{ const s=strip(t), m=/^(.+?[.!?])(\s|$)/u.exec(s); return m?m[1]:s; };

/* «так? / верно? / правильно? / да?» — вопрос-сверка, а не просьба объяснить */
const ASKYN=/(верно\s+ли|правильно\s+ли|так\s+ли|так\s*\?|верно\s*\?|правильно\s*\?|да\s*\?|сверь|провер\S*|совпадает|можно\s+(так\s+)?оставить|так\s+можно|можно\s+так|нормально\s*\?|норм\s*\?|годится|пойд[её]т\s*\?|сойд[её]т|ошибк\S*\s*\?|что\s+не\s+так|где\s+ошибк)/i;

/* ── coord ── */
const NUMS='([−-]?\\d+(?:[.,]\\d+)?)', SEP='\\s*[;,]\\s*';
const RX_PT=new RegExp('(?<![A-Za-zА-Яа-я])([A-Z])(?![A-Za-z′″])[^(\\d]{0,40}\\(\\s*'+NUMS+SEP+NUMS+SEP+NUMS+'\\s*\\)');
function coord(C,q){ const m=RX_PT.exec(q); if(!m||!ASKYN.test(q)) return null;
  if(!/услови|задан|координат|дано|исходн/i.test(q)) return null;
  const p=m[1], v=[m[2],m[3],m[4]].map(num), co=C.q.coords||{}, pts=Object.keys(co).filter(x=>/^[A-Z]$/.test(x));
  if(!co[p]){ return {kind:'coord', verdict:null, text:'Не знаю такой точки в условии этой задачи: точки '+p+' среди заданных нет'+(pts.length?' — заданы '+pts.map(x=>x+'('+co[x].map(fmt).join('; ')+')').join(', ')+'.':'.')+' Проверь обозначение по карточке задачи.'}; }
  const c=co[p], ax=['x','y','z'], bad=ax.filter((a,i)=>Math.abs(c[i]-v[i])>0.05), cs=p+'('+c.map(fmt).join('; ')+')';
  /* head — без чисел: координата условия может совпасть с числом ответа, и страж ответа вырежет фразу целиком */
  if(!bad.length) return {kind:'coord', verdict:true, text:'Да, по условию '+cs+'.', head:'Да, координаты '+p+' совпадают с условием.'};
  return {kind:'coord', verdict:false, text:'Нет: по условию '+cs+' — не совпадает '+bad.join(', ')+'. Сверь с карточкой задачи.', head:'Нет: у '+p+' в условии другая координата '+bad.join(', ')+'. Сверь с карточкой задачи.'}; }

/* ── method ── */
const MSAY={'замена плоскостей':'замена плоскостей проекций','вращение':'способ вращения','сферы-посредники':'сферы-посредники','плоскости-посредники':'плоскости-посредники',
  'параллели':'построение по параллелям','прямоугольный треугольник':'способ прямоугольного треугольника','образующие':'построение по образующим'};
const RX_USE=/использу|применя|решает\S*\s+(через|с\s+помощью|способом|методом)|нуж(ен|на|но)\s+(способ|метод|при[её]м)|(способ|метод)\S*\s*«|через\s+«?(способ|метод|замен|вращени|сфер\S*[- ]посредн|плоскост\S*[- ]посредн|построени|прямоугольн)/i;
function methodsOf(C){ return H.methodsIn(C.q.steps.map(s=>{ const x=s.x||{}; return [s.t].concat(x.how||[],[x.goal]).map(strip).join(' '); }).join(' ')); }
function method(C,q){ if(RX_STEP.test(q)||RX_SELF.test(' '+q)) return null; if(!ASKYN.test(q)&&!/\?\s*$/.test(q)) return null; if(!RX_USE.test(q)) return null;
  const asked=H.methodsIn(q); if(!asked.length) return null;
  const M=methodsOf(C), yes=asked.filter(m=>M.indexOf(m)>=0), no=asked.filter(m=>M.indexOf(m)<0), say=m=>'«'+(MSAY[m]||m)+'»';
  if(!no.length) return {kind:'method', verdict:true, text:'Да, в разборе этой задачи есть '+yes.map(say).join(' и ')+'.'};
  return {kind:'method', verdict:false, text:'Нет, '+no.map(say).join(' и ')+' в разборе этой задачи не используется'+(M.length?': решают через '+M.map(say).join(', ')+'.':'.')}; }

/* ── verify: описание действия студента против типичной ошибки шага ── */
const RX_STEP=/шаг\S*\s+(\d{1,2})|(\d{1,2})\s*-?\s*(?:й|ом|м)?\s+шаг/i;
const RX_SELF=/(^|[\s,:;])(я|студент\S*|у\s+меня)\s/i;
const CUE=/проверь\s+меня\s*:?|сверь\s*:?|(на\s+)?шаг\S*\s+\d{1,2}|\d{1,2}\s*-?\s*(й|ом|м)?\s+шаг\S*|(я|студент\S*)\s+(сделал\S*|решил\S*|провёл|провел|построил\S*|отложил\S*|взял\S*|нашёл|нашел)(\s+так)?|у\s+меня\s*:?|(это|вс[её])\s+(правильно|верно)|можно\s+(ли\s+)?так\s+оставить|правильно\s+ли|верно\s+ли|что\s+не\s+так|где\s+ошибк\S*|ошибк\S*\s*\?|правильно|верно|так\s+можно/gi;
const STOP=new Set(['такой','такое','этот','потом','просто','тогда','сразу','здесь','можно','меня','своём','своем','глянь','посмот','смотри','скажи','подска','пожалу']);
/* слова сверки («проверь, где я ошибся») — не описание действия: без описания вопрос не наш (дальше — просьба попытки, как в S3) */
function desc(q){ return uniq(stems(String(q).replace(CUE,' '))).filter(w=>!STOP.has(w)&&!/^(ошиб|провер|правил|верн|сверь|сделал|решил|получ|норм|годит|пойдет|сойдет)/.test(w)); }
const cov=(D,field)=>{ const F=new Set(stems(field)); return D.length?D.filter(w=>F.has(w)).length/D.length:0; };
const RX_WHY=/почему|зачем|в\s+ч[её]м\s+смысл|обоснован|объясни/i;
function verify(C,q,k){ if(RX_WHY.test(q)) return null; const self=RX_SELF.test(' '+q), sm=RX_STEP.exec(q);
  if(!(self||sm)||!ASKYN.test(q)) return null;
  const N=C.q.steps.length, D=desc(q), dq=flat(String(q).replace(CUE,' '));
  if(D.length<2&&!(D.length&&dq.length>=12)) return null;
  const want=sm?(+(sm[1]||sm[2]))-1:null;
  /* только открытые студенту шаги ≤ k: названный шаг первым */
  const cand=[]; if(want!=null&&want>=0&&want<N&&want<=k) cand.push(want); for(let j=Math.min(k,N-1);j>=0;j--) if(cand.indexOf(j)<0) cand.push(j);
  let best=null;
  for(const j of cand){ const x=C.q.steps[j].x||{}; if(!x.err) continue; const e=strip(x.err), fe=flat(e);
    const sc=Math.max(cov(D,e),dq.length>=12&&fe.includes(dq)?1:0), ok=cov(D,[C.q.steps[j].t].concat(x.how||[],[x.goal]).map(strip).join(' '));
    if(sc>=0.75&&sc>=ok+0.15&&(!best||sc>best.sc||sc===best.sc&&j===want)) best={j, sc, e}; }
  /* head — вердикт без текста ошибки: если пояснение задевает закрытое (подписи текущего шага в «решаю сам»), вызывающий отдаёт только его */
  if(best){ const head='Нет — так нельзя: это типичная ошибка шага '+(best.j+1)+'. Сверь построение с целью шага или возьми подсказку.';
    return {kind:'verify', verdict:false, step:best.j, head, text:'Нет — так нельзя: это типичная ошибка шага '+(best.j+1)+'. '+best.e+(/[.!?]$/.test(best.e)?'':'.')}; }
  if(want!=null&&want>k) return {kind:'verify', verdict:null, text:'Не знаю: шаг '+(want+1)+' у тебя ещё не открыт — сначала разберём шаг '+(k+1)+'. Сверь свой чертёж кнопкой «Сверить».'};
  if(!sm&&!/(я|у\s+меня)\s/i.test(q)) return null;   /* «студент сделал …» без совпадения с ошибкой — не наш вопрос, дальше обычный путь */
  return {kind:'verify', verdict:null, text:'Не знаю наверняка: по описанию не могу сверить с разбором шага '+((want!=null&&want<=k?want:Math.max(0,k))+1)+'. Сверь чертёж кнопкой «Сверить» — она покажет, где расходится, — или опиши, какие линии провёл и через какие точки.'}; }

/* ── bank: вопросы разбора gen.QS ── */
function bank(C,q,k){ let GEN; try{ GEN=require('./gen'); }catch(e){ return null; }
  const Q=GEN.QS&&GEN.QS[C.id]; if(!Q) return null; const N=C.q.steps.length, D=uniq(stems(q)); if(D.length<3) return null;
  let best=null;
  for(const key of Object.keys(Q)){ const z=Q[key]; let bq; try{ bq=strip(V(z.q,C.q)); }catch(e){ continue; } const B=uniq(stems(bq)); if(B.length<3) continue;
    const inter=B.filter(w=>D.indexOf(w)>=0).length, j=inter/new Set(B.concat(D)).size;
    if(j>=0.7&&(!best||j>best.j)) best={key, z, j}; }
  if(!best) return null;
  /* шаг вопроса: pre — с начала; why — z.k(q) (или 0); fin — последний; студент должен до него дойти */
  const at=best.key==='fin'?N-1:best.key==='why'?(typeof best.z.k==='function'?best.z.k(C.q):0):0;
  if(k<at) return {kind:'bank', verdict:null, text:'Не знаю, стоит ли отвечать сейчас: этот вопрос — к шагу '+(at+1)+', ты на шаге '+(k+1)+'. Дойди до него — разберём.'};
  let o, e; try{ o=(V(best.z.o,C.q)||[]).map(strip); e=strip(V(best.z.e,C.q)); }catch(x){ return null; }
  if(!o[0]) return null;
  return {kind:'bank', verdict:null, text:o[0]+(/[.!?]$/.test(o[0])?'':'.')+(e?' '+e:'')}; }

function answer(C,q,o){ o=o||{}; if(!C||!C.q||!Array.isArray(C.q.steps)||!C.q.steps.length) return null; const s=strip(q).slice(0,600); if(s.length<6) return null;
  const k=Math.max(0,Math.min(C.q.steps.length-1,o.k|0));
  try{ return coord(C,s)||method(C,s)||bank(C,s,k)||verify(C,s,k); }catch(e){ return null; } }
module.exports={answer, coord, method, verify, bank, methodsOf};
