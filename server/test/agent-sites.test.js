/* Мармелад-2 на пошаговых решениях сайта вне РК3: тетрадь НГ/ИГ и ДЗ (server/lib/agent/sites.js).
   Покрытие и KC из графа (детерминированно), ref событий, страж утечки текстового ответа, /turn, /ev, /out, связь решения (ag_dlink) и награда. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const E=require('./agent-e2e-harness');
const S=require('../lib/agent/sites'), KG=require('../lib/agent/kg'), L=require('../lib/agent/runtime/ladder'), FK=require('../lib/agent/runtime/fake');
const MG=require('../lib/agent/learner/migrate'), RW=require('../lib/agent/experience/reward'), ROUTE=require('../lib/agent/route');
const W=require('../../new/agent-wire.js');

const LIST=S.list();

test('покрытие: все задачи пакета наставника — в графе; KC шага — только из графа, детерминированно', ()=>{
  assert.equal(LIST.length,22+5+30*9,'тетрадь НГ 68–89, ИГ 7–11, ДЗ ng1–5 и ig3–6 по 30 вариантов');
  assert.deepEqual(LIST.filter(x=>!x.covered).map(x=>x.t),[],'у каждой задачи есть шаг с KC — пропускать нечего');
  LIST.forEach(x=>{ const C=S.taskOf({id:x.t}); assert.equal(C.q.steps.length,x.steps);
    C.q.steps.forEach((_,k)=>{ const a=KG.qmatrix(S.stepRef(x.t,k)), b=KG.qmatrix(S.stepRef(x.t,k)); assert.deepEqual(a,b); assert.equal(S.stepOk(x.t,k),a.length>0); }); });
  /* шаги без KC агент не ведёт: 3 шага тетради и 10 вариантов ДЗ №2 (последний шаг) */
  const gaps=LIST.filter(x=>x.kcSteps<x.steps); assert.ok(gaps.length>0&&gaps.length<20,'шагов без KC мало: '+gaps.length);
  assert.equal(S.taskOf({id:'wng5'}),null,'задачи тетради без пакета — вне'); assert.equal(S.taskOf({id:'dng6v1'}),null); assert.equal(S.taskOf({id:'dng1v31'}),null);
});

test('браузер знает те же задачи, что сервер (диапазоны agent-wire.siteT = sites.list)', ()=>{
  const fromBrowser=new Set();
  for(let n=0;n<=120;n++){ [{task:n},{task:'ig'+n}].forEach(L_=>{ const t=W.siteT(L_); if(t) fromBrowser.add(t); }); }
  ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6','ig7','ng6','xx'].forEach(d=>{ for(let n=0;n<=40;n++){ const t=W.siteT({dz:d,n}); if(t) fromBrowser.add(t); } });
  assert.deepEqual([...fromBrowser].sort(),LIST.filter(x=>x.covered).map(x=>x.t).sort());
  assert.equal(W.siteT({task:'R2-3'}),null); assert.equal(W.siteT(null),null);
  assert.deepEqual(W.rateRows('wng68',2,0),[{e:'res',t:'wng68',ok:true,h:0,src:0}]); assert.deepEqual(W.rateRows('wng68',1,0),[{e:'res',t:'wng68',ok:false,h:1,src:0}]);
  assert.deepEqual(W.rateRows('wng68',0,5),[{e:'res',t:'wng68',ok:false,h:3,src:0}]); assert.deepEqual(W.rateRows('perp',2,0).length,1); assert.deepEqual(W.rateRows('wng68',7,0),[]);
});

test('ref событий: задача сайта → ref графа; тема РК3 — как раньше', ()=>{
  const ev=(o)=>MG.fromLab(Object.assign({id:'x1',lid:'a',ts:1e9},o),{sid:'s',trust:'browser',cid:'ag:'});
  assert.equal(ev({e:'res',t:'wng68',ok:1,h:1,src:0}).ref,'wb:ng68:ans'); assert.equal(ev({e:'res',t:'wng68',ok:1,h:1,src:0}).prov,'self');
  assert.equal(ev({e:'res',t:'dng1v7',ok:1,h:0,src:1}).ref,'dz:ng1.7:ans'); assert.equal(ev({e:'res',t:'dng1v7',ok:1,h:0,src:1}).prov,'browser-kernel');
  assert.equal(ev({e:'pred',t:'dig3v12',k:0,ok:1}).ref,'dz:ig3.12:1'); assert.equal(ev({e:'expl',t:'wig7',k:2,ok:0}).ref,'wb:ig7:3');
  assert.equal(ev({e:'res',t:'perp',ok:1,h:0,src:1}).ref,'rk3:perp:ans'); assert.equal(ev({e:'pred',t:'perp',k:2,ok:1}).ref,'rk3:perp:2');
  /* ref каждого шага разрешается в KC графа */
  assert.ok(KG.qmatrix('dz:ng1.7:3').length>0&&KG.qmatrix('wb:ng68:1').length>0&&KG.qmatrix('wb:ig7:2').length>0&&KG.qmatrix('dz:ig3.12:2').length>0);
});

test('страж: текст ответа задачи сайта не выходит, пока ступень и шаг не позволяют; открытое студенту — можно', ()=>{
  const C=S.taskOf({id:'dng1v1'}), last=C.q.steps.length-1, bad='Сторона a = 96,2 мм, высота h = 83,3 мм. Дальше строим.';
  [0,1,2].forEach(r=>{ const P=L.permit(C,0,r,{mode:'try'}); const g=L.guard(bad,P); assert.ok(g.leaks.length>0&&!/96,2|83,3/.test(g.text),'ступень '+r); });
  const P3=L.permit(C,last,3,{mode:'watch'}); assert.deepEqual(L.guard(bad,P3).leaks,[],'последний шаг, ступень 3, режим «смотрю» — ответ разрешён');
  const P3t=L.permit(C,last,3,{mode:'try'}); assert.ok(L.guard(bad,P3t).leaks.length>0,'в «решу сам» ответа нет даже на ступени 3');
  assert.deepEqual(L.guard('Подумай, какая координата у точек M и N одинакова.',L.permit(C,0,1,{mode:'try'})).leaks,[],'обычная подсказка проходит');
  /* число из условия (оно открыто студенту) — не утечка */
  assert.deepEqual(L.guard('M(150; 60; 20) и N(0; 20; 20): координата z у них 20.',L.permit(C,0,1,{mode:'try'})).leaks,[]);
});

const TURN=(id,k,o)=>Object.assign({task:{id, seed:1}, k, mode:'try', text:'Подскажи, с чего начать этот шаг?', attempted:false},o||{});
test('рантайм на задаче сайта: модель выдаёт ответ задачи — фильтр режет, в тексте ни слов, ни чисел ответа', async()=>{
  const RT=require('../lib/agent/runtime'), C=S.taskOf({id:'dng1v1'});
  const rt=RT.create({env:{}, route:'model', models:{reader:FK.reader(), planner:FK.planner('leak',{leakText:'Ответ: '+C.q.ansText+' Сторона a = 96,2 мм.'})}});
  const o=await rt.turn({C, k:1, mode:'try', text:'дай ответ', sid:'u1', attempted:false});
  assert.ok(o.trace.leaks.length>0||o.trace.rejected>0,'утечка поймана: черновик отклонён или вырезан'); assert.ok(!/96,2|83,3|36,9|50,6|123,7/.test(o.text),'в тексте нет ответа: '+o.text);
  /* ответ на последнем шаге в режиме «смотрю» (ступень 3) — разрешён, значит страж не режет его вслепую */
  const P=L.permit(C,C.q.steps.length-1,3,{mode:'watch'}); assert.deepEqual(L.guard(C.q.ansText,P).leaks,[]);
});

test('/turn, /ev, /out на задачах сайта: ходы, лимиты шагов, исходы, связь решения и награда', async()=>{
  const st=memoryStore(), H=await E.serve({store:st});
  try{
    const [s]=await H.enroll(1), uid=String(s.uid||(await st.scan('users'))[0].id);
    /* ходы: тетрадь, ДЗ НГ, ДЗ ИГ — обычный ответ без утечки ответа задачи */
    for(const [id,k] of [['wng68',1],['dng1v1',0],['dng1v1',3],['dig3v5',2],['wig7',1]]){
      const r=await H.http(s,'POST','/api/agent/turn',TURN(id,k)); assert.equal(r.status,200,id+' '+r.raw); assert.ok(r.data.text&&r.data.decision_id);
      assert.ok(!/96,2|83,3|36,9/.test(r.data.text),'в ответе нет чисел ответа задачи'); }
    /* вне контракта: нет пакета, нет шага, шаг без KC, РК2, билет */
    assert.equal((await H.http(s,'POST','/api/agent/turn',TURN('wng5',0))).status,400);
    assert.equal((await H.http(s,'POST','/api/agent/turn',TURN('dng1v1',99))).status,400);
    const gap=LIST.find(x=>x.kcSteps<x.steps), gk=S.taskOf({id:gap.t}).q.steps.findIndex((_,k)=>!S.stepOk(gap.t,k));
    assert.equal((await H.http(s,'POST','/api/agent/turn',TURN(gap.t,gk))).status,400,'шаг без KC: '+gap.t+':'+gk);
    assert.equal((await H.http(s,'POST','/api/agent/turn',TURN('dng1v1',0,{task:{rk2:{id:'x',j:0}}}))).status,400);
    /* связь решения с шагом по ref графа */
    const r1=await H.http(s,'POST','/api/agent/turn',TURN('dng1v1',2)); const dl=await st.get('ag_dlink',r1.data.decision_id);
    assert.ok(dl&&dl.ref==='dz:ng1.1:3'&&dl.sid===uid&&dl.kc&&dl.kc.length>0,'ag_dlink: '+JSON.stringify(dl));
    /* исходы: самооценка тетради (self), чужое и неизвестное — мимо */
    const ev=await H.http(s,'POST','/api/agent/ev',{ev:[{e:'res',t:'wng68',ok:false,h:1,src:0},{e:'res',t:'wng5',ok:true,h:0,src:0},{e:'res',t:'dng1v1',ok:true,h:0,src:1},{e:'pred',t:'wig7',k:1,ok:true}]});
    assert.equal(ev.status,200); assert.equal(ev.data.n,3,'wng5 вне графа — не пишется');
    const evs=await st.query('ag_ev',uid), by=ref=>evs.filter(e=>e.ref===ref);
    assert.ok(by('wb:ng68:ans').some(e=>e.prov==='self'&&e.claim===0&&e.assist===1),'самооценка — заявление, не проверка');
    assert.ok(by('dz:ng1.1:ans').some(e=>e.prov==='browser-kernel'&&e.ok===1),'флаг браузера без числа — browser-kernel');
    assert.ok(by('wb:ig7:2').some(e=>e.kind==='predict'));
    assert.equal(evs.filter(e=>/wng5/.test(e.ref)).length,0);
    /* /out (контроль): тот же разбор, ag_* не принимаются */
    const out=await H.http(s,'POST','/api/agent/out',{ev:[{e:'res',t:'dig3v5',ok:true,h:0,src:1},{e:'ag_open',t:'dig3v5',seed:1,k:0,src:'self'}]}); assert.equal(out.data.n,1);
    assert.ok((await st.query('ag_ev',uid)).some(e=>e.ref==='dz:ig3.5:ans'));
    /* шторка: «студент здесь» на шаге задачи сайта — ответ с ui, не 400 */
    const at=await H.http(s,'POST','/api/agent/ev',{ev:[],at:{t:'dng1v1',seed:1,k:2,state:'closed'}}); assert.equal(at.status,200); assert.ok(at.data.ui);
    const none=await H.http(s,'POST','/api/agent/ev',{ev:[],at:{t:'wng5',seed:1,k:0,state:'closed'}}); assert.equal(none.status,200);
    /* награда: исход браузера/самооценка не награждают (нечем проверить); исход, проверенный ядром, по тем же KC — да. Индекс ученика по решению — на месте */
    const d=await st.get('ag_dec',r1.data.decision_id), T0=d.ts, qm=KG.qmatrix, DAY=864e5;
    const mk=(o)=>Object.assign({sid:uid, ref:dl.ref, kind:'attempt', assist:0, t:T0+2*DAY},o);
    assert.equal(RW.judge(d,dl,[mk({prov:'browser-kernel', ok:1, kc:dl.kc})],{qmatrix:qm}).skip,true,'browser-kernel не награждает');
    assert.equal(RW.judge(d,dl,[mk({prov:'self', claim:1})],{qmatrix:qm}).skip,true);
    assert.equal(RW.judge(d,dl,[mk({prov:'kernel', ok:1, kc:dl.kc, check_id:'k1'})],{qmatrix:qm}).r,1,'проверка ядром по шагу сайта → награда');
    assert.ok((await st.query('ag_ix','sid|'+uid)).length>0||(await st.scan('ag_ix')).some(x=>x&&String(x.h).includes(uid)||x&&x.id===r1.data.decision_id),'решение ученика проиндексировано');
  } finally { await H.close(); }
});
