/* Мармелад видит шаг, на котором студент: «почему так?», «чему равен радиус» — опора из пакета сервера, а не из браузера (lib/mm/index.js → stepOf). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const MM=require('../lib/mm'), PK=require('../lib/tutor/pack');
const PX='https://api.proxyapi.ru/v1/chat/completions';
function stub(reply){ const calls=[]; return {calls,net:async(url,o)=>{ if(url!==PX) return null; const b=JSON.parse(o.body); calls.push(b);
  const r=typeof reply==='function'?reply(b):reply; return {status:200,json:{choices:[{message:{content:JSON.stringify(r)}}],usage:{prompt_tokens:1500,completion_tokens:120}}}; }}; }
const ON=MM.fromEnv({PROXYAPI_KEY:'test-key',FOREIGN_AI:'on'});
const pg=o=>MM.pageOf(Object.assign({objects:[]},o));
/* вопросы студентов этой недели, на которые чат отвечал «не знаю» */
const REAL=['Почему так?','чему равен радиус','как проводится TO\'?','как мы находим радиус этих окружностей','как получились треугольники','Мы его используем?','Окружности произвольные?','какой радиус брать'];

test('шаг: из страницы, из адреса старой вкладки; незнакомое — null',()=>{
  assert.equal(MM.stepOf(pg({dz:'ng4',v:9,g:2,step:2}),'').ref,'ng4:9:2');
  assert.equal(MM.stepOf(pg({tid:'68',g:12}),'').ref,'wb-ng:68:12');
  assert.equal(MM.stepOf(pg({tid:'ig7',g:1}),'').ref,'wb-ig:7:1');
  assert.equal(MM.stepOf(null,'ng4:9:2').ref,'ng4:9:2');
  assert.equal(MM.stepOf(null,'task:68:2'),null,'у задачи несколько частей: номер шага части неоднозначен — не гадаем');
  for(const [p,w] of [[null,'#/ng/hw'],[pg({dz:'ng4',v:9}),''],[pg({dz:'ng4',v:9,g:99}),''],[pg({tid:'../x',g:1}),''],[null,'']]) assert.equal(MM.stepOf(p,w),null);
});

test('шаг: ответа варианта и следующих шагов в опоре нет; «Решаю сам» — текущий шаг только идеей',()=>{
  let n=0; for(const dz of PK.dzList) for(const v of Object.keys(PK.pack(dz).variants)){ const V=PK.variant(dz,v);
    V.steps.forEach((s,i)=>{ const S=MM.stepOf(null,null)||MM.stepOf(Object.assign(pg({g:i+1}),{dz,v}),''); if(!S) return; n++;
      assert.ok(S.units.length<=4); assert.ok(!S.units.some(u=>u.text===V.answer));
      const nx=V.steps[i+1]; if(nx&&nx.more&&nx.more!==s.more&&nx.more.length>40) assert.ok(!S.units.some(u=>u.text.includes(nx.more)));
      const solo=MM.stepOf(Object.assign(pg({g:i+1,solo:true}),{dz,v}),''); assert.ok(!solo.units.some(u=>u.id==='step:more')); }); }
  assert.ok(n>300,'проверено шагов: '+n);
});

test('живые вопросы недели: модель получает текст шага, ответ сверяется по нему, в общий кэш не попадает',async()=>{
  const s=stub({answer:'Опорная точка лежит на обеих поверхностях, поэтому обе её проекции — на одной линии связи.',topic:'step:now'}), c=club({cfg:{mm:ON},net:s.net}), title=PK.variant('ng4','9').steps[1].title;
  for(const q of REAL){ const before=s.calls.length, r=await c.call('POST','/api/mm/ask',{q,consent:true,page:{dz:'ng4',v:9,g:2,step:2,objects:[]}},{ip:'10.0.0.'+REAL.indexOf(q)});
    assert.equal(r.status,200,q); assert.equal(s.calls.length,before+1,'не из кэша: '+q); assert.notEqual(r.data.verdict,'unknown',q); assert.equal(r.data.step,2); assert.equal(r.data.topic,null);
    const p=s.calls[before].messages[1].content; assert.ok(p.includes(title)&&p.includes('[step:now]'),q); }
  /* другой шаг — другой ответ */
  await c.call('POST','/api/mm/ask',{q:'Почему так?',consent:true,page:{dz:'ng4',v:9,g:1,objects:[]}}); assert.ok(!s.calls.at(-1).messages[1].content.includes('[step:now] Шаг 2'));
});

test('определение на странице шага — общий кэш, как раньше',async()=>{
  const s=stub({answer:'Эпюр — чертёж, на котором плоскости проекций совмещены.'}), c=club({cfg:{mm:ON},net:s.net}), b={q:'что такое эпюр',consent:true,page:{dz:'ng4',v:9,g:2,objects:[]}};
  const a=await c.call('POST','/api/mm/ask',b); assert.equal(a.data.step,undefined);
  if(a.data.verdict!=='unknown'){ const r=await c.call('POST','/api/mm/ask',b); assert.equal(r.data.cached,true); assert.equal(s.calls.length,1); }
});
