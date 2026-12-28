/* Реплика без предмета и короткие вопросы с прямым ответом: live/recall.js, live/plainfact.js */
'use strict';
const {test}=require('node:test'), assert=require('node:assert');
const {talk}=require('./agent-talk.test'), S=require('../lib/agent/sites'), T=require('../lib/rk3/tutor');
const RC=require('../lib/agent/ask/live/recall'), PF=require('../lib/agent/ask/live/plainfact');
const site=(id)=>S.taskOf({id,seed:1}), rk=(id,seed)=>T.taskOf({id,seed:seed||1});
const mem=(...p)=>({L:p.map(([q,a])=>({q,a:a||''}))});

test('местоимение и огрызок получают предмет прошлой реплики',()=>{
  assert.match(RC.resolve('а с фасада ее брать?',mem(['что такое разность высот'])),/разность высот брать/);
  assert.match(RC.resolve('их сколько',mem(['где точки пересечения'])),/^сколько точек пересечения$/);
  assert.match(RC.resolve('через ось?',mem(['а нормаль куда'])),/нормаль через ось/);
  assert.match(RC.resolve('а повернуть?',mem(['можно новую ось в другом месте'])),/новую ось повернуть/); });
test('согласие, «почему», свой предмет и «без неё» не переписываем',()=>{
  const m=mem(['зачем плоскость']);
  for(const q of ['ок','спасибо','понял','дальше','а почему она такая','а без нее никак?','а какая она','а высоту?','а горизонталь куда','я ее провел']) assert.equal(RC.resolve(q,m),null,q);
  assert.equal(RC.resolve('а сверху',null),null); });
test('сколько решений: по условию самой задачи',()=>{
  assert.match(PF.match('сколько решений',rk('apex',1),2).text,/^Решение одно/);
  assert.match(PF.match('сколько решений',rk('perp',1),2).text,/^Решение одно/);
  assert.match(PF.match('сколько решений',rk('fig',4),2).text,/^Два/);
  assert.match(PF.match('сколько решений',rk('fig',1),2).text,/^Решение одно/);
  assert.match(PF.match('сколько решений',site('dng2v4'),7).text,/^Два/);
  assert.match(PF.match('какое из решений брать',rk('apex',1),2).text,/решение тут одно/); });
test('ДЗ 4: посредник назван верно во всех вариантах, центр эксцентрической сферы не на пересечении осей',()=>{
  let n=0; for(let v=1;v<=30;v++){ const C=site('dng4v'+v); C.q.steps.forEach((s,k)=>{ if(!/^Линия/.test(String(s.title).replace(/<[^>]+>/g,''))) return; const r=PF.match('плоскость или сфера',C,k); assert.ok(r,v+' ш'+(k+1)); n++;
    if(/эксцентрич/.test(r.text)) assert.ok(!/пересекаются оси/.test(r.text)); }); }
  assert.ok(n>=120); });
test('не наш вопрос — молчим',()=>{
  for(const [q,C,k] of [['Rmin больше Rmax',rk('csph',1),3],['точка на очерке, нормаль куда',rk('tcone',1),2],['сколько точек брать для сечения',site('dng5v25'),2],['у меня получилось два решения',rk('apex',1),2],['что такое нормаль',rk('ttor',1),1],['Rmax провел через самую дальнюю от O″ точку',rk('csph',1),3],['сферу взял самую большую',rk('csph',1),3]]) assert.equal(PF.match(q,C,k),null,q); });
test('разговор целиком: сервер отвечает по предмету',async()=>{
  const one=async(id,step,...q)=>{ const A=await talk({id, t:id, k:step-1, turns:q.map(x=>({q:x}))}); return A[A.length-1]; };
  assert.match(await one('dng5v13',4,'где точки пересечения','их сколько'),/^Две: K₁ и K₂/);
  assert.match(await one('ttor',2,'а нормаль куда','через ось?'),/^Да, ось вращения/); });
