/* Звезда наставника и свечение его кнопки (new/tutorstar.js, 08.12): иконка видна во всех местах; TUTORGLOW — загорается и гаснет,
   очередь, запретные моменты, нажатие открывает окно с репликой, onGo/onNo/onShow, сбой не ломает страницу.
   node --test tests/tutor-star.test.js   (нужен playwright; сеть наружу закрыта) */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
let srv, base, br, page, errs;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function fresh(hash,opt){ opt=opt||{};
  errs.length=0; await page.goto(base+'/new/#/'); await page.evaluate(()=>{ try{ localStorage.clear(); sessionStorage.clear(); localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); }catch(e){} });
  await page.goto(base+'/new/'+hash); await page.reload(); await page.waitForTimeout(2500);
  await page.evaluate(()=>{ const b=document.querySelector('.ckn [data-ck="n"]'); if(b) b.click(); }); await page.waitForTimeout(700); }
const E=(f,a)=>page.evaluate(f,a);
test.before(async()=>{
  srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); base='http://127.0.0.1:'+srv.address().port;
  const {chromium}=require('playwright'); br=await chromium.launch(); const c=await br.newContext({viewport:{width:1280,height:900}});
  await c.route(u=>!u.href.startsWith(base),r=>r.abort()); page=await c.newPage(); errs=[]; page.on('pageerror',e=>errs.push(String(e))); });
test.after(async()=>{ try{ await br.close(); }catch(e){} try{ srv.close(); }catch(e){} });

const box=sel=>E(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {w:r.width,h:r.height}; },sel);

test('иконка: одна звезда с градиентом в кнопке, в шапке окна — надпись «Мармелад» без значка (один персонаж, 21.12), старой звезды нет', async()=>{
  await fresh('#/ig4/7');
  const b=await box('.rk3t-fab svg.tstar'); assert.ok(b&&b.w>0&&b.h>0,'в кнопке Мармелада нет звезды');
  assert.equal(await E(()=>document.querySelectorAll('symbol#tstar').length),1,'символ звезды один');
  assert.equal(await E(()=>document.querySelectorAll('linearGradient#tstar-g').length),1);
  await E(()=>document.querySelector('.rk3t-fab').click()); await page.waitForTimeout(500);
  assert.equal(await E(()=>document.querySelectorAll('.rk3t-ic').length),0,'значок в шапке окна убран (решение владельца 14.12)');
  assert.match(await E(()=>document.querySelector('.rk3t-brand').textContent),/^Мармелад$/);
  assert.equal(await E(()=>document.documentElement.innerHTML.includes('M12 2.5l2.2 6.6')),false,'осталась старая звезда');
  assert.deepEqual(errs,[]); });
test('иконка: ДЗ начерта, размер кнопки не изменился, в кабинете (lk/tutor.js) та же звезда', async()=>{
  await fresh('#/ng4/13'); const b=await box('.rk3t-fab'); assert.deepEqual([Math.round(b.w),Math.round(b.h)],[56,56]);
  const s=await box('.rk3t-fab svg.tstar'); assert.deepEqual([Math.round(s.w),Math.round(s.h)],[26,26]);
  assert.match(fs.readFileSync(path.join(ROOT,'lk','tutor.js'),'utf8'),/TSTAR\.html/); });
test('иконка: строка под шагом РК3 и кнопка у задачи билета — звезда видна', async()=>{
  /* кнопки РК3 живут только с сервером подготовки — берём ту же страницу, что проверяет tests/rk3.js */
  const {_srv}=require('./rk3.js'); errs.length=0; await page.goto(base+'/new/');
  const S=await _srv(page,base+'/');
  await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); },S.token);
  await page.goto(base+'/new/#/ng/rk3/buy'); await page.reload(); await page.waitForTimeout(1500);
  await E(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code.toLowerCase().replace(/-/g,' ')); await page.waitForTimeout(1200);
  await page.goto(base+'/new/#/ng/rk3/p/perp'); await page.waitForTimeout(3000); await E(()=>{ const b=document.querySelector('.ckn [data-ck="n"]'); if(b) b.click(); });
  const r=await box('.rk3t-row .rk3t-c.pri svg.tstar'); assert.ok(r&&r.w>0,'в строке «С чего начать?» нет звезды'); assert.equal(Math.round(r.w),15);
  /* свечение выбирает кнопку в строке, когда угловая скрыта (телефон) */
  await E(()=>{ document.querySelector('.rk3t-fab').hidden=true; });
  assert.equal(await E(()=>{ TUTORGLOW.reset(); return TUTORGLOW.glow({id:'row',text:'t',ttl:1500}); }),true);
  assert.equal(await E(()=>!!document.querySelector('.rk3t-row .rk3t-c.pri.tg-glow')),true);
  await page.goto(base+'/new/#/ng/rk3/x'); await page.waitForTimeout(3000);
  if(await E(()=>!!document.querySelector('.rk3t-ask'))){ const a=await box('.rk3t-ask svg.tstar'); assert.ok(a&&a.w>0,'у задачи билета нет звезды'); }
  assert.deepEqual(errs,[]); });

test('glow: загорается на кнопке без новых элементов и сдвига, гаснет через ttl', async()=>{
  await fresh('#/ng4/13');
  const before=await E(()=>({n:document.querySelectorAll('*').length,r:JSON.stringify(document.querySelector('.rk3t-fab').getBoundingClientRect())}));
  assert.equal(await E(()=>TUTORGLOW.can()),true);
  const shown=await E(()=>{ window.__sh=0; return TUTORGLOW.glow({id:'g1',text:'Давай разберём',ttl:1500,onShow(){ window.__sh++; }}); }); assert.equal(shown,true);
  assert.equal(await E(()=>document.querySelector('.rk3t-fab').classList.contains('tg-glow')),true);
  assert.equal(await E(()=>window.__sh),1,'onShow не вызван');
  const mid=await E(()=>({n:document.querySelectorAll('*').length,r:JSON.stringify(document.querySelector('.rk3t-fab').getBoundingClientRect())}));
  assert.equal(mid.n,before.n,'появились элементы'); assert.equal(mid.r,before.r,'кнопка сдвинулась');
  assert.equal(await E(()=>getComputedStyle(document.querySelector('.rk3t-fab')).animationName),'tgPulse');
  await page.waitForTimeout(2000);
  assert.equal(await E(()=>document.querySelector('.rk3t-fab').classList.contains('tg-glow')),false,'не погасло');
  assert.equal(await E(()=>TUTORGLOW.active),null); assert.deepEqual(errs,[]); });
test('glow: очередь — по одному; тот же id в тот же день не загорается', async()=>{
  await fresh('#/ng4/13');
  const r=await E(()=>[TUTORGLOW.glow({id:'q1',text:'один',ttl:1200}),TUTORGLOW.glow({id:'q2',text:'два',ttl:1200}),TUTORGLOW.glow({id:'q1',text:'опять',ttl:1200}),TUTORGLOW.glow({id:'q2',text:'опять',ttl:1200}),TUTORGLOW.active,TUTORGLOW.can()]);
  assert.deepEqual(r,[true,true,false,false,'q1',false],'второй — в очередь, повторы отклонены, пока горит — can() ложь');
  await page.waitForTimeout(1200+1500+700); assert.equal(await E(()=>TUTORGLOW.active),'q2','после первого загорелся второй');
  await page.waitForTimeout(1300); assert.equal(await E(()=>TUTORGLOW.active),null);
  assert.equal(await E(()=>TUTORGLOW.glow({id:'q1',text:'ещё раз',ttl:1200})),false,'в тот же день повторно');
  await E(()=>{ const o=JSON.parse(localStorage.getItem('tg_seen')); o.q1='1999-1-1'; localStorage.setItem('tg_seen',JSON.stringify(o)); });
  assert.equal(await E(()=>TUTORGLOW.glow({id:'q1',text:'на другой день',ttl:1200})),true,'на следующий день можно'); });
test('glow: не загорается при открытом окне, после неверной сверки, рядом со строкой «Застрял?»; потухает, если момент наступил', async()=>{
  await fresh('#/ng4/13');
  assert.equal(await E(()=>{ const d=document.createElement('p'); d.className='lab-nudge'; d.id='tn'; document.body.appendChild(d); return [TUTORGLOW.can(),TUTORGLOW.why(),TUTORGLOW.glow({id:'n1',text:'x'})]; }).then(JSON.stringify),JSON.stringify([false,'nudge',false]));
  await E(()=>document.getElementById('tn').remove());
  const f=await E(()=>{ const d=document.createElement('div'); d.setAttribute('data-labfail',''); d.id='tf'; document.body.appendChild(d); return [TUTORGLOW.why(),TUTORGLOW.glow({id:'f1',text:'x'})]; }); assert.deepEqual(f,['fail',false]);
  await E(()=>document.getElementById('tf').remove());
  assert.equal(await E(()=>TUTORGLOW.why()),'fail','после сверки ещё несколько секунд — тишина');
  await E(()=>TUTORGLOW.reset());   /* сброс снимает и хвост неверной сверки */
  await E(()=>document.querySelector('.rk3t-fab').click()); await page.waitForTimeout(500);
  assert.deepEqual(await E(()=>[TUTORGLOW.why(),TUTORGLOW.glow({id:'w1',text:'x'})]),['window',false],'окно наставника открыто');
  await E(()=>document.querySelector('.rk3t [data-x]').click()); await page.waitForTimeout(300);
  assert.equal(await E(()=>TUTORGLOW.glow({id:'w2',text:'x',ttl:8000})),true);
  await E(()=>{ const d=document.createElement('p'); d.className='lab-nudge'; document.body.appendChild(d); }); await page.waitForTimeout(1200);
  assert.equal(await E(()=>document.querySelector('.rk3t-fab').classList.contains('tg-glow')),false,'строка e1 появилась — свечение гаснет');
  assert.deepEqual(errs,[]); });
test('нажатие: окно наставника с репликой и ответами-кнопками; onGo и onNo', async()=>{
  await fresh('#/ng4/13');
  await E(()=>{ window.__c=[]; TUTORGLOW.glow({id:'c1',text:'Похоже, шаг 3 даётся трудно. Разобрать вместе?',go:'Разобрать',no:'Сам',ttl:9000,onGo(){ __c.push('go'); },onNo(){ __c.push('no'); }}); });
  await page.click('.rk3t-fab'); await page.waitForTimeout(700);
  assert.equal(await E(()=>document.querySelector('.rk3t').classList.contains('on')),true,'окно не открылось');
  assert.equal(await E(()=>document.querySelector('.rk3t-fab').classList.contains('tg-glow')),false,'свечение осталось');
  const t=await E(()=>document.querySelector('.rk3t .tg-q')?document.querySelector('.rk3t .tg-q').parentElement.innerText:''); assert.match(t,/шаг 3 даётся трудно[\s\S]*Разобрать[\s\S]*Сам/);
  await page.click('.rk3t [data-tg="go"]'); await page.waitForTimeout(200);
  assert.deepEqual(await E(()=>__c),['go']); assert.equal(await E(()=>document.querySelector('.rk3t [data-tg="no"]').disabled),true,'после ответа кнопки неактивны');
  await page.click('.rk3t [data-act="chip"]').catch(()=>{});   /* окно живое */
  await E(()=>{ document.querySelector('.rk3t [data-x]').click(); TUTORGLOW.reset(); TUTORGLOW.glow({id:'c2',text:'Ещё раз?',ttl:9000,onGo(){ __c.push('go2'); },onNo(){ __c.push('no2'); }}); });
  await page.click('.rk3t-fab'); await page.waitForTimeout(500); await page.click('.rk3t [data-tg="no"]'); await page.waitForTimeout(200);
  assert.deepEqual(await E(()=>__c),['go','no2']); assert.deepEqual(errs,[]); });
test('сбои внутри — обычный сайт', async()=>{
  await fresh('#/ng4/13');
  const r=await E(()=>{ const o=[]; o.push(TUTORGLOW.glow(null),TUTORGLOW.glow({}),TUTORGLOW.glow({id:'e0'}),TUTORGLOW.glow('x'));
    o.push(TUTORGLOW.glow({id:'e1',text:'x',ttl:'мусор',onShow(){ throw new Error('boom'); },onGo(){ throw new Error('go'); },onNo(){ throw new Error('no'); }})); return o; });
  assert.deepEqual(r,[false,false,false,false,true],'onShow бросает — свечение всё равно есть');
  await page.click('.rk3t-fab'); await page.waitForTimeout(500); await page.click('.rk3t [data-tg="go"]'); await page.waitForTimeout(200);
  await page.evaluate(()=>{ localStorage.setItem('tg_seen','{{не json'); }); assert.equal(await E(()=>typeof TUTORGLOW.can()),'boolean');
  await E(()=>{ document.querySelector('.rk3t [data-x]').click(); TUTORGLOW.clear(); }); await page.waitForTimeout(1700);
  assert.equal(await E(()=>{ const o=window.RK3T; window.RK3T=null; try{ return TUTORGLOW.glow({id:'e2',text:'x',ttl:1000}); } finally{ window.RK3T=o; } }),true,'без окна наставника тоже не падает');
  assert.deepEqual(errs,[],'ошибки страницы: '+errs.join('; ')); });
test('prefers-reduced-motion: без пульса, постоянный ореол', async()=>{
  await page.emulateMedia({reducedMotion:'reduce'}); await fresh('#/ng4/13');
  await E(()=>TUTORGLOW.glow({id:'rm',text:'x',ttl:5000}));
  const s=await E(()=>{ const c=getComputedStyle(document.querySelector('.rk3t-fab')); return {a:c.animationName,b:c.boxShadow}; });
  assert.equal(s.a,'none'); assert.notEqual(s.b,'none','нет ореола'); await page.emulateMedia({reducedMotion:'no-preference'}); });
