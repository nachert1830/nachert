/* «Верно ли …?» и «я сделал так, верно?» своими словами — второй, независимый набор: data/agent-yn3.json = [задача, шаг с 1, реплика, «да» | «нет» | «» — вердикта быть не должно].
   Плюс обрывки без утверждения: на «ещё точки» агент не говорит ни «да», ни «нет». */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-yn3.json');
const FLAGS=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x',YDB_SECRET:'exam',AGENT_MIND:'0'})),{perHour:1e6,perDay:1e6,perAll:1e6,intentSeed:7});
const off=async()=>{ throw new Error('модели нет'); };
async function said(list){ const app=club({cfg:{openSignup:true,agent:FLAGS},agentModels:{reader:off,planner:off,mk:()=>off}}), out=[]; let u=0;
  for(const [id,k,q] of list){ const who='y'+(++u); app.clock.t+=66e4; await app.yandex({id:String(4e6+u),first_name:'С'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent',task:{id,seed:1},k:k-1,mode:'ask',text:q},{as:who}), t=String(r.data.text||'');
    out.push(/^да(?![а-яё])/i.test(t)?'да':/^нет(?![а-яё])/i.test(t)?'нет':''); }
  return out; }

test('утверждения своими словами: вердикт верный', async () => {
  const got=await said(SET), bad=SET.filter((x,i)=>got[i]!==x[3]).map(x=>x.join(' · '));
  assert.deepEqual(bad,[]); });

test('обрывок без утверждения — не «да» и не «нет»', async () => {
  const list=['еще точки','еще точки?','отрезок','прямые','следующие точки'].map(q=>['dng4v13',6,q]);
  assert.deepEqual(await said(list),list.map(()=>'')); });
