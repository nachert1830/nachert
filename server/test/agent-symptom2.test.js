/* Приёмка «вышло не так» (live/symptom.js) на жалобах, которых не видел автор правил: data/agent-symptom2.json — {t — задача, k — шаг с 1, q, need — что обязано быть в ответе (или чего быть не должно)}. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const Si=require('../lib/agent/sites'), SY=require('../lib/agent/ask/live/symptom');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
test('жалобы на лист: причина и проверка, без ложных «ошибка»',async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}); let u=0; const bad=[];
  for(const x of require('./data/agent-symptom2.json')){ const who='z'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(9e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k-1, mode:'ask', text:x.q},{as:who}), a=String(r.data.text||''); if(!new RegExp(x.need,'i').test(a)) bad.push(x.t+' ш'+x.k+' '+x.q+' → '+a.slice(0,120)); }
  assert.deepEqual(bad,[]); });
test('«на плане пересекаются» — не «не пересекаются»',()=>{ const S=t=>SY.syms(SY.norm(t)); assert.ok(!S('окружности на плане пересекаются').has('noSect')); assert.ok(!S('кривая на плане касается очерка').has('notouch')); assert.ok(S('окружности не пересекаются').has('noSect')); assert.ok(S('точка вне отрезка').has('out')); });
test('ДЗ 2: точка за EF — не приговор, решений два; у пирамиды рёбра и не параллельны',()=>{ for(let n=1;n<=10;n++) assert.notEqual(SY.match('S вышла за отрезок EF',Si.taskOf({id:'dng2v'+n}),5).v,'err'); const m=SY.match('боковые рёбра получились не параллельны',Si.taskOf({id:'dng2v9'}),6); assert.ok(!m||m.v!=='err'); });
