/* Приёмка рассказов о своих действиях: data/agent-retell2.json — [задача, шаг с 1, реплика, T верно | F ошибка | L одним словом не ответить].
   Главное — ни одного ложного «да» и «нет»; доля верных ответов не ниже достигнутой. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,q){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='w'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); return String(r.data.text||''); }
const yes=a=>/^(?:Да|Всё верно)(?![а-яё])/.test(a), no=a=>/^(?:Нет|Ошибка|Нельзя)(?![а-яё])/.test(a);

test('рассказы своими словами: ложных «да» и «нет» нет, верных не меньше достигнутого', async()=>{
  let ok=0, n=0;
  for(const [t,k,q,w] of require('./data/agent-retell2.json')){ const a=await ask(t,k,q);
    if(w!=='F') assert.ok(!no(a),'ложное «нет»: '+t+' ш'+k+' '+q+' → '+a); if(w!=='T') assert.ok(!yes(a)||w==='L','ложное «да»: '+t+' ш'+k+' '+q+' → '+a);
    if(w!=='L'){ n++; if(w==='T'?yes(a):no(a)) ok++; } }
  assert.ok(ok>=n-22,ok+' из '+n); });

test('снаружи тела прямая видна не везде — «верно» не говорим', async()=>{
  for(const q of ['до K1 и после K2 обвел сплошной, верно?','после K2 провел сплошной, верно?']) assert.ok(!yes(await ask('dng5v5',6,q)),q); });
