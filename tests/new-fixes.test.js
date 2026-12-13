/* Копия /new/: поведение после ревью 13.12.
   node --test tests/new-fixes.test.js
   1. Колода «ДЗ» (new/dzdeck.js): смена варианта при раскрытой карточке — подпись и ссылки решения нового варианта.
   4. Таймеры фокуса листа и карточки снимаются при закрытии.
   6. «Ссылка скопирована» (FX.copy, 3D copyLink в new/index.html) — только если копирование удалось.
   7. Полоса подготовки (new/method.js dzDeckCard): 0 из N — без заливки.
   10. Холсты главной (new/blue.js): убранный холст отписывается от visibilitychange и наблюдателей. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm'), http=require('http');
const ROOT=path.join(__dirname,'..'), rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const HTML=rd('new/index.html');
const cut=(s,a,b)=>{ const i=s.indexOf(a); assert.ok(i>=0,'нет '+a); const j=s.indexOf(b,i); assert.ok(j>i,'нет конца '+b); return s.slice(i,j); };

/* ── 7. полоса подготовки ── */
function deckCard(done,n,has){
  const sb={ HDZ:(id,v)=>'#/'+id+(v!=null?'/'+v:''), dzMyN:()=>12, DZR:{has:()=>!!has,list:()=>[]}, localStorage:{getItem:()=>null},
    PREP:{PLANS:{ng1:{skills:Array.from({length:n},(_,i)=>({t:'s'+i,topic:'t'+i}))}},stDone:(id,i)=>i<done},
    document:{addEventListener(){}} };
  sb.window=sb.self=sb; vm.createContext(sb); vm.runInContext(rd('new/method.js'),sb);
  return sb.dzDeckCard({id:'ng1',course:'ng'}); }
const bar=h=>(h.match(/<span class="ddl-t"><i style="([^"]*)"><\/i><em>([^<]*)<\/em>/)||[]).slice(1);
test('7: полоса подготовки — 0 из N пустая, 1 и N из N залиты, подпись есть', ()=>{
  const [s0,l0]=bar(deckCard(0,4,true)); assert.equal(s0,'width:0;min-width:0'); assert.equal(l0,'0 из 4');
  const [s1,l1]=bar(deckCard(1,4,true)); assert.equal(s1,'width:25%'); assert.equal(l1,'1 из 4');
  const [s4,l4]=bar(deckCard(4,4,false)); assert.equal(s4,'width:100%'); assert.equal(l4,'4 из 4');
  assert.equal(bar(deckCard(1,20,true))[0],'width:8%');   /* малая доля — по-прежнему не тоньше 8 % */
  assert.match(deckCard(0,4,true),/Решение · вариант 12/); assert.doesNotMatch(deckCard(0,4,false),/Решение/); });

/* ── 6. копирование ссылки ── */
function fakeDoc(exec){ const calls={exec:0}; return {calls, body:{appendChild(){}}, execCommand(){ calls.exec++; if(exec==='throw') throw new Error('x'); return exec; },
  createElement:()=>({style:{},setAttribute(){},select(){},remove(){}})}; }
const tick=()=>new Promise(r=>setTimeout(r,0));
async function fxCopy(clip,exec){ const notes=[], prompts=[], document=fakeDoc(exec);
  const sb={FX:{note:m=>notes.push(m)}, document, prompt:(a,b)=>prompts.push(b), navigator:clip?{clipboard:{writeText:()=>clip==='ok'?Promise.resolve():Promise.reject(new Error('no'))}}:{}};
  vm.createContext(sb); vm.runInContext(cut(HTML,'FX.copy=function','\n};')+'\n};',sb); sb.FX.copy('https://x/#/a'); await tick(); await tick(); return {notes,prompts,exec:document.calls.exec}; }
test('6: FX.copy — «скопирована» только при успехе, иначе адрес для ручного копирования', async ()=>{
  let r=await fxCopy('ok'); assert.equal(r.notes.length,1); assert.equal(r.prompts.length,0);
  r=await fxCopy(null,true); assert.equal(r.notes.length,1); assert.equal(r.prompts.length,0);
  r=await fxCopy(null,false); assert.equal(r.notes.length,0,'execCommand false — без «скопирована»'); assert.deepEqual(r.prompts,['https://x/#/a']);
  r=await fxCopy('fail',false); assert.equal(r.notes.length,0); assert.deepEqual(r.prompts,['https://x/#/a']);
  r=await fxCopy(null,'throw'); assert.equal(r.notes.length,0); assert.equal(r.prompts.length,1); });
async function copyLink(clip,exec){ const msgs=[], document=fakeDoc(exec);
  const sb={msg:m=>msgs.push(m), link:()=>'https://x/#/3d/a', history:{replaceState(){}}, document,
    navigator:clip?{clipboard:{writeText:()=>clip==='ok'?Promise.resolve():Promise.reject(new Error('no'))}}:{}};
  vm.createContext(sb); vm.runInContext(cut(HTML,'function copyLink(){','\nfunction exportPNG'),sb); sb.copyLink(); await tick(); await tick(); return msgs; }
test('6: 3D «Ссылка на сцену скопирована» — только при успехе', async ()=>{
  assert.deepEqual(await copyLink('ok'),['Ссылка на сцену скопирована']);
  assert.deepEqual(await copyLink(null,true),['Ссылка на сцену скопирована']);
  assert.deepEqual(await copyLink(null,false),['Ссылка в адресной строке — скопируй её оттуда']);
  assert.deepEqual(await copyLink('fail',false),['Ссылка в адресной строке — скопируй её оттуда']); });

/* ── 10. холсты главной ── */
test('10: убранный холст отписывается от visibilitychange и наблюдателей', ()=>{
  const ls={}, add=(t,f)=>{ (ls[t]=ls[t]||new Set()).add(f); }, rem=(t,f)=>{ ls[t]&&ls[t].delete(f); };
  const obs=[]; class O{ constructor(f){ this.f=f; this.on=true; obs.push(this); } observe(){} disconnect(){ this.on=false; } }
  const cv={dataset:{bnart:'heart'},isConnected:true,width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}})}),getBoundingClientRect:()=>({width:100,height:100})};
  let canv=[cv];
  const document={documentElement:{classList:{contains:()=>false,add(){},remove(){}}}, readyState:'complete', visibilityState:'visible', addEventListener:add, removeEventListener:rem,
    getElementById:()=>null, querySelector:()=>null, querySelectorAll:s=>/canvas/.test(s)?canv.filter(c=>c.isConnected&&!c.dataset.on):[]};
  const sb={document, addEventListener(){}, matchMedia:()=>({matches:false,addEventListener(){}}), requestAnimationFrame:()=>1, cancelAnimationFrame(){}, performance:{now:()=>0},
    devicePixelRatio:1, innerWidth:1000, MutationObserver:O, ResizeObserver:O, IntersectionObserver:O, NodeFilter:{}, setTimeout:()=>0, Math, Array, Set, Proxy};
  sb.window=sb.self=sb; vm.createContext(sb);
  try{ vm.runInContext(rd('new/blue.js'),sb); }catch(e){ /* хвост файла про другие экраны — не нужен */ }
  assert.ok(sb.BLUE,'BLUE загружен'); assert.equal(cv.dataset.on,'1');
  const n0=ls.visibilitychange?ls.visibilitychange.size:0; assert.equal(n0,1,'один слушатель на холст');
  const mine=obs.filter(o=>o.on&&o.constructor===O).length;
  sb.BLUE.art.scan(); assert.equal(ls.visibilitychange.size,1,'повторный scan не добавляет слушателя');
  cv.isConnected=false; sb.BLUE.art.scan();
  assert.equal(ls.visibilitychange.size,0,'слушатель снят'); assert.equal(cv.dataset.on,undefined);
  assert.ok(obs.filter(o=>o.on).length<mine,'наблюдатели отключены');
  /* холст вернули на страницу — монтируется заново */
  cv.isConnected=true; sb.BLUE.art.scan(); assert.equal(cv.dataset.on,'1'); assert.equal(ls.visibilitychange.size,1); });

/* ── 1, 4. колода «ДЗ» в браузере ── */
let PW=null; try{ PW=require('playwright'); }catch(e){}
test('1, 4: колода — смена варианта при раскрытой карточке, таймеры фокуса', {skip:!PW&&'нет playwright', timeout:180000}, async ()=>{
  const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
  const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(res=>srv.listen(0,'127.0.0.1',res)); const base='http://127.0.0.1:'+srv.address().port;
  const br=await PW.chromium.launch();
  try{
    const c=await br.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'}); await c.route(u=>!u.href.startsWith(base),r=>r.abort());
    const page=await c.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
    await page.goto(base+'/new/#/dz/ng'); await page.waitForFunction(()=>window.DZR&&typeof dzSetVar==='function'&&document.querySelector('#nd-stage .k'),null,{timeout:60000});
    /* задание с решением для 12 и 13 и (если есть) — с решением для 12, но без решения для 13 */
    const pick=await page.evaluate(()=>{ const L=DZR.list('ng').map(d=>d.id); return {both:L.find(id=>DZR.has(id,12)&&DZR.has(id,13)), only:L.find(id=>DZR.has(id,12)&&!DZR.has(id,13))}; });
    assert.ok(pick.both,'есть задание с решениями 12 и 13');
    const openCard=async id=>{ await page.evaluate(id=>{ dzSetVar(12); },id); await page.evaluate(()=>{ location.hash='#/'; }); await page.waitForTimeout(50);
      await page.evaluate(()=>{ location.hash='#/dz/ng'; }); await page.waitForTimeout(100);
      const i=await page.evaluate(id=>{ const n=DZR.get(id).num, ks=[...document.querySelectorAll('#nd-stage .k')]; return ks.findIndex(k=>/^Задание (\d+)/.exec(k.getAttribute('aria-label'))[1]===String(n)); },id);
      assert.ok(i>=0,'карточка '+id);
      for(let t=0;t<2&&!(await page.evaluate(()=>document.getElementById('nd').classList.contains('nd-fx')));t++){ await page.evaluate(i=>document.querySelectorAll('#nd-stage .k')[i].click(),i); await page.waitForTimeout(100); }
      assert.ok(await page.evaluate(()=>document.getElementById('nd').classList.contains('nd-fx')),'карточка раскрыта'); };
    const setVar=async n=>{ await page.evaluate(()=>document.getElementById('nd-vbtn').click()); await page.waitForTimeout(120);
      await page.evaluate(n=>document.querySelector('#nd-sheet [data-v="'+n+'"]').click(),n); await page.waitForTimeout(150); };
    const det=()=>page.evaluate(()=>{ const d=document.getElementById('nd-det'); return {open:document.getElementById('nd').classList.contains('nd-fx'), txt:d.textContent, hrefs:[...d.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')), vtx:(document.getElementById('nd-vtx')||{}).textContent||''}; });

    await openCard(pick.both); let d=await det(); assert.match(d.txt,/Решение · вариант 12/);
    await setVar(13); d=await det();
    assert.ok(d.open,'то же задание раскрыто заново'); assert.match(d.vtx,/13/,'номер в шапке');
    assert.match(d.txt,/Решение · вариант 13/); assert.doesNotMatch(d.txt,/вариант 12/);
    assert.ok(d.hrefs.includes('#/'+pick.both+'/13'),'ссылка на разбор 13: '+d.hrefs); assert.ok(!d.hrefs.some(h=>/\/12$/.test(h)),'нет ссылки на 12');
    if(pick.only){ await openCard(pick.only); assert.match((await det()).txt,/вариант 12/);
      await setVar(13); d=await det(); assert.ok(d.open); assert.doesNotMatch(d.txt,/Решение · вариант/,'у 13 решения нет — кнопки нет'); assert.ok(!d.hrefs.some(h=>/\/1[23]$/.test(h))); }

    /* 4: карточку раскрыли и сразу ушли со страницы — через 400 мс фокус не уходит в скрытую панель */
    await openCard(pick.both); await page.evaluate(()=>{ document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); location.hash='#/'; });
    await page.waitForTimeout(500); assert.equal(await page.evaluate(()=>!!(document.activeElement&&document.activeElement.closest('#nd-det'))),false,'фокус не в закрытой карточке');
    /* лист варианта открыли и сразу закрыли — через 60 мс фокус не в листе */
    await page.evaluate(()=>{ location.hash='#/dz/ng'; }); await page.waitForTimeout(100);
    await page.evaluate(()=>{ document.getElementById('nd-vbtn').click(); document.getElementById('nd-veil').click(); document.body.focus(); }); await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>!!(document.activeElement&&document.activeElement.closest('#nd-sheet'))),false,'фокус не в закрытом листе');
    assert.deepEqual(errs,[]);
  } finally { await br.close(); srv.close(); } });
