/* Снимки W4 (e8-back): экран ВЕРНОГО результата «Решу сам» РК3 (тема perp, ответ числом) в ветвях e8-back off / on,
   с карточкой плана H2 (lab_force_e3-plan=plan) и без (none). Телефон 390×844 и компьютер 1280×800, deviceScaleFactor 1.
   Стенд — tests/s2-harness.js (статический сервер + настоящий сервер РК3 в процессе). Math.random — с фиксированным зерном,
   чтобы вариант задачи был тот же на любой ветке (сравнение off с исходной claude/wave-0812 пиксель в пиксель).
   Плюс on-noscroll (с планом H2, без прокрутки поля — как экран выглядит сразу после сверки) и on-h1 (ошибка → «Попробовать ещё раз» → верно: строки и back быть не должно).
   node tests/wave-w4-shots.js <папка снимков> [корень репозитория — по умолчанию этот] [--only=off-none,on-plan,…]
   Печатает JSON: для каждого снимка — видна ли строка (display, размер, в пределах экрана), ошибки консоли. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2], ROOT=path.resolve(process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:path.join(__dirname,'..'));
const ONLY=(process.argv.find(a=>a.startsWith('--only='))||'').slice(7).split(',').filter(Boolean);
const {setup}=require(path.join(ROOT,'tests','s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
const CASES=[['off','none'],['off','plan'],['on','none'],['on','plan']];
const seeded=()=>{ let h=20261207; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; };
async function shot(br,view,back,plan,mode){ mode=mode||''; const H=await setup(br,VIEWS[view]), p=H.page, errs=[];
  p.on('pageerror',e=>errs.push('pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
  try{
    await p.addInitScript(seeded);
    await p.addInitScript(([b,pl])=>{ try{ localStorage.setItem('lab_force_e8-back',b); localStorage.setItem('lab_force_e3-plan',pl); localStorage.removeItem('lab_rday'); localStorage.removeItem('lab_pcard'); localStorage.setItem('rk3x','0'); }catch(e){} },[back,plan]);
    await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.reload(); await p.waitForTimeout(1800);
    await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000});
    if(await p.evaluate(()=>RK3P._.cur().mode!=='try')){ await p.click('#rk3Sol [data-smode="try"]'); await p.waitForTimeout(600); }
    for(let i=0;i<40&&!(await p.$('#rk3Sol [data-snum]'));i++){ await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(180); }
    const ans=await p.evaluate(()=>String(Math.round(RK3P._.cur().sq.ans*10)/10).replace('.',','));
    /* h1: реальный путь H1 — неверно → «Попробовать ещё раз» → верно (повтор того же варианта: retry, не res) */
    if(mode==='h1'){ await p.fill('#rk3Sol [data-snum] input','999'); await p.click('#rk3Sol [data-snum] button[type=submit]'); await p.waitForTimeout(700);
      await p.click('#rk3Sol [data-labretry]'); await p.waitForTimeout(500);
      for(let i=0;i<40&&!(await p.$('#rk3Sol [data-snum]'));i++){ await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(180); } }
    await p.fill('#rk3Sol [data-snum] input',ans); await p.click('#rk3Sol [data-snum] button[type=submit]'); await p.waitForTimeout(900);
    /* одна и та же точка на всех ветвях: «Другая задача этого типа» — в самом низу поля пояснения */
    if(mode!=='noscroll') await p.evaluate(()=>{ const a=document.querySelector('#rk3Sol .rk3-sa'); if(a) a.scrollIntoView({block:'end'}); const t=document.querySelector('#rk3Sol .rkp-solt'); if(t) t.scrollTop=t.scrollHeight; });
    await p.waitForTimeout(700);
    const info=await p.evaluate(()=>{ const C=RK3P._.cur(), el=document.querySelector('.bkw-line'), pc=document.querySelector('.lab-plan'), sa=document.querySelector('#rk3Sol .rk3-sa');
      const o={self:C.self,seed:C.seed,player:document.body.classList.contains('inplayer'),plan:!!pc,line:!!el,
        sent:(window.LABC&&LABC.sent||[]).filter(x=>/^(back|plan|res|fail|retry)$/.test(x.e)).map(x=>JSON.stringify(x))};
      if(el){ const cs=getComputedStyle(el), r=el.getBoundingClientRect(), b=el.querySelector('.bkw-go').getBoundingClientRect();
        o.display=cs.display; o.visibility=cs.visibility; o.opacity=cs.opacity; o.size=[Math.round(r.width),Math.round(r.height)];
        const pr=document.querySelector('#rk3Sol .rkp-solt').getBoundingClientRect(); o.inView=r.top>=Math.max(0,pr.top)-0.5&&r.bottom<=Math.min(innerHeight,pr.bottom)+0.5&&r.left>=0&&r.right<=innerWidth;
        o.pane=[Math.round(pr.top),Math.round(pr.bottom)]; o.box=[Math.round(r.top),Math.round(r.bottom)]; o.btn=[Math.round(b.width),Math.round(b.height)];
        o.below_plan=pc?pc.getBoundingClientRect().bottom<=r.top+0.5:null; o.above_more=sa?r.bottom<=sa.getBoundingClientRect().top+0.5:null;
        o.text=el.innerText; if(sa){ const q=sa.getBoundingClientRect(), cs2=getComputedStyle(sa); o.sa=[Math.round(q.top),Math.round(q.bottom),cs2.display,sa.parentElement.className]; } }
      return o; });
    if(OUT){ fs.mkdirSync(OUT,{recursive:true}); await p.screenshot({path:path.join(OUT,(mode==='noscroll'?back+'-noscroll':back+'-'+plan+(mode?'-'+mode:''))+'-'+view+'.png'),animations:'disabled'}); }
    /* нажатие «Попробовать на другом варианте» — новый вариант той же темы в «Решу сам», событие back a:go */
    if(info.line){ const s0=info.seed; await p.click('.bkw-go'); await p.waitForTimeout(1200);
      info.after=await p.evaluate(s0=>{ const C=RK3P._.cur(); return {newSeed:C.seed!==s0,mode:C.mode,k:C.k,go:(LABC.sent||[]).filter(x=>x.e==='back'&&x.a==='go').map(x=>JSON.stringify(x)),start:(LABC.sent||[]).filter(x=>x.e==='start').length}; },s0); }
    info.errs=errs; return info;
  } finally { await H.close(); } }
(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch(), R={};
  try{ for(const view of Object.keys(VIEWS)) for(const [b,pl] of CASES){ const key=b+'-'+pl; if(ONLY.length&&ONLY.indexOf(key)<0) continue; R[key+'-'+view]=await shot(br,view,b,pl); }
    for(const view of Object.keys(VIEWS)) for(const m of ['noscroll','h1']){ const key='on-'+m; if(ONLY.length&&ONLY.indexOf(key)<0) continue; R[key+'-'+view]=await shot(br,view,'on',m==='h1'?'none':'plan',m); } }
  finally{ await br.close(); }
  console.log(JSON.stringify(R,null,1)); })().catch(e=>{ console.error(e); process.exit(1); });
