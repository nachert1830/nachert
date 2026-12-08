/* Снимки ставок на подготовке к ДЗ (new/dzbets.js): e15-dzstuck, e16-dzq, e17-dzplan — ветви on/off, момент свечения, открытое окно наставника.
   Телефон 390×844 и компьютер 1280×800, deviceScaleFactor 2. Страница — #/prep/ng2/s3 (подготовка к ДЗ №2).
   node tests/dzbets-shots.js <папка снимков> [--only=e15,e16,e17]
   Записей e15–e17 в lk/lib/lab.js может ещё не быть (их добавляет регистратор): тогда подставляются заглушки с теми же ветвями, ветвь — lab_force_<id>.
   Печатает JSON; код 1, если в консоли ошибки страницы, в off есть новые элементы или в on нет свечения/окна. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2]; const arg=k=>(process.argv.find(a=>a.startsWith('--'+k+'='))||'').slice(k.length+3);
const ONLY=(arg('only')||'e16,end,probe,e15,e17').split(',');
const {setup}=require(path.join(__dirname,'s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:2}};
const bad=[], errs=[];
const STUB=()=>{ const L=window.LAB; if(!L) return; const add=x=>{ if(!L.byId(x.id)) L.EXPS.push(x); };
  add({id:'e15-dzstuck',start:'2026-12-08',stop:'2026-12-12',arms:['off','on'],control:'off',was:'off'});
  add({id:'e16-dzq',unit:'step',start:'2026-12-08',stop:'2026-12-12',arms:['none','next','why'],control:'none',was:'none'});
  add({id:'e17-dzplan',start:'2026-12-08',stop:'2026-12-12',arms:['off','on'],control:'off',was:'off'});
  ['dzs','dzq','dzp','dzt'].forEach(e=>{ if(L.EVENTS.indexOf(e)<0) L.EVENTS.push(e); }); };
const FORCE={e15:'e15-dzstuck',e16:'e16-dzq',e17:'e17-dzplan',probe:'e16-dzq',end:'e16-dzq'};
async function run(br,view,exp,arm){ const H=await setup(br,VIEWS[view],{rk3:false}), p=H.page; const tag=exp+'-'+arm+'-';
  p.on('pageerror',e=>errs.push(view+' '+exp+' '+arm+' pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push(view+' '+exp+' '+arm+' console: '+m.text()); });
  const snap=async name=>{ fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); await p.waitForTimeout(450); await p.screenshot({path:path.join(OUT,tag+name+'-'+view+'.png'),animations:'disabled'}); };
  const R={view,exp,arm};
  try{
    await p.goto(H.URL+'new/#/prep/ng2'); await p.waitForTimeout(1800); await p.evaluate(STUB);
    await p.evaluate(([k,a])=>{ localStorage.setItem('lab_force_'+k,a); localStorage.removeItem('tg_seen'); localStorage.removeItem('nch_prepdz'); },[FORCE[exp],arm]);
    await p.evaluate(()=>{ location.hash='#/prep/ng2/s3'; }); await p.waitForSelector('.pdz-svg [data-role]',{state:'attached',timeout:15000}); await p.waitForTimeout(900);
    const dom=()=>p.evaluate(()=>({fab:(()=>{ const f=document.querySelector('.rk3t-fab'); return !!f&&!f.hidden&&getComputedStyle(f).display!=='none'; })(),glow:!!document.querySelector('.tg-glow'),
      q:[...document.querySelectorAll('[data-dzbq]')].map(x=>x.getAttribute('data-dzbq')),win:!!document.querySelector('.rk3t.on'),
      ev:(LABC.sent||[]).filter(x=>/^(dzstk|dzq|dzpl|dzt|dzout)$/.test(x.e)).map(x=>x.e+':'+(x.a||'')+(x.ok!=null?':ok'+x.ok:''))}));
    const clickSel=async s=>{ await p.evaluate(s0=>{ const b=document.querySelector(s0); if(b) b.click(); },s); await p.waitForTimeout(500); };
    if(exp==='e15'){
      R.start=await dom(); await snap('step');
      await p.evaluate(()=>{ DZBETS._.S.idle=88; }); await p.waitForTimeout(2600); R.glow=await dom();
      if(arm==='on'){ await p.waitForSelector('.tg-glow',{timeout:5000}).catch(()=>{}); await snap('glow'); await clickSel('.tg-glow'); await p.waitForTimeout(500); R.win=await dom(); await snap('window');
        await clickSel('.rk3t [data-tg="go"]'); await p.waitForTimeout(600); R.go=await dom(); await snap('answer');
        if(!R.glow.glow||!R.glow.fab) bad.push(view+' e15 on: нет свечения у звезды'); if(!R.win.win) bad.push(view+' e15 on: окно наставника не открылось');
        if(!R.go.ev.includes('dzstk:go')) bad.push(view+' e15 on: нет go'); }
      else { await snap('after'); if(R.glow.fab||R.glow.glow||R.glow.win) bad.push(view+' e15 off: звезда/свечение на странице'); if(R.glow.ev.some(e=>/^dzstk:(show|go|no)/.test(e))) bad.push(view+' e15 off: show/go/no'); if(!R.glow.ev.includes('dzstk:sig')) bad.push(view+' e15 off: нет sig'); }
    }
    if(exp==='e16'){
      R.start=await dom(); await snap('step');
      if(arm==='next'){ if(!R.start.q.includes('next')) bad.push(view+' e16 next: нет вопроса');
        await p.evaluate(()=>{ const q=document.querySelector('[data-dzbq="next"]'); q.scrollIntoView({block:'end'}); }); await snap('question');
        await clickSel('[data-dzbo="0"]'); R.tap=await dom(); await snap('tapped'); await p.waitForTimeout(1200);
        R.after=await p.evaluate(()=>document.querySelector('.pdz-st')&&document.querySelector('.pdz-st').textContent); if(!/Шаг 2 /.test(R.after||'')) bad.push(view+' e16 next: тап не открыл шаг 2: '+R.after); }
      if(arm==='why'){ if(!R.start.q.includes('why')) bad.push(view+' e16 why: нет строки');
        await snap('question'); await clickSel('[data-dzbo="1"]'); R.tap=await dom(); await snap('tapped'); }
      if(arm==='none'&&R.start.q.length) bad.push(view+' e16 none: вопрос есть');
    }
    if(exp==='probe'){   /* пробы памяти: meet и later — одинаково во всех ветвях (e16 здесь none) */
      const sk=await p.evaluate(()=>PRIYOM.label(DZBETS._.S.c.caps[0],'s3',0)); R.sk=sk;
      await p.evaluate(()=>{ location.hash='#/prep/ng2/m2'; }); await p.waitForTimeout(900);   /* другой навык: его первый шаг может тоже быть «hf» — проба на нём не нужна */
      await p.evaluate(sk0=>{ const f={}; f[sk0]={t:'ng2:zz',sd:'x',k:0,at:Date.now()-2*36e5}; localStorage.setItem('dzb_fam',JSON.stringify(f)); localStorage.removeItem('dzb_hist'); sessionStorage.setItem('dzb_ses','cur'); sessionStorage.removeItem('dzb_pn'); },sk);
      await p.evaluate(()=>{ location.hash='#/prep/ng2/s3'; }); await p.waitForTimeout(1300);
      R.meet=await p.evaluate(()=>[...document.querySelectorAll('[data-dzbq]')].map(x=>x.getAttribute('data-dzbq'))); if(!R.meet.includes('meet')) bad.push(view+' probe: нет meet'); await snap('meet');
      await clickSel('[data-dzbo="1"]'); await snap('meet-tapped'); await p.waitForTimeout(1400);
      R.dzt=await p.evaluate(()=>(LABC.sent||[]).filter(e=>e.e==='dzt'));
      if(!R.dzt.length||R.dzt[0].kind!=='meet') bad.push(view+' probe: нет события dzt meet');
      await p.evaluate(()=>{ for(let i=0;i<2;i++) document.querySelector('[data-sstep="1"]').click(); }); await p.waitForTimeout(500);
      /* шаги прошлого захода: приёмы с меткой из соседних навыков (шаг-проба в историю не пишется) */
      await p.evaluate(()=>{ const h=JSON.parse(localStorage.getItem('dzb_hist')||'{}'), P=PREP, pl=P.PLANS.ng2.skills.filter(x=>x.topic), all=[];
        pl.forEach(x=>(P.TOPICS[x.topic].watch.steps||[]).forEach((st,i)=>all.push({cap:st.cap,sk:PRIYOM.label(st.cap,x.topic,i),topic:x.topic,k:i})));
        const arms=['none','next','why']; let n=0;
        all.filter(x=>!PRIYOM.own(x.sk)).forEach(x=>{ if(n>=3) return; const o=PRIYOM.options(x.cap,x.sk,all,'seed'+n); if(!o) return;
          h['ng2:'+x.topic+':'+x.k+':z'+n]={t:'ng2:'+x.topic,sd:'z'+n,k:x.k,sk:x.sk,cap:x.cap,arm:arms[n%3],at:Date.now(),ses:'old',opt:o}; n++; });
        localStorage.setItem('dzb_hist',JSON.stringify(h)); });
      await p.evaluate(()=>{ const h=JSON.parse(localStorage.getItem('dzb_hist')||'{}'); Object.keys(h).forEach(k=>{ h[k].at=Date.now()-8*36e5; h[k].ses='old'; }); localStorage.setItem('dzb_hist',JSON.stringify(h)); sessionStorage.clear(); localStorage.removeItem('tg_seen'); localStorage.setItem('lab_force_e15-dzstuck','on'); });
      await p.reload(); await p.waitForTimeout(1800); await p.evaluate(STUB); await p.evaluate(()=>{ localStorage.setItem('lab_force_e16-dzq','none'); localStorage.setItem('lab_force_e15-dzstuck','on'); location.hash='#/prep/ng2'; }); await p.waitForTimeout(500); await p.evaluate(()=>{ location.hash='#/prep/ng2/s3'; }); await p.waitForTimeout(3000);
      R.later=await dom(); if(!R.later.glow) bad.push(view+' probe: нет свечения later'); await snap('later-glow');
      await clickSel('.tg-glow'); await p.waitForTimeout(500); await snap('later-window'); await clickSel('.rk3t [data-tg="go"]'); await p.waitForTimeout(500);
      await clickSel('.rk3t [data-lqo="0:0"]'); await clickSel('.rk3t [data-lqo="1:1"]'); await p.waitForTimeout(400); await snap('later-answers');
      R.laterEv=await p.evaluate(()=>(LABC.sent||[]).filter(e=>e.e==='dzt').map(e=>e.kind+':'+e.ok)); if(!R.laterEv.length) bad.push(view+' probe: нет dzt later');
    }
    if(exp==='end'){   /* «Проверь себя» на последнем шаге: 2 вопроса по шагам варианта, мини-чертёж до построения */
      for(let i=0;i<30&&!(await p.$('[data-sdone]'));i++){ await p.evaluate(()=>{ const q=document.querySelector('[data-dzbq="next"]'), nx=document.querySelector('[data-sstep="1"]'); if(q) q.querySelector('[data-dzbskip]').click(); else if(nx) nx.click(); }); await p.waitForTimeout(500); }
      await p.waitForTimeout(900); R.end=await dom(); if(!R.end.q.includes('end')) bad.push(view+' end '+arm+': нет блока «Проверь себя»');
      await p.evaluate(()=>{ const b=document.querySelector('[data-dzbq="end"]'); if(b) b.scrollIntoView({block:'start'}); }); await snap('block');
      await clickSel('[data-eq="0"] [data-dzbo="1"]'); await clickSel('[data-eq="1"] [data-dzbo="0"]'); await snap('tapped');
      R.dzt=await p.evaluate(()=>(LABC.sent||[]).filter(e=>e.e==='dzt').map(e=>[e.kind,e.sk,e.k,e.ok])); if(R.dzt.length!==2||R.dzt.some(x=>x[0]!=='end')) bad.push(view+' end '+arm+': события dzt '+JSON.stringify(R.dzt)); }
    if(exp==='e17'){
      for(let i=0;i<40&&!(await p.$('[data-sdone]'));i++){ await clickSel('[data-sstep="1"]'); } await p.waitForTimeout(1500); R.last=await dom(); await snap('last');
      if(arm==='on'){ if(!R.last.glow) bad.push(view+' e17 on: нет свечения'); await snap('glow'); await clickSel('.tg-glow'); R.win=await dom(); await snap('window'); await clickSel('.rk3t [data-tg="go"]'); await snap('answer'); R.go=await dom(); if(!R.go.ev.includes('dzpl:go')) bad.push(view+' e17 on: нет go'); }
      else if(R.last.fab||R.last.glow||R.last.ev.some(e=>/^dzpl/.test(e))) bad.push(view+' e17 off: что-то показано '+JSON.stringify(R.last));
    }
  }catch(e){ bad.push(view+' '+exp+' '+arm+': '+e.message); }
  await H.close(); return R; }
(async()=>{ if(!OUT){ console.error('нужна папка снимков'); process.exit(2); } const {chromium}=require('playwright'), br=await chromium.launch(), all=[];
  for(const view of Object.keys(VIEWS)){ for(const exp of ONLY){ const arms=exp==='e16'?['none','next','why']:exp==='probe'?['none']:exp==='end'?['next','none']:['off','on']; for(const arm of arms) all.push(await run(br,view,exp,arm)); } }
  await br.close(); console.log(JSON.stringify({bad,errs,all},null,1)); process.exit(bad.length||errs.length?1:0); })();
