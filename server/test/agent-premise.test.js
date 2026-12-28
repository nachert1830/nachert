'use strict';
/* Ложная посылка (live/premise.js) и ответ с учётом шага в ДЗ 3 (live/phase.js). Строки data: посылка [задача, шаг с 1, реплика, основы слова], да/нет [.., 'да'|'нет'], ловушки [.., реплика]. */
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), D=require('./data/agent-premise.json');
const P=require('../lib/agent/ask/live/premise'), PH=require('../lib/agent/ask/live/phase'), S=require('../lib/agent/sites'), TU=require('../lib/rk3/tutor'), GEN=require('../lib/rk3/gen');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0', RK3_MEMBER:'all'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
const low=s=>String(s).toLowerCase().replace(/ё/g,'е'), task=t=>S.taskOf({id:t});

test('посылка: предмета нет — сказано первой фразой; ловушки молчат',()=>{ const bad=[];
  for(const [t,k,q,stems] of D.premise){ const r=P.match(q,task(t),k-1); if(!r||!/^[^.]*(в твоей задаче нет|нет:)/.test(r.text)||!stems.some(s=>low(r.text).includes(low(s)))||r.text.length>350||/undefined|null/.test(r.text)) bad.push(t+' «'+q+'» → '+(r&&r.text)); }
  for(const [t,k,q] of D.traps){ const r=P.match(q,task(t),k-1); if(r) bad.push('ловушка '+t+' «'+q+'» → '+r.text); }
  assert.deepEqual(bad,[]); });

test('предмет, который в задаче есть, не объявляется отсутствующим: все задачи и типы РК3',()=>{ const bad=new Set();
  const cs=S.list().map(x=>[x.t,task(x.t)]); for(const {id} of GEN.TOPICS) for(let s=1;s<=12;s++) cs.push([id+'#'+s,TU.taskOf({id,seed:s})]);
  const W=[['конус',/конус/i],['цилиндр',/цилиндр/i],['сфера',/сфер/i],['тор',/(?<![а-яё])тор(а|у|ом|е)?(?![а-яё])/i],['призма',/призм/i],['пирамида',/пирамид/i],['куб',/(?<![а-яё])куб/i],
    ['параллелограмм',/параллелограмм/i],['трапеция',/трапец/i],['ромб',/(?<![а-яё])ромб/i],['квадрат',/квадрат/i],['диагональ',/диагонал/i],['образующая',/образующ/i]];
  for(const [t,C] of cs){ if(!C) continue; const z=(C.q.cond+' '+C.q.steps.map(x=>x.t).join(' ')).replace(/<[^>]+>/g,' ');
    const ask=[]; for(const [w,re] of W) if(re.test(z)) ask.push('зачем тут '+w,'где тут '+w);
    for(const l of new Set(z.match(/(?<![A-Za-z])[A-FKMNS](?![a-z])/g)||[])) ask.push('где точка '+l);
    for(const [g,n] of [['β','бета'],['μ','мю']]) if(z.includes(g)) ask.push('зачем тут '+n);
    for(const q of ask) for(const k of [0,C.q.steps.length-1]){ const r=P.match(q,C,k); if(r&&!/Двух решений/.test(r.text)) bad.add(t+' «'+q+'» → '+r.text); }
    for(const [,,q] of D.premise){ const r=P.match(q,C,0); if(r&&/undefined|\bnull\b|\[object|нет\. *$/.test(r.text)) bad.add(t+' '+r.text); } }
  assert.deepEqual([...bad].slice(0,8),[]); });

test('ДЗ 3: на втором виде основание не отрезок — по координатам всех 30 вариантов; на шагах 2–5 ответ не меняется',()=>{
  const sub=(a,b)=>a.map((x,i)=>x-b[i]), cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  for(let v=1;v<=30;v++){ const C=task('dng3v'+v), M={}; for(const m of C.q.cond.matchAll(/([ABC])\(([\d.,-]+); ([\d.,-]+); ([\d.,-]+)\)/g)) M[m[1]]=m.slice(2).map(x=>parseFloat(x.replace(',','.')));
    const n=cr(sub(M.B,M.A),sub(M.C,M.A)), ab=sub(M.B,M.A), c=(n[0]*ab[1]-n[1]*ab[0])/Math.hypot(...n)/Math.hypot(ab[0],ab[1]);
    assert.ok(Math.abs(c)>0.2,'dng3v'+v+': грань ABC на π₄ второй задачи не ребром');
    const st=PH.starts(C); assert.deepEqual([st[1],st[2]],[5,10],'границы задач, вариант '+v);
    const t='Да, верно. x₁₄ ⟂ h′: ось перпендикулярна горизонтали на π₁.';
    assert.equal(PH.fix(C,1,'ось x14 перпендикулярна h′?',t),null);
    for(const k of [6,12,17]) assert.match(PH.fix(C,k,'ось x14 перпендикулярна h′?',t),/^Нет, на этом шаге не так\. Это про шаги 2–5/); } });

test('да/нет по шагам и вариантам через всего наставника: ни одного противоположного вердикта',async()=>{ const app=club({cfg:{openSignup:true, agent:FL, rk3Open:true}, agentModels:{reader:off, planner:off, mk:()=>off}}), bad=[]; let u=0, right=0;
  for(const [t,k,q,want] of D.yn){ const who='pm'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k:k-1, mode:'ask', text:q},{as:who}), a=low(r.data.text||''), v=/^да(?![а-я])/.test(a)?'да':/^нет(?![а-я])/.test(a)?'нет':null;
    if(v===want) right++; else if(v) bad.push(t+' ш'+k+' «'+q+'» → '+a.slice(0,200)); }
  assert.deepEqual(bad,[]); assert.ok(right>=24,'верных '+right+' из '+D.yn.length);
  const who='pm0'; app.clock.t+=11*6e4; await app.yandex({id:'7999999',first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:'dng2v13',seed:1}, k:2, mode:'ask', text:'зачем плоскость бета'},{as:who});
  assert.match(r.data.text,/^Плоскости β в твоей задаче нет\. Здесь μ ⟂ BC/); });
