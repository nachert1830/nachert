/* Приёмка вопросов по предмету на других задачах: [задача, шаг, реплики, слова, которые обязаны быть в ответе]. Моделей нет. */
'use strict';
process.env.TALK_NO_TEST='1';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), M=require('../lib/agent/ask/live/subject'), S=require('../lib/agent/sites'), SET=require('./data/agent-subject2.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x',YDB_SECRET:'exam',AGENT_MIND:'0'})),{perHour:1e6,perDay:1e6,perAll:1e6,intentSeed:7}), off=async()=>{ throw new Error('off'); };
test('приёмка: ответ по предмету, а не пересказ шага — не меньше 92 %',async()=>{ const app=club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}), bad=[]; let u=0;
  for(const [t,k,turns,want] of SET){ const who='sb'+(++u); app.clock.t+=66e4; await app.yandex({id:String(6e6+u),first_name:'С'},{who}); let r;
    for(const text of turns){ app.clock.t+=9e3; r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t, seed:1}, k:k-1, mode:'ask', text},{as:who}); }
    if(!new RegExp(want,'i').test(r.data.text)) bad.push(t+' ш'+k+' '+turns.join(' / ')+' → '+String(r.data.text).slice(0,90)); }
  assert.ok(bad.length<=SET.length*0.08,bad.join('\n')); });
test('карточки: id не повторяются, ответ короткий и без пустых мест, источник указан',()=>{ const ids=new Set();
  for(const c of M.CARDS){ assert.ok(!ids.has(c.id),c.id); ids.add(c.id); assert.ok(c.src,c.id); assert.ok(c.a.length>=60&&c.a.length<=420,c.id+' '+c.a.length); assert.ok(!/undefined|null|— ;|— \./.test(c.a),c.id); } });
test('ДЗ 4: «какой посредник брать» называет посредник текущей пары',()=>{ const C=S.taskOf({id:'dng4v17', seed:1}); assert.match(M.answer('какой посредник брать',C,4).text,/полусфера ∩ тор.*фронтальная/); assert.match(M.answer('какой посредник брать',C,2).text,/полусфера ∩ призма.*горизонтальная/); });
