/* Приёмка опроса на других вариантах: [задача, шаг, реплики, что обязано быть в последнем ответе]. Ответы студента — живым языком. Моделей нет. */
'use strict';
process.env.TALK_NO_TEST='1';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), Q=require('../lib/agent/ask/live/quiz'), S=require('../lib/agent/sites'), SET=require('./data/agent-quiz2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x',YDB_SECRET:'exam',AGENT_MIND:'0'})),{perHour:1e6,perDay:1e6,perAll:1e6,intentSeed:7}), off=async()=>{ throw new Error('off'); };
test('приёмка: ответ студента живым языком понят и оценён верно',async()=>{ const app=club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}), bad=[]; let u=0;
  for(const [t,k,turns,want] of SET){ const who='z'+(++u); app.clock.t+=66e4; await app.yandex({id:String(5e6+u),first_name:'С'},{who}); let r;
    for(const text of turns){ app.clock.t+=9e3; r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t, seed:1}, k:k-1, mode:'ask', text},{as:who}); }
    if(!new RegExp(want,'i').test(r.data.text)) bad.push(t+' ш'+k+' '+turns.join(' / ')+' → '+String(r.data.text).slice(0,90)); }
  assert.deepEqual(bad,[]); });
const Y=['погоняй меня','можешь меня поспрашивать?','давай ты меня поспрашиваешь','потренируй меня','давай тест','давай-ка тестик','проверь, понял ли я шаг','проверь понимаю ли я этот шаг','хочу проверить себя','задай задачку','спроси у меня что-нибудь','ну спроси меня чонить','устрой экзамен','поэкзаменуй меня','погоняешь меня по шагу?','а можешь погонять по этому шагу','давай опрос','хочу чтобы ты меня опросил','задай каверзный вопрос','позадавай вопросы','можно меня поспрашивать','поспрошай меня','проведи опрос','сделай мне тест','квиз','викторина','давай поиграем в вопросы','вопросы по шагу давай','задай парочку вопросов','проверь как я понял тему','погоняй по теории'];
const N=['проверь, правильно ли я понял: высота перпендикулярна','проверь меня','у меня вопрос','можно вопрос?','хочу спросить про фронталь','не гоняй меня','хватит меня спрашивать','что спросят на защите?','какие вопросы задают на защите','преподаватель спросил почему так','задай направление прямой','как задать плоскость','спроси у преподавателя','тест скоро?','когда экзамен','меня на экзамене спросят это?','проверь знаки','задача на проверку длины как решается','дай ответ на вопрос','тренировка есть?','что будет на зачёте','как меня будут опрашивать на защите','не хочу опрос','где тест','я не хочу чтобы ты меня спрашивал','ещё раз объясни вопрос','проверь знаю ли я где ось? ось снизу'];
test('просьбу об опросе узнаёт, прочее опросом не считает',()=>{ const C=S.taskOf({id:'dng1v9', seed:1}), z=Q.create({}); let u=0;
  const on=t=>!!z.turn({C, k:1, sid:'s'+(++u), text:t, mode:'try'}); assert.deepEqual(Y.filter(t=>!on(t)),[]); assert.deepEqual(N.filter(on),[]); });
test('«точно нет», «нет, верно», «не совсем»: «нет» не слышится как «да», двусмысленное не судим',()=>{ const C=S.taskOf({id:'dng1v9', seed:1}); let n=0;
  for(let k=0;k<C.q.steps.length;k++) for(const c of Q.list(C,k)) if(c.choice&&c.yn) for(const truth of [true,false]){ const a=Q.ask(c,1,truth); n++;
    for(const t of ['точно нет','конечно нет','ложь','-']) assert.equal(Q.judge(a,t,C,k),!truth,a.q+' '+t); for(const t of ['это правда','+','ну да']) assert.equal(Q.judge(a,t,C,k),truth,a.q+' '+t);
    for(const t of ['нет, верно','не совсем','да нет','не уверен']) assert.equal(Q.judge(a,t,C,k),null,a.q+' '+t); }
  assert.ok(n>20); });
