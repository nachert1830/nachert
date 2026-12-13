/* Мармелад-2, механики вовлечения на пользу (server/lib/agent/coach/engage.js, policy/engage.js, ui.engage) и их проверка на двойнике
   (tools/agent/engage-power.js). Быстрые, без сети. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), path=require('path');
const {memoryStore}=require('../lib/store/memory');
const LR=require('../lib/agent/learner'), CO=require('../lib/agent/coach'), EN=require('../lib/agent/coach/engage'), PE=require('../lib/agent/policy/engage');
const U=require('../lib/agent/ui/contract');
const DAY=864e5, T0=Date.parse('2026-10-05T10:00:00Z');

/* фиктивный граф: KC a → b (b требует a), c, d, e (e требует c); темы x (a, b), y (c, d), z (e) */
const Q={'x:s1':['a'],'x:s2':['b'],'x:s5':['a','b'],'y:s3':['c'],'y:s4':['c','d'],'y:s6':['d'],'z:s7':['e'],'z:s8':['e']}, PRE={b:['a'], e:['c']};
const kg={qmatrix:r=>Q[r]||[], kcPrerequisites:k=>PRE[k]||[], kcs:()=>['a','b','c','d','e'], refs:()=>Object.keys(Q),
  node:id=>['a','b','c','d','e'].includes(id)?{id, title:'KC '+id, kc:true}:id.startsWith('err')?{id, title:'Ошибка '+id+'.'}:null};
const ITEMS=Object.keys(Q).map(ref=>({ref, kc:Q[ref], topic:ref.split(':')[0]}));
function mk(o){ const clock={t:T0}, store=memoryStore();
  const L=LR.create({qmatrix:kg.qmatrix, prerequisites:kg.kcPrerequisites, kcs:kg.kcs, store, now:()=>clock.t});
  return {L, C:CO.create(Object.assign({learner:L, kg, store},o||{})), clock, store}; }
let ck=0; const att=(ref,ok,t,x)=>Object.assign({sid:'s', ref, kind:'attempt', ok, t, check_id:'c'+(++ck), prov:'kernel'},x||{});

/* ── серии ── */
test('серия: считается только честно решённая задача (сам, без подсказки, серверное ядро); пропуск — молча с нуля, без угроз',()=>{
  const d=k=>T0+k*DAY;
  const ev=[att('x:s1',1,d(0)), att('x:s1',1,d(1)), att('x:s1',1,d(2),{assist:2}), att('x:s1',0,d(3)), att('x:s1',1,d(3),{prov:'browser-kernel'}),
    att('x:s1',1,d(5)), att('x:s1',1,d(6)), {sid:'s', ref:'x:s1', kind:'attempt', t:d(7), prov:'self', claim:1}, att('x:s1',1,d(7),{rc:1, kind:'predict'})];
  const s=EN.streakOf(ev,d(7));
  assert.equal(s.days,2,'5-й и 6-й день; 7-й — самоотчёт и «По памяти» не считаются; сегодня ещё не решал — серия жива');
  assert.equal(s.today,false); assert.equal(s.best,2);
  assert.equal(EN.streakOf(ev,d(9)).days,0,'пропуск — серия с нуля');
  assert.equal(EN.streakText({days:1}),null);
  const t=EN.streakText({days:3}); assert.match(t,/3 дн/); assert.ok(!PE.TEXT_BAN.test(t));
});

/* ── точки остановки ── */
test('стоп: только после честного успеха; освоение — не раньше 2-й задачи; усталость; дневная порция; уходящему не предлагаем',()=>{
  assert.equal(EN.stopPoint({ok:false, mastered:true, fatigue:true, n:9}).stop,false,'после ошибки — никогда');
  assert.equal(EN.stopPoint({ok:true, mastered:true, n:1}).stop,false,'первая задача дня — рано');
  const m=EN.stopPoint({ok:true, mastered:true, n:2, title:'KC a'}); assert.equal(m.why,'mastered'); assert.match(m.text,/KC a/);
  assert.equal(EN.stopPoint({ok:true, fatigue:true, n:1}).why,'tired');
  assert.equal(EN.stopPoint({ok:true, n:3, day:3}).why,'done');
  assert.equal(EN.stopPoint({ok:true, n:2, day:3}).stop,false,'иначе — продолжаем');
  assert.equal(EN.stopPoint({ok:true, fatigue:true, struggle:'leaving'}).stop,false);
  for(const f of Object.values(EN.STOP_TEXT)) assert.ok(!PE.TEXT_BAN.test(f('X')),f('X'));
});

test('стоп в coach: освоение KC этой честной попыткой (p пересёк порог); попытка с подсказкой — не повод',async()=>{
  const {L,C,clock}=mk();
  for(let i=0;i<14;i++) await L.record(att('x:s1',1,T0-14*DAY+i*DAY));
  clock.t=T0; let r=await C.stop('s',{now:T0, ref:'x:s1', n:2});
  assert.equal(r.stop,false,'без новой попытки — нечего');
  await L.record(att('x:s1',1,T0+60e3,{assist:2})); clock.t=T0+2*60e3;
  r=await C.stop('s',{now:clock.t, ref:'x:s1', n:2, fatigue:true}); assert.equal(r.stop,false,'с подсказкой — не уход на подъёме');
  await L.record(att('x:s1',1,T0+3*60e3)); clock.t=T0+4*60e3;
  r=await C.stop('s',{now:clock.t, ref:'x:s1', n:1, fatigue:true}); assert.equal(r.stop,true); assert.equal(r.why,'tired');
});

/* ── маска вызова ── */
test('маска вызова: не новичку, не при буксовании, уходе, усталости, прокликивании, подсказке',()=>{
  const ok={solved:20, kc_n:5};
  assert.equal(PE.bossWhy(ok),null);
  assert.equal(PE.bossWhy({solved:3}),'новичок');
  assert.equal(PE.bossWhy({solved:20, kc_n:1}),'новичок');
  for(const [k,v,w] of [['struggle','stuck','буксует'],['struggle','leaving','уходит'],['fatigue',1,'устал'],['gaming',1,'прокликивает'],['hint_open',1,'идёт подсказка']])
    assert.equal(PE.bossWhy(Object.assign({},ok,{[k]:v})),w);
});

test('вызов: переменное воспроизводимое расписание, не чаще раза в gap; задача — на давно встреченное, прогноз в [lo, hi]',async()=>{
  const run=async()=>{ const {L,C}=mk(); const t1=T0-10*DAY;
    for(let i=0;i<12;i++) await L.record(att(['x:s1','y:s3','x:s2'][i%3],i%4?1:0,t1+i*DAY/2));
    const out=[]; for(let i=0;i<40;i++) out.push(await C.boss('s',{now:T0+i*60e3, items:ITEMS})); return out; };
  const A=await run(), B=await run();
  assert.deepEqual(A,B,'то же расписание при тех же данных');
  const hits=A.map((x,i)=>x.ref?i:-1).filter(i=>i>=0);
  assert.ok(hits.length>=2&&hits.length<=14,'случайно, примерно rate: '+hits.length);
  for(let i=1;i<hits.length;i++) assert.ok(hits[i]-hits[i-1]>=EN.DEF.boss.gap,'не чаще раза в gap');
  for(const x of A.filter(x=>x.ref)){ assert.ok(Q[x.ref].every(k=>['a','b','c'].includes(k)),'только встреченные KC'); assert.ok(x.p>=EN.DEF.boss.lo&&x.p<=EN.DEF.boss.hi);
    assert.match(x.text,/отказаться/); assert.ok(!PE.TEXT_BAN.test(x.text)); }
  const {C}=mk(); assert.equal((await C.boss('s',{now:T0, items:ITEMS})).skip,'новичок');
  const {L:L2,C:C2}=mk(); for(let i=0;i<12;i++) await L2.record(att('x:s1',1,T0-10*DAY+i*DAY/2));
  assert.equal((await C2.boss('s',{now:T0, items:ITEMS, ctx:{fatigue:1}})).skip,'устал');
});

/* ── подборка недели ── */
test('подборка недели: слабые + скоро забываемые + одна разведка у границы знаний; детерминирована по (ученик, неделя)',async()=>{
  const {L,C}=mk(); const t1=T0-20*DAY;
  for(let i=0;i<16;i++) await L.record(att('x:s1',1,t1+i*DAY));   /* a — освоен прочно */
  for(let i=0;i<4;i++) await L.record(att('y:s3',0,T0-4*DAY+i*DAY));   /* c — слабый */
  const w=await C.weekly('s',{now:T0, items:ITEMS});
  const by=k=>w.items.filter(x=>x.why===k);
  assert.ok(by('weak').some(x=>x.kc==='c'),'слабый c');
  assert.equal(by('explore').length,1);
  const ex=by('explore')[0]; assert.ok(['b','d'].includes(ex.kc),'разведка — не встречался, опоры освоены (b ← a; d без опор; e ← c не освоен): '+ex.kc);
  assert.ok(w.items.every(x=>x.why!=='fade'||x.p_now>=0.8&&x.p_week<0.8));
  assert.ok(!w.items.some(x=>x.kc==='e'));
  assert.equal(new Set(w.items.map(x=>x.ref)).size,w.items.length,'задачи не повторяются');
  const sig=x=>x.items.map(i=>i.ref+'|'+i.why).join(',');
  assert.equal(sig(await C.weekly('s',{now:T0+3600e3, items:ITEMS})),sig(w),'та же неделя — та же подборка');
  assert.match(w.text,/Подборка недели/); assert.ok(!PE.TEXT_BAN.test(w.text));
  assert.equal(EN.isoWeek(Date.parse('2026-12-31T12:00:00Z')),'2026-W53');
  assert.equal(EN.isoWeek(Date.parse('2027-01-04T12:00:00Z')),'2027-W01');
});

/* ── итоги ── */
test('итоги: освоенные навыки, побеждённые ошибки (была ≥ 2 раз → после ≥ 2 честных успеха), рост θ_sp; никаких часов',async()=>{
  const {L,C}=mk(); const t1=T0-6*DAY;
  await L.record(att('x:s1',0,t1,{err:'err1'})); await L.record(att('x:s1',0,t1+DAY/4,{err:'err1'}));
  await L.record(att('y:s3',0,t1+DAY/3,{err:'err2'})); await L.record(att('y:s3',0,t1+DAY/2,{err:'err2'}));
  for(let i=0;i<10;i++) await L.record(att('x:s1',1,t1+DAY+i*DAY/2,{sp:1}));
  await L.record(att('y:s3',1,T0-DAY)); await L.record(att('y:s3',0,T0-DAY/2,{err:'err2'})); await L.record(att('y:s3',1,T0-DAY/4));
  const r=await C.recap('s',{from:t1-1, to:T0});
  assert.ok(r.mastered.some(x=>x.kc==='a'),'a освоен за неделю');
  assert.deepEqual(r.beaten.map(x=>x.err),['err1'],'err1 ушла; err2 вернулась — не побеждена');
  assert.equal(r.beaten[0].was,2);
  assert.ok(r.theta_sp.d>0,'θ_sp выросла');
  assert.equal(r.solved,12);
  const J=JSON.stringify(r); assert.ok(!/час|минут|hour|time_on/i.test(J),'итоги — не время на сайте');
  r.lines.forEach(l=>assert.ok(!PE.TEXT_BAN.test(l),l));
});

/* ── социальная норма ── */
test('норма: молчит при выборке < minN; доля по разным ученикам (дубли не считаются); округление до 5 %; без чисел из воздуха',async()=>{
  const N=EN.createNorm({store:memoryStore()});
  for(let i=0;i<29;i++) await N.record('u'+i,{kc:['a'], err:i<9?'err1':null, ok:i>=9});
  assert.equal(await N.line({kc:['a'], err:'err1'}),null,'29 < 30 — молчим');
  await N.record('u29',{kc:['a'], ok:true});
  for(let k=0;k<5;k++) await N.record('u0',{kc:['a'], err:'err1'});   /* один и тот же ученик — один раз */
  const l=await N.line({kc:['a'], err:'err1'});
  assert.equal(l.n,30); assert.equal(l.pct,30); assert.match(l.text,/30 % студентов/); assert.ok(!PE.TEXT_BAN.test(l.text));
  assert.equal(await N.line({kc:['a'], err:'err9'}),null,'ошибки не было ни у кого — молчим');
  assert.equal(await N.line({kc:['a']}),null);
  const N2=EN.createNorm({}); for(let i=0;i<40;i++) await N2.record('v'+i,{kc:['b'], err:i<2?'e':null});
  assert.equal(await N2.line({kc:['b'], err:'e'}),null,'5 % < minPct — редкая ошибка, норма не про неё');
  const rows=await (async()=>{ const st=memoryStore(), N3=EN.createNorm({store:st}); await N3.record('student-42',{kc:['a'], err:'e'}); return st.scan('ag_ix'); })();
  assert.ok(!JSON.stringify(rows).includes('student-42'),'id ученика в агрегате не хранится');
});

/* ── холодный старт ── */
test('холодный старт: только новому; адаптивно (верно — труднее), разные темы; стоп по n; стартовая граница',async()=>{
  const {L,C}=mk(); let r=await C.cold.start('s',{now:T0, items:ITEMS});
  assert.ok(r.id&&r.item&&r.max===EN.DEF.cold.n); assert.equal(r.hints,false);
  const seen=[]; let id=r.id, it=r.item, n=0, theta=0;
  while(it){ seen.push(it.ref); const b=EN.bOf(Math.max(...Q[it.ref].map(k=>(PRE[k]||[]).length)),EN.DEF.cold);
    const x=await C.cold.answer('s',{id, ref:it.ref, ok:1, now:T0+(++n)*30e3, items:ITEMS});
    if(x.state==='done'){ assert.equal(x.n,EN.DEF.cold.n); assert.ok(x.theta>0); assert.ok(x.frontier.includes('e'),'всё верно — граница дальше опор'); it=null; }
    else { assert.ok(x.theta>theta); theta=x.theta; it=x.item; } }
  assert.equal(new Set(seen).size,seen.length,'задания не повторяются');
  assert.ok(new Set(seen.slice(0,3).map(r=>r.split(':')[0])).size===3,'первые три — из разных тем');
  assert.deepEqual(await C.cold.answer('s',{id, ref:seen[0], ok:1, items:ITEMS}),{error:'no_session'});
  await L.record(att('x:s1',1,T0)); const {C:C2,L:L2}=mk(); await L2.record(att('x:s1',1,T0));
  assert.deepEqual(await C2.cold.start('s',{now:T0, items:ITEMS}),{error:'not_new'});
  /* время вышло (5 мин) — стоп раньше n */
  const {C:C3}=mk(); const r3=await C3.cold.start('s',{now:T0, items:ITEMS});
  const x3=await C3.cold.answer('s',{id:r3.id, ref:r3.item.ref, ok:0, now:T0+6*60e3, items:ITEMS}); assert.equal(x3.state,'done'); assert.equal(x3.n,1);
  /* адаптивно вниз: неверно — следующее не труднее */
  const st={theta:0, outs:[]}; EN.coldUpdate(st,0,false,EN.DEF.cold); assert.ok(st.theta<0);
});

/* ── флаги, награда, контракт ── */
test('флаги: известные механики; по умолчанию — по итогу двойника; механики не входят в награду и контекст политики',()=>{
  assert.deepEqual(PE.MECH.slice().sort(),Object.keys(PE.FLAGS).sort());
  assert.deepEqual(PE.flags({boss:1, bogus:1}),Object.assign({},PE.FLAGS,{boss:1}));
  const src=fs.readFileSync(path.join(__dirname,'../lib/agent/experience/reward.js'),'utf8');
  assert.ok(!/engage|streak|weekly|boss|recap/.test(src),'награда не знает о вовлечении');
  const pol=fs.readFileSync(path.join(__dirname,'../lib/agent/policy/index.js'),'utf8');
  assert.ok(!/streak|engage|weekly/.test(pol),'контекст политики — без серий и вовлечения');
  assert.ok(PE.TEXT_BAN.test('Не потеряй серию!')&&PE.TEXT_BAN.test('Осталось 5 минут')&&PE.TEXT_BAN.test('Ещё одну задачу?'));
});

test('ui.engage: выключенная механика — null; тексты с угрозами отбрасываются; только данные',()=>{
  const e={stop:{stop:true, why:'tired', text:EN.STOP_TEXT.tired()}, boss:{ref:'x:s1', text:'Вызов: задача без подсказок.'}, streak:{days:3, text:'3 дн. подряд'},
    norm:{pct:30, text:'Это место путают 30 % студентов'}, weekly:{items:[{ref:'x:s1', why:'weak', title:'KC a', p_now:0.3}], text:'Подборка недели: 1'}, recap:{lines:['Освоено: «a».','Не потеряй серию!']},
    cold:{n:2, max:5, item:{ref:'y:s3'}}};
  const def=U.engage(Object.assign({},e,{flags:{}}));
  for(const k of PE.MECH) if(!PE.FLAGS[k]) assert.equal(def[k],null,k);
  const zero=Object.fromEntries(PE.MECH.map(m=>[m,0])), off=U.engage(Object.assign({},e,{flags:zero}));
  for(const k of PE.MECH) assert.equal(off[k],null,k);
  const on=U.engage(Object.assign({},e,{flags:Object.fromEntries(PE.MECH.map(m=>[m,1]))}));
  assert.equal(on.stop.why,'tired'); assert.equal(on.boss.hints,false); assert.equal(on.streak.days,3); assert.equal(on.norm.pct,30);
  assert.deepEqual(on.weekly.items,[{ref:'x:s1', why:'weak', title:'KC a'}]); assert.deepEqual(on.recap.lines,['Освоено: «a».']); assert.equal(on.cold.item.ref,'y:s3');
  assert.equal(U.engage(Object.assign({},e,{flags:{streak:1}, streak:{days:9, text:'Срочно! Серия сгорит'}})).streak,null);
  const rp=U.reply({decision:{action:'attempt', candidates:[]}, text:'x', engage:Object.assign({},e,{flags:Object.assign({},zero,{stop:1})})});
  assert.equal(rp.engage.stop.why,'tired'); assert.equal(rp.engage.boss,null);
  assert.equal(U.reply({decision:{action:'attempt'}, text:'x'}).engage,null);
});

/* ── двойник ── */
test('двойник: модель вовлечения и механики работают; вызов — только не новичку; без eng — поле eng отсутствует',async()=>{
  const SIM=require('../lib/agent/sim');
  const all=Object.fromEntries(PE.MECH.map(m=>[m,1]));
  const r=await SIM.run({seed:7, hyp:'bastani', students:8, weeks:2, plan:true, beh:true, eng:all, report:false});
  const E=r.final.eng; assert.ok(E.days>0&&E.opens>0&&E.sessions===E.days);
  assert.ok(E.cold.students>=1&&E.cold.n>=E.cold.students); assert.ok(E.weekly.sets>0);
  assert.ok(E.opens<=E.days*4+E.cold.n,'не больше maxOpen задач за приход (лента не бесконечна)');
  assert.ok(r.final.exam_at>0&&r.final.exam_at<1);
  const r0=await SIM.run({seed:7, hyp:'bastani', students:4, weeks:1, plan:true, report:false});
  assert.equal(r0.final.eng,undefined);
});

test('предрегистрация engage-power: замороженный план, решающее правило, плечи по одной механике',()=>{
  const EP=require('../../tools/agent/engage-power.js'), P=EP.PREREG;
  assert.ok(Object.isFrozen(P)); assert.equal(P.date,'2026-12-12'); assert.ok(P.students>=200&&P.seeds>=20);
  assert.deepEqual(P.hyps,['bastani','flat','worked','null']); assert.equal(P.noWorse,-0.01); assert.equal(P.better,0); assert.equal(P.B,4000);
  assert.deepEqual(EP.MECH,PE.MECH);
  for(const m of EP.MECH) assert.deepEqual(EP.ARMS[m],{[m]:1});
  assert.deepEqual(EP.ARMS.off,{});
  /* решающее правило: «не хуже» на каждой гипотезе И объединённая нижняя граница > 0 */
  const mk=(h,s,d)=>({hyp:h, seed:s, off:{exam_at:0.5, reward:0.5}, on:{exam_at:0.5+d, reward:0.5}});
  const good=[], mixed=[];
  for(let s=1;s<=20;s++) for(const h of P.hyps){ good.push(mk(h,s,0.01+0.001*(s%3))); mixed.push(mk(h,s,h==='null'?-0.03+0.001*(s%3):0.02+0.001*(s%3))); }
  const A=EP.analyze(good), D=EP.decide(A,EP.pooled(good)); assert.equal(D.on,true);
  const A2=EP.analyze(mixed), D2=EP.decide(A2,EP.pooled(mixed)); assert.equal(D2.pooledBetter,true); assert.equal(D2.noWorse,false); assert.equal(D2.on,false);
  const A3=EP.analyze(good.filter(p=>p.hyp!=='null')); assert.equal(EP.decide(A3,EP.pooled(good)).on,false,'нет гипотезы — нет решения');
});

test('флаги по умолчанию = итог предрегистрированного прогона (engage-power → RESULT)',()=>{
  const EP=require('../../tools/agent/engage-power.js'), F=require('../lib/agent/policy/engage').FLAGS;
  for(const m of EP.MECH) assert.strictEqual(F[m], EP.RESULT[m].on, m);
  assert.strictEqual(EP.RESULT.on.on, 1); assert.ok(EP.RESULT.on.lo>EP.PREREG.better);
  for(const m of EP.MECH) if(EP.RESULT[m].on) assert.ok(EP.RESULT[m].lo>EP.PREREG.better, m);
});
