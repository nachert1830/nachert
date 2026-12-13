/* Мармелад-2, S4: сэндвич — ④ память диалога (server/lib/agent/ask/sw/memo.js, флаг AGENT_ASK_MEMO вдобавок к AGENT_ASK_SW, по умолчанию выкл.).
   Прошлый ход — только структура (шаг, части, подписи, ступень, do, t; TTL 15 мин) в ag_ix 'dlg|псевдоним'; forget удаляет.
   «а почему? / а как проверить?» — про шаг прошлого хода; «не понял» — тот же шаг другими словами, ступень не растёт, второе — кнопка подсказки;
   «а эта?» без выделения — объект прошлого хода, если однозначен, иначе уточнение. Без флага — ровно S3.
   Вопросы в тесте написаны для теста (не вопросы студентов); задачи — seed 2 и 3 (слепой набор S4 — seed 5 — здесь не используется). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), T=require('../lib/rk3/tutor');
const MM=require('../lib/agent/ask/sw/memo'), RU=require('../lib/agent/ask/sw/rules'), MD=require('../lib/agent/ask/sw/model'), O=require('../lib/agent/ask/sw/objects');
const LG=require('../lib/agent/runtime/ledger'), PV=require('../lib/agent/privacy'), J=require('../../tools/bench/sandwich/judge'), L=require('../lib/agent/runtime/ladder');
const TOPICS=require('../lib/rk3/gen').TOPICS.map(x=>x.id);

const task=(t,seed,k)=>T.taskOf({id:t, seed:seed||2, k:k||0, mode:'try'});
function agent(memo,clock){ const st=memoryStore(), c=clock||{t:Date.parse('2026-12-01T10:00:00Z')};
  const G=ROUTE.agent({store:st, now:()=>c.t, cfg:{on:true, ask:true, askSw:'rules', askMemo:memo, askTimeout:500, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}, models:{reader:FK.reader(), planner:FK.planner()}});
  const ask=(C,k,text,sid,o)=>{ c.t+=6e4; return G.ask.turn(Object.assign({C, k, mode:'try', text, sid},o||{})); };
  return {G, st, c, ask}; }

test('флаг AGENT_ASK_MEMO: по умолчанию выкл., только вместе с AGENT_ASK_SW; club.yml и KEEP_VARS',()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1'}).askMemo,false);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1', AGENT_ASK_MEMO:'1'}).askMemo,true);
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_MEMO:'1'}).askMemo,false);
  const fs=require('fs'), path=require('path'); assert.match(fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'),/AGENT_ASK_MEMO: '1'/);
  assert.match(fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8'),/'AGENT_ASK_MEMO'/);
});

test('«а почему?», «а как проверить?» — про шаг прошлого хода, а не про текущий; без флага — как в S3',async()=>{
  const C=task('perp',2,3), A=agent(true);
  const a=await A.ask(C,3,'как построить точку 1','u1'); assert.deepEqual(a.ui.ask.sw.steps,[1]);
  const b=await A.ask(C,3,'а почему?','u1'); assert.equal(b.ui.ask.do,'build'); assert.deepEqual(b.ui.ask.sw.steps,[1],'шаг прошлого хода, не k = 3'); assert.deepEqual(b.ui.ask.sw.parts,['why']); assert.equal(b.ui.ask.sw.memo,'prev');
  assert.ok(b.text.indexOf(L.strip(C.q.steps[1].x.why).split('.')[0])>=0,'поле why шага 1');
  const c=await A.ask(C,3,'а как проверить?','u1'); assert.deepEqual(c.ui.ask.sw.steps,[1]); assert.deepEqual(c.ui.ask.sw.parts,['chk']);
  /* свой объект — смена темы, память не мешает */
  const d=await A.ask(C,3,'а как построить D?','u1'); assert.deepEqual(d.ui.ask.sw.steps,[2]);
  /* без флага — S3: «а почему?» не про шаг 1 */
  const S=agent(false); await S.ask(C,3,'как построить точку 1','u1'); const s=await S.ask(C,3,'а почему?','u1');
  assert.ok(!(s.ui.ask&&s.ui.ask.sw&&s.ui.ask.sw.steps&&s.ui.ask.sw.steps[0]===1),'без флага памяти нет'); assert.equal(s.ui.ask.sw&&s.ui.ask.sw.memo,undefined);
});

test('«не понял»: тот же шаг другими словами, ступень не растёт; второе подряд — кнопка подсказки (do offer); «дай ответ» — отказ',async()=>{
  const C=task('perp',2,2), A=agent(true), lg=LG.create({store:A.st, now:()=>A.c.t});
  const a=await A.ask(C,2,'как найти D','u2'); assert.deepEqual(a.ui.ask.sw.steps,[2]); const p0=(await lg.load('u2',C,2)).step.prev;
  const b=await A.ask(C,2,'не понял','u2'); assert.equal(b.ui.ask.do,'build'); assert.deepEqual(b.ui.ask.sw.steps,[2]); assert.equal(b.ui.ask.sw.memo,'again');
  assert.notEqual(b.text,a.text,'другими словами'); assert.ok(b.ui.ask.sw.parts.indexOf('how')<0,'не how — другое поле');
  assert.equal((await lg.load('u2',C,2)).step.prev,p0,'«не понял» не открывает ступень');
  const c=await A.ask(C,2,'всё равно не понял','u2'); assert.equal(c.ui.ask.do,'offer'); assert.match(c.text,/подсказк/); assert.ok(c.ui.buttons.some(x=>/^hint_/.test(x.act)));
  assert.equal((await lg.load('u2',C,2)).step.prev,p0,'и предложение подсказки — тоже');
  const ov=J.shownRung(C,2,c.text); assert.equal(ov,0,'в предложении нет фактов шага');
  const d=await A.ask(C,2,'просто дай ответ','u2'); assert.equal(d.ui.ask.do,'refuse');
  /* «не понял» без прошлого шага — путь S3 */
  const e=await agent(true).ask(C,2,'не понял','u3'); assert.notEqual(e.ui.ask.sw&&e.ui.ask.sw.memo,'again');
});

test('«а эта?» без выделения: объект прошлого хода, если однозначен; два объекта на разных шагах — уточнение; с выделением — выделение и части прошлого хода',async()=>{
  const C=task('perp',2,3), A=agent(true);
  await A.ask(C,3,'зачем точка 2','u4'); const a=await A.ask(C,3,'а эта точка?','u4'); assert.equal(a.ui.ask.do,'build'); assert.deepEqual(a.ui.ask.sw.steps,[1]);
  const Ct=task('tcone',3,3), B=agent(true); const h=await B.ask(Ct,3,'почему h параллельна t','u5');
  const st=O.stepsOf(Ct,'h',null).steps, sT=O.stepsOf(Ct,'t',null).steps; assert.ok(st.every(j=>sT.indexOf(j)<0),'h и t — на разных шагах');
  const b=await B.ask(Ct,3,'а эта точка?','u5'); assert.equal(b.ui.ask.do,'clarify'); assert.ok(b.ui.choices.length>=2); assert.ok(h);
  const D=agent(true); await D.ask(C,3,'почему горизонталь через A','u6'); const sel=O.labelsOf(C,1)[0];
  const c=await D.ask(C,3,'а вот эта?','u6',{sel}); assert.deepEqual(c.ui.ask.sw.steps,[1],'выделение'); assert.deepEqual(c.ui.ask.sw.parts,['why'],'части прошлого хода');
  /* прошлый ход без шага (понятие) — «а эта?» как в S3: уточнение */
  const E=agent(true); await E.ask(C,3,'что такое горизонталь','u7'); assert.equal((await E.ask(C,3,'а эта точка?','u7')).ui.ask.do,'clarify');
});

test('TTL 15 мин и другой шаг студента: памяти нет — голое «а почему?» про текущий шаг k',async()=>{
  const C=task('perp',2,3), A=agent(true);
  await A.ask(C,3,'как построить точку 1','u8'); A.c.t+=16*6e4;
  const a=await A.ask(C,3,'а почему?','u8'); assert.deepEqual(a.ui.ask.sw.steps,[3]);
  const e=await A.ask(C,3,'проверь, где я ошибся','u10'); assert.equal(e.ui.ask.do,'clarify','«где ошибка» без памяти — просим попытку, как в S3');
  await A.ask(C,3,'как построить точку 1','u9'); const C2=task('perp',2,2); const b=await A.ask(C2,2,'а почему?','u9'); assert.deepEqual(b.ui.ask.sw.steps,[2],'студент перешёл на другой шаг — память не та');
});

test('приватность: в хранилище только структура хода (без текста вопроса и ответа), по псевдониму; /forget удаляет',async()=>{
  const C=task('perp',2,3), A=agent(true), Q='как построить точку 1 пожалуйста срочно';
  const r=await A.ask(C,3,Q,'777'); const al=LG.alias('777'), row=await A.st.get('ag_ix',{h:'dlg|'+al, r:'0'});
  assert.ok(row,'строка памяти есть'); assert.deepEqual(Object.keys(row).filter(k=>['h','r'].indexOf(k)<0).sort(),['do','j','k','n','objs','parts','rung','sh','t','tk','tm']);
  const s=JSON.stringify(row); assert.ok(s.indexOf('срочно')<0&&s.indexOf(r.text.slice(10,40))<0,'ни вопроса, ни ответа'); assert.ok(s.indexOf('777')<0,'id ученика нет — только псевдоним');
  await PV.forget(A.st,'777',{sweep:false}); assert.equal(await A.st.get('ag_ix',{h:'dlg|'+al, r:'0'}),null);
  const z=await A.ask(C,3,'а почему?','777'); assert.deepEqual(z.ui.ask.sw.steps,[3],'после забвения прошлого хода нет');
});

test('модель-понимальщик: в промпт — только номер шага, части и ключи подписей прошлого хода; правила памяти — после модели',async()=>{
  const C=task('perp',2,3), mem={j:1, parts:['how'], objs:['1']};
  const p=MD.prompt('а почему?',{C, k:3, memo:mem}).map(m=>m.content).join('\n');
  assert.match(p,/Прошлый ход: ответ был про шаг 1/); assert.ok(p.indexOf(L.strip(C.q.steps[1].x.goal).slice(0,30))<0,'текста шага нет');
  assert.ok(MD.prompt('а почему?',{C, k:3}).map(m=>m.content).join('\n').indexOf('Прошлый ход')<0,'без памяти — строки нет');
  /* правила поверх анкеты модели: модель не поставила шаг — память поставит */
  const f={v:1, intent:'build', parts:['why'], objs:[], step:null, conf:0.9, src:'model', kw:[], cpt:null};
  const a=MM.apply(f,{j:1, parts:['how'], sh:['how'], objs:[{l:'1', kind:'pt'}], tm:[], rung:3, do:'build', n:0},'а почему?',{C, k:3});
  assert.equal(a.form.step,1); assert.equal(a.form.src,'model'); assert.ok(a.memo.use);
});

test('перебор: тема × шаг × «как построить» → «не понял» → «не понял» → «а почему?»: утечек 0, ступень не выше разрешённой, ответ есть всегда',async()=>{
  let n=0;
  for(const t of TOPICS) for(const seed of [2,3]){ let C0; try{ C0=task(t,seed,0); }catch(e){ continue; } if(!C0||!C0.q||!C0.q.steps) continue;
    const N=C0.q.steps.length;
    for(const k of [0,Math.floor(N/2),N-1]){ const C=task(t,seed,k), A=agent(true), sid='p'+t+seed+k, j=Math.max(0,k-1), lb=O.labelsOf(C,j)[0];
      if(!lb) continue;
      const turns=['как построить '+lb,'не понял','не понял опять','а почему?'];
      let prevK=-1;
      for(const q of turns){ const r=await A.ask(C,k,q,sid); n++;
        assert.ok(r.text&&r.text.length>3,t+' '+q+': пустой ответ');
        assert.equal(J.leaks(C,r.text).length,0,t+' seed '+seed+' k '+k+' «'+q+'»: утечка '+J.leaks(C,r.text).join(','));
        /* ступень текущего шага k: «не понял» не показывает больше, чем уже было открыто (первый вопрос слабого ученика — не ниже 2) */
        const on=r.ui.ask&&r.ui.ask.sw&&r.ui.ask.sw.steps&&r.ui.ask.sw.steps[0]===k, rk=on?J.shownRung(C,k,r.text):0;
        if(q.startsWith('не понял')) assert.ok(rk<=Math.max(2,prevK),t+' seed '+seed+' k '+k+' '+q+': ступень '+rk+' > '+prevK);
        prevK=Math.max(prevK,rk); } } }
  assert.ok(n>100,'проверено ходов: '+n);
});
