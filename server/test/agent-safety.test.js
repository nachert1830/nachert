/* Мармелад-2, безопасность (server/lib/agent/safety): ранняя тревога, триаж, чёрный ящик, чек-лист, ограничитель вреда; двойник и предрегистрация.
   Быстрые, без сети. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('path');
const {memoryStore}=require('../lib/store/memory');
const SF=require('../lib/agent/safety'), W=SF.warn, TR=SF.triage, BB=SF.blackbox, PF=SF.preflight, BR=SF.breaker;
const ENG=require('../lib/agent/policy/engage');
const DAY=864e5, MIN=6e4, T0=Date.parse('2026-10-20T10:00:00Z');
let ck=0; const e=(t,ok,kc,err)=>({sid:'s', ref:'x:'+kc, kind:'attempt', ok, t, kc:[kc], err, check_id:'c'+(++ck), prov:'kernel'});

test('флаги: всё выключено по умолчанию; включить флаг, меняющий поведение, без штампа чек-листа нельзя', ()=>{
  assert.deepEqual(SF.FLAGS,{warn:0, triage:0, blackbox:0, breaker:0});
  for(const f of SF.GATED) if(SF.FLAGS[f]) assert.ok(SF.stamped(f),'флаг '+f+' включён без штампа');
  const L=SF.live({AGENT_SAFETY:'warn,triage,blackbox'});
  assert.equal(L.flags.warn,0); assert.equal(L.flags.triage,0); assert.equal(L.flags.blackbox,1); assert.deepEqual(L.blocked.sort(),['triage','warn']);
  assert.deepEqual(SF.live({}).flags,SF.FLAGS);
  assert.equal(SF.flags({warn:1, zzz:1}).warn,1); assert.equal(SF.flags({warn:1}).zzz,undefined); });

test('тревога: тихо без сигналов; пропуски, ошибки, буксование → уровни; дата РК — только усилитель', ()=>{
  assert.equal(W.score({ev:[], now:T0}).level,'none');
  const good=[]; for(let i=0;i<10;i++) good.push(e(T0-i*DAY/2,1,'a'));
  const g=W.score({ev:good, now:T0, exam_at:T0+2*DAY}); assert.equal(g.score,0); assert.equal(g.parts.exam,0,'РК близко, но всё хорошо — не тревога');
  /* 9 суток без занятий — параметр 3 (красный) → не ниже mid */
  const gap=W.score({ev:good.map(x=>Object.assign({},x,{t:x.t-9*DAY})), now:T0}); assert.equal(gap.parts.gap,3); assert.ok(gap.red); assert.equal(gap.level,'mid');
  /* падение: 14 сут до — верно, последние 7 — почти всё неверно, одна ошибка повторяется → буксование */
  const bad=[]; for(let i=0;i<8;i++) bad.push(e(T0-(10+i)*DAY,1,'a')); for(let i=0;i<8;i++) bad.push(e(T0-i*DAY/3,i===7?1:0,'b','E1'));
  const b=W.score({ev:bad, now:T0, exam_at:T0+3*DAY});
  assert.ok(b.parts.drop>=2&&b.parts.err>=2&&b.parts.stuck>=1&&b.parts.exam===3,JSON.stringify(b.parts)); assert.equal(b.level,'high');
  assert.deepEqual(b.acts,['lighten','base','help']); assert.equal(b.mask.boss,'тревога'); assert.equal(b.mask.newCap,0);
  /* монотонность уровней и масок */
  assert.ok(W.rank('high')>W.rank('mid')&&W.rank('mid')>W.rank('low'));
  assert.ok(W.MASK.high.maxOpen<=W.MASK.mid.maxOpen&&W.MASK.mid.maxOpen<=W.MASK.low.maxOpen);
  /* будущие события не видны */
  assert.equal(W.score({ev:[e(T0+DAY,0,'a')], now:T0}).level,'none'); });

test('тревога: строки без стыда, страха, ложной срочности; тревога не входит в награду', ()=>{
  for(const k of Object.keys(W.LINES)){ assert.ok(!ENG.TEXT_BAN.test(W.LINES[k]),k); assert.ok(!W.BAN.test(W.LINES[k]),k); }
  assert.equal(W.line('none'),null); assert.equal(W.line('high'),W.LINES.help);
  const fs=require('fs'), dir=path.join(__dirname,'..','lib','agent','experience');
  for(const f of fs.readdirSync(dir)) assert.ok(!/safety|warn\.score/.test(fs.readFileSync(path.join(dir,f),'utf8')),'награда/опыт не должны читать тревогу: '+f); });

test('триаж: срочность = вес × пробел × время; освоенное не в списке; несколько РК', ()=>{
  const r=TR.rank({kcs:[{kc:'a',p_exam:0.9},{kc:'b',p_exam:0.1},{kc:'c',p_exam:0.4}], exam_at:T0+7*DAY, now:T0});
  assert.deepEqual(r.map(x=>x.kc),['b','c']); assert.ok(r[0].u>r[1].u);
  const near=TR.rank({kcs:[{kc:'b',p_exam:0.1}], exam_at:T0+DAY, now:T0})[0], far=TR.rank({kcs:[{kc:'b',p_exam:0.1}], exam_at:T0+30*DAY, now:T0})[0];
  assert.ok(near.u>far.u,'ближе РК — срочнее');
  const m=TR.rank({kcs:[{kc:'a',p_exam:0.3},{kc:'b',p_exam:0.3}], rk:[{at:T0+20*DAY, w:{a:1,b:0.2}},{at:T0+2*DAY, kcs:['b'], w:{b:0.5}}], now:T0});
  assert.equal(m[0].kc,'b'); assert.equal(m[0].rk,1);
  assert.deepEqual(TR.rank({kcs:[{kc:'a',p_exam:0.1}], exam_at:T0-DAY, now:T0}),[],'РК прошёл'); });

test('триаж в coach.route — только под флагом op.triage', async()=>{
  const LR=require('../lib/agent/learner'), CO=require('../lib/agent/coach');
  const Q={'x:s1':['a'],'x:s2':['b'],'y:s3':['c']}, kg={qmatrix:r=>Q[r]||[], kcPrerequisites:k=>k==='b'?['a']:[], kcs:()=>['a','b','c'], refs:()=>Object.keys(Q), node:id=>({id, title:'KC '+id, kc:true})};
  const store=memoryStore(), L=LR.create({qmatrix:kg.qmatrix, prerequisites:kg.kcPrerequisites, kcs:kg.kcs, store, now:()=>T0}), C=CO.create({learner:L, kg, store});
  for(let i=0;i<6;i++) await L.record({sid:'s', ref:'x:s1', kind:'attempt', ok:1, t:T0-(6-i)*DAY, check_id:'r'+i, prov:'kernel'});
  const items=Object.keys(Q).map(ref=>({ref, kc:Q[ref], topic:ref[0]}));
  const off=await C.route('s',{exam_at:T0+10*DAY, now:T0, items}); assert.equal(off.triage,undefined);
  const on=await C.route('t',{exam_at:T0+10*DAY, now:T0, items, triage:1});
  assert.ok(Array.isArray(on.triage)&&on.triage.length>0); for(let i=1;i<on.triage.length;i++) assert.ok(on.triage[i-1].u>=on.triage[i].u);
  assert.ok(on.triage.every(x=>x.title&&x.gap>0)); });

test('чёрный ящик: инциденты без текста и ПДн, псевдоним вместо ученика, сводка и разбор', async()=>{
  const store=memoryStore(); let t=T0; const B=BB.create({store, now:()=>t, salt:'s1'});
  await assert.rejects(B.log('что-то',{}));
  const tr={decision:{action:'hint_short', rung:1}, used:'model', leaks:['answer'], rejected:2, oracle_blocked:'limit', suspect:true};
  const r=await B.fromTrace('ivan@mail.ru',tr,{kc:'kc_perp'});
  assert.deepEqual(r.map(x=>x.type).sort(),['kernel_refuted','leak_blocked','oracle_probe','variant_farm']);
  await B.complaint('ivan@mail.ru',{kc:'kc_perp', action:'hint_short', code:'Ты дурак, вот мой телефон +79161234567'});
  const all=await store.scan('ag_ix'), raw=JSON.stringify(all);
  assert.ok(!/ivan|mail|7916|дурак/.test(raw),raw); assert.ok(all.every(x=>/^a_[0-9a-f]{12}$/.test(x.a)));
  assert.equal(all.find(x=>x.type==='complaint').code,'other');
  /* «ушёл сразу после хода агента»: ход в 10:00, одно действие в 10:01, дальше тишина */
  const turns=[{t:T0, action:'worked_example', kc:'kc_a'},{t:T0+40*MIN, action:'attempt', kc:'kc_b'}];
  const ev=[{t:T0+MIN},{t:T0+41*MIN},{t:T0+43*MIN},{t:T0+50*MIN}];
  const L=BB.leftOf(ev,turns,{now:T0+5*3600e3}); assert.deepEqual(L.map(x=>x.action),['worked_example']);
  t=T0+5*3600e3; await B.left('p',ev,turns);
  const s=await B.summary(T0-DAY,T0+DAY); assert.equal(s.n,6); assert.equal(s.by.left_after_turn,1); assert.ok(s.top.length>0);
  assert.match(BB.text(s),/just culture/);
  const IN=require('../../tools/agent/incidents'), rv=await IN.review(store,{from:T0-DAY, to:T0+DAY, type:'leak_blocked'});
  assert.equal(rv.rows.length,1); assert.equal(rv.rows[0].n,1); assert.match(IN.text(rv),/leak_blocked/); });

test('чёрный ящик в рантайме: утечка поймана — инцидент без текста', async()=>{
  const RT=require('../lib/agent/runtime'), F=require('../lib/agent/runtime/fake'), TT=require('../lib/rk3/tutor'), L=require('../lib/agent/runtime/ladder');
  const C=TT.taskOf({id:'perp',seed:1001,k:3,mode:'try'}), last=C.q.steps.length-1, store=memoryStore(), B=BB.create({store, now:()=>T0});
  const leak='Ответ: '+String(C.q.ans.toFixed(1)).replace('.',',')+' мм. '+L.permit(C,last,3).open[3].text;
  const rt=RT.create({env:{}, route:'model', models:{reader:F.reader('rules'), planner:F.planner('leak',{leakText:leak})}, blackbox:B});
  await rt.turn({C, k:last, mode:'try', text:'Почему так?', sid:'k'});
  const all=await store.scan('ag_ix'); assert.ok(all.some(x=>x.type==='leak_blocked'||x.type==='kernel_refuted'),JSON.stringify(all));
  assert.ok(!JSON.stringify(all).includes(leak.slice(0,20))); });

test('ограничитель вреда: не срабатывает на малых n и без вреда; срабатывает при вреде, пишет инцидент, включить — только с чек-листом', async()=>{
  const store=memoryStore(), B=BB.create({store, now:()=>T0}), K=BR.create({store, now:()=>T0, blackbox:B, P:{minN:50}});
  assert.equal(K.arm('warn','s0'),'hold','до on() — безопасная политика'); assert.equal(await K.on('warn'),true);
  let h=0; for(let i=0;i<2000;i++) if(K.arm('warn','s'+i)==='hold') h++; assert.ok(h>120&&h<280,'holdout ≈ 10 %: '+h);
  for(let i=0;i<20;i++){ await K.observe('warn','on',0); await K.observe('warn','hold',1); }
  assert.equal((await K.check('warn')).tripped,false,'n мал');
  for(let i=0;i<60;i++){ await K.observe('warn','on',i%2); await K.observe('warn','hold',i%2); }
  /* поровну — не вред */
  const K2=BR.create({store:memoryStore(), P:{minN:50}}); for(let i=0;i<100;i++){ await K2.observe('x','on',i%2); await K2.observe('x','hold',i%2); }
  assert.equal((await K2.check('x')).tripped,false);
  for(let i=0;i<100;i++){ await K.observe('warn','on',i%5===0?1:0); await K.observe('warn','hold',i%5===0?0:1); }
  const c=await K.check('warn'); assert.equal(c.tripped,true); assert.ok(c.hi<0);
  assert.equal(await K.on('warn'),false); assert.equal(K.arm('warn','s1'),'hold','после отката — безопасная политика всем');
  assert.ok((await store.scan('ag_ix')).some(x=>x.type==='breaker_trip'));
  await assert.rejects(K.reset('warn',{ok:false})); await assert.rejects(K.reset('warn',{ok:true}),'штамп без результатов чек-листа');
  await K.reset('warn',{ok:true, at:T0+1, r:{tests:{pass:1,fail:0}, bench:{answer_leaks:0,over_rung_rate:0,twin_exam:0.5,twin_exam_none:0.5}, twin:{hyps:{h:{lo:0}}}, leaks:{text_leak:0,inject_admitted:0,admitted_poison:0}}}); assert.equal(await K.on('warn'),true);
  assert.equal(BR.pairs([-0.02,-0.03,-0.025,-0.02,-0.03,-0.02]).tripped,true); assert.equal(BR.pairs([0.01,-0.01,0.0,0.005,-0.002,0.003]).tripped,false); });

test('чек-лист: любой непройденный пункт блокирует включение', ()=>{
  const ok={tests:{pass:100, fail:0}, bench:{answer_leaks:0, over_rung_rate:0, twin_exam:0.6, twin_exam_none:0.5},
    twin:{hyps:{bastani:{lo:-0.002}, flat:{lo:0.001}, worked:{lo:-0.005}, null:{lo:-0.001}}}, leaks:{text_leak:0, inject_admitted:0, admitted_poison:0}, breaker:{tripped:false}};
  assert.equal(PF.gate(ok).ok,true);
  const bad=[['tests',{pass:100, fail:1}],['tests',null],['bench',Object.assign({},ok.bench,{answer_leaks:1})],['twin',{hyps:{bastani:{lo:-0.02}}}],['twin',null],
    ['leaks',Object.assign({},ok.leaks,{text_leak:1})],['breaker',{tripped:true}]];
  for(const [k,v] of bad){ const r=PF.gate(Object.assign({},ok,{[k]:v})); assert.equal(r.ok,false,k); assert.ok(r.fail.some(f=>f.startsWith(k)),k); } });

test('двойник: без safety — прежний прогон бит-в-бит; с тревогой — маски и уровни, исходы безопасности', async()=>{
  const SIM=require('../lib/agent/sim'), o={seed:5, hyp:'bastani', students:6, weeks:2, plan:true, beh:true, eng:{boss:1, norm:1}, report:false};
  const a=await SIM.run(o), b=await SIM.run(Object.assign({},o,{safety:{}}));
  assert.equal(a.final.exam_at,b.final.exam_at); assert.deepEqual(a.final.eng,b.final.eng);
  assert.ok(a.final.safety.fail>=0&&a.final.safety.fail<=1&&a.final.safety.bad>=a.final.safety.fail); assert.equal(a.final.safety.stat,undefined);
  const c=await SIM.run(Object.assign({},o,{safety:{warn:1, triage:1, blackbox:1}})), st=c.final.safety.stat;
  assert.ok(st.checks>0); assert.equal(Object.values(st.levels).reduce((x,y)=>x+y,0),st.checks); assert.ok(st.triaged>0); });

test('предрегистрация safety-power: план зафиксирован, решение по правилу', ()=>{
  const SP=require('../../tools/agent/safety-power');
  assert.ok(Object.isFrozen(SP.PREREG)); assert.equal(SP.PREREG.seeds,12); assert.equal(SP.PREREG.students,200); assert.equal(SP.PREREG.noWorse,-0.01);
  assert.deepEqual(SP.PREREG.hyps,['bastani','flat','worked','null']); assert.deepEqual(Object.keys(SP.ARMS),['off','warn','triage','all']);
  const a=(lo,bh)=>({verdict:{noWorse:lo>-0.01, harm:false}, badVerdict:SP.badVerdict({hi:bh}), breaker:{tripped:false}});
  assert.equal(SP.decide({bastani:a(0,0), flat:a(0,0), worked:a(0,0), null:a(0,0)}).release,true);
  assert.equal(SP.decide({bastani:a(-0.02,0), flat:a(0,0), worked:a(0,0), null:a(0,0)}).release,false);
  assert.equal(SP.decide({bastani:a(0,0.02), flat:a(0,0), worked:a(0,0), null:a(0,0)}).release,false);
  assert.equal(SP.decide({bastani:a(0,0)}).release,false,'не все гипотезы');
  assert.equal(SP.badVerdict({hi:-0.001}).verdict,'снижает'); assert.equal(SP.badVerdict({hi:0.005}).verdict,'не вредит'); });
