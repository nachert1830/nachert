/* Волна W1/W2 (e5-stuck, e6-gap): снимки «Решу сам» шага perp и проверка видимости строки застревания (Playwright).
   node tests/wave-w12-shots.js <корень сайта> <префикс> <e5,e6: on|off|none, напр. on,on> <папка для png>
   Падает (код 1), если: в e5=on строка не видна (display none, нулевой размер, совпадает с правилом display:none);
   в e5=off строка есть; в e6 кнопка «Почему так?» не по ветви; есть ошибки консоли (кроме закрытой сети). */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
const [ROOT,PFX,ARM,OUT]=process.argv.slice(2);
const T={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
(async()=>{
  const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.startsWith('/api/')){ r.writeHead(401,{'content-type':'application/json'}); return r.end('{}'); }
    if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':T[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(res=>srv.listen(0,'127.0.0.1',res)); const base='http://127.0.0.1:'+srv.address().port;
  const {chromium}=require('playwright'), br=await chromium.launch(); const errs=[], fails=new Set(), bad=[];
  for(const [dn,vp] of [['phone',{width:390,height:844}],['desktop',{width:1280,height:800}]]){
    const c=await br.newContext({viewport:vp,deviceScaleFactor:1,isMobile:dn==='phone',hasTouch:dn==='phone'});
    await c.route(u=>!u.href.startsWith(base),r=>r.abort());
    await c.addInitScript(arm=>{ let s=12345; Math.random=()=>{ s=(s*1103515245+12345)%2147483648; return s/2147483648; };
      try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); localStorage.setItem('nch2_ck','n');
        const [a5,a6]=arm.split(','); if(a5&&a5!=='none') localStorage.setItem('lab_force_e5-stuck',a5); if(a6&&a6!=='none') localStorage.setItem('lab_force_e6-gap',a6); }catch(e){} },ARM);
    const p=await c.newPage(); await p.addInitScript(()=>{ try{ if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
    await require(path.join(__dirname,'rk3.js'))._srv(p,base+'/');
    p.on('console',m=>{ if(m.type()==='error') errs.push(dn+': '+m.text()); }); p.on('pageerror',e=>errs.push(dn+': '+e.message)); p.on('requestfailed',q=>fails.add(new URL(q.url()).host));
    await p.goto(base+'/new/#/ng/rk3/p/perp'); await p.waitForTimeout(1500);
    await p.evaluate(()=>{ document.querySelector('[data-smode="try"]').click(); });
    await p.waitForTimeout(400);
    await p.evaluate(()=>{ const r=document.querySelector('[data-sreveal]'); if(r) r.click(); });   /* шаг 1 сверен — чертёж шага открыт */
    await p.waitForTimeout(1500);
    /* две неверные сверки (как их видит детектор: LABC.sent) */
    await p.evaluate(()=>{ LABC.sent.push({e:'fail',t:'perp'},{e:'fail',t:'perp'}); });
    await p.waitForTimeout(2500);
    const st=await p.evaluate(()=>({line:(()=>{ const x=document.querySelector('#rk3Sol .stk-line, #rk3Sol .stuck'); if(!x) return null; const cs=getComputedStyle(x), b=x.getBoundingClientRect(), hide=[];
        for(const ss of document.styleSheets){ try{ for(const r of ss.cssRules){ if(r.selectorText&&r.style&&r.style.display==='none'){ try{ if(x.matches(r.selectorText)) hide.push(r.selectorText); }catch(_){} } } }catch(_){} }
        return {cls:x.className,display:cs.display,visibility:cs.visibility,opacity:cs.opacity,w:Math.round(b.width),h:Math.round(b.height),hideRules:hide,text:x.innerText.replace(/\s+/g,' ')}; })(),gap:!!document.querySelector('#rk3Sol [data-gap]'),
      on5:window.LABC&&LABC.on?LABC.on('e5-stuck'):'нет LABC.on',on6:window.LABC&&LABC.on?LABC.on('e6-gap'):'нет LABC.on',
      ev:(LABC.sent||[]).filter(x=>x.e==='stuck'||x.e==='gap')}));
    console.log(PFX,dn,JSON.stringify(st));
    { const [a5,a6]=ARM.split(','), L=st.line, vis=L&&L.cls==='stk-line'&&L.display!=='none'&&L.visibility!=='hidden'&&L.w>0&&L.h>0&&!L.hideRules.length;
      if(a5==='on'&&!vis) bad.push(dn+': e5 on — строка не видна '+JSON.stringify(L));
      if(a5==='off'&&L&&L.cls==='stk-line') bad.push(dn+': e5 off — строка есть');
      if(a5==='on'&&!st.ev.some(x=>x.e==='stuck')) bad.push(dn+': e5 on — нет события stuck');
      if(a6==='on'&&!st.gap) bad.push(dn+': e6 on — нет кнопки'); if(a6==='off'&&st.gap) bad.push(dn+': e6 off — кнопка есть'); }
    /* показать место под шагом: прокрутить окно пояснения к кнопке «Почему так?» (в off — к тому же месту по разметке шага) */
    /* кадр: окно пояснения прокручено вниз (видна кнопка «Почему так?»); блок решения — сверху экрана */
    console.log(PFX,dn,'где:',await p.evaluate(()=>{ const sol=document.querySelector('#rk3Sol .rkp-solt'); if(sol&&!sol.querySelector('.stk-line')) sol.scrollTop=sol.scrollHeight;
      document.querySelector('#rk3Sol').scrollIntoView({block:'start'}); document.activeElement&&document.activeElement.blur&&document.activeElement.blur();
      const box=x=>{ if(!x) return null; const b=x.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]; };
      const line=document.querySelector('#rk3Sol .stk-line'); const sib=[...document.querySelector('#rk3Sol').children].map(e=>(e.className||e.tagName).toString().slice(0,24)+box(e));
      return JSON.stringify({line:box(line),kids:sib}); }));
    await p.mouse.move(0,0); await p.waitForTimeout(600);
    await p.screenshot({path:path.join(OUT,PFX+'-'+dn+'.png'),animations:'disabled'});
    await c.close(); }
  const real=errs.filter(e=>!/Failed to load resource: net::ERR_FAILED/.test(e)); console.log(PFX,'ошибки консоли (кроме закрытой сети):',real.length?real:'нет','| закрытые запросы наружу:',errs.length-real.length,[...fails].join(' '));
  if(real.length) bad.push('ошибки консоли'); await br.close(); srv.close();
  if(bad.length){ console.error('НЕ ПРОШЛО:',bad); process.exit(1); } console.log(PFX,'ок');
})().catch(e=>{ console.error(e); process.exit(1); });
