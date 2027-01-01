/* Экран короткой задачи (new/fp-task.js). node --test tests/fp-task.test.js
   Логика — без браузера. Касания, клавиатура, ширина 360 px и подписи — в Chromium; нет Playwright — эта часть пропускается.
   Чертежи для браузера даёт server/lib/agent/fp/task.js; в открытом репозитории сайта папки server нет — тогда тоже пропуск. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const ROOT=path.join(__dirname,'..'), SRC=fs.readFileSync(path.join(ROOT,'new/fp-task.js'),'utf8');
const sb={}; vm.createContext(sb); vm.runInContext(SRC,sb); const {nearest,step}=sb.FPTASK._, J=x=>JSON.parse(JSON.stringify(x));

test('касание: ближайшая линия в пределах 24 px, номер — точно, между линиями — просьба уточнить', ()=>{
  const L=[{id:'1',pts:[[0,0],[100,0]],badge:[114,0]},{id:'2',pts:[[0,0],[0,100]],badge:[0,114]}];
  assert.equal(nearest(L,[60,20],1).id,'1'); assert.equal(nearest(L,[60,40],1).why,'far'); assert.equal(nearest(L,[10,10],1).why,'tie'); assert.equal(nearest(L,[114,5],1).id,'1'); assert.equal(nearest(L,[60,20],2).why,'far','порог — в пикселях экрана'); assert.equal(nearest([],[0,0],1).id,null);
  assert.equal(nearest([{id:'3',pts:[[50,50]],badge:null}],[50,73],1).id,'3'); });

test('ход: мимо → вторая попытка → пояснение; счёт ответов копится; лишние события не мешают', ()=>{
  const run=(s,...E)=>E.reduce(step,s); let s=run(null,{t:'load'},{t:'task'},{t:'pick',id:'1'}); assert.equal(s.st,'wait'); assert.equal(step(s,{t:'pick',id:'2'}),s);
  s=step(s,{t:'answer',r:{ok:false,miss:'перепутал',why:'смысл'}}); assert.deepEqual([s.st,s.msg,s.n],['ask','перепутал',1]); assert.ok(!JSON.stringify(s).includes('смысл'),'до второго промаха смысл не показываем'); assert.equal(step(s,{t:'pick',id:'1'}),s,'тот же вариант второй раз не берём');
  let f=run(s,{t:'pick',id:'2'},{t:'fail'}); assert.deepEqual([f.st,f.n],['ask',1]); s=run(f,{t:'pick',id:'2'},{t:'answer',r:{ok:false,miss:'м',why:'смысл'}}); assert.deepEqual([s.st,s.msg,s.tries],['over','смысл',2]);
  s=run(s,{t:'load'},{t:'task'},{t:'pick',id:'3'},{t:'answer',r:{ok:true,why:'да'}}); assert.deepEqual(J([s.st,s.tries,s.n]),['done',3,1]); assert.equal(step(s,{t:'pick',id:'1'}),s); });

test('в файле экрана нет сети, хранилища и чужого HTML', ()=>{ const code=SRC.replace(/\/\*[\s\S]*?\*\//g,''); assert.ok(!/fetch\(|XMLHttp|localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon/.test(code)); assert.deepEqual(code.match(/innerHTML\s*=\s*[^;]+/g),['innerHTML=task.svg']); });

let pw=null, GEN=null; try{ pw=require('playwright'); }catch(e){ try{ pw=require('/opt/node-tools/node_modules/playwright'); }catch(e2){} } const GF=path.join(ROOT,'server/lib/agent/fp/task.js'); if(fs.existsSync(GF)) GEN=require(GF);
const skip=!pw?'нет Playwright':!GEN?'нет server/lib/agent/fp/task.js':false, SEEDS=+process.env.FP_SEEDS||9;

test('в браузере', {skip}, async t=>{ const br=await pw.chromium.launch(); try{
  const URL_='file://'+path.join(ROOT,'new/fp-task-demo.html'), open=async(w,q)=>{ const p=await br.newPage({viewport:{width:w,height:800}}); p.errs=[]; p.on('pageerror',e=>p.errs.push(String(e))); await p.goto(URL_+(q||'')); await p.evaluate(()=>document.fonts.ready); return p; };
  const card=(p,k)=>p.locator('#all>section').nth(k), truth=(id,s)=>{ const q=GEN.make(id,s), ok=q.options.find(o=>GEN.check(id,s,o.id).ok).id; return {ok,bad:q.options.map(o=>o.id).filter(i=>i!==ok),q}; };
  const ALL=[]; GEN.TOPICS.forEach(x=>{ for(let k=0;k<x.kinds;k++) ALL.push([x.id,k]); });

  for(const w of [360,1280]) await t.test(`демо ${w} px: ничего не выезжает, кнопки не ниже 44 px, ошибок нет`, async()=>{ const p=await open(w); const r=await p.evaluate(()=>({n:document.querySelectorAll('#all svg').length,sw:document.documentElement.scrollWidth,low:[...document.querySelectorAll('.fpt button')].filter(b=>b.getBoundingClientRect().height<44).length,out:[...document.querySelectorAll('.fpt *')].filter(e=>{ const b=e.getBoundingClientRect(); return b.width&&(b.right>innerWidth+.5||b.left<-.5); }).length,ex:document.querySelector('.ex').textContent}));
    assert.deepEqual(r,{n:ALL.length,sw:w,low:0,out:0,ex:'Пример'}); assert.deepEqual(p.errs,[]); await p.close(); });

  await t.test('касание по чертежу: каждая линия и точка на 360 px выбирается своим номером и самой собой', async()=>{ const p=await open(360); await p.setContent('<meta name=viewport content="width=device-width"><body style="margin:16px"><div id=h></div>'); await p.addScriptTag({path:path.join(ROOT,'new/fp-task.js')}); let n=0;
    for(const [id,k] of ALL){ const {q}=truth(id,k); if(q.tap==='text') continue; for(const o of q.options) for(const how of ['номер','линия']){ const got=await p.evaluate(([q,oid,how])=>new Promise(res=>{ const h=document.getElementById('h'); if(window.V) V.destroy(); h.textContent=''; let hit=null; window.V=FPTASK.mount(h,{load:()=>Promise.resolve(q),check:x=>{ hit=x; return Promise.resolve({ok:true,why:'да'}); }});
        setTimeout(()=>{ const svg=h.querySelector('svg'), m=svg.getScreenCTM(), G=[...svg.querySelectorAll('.fo')], g=G.find(z=>z.dataset.o===oid), b=g.querySelector('.fo-b'), pts=e=>{ const f=e.querySelector('.fo-m'); if(f.tagName==='circle') return [[+f.getAttribute('cx'),+f.getAttribute('cy')]]; const L=f.getTotalLength(), o=[]; for(let i=0;i<=40;i++){ const z=f.getPointAtLength(L*i/40); o.push([z.x,z.y]); } return o; };
          let P=[+b.getAttribute('cx'),+b.getAttribute('cy')]; if(how==='линия'){ const rest=G.filter(z=>z!==g).flatMap(pts); let best=-1; for(const c of pts(g)){ const d=Math.min(...rest.map(r=>Math.hypot(r[0]-c[0],r[1]-c[1]))); if(d>best){ best=d; P=c; } } }
          h.querySelector('.fpt-d').dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:P[0]*m.a+m.e+3,clientY:P[1]*m.d+m.f+3})); setTimeout(()=>res(hit),5); },5); }),[q,o.id,how]); n++; assert.equal(got,o.id,`${id} ${k}: ${how} ${o.id}`); } }
    assert.ok(n>100); await p.close(); });

  await t.test('ход на экране: промах → подсказка без смысла → второй промах → смысл и новая задача → верно', async()=>{ const p=await open(360), c=card(p,0), A=truth('os-zameny',0); const btn=i=>c.locator('.fpt-o').nth(+i-1);
    await btn(A.bad[0]).click(); await c.locator('.fpt-m.miss').waitFor(); let m=await c.locator('.fpt-m').innerText(); const a0=GEN.check('os-zameny',0,A.bad[0]); assert.ok(m.includes(a0.miss)&&!m.includes(a0.why)); assert.equal(await btn(A.bad[0]).getAttribute('aria-disabled'),'true');
    await btn(A.bad[1]).click(); await c.locator('.fpt-m.over').waitFor(); assert.ok((await c.locator('.fpt-m').innerText()).includes(a0.why)); await c.locator('.fpt-b').click(); const B=truth('os-zameny',1); await c.locator('.fpt-q',{hasText:B.q.text}).waitFor();
    assert.equal(await p.evaluate(()=>document.activeElement.className),'fpt-q','фокус — на новой задаче'); await btn(B.ok).click(); await c.locator('.fpt-m.ok').waitFor(); assert.equal(await p.locator('#all>section').first().getAttribute('data-done'),'3'); assert.deepEqual(p.errs,[]); await p.close(); });

  await t.test('клавиатура, диктор, сбой проверки и загрузки, разбор строк как текста', async()=>{ const p=await open(360); await p.setContent('<body><div id=h></div>'); await p.addScriptTag({path:path.join(ROOT,'new/fp-task.js')});
    await p.evaluate(()=>{ window.L=0; window.C=0; window.D=[]; window.V=FPTASK.mount(document.getElementById('h'),{load:()=>++L===1?Promise.reject(new Error('x')):Promise.resolve({text:'<b>т</b>',svg:'<svg viewBox="0 0 10 10"></svg>',options:[{id:'1',label:'<i>а</i>'},{id:'2',label:'б'}],tap:'text'}),check:id=>++C===1?Promise.reject(new Error('x')):Promise.resolve({ok:id==='2',why:'<u>п</u>',miss:'м'}),onDone:r=>D.push(r)}); });
    await p.getByText('Загрузить ещё раз').click(); await p.locator('.fpt-o').first().waitFor(); assert.equal(await p.locator('.fpt-q').innerText(),'<b>т</b>'); assert.equal(await p.locator('.fpt-o i i, .fpt b').count(),0);
    await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.getByText('Не получилось проверить').waitFor(); await p.keyboard.press('Enter'); await p.getByText('✓ верно').waitFor(); assert.equal(await p.locator('[role=status]').innerText(),'Верно. <u>п</u>'); assert.deepEqual(await p.evaluate(()=>D),[{tries:1}]);
    await p.evaluate(()=>V.destroy()); assert.equal(await p.locator('#h > *').count(),0); await p.close(); });

  await t.test(`подписи настоящим шрифтом не перекрываются (${SEEDS} зёрен на тему)`, async()=>{ const p=await open(360); const bad=[]; for(const x of GEN.TOPICS) for(let s=0;s<SEEDS;s++){ const q=GEN.make(x.id,s), r=await p.evaluate(svg=>{ let d=window.BX; if(!d){ d=window.BX=document.createElement('div'); d.style.cssText='position:absolute;left:0;top:0;width:328px;background:#fff'; document.body.appendChild(d); } d.innerHTML=svg;
        /* высота строки шрифта больше букв: берём чернила — 0,78 кегля */
        const B=[...d.querySelectorAll('text')].filter(t=>!t.closest('.fo')).map(t=>{ const b=t.getBBox(), f=+t.getAttribute('font-size'), y=+t.getAttribute('y'); return [b.x,y-f*.74,b.x+b.width,y+f*.12,t.textContent]; }).concat([...d.querySelectorAll('.fo-b')].map(c=>{ const x=+c.getAttribute('cx'), y=+c.getAttribute('cy'), r=+c.getAttribute('r'); return [x-r,y-r,x+r,y+r,'№']; })); const o=[], w=d.firstChild.viewBox.baseVal;
        B.forEach((a,i)=>{ if(a[0]<0||a[2]>w.width||a[1]<0||a[3]>w.height) o.push('за рамкой '+a[4]); B.slice(i+1).forEach(b=>{ if(a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3]) o.push(a[4]+' на '+b[4]); }); }); return o; },q.svg); if(r.length) bad.push(`${x.id} ${s}: ${r.join('; ')}`); }
    assert.deepEqual(bad,[]); await p.close(); });
 } finally { await br.close(); } });
