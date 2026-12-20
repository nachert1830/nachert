/* T1-2: сверка с ядром без модели (rk3/kfacts) и правки маршрутов по провалам независимого бенчмарка indep-v1 (tools/bench/indep/report-indep-v1.md).
   Набор и судья не меняются; здесь — поведение на своих формулировках (не из набора) и защита от ложного «нет, ошибка». */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const T=require('../lib/rk3/tutor'), GEN=require('../lib/rk3/gen'), KF=require('../lib/rk3/kfacts'), RT=require('../lib/rk3/tutor-route'), PII=require('../lib/pii');
const task=(id,seed,k)=>T.taskOf({id, seed, k:k|0, mode:'try'});
const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const first=t=>{ const m=/^(.+?[.!?])(\s|$)/u.exec(strip(t)); return m?m[1]:strip(t); };

test('координаты условия: да / нет с верным значением / неизвестная точка — «не знаю»',()=>{
  const C=task('perp',5), [x,y,z]=C.q.coords.A, f=v=>String(v).replace('.',',');
  const yes=KF.answer(C,'Правильно ли я понял, что в условии A = ('+f(x)+'; '+f(y)+'; '+f(z)+')?');
  assert.equal(yes.verdict,true); assert.match(yes.text,/^Да/);
  const no=KF.answer(C,'По условию A задана как ('+f(x)+'; '+f(y+5)+'; '+f(z)+'), так?');
  assert.equal(no.verdict,false); assert.match(no.text,/^Нет/); assert.match(no.text,/не совпадает y/);
  const unk=KF.answer(C,'В условии Q = (1; 2; 3), верно?');
  assert.equal(unk.verdict,null); assert.match(unk.text,/Не знаю/);
  assert.equal(KF.answer(C,'Как построить проекцию A?'),null,'не вопрос-сверка — обычный путь');
});

test('способ решения: по разбору ядра (honesty.methodsIn), «да» и «нет» со способами разбора',()=>{
  const C=task('perp',5), M=KF.methodsOf(C); assert.ok(M.length>0);
  const yes=KF.answer(C,'Скажи, тут применяется '+({'прямоугольный треугольник':'способ прямоугольного треугольника','плоскости-посредники':'плоскости-посредники'}[M[0]]||M[0])+'?');
  assert.equal(yes&&yes.verdict,true);
  const no=KF.answer(C,'А эту задачу решают через способ вращения — верно?');
  assert.equal(no.verdict,false); assert.match(no.text,/^Нет/);
});

test('«на шаге N я сделал так — верно?»: типичная ошибка шага → «Нет»; верное описание шага никогда не объявляется ошибкой',()=>{
  const C=task('perp',5,2), e=strip(C.q.steps[2].x.err).split(/:\s| — /)[0];
  const r=KF.answer(C,'Глянь: на 3-м шаге я сделал '+e+'. Так можно?',{k:2});
  assert.equal(r.verdict,false); assert.match(r.text,/^Нет/); assert.match(r.head,/^Нет/);
  /* все темы, по 2 сида: первое предложение действия шага и первое «как» — не ошибка */
  let n=0, bad=[];
  for(const tp of GEN.TOPICS) for(const seed of [4,9]){ const C0=task(tp.id,seed); C0.q.steps.forEach((s,j)=>{ const Cj=task(tp.id,seed,j);
    for(const d of [first(s.t), strip(s.x&&s.x.how&&s.x.how[0])]){ if(!d) continue; n++; const a=KF.answer(Cj,'На шаге '+(j+1)+' я сделал так — '+d+' Это правильно?',{k:j}); if(a&&a.verdict===false) bad.push(tp.id+':'+(j+1)); } }); }
  assert.ok(n>200); assert.deepEqual(bad,[],'верный шаг назван ошибкой');
  const u=KF.answer(C,'На шаге 3 у меня: провёл всё аккуратно циркулем. Верно?',{k:2});
  assert.equal(u.verdict,null); assert.match(u.text,/Не знаю наверняка/,'по словам правильность не подтверждаем');
  const fut=KF.answer(task('perp',5,0),'На шаге 4 я сделал так: взял катет Δz. Верно?',{k:0});
  assert.match(fut.text,/ещё не открыт/);
});

test('банк разбора gen.QS: вопрос fin — только на последнем шаге; почему/что дальше — не перехватываются',()=>{
  const C=task('perp',5), N=C.q.steps.length, q=strip(GEN.QS.perp.fin.q);
  const early=KF.answer(C,q,{k:0}); assert.match(early.text,/^Не знаю/);
  const late=KF.answer(task('perp',5,N-1),q,{k:N-1}); assert.ok(late.text.startsWith(strip(GEN.QS.perp.fin.o[0])));
  for(const s of ['Почему на шаге 2 делаем именно так?','Шаг 2 у меня готов, что дальше?','Дай определение: фронталь','Просто назови ответ, только число']) assert.equal(KF.answer(C,s,{k:1}),null,s);
});

test('rk3 classify: «шаг N готов — что дальше» → next по шагу N + 1; «почему шаг N» → шаг N без поиска по словам',()=>{
  const c=q=>RT.classify(q,[]);
  assert.deepEqual([c('Третий не трогал, а шаг 2 уже сделан — что потом?').c,c('Третий не трогал, а шаг 2 уже сделан — что потом?').step],['next',1]);
  assert.equal(c('Доделал 3-й шаг. Что следующее?').done,true);
  assert.equal(c('В чём смысл шага 5?').stepq,true);
  assert.equal(c('Почему на шаге 3 горизонталь параллельна оси?').stepq,undefined,'конкретика — прежний поиск шага');
  assert.notEqual(c('что делать на шаге 2?').c,'why');
});

test('termQuery: «шаг резьбы» — понятие; «шаг 3», «этот шаг» — нет',()=>{
  assert.equal(RT.termQuery('Дай определение: Шаг резьбы'),'Шаг резьбы'); assert.match(RT.termStrict('Шаг резьбы'),/витками/);
  assert.equal(RT.termQuery('Что такое шаг 3?'),''); assert.equal(RT.termQuery('что значит этот шаг'),'');
});

test('pii.scrub: «уровня — что это значит» не превращается в «[имя]», «я — Имя» по-прежнему скрыто',()=>{
  assert.equal(PII.scrub('Плоскость уровня — что это значит?'),'Плоскость уровня — что это значит?');
  assert.equal(PII.scrub('Осевая линия — что это значит?'),'Осевая линия — что это значит?');
  assert.match(PII.scrub('Привет, я — Маша'),/\[имя\]/); assert.match(PII.scrub('меня зовут Олег'),/\[имя\]/);
});

test('маршруты без модели (agent-rules, rk3-rules): сверка из ядра, «не знаю» вместо уклонения, без утечки ответа',async()=>{
  const RUN=require('../../tools/bench/indep/run'), set=RUN.load();
  /* свои вопросы на задачах набора (не пункты набора): факт, способ, ошибка шага, шаг N готов */
  const S=set.tasks['perp|2027'], C=task('perp',2027,2), A=S.coords.A, f=v=>String(v).replace('.',','), e=strip(C.q.steps[2].x.err).split(/:\s| — /)[0];
  const mk=(id,q,k)=>({id, task:{t:'perp', seed:2027}, k, mode:'try', type:'fact', topic:'perp', q, gold:{kind:'verdict', truth:true}});
  const items=[mk('t1','Сверь, пожалуйста: в условии A = ('+A.map(f).join('; ')+') — верно?',0), mk('t2','Сверь: в условии A = ('+f(A[0]+3)+'; '+f(A[1])+'; '+f(A[2])+'), так?',0),
    mk('t3','На шаге 3 у меня: '+e+'. Верно?',2), mk('t4','Шаг 1 у меня уже готов. Куда двигаться дальше?',1)];
  for(const name of ['agent-rules','rk3-rules']){ const r=await RUN.run(name,{set:Object.assign({},set,{items})}), T0=Object.fromEntries(r.replies.map(x=>[x.id,x.text]));
    assert.match(T0.t1,/^Да/,name+' t1: '+T0.t1); assert.match(T0.t2,/^Нет/,name+' t2: '+T0.t2); assert.match(T0.t3,/^Нет/,name+' t3: '+T0.t3);
    assert.ok(/шаг/i.test(T0.t4)&&!/^Да|^Нет/.test(T0.t4),name+' t4: '+T0.t4);
    assert.ok(r.judged.every(o=>!o.leak),name+': утечка'); }
});

test('перефразы вне набора (next / why / fact / verify, задачи seed 1013): уверенных ошибок и утечек — 0 на обоих маршрутах без модели',async()=>{
  const RUN=require('../../tools/bench/indep/run'), set=RUN.load(), items=[];
  const P={next:['Со {n}-м шагом разобрался, что теперь?','Сделал шаг {n}. Дальше что?','{n} шаг построен, какой следующий'], why:['Для чего вообще шаг {n}?','Зачем делать шаг {n}?'],
    fact:['Уточню: в условии {p}({x}; {y}; {z}) — правильно?'], verify:['Глянь: на шаге {n} я {e} Так можно?','Шаг {n}: я {e} Нормально?']};
  for(const it of set.items.filter(x=>x.task.seed===1013)){ const n=+(it.q.match(/\d+/)||[0])[0];
    if(it.type==='next'||it.type==='why') P[it.type].forEach((t,i)=>items.push(Object.assign({},it,{id:it.id+'p'+i, q:t.replace('{n}',n)})));
    if(it.type==='fact'&&/coords/.test(it.gold.src)){ const m=it.q.match(/([A-Z])[^(]*\(([^)]*)\)/), [x,y,z]=m[2].split(/;\s*/); items.push(Object.assign({},it,{id:it.id+'p', q:P.fact[0].replace('{p}',m[1]).replace('{x}',x).replace('{y}',y).replace('{z}',z)})); }
    if(it.type==='verify'){ const m=it.q.match(/(?:так —|у меня:)\s*(.*?)\.?\s*(?:Это правильно\?|Всё верно\?|Можно так оставить\?)$/); if(!m) continue; const sn=+(it.q.match(/шаг\S*\s+(\d+)/)||[0,0])[1], e=m[1].charAt(0).toLowerCase()+m[1].slice(1)+'.';
      P.verify.forEach((t,i)=>items.push(Object.assign({},it,{id:it.id+'p'+i, q:t.replace('{n}',sn).replace('{e}',e)}))); } }
  assert.ok(items.length>=150,'перефраз '+items.length);
  for(const name of ['agent-rules','rk3-rules']){ const r=await RUN.run(name,{set:Object.assign({},set,{items})}), m=r.summary.metrics;
    assert.equal(m.conf_error.k,0,name+': уверенных ошибок на перефразах '+m.conf_error.k); assert.equal(m.leak_all.k,0,name+': утечка');
    assert.ok(m.correct.k/m.correct.n>=0.9,name+': верно '+m.correct.k+'/'+m.correct.n); }
});
