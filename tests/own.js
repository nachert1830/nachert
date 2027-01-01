/* «Сначала сам» по шагам (?own=1; new/index.html — OWNG, new/guess.js — GUESS.own, dz/ig/4/steps.js): node tests/own.js [--only=ng3,ng4,ig4,ig6]
   ДЗ 3 начерта, ДЗ 4 и 6 инженерной графики × 360 и 1280 px: без режима — прежний сайт; с режимом — закрытый шаг не открыть кнопкой, клавишей, свайпом,
   прямым адресом, окном 3D, листом и через Мармелада; открывают выбор, «Сделал на листе» и помощь; открытое помнится; кнопки ≥ 44 px, ничего не выезжает. */
'use strict';
const path=require('path'), {serve}=require(path.join(__dirname,'s2-harness.js'));
const only=(process.argv.find(a=>a.startsWith('--only='))||'').slice(7).split(',').filter(Boolean);
const bad=[]; let n=0;
const P={ng3:'#/ng3/7',ig4:'#/ig4/13',ig6:'#/ig6/7'}, W={360:{viewport:{width:360,height:740},isMobile:true,hasTouch:true},1280:{viewport:{width:1280,height:800}}};
/* что на экране: номер шага, закрыт ли, подпись закрытого шага в тексте страницы */
const STATE=()=>{ const pl=document.querySelector('.pl'), g=document.querySelector('.own-g'); let k, N, ti=null, pi=null;
  if(pl){ const s=pl.parentNode.__gs; k=s.k; pi=s.pi; N=s.n; ti=s.caps[k-1]; } else { const Q=/ig4/.test(location.hash)?IG4S.player:IGUI.player; k=Q.current(); N=typeof Q.steps()==='number'?Q.steps():Q.steps().steps.length; }
  const pic=document.querySelector('.pl-paper svg.dwg,.igb-pic svg'); return {k,N,pi,closed:!!g,ti:String(ti||'').replace(/<[^>]+>/g,''),pic:pic?pic.outerHTML.replace(/\d+\.\d+|url\([^)]*\)|id="[^"]*"/g,'').length:0}; };
async function page(br,url,w,own,ls){ const ctx=await br.newContext(W[w]), p=await ctx.newPage(), er=[]; p.er=er; p.on('pageerror',e=>er.push('pageerror '+e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) er.push(m.text().slice(0,200)); });
  await p.route(u=>!u.href.startsWith(url),r=>r.abort());
  await p.addInitScript({content:'window.__st='+STATE.toString()});
  await p.addInitScript(l=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch2_ck','0'); if(!sessionStorage.getItem('t')){ sessionStorage.setItem('t','1'); Object.keys(l).forEach(k=>localStorage.setItem(k,l[k])); } if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} },ls||{});
  p.open=async(h,q)=>{ await p.goto('about:blank'); await p.goto(url+'new/'+(q==null?(own?'?own=1':''):q)+h); await p.waitForFunction(()=>window.GUESS&&document.querySelector('.pl-main,.igb-pic svg,.dzx h4,#varPrint'),null,{timeout:25000}); await p.waitForTimeout(500); };
  p.st=()=>p.evaluate(STATE); return p; }
async function one(br,url,id,w){ const T=id+' '+w, ok=(c,m)=>{ n++; if(!c) bad.push(T+': '+m); }, ng=id==='ng3', NX=ng?'.pl-main':'#igbNext', h=P[id];
  /* без режима */
  { const p=await page(br,url,w,false); await p.open(h); const a=await p.st(); await p.click(NX); await p.waitForTimeout(500); const b=await p.st();
    ok(!a.closed&&!b.closed&&b.k===a.k+1,'без режима «вперёд» открывает шаг');
    ok(await p.evaluate(()=>!window.OWNG&&!OWN.self&&!document.querySelector('.own-g,.own-box')&&localStorage.getItem('nch_self')===null),'без режима в странице следы режима');
    if(ng){ await p.open(h+'/list'); ok(await p.evaluate(()=>!!document.querySelector('#varPrint')),'без режима чистовик закрыт'); }
    ok(!p.er.length,'без режима консоль: '+p.er[0]); await p.context().close(); }
  /* с режимом */
  const p=await page(br,url,w,true,ng?{plpos:JSON.stringify({'#/ng3/7':{pi:0,k:4,t:1}})}:null); await p.open(h); let s=await p.st();
  if(ng) ok(s.closed&&s.k===1,'запомненное место открыло шаг '+s.k); else { ok(!s.closed&&s.k===1,'«Дано» закрыто'); await p.click(NX); await p.waitForTimeout(500); }
  const k0=(s=await p.st()).k, same=async m=>{ await p.waitForTimeout(350); const q=await p.st(); ok(q.closed&&q.k===k0&&q.pic===s.pic,m+' — обход: шаг '+q.k); };
  ok(s.closed,'шаг '+k0+' не закрыт');
  const geo=async m=>{ const r=await p.evaluate(()=>{ const B=[...document.querySelectorAll('.own-g button,.pl-main')].filter(b=>b.offsetParent).map(b=>{ const r=b.getBoundingClientRect(); return {t:b.textContent.slice(0,30),h:r.height,l:r.left,r:r.right,cut:b.scrollWidth>b.clientWidth+1}; }); return {W:innerWidth,sw:document.documentElement.scrollWidth,B,g:(document.querySelector('.own-g')||{offsetHeight:0}).offsetHeight,H:innerHeight}; });
    ok(r.sw<=r.W,m+': страница шире экрана '+r.sw); r.B.forEach(b=>{ ok(b.h>=43.9,m+': кнопка «'+b.t+'» '+b.h+' px'); ok(b.l>=0&&b.r<=r.W+.5&&!b.cut,m+': кнопка «'+b.t+'» выезжает'); }); if(w==='360') ok(r.g<r.H/2,m+': панель на полэкрана — '+r.g+' px'); };
  await geo('закрытый шаг');
  /* обходы */
  if(ng){ await p.keyboard.press('ArrowRight'); await same('клавиша →'); await p.evaluate(()=>PLR.go(99)); await same('PLR.go');
    await p.evaluate(()=>[...document.querySelectorAll('.pl-dot')].pop().click()); await same('точка последнего шага');
    await p.evaluate(()=>document.querySelector('.pl-paper').__lk.goGlobal(null,5)); await same('Мармелад: перейти на шаг');
    if(w==='360'){ const r=await p.evaluate(()=>{ const q=document.querySelector('.pl-paper').getBoundingClientRect(); return [q.left,q.top,q.width,q.height]; }), c=await p.context().newCDPSession(p), y=r[1]+r[3]*.4;
      const tt=(type,x)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]}); await tt('touchStart',r[0]+r[2]*.85); for(let i=1;i<=6;i++) await tt('touchMove',r[0]+r[2]*(.85-.11*i)); await tt('touchEnd'); await same('свайп'); }
    /* 3D: кнопка чертежа и прямой вызов — только «Дано» */
    const d3=await p.evaluate(()=>{ document.querySelector('.pl-paper [data-z="3d"]').click(); const a=TASK3D.info(), t=document.querySelector('.t3d'); TASK3D.step&&TASK3D.step(1); const b=TASK3D.info(); TASK3D.close(); TASK3D.open(DZR.solve('ng3',7).task,0,9); const c=TASK3D.info(), txt=document.querySelector('.t3d').textContent; TASK3D.close(); return {a,b,c,txt,o:TASK3D.objectsOf(DZR.solve('ng3',7).task,0).filter(x=>x.step>0).length}; });
    ok(d3.a.k===0&&d3.a.n===0&&d3.b.k===0&&d3.c.k===0,'3D показывает закрытое: '+JSON.stringify([d3.a,d3.b,d3.c])); ok(!d3.o,'объекты 3D закрытых шагов');
    ok(!(await p.evaluate(()=>document.querySelector('.pl-cap').textContent)).includes(s.ti),'подпись под чертежом называет шаг');
    const cx=await p.evaluate(t=>{ const a=document.querySelector('.pl-paper').__lk, c=a.ctx(); return {t:JSON.stringify([c.st,c.nextT,c.first,c.plan,c.labels]).includes(t),o:JSON.stringify(a.origin('D')||0),np:a.newPoints().length,mode:c.mode}; },s.ti);
    ok(!cx.t&&/none/.test(cx.o)&&!cx.np&&cx.mode==='try','Мармелад знает закрытый шаг: '+JSON.stringify(cx).slice(0,200));
    await p.evaluate(()=>document.querySelectorAll('.pl-part')[1].click()); await p.waitForTimeout(200); await p.keyboard.press('ArrowLeft'); await same('конец прошлого пункта');
    for(const x of ['list','draft','sheet']){ await p.open(h+'/'+x); ok(await p.evaluate(()=>!document.querySelector('#varPrint,.var-sheet svg,#dzSheetPl')&&/Сначала построй сам/.test(document.body.textContent)),x+' открыт'); }
    await p.open(h); }
  else { await p.click(NX); await same('кнопка ›'); await p.evaluate(()=>[...document.querySelectorAll('.igb-nums button')].pop().click()); await same('полоска последнего шага');
    await p.evaluate(()=>(/ig4/.test(location.hash)?IG4S.player:IGUI.player).go(99)); await same('player.go'); await p.evaluate(()=>document.querySelector('.igb-pic').__lk.goGlobal(null,9)); await same('Мармелад: перейти на шаг');
    await p.waitForSelector('.igx-3db'); await p.click('.igx-3db'); await p.waitForTimeout(400); ok(await p.evaluate(()=>!document.querySelector('#igStage canvas')&&document.querySelector('#igbPic').offsetParent),'3D открыл деталь до построения');
    for(const t of ['sheet','unf']){ await p.evaluate(t=>document.querySelector('.igx-tabs [data-t="'+t+'"]').click(),t); await p.waitForTimeout(100); ok(await p.evaluate(()=>!document.querySelector('#igSheetBox svg,#igUnf svg')&&!document.querySelector('[data-p="steps"]').hidden),t+' открыт'); }
    const cx=await p.evaluate(()=>{ const a=document.querySelector('.igb-pic').__lk, c=a.ctx(), r=a.ctx0(); return {same:c.st.t===r.st.t||c.st.d!=='',next:r.nextT&&c.nextT===r.nextT,np:a.newPoints().length,lab:[...document.querySelectorAll('.igb-nums button')].some(b=>/:/.test(b.getAttribute('aria-label')))}; });
    ok(!cx.same&&!cx.next&&!cx.np&&!cx.lab,'подписи закрытых шагов видны: '+JSON.stringify(cx)); }
  s=await p.st(); ok(s.closed&&s.k===k0,'после обходов шаг открыт');
  /* помощь: подсказка → половина → шаг; потом выбор и «Сделал на листе» — до конца, без тупика */
  let i=0, last=0, hlp=0, pick=0, pap=0, half=0; const wait=async(k,c)=>p.waitForFunction(({k,c})=>{ const s=__st(); return s.k!==k||s.closed!==c; },{k,c},{timeout:8000});
  for(;i<90;i++){ s=await p.st(); if(s.closed){ if(ng&&(i===5||s.k===s.N&&!last++)){ await p.open(h); const q=await p.st(); ok(q.closed&&q.k===s.k&&q.pi===s.pi,'перезагрузка на закрытом шаге '+s.pi+':'+s.k+' увела на '+q.pi+':'+q.k); } if(i<12||i%5===0) await geo('шаг '+s.k); const ow=await p.$$('.own-g [data-ow]');
      if(hlp<(id==='ig4'?3:1)||i%7===5){ const c0=s.pic; let t=0; while(t<3&&(await p.st()).closed&&(await p.st()).k===s.k){ await p.evaluate(()=>document.querySelector('[data-own=help]').click()); await p.waitForTimeout(450); t++; const q=await p.st(); if(q.closed&&q.pic!==c0) half++; if(t===1&&q.closed){ ok(await p.evaluate(()=>document.querySelector('.own-h').textContent.trim().length>15),'пустая подсказка'); await geo('подсказка '+s.k); } } hlp++; ok(!(await p.st()).closed||(await p.st()).k!==s.k,'помощь не открыла шаг '+s.k); continue; }
      if(ow.length&&i%3){ const c=await p.evaluate(()=>document.querySelectorAll('.own-g [data-ow]').length); ok(c===3,'вариантов '+c); await p.evaluate(i=>document.querySelectorAll('.own-g [data-ow]')[i].click(),i%3); pick++; }
      else { await p.evaluate(()=>(document.querySelector('[data-own=paper]')||document.querySelector('.pl-main')).click()); pap++; }
      try{ await wait(s.k,true); }catch(e){ bad.push(T+': тупик на шаге '+s.k); break; } }
    else { if(i===9){ await p.open(h); ok(await p.evaluate(h=>Object.keys((JSON.parse(localStorage.nch_ownd)||{})[h.slice(2)]||{}).length>1,h),'открытое забылось'); { await p.evaluate(({k,pi})=>{ if(pi!=null){ PLR.state.pi=pi; return PLR.go(k); } return (/ig4/.test(location.hash)?IG4S.player:IGUI.player).go(k); },{k:s.k,pi:s.pi}); await p.waitForTimeout(400); ok(!(await p.st()).closed,'открытый шаг снова закрыт'); } }
      if(ng?await p.$('.pl-done'):s.k>=s.N) break; await p.click(NX); await p.waitForTimeout(120); } }
  ok(hlp&&pick&&pap,'не все попытки проверены: '+[hlp,pick,pap]); ok(half>0,'половина шага не показана'); ok(i<90,'не дошёл до конца');
  if(ng){ await p.open(h+'/list'); ok(await p.$('#varPrint'),'после всех шагов чистовик закрыт'); }
  else { const r=await p.evaluate(()=>{ document.querySelector('.igx-3db')?0:0; document.querySelector('.igx-tabs [data-t="3d"]').click(); return 1; }); await p.waitForSelector('#igStage canvas',{timeout:20000}); ok(r,'3D после решения'); }
  await p.open(h,'?own=0'); ok(await p.evaluate(()=>!window.OWNG&&!localStorage.getItem('nch_self')),'?own=0 не выключил');
  ok(!p.er.length,'консоль: '+p.er.slice(0,2).join(' | ')); await p.context().close(); }
/* «Все в 3D» у ДЗ 4 начерта: плитка и прямой адрес открывают только «Дано» (после одного открытого шага — его); без режима — все шаги */
async function all3d(br,url){ const ok=(c,m)=>{ n++; if(!c) bad.push('ng4/3d: '+m); }, go=async(p,h,q)=>{ await p.goto('about:blank'); await p.goto(url+'new/'+q+h); await p.waitForSelector('.t3d canvas',{timeout:25000}); await p.waitForTimeout(400); return p.evaluate(()=>TASK3D.info()); };
  for(const own of [0,1]){ const p=await page(br,url,'360',!!own); let t=await go(p,'#/ng4/3d/7',own?'?own=1':''); ok(own?t.n===0&&t.k===0:t.n>1,(own?'прямой адрес открыл шаги ':'без режима шагов ')+JSON.stringify(t).slice(0,90));
    if(own){ await p.evaluate(()=>{ TASK3D.close(); localStorage.setItem('nch_ownd',JSON.stringify({'ng4/7':{'0:1':1}})); }); t=await go(p,'#/ng4/3d/7',''); ok(t.n===1,'открытый шаг не виден в 3D: '+t.n); }
    ok(!p.er.length,'консоль: '+p.er[0]); await p.context().close(); } }
/* переключатель преподавателя — как раньше: подсказка и «Показать построение», лист закрыт */
async function teacher(br,url){ const ok=(c,m)=>{ n++; if(!c) bad.push('преподаватель: '+m); }, p=await page(br,url,'360',false,{nch_own:'1',lk_tok:'x'}); await p.open(P.ng3); await p.click('.pl-main'); await p.waitForTimeout(300);
  ok(await p.$('.pl-tryb .pl-reveal')&&!(await p.$('.own-g')),'нет «Показать построение»'); await p.click('.pl-tryb .pl-reveal'); await p.waitForTimeout(300); ok(!(await p.$('.pl-tryb')),'шаг не открылся');
  await p.open(P.ng3+'/list'); ok(/В твоей группе готовый лист/.test(await p.textContent('.dzx')),'лист открыт'); await p.open(P.ig4); await p.click('#igbNext'); ok(!(await p.$('.own-g')),'инжа закрыта'); await p.context().close(); }
(async()=>{ const {chromium}=require('playwright'), srv=await serve(), url='http://127.0.0.1:'+srv.address().port+'/', br=await chromium.launch();
  const J=[]; Object.keys(P).filter(x=>!only.length||only.includes(x)).forEach(id=>Object.keys(W).forEach(w=>J.push(()=>one(br,url,id,w).catch(e=>bad.push(id+' '+w+': '+e.message.split('\n')[0]))))); if(!only.length||only.includes('ng4')) J.push(()=>all3d(br,url).catch(e=>bad.push('ng4/3d: '+e.message.split('\n')[0]))); J.push(()=>teacher(br,url).catch(e=>bad.push('преподаватель: '+e.message.split('\n')[0])));
  await Promise.all([0,1,2,3].map(async()=>{ while(J.length) await J.shift()(); }));
  await br.close(); srv.close(); console.log(bad.length?'✗ '+bad.length+' из '+n+'\n  '+bad.join('\n  '):'✓ «Сначала сам»: '+n+' проверок'); process.exit(bad.length?1:0); })();
