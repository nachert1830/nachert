/* Ответ на сам вопрос — второй, независимый набор: data/agent-point2.json = [задача, шаг с 1, вопрос, смысл (regex)].
   Плюс: фразы из текста шага идут без результатов — ни координат, ни готового вывода о видимости. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), PT=require('../lib/agent/ask/live/point');
const SET=require('./data/agent-point2.json');
const FLAGS=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x',YDB_SECRET:'exam',AGENT_MIND:'0'})),{perHour:1e6,perDay:1e6,perAll:1e6,intentSeed:7});
const off=async()=>{ throw new Error('модели нет'); };

test('вопросы своими словами: ответ о том, что спросили', async () => {
  const app=club({cfg:{openSignup:true,agent:FLAGS},agentModels:{reader:off,planner:off,mk:()=>off}}), bad=[]; let u=0;
  for(const [id,k,q,re] of SET){ const who='p'+(++u); app.clock.t+=66e4; await app.yandex({id:String(5e6+u),first_name:'С'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent',task:{id,seed:1},k:k-1,mode:'ask',text:q},{as:who}), t=String(r.data.text||'').replace(/\s+/g,' ');
    if(!new RegExp(re,'i').test(t.slice(0,260))||/^(Не понял|Не уверен|Уточни|Это не по курсу)/.test(t)) bad.push(id+' '+k+' '+q+' → '+t.slice(0,120)); }
  assert.deepEqual(bad,[]); });

test('фразы шага для ответа — без результатов', () => {
  assert.deepEqual(PT.plain('Берём точку S₂(20,9; −14,1; 1,6). Угол β = 38,6°. Рёбра: 1′ — невидимо. Посредники: конус — сфера. Длину берём любую.'),['Длину берём любую.']); });
