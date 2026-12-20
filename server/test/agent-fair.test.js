/* Подгруппы, тень политики и выключатель вреда по подгруппам (ope/groups.js, learn/fair.js, policy/shadow.js, safety/breaker.subgroups):
   синтетика — вред только у слабых → тревога; вред 0 → тревоги нет; тень выкл → бит-в-бит; тень вкл → ответ тот же, запись есть;
   подгруппы < 5 студентов в открытый журнал не попадают. Сеть — заглушка, платных вызовов нет. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const G=require('../lib/agent/ope/groups'), BRK=require('../lib/agent/safety/breaker'), FR=require('../lib/agent/learn/fair'), LIVE=require('../lib/agent/learn/live');
const SH=require('../lib/agent/policy/shadow'), AS=require('../lib/agent/store'), T=require('../lib/agent/policy/ts');
const {memoryStore}=require('../lib/store/memory');
const DAY=864e5, NOW=Date.UTC(2026,11,20,12);

/* синтетика: S студентов, у каждого уровень acc (по 20 сверкам lab), затем показы бандита стиля (hold 10 %) с исходом.
   harm(acc) — снижение вероятности успеха на плече bandit относительно hold */
async function world(o){ const store=memoryStore(), R=T.rng(o.seed||1), rows=[], S=o.S||600, per=o.per||6, hold=0.1;
  for(let s=0;s<S;s++){ const lid='L'+s, acc=(s%3===0?0.3:s%3===1?0.6:0.9), t0=NOW-20*DAY+s*1000;
    for(let j=0;j<20;j++) rows.push({e:'res', lid, ts:t0+j*60e3, ok:R()<acc?1:0, h:0});
    for(let j=0;j<per;j++){ const t=t0+DAY+j*36e5, rid='s'+(s*100+j).toString(16).padStart(16,'0'), arm=R()<hold?'hold':'bandit';
      const p0=0.3+0.5*acc, p=arm==='bandit'?p0-(o.harm?o.harm(acc):0):p0, y=R()<p?1:0, tp=o.tp?o.tp(s):'rk3:fig';
      rows.push({e:'agint', lid, rid, ts:t+1000});
      await store.put(AS.IX,{h:'sty|'+AS.day(t), r:rid, t, i:'why', st:arm==='hold'?'':'short', sa:arm, p:arm==='hold'?hold:+(0.25*(1-hold)).toFixed(4), done:1, rw:y, dv:s%2?'m':'d', tp}); } }
  return {store, rows}; }

test('терцили уровня: первые 20 самостоятельных сверок, ≥ 5; подсказка — не сверка; выжигание — до последней сверки уровня',()=>{
  const rows=[]; for(let j=0;j<25;j++) rows.push({e:'res', lid:'a', ts:j, ok:j<10?1:0, h:0}); rows.push({e:'res', lid:'a', ts:3.5, ok:1, h:2});
  for(let j=0;j<4;j++) rows.push({e:'gs', lid:'b', ts:j, ok:1});
  const lv=G.levels(rows); assert.equal(lv.get('a').n,20); assert.equal(lv.get('a').acc,0.5); assert.equal(lv.get('a').until,19); assert.equal(lv.has('b'),false,'меньше 5 сверок — без уровня');
  assert.equal(G.devOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'),'m'); assert.equal(G.devOf('Mozilla/5.0 (Windows NT 10.0)'),'d'); assert.equal(G.devOf(''),'na');
  assert.equal(G.topicOf('fig:3','rk3'),'rk3:fig'); assert.equal(G.topicOf('3:2:0','dz'),'dz'); assert.equal(G.topicOf('rk2:v1:2','rk3'),'rk2');
});

test('вред только у слабых → тревога по подгруппе lv:low, разрыв выгоды < 0; по умолчанию только тревога (без отката)',async()=>{
  const {store,rows}=await world({harm:acc=>acc<0.5?0.3:0});
  const r=await FR.night({store, now:NOW, rows, env:{}, B:300});
  assert.equal(r.alarm,true,JSON.stringify(r.style.breaker)); assert.ok(r.style.breaker.alarms.some(a=>a.key==='lv:low'));
  assert.ok(!r.style.breaker.alarms.some(a=>a.key==='lv:high'||a.key==='lv:mid'),'сильные и средние — без тревоги');
  assert.ok(r.style.gap.snips.hi<0,'разрыв слабые − сильные отрицателен: '+JSON.stringify(r.style.gap));
  assert.equal(r.rollback,undefined); assert.equal(await store.get('ag_cfg','brksub|style'),null,'без AGENT_BREAKER_SUB — отката нет');
  assert.match(FR.text(r),/ТРЕВОГА.*lv:low.*только тревога/);
  /* с флагом rollback — откат стиля; уровень на запросе неизвестен → всем ('*') */
  const r2=await FR.night({store, now:NOW, rows, env:{AGENT_BREAKER_SUB:'rollback'}, B:300});
  const off=(await store.get('ag_cfg','brksub|style')).off; assert.ok(off.includes('*'),JSON.stringify(off)); assert.deepEqual(r2.rollback,off);
});

test('вред 0 → тревоги нет, сводка «ok»; уровень по сверкам до показа (выжигание) не знает исхода',async()=>{
  const {store,rows}=await world({seed:2});
  const r=await FR.night({store, now:NOW, rows, env:{AGENT_BREAKER_SUB:'rollback'}, B:300});
  assert.equal(r.alarm,false,JSON.stringify(r.style.breaker)); assert.ok(r.style.breaker.tested>=3); assert.equal(r.rollback,undefined);
  assert.match(FR.text(r),/^Подгруппы: ok\./); const lo=r.style.gap.snips; assert.ok(lo.lo<0&&lo.hi>0,'разрыв ~ 0: '+JSON.stringify(lo));
});

test('n < 5 студентов: подгруппа не попадает в открытый журнал (ни название, ни число)',async()=>{
  const {store,rows}=await world({S:60, per:4, tp:s=>s<3?'rk3:rare':'rk3:fig'});
  const r=await FR.night({store, now:NOW, rows, env:{}, B:100}), g=r.style.groups.find(x=>x.dim==='tp'&&x.v==='rk3:rare');
  assert.ok(g&&g.small&&g.students===3,'в админской сводке есть, помечена малой'); const t=FR.text(r);
  assert.doesNotMatch(t,/rare/); assert.match(t,/скрыто малых подгрупп: 1/); assert.match(t,/tp:rk3:fig n=57/);
});

test('breaker.subgroups: n ≥ 100 и Бонферрони; вред в одной подгруппе → тревога, малая подгруппа не проверяется',()=>{
  const arm=(n,m,sd)=>({n, s:n*m, q:n*(m*m+sd*sd)});
  const g={'lv:low':{on:arm(180,0.40,0.2), hold:arm(20,0.60,0.2)}, 'lv:high':{on:arm(180,0.80,0.2), hold:arm(20,0.80,0.2)}, 'lv:mid':{on:arm(40,0.1,0.2), hold:arm(5,0.9,0.2)}};
  const r=BRK.subgroups(g); assert.equal(r.tested,2); assert.deepEqual(r.alarms.map(a=>a.key),['lv:low']);
  const z=BRK.subgroups({'lv:low':{on:arm(180,0.6,0.2), hold:arm(20,0.6,0.2)}}); assert.equal(z.alarms.length,0);
});

test('тень выкл → флаги и журнал бит-в-бит прежние; тень вкл → ответ тот же, запись в shp|ДЕНЬ без текста; потолок в сутки',async()=>{
  assert.deepEqual(LIVE.fromEnv({}),{rk3:true,dz:true,hold:0.10});
  assert.deepEqual(LIVE.fromEnv({AGENT_SHADOW_POLICY:'on', AGENT_SUB:'on'}),{rk3:true,dz:true,hold:0.10,sub:true,shadow:{cap:2000}});
  assert.equal(LIVE.fromEnv({AGENT_SHADOW_POLICY:'3'}).shadow.cap,3);
  const styler=()=>({pick:x=>({style:'steps', strat:'x', p:0.5, arm:'bandit', intent:x.intent}), log:async(d,e)=>{ logs.push(Object.assign({},d,e)); }, refresh:async()=>{}, repeat:async()=>{}}); let logs=[];
  const CR=require('crypto'), RB=CR.randomBytes;
  const run=async o=>{ logs=[]; let k=0; CR.randomBytes=n=>Buffer.alloc(n,++k); try{ return await run0(o); }finally{ CR.randomBytes=RB; } };
  const run0=async o=>{ const store=memoryStore(), lv=LIVE.create(Object.assign({store, now:()=>NOW, styler:styler()},o)), out=[];
    for(let i=0;i<4;i++){ const sh=await lv.begin({who:'u:1', key:'fig:'+i, cls:'why', q:'почему '+i, ua:'iPhone', mode:'try', src:'rk3'}); const txt=lv.apply(sh,'Первая фраза. Вторая фраза.');
      await lv.commit(sh,{src:'rk3'}); const f=lv.fields(sh,'rk3:fig:'+i); delete f.reply_id; out.push([txt,f]); }
    return {out, logs:logs.map(x=>{ const y=Object.assign({},x); delete y.rid; return y; }), shp:await store.query(AS.IX,'shp|'+AS.day(NOW))}; };
  const off=await run({}), on=await run({shadow:{cap:3}});
  assert.deepEqual(on.out,off.out,'студенту — тот же ответ'); assert.deepEqual(on.logs,off.logs,'журнал выбора стиля тот же (подгруппы — только с AGENT_SUB)');
  assert.equal(off.shp.length,0); assert.equal(on.shp.length,3,'потолок 3 в сутки');
  for(const x of on.shp){ assert.ok(x.a&&x.p>0&&x.p<=1&&Array.isArray(x.cands)&&x.cur==='hint_full'&&x.md==='coach'); assert.equal(x.q,undefined); assert.equal(x.text,undefined); assert.equal(x.who,undefined); assert.equal(x.dv,'m'); }
  /* таблицы политики не тронуты (тень только читает) */
  const st=memoryStore(); await SH.record(st,'s1',SH.ctxOf({mode:'try'}),{},{now:()=>NOW}); assert.equal((await st.scan('ag_dec')).length,0); assert.equal(await st.get('ag_cfg','main|n'),null);
  /* AGENT_SUB — dv/tp в строке журнала выбора */
  const sb=await run({sub:true}); assert.ok(sb.logs.every(x=>x.dv==='m'&&x.tp==='rk3:fig'));
});

test('тень через /api/rk3/ask: ответ тот же, что без тени (тот же стиль), строка тени есть; OPE тени честно сообщает о нарушении поддержки',async()=>{
  const {club}=require('./helpers'), RK3=require('../lib/rk3'), TU=require('../lib/rk3/tutor'), PX='https://api.proxyapi.ru/v1/chat/completions';
  const REPLY='Через точку A проводим горизонталь h. Её фронтальная проекция параллельна оси.';
  const net=async(url)=>url===PX?{status:200,json:{choices:[{message:{content:REPLY}}],usage:{prompt_tokens:10,completion_tokens:10}}}:null;
  const mk=async live=>{ const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:TU.fromEnv({PROXYAPI_KEY:'k',FOREIGN_AI:'on'}),live},net}); await c.owner();
    const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code; await c.yandex({id:'91',first_name:'Аня'},{who:'a'});
    assert.equal((await c.call('POST','/api/rk3/redeem',{code},{as:'a'})).status,200); return c; };
  const c=await mk(LIVE.fromEnv({AGENT_SHADOW_POLICY:'on'})); let n=0;
  for(let i=0;i<6;i++){ c.clock.t+=20*6e4; const r=await c.call('POST','/api/rk3/ask',{id:'fig',seed:5,k:1,q:'почему проводим горизонталь через A?',consent:true},{as:'a'});
    assert.equal(r.status,200); if(!r.data.reply_id) continue; n++;
    if(r.data.style===''&&(r.data.src==='model'||r.data.src==='cache')) assert.equal(r.data.answer,REPLY,'холдаут — текст модели как есть и с тенью');
    const x=await c.store.get(AS.IX,{h:'shp|'+AS.day(c.clock.t), r:r.data.reply_id}); assert.ok(x&&x.a&&x.src==='rk3'&&x.q===undefined); }
  assert.ok(n>=4);
  /* OPE тени: исходы по rid; журнал детерминированный → предупреждение о поддержке */
  const xs=await FR.shadowRows(c.store,c.clock.t,2), outs=new Map(xs.map((x,i)=>[String(x.r),i%2]));
  const o=FR.shadowOpe(xs,outs,{B:50}); assert.equal(o.rows,xs.length); assert.ok(o.overlap>=0&&o.overlap<=1); assert.ok(o.warnings.includes('support'),JSON.stringify(o.warnings)); assert.match(o.limits,/не идентифицируема/);
});
