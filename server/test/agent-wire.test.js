/* Провод браузер → сервер агента (new/agent-wire.js) и серверная проверка построений (lib/rk3/check.js).
   (а) строки исхода — только числа, без текста; пробный РК3 — без seed; повтор с подсказками — без числа;
   (б) флаг выкл. (нет входа / 404 / out:0) — ни одного запроса с данными; без входа — ни одного запроса вообще;
   (в) через настоящий HTTP: контроль шлёт в /out, плечо 'on' — в /ev (с at → ui подписчикам), события шторки — только 'on';
   (г) подделка «верно» → r = 0 (число и построение); верное построение — r = 1, prov kernel;
   (д) ядро проверяет итог построения у всех 11 тем без числа; сдвиг / поворот / неполный ответ — «неверно». */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const W=require('../../new/agent-wire.js'), CK=require('../lib/rk3/check'), G=require('../lib/rk3/gen');
const R=require('../lib/agent/route'), KG=require('../lib/agent/kg'), EV=require('../lib/agent/learner/events'), X=require('../lib/agent/experience');
const T=require('../lib/rk3/tutor'), E=require('./agent-e2e-harness');
const {memoryStore}=require('../lib/store/memory');
const DAY=864e5, BUILD=['tsph','tcone','ttor','tocyl','lsurf','proj','pl','csph','esph','lsx','monge'];
const ANS=seed=>+T.taskOf({id:'perp', seed, k:0, mode:'try'}).q.ans;
const TOK='t'.repeat(32);

/* «студент» снимает с листа верный ответ построения: нормаль / точки / точки кривой через ≥ 4,5 мм по всем ветвям */
function goodOf(q){ const k=CK.kind(q); if(k==='plane') return {n:q.n.slice()}; if(k==='points') return {pts:q.pts.map(p=>p.slice())};
  const P=[], far=p=>P.every(z=>Math.hypot(z[0]-p[0],z[1]-p[1],z[2]-p[2])>=4.5);
  q.tr.forEach(b=>{ const f=b.filter(p=>Array.isArray(p)&&p.every(Number.isFinite)); let got=0;
    for(let i=0;i<f.length&&got<6;i+=Math.max(1,Math.floor(f.length/24))) if(far(f[i])){ P.push(f[i].slice()); got++; } });
  return {pts:P}; }

test('(а) строки исхода: число и seed; без текста; пробный РК3 без seed; повтор с подсказками без числа', ()=>{
  const r=W.rows('perp',true,0,{seed:1001, v:29.1, x:1, src:1, k:3, c:2, name:'Иван', text:'мой ответ'});
  assert.deepEqual(r,[{e:'res', t:'perp', ok:true, h:0, src:1, seed:1001, hard:true, v:29.1, k:3, c:2}]);
  assert.deepEqual(W.rows('perp',true,0,{sd:(1001).toString(36), v:29.1}),[{e:'res', t:'perp', ok:true, h:0, src:1, seed:1001, v:29.1}],'seed из sd (base36)');
  assert.deepEqual(W.rows('tsph',true,0,{src:2, seed:5, v:3}),[{e:'res', t:'tsph', ok:true, h:0, src:1}],'пробный РК3: seed билета не шлём');
  const o=W.rows('perp',true,2,{seed:7, v:10, osr:1});
  assert.deepEqual(o[1],{e:'osr', t:'perp', ok:false},'повтор с подсказками — «неверно» без числа');
  assert.deepEqual(W.rows('perp',true,0,{seed:7, v:10, osr:1})[1],{e:'osr', t:'perp', ok:true, seed:7, v:10});
  const b=W.rows('tsph',true,0,{seed:9, b:{n:[1,2,3], who:'x', pts:[[1,2,'3']]}})[0];
  assert.deepEqual(b.o,{n:[1,2,3]},'из объектов построения уходят только числа нужной формы');
  assert.deepEqual(W.rows('BAD id',true,0,{}),[]);
  assert.equal(W.seedOf({seed:0}),null); assert.equal(W.seedOf({seed:100000}),null);
});

/* фейковый fetch: журнал запросов; ответы — по пути */
function fake(route){ const log=[]; const f=async(url,o)=>{ const p=url.replace(/^https?:\/\/[^/]+/,''); log.push({p, m:o.method, b:o.body?JSON.parse(o.body):null});
  const r=route(p,o); return {ok:r.status===200, status:r.status, json:async()=>r.data}; }; f.log=log; return f; }
const now=f=>f();   /* defer — сразу */

test('(б) флаг выкл.: нет входа — ни одного запроса; 404 / out:0 — только вопрос конфига, исходы и события не уходят', async()=>{
  /* без входа (нет токена) */
  let F=fake(()=>({status:200, data:{out:1, agent:1}})), w=W.create({fetch:F, api:()=>'https://api.x', tok:()=>'', defer:now});
  w.res('perp',true,0,{seed:1001, v:1}); w.M.open({t:'perp', seed:1001, k:0},'self'); await w.flush(); await w.M.turn({task:{id:'perp', seed:1001}, k:0, text:'?'});
  assert.equal(F.log.length,0,'без входа — ни одного запроса');
  /* без адреса API */
  F=fake(()=>({status:200, data:{out:1, agent:1}})); w=W.create({fetch:F, api:()=>'', tok:()=>TOK, defer:now}); w.res('perp',true,0,{seed:1001, v:1}); await w.flush();
  assert.equal(F.log.length,0);
  /* AGENT_V2 выкл. — маршрута нет (404); AGENT_OUT выкл. — out:0 (плечо контроля) */
  for(const rt of [()=>({status:404, data:{error:'Нет такого запроса.'}}), p=>p==='/api/agent/cfg'?{status:200, data:{out:0, agent:0}}:{status:500}]){
    F=fake(rt); w=W.create({fetch:F, api:()=>'https://api.x', tok:()=>TOK, defer:now});
    for(let i=0;i<5;i++) w.res('perp',i%2===0,0,{seed:1001+i, v:i});
    w.M.open({t:'perp', seed:1001, k:0},'self'); w.M.where({t:'perp', seed:1001, k:0}); await w.flush(); await w.flush();
    assert.equal(await w.M.turn({task:{id:'perp', seed:1001}, k:0, text:'?'}),null);
    assert.deepEqual(F.log.map(x=>x.m+' '+x.p),['GET /api/agent/cfg'],'один вопрос конфига на вкладку, без данных; больше ничего');
    assert.deepEqual(w.stats(),{sent:1, out:0, ev:0},'очереди очищены — исходы выброшены, не копятся'); }
});

test('(б) out:1: контроль — исходы в /out пачкой, события шторки не уходят; плечо on — всё в /ev вместе с at, ui подписчикам', async()=>{
  let F=fake(p=>p==='/api/agent/cfg'?{status:200, data:{out:1, agent:0}}:{status:200, data:{ok:true, n:1, v:1}}), w=W.create({fetch:F, api:()=>'https://api.x/', tok:()=>TOK, defer:()=>{}});
  w.res('perp',true,0,{seed:1001, v:ANS(1001)}); w.res('tsph',true,0,{seed:5}); w.M.open({t:'perp', seed:1001, k:0},'self'); await w.flush();
  assert.deepEqual(F.log.map(x=>x.m+' '+x.p),['GET /api/agent/cfg','POST /api/agent/out']);
  assert.equal(F.log[1].b.ev.length,2); assert.ok(F.log[1].b.ev.every(e=>!/^ag_/.test(e.e)),'контролю события шторки не шлём');
  const seen=[]; F=fake(p=>p==='/api/agent/cfg'?{status:200, data:{out:1, agent:1, bridge:0}}:{status:200, data:{ok:true, n:2, ui:{state:'half', offer:{mo:'error'}}}});
  w=W.create({fetch:F, api:()=>'https://api.x', tok:()=>TOK, defer:()=>{}}); w.M.onUi(u=>seen.push(u));
  w.res('perp',false,1,{seed:1001, v:3}); w.M.act({t:'perp', seed:1001, k:1},'hint1','no'); w.M.where({t:'perp', seed:1001, k:1, state:'closed'}); await w.flush();
  await new Promise(r=>setTimeout(r,5));
  assert.deepEqual(F.log.map(x=>x.m+' '+x.p).filter(x=>!/\/iss$/.test(x)),['GET /api/agent/cfg','POST /api/agent/ev'],'один исход — один раз, в /ev (не в /out)');
  assert.ok(F.log.some(x=>/\/iss$/.test(x.p)&&x.b.t==='perp'&&x.b.seed===1001),'показ варианта выдан серверу');
  const E=F.log.find(x=>/\/ev$/.test(x.p)); assert.deepEqual(E.b.at,{t:'perp', seed:1001, k:1, state:'closed'}); assert.deepEqual(E.b.ev.map(e=>e.e),['res','ag_act']);
  assert.equal(seen.length,1); assert.equal(seen[0].offer.mo,'error');
  assert.equal(await w.M.consent(),null,'мост выкл. — согласие не спрашиваем');
});

test('(в) через настоящий HTTP: AGENT_OUT=1 — контроль пишет в /out (prov kernel), on — /ev и /turn; без AGENT_OUT — ничего', async()=>{
  for(const OUT of ['1','']){
    const cfg=Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_SHARE:'50', AGENT_HOLD:'0', AGENT_OUT:OUT}),{perHour:1e6, perDay:1e6, bridge:true}), H=await E.serve({cfg:{agent:cfg}});
    try{ const S=await H.enroll(16, 7e6), by={on:[], ctl:[]}; S.forEach(s=>by[R.armPure(String(s.uid),cfg)].push(s));
      assert.ok(by.on.length&&by.ctl.length);
      const reqs=[];
      const fetchOf=s=>async(url,o)=>{ const p=url.replace(H.url,''); reqs.push(o.method+' '+p); const r=await H.http({cookie:s.cookie, csrf:s.csrf, ip:s.ip},o.method,p,o.body?JSON.parse(o.body):undefined);
        return {ok:r.status===200, status:r.status, json:async()=>r.data}; };
      for(const s of [by.ctl[0], by.on[0]]){ const seen=[], w=W.create({fetch:fetchOf(s), api:()=>H.url, tok:()=>TOK, defer:()=>{}}); w.M.onUi(u=>seen.push(u));
        w.res('perp',true,0,{seed:1001, v:ANS(1001)+40}); w.res('tsph',true,0,{seed:1001, b:goodOf(T.taskOf({id:'tsph', seed:1001}).q)});
        w.M.open({t:'perp', seed:1001, k:0},'self'); w.M.where({t:'perp', seed:1001, k:0, state:'closed'}); await w.flush();
        const arm=R.armPure(String(s.uid),cfg);
        if(OUT){
          if(arm==='on'){ assert.ok(reqs.includes('POST /api/agent/ev')); assert.ok(seen.length>=1,'ответ /ev с at несёт ui');
            const t=await w.M.turn({task:{id:'perp', seed:1001}, k:0, mode:'try', text:'С чего начать?'}); assert.ok(t&&t.text&&t.decision_id); }
          else assert.ok(reqs.includes('POST /api/agent/out')&&!reqs.includes('POST /api/agent/ev'),arm+': '+reqs.join(', ')); }
        else assert.ok(reqs.every(r=>r==='GET /api/agent/cfg'),'AGENT_OUT выкл. — только вопрос конфига: '+reqs.join(', '));
        reqs.length=0; }
      /* исходы записаны с проверкой сервера: подделка «верно» → ok 0, построение с листа → ok 1, обе — prov kernel */
      if(OUT){
        const r=await H.http(by.ctl[1],'POST','/api/agent/out',{ev:[{e:'res', t:'perp', seed:1001, v:ANS(1001)+40, ok:true, h:0, src:1}, {e:'res', t:'tsph', seed:1001, o:goodOf(T.taskOf({id:'tsph', seed:1001}).q), ok:false, h:0, src:1}]});
        assert.deepEqual(r.data,{ok:true, n:2, v:2},'оба исхода сверил сервер'); }
    } finally{ await H.close(); } }
});

test('(г) награда: подделка «верно» (число и построение) → r = 0; верное построение → r = 1 (prov kernel)', async()=>{
  const s=memoryStore(); let t=Date.UTC(2026,10,1); const {createPolicy}=require('../lib/agent/policy');
  const pol=createPolicy({store:s, now:()=>t}), J=EV.journal(s,()=>t);
  const qT=T.taskOf({id:'tsph', seed:1001}).q, good=goodOf(qT), bad={n:[good.n[0], good.n[1]+0.3, good.n[2]]};
  const cases=[['a','perp',{seed:1001, v:ANS(1001)+40},true,0], ['b','tsph',{seed:1001, b:bad},true,0], ['c','tsph',{seed:1001, b:good},false,1], ['d','perp',{seed:1001, v:ANS(1001)},false,1]];
  const ids={};
  for(const [sid,id] of cases){ const REF='rk3:'+id+':ans', kc=KG.qmatrix(REF); assert.ok(kc&&kc.length,REF);
    const d=await pol.decide({kc:kc[0], mode:'coach', attempted:true, allowed_depth:1}); await X.reward.link(s,{decision_id:d.decision_id, sid, ref:REF}); ids[sid]=d.decision_id; }
  for(const [sid,id,o,ok] of cases){ const row=W.rows(id,ok,0,o)[0]; const e=R.evOf(row,sid,t+2*DAY,0); assert.ok(e,sid); assert.equal(e.prov,'kernel',sid); e.t=t+2*DAY; await J.record(e,{qmatrix:KG.qmatrix}); }
  t+=8*DAY; await X.reward.run({store:s, policy:pol, now:()=>t, qmatrix:KG.qmatrix});
  for(const [sid,,,,r] of cases) assert.equal((await s.get('ag_dec',ids[sid])).r,r,sid+': r = '+r);
});

test('(д) ядро проверяет итог построения у 11 тем без числа; сдвиг, поворот, неполный ответ — неверно', ()=>{
  const n={};
  for(const id of BUILD) for(let seed=1;seed<=400;seed+=13) for(const hard of [false,true]){ const q=G.make(id,seed,hard), k=CK.kind(q), g=goodOf(q);
    assert.ok(k,id); assert.equal(CK.build(q,g),true,id+' '+seed+' '+hard+' '+k); n[id]=(n[id]||0)+1;
    if(k==='plane'){ const h=[q.h[0],q.h[1]], f=[q.f[0],q.f[2]]; assert.equal(CK.build(q,{h, f}),true,'h′, f″');
      const c=Math.cos(6*Math.PI/180), s=Math.sin(6*Math.PI/180); assert.equal(CK.build(q,{h:[h[0]*c-h[1]*s, h[0]*s+h[1]*c], f}),false,'h′ повёрнут на 6°');
      const u=[q.n[1],-q.n[0],0]; assert.equal(CK.build(q,{n:q.n.map((x,i)=>x+0.15*u[i]/Math.hypot(u[0],u[1]||1))}),false,'нормаль ~8,5° в сторону'); }
    else { assert.equal(CK.build(q,{pts:g.pts.map(p=>[p[0]+0, p[1]+0, p[2]+6])}),false,id+' '+seed+': сдвиг на 6 мм');
      if(k==='points') assert.equal(CK.build(q,{pts:g.pts.slice(1).length?g.pts.slice(1):[[0,0,0]]}),false,'не все точки');
      else { assert.equal(CK.build(q,{pts:g.pts.slice(0,3)}),false,'мало точек'); assert.equal(CK.build(q,{pts:g.pts.concat([g.pts[0].map(x=>x+0.5)])}),false,'точки слиплись'); } } }
  assert.equal(Object.keys(n).length,11);
  assert.equal(CK.build(G.make('perp',5,false),{n:[0,0,1]}),null,'у задач с числом — проверка числом');
  assert.equal(CK.build(G.make('tsph',5,false),{pts:[[1,2]]}),null,'не та форма — проверить нечем');
  assert.equal(R.verify({t:'tsph', seed:5, o:{n:G.make('tsph',5,false).n}}),true,'route.verify ведёт построение в ядро');
  assert.equal(R.verify({t:'perp', seed:5, o:{n:[0,0,1]}}),null);
});
