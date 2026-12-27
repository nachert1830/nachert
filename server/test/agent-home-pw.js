/* Вход через главную (части страницы догружаются позже) и звезда Мармелада, в браузере, на СОБРАННОЙ витрине — в исходниках поздних частей нет:
     node tools/site-build.js <папка>  →  node <папка>/server/test/agent-home-pw.js [папка для снимков]
   27.12: у вошедшего студента шторка агента рисовала голую запасную панель и вторую кнопку; звезду нельзя было отодвинуть от текста. */
'use strict';
const path=require('path'), {stand}=require('./agent-stand'), shots=process.argv[2]||'';
(async()=>{ const H=await stand({device:'Pixel 7'}), bad=[]; let n=0; const t=(c,m)=>{ n++; if(!c) bad.push(m); }, w=ms=>H.page.waitForTimeout(ms), p=()=>H.page;
  const go=async h=>{ await p().evaluate(x=>{ location.hash=x; },h); await H.tick(2000); await w(500); await H.tick(1500); await w(300); }, shot=async s=>{ if(shots) await p().screenshot({path:path.join(shots,'home-'+s+'.png')}); };
  const box=()=>p().evaluate(()=>{ const e=document.querySelector('.rk3t-fab'); if(!e||!e.offsetWidth) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,iw:innerWidth,ih:innerHeight}; }), chat=()=>p().evaluate(()=>{ const e=document.querySelector('section.rk3t'); return !!e&&e.classList.contains('on'); });
  const drag=async(x,y)=>{ const b=await box(); await p().mouse.move(b.x+b.w/2,b.y+b.h/2); await p().mouse.down(); for(let i=1;i<=6;i++) await p().mouse.move(b.x+b.w/2+(x-b.x-b.w/2)*i/6,b.y+b.h/2+(y-b.y-b.h/2)*i/6); await p().mouse.up(); await H.tick(500); await w(350); };
  try{ await H.login(); await p().goto(H.W.base+'new/?t=1#/'); await w(1200); await H.tick(3000); await w(600); await p().mouse.move(50,300); await H.tick(3000); await w(600);
    for(const h of ['#/ng/rk3','#/ng1/12']){ await go(h); t(!(await p().evaluate(()=>!!document.querySelector('.sht'))),h+': голой панели шторки нет'); t(await p().evaluate(()=>!!(window.Shtorka&&Shtorka.state())),h+': агент подключён'); }
    for(let i=0;i<4;i++){ const b=await p().$('.pl-main'); if(b){ await b.click().catch(()=>{}); await H.tick(700); await w(80); } }
    const b0=await box(); t(b0,'звезда у чертежа есть'); await shot('1');
    const over=()=>p().evaluate(()=>{ const s=document.querySelector('.rk3t-fab').getBoundingClientRect(), r=document.createRange(), e=document.querySelector('.pl-text'); r.selectNodeContents(e); return [...r.getClientRects()].some(q=>q.right>s.left+2&&q.left<s.right-2&&q.bottom>s.top+2&&q.top<s.bottom-2); });
    t(!(await over()),'на своём месте звезда не лежит на тексте шага');
    await drag(40,300); const b1=await box(); t(b1.x<20&&Math.abs(b1.y+b1.h/2-300)<4,'перетащили влево — прилипла к левому краю: '+JSON.stringify(b1)); t(!(await chat()),'перетаскивание чат не открывает'); await shot('2');
    await drag(300,5000); const b2=await box(); t(b2.x+b2.w<=b2.iw&&b2.x>b2.iw/2&&b2.y+b2.h<b2.ih,'вниз за экран не уходит'); const foot=await p().evaluate(()=>{ const e=document.querySelector('.pl-main').getBoundingClientRect(); return e.top; }); t(b2.y+b2.h<=foot,'не закрывает «Дальше»');
    await drag(30,280); await p().reload(); await w(1200); await H.tick(3000); await w(800); const b3=await box(); t(b3&&b3.x<20&&Math.abs(b3.y+b3.h/2-280)<8,'после перезагрузки место то же: '+JSON.stringify(b3));
    await p().click('.rk3t-fab'); await H.tick(800); await w(300); t(await chat(),'нажатие открывает чат'); await shot('3'); t(!p().errs.length,'ошибок страницы нет: '+p().errs.slice(0,2));
  }catch(e){ bad.push(String(e.message||e).slice(0,300)); }finally{ await H.close(); }
  bad.forEach(x=>console.log('✗ '+x)); console.log((bad.length?'✗ ':'✓ ')+'вход через главную и звезда: '+(n-bad.length)+' из '+n); process.exit(bad.length?1:0); })();
