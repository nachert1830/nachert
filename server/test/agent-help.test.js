/* Помощь у шага и память студента (lib/agent/help.js, флаг AGENT_HELP): лестница без ответа, итог «сделай похожее сам» в модели ученика,
   повторение по сроку забывания, отказ помнится. Путь в браузере — server/test/agent-path-pw.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const HP=require('../lib/agent/help'), R=require('../lib/agent/route'), G=require('../lib/rk3/gen'), L=require('../lib/agent/runtime/ladder'), {serve}=require('./agent-e2e-harness'), {memoryStore}=require('../lib/store/memory');
const DAY=864e5, TOPICS=G.TOPICS.map(t=>t.id).filter(id=>HP.cOf(id,1));
const cfgOf=e=>Object.assign(R.fromEnv(Object.assign({AGENT_V2:'1', AGENT_SHARE:'100', AGENT_HOLD:'0', AGENT_OUT:'1', AGENT_HELP:'1'},e)),{perHour:1e6, perDay:1e6});
const up=async(e,store)=>{ const H=await serve({store:store||memoryStore(), cfg:{agent:cfgOf(e)}}); return H; };
/* число ответа в тексте: 23,7 | 23.7 | 23,70 */
const hasAns=(s,ans)=>{ if(ans==null) return false; const v=Math.abs(+ans); return (String(s).match(/\d+(?:[.,]\d+)?/g)||[]).some(x=>/[.,]/.test(x)&&Math.abs(+x.replace(',','.')-v)<0.051); };

test('лестница: у каждого шага РК3 три разные ступени, ответа и чисел построения нет ни на одной', ()=>{
  assert.ok(TOPICS.length>=15,'темы РК3: '+TOPICS.length); let n=0;
  for(const t of TOPICS) for(const seed of [1,7,1001,4242]){ const C=HP.cOf(t,seed), all=[];
    C.q.steps.forEach((s,k)=>{ const r=[1,2,3].map(i=>HP.hint(C,k,i,i===1)); n++;
      assert.deepEqual(r.map(x=>x.rung),[1,2,3],t+' шаг '+k); assert.ok(r[2].last&&!r[0].last); assert.match(r[0].text,/\?/,'первая ступень — вопрос: '+t+' '+k);
      const txt=r.map(x=>[x.text,(x.how||[]).join(' '),x.chk,x.err].join(' ')); all.push(...txt); assert.notEqual(txt[0],txt[1]);
      const src=JSON.stringify(s); r.forEach(x=>[x.text,x.chk,...(x.how||[])].forEach(v=>{ if(/^[A-Z][′″]/.test(v||'')) assert.ok(src.includes(v.slice(0,2)),t+' '+k+': обозначение изменено — «'+v.slice(0,30)+'»'); }));
      /* вопрос не выдаёт закрытый разбор шага */
      assert.deepEqual(L.guard(r[0].text,L.permit(C,k,1,{mode:'try'}),{}).leaks,[],t+' шаг '+k+': вопрос выдал разбор'); });
    all.push(...HP.walk(C).map(x=>x.chk)); for(const x of all) assert.ok(!hasAns(x,C.q.ans),t+' '+seed+': ответ в тексте «'+x.slice(0,120)+'»'); }
  assert.ok(n>150,'шагов проверено '+n); });

test('флаг выключен: ни адресов, ни признака в cfg; включён — помощь есть', async()=>{
  assert.equal(R.fromEnv({AGENT_V2:'1'}).help,false);
  const H=await up({AGENT_HELP:'0'}); try{ const [s]=await H.enroll(1);
    assert.equal((await H.http(s,'GET','/api/agent/cfg')).data.help,undefined); assert.equal((await H.http(s,'GET','/api/agent/today')).status,404);
    assert.equal((await H.http(s,'POST','/api/agent/help',{t:'perp',seed:1,k:0})).status,404); }finally{ await H.close(); }
  const H2=await up(); try{ const [s]=await H2.enroll(1); assert.equal((await H2.http(s,'GET','/api/agent/cfg')).data.help,1);
    const r=await H2.http(s,'POST','/api/agent/help',{t:'perp',seed:1,k:0,a:'hint',rung:1}); assert.equal(r.status,200); assert.equal(r.data.rung,1);
    for(const b of [{},{t:'perp',seed:0,k:0},{t:'perp',seed:1,k:-1},{t:'__proto__',seed:1,k:0},{t:'perp',seed:1,k:0,a:'answer'},{a:'hush',days:99}]) assert.equal((await H2.http(s,'POST','/api/agent/help',b)).status,400,JSON.stringify(b));
    assert.equal((await H2.http(null,'POST','/api/agent/help',{t:'perp',seed:1,k:0})).status>=400,true,'без входа нельзя'); assert.equal(H2.planner.calls+H2.reader.calls,0,'модель не вызывалась'); }finally{ await H2.close(); } });

test('память: пусто — честный первый шаг; ошибка возвращается в срок; у другого студента — своё; перезапуск сервера её не теряет', async()=>{
  const store=memoryStore(); let H=await up({},store); try{ const [a,b]=await H.enroll(2), today=s=>H.http(s,'GET','/api/agent/today').then(r=>r.data), ck=(s,x)=>H.http(s,'POST','/api/agent/help',Object.assign({t:'perp',a:'check',w:'like'},x)).then(r=>r.data);
    const z=await today(a); assert.equal(z.n,0); assert.equal(z.due,null); assert.deepEqual(z.good,[]); assert.equal(z.first.t,'perp'); assert.ok(z.first.title);
    const bad=await ck(a,{seed:11,k:2,res:[{k:2,ok:false}]}), good=await ck(a,{seed:12,k:0,res:[{k:0,ok:true}]}); assert.equal(bad.n,1); assert.ok(bad.days>=1); assert.ok(good.days>=1);
    const t0=await today(a); assert.ok(t0.n>0); assert.equal(t0.due,null,'в тот же день не гоняем'); assert.ok(t0.soon&&t0.soon.days>=1); assert.equal(t0.first,undefined);
    assert.equal((await ck(a,{seed:11,k:2,res:[{k:2,ok:false}]})).n,0,'повтор того же итога не считается дважды');
    H.c.clock.t+=4*DAY; const t1=await today(a); assert.ok(t1.due,'через четыре дня есть что повторить'); assert.equal(t1.due.t,'perp'); assert.equal(t1.due.k,2,'первым — шаг, где не вышло'); assert.ok(t1.good.length>=1);
    assert.equal((await today(b)).n,0,'чужая память не видна');
    const ok=await ck(a,{seed:t1.due.seed,k:2,w:'due',res:[{k:2,ok:true}]}); assert.equal(ok.n,1); const t2=await today(a); assert.ok(!t2.due||t2.due.k!==2,'повторено — больше не просит');
    await H.close(); const t=H.c.clock.t; H=await up({},store); H.c.clock.t=t; const t3=await today(a); assert.equal(t3.n,t2.n,'память переживает перезапуск'); }finally{ await H.close(); } });

test('память об одном ДЗ: только его шаги; пусто — шаг, который можно построить', async()=>{
  const H=await up(); try{ const [s]=await H.enroll(1), day=d=>H.http(s,'GET','/api/agent/today'+(d?'?d='+d:'')); 
    for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']){ const r=(await day(d)).data; assert.equal(r.n,0); assert.ok(r.first&&r.first.t.startsWith('d'+d+'v')&&/^#\//.test(r.first.hash),d); assert.doesNotMatch(r.first.title,/^(Дано|Анализ|Идея|Смотрим|Размеры|Готовый)/,d+': строить нечего'); }
    const f=(await day('ng1')).data.first; assert.equal((await H.http(s,'POST','/api/agent/help',{t:f.t,seed:1,k:f.k,a:'check',w:'due',res:[{k:f.k,ok:false}]})).data.n,1);
    assert.ok((await day('ng1')).data.n>0); assert.equal((await day('ng2')).data.n,0); assert.ok((await day()).data.n>0); H.c.clock.t+=4*DAY; const u=(await day('ng1')).data.due; assert.ok(u&&u.title===f.title&&u.t!==f.t,'тот же шаг на другом варианте');
    assert.equal((await day('zz')).status,400); }finally{ await H.close(); } });

test('самосверка темы без числа попадает в память; после подсказок успех весит меньше; награду предложений не трогает', async()=>{
  const H=await up(); try{ const [a,b]=await H.enroll(2), res=(s,seed)=>H.http(s,'POST','/api/agent/ev',{ev:[{e:'res', t:'tcone', seed, ok:true, h:0, src:0, q:'q'+seed}], at:{t:'tcone', seed, k:0}});
    assert.equal((await res(a,5)).status,200); const m=(await H.http(a,'GET','/api/agent/today')).data; assert.ok(m.n>0,'11 тем из 15 сверяет сам студент — память не должна оставаться пустой');
    for(const r of [1,2,3]) await H.http(b,'POST','/api/agent/help',{t:'tcone',seed:5,k:0,a:'hint',rung:r}); await res(b,5);
    const LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg'), L1=LR.create({store:H.c.store, now:()=>H.c.clock.t, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf});
    const pa=(await L1.state(String(a.uid))).kc, pb=(await L1.state(String(b.uid))).kc, id=Object.keys(pa).find(q=>pa[q].n>0&&pb[q]&&pb[q].n>0); assert.ok(id); assert.ok(pa[id].p>pb[id].p,'с подсказкой уверенность ниже: '+pa[id].p+' > '+pb[id].p);
  }finally{ await H.close(); } });

test('отказ помнит сервер: долгая тишина видна в cfg на любом устройстве и снимается; удаление данных её стирает', async()=>{
  const H=await up(); try{ const [s,b]=await H.enroll(2), cfg=async x=>(await H.http(x,'GET','/api/agent/cfg')).data;
    assert.equal((await H.http(s,'POST','/api/agent/help',{a:'hush',days:1})).status,200); const h=(await cfg(s)).hush; assert.ok(h>H.c.clock.t&&h<=H.c.clock.t+DAY); assert.equal((await cfg(b)).hush,undefined);
    H.c.clock.t+=DAY+1; assert.equal((await cfg(s)).hush,undefined,'срок вышел'); await H.http(s,'POST','/api/agent/help',{a:'hush',days:7}); assert.ok((await cfg(s)).hush); await H.http(s,'POST','/api/agent/help',{a:'hush',days:0}); assert.equal((await cfg(s)).hush,undefined);
    await H.http(s,'POST','/api/agent/help',{a:'hush',days:7}); await require('../lib/agent/privacy').forget(H.c.store,String(s.uid),{now:H.c.clock.t}); assert.equal((await H.c.store.query('ag_ix','hush|'+s.uid)).length,0,'стирается вместе с остальными данными'); }finally{ await H.close(); } });

test('«похожее»: другой вариант, тот же шаг; «Дано» не повторяем', ()=>{
  for(const t of ['perp','fig','tcone','tocyl','monge']){ const C=HP.cOf(t,21); C.q.steps.forEach((_,k)=>{ const x=HP.like(C,k,'s'); if(!x) return; const D=HP.cOf(x.t,x.seed); assert.ok(x.seed!==21&&D&&D.q.steps[x.k]); assert.equal(HP.titleOf(D,x.k),HP.titleOf(C,k)); }); }
  const D=HP.cOf('dng1v7',1), y=HP.like(D,1,'s'); assert.ok(y&&y.t!=='dng1v7'&&/^#\//.test(y.hash)); });
