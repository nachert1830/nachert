/* Волна 2, W0: карточка «Какие задачи РК3 решил?» (new/w0.js).  node --test tests/wave2-w0.test.js
   Стенд — tests/s2-harness.js без сервера РК3. Дата подменяется (page.clock.setFixedTime), события — через подмену LABC.ev
   (имя rk3res в LABC.ev пропустит lk/lib/lab.js только после записи регистратора). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright'), {setup}=require('./s2-harness.js');
const JOURNAL=JSON.stringify({t:{perp:{r:[[20000,1,0]]}},x:{best:0,h:[]}});
const D=(m,d)=>new Date(Date.UTC(2026,m-1,d,12));
const GRP={lk_group:'БМТ-11Б',nch2_rkgrp:JSON.stringify({g:'БМТ-11Б',day:1,time:'10:10'})};   /* день РК3 группы — пн 07.12 */
let br; test.before(async()=>{ br=await chromium.launch(); }); test.after(async()=>{ await br.close(); });

async function open(o){ o=o||{}; const H=await setup(br,o.view||{viewport:{width:1280,height:900}},{rk3:false}), p=H.page, errs=[];
  p.on('pageerror',e=>errs.push(String(e)));
  await p.clock.setFixedTime(o.date||D(12,8));
  await p.addInitScript(([ls,boot])=>{ try{ if(!sessionStorage.getItem('w0i')){ sessionStorage.setItem('w0i','1'); Object.keys(ls).forEach(k=>{ if(ls[k]!=null) localStorage.setItem(k,ls[k]); }); } }catch(e){}
    window.__ev=[]; const t=setInterval(()=>{ if(window.LABC&&!LABC.__w){ LABC.__w=1; LABC.ev=(e,x)=>{ __ev.push([e,x]); }; clearInterval(t); } },5);
    if(boot) boot; },[Object.assign({},o.journal===false?{}:{rk3p:JOURNAL},o.grp?GRP:{},o.ls||{}),null]);
  await p.goto(H.URL+'new/'+(o.hash||'')); await p.waitForTimeout(o.wait||1500); H.errs=errs; return H; }
const card=p=>p.$('[data-w0]');
const vis=p=>p.evaluate(()=>{ const e=document.querySelector('[data-w0]'); if(!e) return null; const r=e.getBoundingClientRect(), c=getComputedStyle(e);
  return {display:c.display,vis:c.visibility,w:Math.round(r.width),h:Math.round(r.height),inside:r.right<=innerWidth+0.5&&r.left>=-0.5}; });
const evs=p=>p.evaluate(()=>window.__ev);

test('группа не известна: показ с 08.12 по 13.12, не раньше и не позже; главная и РК3', async()=>{
  for(const [m,d,want] of [[12,7,false],[12,8,true],[12,13,true],[12,14,false]]){
    const H=await open({date:D(m,d)}); try{ assert.equal(!!await card(H.page),want,m+'/'+d); }finally{ await H.close(); } }
  const H=await open({hash:'#/ng/rk3'}); try{ assert.ok(await card(H.page),'страница РК3'); assert.equal(await H.page.locator('[data-w0]').count(),1); }finally{ await H.close(); } });

test('группа известна: только после дня РК3 группы', async()=>{
  for(const [d,want] of [[7,false],[8,true]]){ const H=await open({date:D(12,d),grp:1}); try{ assert.equal(!!await card(H.page),want,'12.'+d);
      if(want) assert.equal(await H.page.locator('[data-w0g]').count(),0,'группу уже знаем — не спрашиваем'); }finally{ await H.close(); } } });

test('без журнала РК3 — не показывается; w0_force=1 показывает', async()=>{
  let H=await open({journal:false}); try{ assert.equal(await card(H.page),null); }finally{ await H.close(); }
  H=await open({journal:false,date:D(12,1),ls:{w0_force:'1'}}); try{ assert.ok(await card(H.page)); }finally{ await H.close(); } });

test('не на экранах «Решу сам», «Смотрю», плана', async()=>{
  for(const h of ['#/ng/rk3/p/perp','#/ng/rk3/x','#/ng/rk2']){ const H=await open({hash:h,wait:1800}); try{ assert.equal(await card(H.page),null,h); }finally{ await H.close(); } } });

test('отправка: событие rk3res с правильными полями; один раз', async()=>{
  const H=await open({}); try{ const p=H.page; assert.ok(await card(p));
    await p.waitForFunction(()=>document.querySelectorAll('[data-w0g] option').length>5);
    await p.click('[data-l=b]'); await p.click('[data-l=a]'); await p.selectOption('[data-w0g]','БМТ-11Б'); await p.click('.w0-go'); await p.waitForTimeout(300);
    assert.deepEqual(await evs(p),[['rk3res',{r:'ab',n:2,g:'БМТ-11Б',d:'2026-12-07'}]]);
    await p.waitForTimeout(3000); assert.equal(await card(p),null);
    await p.reload(); await p.waitForTimeout(1200); assert.equal(await card(p),null,'после ответа — больше не показываем'); }finally{ await H.close(); } });

test('«Не писал» / «Ни одной» и группа «Не скажу»: r пустой, n=0, g и d пустые', async()=>{
  const H=await open({}); try{ const p=H.page; await p.click('[data-l=a]'); await p.click('[data-x=nw]');
    assert.equal(await p.locator('[data-l][aria-pressed=true]').count(),0,'«Не писал» снимает буквы'); await p.click('.w0-go');
    assert.deepEqual(await evs(p),[['rk3res',{r:'',n:0,g:'',d:''}]]); }finally{ await H.close(); } });

test('«Не сейчас»: через сутки ещё раз, потом всё', async()=>{
  let H=await open({}); try{ await H.page.click('.w0-no'); assert.equal(await card(H.page),null); assert.deepEqual(await evs(H.page),[]);
    const st=await H.page.evaluate(()=>localStorage.getItem('w0-st')); assert.match(st,/"n":1/);
    await H.page.reload(); await H.page.waitForTimeout(1200); assert.equal(await card(H.page),null,'в тот же день — нет'); }finally{ await H.close(); }
  H=await open({date:D(12,9),ls:{'w0-st':JSON.stringify({n:1,at:D(12,8).getTime()-1})}}); try{ assert.ok(await card(H.page),'через сутки — снова'); await H.page.click('.w0-no');
    assert.equal(await card(H.page),null); }finally{ await H.close(); }
  H=await open({date:D(12,12),ls:{'w0-st':JSON.stringify({n:2,at:0})}}); try{ assert.equal(await card(H.page),null,'после второго «Не сейчас» — всё'); }finally{ await H.close(); } });

test('ошибка внутри не ломает страницу', async()=>{
  const H=await open({ls:{rk3p:'{ сломано'}}); try{ assert.equal(await card(H.page),null); assert.ok(await H.page.$('#view *')); assert.deepEqual(H.errs,[]); }finally{ await H.close(); }
  const H2=await open({ls:{w0_force:'1','w0-st':'}{'}}); try{ assert.ok(await H2.page.$('#view *')); assert.deepEqual(H2.errs,[]); }finally{ await H2.close(); } });

test('видимость: телефон 390×844 и компьютер 1280×900, главная и РК3', async()=>{
  for(const [name,view] of [['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1280,height:900}}]])
    for(const hash of ['','#/ng/rk3']){ const H=await open({view,hash}); try{ const v=await vis(H.page); assert.ok(v,name+hash);
        assert.notEqual(v.display,'none'); assert.equal(v.vis,'visible'); assert.ok(v.w>0&&v.h>0,JSON.stringify(v)); assert.ok(v.inside,'не вылезает за экран '+name+hash);
        const sz=await H.page.evaluate(()=>[...document.querySelectorAll('[data-w0] button,[data-w0] select')].map(b=>{ const r=b.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height)]; }));
        assert.ok(sz.every(([w,h])=>w>0&&h>=44),'кнопки не меньше 44: '+JSON.stringify(sz)); }finally{ await H.close(); } } });
