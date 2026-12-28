/* Разговор на 3–6 реплик (live/talk.js). data/agent-talk2.json: talks — 60 разговоров (ДЗ 1–5, ДЗ 3–6 инженерной графики, РК3 всех типов; варианты из всех третей),
   hold=true записаны до правок и по ним не чинят; traps — 80 реплик, где слой не вмешивается (согласие, рассказ о действии, просьба готового, новая тема, одиночный вопрос).
   wrong — уверенно неверное. Замер «до» (main 1dfed3f), реплики вслед: открытая 54/91, отложенная 63/90; после — 89/91 и 72/90. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0'; process.env.TALK_NO_TEST='1';
const test=require('node:test'), assert=require('node:assert/strict');
const {talk, judge}=require('./agent-talk.test'), TALK=require('../lib/agent/ask/live/talk'), S=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor');
const SET=require('./data/agent-talk2.json');
/* у agent-talk.test seed задачи всегда 1: разговоры с другим номером прогоняются на первом — вопросы там общие для типа */
let once=null; const all=()=>once||(once=(async()=>{ const out=[]; for(const c of SET.talks){ const A=await talk(c); c.turns.forEach((x,i)=>{ const j=judge(x,A[i],A.slice(Math.max(0,i-4),i)), a=A[i].toLowerCase().replace(/ё/g,'е');
    const wrong=j.lie||(x.wrong||[]).some(m=>new RegExp(m,'i').test(a)); out.push({id:c.id, hold:c.hold, i, q:x.q, a:A[i], ok:j.ok&&!wrong, wrong, rep:j.rep}); }); } return out; })());
const next=(L,hold)=>L.filter(r=>r.i&&r.hold===hold), say=L=>L.map(r=>r.id+' «'+r.q+'» → '+r.a.slice(0,120)).join('\n');
test('реплики вслед: открытая часть не ниже 95 %, отложенная не ниже 75 %',async()=>{ const L=await all(), o=next(L,false), h=next(L,true);
  assert.ok(o.filter(r=>r.ok).length>=o.length*0.95,say(o.filter(r=>!r.ok))); assert.ok(h.filter(r=>r.ok).length>=h.length*0.75,h.filter(r=>r.ok).length+'/'+h.length); });
test('уверенно неверных ответов и повторов нет',async()=>{ const L=await all(); assert.equal(say(L.filter(r=>r.wrong)),''); assert.equal(say(L.filter(r=>r.rep)),''); });
test('ловушки: без прошлого, на согласие, рассказ, просьбу готового и новую тему слой молчит',()=>{ assert.equal(SET.traps.length,80); const bad=[];
  for(const c of SET.traps){ const C=S.taskOf({id:c.t})||RK.taskOf({id:c.t,seed:1}), text=c.turns[c.turns.length-1], mem=c.turns.length>1?{L:[{q:c.turns[0],a:'Сначала прочитай условие.'}]}:null;
    const got=TALK.answer({text, C, k:c.k, mem}); if(got) bad.push(c.id+' «'+text+'» → '+got.text.slice(0,80)); }
  assert.deepEqual(bad,[]); });
test('«ок и …» — вопрос, а «ок», «спасибо» остаются собой',()=>{ assert.equal(TALK.lead('ок и где они встретятся'),'и где они встретятся'); assert.equal(TALK.lead('понял, а почему так'),'а почему так'); assert.equal(TALK.lead('ладно, но это точно?'),'но это точно?');
  for(const t of ['ок','понял','спасибо','ладно, а я провел линию','хорошо']) assert.equal(TALK.lead(t),t,t); });
test('память: четыре последние пары, только своя задача и шаг, 15 минут',()=>{ let now=0; const M=TALK.store(()=>now); for(let i=0;i<6;i++) M.put('s','a','q'+i,'a'+i);
  assert.deepEqual(M.get('s','a').L.map(x=>x.q),['q2','q3','q4','q5']); assert.equal(M.get('s','b'),null); now=16*6e4; assert.equal(M.get('s','a'),null); });
test('ДЗ 4: «какое спереди» — про глубину тел, а не про видимость линии',()=>{ const C=S.taskOf({id:'dng4v14'}), got=TALK.answer({text:'какое спереди', C, k:3, mem:{L:[{q:'что за тела',a:'три тела'}]}}); assert.match(got.text,/одной фронтальной плоскости/); });
test('ДЗ 4: «какое выше» — по условию своего варианта, во всех третях',()=>{ for(const [t,want] of [['dng4v8',/конус и цилиндр/],['dng4v14',/конус с вертикальной/],['dng4v18',/призма/],['dng4v23',/наклонный конус/]]){ const C=S.taskOf({id:t});
    const got=TALK.answer({text:'а какое из них выше', C, k:3, mem:{L:[{q:'что за тела',a:'три тела'}]}}); assert.match(got.text,want,t); assert.doesNotMatch(TALK.norm(got.text),/\d{2}/,t); } });
