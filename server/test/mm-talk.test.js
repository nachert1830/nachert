/* Мармелад ведёт беседу и на сервере: реплика о прошлом ответе — по теме беседы и другим способом, повтора подряд нет, в общий кэш не попадает
   (lib/mm/index.js, lib/marmelad.js, new/mm/talk.js, new/mm/ways.js). Модель подменена. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const MM=require('../lib/mm'), PK=require('../lib/tutor/pack'), MMD=require('../lib/marmelad'), RK3=require('../lib/rk3'), T=require('../lib/rk3/tutor');
const TK=require('../../new/mm/talk.js'), WY=require('../../new/mm/ways.js');
const PX='https://api.proxyapi.ru/v1/chat/completions';
function stub(reply){ const calls=[]; return {calls,net:async(url,o)=>{ if(url!==PX) return null; const b=JSON.parse(o.body); calls.push(b);
  const r=typeof reply==='function'?reply(b,calls.length):reply; return {status:200,json:{choices:[{message:{content:JSON.stringify(r)}}],usage:{prompt_tokens:1500,completion_tokens:120}}}; }}; }
const ON=MM.fromEnv({PROXYAPI_KEY:'test-key',FOREIGN_AI:'on'}), user=b=>b.messages[1].content;
const DEF='Нормаль — прямая, перпендикулярная касательной плоскости в точке касания.';
const H=[{q:'что такое нормаль',a:DEF}];
let ip=1; const ask=(c,b)=>c.call('POST','/api/mm/ask',Object.assign({consent:true},b),{ip:'10.7.0.'+(ip++)});

test('жалоба владельца: «объясни нормально» — не про нормаль; без темы и шага — уточнение без модели',async()=>{
  const s=stub({answer:'Нормаль — прямая.',topic:'gl:Нормаль'}), c=club({cfg:{mm:ON},net:s.net});
  for(const q of ['иди нахуй обьясняй нормально','нормально объясни, а не нормаль епта','не понял','проще','чего']){ const r=await ask(c,{q}); assert.equal(r.status,200,q); assert.equal(r.data.answer,MM.WHICH,q); assert.equal(r.data.way,'which'); }
  assert.equal(s.calls.length,0,'модель не нужна');
  const u=MM.retrieve('нормально прямо точно короче в общем',[],5); assert.ok(!u.length,'обманки ничего не находят: '+u.map(x=>x.id));
  assert.equal(MM.retrieve('как провести нормаль к поверхности',[],5)[0].id,'gl:Нормаль');
});

test('реплика: тема — из истории, способ — следующий, опора — «другими словами», злость — признать промах; общий кэш не тронут',async()=>{
  const s=stub((b,n)=>({answer:['Нормаль торчит из поверхности под прямым углом к ней.','Игла, воткнутая в мяч ровно, смотрит в центр мяча: это нормаль к сфере.','Прямой угол сохраняется с линией, параллельной плоскости проекций.','Нормаль строят по горизонтали и фронтали.'][(n-1)%4],topic:'gl:Нормаль'})), c=club({cfg:{mm:ON},net:s.net});
  const say=[['иди нахуй обьясняй нормально',[],'simple'],['все равно не вкурил',['simple'],'example'],['да блять',['simple','example'],'steps'],['хз',['simple','example','steps'],'ask']]; let hist=H.slice();
  for(const [q,used,way] of say){ const r=await ask(c,{q,hist,used,last:'gl:Нормаль'}); assert.equal(r.status,200); assert.equal(r.data.way,way,q); assert.ok(r.data.fu,q);
    const p=user(s.calls.at(-1)); assert.ok(p.includes('[gl:Нормаль]'),'тема беседы: '+q); assert.ok(p.includes('Проще: '+WY.of('gl:Нормаль').s),'опора'); assert.ok(p.includes('ПРЕДЫДУЩИЙ ОБМЕН'));
    assert.equal(/раздражён/.test(p),/нахуй|блять/.test(q),q); assert.ok(!TK.same(r.data.answer,hist.at(-1).a),'повтор: '+q); hist=hist.concat([{q,a:r.data.answer}]).slice(-4); }
  assert.equal((await c.store.scan('mmcache',()=>true)).length,0,'реплики в общий кэш не идут');
});

test('модель повторилась или промолчала — та же мысль готовыми словами, а не отписка и не «не знаю»',async()=>{
  const rep=stub({answer:DEF,topic:'gl:Нормаль'}), c=club({cfg:{mm:ON},net:rep.net}), X=WY.of('gl:Нормаль');
  let r=await ask(c,{q:'не понял',hist:H,last:'gl:Нормаль'}); assert.equal(r.data.answer,X.s); assert.equal(r.data.repeat,true); assert.equal(r.data.way,'simple');
  r=await ask(c,{q:'не понял',hist:H,last:'gl:Нормаль',used:['simple']}); assert.equal(r.data.answer,X.e); assert.equal(r.data.way,'example');
  const none=stub({answer:''}), c2=club({cfg:{mm:ON},net:none.net}); r=await ask(c2,{q:'а почему',hist:H,last:'gl:Нормаль'}); assert.equal(r.data.answer,X.w); assert.equal(r.data.verdict,'general');
  /* тема неизвестна — уточнение, но и оно не дважды подряд */
  const h=[{q:'фываолдж',a:MM.STUCK}]; r=await ask(c2,{q:'не понял',hist:h,page:{dz:'ng4',v:9,g:3,objects:[]}}); assert.ok(r.data.answer&&!TK.same(r.data.answer,MM.STUCK),r.data.answer);
});

test('любая цепочка реплик: подряд один и тот же ответ не приходит, даже если модель твердит одно',async()=>{
  const s=stub({answer:DEF,topic:'gl:Нормаль'}), c=club({cfg:{mm:ON,},net:s.net}), Q=['не понял','проще','бля','пример','а почему','короче','еще раз','это неправильно','ты не ответил','и что дальше','хз','объясни нормально'];
  let hist=H.slice(), used=[]; for(const q of Q){ const r=await ask(c,{q,hist,used,last:'gl:Нормаль'}); assert.equal(r.status,200,q); assert.ok(r.data.answer,q); assert.ok(!TK.same(r.data.answer,hist.at(-1).a),'повтор на «'+q+'»: '+r.data.answer); if(r.data.way) used=used.concat(r.data.way).slice(-4); hist=hist.concat([{q,a:r.data.answer}]).slice(-4); }
});

test('«не знаю» — с ближайшими темами; своя мысль шага у «Решаю сам», подробностей шага в опоре нет',async()=>{
  const s=stub({answer:''}), c=club({cfg:{mm:ON},net:s.net}); let r=await ask(c,{q:'какой толщины линия связи на эпюре по госту'}); assert.equal(r.data.verdict,'unknown'); assert.ok(r.data.near.length&&r.data.near.every(x=>x.id&&x.title),'темы рядом');
  const page={dz:'ng4',v:9,g:3,solo:true,objects:[]}, V=PK.variant('ng4','9').steps[2], idea=PK.stepAt('ng4','9',3,'idea').idea; r=await ask(c,{q:'не понял',page}); const p=user(s.calls.at(-1));
  assert.ok(!p.includes('[step:more]')&&!p.includes('('+'153,3')); assert.ok(r.data.answer&&idea.includes(r.data.answer.slice(0,30)),r.data.answer); assert.ok(!r.data.answer.includes(String(V.more||'').slice(0,40)||'—'));
});

test('окно РК3: «объясни нормально» понимается, та же лестница, повтора подряд нет; слова студента — в журнале',async()=>{
  assert.deepEqual(MMD.rkTalk({mode:'watch',q:'объясни нормально',hist:[]}).q,'не понял'); assert.equal(MMD.rkTalk({mode:'watch',q:'как провести нормаль',hist:[]}).q,'как провести нормаль');
  assert.equal(MMD.rkTalk({mode:'try',q:'бля не вкурил',hist:[{q:'не понял',a:'x'}]}).q,'не понял','«решаю сам» — своя лестница подсказок');
  for(const mode of ['watch','try']) for(const D of [['объясни нормально','иди нахуй обьясняй нормально','че','проще'],['короче','короче','а почему','а почему']]){
    const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv({})}}); await c.owner(); let hist=[];
    for(const q of D){ const r=await c.call('POST','/api/marmelad',{about:'rk3',id:'perp',seed:5,k:1,mode,q,hist,consent:true},{as:'anon'}); if(r.status===429) break; assert.equal(r.status,200,q); const a=r.data.answer; assert.ok(a,q);
      assert.ok(!/Нормаль\*\*/.test(a),q); if(hist.length) assert.ok(!TK.same(a,hist.at(-1).a),mode+' повтор на «'+q+'»: '+a.slice(0,80)); hist=hist.concat([{q,a}]).slice(-4); }
    if(D[0]==='объясни нормально') assert.ok((await c.store.scan('mmlog',x=>/обьясняй нормально/.test(x.q||''))).length,'журнал: слова студента'); }
});

test('поток РК3: порция, равная прошлому ответу, студенту не уходит',async()=>{
  const out=[], last='Из точки A опускаем перпендикуляр на прямую a, не меняя чертежа.', sse=x=>'event: delta\ndata: '+JSON.stringify({t:x})+'\n\n', done=x=>'event: done\ndata: '+JSON.stringify({answer:x})+'\n\n';
  const run=async(o,req)=>{ const a=o.q==='короче'?last:'Σ проходит через прямую a и перпендикулярна π₂.'; [sse(a),done(a)].forEach(x=>req.sse(x)); return {statusCode:200,body:sse(a)+done(a)}; };
  const r=await MMD.noRepeat({q:'короче',hist:[{q:'x',a:last}]},{sse:x=>out.push(x)},run); assert.ok(!out.join('').includes('перпендикуляр на прямую')); assert.ok(out.join('').includes('Σ проходит')); assert.ok(r.body.includes('Σ проходит'));
});

test('пакет сервера: общие файлы разговора внутри',()=>{ const F=require('../tools/deploy.js').packageFiles().map(x=>x[0]); for(const f of ['new/mm/talk.js','new/mm/ways.js','new/mm/smart.js']) assert.ok(F.includes(f),f); });
