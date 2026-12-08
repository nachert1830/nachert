/* Волна 2, F1 (e11-fade «Пример с пропусками»): new/fade.js + точки вызова в new/index.html.
   node --test tests/wave2-f1.test.js
   1) модуль в песочнице (vm): «выкл» и любые сбои = '', k: 3 → 2 → 1 → 0 и не больше N − 1, события и поля;
   2) настоящая страница с НАСТОЯЩИМ TUTORGLOW (new/tutorstar.js, Playwright, tests/s2-harness.js): «выкл» = нет кнопки и снимок как на claude/wave2-r (index.html оттуда подставляется
      в тот же стенд); «вкл» = кнопка видна на 390×844 и 1280×900 в обеих темах, показано k шагов, k убывает, события и res (h = подсказки + k, fd = k);
      сбой внутри (localStorage, помощник, событие) — страница работает как обычно. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm'), cp=require('child_process');
const ROOT=path.join(__dirname,'..'), src=f=>fs.readFileSync(path.join(ROOT,'new',f),'utf8');

/* ── 1. модуль в песочнице (TUTORGLOW — заглушка: настоящий — ветка claude/tutor-star) ── */
function load(LABC,store,G){ const st=store||{}; const sb={ document:{ addEventListener(){}, querySelector:()=>null }, localStorage:{ getItem:k=>k in st?st[k]:null, setItem:(k,v)=>{ st[k]=String(v); } }, location:{hash:'#/ng/rk3/p/perp'}, addEventListener(){} };
  sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; if(G) sb.TUTORGLOW=G; vm.createContext(sb); vm.runInContext(src('fade.js'),sb); sb.st=st; return sb; }
const helper=(arm,log)=>({ pick:id=>arm[id]||null, on:id=>(arm[id]||'off')==='on', ev:(e,o)=>{ if(log) log.push([e,JSON.parse(JSON.stringify(o))]); } });
const glowStub=(calls,can)=>({ can:()=>can!==false, glow:o=>{ calls.push(o); return true; } });
const cur=o=>Object.assign({mode:'watch',self:null,sq:{steps:[{},{},{},{},{}]},seed:123456,k:-1},o||{});
const ON=helper({'e11-fade':'on'});
const run=(L,o,G,st)=>{ const calls=[], sb=load(L,st,G&&G(calls)); sb.F1UI.bind({},cur(o),()=>{},'perp'); return {calls,sb}; };

test('свечение только при LABC.pick(e11-fade) === "on" и наличии TUTORGLOW; иначе ничего', ()=>{
  const n=(L,G)=>run(L,null,G||glowStub).calls.length;
  assert.equal(n(),0,'нет LABC'); assert.equal(n({}),0); assert.equal(n(helper({'e11-fade':'off'})),0,'ветвь off');
  assert.equal(n({pick:()=>null,ev(){}}),0,'нет записи'); assert.equal(n({pick(){ throw new Error('x'); },ev(){}}),0,'помощник бросил');
  assert.equal(n(helper({'e12-explain':'on'})),0,'другой эксперимент');
  assert.equal(run(ON,null,null).calls.length,0,'нет TUTORGLOW — обычный сайт');
  assert.equal(run(ON,null,c=>({can:()=>true})).calls.length,0,'нет glow');
  assert.equal(run(ON,null,c=>({can(){ throw new Error('x'); },glow:o=>{ c.push(o); return true; }})).calls.length,1,'can не нужен: решает сам glow');
  assert.equal(n(ON),1);
});
test('только на условии до старта: шаг, сверено, нет задачи, после ошибки H1, одна задача из одного шага — не светит', ()=>{
  const n=o=>run(ON,o,glowStub).calls.length;
  assert.equal(n({}),1); assert.equal(n({k:0}),0); assert.equal(n({self:true}),0); assert.equal(n({self:false}),0); assert.equal(n({sq:null}),0);
  assert.equal(n({lab:{seed:123456,open:true}}),0,'после ошибки (H1)'); assert.equal(n({sq:{steps:[{}]}}),0); assert.equal(n({sq:{}}),0);
});
test('один раз на страницу; свечение не зажглось (glow → false) — повторы позже, пока на условии; нет события show без onShow', ()=>{
  const sb=load(ON,{},null), calls=[]; sb.TUTORGLOW=glowStub(calls); sb.setTimeout=()=>0;
  sb.F1UI.bind({},cur(),()=>{},'perp'); sb.F1UI.bind({},cur(),()=>{},'perp'); assert.equal(calls.length,1,'повторный bind той же страницы');
  const c2=[], sb2=load(ON,{},null); sb2.TUTORGLOW={glow:o=>{ c2.push(o); return false; }}; let timers=0; sb2.setTimeout=()=>{ timers++; return 0; };
  sb2.F1UI.bind({},cur(),()=>{},'perp'); assert.equal(c2.length,1); assert.equal(timers,1,'повтор запланирован'); assert.equal(sb2.F1UI._shown.size,0,'не считается показанным');
  const sb5=load(ON,{},null), c5=[]; sb5.TUTORGLOW=glowStub(c5); sb5.F1UI.bind({},cur(),()=>{},'tsph'); assert.equal(c5.length,1,'другая тема');
});
test('k: 3 → 2 → 1 → 0, не больше N − 1; счётчик f1-n-<тема>; сбой localStorage — k = 3', ()=>{
  const sb=load(ON), F=sb.F1UI; assert.equal(F.kFor('perp',6),3); assert.equal(F.kFor('perp',3),2); assert.equal(F.kFor('perp',2),1);
  for(const [n,k] of [['1',2],['2',1],['3',0],['99',0],['-4',3],['мусор',3]]){ sb.st['f1-n-perp']=n; assert.equal(F.kFor('perp',6),k,n); }
  assert.equal(F.kFor('tsph',6),3,'по теме');
  const b=load(ON); b.localStorage={ getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); } }; assert.equal(b.F1UI.kFor('perp',6),3);
});
test('реплика наставника: «Первые 3 шага покажу, дальше строишь ты»; события show / go / no с полями; согласие запускает режим, start — только из «Смотрю»', ()=>{
  const log=[], calls=[], sb=load(helper({'e11-fade':'on'},log),{},glowStub(calls)), C=cur(); let upd=0;
  sb.F1UI.bind({},C,()=>{ upd++; },'perp'); assert.equal(calls.length,1); const g=calls[0];
  assert.equal(g.id,'e11-fade'); assert.equal(g.ttl,20000); assert.equal(g.go,'Давай'); assert.equal(g.no,'Не сейчас'); assert.equal(g.text,'Попробуем пример с пропусками? Первые 3 шага покажу, дальше строишь ты.');
  g.onShow(); assert.deepEqual(log,[['fade',{t:'perp',sd:(123456).toString(36),k:3,a:'show'}]]);
  g.onNo(); assert.deepEqual(log[1],['fade',{t:'perp',sd:(123456).toString(36),k:3,a:'no'}]); assert.equal(C.mode,'watch','отказ — как обычно'); assert.equal(sb.st['f1-n-perp'],undefined);
  g.onGo(); assert.equal(C.mode,'try'); assert.equal(C.k,0); assert.deepEqual(Object.keys(C.rev).map(Number),[0,1,2]); assert.equal(JSON.stringify(C.hint),'{}'); assert.equal(upd,1);
  assert.equal(sb.F1UI.k(C),3); assert.equal(sb.st['f1-n-perp'],'1');
  assert.deepEqual(log.filter(x=>x[0]==='fade').map(x=>x[1].a),['show','no','go']); assert.equal(log.filter(x=>x[0]==='start').length,1);
  const C2=cur({mode:'try',seed:77}), log2=[], c2=[], sb2=load(helper({'e11-fade':'on'},log2),{'f1-n-perp':'1'},glowStub(c2)); sb2.F1UI.bind({},C2,()=>{},'perp');
  assert.match(c2[0].text,/Первые 2 шага/); c2[0].onGo(); assert.equal(sb2.F1UI.k(C2),2); assert.equal(log2.filter(x=>x[0]==='start').length,0,'уже «Решу сам» — start не дублируется');
  C2.seed=78; assert.equal(sb2.F1UI.k(C2),0,'новый вариант — обычное «Решу сам»'); C2.seed=77; C2.mode='watch'; assert.equal(sb2.F1UI.k(C2),0);
});
test('согласие после ухода с условия — ничего; сбой события / onGo не ломает', ()=>{
  const calls=[], sb=load({pick:()=>'on',ev(){ throw new Error('x'); }},{},glowStub(calls)), C=cur(); sb.F1UI.bind({},C,()=>{},'perp'); calls[0].onShow(); calls[0].onNo();
  C.k=2; calls[0].onGo(); assert.equal(C.mode,'watch');
});
test('index.html: подключение одной строкой ?v=1; нет разметки и вызова кнопки; h = подсказки + k, fd; класс f1- не задет', ()=>{
  const html=src('index.html');
  assert.equal((html.match(/<script src="fade\.js/g)||[]).length,1); assert.match(html,/<script src="fade\.js\?v=1" defer><\/script><!-- F1: e11-fade -->/);
  assert.ok(!/F1UI\.html|data-f1-go/.test(html),'кнопки в разметке быть не должно');
  assert.match(html,/F1UI\.bind\(v,CUR,upd,id\)/);
  assert.match(html,/hints=Object\.keys\(CUR\.hint\|\|\{\}\)\.length\+\(window\.F1UI\?F1UI\.k\(CUR\):0\)/);
  assert.match(html,/addRes\(id,ok,Object\.keys\(CUR\.hint\)\.length\+\(window\.F1UI\?F1UI\.k\(CUR\):0\),\{fd:window\.F1UI\?F1UI\.k\(CUR\):0,/);
  assert.match(html,/if\(o\.fd>0\) e\.fd=o\.fd;/);
  assert.ok(!/\bf1-/.test(html.replace(/f1-n-|F1UI|fade\.js/g,'')),'f1- встречается в index.html');
  assert.ok(!/\bf1-[a-z]+\{|class="f1-/.test(src('fade.js')),'fade.js не рисует свой интерфейс');
});

/* ── 2. настоящая страница ── */
let chromium=null; try{ chromium=require('playwright').chromium; }catch(e){}
const {setup}=require('./s2-harness.js');
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:900},deviceScaleFactor:1}};
const seeded=()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; };
let BASE=null; try{ BASE=cp.execFileSync('git',['show','claude/wave2-r:new/index.html'],{cwd:ROOT,maxBuffer:1<<28}).toString('utf8'); }catch(e){}
async function open(br,view,o){ o=o||{}; const H=await setup(br,VIEWS[view]), p=H.page, errs=[]; H.errs=errs;
  p.on('pageerror',e=>errs.push('pageerror: '+e));
  if(o.base&&BASE) await p.route(H.URL+'new/index.html',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:BASE}));
  await p.addInitScript(seeded);
  await p.addInitScript(([arm,theme,keep,pre])=>{ try{ if(arm) localStorage.setItem('lab_force_e11-fade',arm); localStorage.setItem('rk3x','0'); localStorage.setItem('nch2_theme',JSON.stringify(theme)); if(!keep){ for(const k of Object.keys(localStorage)) if(/^f1-/.test(k)) localStorage.removeItem(k); }
      if(pre) pre(); document.documentElement.setAttribute('data-theme',theme); const mo=new MutationObserver(()=>{ if(document.documentElement.getAttribute('data-theme')!==theme) document.documentElement.setAttribute('data-theme',theme); }); mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']}); }catch(e){} },[o.arm||'',o.theme||'light',!!o.keep,null]);
  if(o.init) await p.addInitScript(o.init);
  await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.reload(); await p.waitForTimeout(1500);
  await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000}); await p.waitForTimeout(500); return H; }
const sentOf=(p,re)=>p.evaluate(re=>(window.LABC.sent||[]).filter(x=>new RegExp(re).test(x.e)).map(x=>JSON.parse(JSON.stringify(x))),re.source);
const E=chromium?{}:{skip:'нет playwright'};
const noNew=p=>p.evaluate(()=>!document.querySelector('[class*="f1-"],[data-f1-go]')&&!document.getElementById('f1Css'));
const lit=p=>p.waitForFunction(()=>window.TUTORGLOW&&TUTORGLOW.active==='e11-fade',null,{timeout:12000});
const snap=async(br,view,base)=>{ const H=await open(br,view,{arm:'off',base}); try{ const p=H.page; return {png:await p.screenshot({animations:'disabled'}),html:(await p.evaluate(()=>document.querySelector('#rk3Sol').outerHTML)).replace(/\s+/g,' ')}; } finally{ await H.close(); } };
test('«выкл»: свечения и событий нет; страница и снимок телефон/компьютер совпадают с claude/wave2-r', E, async()=>{
  const br=await chromium.launch(); try{
    for(const view of ['phone','desktop']){
      for(const arm of ['off','']){ const H=await open(br,view,{arm}); try{ const p=H.page; await p.waitForTimeout(2500);
          assert.equal(await p.evaluate(()=>[TUTORGLOW.active,!!document.querySelector('.tg-glow')]).then(JSON.stringify),'[null,false]',view+'/'+arm+': свечение в «выкл»'); assert.ok(await noNew(p));
          assert.deepEqual(await sentOf(p,/^fade$/),[],'события fade в «выкл»'); } finally{ await H.close(); } }
      if(!BASE) continue;
      let ok=false, why=''; for(let t=0;t<3&&!ok;t++){ const a=await snap(br,view,false), b=await snap(br,view,true);
        why=a.html!==b.html?'разметка условия отличается от claude/wave2-r':!a.png.equals(b.png)?'снимок «выкл» не совпал с claude/wave2-r пиксель в пиксель':''; ok=!why; }
      assert.ok(ok,view+': '+why); } } finally{ await br.close(); } });

test('«вкл»: кнопка наставника светится, нового на экране нет; show; нажатие — реплика в окне наставника; телефон и компьютер', E, async()=>{
  const br=await chromium.launch(); try{
    for(const view of ['phone','desktop']) for(const theme of ['light','dark']){ const H=await open(br,view,{arm:'on',theme}); try{ const p=H.page; await lit(p);
      assert.equal(await p.evaluate(()=>document.querySelectorAll('.tg-glow').length),1,'одно свечение'); assert.ok(await noNew(p),'своих элементов нет');
      const r=await p.evaluate(()=>{ const b=document.querySelector('.tg-glow').getBoundingClientRect(); return [b.width,b.height,b.bottom<=innerHeight+1,b.right<=innerWidth+1]; }); assert.ok(r[0]>0&&r[1]>0&&r[2]&&r[3],view+'/'+theme+': кнопка в экране '+r);
      const vis=await p.evaluate(()=>{ const r=el=>{ const b=el&&el.getBoundingClientRect(); return !!b&&b.width>0&&b.height>0&&b.bottom<=innerHeight+1; }; return [r(document.querySelector('#rk3Sol [data-smode="try"]')),r(document.querySelector('#rk3Sol [data-sstep="1"]'))]; });
      assert.deepEqual(vis,[true,true],'нижняя панель в экране');
      assert.deepEqual((await sentOf(p,/^fade$/)).map(x=>[x.t,x.k,x.a]),[['perp',3,'show']]);
      await p.click('.tg-glow'); await p.waitForSelector('.rk3t [data-tg="go"]',{timeout:8000});
      assert.match(await p.evaluate(()=>document.querySelector('.rk3t').innerText),/Попробуем пример с пропусками\? Первые 3 шага покажу, дальше строишь ты\./);
      assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'watch','до согласия режим не менялся');
      assert.deepEqual(H.errs,[]); } finally{ await H.close(); } } } finally{ await br.close(); } });

async function finish(p){ for(let i=0;i<40&&!(await p.$('#rk3Sol [data-snum]'));i++){ await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(150); }
  const ans=await p.evaluate(()=>String(Math.round(RK3P._.cur().sq.ans*10)/10).replace('.',','));
  await p.fill('#rk3Sol [data-snum] input',ans); await p.click('#rk3Sol [data-snum] button[type=submit]'); await p.waitForTimeout(700); }
const closeTutor=async p=>{ await p.evaluate(()=>{ const x=document.querySelector('.rk3t [data-x]'); if(x) x.click(); }); await p.waitForTimeout(400); };
const agree=async(p,tg)=>{ await lit(p); await p.click('.tg-glow'); await p.waitForSelector('.rk3t [data-tg="'+tg+'"]',{timeout:8000}); await p.click('.rk3t [data-tg="'+tg+'"]'); await p.waitForTimeout(400); await closeTutor(p); };
test('«вкл»: согласие в окне наставника — показано k шагов, остальное строит студент; k убывает 3 → 2 → 1 → 0; show/go/start; res: h = k, fd = k', E, async()=>{
  const br=await chromium.launch(); try{
    for(const want of [3,2,1,0]){ const H=await open(br,'phone',{arm:'on',keep:true}); try{ const p=H.page;
      await p.evaluate(n=>{ localStorage.setItem('f1-n-perp',String(n)); localStorage.removeItem('tg_seen'); },3-want);
      await p.reload(); await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000}); await p.waitForTimeout(600);
      await lit(p); const text=await p.evaluate(()=>{ document.querySelector('.tg-glow').click(); return null; }); await p.waitForSelector('.rk3t [data-tg="go"]',{timeout:8000});
      const said=await p.evaluate(()=>document.querySelector('.rk3t').innerText); if(want>0) assert.ok(said.includes('Первые '+want+' '),said); else assert.match(said,/Все \d+ шаг/);
      await p.click('.rk3t [data-tg="go"]'); await p.waitForTimeout(400); await closeTutor(p);
      const st=await p.evaluate(()=>{ const C=RK3P._.cur(); return {mode:C.mode,k:C.k,rev:Object.keys(C.rev).map(Number),n:localStorage.getItem('f1-n-perp'),solve:!!document.querySelector('#rk3Sol [data-sreveal]')}; });
      assert.equal(st.mode,'try'); assert.equal(st.k,0); assert.deepEqual(st.rev,Array.from({length:want},(_,i)=>i)); assert.equal(st.n,String(3-want+1)); assert.equal(st.solve,want===0);
      for(let i=0;i<want;i++){ assert.equal(await p.evaluate(()=>!document.querySelector('#rk3Sol [data-sreveal]')&&!!document.querySelector('#rk3Sol [data-sstep="1"]')),true,'показанный шаг '+(i+1));
        await p.evaluate(()=>document.querySelector('#rk3Sol [data-sstep="1"]').click()); await p.waitForTimeout(200); }
      assert.ok(await p.$('#rk3Sol [data-sreveal]'),'после показанных — «Сверить»'); assert.equal(await p.evaluate(()=>RK3P._.cur().k),want);
      await finish(p);
      const fade=await sentOf(p,/^fade$/), start=await sentOf(p,/^start$/), res=await sentOf(p,/^res$/);
      assert.deepEqual(fade.map(x=>[x.a,x.k]),[['show',want],['go',want]]); assert.ok(fade.every(x=>x.t==='perp'&&/^[0-9a-z]+$/.test(x.sd)));
      assert.equal(start.length,1); assert.equal(res.length,1); assert.equal(res[0].ok,1); assert.equal(res[0].h,want); assert.equal(res[0].sd,fade[1].sd);
      if(want>0){ assert.equal(res[0].fd,want); assert.match(await p.evaluate(()=>document.querySelector('#rk3Sol .rk3-qe').textContent),/с подсказкой/); } else assert.equal('fd' in res[0],false);
      assert.deepEqual(H.errs,[]); } finally{ await H.close(); } } } finally{ await br.close(); } });

test('«вкл»: отказ — как обычно (no, режим не менялся, счётчик не растёт); «Смотрю» и «Решу сам» работают; в тот же день свечения нет', E, async()=>{
  const br=await chromium.launch(); try{ const H=await open(br,'phone',{arm:'on',keep:true}); try{ const p=H.page;
    await p.evaluate(()=>localStorage.removeItem('tg_seen')); await p.reload(); await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq); await p.waitForTimeout(600);
    await agree(p,'no'); assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'watch'); assert.equal(await p.evaluate(()=>localStorage.getItem('f1-n-perp')),null);
    assert.deepEqual((await sentOf(p,/^fade$/)).map(x=>x.a),['show','no']);
    await p.click('#rk3Sol .rk3-sb [data-smode="try"]'); await p.waitForTimeout(400); assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'try');
    assert.equal(await p.evaluate(()=>window.F1UI.k(RK3P._.cur())),0,'обычное «Решу сам»: k = 0, h не меняется');
    await p.reload(); await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq); await p.waitForTimeout(3000);
    assert.equal(await p.evaluate(()=>[TUTORGLOW.active,!!document.querySelector('.tg-glow')]).then(JSON.stringify),'[null,false]','в тот же день — не больше раза');
  } finally{ await H.close(); } } finally{ await br.close(); } });

test('сбой внутри: localStorage f1-, TUTORGLOW бросает или отсутствует, LABC.ev — страница работает как обычный сайт', E, async()=>{
  const br=await chromium.launch(); try{
    const cases=[
      ['localStorage f1- бросает',()=>{ const g=Storage.prototype.getItem, s=Storage.prototype.setItem; Storage.prototype.getItem=function(k){ if(/^f1-/.test(k)) throw new Error('x'); return g.call(this,k); }; Storage.prototype.setItem=function(k,v){ if(/^f1-/.test(k)) throw new Error('x'); return s.call(this,k,v); }; }],
      ['TUTORGLOW.glow бросает',()=>{ window.addEventListener('DOMContentLoaded',()=>{ setTimeout(()=>{ if(window.TUTORGLOW) window.TUTORGLOW.glow=()=>{ throw new Error('x'); }; },0); }); Object.defineProperty(window,'TUTORGLOW',{configurable:true,set(v){ Object.defineProperty(window,'TUTORGLOW',{value:Object.assign({},v,{glow(){ throw new Error('x'); }}),writable:true,configurable:true}); },get(){ return undefined; }}); }],
      ['нет TUTORGLOW',()=>{ Object.defineProperty(window,'TUTORGLOW',{configurable:true,set(){},get(){ return undefined; }}); }],
      ['LABC.ev для fade бросает',()=>{ window.addEventListener('DOMContentLoaded',()=>{ const L=window.LABC; if(!L) return; const e=L.ev; L.ev=function(n){ if(n==='fade') throw new Error('x'); return e.apply(this,arguments); }; }); }]];
    for(const [name,init] of cases){ const H=await open(br,'phone',{arm:'on',init:'('+init+')()'}); try{ const p=H.page; await p.waitForTimeout(2500);
      assert.ok(await p.$('#rk3Sol [data-sstep="1"]'),name+': «Смотреть разбор»'); assert.ok(await p.$('#rk3Sol .rk3-sb [data-smode="try"]'),name+': «Решу сам»');
      await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(300);
      assert.ok(await p.evaluate(()=>RK3P._.cur().k)>=0,name+': шаги листаются'); assert.deepEqual(H.errs,[],name); } finally{ await H.close(); } } } finally{ await br.close(); } });
