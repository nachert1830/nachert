'use strict';
/* ДЗ 4: то, на чём ответы уже ошибались. Проверка по всем 30 вариантам */
const test=require('node:test'), assert=require('node:assert/strict');
const S=require('../lib/agent/sites'), HW=require('../lib/agent/ask/live/hw');
const each=f=>{ for(let v=1;v<=30;v++){ const C=S.taskOf({id:'dng4v'+v,seed:1}); for(const i of [1,4]) f(C,i,'v'+v+' линия '+i,C.q.steps[i].x.how.join(' / ')); } };
const say=(C,k,...q)=>{ let g=null; for(const x of q) g=HW.match(x,C,k,g); return g&&g.text||''; };
test('эксцентрические сферы: радиус и «наибольшая» — не по правилам концентрических',()=>each((C,i,id)=>{ const ecc=/эксцентрическ/.test(C.q.steps[i].t);
  for(const k of [i,i+1]){ if(ecc){ assert.match(say(C,k,'радиус сферы какой'),/меридиан/,id); assert.doesNotMatch(say(C,k,'а самая большая сфера какая'),/доходит до/,id); assert.match(say(C,k,'почему центр сферы там'),/меридиан/,id); }
    else if(/сфера/.test(C.q.steps[i].t)) assert.match(say(C,k,'почему центр сферы там'),/пересечения осей/,id);
    else assert.doesNotMatch(say(C,k,'радиус какой'),/(^| )сфер/i,id); } }));
test('низшие точки: названы все, что стоят на том же уровне',()=>each((C,i,id,how)=>{ const P=[...how.matchAll(/(\d+) \(([\d,-]+); ([\d,-]+); ([\d,-]+)\) — /g)].map(m=>({n:m[1],z:+m[4].replace(',','.')})), z=Math.min(...P.map(p=>p.z)), t=say(C,i,'низшая точка какая');
  for(const p of P) if(Math.abs(p.z-z)<0.04) assert.match(t,new RegExp('(^|\\D)'+p.n+'(\\D|$)'),id+': '+t); }));
test('две ветви: «почему» — про разрыв, а не про замкнутость',()=>each((C,i,id)=>{ for(const k of [i,i+1,i+2]){ const a=say(C,k,'сколько ветвей у линии'), b=say(C,k,'сколько ветвей у линии','а почему'); if(/две|2 ветви/.test(a)) assert.match(b,/общих точек нет/,id); else assert.match(b,/не прерывается/,id); } }));
test('вдогонку «а конус» — про сечение или радиус этого тела, а не определение',()=>{ const C=S.taskOf({id:'dng4v24',seed:1}), D=S.taskOf({id:'dng4v8',seed:1});
  assert.match(say(C,1,'тор по чему режется','а конус'),/режет конус по окружности/); assert.match(say(D,5,'у конуса какой радиус','а у полусферы'),/полусферы радиус/); });
test('в чате: «отрезок» — не вопрос «ок?», «почему такая плоскость» — без оборванных слов',async()=>{ const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), off=async()=>{ throw new Error('off'); };
  const agent=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), app=club({cfg:{openSignup:true, agent}, agentModels:{reader:off, planner:off, mk:()=>off}});
  await app.yandex({id:'7000001',first_name:'С'},{who:'h1'}); const ask=async(id,k,text)=>{ app.clock.t+=9e3; return String((await app.call('POST','/api/marmelad',{about:'agent', task:{id}, k, mode:'try', text},{as:'h1'})).data.text); };
  assert.match(await ask('dng4v12',2,'почему там отрезок'),/ребром/); const t=await ask('dng4v28',4,'почему уже не сфера'); assert.match(t,/потому что горизонтальная плоскость/); assert.match(await ask('dng4v28',2,'почему центр сферы там'),/^Потому что только с центром/); });
