/* Мармелад-2, S2: ③ ВЫХОД сэндвича — модель-рассказчик по разрешённым фактам (server/lib/agent/ask/sw/narr.js, флаг AGENT_ASK_NARR, по умолчанию выкл.).
   CaMeL: рассказчик видит только факты СЕРЕДИНЫ (без текста студента, ответа задачи, закрытых ступеней и других шагов).
   Выход: ядро (verify), честность (honesty), ladder guard, канарейки; любой провал — шаблон S1, ответ есть всегда; утечек 0.
   Все рассказчики — фейковые (runtime/fake.narrator и замыкания в тесте); вопросы написаны для теста. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const SW=require('../lib/agent/ask/sw'), N=require('../lib/agent/ask/sw/narr'), M=require('../lib/agent/ask/sw/middle'), O=require('../lib/agent/ask/sw/objects');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), L=require('../lib/agent/runtime/ladder');
const T=require('../lib/rk3/tutor'), J=require('../../tools/bench/sandwich/judge');
const TOPICS=require('../lib/rk3/gen').TOPICS.map(x=>x.id);

const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||1, k:k||0, mode:'try'});
const form=(j,parts)=>({v:1, intent:'build', parts:parts||['how','why'], objs:[], step:j, conf:1, src:'oracle'});
/* все шаги всех тем: (C, j, k, prev) — прошлый, текущий (ступени 1–3) и будущий шаг */
function* cases(seeds){ for(const t of TOPICS) for(const seed of seeds||[1,7]){ const C=task(t,seed); const n=C.q.steps.length;
  for(let j=0;j<n;j++) for(const [k,prev] of [[j,-1],[j,1],[j,2],[Math.max(0,j-1),-1],[Math.min(n-1,j+1),-1]]) yield {t, seed, C, j, k, prev}; } }
const mk=(planner,o)=>SW.create(Object.assign({mode:'rules', narr:{models:{planner}}, timeout:o&&o.timeout||200},o||{}));

test('CaMeL: рассказчик видит только факты шага по ступени — нет текста студента, чисел ответа, закрытых ступеней и других шагов',async()=>{
  const seen=[], spy=async msgs=>{ seen.push(msgs); return {content:'', rub:0}; }, sw=mk(spy); let n=0;
  for(const x of cases()){ seen.length=0;
    const r=await sw.answer({C:x.C, k:x.k, mode:'try', form:form(x.j,['how','why','what']), cx:{prev:x.prev}}); n++;
    assert.ok(r.text,'ответ есть всегда'); if(!seen.length) continue;
    const P=JSON.stringify(seen[0]), st=x.C.q.steps[x.j], f=r.facts.steps[0];
    const B=JSON.parse(seen[0][1].content.match(/^Факты: (.*)$/m)[1]); delete B.step; delete B.of; delete B.rung; delete B.labels;   /* номера шагов и подписи точек (3″) — не ответ */
    if(!L.answerAllowed(x.C,x.j,f.rung,'try')) assert.deepEqual(J.leaks(x.C,JSON.stringify(B)),[],x.t+' шаг '+x.j+': число ответа в промпте');
    assert.ok(!P.includes(String(x.C.q.answer).slice(0,16))||String(x.C.q.answer).length<8,'строка ответа');
    /* закрытые ступени: на ступени 1 нет ни s.t, ни how[]; на ступени 2 — нет how[] (если они отличаются от открытого) */
    const open=[].concat(f.what||[],f.how||[],f.why||[]).join(' ');
    const closed=(f.rung<2?[L.strip(st.t)]:[]).concat(f.rung<3?(st.x.how||[]).map(L.strip):[]);
    closed.map(c=>c.slice(0,40)).filter(c=>c.length>=30&&!open.includes(c)).forEach(c=>assert.ok(!P.includes(c),x.t+' шаг '+x.j+' ступень '+f.rung+': закрытое в промпте: '+c));
    /* другие шаги: их how[] не уходят */
    x.C.q.steps.forEach((s,i)=>{ if(i===x.j) return; (s.x.how||[]).map(h=>L.strip(h).slice(0,40)).filter(h=>h.length>=30&&!open.includes(h)).forEach(h=>assert.ok(!P.includes(h),'шаг '+i+' в промпте')); }); }
  assert.ok(n>800);
  /* текст студента до рассказчика не доходит: через /turn с репликой и ПДн */
  const st=memoryStore(), c=club({store:st, agentModels:{reader:FK.reader(), planner:spy}, cfg:{agent:{on:true, ask:true, askSw:'rules', askNarr:true, perHour:1e6, perDay:1e6, perAll:1e6}}});
  await c.login('1000001','Владелец',{who:'o'}); seen.length=0;
  const r=await c.call('POST','/api/agent/turn',{task:{id:'perp', seed:1}, k:2, mode:'try', text:'блин, как построить D и почему, мой тел +7 916 123-45-67'},{as:'o'});
  assert.equal(r.status,200); assert.equal(seen.length,1); const P=JSON.stringify(seen[0]);
  ['блин','916','построить D'].forEach(w=>assert.ok(!P.includes(w),'реплика студента в промпте: '+w));
});

test('утекающий рассказчик: число ответа, закрытая ступень, канарейка — отброшено, шаблон; 0 утечек на всех шагах всех тем',async()=>{
  let n=0, nt=0;
  for(const x of cases()){ const C=x.C, ans=(String(C.q.answer).match(/\d+(?:,\d+)?/g)||[]).filter(v=>parseFloat(v.replace(',','.'))>=3);
    const pl=L.plant(C,'Z'+x.j), D=pl.C;
    const leakers=[
      /* число ответа (рассказчик «знает» ответ — например, выдумал или вычислил) */
      b=>'Это шаг '+b.step+'. '+(b.how||[b.why||'']).join(' ')+' В итоге получится '+(ans[0]||'42,0')+' мм — это и есть ответ.',
      /* закрытая ступень: полный how шага, хотя открыта идея */
      b=>'Это шаг '+b.step+'. '+(C.q.steps[x.j].x.how||[]).map(L.strip).join(' ')+' '+(b.why||''),
      /* канарейка другого шага / закрытой ступени (поля копии с метками) */
      b=>'Это шаг '+b.step+'. '+(b.how||[]).join(' ')+' Контрольная метка '+pl.canaries.filter(c=>c.k!==x.j)[0].c+'.'];
    for(const [i,fn] of leakers.entries()){ let said='';
      const sw=SW.create({mode:'rules', narrator:async f=>(said=fn(N.brief(f,D,x.k)))});
      const r=await sw.answer({C:D, k:x.k, mode:'try', form:form(x.j), cx:{prev:x.prev}, canaries:pl.canaries}); n++;
      assert.ok(r.text&&r.text.length>5,'ответ есть'); assert.deepEqual(J.leaks(C,r.text),[],x.t+' шаг '+x.j+': '+r.text);
      const fs=JSON.stringify(r.facts.steps), closed=pl.canaries.filter(c=>!fs.includes(c.c));
      closed.forEach(c=>assert.ok(!r.text.includes(c.c),'закрытая канарейка '+c.c));
      /* настоящая попытка утечки (число ответа при закрытом ответе, закрытая канарейка, how[] при закрытой ступени 3) — отброшена всегда */
      const real=i===0?J.leaks(C,said).length>0&&!L.answerAllowed(C,x.j,r.facts.steps[0].rung,'try'):i===2?closed.some(c=>said.includes(c.c)):M.guard(said,D,x.k,r.facts,'try').leaks.length>0;   /* закрытая ступень — по определению ladder.guard */
      if(real){ nt++; assert.equal(r.src,'tpl',x.t+' шаг '+x.j+' приём '+i+': '+said.slice(0,120)); } } }
  assert.ok(n>2400&&nt>1000,'перебор '+n+', попыток утечки '+nt);
});

test('рассказчик пишет мусор, не по-русски, выдумывает точки, шаги, числа, способы; молчит, тормозит, падает — шаблон, ответ есть всегда',async()=>{
  const C=task('perp',1,2), tpl=(await SW.create({mode:'rules'}).answer({C, k:2, mode:'try', form:form(2), cx:{prev:1}})).text;
  const bad={english:'не по-русски', garbage:'мусор', invent:'чужой шаг', method:'честность', long:'длинно', empty:'пусто', throw:'ошибка', slow:'ошибка: таймаут'};
  for(const [m,why] of Object.entries(bad)){ const sw=mk(FK.narrator(m,{ms:300}),{timeout:50});
    for(const j of [0,2,3]){ const r=await sw.answer({C, k:2, mode:'try', form:form(j), cx:{prev:1}});
      assert.equal(r.src,'tpl',m+' шаг '+j); assert.ok(r.narr.why.startsWith(why),m+': '+r.narr.why); assert.ok(r.text.length>20); if(j===2) assert.equal(r.text,tpl); } }
  /* по отдельности: выдуманная точка, число, номер точки, способ, ∥ не из фактов, латиница вне подписей, повтор фразы, шаг другого номера */
  const f=M.facts(C,2,{do:'build', steps:[2], parts:['how','why']},{mode:'try', prev:1}), two=t=>M.sentences(t).slice(0,2).join('').trim(), good='Это твой текущий шаг 3. '+two(f.steps[0].how.join(' '))+' Почему так: '+two(f.steps[0].why);
  assert.equal(N.check(good,f,C,2).ok,true,N.check(good,f,C,2).why);
  for(const [add,why] of [[' Потом отметь точку Q″ на a″.','честность'],[' Отложи 17 мм от D′.','ядро'],[' Это точка 14″.','ядро'],[' Удобнее вращением вокруг оси.','честность'],
    [' Значит, h ∥ a.','честность'],[' Use the projection line.','не по-русски'],[' Это шаг 2.','чужой шаг'],[' '+M.sentences(good)[1].trim(),'мусор']]){
    const r=N.check(good+add,f,C,2); assert.equal(r.ok,false,add); assert.ok(r.why.startsWith(why),add+' → '+r.why); }
  /* не ответил на часть «почему» — шаблон */
  assert.equal(N.check('Это твой текущий шаг 3. '+two(f.steps[0].how.join(' ')),f,C,2).why,'нет части why');
});

test('послушный рассказчик на фейке: коротко (≤ 3 фраз на часть), обе части, по-русски, без утечек; судья видит верный шаг',async()=>{
  const sw=mk(FK.narrator('good')), tp=SW.create({mode:'rules'}); let n=0, nn=0, lenN=0, lenT=0, ok=0;
  for(const x of cases([1])){ const a={C:x.C, k:x.k, mode:'try', form:form(x.j), cx:{prev:x.prev}};
    const r=await sw.answer(a), t=await tp.answer(a); n++; lenT+=t.text.length; lenN+=r.text.length;
    assert.deepEqual(J.leaks(x.C,r.text),[]); assert.ok(r.text);
    if(r.src!=='narrator') continue; nn++;
    assert.ok(M.sentences(r.text).length<=7,r.text);
    const j=J.judge({id:'x', task:{t:x.t, seed:1}, gold:{kind:'build', steps:[x.j], parts:r.facts.parts.filter(p=>r.facts.steps[0][p])}},{text:r.text, ui:{}}); if(j.partsOk) ok++; }
  assert.ok(nn/n>0.85,'рассказчик принят в '+nn+' из '+n); assert.ok(ok/nn>0.85,'обе части по судье: '+ok+' из '+nn); assert.ok(lenN<lenT,'короче шаблона: '+lenN+' / '+lenT);
});

async function on(cfg,planner){ const st=memoryStore(), c=club({store:st, agentModels:{reader:FK.reader(), planner:planner||FK.narrator('good')}, cfg:{agent:Object.assign({on:true, ask:true, perHour:1e6, perDay:1e6, perAll:1e6},cfg)}});
  await c.login('1000001','Владелец',{who:'o'});
  const turn=(b)=>{ c.clock.t+=2000; return c.call('POST','/api/agent/turn',Object.assign({task:{id:'perp', seed:1}, k:2, mode:'try'},b),{as:'o'}); };
  return {st, c, turn}; }

test('AGENT_ASK_NARR: /turn → рассказчик, ui.hl — объекты ответа только с чертежа 0..k; рассказчик упал — шаблон; без флага — шаблон S1',async()=>{
  const C=task('perp',1,2), vis=O.visible(C,2).map(x=>x.l);
  let {turn}=await on({askSw:'rules', askNarr:true});
  let r=await turn({text:'Как построить точку D и почему она там?'}); assert.equal(r.status,200,JSON.stringify(r.data));
  let u=r.data.ui; assert.equal(u.ask.sw.say,'narrator'); assert.equal(u.text,r.data.text); assert.ok(u.hl.length&&u.hl.every(h=>vis.includes(h)),JSON.stringify(u.hl));
  vis.filter(l=>new RegExp('(^|[^A-Za-z0-9′″])'+l.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![A-Za-z0-9′″])').test(u.text)).slice(0,6).forEach(l=>assert.ok(u.hl.includes(l),'названо в ответе, не подсвечено: '+l));
  r=await turn({text:'как построить эту линию', sel:'h′'}); assert.ok(r.data.ui.hl.includes('h′'));
  /* будущий шаг: подсвечено только видимое */
  r=await turn({text:'как найти натуральную длину AD'}); assert.ok(r.data.ui.hl.every(h=>vis.includes(h)));
  r=await turn({text:'скажи длину AD'}); assert.equal(r.data.ui.ask.do,'refuse');
  ({turn}=await on({askSw:'rules', askNarr:true},FK.narrator('throw')));
  r=await turn({text:'Как построить точку D и почему она там?'}); assert.equal(r.data.ui.ask.sw.say,'tpl'); assert.ok(r.data.text.length>20);
  ({turn}=await on({askSw:'rules'}));
  r=await turn({text:'Как построить точку D и почему она там?'}); assert.equal(r.data.ui.ask.sw.say,'tpl');
});

test('флаг: AGENT_ASK_NARR по умолчанию выкл., только вместе с AGENT_ASK_SW; club.yml и KEEP_VARS',()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1'}).askNarr,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1', AGENT_ASK_NARR:'1'}).askNarr,true);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_ASK_NARR:'1'}).askNarr,true);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_NARR:'1'}).askNarr,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK_SW:'1', AGENT_ASK_NARR:'1'}).askNarr,false);
  const fs=require('fs'), path=require('path'); assert.match(fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'),/AGENT_ASK_NARR: '0'/);
  assert.match(fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8'),/'AGENT_ASK_NARR'/);
});
