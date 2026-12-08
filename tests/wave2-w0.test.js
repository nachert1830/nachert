/* Волна 2, W0 через наставника (new/w0.js + TUTORGLOW).  node --test tests/wave2-w0.test.js
   Стенд — tests/s2-harness.js с сервером РК3 (кнопка наставника на странице РК3 есть только у студента с доступом). Дата подменяется (page.clock.setFixedTime), события — через подмену LABC.ev
   (имя rk3res в LABC.ev пропустит lk/lib/lab.js только после записи регистратора). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright'), {setup}=require('./s2-harness.js');
const JOURNAL=JSON.stringify({t:{perp:{r:[[20000,1,0]]}},x:{best:0,h:[]}});
const D=(m,d)=>new Date(Date.UTC(2026,m-1,d,12));
const GRP={lk_group:'БМТ-11Б',nch2_rkgrp:JSON.stringify({g:'БМТ-11Б',day:1,time:'10:10'})};   /* день РК3 группы — пн 07.12 */
let br; test.before(async()=>{ br=await chromium.launch(); }); test.after(async()=>{ await br.close(); });

async function open(o){ o=o||{}; const H=await setup(br,o.view||{viewport:{width:1280,height:900}},{}), p=H.page, errs=[];
  p.on('pageerror',e=>errs.push(String(e)));
  await p.clock.setFixedTime(o.date||D(12,8));
  await p.addInitScript(([ls,boot])=>{ 
    /* вход на сервер перезаписывает rk3p журналом аккаунта — для стенда держим журнал студента на месте */
    /* вход на сервер стирает localStorage — ключи стенда держим в памяти поверх него (чтение и запись через Storage) */
    const M=Object.assign({},ls), gi=Storage.prototype.getItem, si=Storage.prototype.setItem, ri=Storage.prototype.removeItem;
    Storage.prototype.getItem=function(k){ return this===localStorage&&Object.prototype.hasOwnProperty.call(M,k)?M[k]:gi.apply(this,arguments); };
    Storage.prototype.setItem=function(k,v){ if(this===localStorage&&/^(w0|rk3p$|lk_group|nch2_rkgrp)/.test(k)&&k!=='rk3p') M[k]=String(v); return si.apply(this,arguments); };
    Storage.prototype.removeItem=function(k){ if(this===localStorage&&Object.prototype.hasOwnProperty.call(M,k)&&k!=='rk3p') delete M[k]; return ri.apply(this,arguments); };
    window.__ev=[]; const t=setInterval(()=>{ if(window.LABC&&!LABC.__w){ LABC.__w=1; LABC.ev=(e,x)=>{ __ev.push([e,x]); }; clearInterval(t); } },5);
    if(boot) boot; },[Object.assign({},o.journal===false?{}:{rk3p:JOURNAL},o.grp?GRP:{},o.ls||{}),null]);
  await p.goto(H.URL+'new/'+(o.hash==null?'#/ng/rk3/p/perp':o.hash)); await p.reload(); await p.waitForTimeout(o.wait||2500);   /* стенд уже на new/ — без перезагрузки init-скрипт не сработает */ H.errs=errs; return H; }
const glowing=p=>p.evaluate(()=>!!document.querySelector('.tg-glow')&&(window.TUTORGLOW&&TUTORGLOW.active)==='w0');
const evs=p=>p.evaluate(()=>window.__ev);
const click=async p=>{ await p.evaluate(()=>document.querySelector('.tg-glow').click()); await p.waitForTimeout(500); };
const W=p=>p.locator('.rk3t [data-w0]');

test('не светится без журнала и до дня РК3; светится после (группа не известна: 08–13.12)', async()=>{
  for(const [m,d,want] of [[12,7,false],[12,8,true],[12,13,true],[12,14,false]]){
    const H=await open({date:D(m,d)}); try{ assert.equal(await glowing(H.page),want,m+'/'+d); }finally{ await H.close(); } }
  const H=await open({journal:false}); try{ assert.equal(await glowing(H.page),false,'без журнала'); }finally{ await H.close(); }
  const H2=await open({}); try{ assert.equal(await glowing(H2.page),true,'страница РК3'); assert.deepEqual((await evs(H2.page)).filter(e=>e[1].a),[['rk3res',{a:'show'}]]); }finally{ await H2.close(); } });

test('группа известна: только после дня РК3 группы; группу не спрашиваем', async()=>{
  for(const [d,want] of [[7,false],[8,true]]){ const H=await open({date:D(12,d),grp:1}); try{ assert.equal(await glowing(H.page),want,'12.'+d); }finally{ await H.close(); } }
  const H=await open({grp:1}); try{ const p=H.page; await click(p); await p.click('[data-w0=a]'); await p.click('.rk3t [data-w0=send]'); await p.waitForTimeout(400);
    assert.deepEqual((await evs(p)).filter(e=>!e[1].a),[['rk3res',{r:'a',n:1,g:'БМТ-11Б',d:'2026-12-07'}]]); assert.equal(await p.locator('[data-w0g]').count(),0); }finally{ await H.close(); } });

test('не на экранах «Решу сам», «Смотрю», плана; force загорается сразу', async()=>{
  for(const h of ['#/ng/rk3/x','#/ng/rk2']){ const H=await open({hash:h,wait:2500}); try{ assert.equal(await glowing(H.page),false,h); }finally{ await H.close(); } }
  const H=await open({journal:false,date:D(12,1),ls:{w0_force:'1'}}); try{ assert.equal(await glowing(H.page),true); }finally{ await H.close(); } });

test('ответ: go, затем rk3res {r,n,g,d} с группой из списка; один раз', async()=>{
  const H=await open({}); try{ const p=H.page; assert.equal(await glowing(p),true); await click(p);
    assert.match(await p.locator('.rk3t').innerText(),/Как прошёл РК3\? Какие задачи решил\?/);
    assert.equal(await p.locator('.rk3t [data-w0=send]').isDisabled(),true);
    await p.click('[data-w0=b]'); await p.click('[data-w0=a]'); await p.click('.rk3t [data-w0=send]'); await p.waitForTimeout(500);
    assert.match(await p.locator('.rk3t').innerText(),/Из какой ты группы/);
    await p.waitForFunction(()=>document.querySelectorAll('[data-w0g] option').length>5); await p.selectOption('[data-w0g]','БМТ-11Б'); await p.click('[data-w0=send2]'); await p.waitForTimeout(400);
    assert.deepEqual(await evs(p),[['rk3res',{a:'show'}],['rk3res',{a:'go'}],['rk3res',{r:'ab',n:2,g:'БМТ-11Б',d:'2026-12-07'}]]);
    await p.reload(); await p.waitForTimeout(2500); assert.equal(await glowing(p),false,'после ответа — больше не светится'); }finally{ await H.close(); } });

test('«Ни одной» и группа «Не скажу»: r пустой, n=0, g и d пустые', async()=>{
  const H=await open({}); try{ const p=H.page; await click(p); await p.click('[data-w0=a]'); await p.click('[data-w0=no]');
    assert.equal(await p.locator('.rk3t [data-w0][aria-pressed=true]').count(),1,'«Ни одной» снимает буквы'); await p.click('.rk3t [data-w0=send]'); await p.waitForTimeout(400);
    await p.click('[data-w0=send2]'); await p.waitForTimeout(300);
    assert.deepEqual((await evs(p)).filter(e=>!e[1].a),[['rk3res',{r:'',n:0,g:'',d:''}]]); }finally{ await H.close(); } });

test('«Не сейчас»: событие no, через сутки ещё раз, потом всё', async()=>{
  let H=await open({}); try{ const p=H.page; await click(p); await p.click('[data-w0=later]'); await p.waitForTimeout(300);
    assert.deepEqual((await evs(p)).map(e=>e[1].a),['show','go','no']); assert.match(await p.evaluate(()=>localStorage.getItem('w0-st')),/"n":1/);
    await p.reload(); await p.waitForTimeout(2500); assert.equal(await glowing(p),false,'в тот же день — нет'); }finally{ await H.close(); }
  H=await open({date:D(12,9),ls:{'w0-st':JSON.stringify({n:1,at:D(12,8).getTime()-1})}}); try{ assert.equal(await glowing(H.page),true,'через сутки — снова'); }finally{ await H.close(); }
  H=await open({date:D(12,12),ls:{'w0-st':JSON.stringify({n:2,at:0})}}); try{ assert.equal(await glowing(H.page),false,'после второго «Не сейчас» — всё'); }finally{ await H.close(); } });

test('ошибка внутри не ломает страницу', async()=>{
  const H=await open({ls:{rk3p:'{ сломано'}}); try{ assert.equal(await glowing(H.page),false); assert.ok(await H.page.$('#view *')); assert.deepEqual(H.errs,[]); }finally{ await H.close(); }
  const H2=await open({ls:{w0_force:'1','w0-st':'}{'}}); try{ assert.ok(await H2.page.$('#view *')); assert.deepEqual(H2.errs,[]); }finally{ await H2.close(); } });
