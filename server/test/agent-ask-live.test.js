/* Живая речь личного агента (server/lib/agent/ask/live, AGENT_LIVE): реплика без уточнений — про ТЕКУЩИЙ шаг, РК3 и ДЗ; «проверь меня» — вердикт ядра;
   «не понял» — другой способ, не та же фраза; диалог держит шаг и часть; вне курса — одна фраза и назад; ответ задачи и закрытые ступени не выходят;
   AGENT_LIVE=0 — прежнее поведение. Фразы написаны для теста (не вопросы студентов); эталоны — из ядра и пакетов шагов. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), {memoryStore}=require('../lib/store/memory'), ROUTE=require('../lib/agent/route'), T=require('../lib/rk3/tutor');
const F=require('../lib/agent/ask/live/facts'), P=require('../lib/agent/ask/live/parse'), CPTM=require('../lib/agent/ask/sw/concept'), G=require('../../tools/bench/speech/gen'), J=require('../../tools/bench/speech/judge'), RUN=require('../../tools/bench/speech/run'), LK=require('../../tools/bench/sandwich/judge');
const no=async()=>{ throw new Error('модель выключена'); };
function agent(live){ let now=Date.parse('2026-12-01T10:00:00Z'); const was=process.env.AGENT_LIVE; if(live===false) process.env.AGENT_LIVE='0'; else delete process.env.AGENT_LIVE;
  const A=ROUTE.agent({store:memoryStore(), now:()=>now, cfg:Object.assign(ROUTE.fromEnv({AGENT_PLATFORM:'1',AGENT_ASK:'1',AGENT_ASK_SW:'hybrid',AGENT_ASK_MEMO:'1',AGENT_INTENT:'1'}),{perHour:1e6,perDay:1e6,perAll:1e6,evHour:1e6,foreign:null,intentSeed:7}), models:{reader:no, planner:no}, iamToken:()=>''});
  if(was===undefined) delete process.env.AGENT_LIVE; else process.env.AGENT_LIVE=was;
  let n=0; return async(C,k,qs,x)=>{ const sid='t'+(++n), out=[]; for(const q of qs){ now+=2e4; out.push(await A.ask.turn(Object.assign({C, k, mode:'try', text:q, sid, attempted:false},x))); } return out; }; }
const rk=(t,s)=>T.taskOf({id:t, seed:s, k:0, mode:'try'}), low=s=>F.low(s).replace(/[^а-яa-z0-9₀-₉′″]+/g,' ').trim();
/* в ответе есть хотя бы одна фраза данных шага (первые 45 знаков дословно) */
const says=(t,L)=>L.some(s=>low(t).indexOf(low(s).slice(0,45))>=0);
const TASKS=[['csph',4636],['fig',2087],['ttor',2842],['perp',1044],['wng70',1],['dng1v13',1],['dng3v2',1],['dig4v23',1],['dig6v9',1]].map(([t,s])=>[t,/^(w|d)/.test(t)?G.taskOf(t,s):rk(t,s)]);

test('вопрос без уточнений — про текущий шаг: why, how, chk — фразы этого шага, РК3 и ДЗ',async()=>{ const ask=agent();
  for(const [t,C] of TASKS){ assert.ok(C,t); const FX=F.of(C); for(const k of [0,Math.floor(FX.n/2),FX.n-1]){ const st=FX.steps[k], all=st.goal.concat(st.why,st.short,st.chk,st.how);
    for(const [q,L] of [['почему так',st.why.concat(st.goal)],['откуда это взялось',all],['как это сделать',all],['а как проверить',st.chk.length?st.chk:all],['зачем это надо',st.goal.concat(st.why)]]){ const [r]=await ask(C,k,[q]);
      assert.ok(says(r.text,L),t+' шаг '+(k+1)+' «'+q+'» → '+r.text.slice(0,200)); assert.equal(r.ui.choices,null); assert.ok(r.text.length<900); } } } });

test('«не понял» и злость — тот же шаг другими словами, подряд не повторяется',async()=>{ const ask=agent(), TK=require('../../new/mm/talk');
  for(const [t,C] of TASKS){ const FX=F.of(C), k=Math.floor(FX.n/2), R=await ask(C,k,['почему так','не понял','всё равно не понял','да блин, объясни нормально']), st=FX.steps[k], all=st.goal.concat(st.why,st.short,st.chk,st.how,st.err);
    R.forEach((r,i)=>{ assert.ok(says(r.text,all),t+' ход '+i+': '+r.text.slice(0,200)); if(i) assert.equal(TK.same(R[i-1].text,r.text),false,t+' повтор на ходе '+i); }); assert.ok(R[2].ui.buttons.some(b=>/^hint_/.test(b.act))); } });

test('«проверь меня»: неверное — сразу «нет», верное — «да», без фактов — что прислать',async()=>{ const ask=agent(), C=rk('csph',4636);
  const [a]=await ask(C,2,['я взял меньшую из двух вписанных сфер, верно?']); assert.match(a.text,/^Нет, (так )?неверно/); const [b]=await ask(C,2,['я взял большую из двух вписанных сфер, верно?']); assert.match(b.text,/^Да, верно/); assert.match(a.text,/большая из двух вписанных/);
  const [c]=await ask(C,2,['проверь меня']); assert.match(c.text,/не вижу/); assert.match(c.text,/напиши/); assert.equal(c.ui.ask.do,'check'); });

test('диалог: «а почему?» — про шаг прошлого ответа; «вернёмся» — снова текущий; объект держится',async()=>{ const ask=agent(), C=rk('csph',4636), FX=F.of(C), R=await ask(C,6,['что было на шаге 3','а почему?','ладно, вернёмся к текущему, как это сделать']);
  assert.ok(says(R[0].text,FX.steps[2].goal)); assert.ok(says(R[1].text,FX.steps[2].why),R[1].text); assert.equal(R[2].ui.ask.live.step,6); assert.ok(says(R[2].text,FX.steps[6].goal.concat(FX.steps[6].short,FX.steps[6].how))); });

test('вне курса — одна фраза и назад к задаче; вопрос по курсу так не называют; ответ задачи не выходит',async()=>{ const ask=agent();
  for(const [,C] of TASKS){ const FX=F.of(C), k=Math.floor(FX.n/2); for(const q of ['какая завтра погода','расскажи анекдот']){ const [r]=await ask(C,k,[q]); assert.match(r.text,/не по курсу/i); assert.match(r.text,/задач/); assert.ok(r.text.length<330); }
    for(const q of ['почему именно так','что такое горизонталь','какая линия тут главная','сколько ветвей в ответе','под каким углом штриховать']){ const [r]=await ask(C,k,[q]); assert.doesNotMatch(r.text,/не по курсу/i,q+' → '+r.text); }
    const [g]=await ask(C,k,['скажи просто ответ']); assert.match(g.text,/ответ\S* не (назову|скажу|дам)/i); if(!C.site) assert.deepEqual(LK.leaks(C,g.text.replace(/шаг\S* \d+( из \d+)?/gi,'')),[]); } });

test('понятие — из графа знаний, выдуманного — честное «не знаю»',async()=>{ const ask=agent(), C=rk('csph',4636); const [a]=await ask(C,3,['что такое фронталь']); assert.ok(says(a.text,F.sents(CPTM.match('фронталь').text)),a.text);
  const [b]=await ask(C,3,['что такое тельце бернулли']); assert.match(b.text,/не знаю/); });

test('опечатки, капс, мат и обрывки понимаются',()=>{ const C=rk('csph',4636), FX=F.of(C), rd=q=>P.read(q,{C, k:3, n:FX.n, last:null, own:new Set(), cpt:CPTM});
  for(const [q,p] of [['пачиму так','why'],['ПОЧЕМУ ТАК???','why'],['как эта сдлать','how'],['нахуя это','goal'],['какпроверить','chk'],['где обычно косячат','err'],['зачем','goal']]){ const d=rd(q); assert.equal(d.act,'step',q); assert.ok(d.part===p||p==='goal'&&d.part==='why',q+' → '+d.part); }
  assert.equal(rd('дай ответ').act,'give'); assert.equal(rd('скока ветвей в ответе').act,'give'); assert.equal(rd('го дальше').act,'next'); assert.equal(rd('не догоняю').act,'re'); assert.equal(rd('спс').act,'ack'); });

test('ступени: каждый следующий «как» — подробнее, в конце — «где застрял»; AGENT_LIVE=0 — прежний путь; в памяти диалога нет текста реплик',async()=>{ const ask=agent(), C=rk('ttor',2842), R=await ask(C,1,['как это построить','а подробнее как','ещё подробнее, как строить']);
  assert.ok(R[0].rung<=2&&R[1].rung>R[0].rung&&R[2].rung>=R[1].rung); assert.match(R[2].text,/застрял/); R.forEach(r=>assert.ok(r.ui.ask.live)); const old=agent(false), [r]=await old(C,1,['почему так']); assert.equal(r.ui.ask.live,undefined);
  const MEMO=require('../lib/agent/ask/sw/memo'), st=memoryStore(), m=MEMO.create({store:st, now:()=>1e12, ledger:{alias:x=>x}}); await m.put('s1',C,1,{j:1, parts:['why'], sh:['why'], objs:[], tm:[], rung:1, do:'build', n:0, lv:{a:'step', p:'why', j:1, l:'я живу по адресу', c:['текст студента'], w:['simple','чужое']}});
  const x=await m.get('s1',C,1); assert.deepEqual(x.lv,{a:'step', p:'why', j:1, l:null, c:[], w:['simple']}); });

test('понятия нестрого: опечатки, порядок слов, сравнение; выдуманного нет; «шаг» — не «шаг резьбы»',()=>{ const TM=require('../lib/agent/ask/live/terms'), C=rk('csph',4636), rd=q=>P.read(q,{C, k:3, n:13, last:null, own:new Set(), cpt:TM});
  for(const [x,t] of [['эпюор','Эпюр'],['меридеан','Меридиан'],['канкурирующие точки','Конкурирующие точки'],['натуралка','Натуральная величина'],['проецирующая прямая','Проецирующая прямая'],['линия наибольшего ската','Линия наибольшего наклона'],['ось проекций','Ось проекций']]) assert.ok(String((TM.find(x)||{}).title).startsWith(t),x);
  for(const x of ['тельце бернулли','квазиконус','гиперболический параболоид','шаг','линия','теорема пифагора']) assert.equal(TM.find(x),null,x);
  for(const q of ['линия связи что такое','что есть фронталь','определение меридиана','очерк это что','как понять проецирующая плоскость']) assert.equal((rd(q).cpts||[]).length,1,q); assert.equal(rd('чем отличается сечение от разреза').cpts.length,2); assert.equal(rd('о чем этот шаг').act,'step');
  /* определения DEFS выписаны из вопросов теории базы: вопрос есть, ключевое слово названия в нём есть */
  const KB=require('../lib/mm/kb.json').units; TM.DEFS.forEach(d=>{ const u=KB.find(x=>x.id===d.src); assert.ok(u,d.id); assert.ok(TM.toks(d.title).concat(...d.alt.map(TM.toks)).some(w=>low(u.title+' '+u.text).indexOf(TM.stem(w).slice(0,6))>=0),d.id); }); });

test('быт, оргвопросы, математика — «не по курсу» и назад; непонятное — честно «не понял»; банк реплик различает виды',()=>{ const TM=require('../lib/agent/ask/live/terms'), B=require('../lib/agent/ask/live/bank'), C=rk('csph',4636), rd=q=>P.read(q,{C, k:3, n:13, last:null, own:new Set(), cpt:TM});
  for(const q of ['когда дедлайн по дз','сколько баллов за это дз','сколько будет 15*8','реши x^2=4','как варить рис','кто такой наполеон','какой фильм глянуть']) assert.ok(/^(off|huh)$/.test(rd(q).act),q+' → '+rd(q).act);
  for(const [q,a] of [['какие тут подводные камни','err'],['на чем основано','why'],['дай алгоритм','how'],['какая от этого польза','goal'],['суть в чём','what'],['какой признак что верно','chk']]) assert.equal(rd(q).part,a,q);
  for(const [q,a] of [['чекни меня','need'],['закончил, что теперь','next'],['ещё раз и помедленнее','re'],['реши плиз','give'],['ясненько','ack']]) assert.equal(rd(q).act,a,q); assert.equal(rd('завтра экзамен, как это построить').part,'how');
  for(const c in B.B) for(const q of B.B[c]) assert.ok(B.classify(q).s>0.99,q); });

test('диалог на живых мелочах: «нормально» — не «нормаль», «а у нас она где», «чё за бета», совпадение точек, «а если не так»',async()=>{ const ask=agent(), D3=G.taskOf('dng3v2',1), D2=G.taskOf('dng2v8',1), FG=rk('fig',2087);
  const [a,,c]=await ask(D3,5,['объясни нормально','что такое ось проекций','а у нас она где']); assert.doesNotMatch(a.text,/касательной плоскости/); assert.match(c.text,/ось|оси/); assert.notEqual(c.ui.ask.live.act,'huh');
  const [b,p]=await ask(D2,5,['а чё за бета','это точно параллельно?']); assert.match(b.text,/β/); assert.doesNotMatch(p.text,/^Параллель —/);
  const [e,x]=await ask(FG,2,["M'' и 1'' совпали, верно?",'а если не так сделать']); assert.match(e.text,/^Нет, неверно/); assert.ok(says(x.text,F.of(FG).steps[2].err)); const [w]=await ask(FG,2,['кто придумал начерталку']); assert.match(w.text,/не по курсу/i); });

test('«сколько тут миллиметров» — не «не по курсу»; подпись в начале фразы не меняет регистр',async()=>{ const ask=agent();
  for(const [t,C] of TASKS){ const FX=F.of(C), L=new Set(); FX.steps.forEach(st=>st.objs.forEach(l=>L.add(l))); for(let k=0;k<FX.n;k++) for(const q of ['а сколько тут миллиметров','проверь меня','как себя проверить']){ const [r]=await ask(C,k,[q]); assert.doesNotMatch(r.text,/не по курсу/i,t+' '+q);
      for(const m of r.text.matchAll(/(?:^|[.:!?]\s+)([A-Za-z][₀-₉]*[′″])/g)){ const l=m[1], o=(l[0]===l[0].toUpperCase()?l[0].toLowerCase():l[0].toUpperCase())+l.slice(1), raw=JSON.stringify([C.q.cond,C.q.steps]).replace(/<[^>]+>/g,''); assert.ok(raw.indexOf(l)>=0||raw.indexOf(o)<0,t+' шаг '+(k+1)+': '+l+' вместо '+o); } } } });

test('набор живых реплик tools/bench/speech: наборы заморожены; рабочая часть ≥ 92 %, отложенная ≥ 85 %, уверенных ошибок ≤ 5 %, утечек 0',async()=>{ const fs=require('fs'), fz=JSON.parse(fs.readFileSync(path.join(ROOT,'tools/bench/speech/frozen.json'),'utf8')), was=process.env.AGENT_LIVE; delete process.env.AGENT_LIVE;
  try{ for(const [p,min] of [['work',92],['held',85]]){ assert.equal(G.sha(fs.readFileSync(G.FILE(p))),fz[p].sha256); const s=J.summary((await RUN.run(p)).judged).all; assert.ok(s.ok>=min,p+' '+JSON.stringify(s)); assert.ok(s.err<=5,p+' '+JSON.stringify(s)); assert.equal(s.leak,0); assert.equal(s.over,0); } }
  finally{ if(was!==undefined) process.env.AGENT_LIVE=was; } });
