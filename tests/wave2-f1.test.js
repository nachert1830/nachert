/* Волна 2, F1 (e11-fade «Пример с пропусками»): new/fade.js + точки вызова в new/index.html.
   node --test tests/wave2-f1.test.js
   1) модуль в песочнице (vm): «выкл» и любые сбои = '', k: 3 → 2 → 1 → 0 и не больше N − 1, события и поля;
   2) настоящая страница (Playwright, tests/s2-harness.js): «выкл» = нет кнопки и снимок как на claude/wave2-r (index.html оттуда подставляется
      в тот же стенд); «вкл» = кнопка видна на 390×844 и 1280×900 в обеих темах, показано k шагов, k убывает, события и res (h = подсказки + k, fd = k);
      сбой внутри (localStorage, помощник, событие) — страница работает как обычно. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm'), cp=require('child_process');
const ROOT=path.join(__dirname,'..'), src=f=>fs.readFileSync(path.join(ROOT,'new',f),'utf8');

/* ── 1. модуль в песочнице ── */
function load(LABC,store){ const st=store||{}; const sb={ document:{ addEventListener(){}, getElementById:()=>null, head:{appendChild(){}} },
    localStorage:{ getItem:k=>k in st?st[k]:null, setItem:(k,v)=>{ st[k]=String(v); } }, location:{hash:'#/ng/rk3/p/perp'}, addEventListener(){} };
  sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; vm.createContext(sb); vm.runInContext(src('fade.js'),sb); sb.st=st; return sb; }
const helper=(arm,log)=>({ pick:id=>arm[id]||null, on:id=>(arm[id]||'off')==='on', ev:(e,o)=>{ if(log) log.push([e,JSON.parse(JSON.stringify(o))]); } });
const cur=o=>Object.assign({mode:'watch',self:null,sq:{steps:[{},{},{},{},{}]},seed:123456,k:-1},o||{});
const ON=helper({'e11-fade':'on'});

test('кнопка только при LABC.pick(e11-fade) === "on"; нет помощника / нет записи / off / ошибка / другой эксперимент → пусто', ()=>{
  const h=L=>load(L).F1UI.html(cur(),'perp');
  assert.equal(h(),'','нет LABC'); assert.equal(h({}),'','нет LABC.pick');
  assert.equal(h(helper({'e11-fade':'off'})),'','ветвь off');
  assert.equal(h({pick:()=>null,ev(){}}),'','нет записи');
  assert.equal(h({pick(){ throw new Error('x'); },ev(){}}),'','помощник бросил ошибку');
  assert.equal(h(helper({'e12-explain':'on'})),'','включён другой эксперимент');
  assert.match(h(ON),/data-f1-go/);
});
test('только на условии с задачей: нет задачи / нет темы / уже сверено / одна задача из одного шага — пусто', ()=>{
  const F=load(ON).F1UI;
  assert.equal(F.html(cur({sq:null}),'perp'),''); assert.equal(F.html(cur(),''),''); assert.equal(F.html(null,'perp'),'');
  assert.equal(F.html(cur({self:true}),'perp',''),'');
  assert.equal(F.html(cur({sq:{steps:[{}]}}),'perp'),'','N = 1: показывать нечего (k ≤ N − 1 = 0)');
  assert.equal(F.html(cur({sq:{}}),'perp'),'','нет steps — не падает');
});
test('k: 3 → 2 → 1 → 0, не больше N − 1; счётчик — localStorage f1-n-<тема>', ()=>{
  const sb=load(ON), F=sb.F1UI; assert.equal(F.kFor('perp',6),3); assert.equal(F.kFor('perp',3),2,'N = 3 → не больше 2'); assert.equal(F.kFor('perp',2),1);
  sb.st['f1-n-perp']='1'; assert.equal(F.kFor('perp',6),2); sb.st['f1-n-perp']='2'; assert.equal(F.kFor('perp',6),1);
  sb.st['f1-n-perp']='3'; assert.equal(F.kFor('perp',6),0); sb.st['f1-n-perp']='99'; assert.equal(F.kFor('perp',6),0); sb.st['f1-n-perp']='-4'; assert.equal(F.kFor('perp',6),3);
  sb.st['f1-n-perp']='мусор'; assert.equal(F.kFor('perp',6),3); assert.equal(F.kFor('tsph',6),3,'счётчик — по теме');
  assert.match(sb.F1UI.html(cur(),'perp'),/Покажу 3 шага из 5/);
});
test('localStorage бросает — k = 3, страница не падает', ()=>{
  const sb=load(ON); sb.localStorage={ getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); } };
  assert.equal(sb.F1UI.kFor('perp',6),3); assert.match(sb.F1UI.html(cur(),'perp'),/data-f1-go/);
});
test('событие показа fade {t, sd base36, k, a:show} — раз на страницу темы; k текущей кнопки', ()=>{
  const log=[], sb=load(helper({'e11-fade':'on'},log)), F=sb.F1UI;
  F.html(cur(),'perp'); F.html(cur(),'perp'); assert.equal(log.length,1);
  assert.deepEqual(log[0],['fade',{t:'perp',sd:(123456).toString(36),k:3,a:'show'}]);
  F.html(cur(),'tsph'); assert.equal(log.length,2,'другая тема — отдельная страница');
});
test('нажатие: режим «Решу сам», первые k шагов раскрыты; fade a:go {t, sd, k}; start — только если режим был «Смотрю»; счётчик +1', ()=>{
  const log=[], sb=load(helper({'e11-fade':'on'},log)); let click=null; sb.document.addEventListener=(t,f)=>{ click=f; }; vm.runInContext(src('fade.js'),sb);
  const F=sb.F1UI, C=cur(), upd=()=>{ C.upd=(C.upd||0)+1; }; F.bind({},C,upd,'perp');
  const btn={}; click({target:{closest:s=>s==='[data-f1-go]'?btn:null}});
  assert.equal(C.mode,'try'); assert.equal(C.k,0); assert.deepEqual(Object.keys(C.rev).map(Number),[0,1,2]); assert.equal(JSON.stringify(C.hint),'{}'); assert.equal(C.upd,1);
  assert.equal(F.k(C),3,'показано 3 шага'); assert.equal(sb.st['f1-n-perp'],'1');
  assert.deepEqual(log.filter(x=>x[0]==='fade').map(x=>x[1]),[{t:'perp',sd:(123456).toString(36),k:3,a:'go'}]);
  assert.equal(log.filter(x=>x[0]==='start').length,1);
  /* второй раз в режиме «Решу сам» (try) — start не дублируется, k = 2 */
  const C2=cur({mode:'try',seed:77}); F.bind({},C2,upd,'perp'); click({target:{closest:s=>s==='[data-f1-go]'?btn:null}});
  assert.equal(F.k(C2),2); assert.equal(log.filter(x=>x[0]==='start').length,1);
  click({target:{closest:()=>null}}); assert.equal(sb.st['f1-n-perp'],'2','клик мимо — ничего');
  C2.seed=78; assert.equal(F.k(C2),0,'новый вариант (другая задача этого типа) — обычное «Решу сам»: k = 0');
  C2.seed=77; C2.mode='watch'; assert.equal(F.k(C2),0,'не в режиме try — 0');
});
test('index.html: подключение одной строкой ?v=1, точки вызова F1 — обёрнуты в try, h = подсказки + k, fd; класс f1- не задет', ()=>{
  const html=src('index.html');
  assert.equal((html.match(/<script src="fade\.js/g)||[]).length,1); assert.match(html,/<script src="fade\.js\?v=1" defer><\/script><!-- F1: e11-fade -->/);
  assert.match(html,/if\(k<0&&window\.F1UI&&!\(window\.LABUI&&LABUI\.predOn\(CUR\)\)\) try\{ txt=F1UI\.html\(CUR,id\)\+txt; \}catch\(_\)\{\}/);
  assert.match(html,/F1UI\.bind\(v,CUR,upd,id\)/);
  assert.match(html,/addRes\(id,ok,Object\.keys\(CUR\.hint\)\.length\+\(window\.F1UI\?F1UI\.k\(CUR\):0\),\{fd:window\.F1UI\?F1UI\.k\(CUR\):0,/);
  assert.match(html,/if\(o\.fd>0\) e\.fd=o\.fd;/);
  assert.ok(!/\bf1-/.test(html.replace(/f1-n-|F1UI|fade\.js/g,'')),'f1- встречается в index.html');
  for(const f of fs.readdirSync(path.join(ROOT,'new')).filter(f=>/\.(css|js)$/.test(f)&&f!=='fade.js')) assert.ok(!/\.f1-|"f1-|data-f1/.test(src(f)),'f1- встречается в new/'+f);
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
const btnInfo=p=>p.evaluate(()=>{ const b=document.querySelector('.f1-go'); if(!b) return null; const r=b.getBoundingClientRect(), cs=getComputedStyle(b);
  return {w:Math.round(r.width),h:Math.round(r.height),display:cs.display,vis:cs.visibility,op:cs.opacity,inX:r.left>=0&&r.right<=innerWidth}; });
const E=chromium?{}:{skip:'нет playwright'};

const snap=async(br,view,base)=>{ const H=await open(br,view,{arm:'off',base}); try{ const p=H.page; return {png:await p.screenshot({animations:'disabled'}),html:(await p.evaluate(()=>document.querySelector('#rk3Sol').outerHTML)).replace(/\s+/g,' ')}; } finally{ await H.close(); } };
test('«выкл»: кнопки нет, ни стиля, ни события fade; снимок телефон и компьютер совпадает с claude/wave2-r', E, async()=>{
  const br=await chromium.launch(); try{
    for(const view of ['phone','desktop']){
      for(const arm of ['off','']){   /* '' — без принудительной ветви: вне окна и в автотесте — «как до волны» = off */
        const H=await open(br,view,{arm}); try{ const p=H.page;
          assert.equal(await p.evaluate(()=>!!document.querySelector('[data-f1-go],.f1-row,.f1-go')||!!document.getElementById('f1Css')),false,view+'/'+arm+': есть элементы F1');
          assert.deepEqual(await sentOf(p,/^fade$/),[],'события fade в «выкл»');
          assert.equal(await p.evaluate(()=>typeof F1UI),'object','модуль загружен (но ничего не рисует)'); } finally{ await H.close(); } }
      if(!BASE) continue;
      let ok=false, why=''; for(let t=0;t<3&&!ok;t++){ const a=await snap(br,view,false), b=await snap(br,view,true);   /* до 3 попыток: при нагрузке машины кадр может не успеть дорисоваться */
        why=a.html!==b.html?'разметка условия отличается от claude/wave2-r':!a.png.equals(b.png)?'снимок «выкл» не совпал с claude/wave2-r пиксель в пиксель':''; ok=!why; }
      assert.ok(ok,view+': '+why); } } finally{ await br.close(); } });

test('«вкл»: кнопка видна (размер > 0, в пределах экрана) на 390×844 и 1280×900, светлая и тёмная тема; событие show', E, async()=>{
  const br=await chromium.launch(); try{
    for(const view of ['phone','desktop']) for(const theme of ['light','dark']){ const H=await open(br,view,{arm:'on',theme}); try{ const p=H.page, i=await btnInfo(p);
      assert.ok(i,view+'/'+theme+': кнопки нет'); assert.ok(i.w>0&&i.h>=40,view+'/'+theme+': размер '+i.w+'×'+i.h); assert.equal(i.display,'flex'); assert.equal(i.vis,'visible'); assert.equal(i.op,'1'); assert.ok(i.inX,'за краем экрана');
      assert.equal(await p.evaluate(()=>document.querySelectorAll('.f1-go').length),1,'не больше одного нового элемента');
      const inView=await p.evaluate(()=>{ const b=document.querySelector('.f1-go').getBoundingClientRect(), pn=document.querySelector('#rk3Sol .rkp-solt').getBoundingClientRect(); return b.top>=pn.top-1&&b.bottom<=pn.bottom+1&&b.bottom<=innerHeight; }); assert.ok(inView,view+'/'+theme+': кнопка не видна в поле пояснения без прокрутки');
      assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()!==''),true);
      const sh=await sentOf(p,/^fade$/); assert.equal(sh.length,1); assert.deepEqual([sh[0].t,sh[0].k,sh[0].a,typeof sh[0].sd],['perp',3,'show','string']);
      assert.deepEqual(H.errs,[]); } finally{ await H.close(); } } } finally{ await br.close(); } });

test('«вкл»: нажатие — показано k шагов, остальное строит студент; k убывает 3 → 2 → 1 → 0; события go/start; res: h = k, fd = k', E, async()=>{
  const br=await chromium.launch(); try{
    for(const want of [3,2,1,0]){ const H=await open(br,'phone',{arm:'on',keep:want!==3}); try{ const p=H.page;
      if(want===3){ await p.evaluate(()=>{ localStorage.removeItem('f1-n-perp'); }); }
      else await p.evaluate(n=>localStorage.setItem('f1-n-perp',String(n)),3-want);
      await p.reload(); await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000}); await p.waitForTimeout(600);
      const N=await p.evaluate(()=>RK3P._.cur().sq.steps.length); assert.ok(N>want);
      const txt=await p.evaluate(()=>document.querySelector('.f1-go small').textContent); if(want>0) assert.ok(txt.startsWith('Покажу '+want+' '),txt); else assert.match(txt,/^Все \d+ шаг(а|ов)? — сам/);
      assert.equal(await p.evaluate(()=>document.querySelectorAll('.f1-d.on').length),want,'точки: показано');
      await p.click('.f1-go'); await p.waitForTimeout(500);
      const st=await p.evaluate(()=>{ const C=RK3P._.cur(); return {mode:C.mode,k:C.k,rev:Object.keys(C.rev).map(Number),n:localStorage.getItem('f1-n-perp'),btn:!!document.querySelector('.f1-go'),solve:!!document.querySelector('#rk3Sol [data-sreveal]')}; });
      assert.equal(st.mode,'try'); assert.equal(st.k,0); assert.deepEqual(st.rev,Array.from({length:want},(_,i)=>i)); assert.equal(st.n,String(3-want+1)); assert.equal(st.btn,false);
      assert.equal(st.solve,want===0,'k=0 — первый же шаг строит студент (как «Решу сам»)');
      /* пройти показанные шаги кнопкой «Дальше»: шаг виден с текстом; затем — шаг, который строит сам */
      for(let i=0;i<want;i++){ assert.equal(await p.evaluate(()=>!document.querySelector('#rk3Sol [data-sreveal]')&&!!document.querySelector('#rk3Sol [data-sstep="1"]')),true,'показанный шаг '+(i+1)+': «Дальше», а не «Сверить»');
        await p.evaluate(()=>document.querySelector('#rk3Sol [data-sstep="1"]').click()); await p.waitForTimeout(200); }
      assert.ok(await p.$('#rk3Sol [data-sreveal]'),'после '+want+' показанных — шаг строит сам: «Сверить»'); assert.equal(await p.evaluate(()=>RK3P._.cur().k),want);
      /* дойти до числа и сверить верным ответом */
      for(let i=0;i<40&&!(await p.$('#rk3Sol [data-snum]'));i++){ await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(150); }
      const ans=await p.evaluate(()=>String(Math.round(RK3P._.cur().sq.ans*10)/10).replace('.',','));
      await p.fill('#rk3Sol [data-snum] input',ans); await p.click('#rk3Sol [data-snum] button[type=submit]'); await p.waitForTimeout(700);
      const fade=await sentOf(p,/^fade$/), start=await sentOf(p,/^start$/), res=await sentOf(p,/^res$/);
      assert.deepEqual(fade.map(x=>[x.a,x.k]),[['show',want],['go',want]]); assert.ok(fade.every(x=>x.t==='perp'&&/^[0-9a-z]+$/.test(x.sd)));
      assert.equal(start.length,1,'start — один раз (смена режима watch → try)');
      assert.equal(res.length,1); assert.equal(res[0].ok,1); assert.equal(res[0].h,want,'h = подсказки (0) + показанные шаги'); assert.equal(res[0].sd,fade[1].sd,'тот же вариант');
      if(want>0) assert.equal(res[0].fd,want); else assert.equal('fd' in res[0],false,'k = 0 — обычное «Решу сам», fd нет');
      if(want>0) assert.match(await p.evaluate(()=>document.querySelector('#rk3Sol .rk3-qe').textContent),/с подсказкой/,'показанные шаги — опора: «с подсказкой»');
      assert.deepEqual(H.errs,[]);
    } finally{ await H.close(); } } } finally{ await br.close(); } });

test('«вкл»: «Смотрю» и «Решу сам» не меняются; с подсказкой k считается сверх неё; «Другая задача» — обычное «Решу сам» (k = 0)', E, async()=>{
  const br=await chromium.launch(); try{ const H=await open(br,'phone',{arm:'on'}); try{ const p=H.page;
    assert.ok(await p.$('#rk3Sol [data-sstep="1"]')); assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'watch');
    await p.click('#rk3Sol .rk3-sb [data-smode="try"]'); await p.waitForTimeout(400);
    assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'try'); assert.equal(await p.evaluate(()=>RK3P._.F1UI),undefined);
    assert.equal(await p.evaluate(()=>window.F1UI.k(RK3P._.cur())),0,'обычное «Решу сам»: k = 0, h не меняется');
    assert.equal(await p.evaluate(()=>document.querySelectorAll('.f1-go').length),0,'на шагах кнопки нет — только на условии');
    assert.deepEqual((await sentOf(p,/^fade$/)).map(x=>x.a),['show'],'go не было');
  } finally{ await H.close(); } } finally{ await br.close(); } });

test('сбой внутри: localStorage, помощник, событие — страница работает как обычный сайт', E, async()=>{
  const br=await chromium.launch(); try{
    const cases=[
      ['localStorage f1- бросает',()=>{ const g=Storage.prototype.getItem, s=Storage.prototype.setItem; Storage.prototype.getItem=function(k){ if(/^f1-/.test(k)) throw new Error('x'); return g.call(this,k); }; Storage.prototype.setItem=function(k,v){ if(/^f1-/.test(k)) throw new Error('x'); return s.call(this,k,v); }; },true],
      ['помощник LABC.ev для fade бросает',()=>{ window.addEventListener('DOMContentLoaded',()=>{ const L=window.LABC; if(!L) return; const e=L.ev; L.ev=function(n,o){ if(n==='fade') throw new Error('x'); return e.apply(this,arguments); }; }); },true],
      ['F1UI.html бросает при вызове из solHTML',null,false]];
    for(const [name,init,goes] of cases){ const H=await open(br,'phone',{arm:'on',init:init?`(${init})()`:undefined}); try{ const p=H.page;
      if(!init) await p.evaluate(()=>{ window.F1UI.html=()=>{ throw new Error('boom'); }; RK3P._.cur().redraw&&RK3P._.cur().redraw(); });
      await p.waitForTimeout(300);
      assert.ok(await p.$('#rk3Sol [data-sstep="1"]'),name+': «Смотреть разбор» на месте'); assert.ok(await p.$('#rk3Sol .rk3-sb [data-smode="try"]'),name+': «Решу сам» на месте');
      if(goes&&await p.$('.f1-go')){ await p.click('.f1-go'); await p.waitForTimeout(400); assert.equal(await p.evaluate(()=>RK3P._.cur().mode),'try',name+': режим начат'); }
      await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(300);
      assert.ok(await p.evaluate(()=>RK3P._.cur().k)>=0,name+": шаги листаются");
      assert.deepEqual(H.errs.filter(e=>!/boom|Error: x/.test(e)),[],name+': ошибки страницы'); } finally{ await H.close(); } } } finally{ await br.close(); } });
