/* ═══ «Сверь свой лист» для ДЗ №4 и №5 (ng4, ng5): проверка экрана, результата и событий лаборатории; ДЗ №2–3 — как раньше ═══
   node tests/dz45-check.js [--shots]
   Проверяет: вкладка «Сверить ответы» есть у ДЗ 4 и 5 тем же компонентом, что у ДЗ 3; сверка открывается на варианте студента;
   верная точка — ✓, неверная — ✗ (разный итог); в лабораторию уходят dzs {d, n, m:'try'} и dzchk {d, n, ok, m} с правильными полями
   (вызов LABC.ev перехватывается); ДЗ 3 (вариант, ответы, число с листа) и ДЗ 2а («на нашем примере») дают прежний результат;
   видимость — размер больше 0 и нет display:none на телефоне 390×844 и компьютере 1280×900.
   --shots — снимки docs/launch/shots/dz45/: ДЗ 3 · ДЗ 4 · ДЗ 5 рядом, телефон и компьютер, светлая и тёмная тема. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
const ROOT=path.join(__dirname,'..'), SHOTS=process.argv.includes('--shots'), OUT=path.join(ROOT,'docs','launch','shots','dz45');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain'};
function serve(){ return new Promise(res=>{ const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end('нет'); }
    r.writeHead(200,{'Content-Type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(srv)); }); }

const VAR=13;   /* вариант студента: ДЗ 3 — пирамида, ДЗ 4 — конус 60° и наклонный конус, ДЗ 5 — наклонный цилиндр */
const fails=[]; const ok=(c,m)=>{ if(!c) fails.push(m); console.log((c?'  ✓ ':'  ✗ ')+m); };

(async()=>{
  const srv=await serve(), BASE='http://127.0.0.1:'+srv.address().port+'/new/';
  const browser=await chromium.launch({executablePath:fs.existsSync('/opt/pw-browsers/chromium')?'/opt/pw-browsers/chromium':undefined}).catch(()=>chromium.launch());
  async function open(vp,theme,hash){
    const ctx=await browser.newContext({viewport:vp,deviceScaleFactor:SHOTS?2:1});
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
    await ctx.addInitScript(([v,t])=>{ try{ localStorage.setItem('nch2_dzvar',JSON.stringify(v)); localStorage.setItem('nch2_hwvar_3',String(v));  /* так номер пишет dzSetVar при выборе варианта */ localStorage.setItem('nch2_theme',JSON.stringify(t)); localStorage.setItem('lab_ok','1'); localStorage.setItem('nch2_ck','0');  /* без окна про cookie на снимках */ }catch(e){} },[VAR,theme]);
    const page=await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
    await page.goto(BASE+hash); await page.waitForTimeout(1400);
    /* перехват событий лаборатории: сам LABC (lk/lib/lab.js) не трогаем — оборачиваем его ev, если нет — подставляем заглушку */
    await page.evaluate(()=>{ window.__ev=[]; const L=window.LABC||(window.LABC={ev(){}}), o=L.ev; L.ev=(e,x)=>{ window.__ev.push([e,JSON.parse(JSON.stringify(x))]); try{ o.call(L,e,x); }catch(_){} }; });
    return {ctx,page,errs}; }
  const fill=(page,sel,vals)=>page.evaluate(([sel,vals])=>{ const box=document.querySelector(sel); Object.entries(vals).forEach(([k,v])=>{ const i=box.querySelector(`.hc-in[data-k="${k}"]`); if(!i) throw new Error('нет поля '+k); i.value=v==null?'':String(v).replace('.',','); i.dispatchEvent(new Event('input',{bubbles:true})); }); },[sel,vals]);
  const result=(page,sel)=>page.evaluate(sel=>{ const b=document.querySelector(sel); return {sum:(b.querySelector('.hc-sum')||{}).className||'',items:[...b.querySelectorAll('.hc-it')].map(x=>x.classList.contains('ok')?1:0).join(''),warn:(b.querySelector('.hc-warn')||{}).textContent||''}; },sel);
  const events=page=>page.evaluate(()=>window.__ev.splice(0));
  const visible=(page,sel)=>page.evaluate(sel=>[...document.querySelectorAll(sel)].map(e=>{ const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'; }),sel);
  const r1=n=>Math.round(n*10)/10;

  /* ── ДЗ 4 ── */
  console.log('ДЗ 4 · #/ng4/my');
  { const {ctx,page,errs}=await open({width:390,height:844},'light','#/ng4/my');
    const pills=await page.$$eval('.dzx-pills a',a=>a.map(x=>[x.textContent.trim(),x.className]));
    ok(pills.some(([t,c])=>t==='Сверить ответы'&&/on/.test(c)),'вкладка «Сверить ответы» — та же, что у ДЗ 3, и выбрана');
    ok(await page.$('.dz-ck[data-ck="4"] #hcBox.hw-sec.hc'),'сверка — тот же блок «Сверь свой лист» (hw-sec hc)');
    ok(await page.$eval('.hc-vb.on',b=>+b.dataset.vn).catch(()=>0)===VAR,'вариант студента ('+VAR+') выбран сам');
    const ref=await page.evaluate(n=>{ const A=DZR.solve('ng4',n).answers; return A.lines.flatMap(L=>L.chars.map(c=>({n:c.n,p:[A.o[0]-c.p[0],c.p[1],c.p[2]]}))); },VAR);
    const rows=await page.$$eval('.hc-mb .hc-row',r=>r.length);
    ok(rows===ref.length&&ref.length>=4,'точек к сверке — '+rows+' (все характерные точки варианта из решателя)');
    const [a,b]=ref, k=(c,i)=>'m:'+VAR+'.'+c.n+':'+i;
    await events(page);
    await fill(page,'#hcBox',{[k(a,0)]:r1(a.p[0]),[k(a,1)]:r1(a.p[1]),[k(a,2)]:r1(a.p[2]),[k(b,0)]:r1(b.p[0]),[k(b,1)]:r1(b.p[1]),[k(b,2)]:r1(b.p[2]+6)});
    await page.click('#hcBox .hc-go'); await page.waitForTimeout(150);
    let R=await result(page,'#hcBox'), E=await events(page);
    ok(R.items==='10'&&/no/.test(R.sum),'верная точка — ✓, неверная (z + 6 мм) — ✗; итог «нарушено»: '+JSON.stringify(R));
    const dzs=E.filter(e=>e[0]==='dzs'), chk=E.filter(e=>e[0]==='dzchk');
    ok(dzs.length===1&&JSON.stringify(dzs[0][1])===JSON.stringify({d:'ng4',n:VAR,m:'try'}),'dzs {d:ng4, n:'+VAR+', m:try} — один раз: '+JSON.stringify(dzs));
    ok(chk.length===1&&JSON.stringify(chk[0][1])===JSON.stringify({d:'ng4',n:VAR,ok:0,m:'10'}),'dzchk {d:ng4, n, ok:0, m:"10"}: '+JSON.stringify(chk));
    await fill(page,'#hcBox',{[k(b,2)]:r1(b.p[2])}); await page.click('#hcBox .hc-go'); await page.waitForTimeout(150);
    R=await result(page,'#hcBox'); E=await events(page);
    ok(R.items==='11'&&/ok/.test(R.sum),'обе точки верны — итог «совпали»: '+JSON.stringify(R));
    ok(E.filter(e=>e[0]==='dzs').length===0&&JSON.stringify((E.find(e=>e[0]==='dzchk')||[])[1])===JSON.stringify({d:'ng4',n:VAR,ok:1,m:'11'}),'повтор: dzs не повторяется, dzchk ok:1 m:"11": '+JSON.stringify(E));
    /* другой вариант — свои точки; числа варианта 13 не переносятся */
    await page.click('.hc-vb[data-vn="2"]'); await page.waitForTimeout(150);
    const filled2=await page.$$eval('.hc-mb .hc-in',x=>x.filter(i=>i.value).length);
    ok(filled2===0,'выбор другого варианта — пустые поля его точек');
    await page.click('.hc-vb[data-vn="'+VAR+'"]'); await page.waitForTimeout(150);
    ok((await result(page,'#hcBox')).items==='11','вернулся к своему варианту — числа на месте, проверка сразу');
    ok(!errs.length,'без ошибок JS'+(errs.length?': '+errs[0]:''));
    await ctx.close(); }

  /* ── ДЗ 5 ── */
  console.log('ДЗ 5 · #/ng5/my');
  { const {ctx,page,errs}=await open({width:390,height:844},'light','#/ng5/my');
    ok(await page.$('.dz-ck[data-ck="5"] #hcBox.hw-sec.hc'),'сверка ДЗ 5 открывается тем же блоком');
    const v=await page.evaluate(n=>({A:DZR.get('ng5').V[n].A,K:DZR.solve('ng5',n).answers.K}),VAR);
    const A0=await page.$$eval('.hc-in[data-k^="d:A:"]',x=>x.map(i=>+i.value.replace(',','.')));
    ok(JSON.stringify(A0)===JSON.stringify(v.A),'A подставлена из таблицы варианта');
    ok(/K₁ = \(\d/.test(await page.$eval('#hcAns',e=>e.textContent)),'ответы варианта (K₁, K₂) показаны сразу, с числами');
    await events(page);
    /* K₁ и K₂ в обратном порядке — порядок точек не важен */
    const K=(nm,p,dz)=>Object.fromEntries([0,1,2].map(i=>['m:'+nm+':'+i,r1(p[i]+(i===2?dz||0:0))]));
    await fill(page,'#hcBox',Object.assign(K('K₁',v.K[1]),K('K₂',v.K[0])));
    await page.click('#hcBox .hc-go'); await page.waitForTimeout(200);
    let R=await result(page,'#hcBox'), E=await events(page);
    ok(R.items==='1111'&&/ok/.test(R.sum),'верные K₁, K₂ — все пункты ✓: '+JSON.stringify(R));
    ok(JSON.stringify(E.map(e=>e[1]))===JSON.stringify([{d:'ng5',n:VAR,m:'try'},{d:'ng5',n:VAR,ok:1,m:'1111'}])&&E[0][0]==='dzs'&&E[1][0]==='dzchk','dzs и dzchk ДЗ 5: '+JSON.stringify(E));
    await fill(page,'#hcBox',K('K₂',v.K[0],8)); await page.click('#hcBox .hc-go'); await page.waitForTimeout(200);
    R=await result(page,'#hcBox'); E=await events(page);
    ok(R.items==='1100'&&/no/.test(R.sum),'K₂ сдвинута вверх на 8 мм — не на AB и не точка пересечения: '+JSON.stringify(R));
    ok(JSON.stringify((E.find(e=>e[0]==='dzchk')||[])[1])===JSON.stringify({d:'ng5',n:VAR,ok:0,m:'1100'}),'dzchk ok:0 m:"1100"');
    ok(!errs.length,'без ошибок JS'+(errs.length?': '+errs[0]:''));
    await ctx.close(); }

  /* ── ДЗ 3 и ДЗ 2 — как раньше ── */
  console.log('ДЗ 3 и ДЗ 2 — прежняя сверка');
  { const {ctx,page,errs}=await open({width:390,height:844},'light','#/ng3/my');
    ok(await page.$eval('.hc-vb.on',b=>+b.dataset.vn).catch(()=>0)===VAR,'ДЗ 3: вариант выбран сам');
    ok(new RegExp('Ответы варианта '+VAR).test(await page.$eval('#hcAns',e=>e.textContent)),'ДЗ 3: ответы варианта показаны сразу');
    ok(await page.$('.hc-all table'),'ДЗ 3: таблица ответов всех вариантов на месте');
    const H=await page.evaluate(n=>{ const S=HWCHECK.SPEC['3'], G={}; S.data.forEach((nm,j)=>G[nm]=S.vars[n][j]); return HWCHECK.ans3(G).H; },VAR);
    await events(page); await fill(page,'#hcBox',{'v:H':r1(H)}); await page.click('#hcBox .hc-go'); await page.waitForTimeout(150);
    let R=await result(page,'#hcBox'), E=await events(page);
    ok(R.items==='1'&&/ok/.test(R.sum),'ДЗ 3: верная высота — ✓');
    ok(JSON.stringify(E.map(e=>e[1]))===JSON.stringify([{d:'ng3',n:VAR,m:'try'},{d:'ng3',n:VAR,ok:1,m:'1'}]),'ДЗ 3: dzs/dzchk: '+JSON.stringify(E));
    await fill(page,'#hcBox',{'v:H':r1(H+5)}); await page.click('#hcBox .hc-go'); await page.waitForTimeout(150);
    ok((await result(page,'#hcBox')).items==='0','ДЗ 3: неверная высота — ✗');
    ok(!errs.length,'без ошибок JS'+(errs.length?': '+errs[0]:'')); await ctx.close(); }
  { const {ctx,page,errs}=await open({width:390,height:844},'light','#/ng2/my');
    ok((await page.$$('.dz-ck')).length===3,'ДЗ 2: три сверки (2а, 2б, 2в), как раньше');
    await page.click('.dz-ck[data-ck="2"] .hc-ex'); await page.waitForTimeout(150);
    const R=await result(page,'.dz-ck[data-ck="2"]'), E=await events(page);
    ok(/^1+$/.test(R.items)&&/ok/.test(R.sum),'ДЗ 2а: «на нашем примере» — все условия ✓');
    ok(E.length===1&&E[0][0]==='dzchk'&&E[0][1].d==='ng2'&&!('n' in E[0][1])&&E[0][1].ok===1,'ДЗ 2а: dzchk без n (варианта нет), dzs не шлётся: '+JSON.stringify(E));
    ok(!errs.length,'без ошибок JS'+(errs.length?': '+errs[0]:''));
    await ctx.close(); }

  /* ── видимость: телефон и компьютер ── */
  console.log('Видимость');
  for(const vp of [{width:390,height:844},{width:1280,height:900}]) for(const id of ['ng4','ng5']){
    const {ctx,page}=await open(vp,'dark','#/'+id+'/my');
    if(id==='ng4'){ const p=await page.evaluate(n=>{ const A=DZR.solve('ng4',n).answers, c=A.lines[0].chars[0]; return [c.n,[A.o[0]-c.p[0],c.p[1],c.p[2]+9]]; },VAR);
      await fill(page,'#hcBox',Object.fromEntries([0,1,2].map(i=>['m:'+VAR+'.'+p[0]+':'+i,r1(p[1][i])]))); }
    else await fill(page,'#hcBox',{'m:K₁:0':1,'m:K₁:1':1,'m:K₁:2':1,'m:K₂:0':2,'m:K₂:1':2,'m:K₂:2':2});
    await page.click('#hcBox .hc-go'); await page.waitForTimeout(150);
    const sels=['#hcBox','.dzx-pills a.on','.hc-vb.on','#hcAns','.hc-blk .hc-in','#hcBox .hc-go','.hc-sum','.hc-it','.hc-it p'];
    for(const s of sels){ const v=await visible(page,s); ok(v.length>0&&v.every(Boolean),id+' '+vp.width+'×'+vp.height+': '+s+' видно ('+v.length+')'); }
    const sw=await page.evaluate(()=>document.documentElement.scrollWidth); ok(sw<=vp.width,id+' '+vp.width+': нет прокрутки вбок ('+sw+')');
    await ctx.close(); }

  /* ── снимки: ДЗ 3 · ДЗ 4 · ДЗ 5 рядом ── */
  if(SHOTS){ fs.mkdirSync(OUT,{recursive:true}); const tmp=[];
    for(const [dev,vp] of [['phone',{width:390,height:844}],['desktop',{width:1280,height:900}]]) for(const theme of ['light','dark']){
      const parts=[];
      for(const id of ['ng3','ng4','ng5']){ const {ctx,page}=await open(vp,theme,'#/'+id+'/my');
        if(id==='ng3'){ const H=await page.evaluate(n=>{ const S=HWCHECK.SPEC['3'], G={}; S.data.forEach((nm,j)=>G[nm]=S.vars[n][j]); return HWCHECK.ans3(G).H; },VAR); await fill(page,'#hcBox',{'v:H':r1(H),'v:dih':45}); }
        if(id==='ng4'){ const p=await page.evaluate(n=>{ const A=DZR.solve('ng4',n).answers; return A.lines[0].chars.slice(0,2).map(c=>[c.n,[A.o[0]-c.p[0],c.p[1],c.p[2]]]); },VAR);
          await fill(page,'#hcBox',Object.assign({},...p.map(([n,q],j)=>Object.fromEntries([0,1,2].map(i=>['m:'+VAR+'.'+n+':'+i,r1(q[i]+(j&&i===2?6:0))]))))); }
        if(id==='ng5'){ const K=await page.evaluate(n=>DZR.solve('ng5',n).answers.K,VAR); await fill(page,'#hcBox',Object.fromEntries([['K₁',K[0],0],['K₂',K[1],8]].flatMap(([nm,p,dz])=>[0,1,2].map(i=>['m:'+nm+':'+i,r1(p[i]+(i===2?dz:0))])))); }
        await page.click('#hcBox .hc-go'); await page.waitForTimeout(250);
        const f=path.join(OUT,'.'+id+'-'+dev+'-'+theme+'.png'); await page.screenshot({path:f,fullPage:true}); parts.push(f); tmp.push(f); await ctx.close(); }
      /* склейка: три страницы в ряд, подписи сверху */
      const pg=await browser.newPage({viewport:{width:vp.width*3+80,height:400},deviceScaleFactor:1});
      await pg.setContent(`<body style="margin:0;padding:20px;background:${theme==='dark'?'#111':'#ddd'};font:600 28px sans-serif;color:${theme==='dark'?'#eee':'#222'};display:flex;gap:20px;align-items:flex-start">${parts.map((f,i)=>`<figure style="margin:0;width:${vp.width}px"><figcaption style="margin:0 0 10px">${['ДЗ 3 (было)','ДЗ 4 (новое)','ДЗ 5 (новое)'][i]}</figcaption><img style="width:${vp.width}px;display:block" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"></figure>`).join('')}</body>`);
      await pg.waitForTimeout(300); await pg.screenshot({path:path.join(OUT,'dz3-4-5-'+dev+'-'+theme+'.png'),fullPage:true}); await pg.close(); }
    tmp.forEach(f=>{ try{ fs.unlinkSync(f); }catch(e){} });
    console.log('Снимки — '+path.relative(ROOT,OUT)); }

  await browser.close(); srv.close();
  console.log(fails.length?'\nНе прошло: '+fails.length:'\nВсё прошло'); process.exit(fails.length?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
