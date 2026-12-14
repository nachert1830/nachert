/* Шторка Мармелада-2 (new/shtorka.js) — логика без DOM на фейковом Marmelad.
   (а) агент выкл. — шторки нет; (б) ask:0 — вопросы не уходят, предложения и кнопки агента есть; (в) ask:1 — вопрос в Marmelad.ask,
   кнопка — act + turn; (г) агент сам открывает только до half; (д) согласие — только при bridge:1 и снято, если stale; (е) ui → вид. node --test tests/shtorka.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const S=require('../new/shtorka.js');
const P={t:'perp', seed:1001, k:0, hard:false, mode:'try'};
function fakeM(cfg,o){ o=o||{}; const log=[], subs=[]; const rec=n=>(...a)=>{ log.push([n,...a]); return 1; };
  const M={log, subs, cfg:async()=>cfg, here:()=>o.noHere?null:P, onUi:cb=>subs.push(cb),
    open:rec('open'), close:rec('close'), pos:rec('pos'), act:rec('act'), offer:rec('offer'), recall:rec('recall'), rate:rec('rate'),
    agree:rec('agree'), revoke:rec('revoke'), consent:async()=>o.consent||null,
    ask:async(p,x)=>{ log.push(['ask',p,x]); return o.reply===undefined?{text:'ok', ui:{}}:o.reply; },
    turn:async b=>{ log.push(['turn',b]); return {text:'ok', ui:{}}; }};
  M.emit=ui=>subs.forEach(f=>f(ui)); return M; }
const tick=()=>new Promise(r=>setImmediate(r));

test('(а) агент выкл.: ничего не включается, onUi не подписан, вызовы молчат', async()=>{
  for(const c of [{agent:0, ask:0, bridge:0}, null]){ const M=fakeM(c), A=S.create({M});
    assert.equal(await A.init(),false); assert.equal(M.subs.length,0);
    A.open('self'); assert.equal(A.send('привет'),null); assert.equal(A.act('hint_idea'),null);
    assert.equal(A.state().pos,'closed'); assert.deepEqual(M.log,[]); }
});

test('(б) ask:0: поле вопроса закрыто, но предложения и кнопки агента работают', async()=>{
  const M=fakeM({agent:1, ask:0, bridge:0}), A=S.create({M}); assert.equal(await A.init(),true);
  assert.equal(A.state().ask,false); assert.equal(A.send('С чего начать?'),null);
  assert.ok(!M.log.some(x=>x[0]==='ask'),'вопрос не ушёл');
  M.emit({state:'offer', offer:{mo:'stuck', text:'Застрял? Подскажу идею.', act:'hint_idea'}});
  assert.equal(A.state().offer.text,'Застрял? Подскажу идею.');
  A.open('offer'); await tick();
  assert.deepEqual(M.log.map(x=>x[0]),['open','pos','offer','turn']);
  assert.equal(M.log[3][1].offer,'stuck'); assert.equal(A.state().pos,'half');
  M.emit({state:'open', text:'Посмотри на след.', buttons:[{act:'hint_idea', label:'Идея'}, {act:'x'}]});
  const last=A.state().log.at(-1); assert.deepEqual(last.buttons,[{act:'hint_idea', label:'Идея'}],'кнопки без подписи отброшены');
  await A.act('hint_idea'); assert.deepEqual(M.log.slice(-2).map(x=>x[0]),['act','turn']);
  assert.deepEqual(M.log.at(-1)[1],{task:{id:'perp', seed:1001}, k:0, mode:'try', act:'hint_idea'});
});

test('(в) ask:1: вопрос уходит в Marmelad.ask; без шага — не уходит; пустой ответ — ошибка', async()=>{
  const M=fakeM({agent:1, ask:1, bridge:0}), A=S.create({M}); await A.init(); A.open('self');
  const r=await A.send('  С чего начать?  ');
  assert.ok(r); const a=M.log.find(x=>x[0]==='ask'); assert.equal(a[2].text,'С чего начать?'); assert.deepEqual(a[1],P);
  assert.equal(A.state().log.at(-1).who,'me');
  await A.topic('sled'); assert.deepEqual(M.log.at(-1)[2],{topic:'sled'});
  const M2=fakeM({agent:1, ask:1}, {noHere:true}), A2=S.create({M:M2}); await A2.init();
  assert.equal(A2.send('?'),null,'шаг неизвестен — вопрос не уходит');
  const M3=fakeM({agent:1, ask:1}, {reply:null}), A3=S.create({M:M3}); await A3.init(); await A3.send('?'); assert.equal(A3.state().err,true);
});

test('(г) агент открывает сам только до half; full — только студент; Esc/крестик закрывают с событиями', async()=>{
  const M=fakeM({agent:1, ask:1}), A=S.create({M}); await A.init();
  M.emit({state:'open', pos:'full', text:'Подсказка'}); assert.equal(A.state().pos,'half');
  A.size('full'); assert.equal(A.state().pos,'full'); A.close('esc'); assert.equal(A.state().pos,'closed');
  assert.deepEqual(M.log.filter(x=>x[0]==='pos').map(x=>x[2]+'>'+x[3]),['half>full','full>closed']);
  assert.equal(M.log.find(x=>x[0]==='close')[3],'esc');
  M.emit({silent:true, state:null}); assert.equal(A.state().log.length,1,'тишина — ничего не рисуем');
});

test('(д) согласие: только при bridge:1; снято, пока студент не поставил; stale — снято', async()=>{
  let M=fakeM({agent:1, ask:1, bridge:0}, {consent:{on:true, cur:'v1', text:'т'}}), A=S.create({M}); await A.init(); A.open('self'); await tick();
  assert.equal(A.state().consent,null);
  M=fakeM({agent:1, ask:1, bridge:1}, {consent:{on:false, cur:'v2', text:'Текст согласия'}}); A=S.create({M}); await A.init(); A.open('self'); await tick();
  assert.deepEqual(A.state().consent,{on:false, cur:'v2', text:'Текст согласия'});
  A.agree(true); assert.deepEqual(M.log.at(-1),['agree','v2']); A.agree(false); assert.deepEqual(M.log.at(-1),['revoke']);
  M=fakeM({agent:1, bridge:1}, {consent:{on:true, stale:true, cur:'v3'}}); A=S.create({M}); await A.init(); A.open('self'); await tick();
  assert.equal(A.state().consent.on,false,'текст обновился — галочка снова снята');
});

test('(е) view: recall, уточнение, оценка; серверный текст — строки, лишнее отброшено', ()=>{
  const v=S.view({state:'recall', text:'', recall:{q:'Что уже есть?', options:[{id:'a', text:'h1'}, {id:'z', text:'?'}]}, choices:[{topic:'t1', label:'Про след'}], did:'d1', ask:{rate:true}});
  assert.deepEqual(v.recall,{q:'Что уже есть?', options:[{id:'a', text:'h1'}]}); assert.equal(v.rate,'d1'); assert.equal(v.choices.length,1);
  assert.equal(S.view({state:'open', text:{html:'<b>'}}),null,'не строка — не рисуем');
  assert.equal(S.view(null),null);
  assert.deepEqual(S.body({t:'perp', seed:3, k:1, hard:true, mode:'watch'},{text:'?'}),{task:{id:'perp', seed:3, hard:true}, k:1, mode:'watch', text:'?'});
});
