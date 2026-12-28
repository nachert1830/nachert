/* «Я сделал так, верно?»: агент не говорит «да» на неверное построение и отвечает на каждом шаге каждого варианта ДЗ 1–5. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
/* боевые флаги; моделей нет */
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const NO=[['2',5,2,'провел n′ перпендикулярно f′, верно?'],['2',5,2,'n″ перпендикулярна h″, правильно?'],['2',5,2,'провел n штрих под прямым углом к f штрих верно?'],['2',5,2,'на плане n перпендикулярно фронтали, верно?'],['2',5,4,'плоскость бета провел перпендикулярно альфа, верно?'],
  ['4',26,1,'сферу взял не из точки пересечения осей, верно?'],['4',17,3,'всю линию сделал сплошной, верно?'],['4',3,1,'взял горизонтальную плоскость для тора и полуцилиндра, верно?'],['5',2,4,'K взял на пересечении AB с окружностью основания, верно?'],['5',2,10,'n″ провел перпендикулярно S″T″, верно?'],['5',24,5,'t₁′ провел вдоль радиуса O′K₂′, верно?']];
const YES=[['2',5,2,'провел n′ перпендикулярно h′, верно?'],['2',5,2,'n″ сделал перпендикулярно f″, верно?'],['2',5,3,'80 мм отложил на гипотенузе, верно?'],['5',2,7,'t′ провел перпендикулярно S′T′, верно?'],['5',11,4,'участок K₁K₂ сделал штрихом, верно?'],['4',3,3,'соединил все точки лекалом плавно, верно?']];
let app=null, u=0;
async function ask(d,n,k,text){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='s'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:'dng'+d+'v'+n,seed:4211}, k, mode:'try', text},{as:who}); assert.equal(r.status,200,'ДЗ '+d+' в.'+n+' шаг '+(k+1)+' «'+text+'» → '+r.status); return String(r.data.text||''); }
test('На неверное построение «да» не говорит',async()=>{ for(const [d,n,k,q] of NO){ const a=await ask(d,n,k,q); assert.ok(!/^Да/.test(a),q+' → '+a.slice(0,120)); } });
test('На верное построение отвечает «да»',async()=>{ for(const [d,n,k,q] of YES){ const a=await ask(d,n,k,q); assert.match(a,/^Да, верно/,q+' → '+a.slice(0,120)); } });
test('Куб, шаг 9: агент отвечает, а не «Нет такого шага»',async()=>{ for(let n=21;n<=30;n++) assert.ok((await ask('2',n,8,'что тут делать')).length>20,'в.'+n); });
