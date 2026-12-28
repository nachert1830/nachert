'use strict';
/* Вопросы о ходе работы — приёмка: другие слова, другие задачи, похожие вопросы о чертеже не перехватываем. 0 ₽. */
const test=require('node:test'), assert=require('node:assert/strict');
const CO=require('../lib/agent/ask/live/coach'), S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), D=require('./data/agent-coachask2.json');
const taskOf=t=>S.isSite(t)?S.taskOf({id:t}):TU.taskOf({id:t,seed:1});
const ask=(t,k,qs)=>{ const C=taskOf(t); let last=null, r=null; for(const q of qs){ r=CO.match(q,C,k-1,{last}); last=r&&r.kind; } return r; };

test('вопросы о ходе работы узнаны, вопросы о чертеже не перехвачены', ()=>{ const bad=[];
  for(const [t,k,qs,want] of D){ const r=ask(t,k,qs), kind=r&&r.kind.replace('2',''); if(want[0]==='!'?kind===want.slice(1):kind!==want) bad.push(t+' ш'+k+' «'+qs.join(' / ')+'» → '+kind+', надо '+want); }
  assert.deepEqual(bad,[]); });

test('«проще» не теряет штрихи: без них правило о прямом угле становится неправдой', ()=>{
  const r=ask('dng2v2',3,['объясни проще']); assert.match(r.text,/n′ под прямым углом к h′/); assert.match(r.text,/n″ под прямым углом к f″/); });

test('просьба отдать готовое — не вопрос о шаге', ()=>{
  for(const q of ['скажи сразу что получится','дай готовый результат','скинь итоговый результат']) assert.equal(ask('tsph',3,[q]),null,q); });

test('экзамен по другому предмету — не вопрос о задаче', ()=>{
  for(const q of ['экзамен по физике будет сложный?','что спросят на экзамене по матану','а на зачете по истории такое бывает']) assert.equal(ask('perp',2,[q]),null,q); });
