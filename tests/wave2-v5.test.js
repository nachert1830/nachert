/* Волна 2, V5 e12-explain «Объясни одной фразой» (по шагу): new/explain.js + точки S4 в new/index.html.
   node --test tests/wave2-v5.test.js   (нужен playwright; сервер РК3 — тот же, что у tests/rk3.js; сеть наружу закрыта)
   Проверяет: ветвь шага детерминирована (LABC.stepPick); «вкл» — свечение кнопки наставника и вопрос с тремя объяснениями;
   верный и неверный ответ; события stp / chk (в обеих ветвях) и expl с полями по WAVE2-SPEC; не загорается после неверной сверки
   и рядом с e1; сбой не ломает страницу. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), http=require('http'), fs=require('fs'), path=require('path'), vm=require('vm');
const ROOT=path.join(__dirname,'..'), src=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const LAB=require('../lk/lib/lab.js'), GEN=require('../server/lib/rk3/gen.js');
const plain=x=>JSON.parse(JSON.stringify(x));

/* ── без браузера: ветвь шага и ключевой шаг ── */
function labc(o){ o=o||{}; const store=Object.assign({},o.ls||{}), T=Date.parse(o.at||'2026-12-10T12:00:00Z');
  class D extends Date{ constructor(...a){ if(a.length) super(...a); else super(T); } static now(){ return T; } }
  const sb={ localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{ store[k]=String(v); },removeItem:k=>{ delete store[k]; }},
    navigator:{webdriver:!!o.webdriver}, location:{protocol:'https:',hostname:'example.org',hash:''}, crypto:require('crypto').webcrypto,
    addEventListener(){}, setInterval(){}, setTimeout(){}, clearTimeout(){}, fetch:()=>Promise.resolve(), Date:D,
    document:{addEventListener(){},visibilityState:'visible',getElementById:()=>null} };
  sb.self=sb; sb.window=sb; vm.createContext(sb); vm.runInContext(src('lk/lib/lab.js'),sb); vm.runInContext(src('new/lab.js'),sb); return {sb,store}; }

test('stepPick детерминирован: та же формула, что у сервера (LAB.stepArm); force уважается; вне окна и служебный заход — was (off)', ()=>{
  const lid='abcdefghij0123456789'.slice(0,16), {sb}=labc({ls:{lab_id:lid}}), C=sb.LABC;
  const keys=[]; for(const t of ['perp','tsph','pl']) for(const sd of ['sx','1a2b','zz9']) for(let k=0;k<4;k++) keys.push([t,sd,k]);
  const a=keys.map(x=>C.stepPick('e12-explain',...x)), b=keys.map(x=>C.stepPick('e12-explain',...x));
  assert.deepEqual(a,b,'повторный вызов дал другую ветвь');
  assert.deepEqual(a,keys.map(x=>LAB.stepArm(lid,'e12-explain',...x)),'не совпало с LAB.stepArm (сервер)');
  assert.ok(a.includes('on')&&a.includes('off'),'на 36 шагах обе ветви должны встретиться: '+a.join(','));
  assert.deepEqual(keys.map(x=>C.stepOn('e12-explain',...x)),a.map(v=>v==='on'));
  /* другой студент — другая раскладка, тот же студент в новом браузере — та же */
  assert.deepEqual(keys.map(x=>labc({ls:{lab_id:lid}}).sb.LABC.stepPick('e12-explain',...x)),a);
  /* force: lab_force_e12-explain=on — на каждом шаге; мусор в force — не force */
  const f=labc({ls:{lab_id:lid,'lab_force_e12-explain':'on'}}).sb.LABC; assert.ok(keys.every(x=>f.stepPick('e12-explain',...x)==='on'));
  const g=labc({ls:{lab_id:lid,'lab_force_e12-explain':'yes'}}).sb.LABC; assert.deepEqual(keys.map(x=>g.stepPick('e12-explain',...x)),a);
  /* вне окна 09–12.12, автотест (webdriver), отказ от статистики — was: off (сайт как есть) */
  for(const o of [{at:'2026-12-08T12:00:00Z'},{at:'2026-12-13T12:00:00Z'},{webdriver:true},{ls:{nch2_ck:'n'}},{ls:{lab_ok:'0'}}]){
    const c=labc(Object.assign({},o,{ls:Object.assign({lab_id:lid},o.ls||{})})).sb.LABC;
    assert.ok(keys.every(x=>c.stepPick('e12-explain',...x)==='off'),JSON.stringify(o)); }
  assert.equal(C.stepPick('нет-такого','perp','sx',0),null); assert.equal(C.stepOn('нет-такого','perp','sx',0),false);
});

function expl(extra){ const sb={ document:{ querySelector:()=>null, querySelectorAll:()=>[], getElementById:()=>null, head:{appendChild(){}} },
    location:{hash:''}, setInterval(){}, clearInterval(){}, setTimeout(){}, WeakSet };
  Object.assign(sb,extra||{}); sb.self=sb; sb.window=sb; vm.createContext(sb); vm.runInContext(src('new/explain.js'),sb); return sb; }
test('ключевой шаг — k = QV(Q.why.k, q), только если есть шаг k + 1, только «Решу сам»; пояснение — одна фраза', ()=>{
  const X=expl().EXPL, q=n=>({steps:Array.from({length:n},()=>({}))});
  const cur=o=>Object.assign({mode:'try',seed:7,sq:q(4),Q:{why:{k:1,q:'?',o:['a','b','c'],e:'e'}}},o||{});
  assert.equal(X.key(cur()),1);
  assert.equal(X.key(cur({Q:{why:{k:qq=>qq.steps.length-2}}})),2,'k — функцией от задачи (как в gen.js)');
  assert.equal(X.key(cur({Q:{why:{k:3}}})),-1,'последний шаг — нет шага k + 1');
  assert.equal(X.key(cur({mode:'watch'})),-1,'«Смотрю»');
  assert.equal(X.key(cur({fd:2})),-1,'«Пример с пропусками»');
  assert.equal(X.key(cur({Q:{}})),-1); assert.equal(X.key(cur({sq:null})),-1); assert.equal(X.key(null),-1); assert.equal(X.key(cur({Q:{why:{k:'x'}}})),-1);
  /* на настоящих задачах всех тем — тот же номер, что ставит «Смотрю» (QV(Q.why.k, q)) */
  for(const T of GEN.TOPICS){ const qq=GEN.make(T.id,12345), W=(GEN.QS[T.id]||{}).why; if(!qq||!W) continue; const k=GEN.QV(W.k,qq);
    assert.equal(X.key({mode:'try',seed:1,sq:qq,Q:{why:{k}}}),k+1<qq.steps.length?k:-1,T.id);
    assert.equal(GEN.QV(W.o,qq).length,3,T.id+': три объяснения'); }
  const F=X._.first;
  assert.equal(F('Теорема о проецировании прямого угла: h ∥ π₁, поэтому h ⟂ a видно на π₁ как h′ ⟂ a′. Фронталь ∥ π₂ — её прямой угол виден на π₂.'),'Теорема о проецировании прямого угла: h ∥ π₁, поэтому h ⟂ a видно на π₁ как h′ ⟂ a′.');
  assert.equal(F('Одна фраза без точки'),'Одна фраза без точки'); assert.equal(F('<b>Жирно.</b> Дальше.'),'Жирно.');
});
test('сбой внутри — молча: нет LABC / TUTORGLOW / RK3T, мусор на входе', ()=>{
  const X=expl().EXPL; for(const a of [[],[null],[{},'',0],[{mode:'try'},'perp',-1],[{mode:'try',sq:{steps:[]},seed:1,Q:{}},'perp',0]]){ X.stp(...a); X.chk(...a); }
  const log=[]; const Y=expl({LABC:{ev:(e,o)=>log.push([e,o]),stepOn(){ throw new Error('boom'); }}}).EXPL;
  Y.stp({mode:'try',seed:7,sq:{steps:[{},{},{}]},Q:{why:{k:0,q:'?',o:['a','b','c'],e:'e'}},hint:{0:2}},'perp',0);
  assert.deepEqual(plain(log),[['stp',{t:'perp',sd:'7',k:0,h:2,ks:1}]],'stp уходит и тогда, когда ветвь сломалась');
  const Z=expl({LABC:{ev(){ throw new Error('ev'); },stepOn:()=>true}}).EXPL; Z.stp({mode:'try',seed:7,sq:{steps:[{},{}]},Q:{why:{k:0}}},'perp',0); Z.chk({mode:'try',seed:7,sq:{steps:[]}},'perp',1,true);
});
test('index.html: подключение и две точки вызова S4 (в try/catch); новых кнопок и классов нет', ()=>{
  const html=src('new/index.html');
  assert.match(html,/<script src="explain\.js\?v=1" defer><\/script><!-- S4: V5 e12-explain -->/);
  assert.match(html,/CUR\.rev\[k0\]=true; \/\* S4: V5 e12-explain[^*]*\*\/ try\{ window\.EXPL&&EXPL\.stp\(CUR,id,k0\); \}catch\(_\)\{\}/);
  assert.match(html,/const fin=ok=>\{ CUR\.self=ok; \/\* S4: V5 e12-explain[^*]*\*\/ try\{ window\.EXPL&&EXPL\.chk\(CUR,id,ok,!!\(CUR\.sq&&numAns\(CUR\.sq\)\)\); \}catch\(_\)\{\}/);
  const js=src('new/explain.js');
  assert.ok(!/createElement\((?!'style')/.test(js),'explain.js создаёт элементы на странице (кроме стиля)');
  assert.ok(!/insertAdjacent|appendChild\((?!st\))/.test(js),'explain.js вставляет элементы на страницу');
});

/* ── в браузере: настоящий шаг «Решу сам» с сервером подготовки ── */
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
let srv, base, br, page, errs, ready=false;
const E=(f,a)=>page.evaluate(f,a), wait=ms=>page.waitForTimeout(ms);
test.before(async()=>{
  srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); base='http://127.0.0.1:'+srv.address().port;
  const {chromium}=require('playwright'); br=await chromium.launch(); const c=await br.newContext({viewport:{width:1280,height:900}});
  page=await c.newPage(); errs=[]; page.on('pageerror',e=>errs.push(String(e)));
  await c.route(u=>!u.href.startsWith(base)&&!/\/api\//.test(u.pathname),r=>r.abort());
  const {_srv}=require('./rk3.js'); await page.goto(base+'/new/'); const S=await _srv(page,base+'/');
  await E(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); },S.token);
  await page.goto(base+'/new/#/ng/rk3/buy'); await page.reload(); await wait(1500);
  await E(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code.toLowerCase().replace(/-/g,' ')); await wait(1200);
  ready=true; });
test.after(async()=>{ try{ await br.close(); }catch(e){} try{ srv.close(); }catch(e){} });

/* открыть тему в «Решу сам» на шаге 1 с ветвью force; журнал событий — с чистого листа */
async function open(id,force,o){ o=o||{}; errs.length=0;
  await E(f=>{ if(f) localStorage.setItem('lab_force_e12-explain',f); else localStorage.removeItem('lab_force_e12-explain'); localStorage.removeItem('tg_seen'); },force);
  await page.goto(base+'/new/#/ng/rk3/p/'+id); await page.reload(); await wait(2600);
  await E(()=>{ const b=document.querySelector('.ckn [data-ck="n"]'); if(b) b.click(); });
  if(o.before) await E(o.before);
  await E(()=>{ const C=RK3P.tutorCtx(); if(C.mode!=='try'){ document.querySelector('[data-smode="try"]').click(); return; } if(C.k<0) document.querySelector('#rk3Sol [data-sstep="1"]').click(); }); await wait(500);
  await E(()=>{ LABC.sent.length=0; TUTORGLOW.reset(); TUTORGLOW.clear(); }); await wait(300);
  return E(()=>{ const C=RK3P.tutorCtx(); return {k:C.k,N:C.N,mode:C.mode,sd:(C.seed>>>0).toString(36),why:C.Q.why}; }); }
const reveal=()=>E(()=>document.querySelector('#rk3Sol [data-sreveal]').click());
const next=()=>E(()=>document.querySelector('#rk3Sol [data-sstep="1"]:not([data-sreveal])').click());
const sent=e=>E(e=>LABC.sent.filter(x=>!e||x.e===e).map(x=>Object.assign({},x)),e);
const glowing=()=>E(()=>({a:TUTORGLOW.active,n:document.querySelectorAll('.tg-glow').length}));
/* дойти до шага k (каждый шаг — «Сверить», затем «Дальше») */
async function to(k){ for(let i=0;i<k;i++){ await reveal(); await wait(150); await next(); await wait(150); } }

test('вкл: после «Сверить» ключевого шага кнопка наставника загорается; нажал — вопрос «почему» и три объяснения в окне наставника', async()=>{
  assert.ok(ready); const S=await open('perp','on'); assert.equal(S.mode,'try'); assert.equal(S.k,0);
  const K=S.why.k; assert.equal(K,0,'perp: ключевой шаг — первый');
  const cnt=()=>E(()=>({n:document.querySelectorAll('body *').length,r:JSON.stringify([...document.querySelectorAll('.rk3t-fab,.rk3t-row .rk3t-c')].map(b=>b.getBoundingClientRect()))}));
  await reveal(); await wait(300);
  assert.deepEqual(await glowing(),{a:null,n:0},'свечение не сразу — мягко, после перерисовки шага');
  const before=await cnt();
  await wait(900);
  const g=await glowing(); assert.equal(g.a,'e12:perp:'+S.sd+':0'); assert.equal(g.n,1,'горит одна кнопка');
  assert.equal(await E(()=>document.querySelector('.tg-glow').matches('.rk3t-fab, .rk3t-row .rk3t-c.pri')),true,'горит существующая кнопка наставника');
  assert.deepEqual(await cnt(),before,'свечение добавило элементы или сдвинуло кнопки');
  assert.deepEqual(await sent('stp'),[{e:'stp',t:'perp',sd:S.sd,k:0,h:0,ks:1}]);
  assert.deepEqual(await sent('expl'),[{e:'expl',a:'show',t:'perp',sd:S.sd,k:0}]);
  await E(()=>document.querySelector('.tg-glow').click()); await wait(500);
  assert.equal(await E(()=>document.querySelector('.rk3t').classList.contains('on')),true,'окно наставника не открылось');
  assert.match(await E(()=>document.querySelector('.rk3t .tg-q').parentElement.innerText),/Шаг 1 сверен\. Объяснишь одной фразой/);
  assert.equal(await E(()=>!!document.querySelector('.rk3t-row [data-ex], #rk3Sol [data-ex]')),false,'на странице появились кнопки');
  await E(()=>document.querySelector('.rk3t [data-tg="go"]').click()); await wait(400);
  const opts=await E(()=>[...document.querySelectorAll('.rk3t [data-ex]')].map(b=>({i:+b.dataset.ex,t:b.textContent})));
  assert.equal(opts.length,3,'три объяснения');
  assert.deepEqual(opts.map(o=>o.i).sort(),[0,1,2]);
  const W=(GEN.QS.perp).why; assert.deepEqual(opts.slice().sort((a,b)=>a.i-b.i).map(o=>o.t),W.o,'варианты — Q.why.o темы, верный — o[0]');
  assert.match(await E(()=>document.querySelector('.rk3t .ex-q').parentElement.innerText),/Почему у горизонтали h′ ⟂ a′/);
  assert.deepEqual((await sent('expl')).map(x=>x.a),['show','go']);
  /* верный ответ: «Верно.», событие expl ok:1, кнопки больше не нажимаются */
  await E(()=>document.querySelector('.rk3t [data-ex="0"]').click()); await wait(400);
  const ms=await E(()=>[...document.querySelectorAll('.rk3t .rk3t-m')].slice(-2).map(m=>m.innerText.trim()));
  assert.equal(ms[0],W.o[0],'ответ студента — его репликой'); assert.equal(ms[1],'Верно.');
  assert.deepEqual((await sent('expl')).slice(-1),[{e:'expl',t:'perp',sd:S.sd,k:0,ok:1}]);
  assert.equal(await E(()=>document.querySelectorAll('.rk3t [data-ex]:not([disabled])').length),0,'после ответа вариантов для нажатия нет');
  /* нажатие — не подсказка: в h и CUR.hint не входит */
  assert.deepEqual(await E(()=>RK3P.tutorCtx().hint),{});
  assert.deepEqual(errs,[]);
});

test('неверный ответ: «Вот почему так: …» — одна фраза из Q.why.e; «Не сейчас» — expl a:no; уход на другой шаг — свечение гаснет', async()=>{
  const S=await open('perp','on'); await reveal(); await wait(1300);
  await E(()=>document.querySelector('.tg-glow').click()); await wait(400); await E(()=>document.querySelector('.rk3t [data-tg="go"]').click()); await wait(400);
  await E(()=>document.querySelector('.rk3t [data-ex="2"]').click()); await wait(400);
  const last=await E(()=>[...document.querySelectorAll('.rk3t .rk3t-m')].slice(-1)[0].innerText.trim());
  assert.equal(last,'Вот почему так: Теорема о проецировании прямого угла: h ∥ π₁, поэтому h ⟂ a видно на π₁ как h′ ⟂ a′.');
  assert.deepEqual((await sent('expl')).map(x=>x.ok!=null?'ok'+x.ok:x.a),['show','go','ok0']);
  await E(()=>document.querySelector('.rk3t [data-x]').click());
  /* «Не сейчас» */
  const S2=await open('perp','on'); await reveal(); await wait(1300);
  await E(()=>document.querySelector('.tg-glow').click()); await wait(400); await E(()=>document.querySelector('.rk3t [data-tg="no"]').click()); await wait(300);
  assert.deepEqual(await sent('expl'),[{e:'expl',a:'show',t:'perp',sd:S2.sd,k:0},{e:'expl',a:'no',t:'perp',sd:S2.sd,k:0}]);
  assert.equal(await E(()=>document.querySelectorAll('.rk3t [data-ex]').length),0,'после «Не сейчас» вопроса нет');
  await E(()=>document.querySelector('.rk3t [data-x]').click());
  /* не нажал и ушёл на шаг 2 — гаснет; на кнопку снова можно нажать как обычно (без вопроса) */
  await open('perp','on'); await reveal(); await wait(1300); assert.equal((await glowing()).n,1);
  await next(); await wait(900);
  assert.deepEqual(await glowing(),{a:null,n:0},'свечение не погасло на другом шаге');
  assert.deepEqual((await sent('expl')).map(x=>x.a),['show']); assert.deepEqual(errs,[]);
});

test('выкл: свечения нет, сайт как есть; stp и chk — в обеих ветвях (поля по спецификации)', async()=>{
  /* off: тот же путь, ни одного expl, ни класса свечения, ни стиля explain.js */
  const S=await open('tsph','off'); assert.equal(S.why.k,1,'tsph: ключевой шаг — второй'); assert.equal(S.N,3);
  await reveal(); await wait(200); await next(); await wait(200);
  await reveal(); await wait(1500);
  assert.deepEqual(await glowing(),{a:null,n:0},'off — свечения нет');
  assert.equal(await E(()=>!!document.getElementById('ex-css')),false);
  await next(); await wait(200); await reveal(); await wait(300);
  /* итог «Сверь лист по пунктам»: отмечены пункты 1 и 3 из 3 → «Есть расхождения» */
  await E(()=>{ const c=[...document.querySelectorAll('#rk3Sol [data-schki]')]; c[0].click(); c[2].click(); document.querySelector('#rk3Sol [data-sself="0"]').click(); }); await wait(300);
  assert.deepEqual(await sent('stp'),[{e:'stp',t:'tsph',sd:S.sd,k:0,h:0},{e:'stp',t:'tsph',sd:S.sd,k:1,h:0,ks:1},{e:'stp',t:'tsph',sd:S.sd,k:2,h:0}]);
  assert.deepEqual(await sent('chk'),[{e:'chk',t:'tsph',sd:S.sd,m:'101',ok:0}]);
  assert.deepEqual(await sent('expl'),[]);
  /* on: те же stp (с подсказкой — h), chk «Всё сошлось» — m по всем пунктам */
  const S2=await open('tsph','on');
  await E(()=>document.querySelector('#rk3Sol [data-shint]').click()); await wait(150); await E(()=>{ const b=document.querySelector('#rk3Sol [data-shint2]'); if(b) b.click(); }); await wait(150);
  await reveal(); await wait(150); await next(); await wait(150); await reveal(); await wait(1300);
  assert.equal((await glowing()).n,1,'on — горит'); await E(()=>TUTORGLOW.clear());
  await next(); await wait(150); await reveal(); await wait(300);
  await E(()=>{ document.querySelectorAll('#rk3Sol [data-schki]').forEach(c=>c.click()); document.querySelector('#rk3Sol [data-sself="1"]').click(); }); await wait(300);
  const st=await sent('stp'); assert.deepEqual(st.map(x=>[x.k,x.ks||0]),[[0,0],[1,1],[2,0]]); assert.ok(st[0].h>=1&&st[0].h<=2,'h — ступень подсказки на шаге'); assert.equal(st[1].h,0);
  assert.deepEqual(await sent('chk'),[{e:'chk',t:'tsph',sd:S2.sd,m:'111',ok:1}]);
  /* задача с ответом числом (perp): m:'' , ok — в допуске */
  const S3=await open('perp','off'); await to(3); await reveal(); await wait(300);
  await E(()=>{ const f=document.querySelector('#rk3Sol [data-snum]'); f.querySelector('input').value='1'; f.querySelector('button').click(); }); await wait(300);
  assert.deepEqual(await sent('chk'),[{e:'chk',t:'perp',sd:S3.sd,m:'',ok:0}]);
  assert.equal((await sent('stp')).length,4); assert.deepEqual(errs,[]);
});

test('не загорается после неверной сверки (H1) и на шаге со строкой e1 «Застрял?»', async()=>{
  /* карточка ошибки H1 на экране */
  await open('perp','on'); await E(()=>{ const d=document.createElement('div'); d.setAttribute('data-labfail',''); d.id='tf'; document.body.appendChild(d); });
  await reveal(); await wait(1400); assert.deepEqual(await glowing(),{a:null,n:0},'загорелось при карточке ошибки'); assert.deepEqual(await sent('expl'),[]);
  assert.equal((await sent('stp')).length,1,'stp — всё равно');
  await E(()=>document.getElementById('tf').remove());
  /* неверная сверка только что прошла (событие fail / res ok:0 — в журнале), карточки уже нет */
  await open('perp','on'); await E(()=>LABC.ev('res',{t:'fig',ok:0,h:0})); await reveal(); await wait(1400);
  assert.deepEqual(await glowing(),{a:null,n:0},'загорелось сразу после неверной сверки');
  /* строка e1 на шаге */
  await open('perp','on'); await E(()=>{ const p=document.createElement('p'); p.className='lab-nudge'; p.id='tn'; document.querySelector('#rk3Sol').appendChild(p); });
  await reveal(); await wait(1400); assert.deepEqual(await glowing(),{a:null,n:0},'загорелось на шаге с e1');
  /* событие e1 на этом шаге было раньше (строку уже закрыли) */
  await open('perp','on'); await E(()=>{ const C=RK3P.tutorCtx(); LABC.ev('nudge',{t:C.id,k:C.k}); }); await wait(1200);
  await reveal(); await wait(1400); assert.deepEqual(await glowing(),{a:null,n:0},'загорелось на шаге, где был e1');
  /* контроль: тот же путь без всего этого — горит */
  await open('perp','on'); await reveal(); await wait(1400); assert.equal((await glowing()).n,1); assert.deepEqual(errs,[]);
});

test('ошибка внутри — обычный сайт: шаг сверяется, страница без ошибок', async()=>{
  /* EXPL бросает — «Сверить» и итог работают как раньше */
  await open('perp','on'); await E(()=>{ window.EXPL={stp(){ throw new Error('boom'); },chk(){ throw new Error('boom'); }}; });
  await reveal(); await wait(300); assert.equal(await E(()=>RK3P.tutorCtx().rev),true,'шаг не сверился');
  /* ветвь бросает, окна наставника нет, TUTORGLOW нет */
  await open('perp','on'); await E(()=>{ LABC.stepOn=()=>{ throw new Error('x'); }; }); await reveal(); await wait(1300);
  assert.deepEqual(await glowing(),{a:null,n:0}); assert.equal((await sent('stp')).length,1);
  await open('perp','on'); await E(()=>{ window.__T=window.TUTORGLOW; window.TUTORGLOW=null; }); await reveal(); await wait(1300); await E(()=>{ window.TUTORGLOW=window.__T; });
  assert.equal(await E(()=>RK3P.tutorCtx().rev),true);
  await open('perp','on'); await reveal(); await wait(1300); await E(()=>document.querySelector('.tg-glow').click()); await wait(400);
  await E(()=>{ window.__R=window.RK3T.lk; window.RK3T.lk=null; }); await E(()=>document.querySelector('.rk3t [data-tg="go"]').click()); await wait(300); await E(()=>{ window.RK3T.lk=window.__R; });
  await next(); await wait(300); assert.equal(await E(()=>RK3P.tutorCtx().k),1,'страница живая');
  assert.deepEqual(errs,[],'ошибки страницы: '+errs.join('; '));
});
