/* ═══════════ «РК3 по инже» (#/ig/rk3, kernel/rk3.js + база kernel/rk3ig/) ═══════════
   Проверка НЕЗАВИСИМА от генератора tools/rk3ig/gen.js: свой разбор путей и своё сравнение чертежей.
   1. База: у каждого задания 4 варианта, верный один (ошибка у него — null, у остальных — имя ошибки), нужное число данных видов,
      тексты на месте; все 4 варианта попарно различимы на глаз (≥ 10 клеток 2×2 ед. без пары); верный — на разных местах.
   2. Модель ученика (симуляция на настоящей базе): кто всегда прав — готовность растёт до 80 % за разумное число заданий;
      кто угадывает — остаётся внизу; у кого одна упорная ошибка — слабейшим становится её навык, и задания с этой ошибкой
      приходят чаще, чем в базе в среднем; через месяц без практики готовность ниже; быстрые «тыки» дают меньше.
   3. Экран: до кнопки задания нет; «Начать решать» открывает задание во весь экран; после ответа — зелёный/красный контур,
      пояснение и «Дальше», сам не переключается; «Выйти» закрывает, счётчики обновлены; без ошибок JS и прокрутки вбок.
   Запуск: из tests/run.js (блок rk3ig); отдельно — node tests/rk3ig.js */
const fs=require('fs'), path=require('path');
const K=path.join(__dirname,'..','kernel','rk3ig');

function bankCheck(){ const bad=[], A=(n,r,m)=>bad.push({name:n,rule:r,msg:String(m).slice(0,220)});
  let I; try{ I=JSON.parse(fs.readFileSync(path.join(K,'index.json'),'utf8')); }catch(e){ A('база','index.json',e.message); return bad; }
  const T=I.tasks||[]; if(T.length<300) A('база','размер','заданий '+T.length+' < 300');
  if(fs.statSync(path.join(K,'index.json')).size>120e3) A('база','размер','index.json больше 120 КБ');
  const NG={L:2,T:2,F:2,S:2,P:3}, TS={L:'read',T:'read',F:'read',S:'cut',P:'part'}, SK=['read','hole','win','curve','cut','part'], C={}, pos=[0,0,0,0];
  const ch=c=>{ if(!(c in C)){ const f=path.join(K,'c'+c+'.json'); try{ if(fs.statSync(f).size>450e3) A('база','размер','c'+c+'.json больше 450 КБ'); C[c]=JSON.parse(fs.readFileSync(f,'utf8')); }catch(e){ C[c]=null; A('база','чанк','c'+c+': '+e.message); } } return C[c]; };
  /* своё сравнение: клетки 2×2 ед., через которые проходят линии каждого вида */
  const cells=d=>{ const S=new Set(); ['v','h','s'].forEach(k=>{ if(!d[k]) return; let p=null; const re=/([ML])(-?[\d.]+) (-?[\d.]+)/g; let m;
    while((m=re.exec(d[k]))){ const q=[+m[2],+m[3]]; if(m[1]==='L'&&p){ const n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1]))); for(let j=0;j<=n;j++) S.add(k+Math.floor((p[0]+(q[0]-p[0])*j/n)/2)+','+Math.floor((p[1]+(q[1]-p[1])*j/n)/2)); } p=q; } }); return S; };
  const near=(S,c)=>{ const k=c[0], [x,y]=c.slice(1).split(',').map(Number); for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) if(S.has(k+(x+i)+','+(y+j))) return true; return false; };
  const apart=(a,b)=>{ let u=0,w=0; a.forEach(c=>{ if(!near(b,c)) u++; }); b.forEach(c=>{ if(!near(a,c)) w++; }); return Math.max(u,w); };
  const ids=new Set();
  for(const t of T){ const nm=t.id||'?';
    if(ids.has(t.id)) A(nm,'id','повтор'); ids.add(t.id);
    if(!NG[t.ty]){ A(nm,'тип',t.ty); continue; }
    if(!(t.ans>=0&&t.ans<4)) A(nm,'ответ',t.ans); else pos[t.ans]++;
    if(!Array.isArray(t.mis)||t.mis.length!==4||t.mis[t.ans]!==null||t.mis.some((m,i)=>i!==t.ans&&!m)) A(nm,'ошибки вариантов',JSON.stringify(t.mis));
    if(!Array.isArray(t.sk)||!t.sk.includes(TS[t.ty])||t.sk.some(s=>!SK.includes(s))) A(nm,'навыки',JSON.stringify(t.sk));
    if(!isFinite(t.d)||Math.abs(t.d)>4) A(nm,'сложность',t.d);
    const P=ch(t.c); const D=P&&P[t.id]; if(!D){ A(nm,'чертежи','нет в c'+t.c); continue; }
    if(!Array.isArray(D.g)||D.g.length!==NG[t.ty]) A(nm,'данные виды','их '+(D.g||[]).length);
    if(!Array.isArray(D.o)||D.o.length!==4){ A(nm,'варианты','их '+(D.o||[]).length); continue; }
    if(!Array.isArray(D.cap)||D.cap.length!==4||D.cap.some(c=>!c||c.length<6)) A(nm,'подписи','нет подписи у варианта');
    if(!D.desc||!D.how) A(nm,'пояснение','нет описания детали или способа');
    if(!/^-?\d+ -?\d+ \d+ \d+$/.test(D.vb||'')||(t.ty==='P'&&!/^-?\d+ -?\d+ \d+ \d+$/.test(D.vbo||''))) A(nm,'рамка','viewBox '+D.vb);
    D.g.concat(D.o).forEach((d,i)=>{ if(!d||!d.v||d.v.length<20) A(nm,'чертёж','пустой чертёж #'+i); });
    if(t.ty==='S'&&!D.o[t.ans].s) A(nm,'разрез','у верного разреза нет штриховки');
    const S=D.o.map(cells); for(let i=0;i<4;i++) for(let j=i+1;j<4;j++){ const a=apart(S[i],S[j]); if(a<10) A(nm,'различимость','варианты '+'АБВГ'[i]+' и '+'АБВГ'[j]+' почти одинаковы ('+a+')'); } }
  const n=T.length||1; pos.forEach((c,i)=>{ if(c/n<0.15||c/n>0.35) A('база','место ответа','«'+'АБВГ'[i]+'» верный в '+Math.round(c/n*100)+'% заданий'); });
  return bad; }

async function rk3igCheck(page,URL){ const bad=bankCheck(), A=(n,r,m)=>bad.push({name:n,rule:r,msg:String(m).slice(0,220)});
  const errs=[]; const onErr=e=>errs.push(String(e)); page.on('pageerror',onErr);
  await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); }catch(e){} });
  await page.goto(URL+'new/'); await page.evaluate(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.removeItem('nch2_rk3ig'); }catch(e){} });
  await page.goto(URL+'new/#/ig/rk3'); await page.waitForTimeout(1500);
  /* 2. симуляция учеников на настоящей базе */
  const sim=await page.evaluate(async()=>{ if(!window.RK3||!RK3._m) return {err:'нет RK3._m'}; const M=RK3._m, I=await M.index(), DAY=864e5, out={};
    const play=(n,pick,ms)=>{ const s=M.fresh(), got=[]; for(let i=0;i<n;i++){ const t=M.choose(s,I); got.push(t); M.update(s,t,pick(t),ms||9000); } return {s,got}; };
    const P=play(60,t=>t.ans); out.perfect=[20,40,60].map(k=>{ const s=play(k,t=>t.ans).s; return M.ready(s); }); out.perfectS=P.s;
    out.fast=M.ready(play(40,t=>t.ans,1200).s);
    out.month=M.ready(P.s,Date.now()+30*DAY); out.now=M.ready(P.s);
    let g=0; for(let r=0;r<5;r++) g+=M.ready(play(80,()=>Math.floor(Math.random()*4)).s); out.guess=g/5;
    const R=play(80,t=>{ const i=t.mis.indexOf('rot'); return i>=0?i:t.ans; }), base=I.filter(t=>t.mis.includes('rot')).length/I.length;
    const first=R.got.findIndex(t=>t.mis.includes('rot')), after=first>=0?R.got.slice(first+1):[];
    out.rotRate=after.length?after.filter(t=>t.mis.includes('rot')).length/after.length:0; out.rotBase=base;
    const ms=['read','hole','win','curve','cut','part'].map(k=>[k,M.mastery(R.s.sk[k],Date.now())]); ms.sort((a,b)=>a[1]-b[1]); out.rotWeak=ms[0][0];
    out.types=new Set(P.got.slice(0,12).map(t=>t.ty)).size;
    let rep=0; for(let i=1;i<P.got.length;i++) if(P.got[i].m===P.got[i-1].m) rep++; out.rep=rep; return out; });
  if(sim.err) A('РК3 инжа','модель',sim.err);
  else {
    const p=x=>Math.round(x*100)+'%';
    if(!(sim.perfect[2]>=0.8)) A('модель','рост','всегда верно: за 60 заданий готовность '+p(sim.perfect[2])+' < 80%');
    if(!(sim.perfect[0]<sim.perfect[1]&&sim.perfect[1]<=sim.perfect[2]+0.02)) A('модель','рост','готовность не растёт: '+sim.perfect.map(p).join(' → '));
    if(!(sim.perfect[0]<0.8)) A('модель','рост','80% уже после 20 заданий — слишком легко ('+p(sim.perfect[0])+')');
    if(!(sim.guess<0.2)) A('модель','угадывание','наугад за 80 заданий готовность '+p(sim.guess)+' ≥ 20%');
    if(!(sim.fast<sim.perfect[1]-0.01)) A('модель','быстрые ответы','быстрые «тыки» за 40 заданий дают '+p(sim.fast)+' — не меньше обычных ('+p(sim.perfect[1])+')');
    if(!(sim.month<sim.now-0.05)) A('модель','забывание','через месяц без практики готовность '+p(sim.month)+' ≈ '+p(sim.now));
    if(sim.rotWeak!=='hole') A('модель','ошибка → навык','упорная ошибка «повёрнутое отверстие», а слабейший навык — '+sim.rotWeak);
    if(!(sim.rotRate>sim.rotBase*1.5)) A('подбор','повторение ошибки','задания с той же ловушкой: '+p(sim.rotRate)+' при '+p(sim.rotBase)+' в базе');
    if(sim.types<3) A('подбор','чередование','в первых 12 заданиях '+sim.types+' типа');
    if(sim.rep>0) A('подбор','чередование','одна и та же деталь подряд: '+sim.rep+' раз'); }
  /* 3. экран */
  await page.evaluate(()=>{ try{ localStorage.removeItem('nch2_rk3ig'); }catch(e){} }); await page.goto(URL+'new/#/ig/rk3'); await page.reload(); await page.waitForTimeout(1500);
  const h=await page.evaluate(()=>({go:!!document.querySelector('[data-rk3go]'),run:!!document.querySelector('.rk3g-run'),st:document.querySelectorAll('.rk3g-st b').length,sk:document.querySelectorAll('.rk3g-sk li').length,how:/Как считается/.test(document.body.innerText)}));
  if(!h.go) A('РК3 инжа','страница','нет кнопки «Начать решать»'); if(h.run) A('РК3 инжа','страница','задание открыто без кнопки');
  if(h.st!==3) A('РК3 инжа','страница','счётчиков '+h.st+' (нужно 3)'); if(h.sk!==6) A('РК3 инжа','страница','навыков '+h.sk+' (нужно 6)'); if(h.how) A('РК3 инжа','страница','остался блок «Как считается»');
  if(h.go){ await page.click('[data-rk3go]'); await page.waitForSelector('.rk3g-op',{timeout:8000}).catch(()=>A('РК3 инжа','задание','варианты не появились'));
    const q=await page.evaluate(()=>({ops:document.querySelectorAll('.rk3g-op').length,quit:!!document.querySelector('.rk3g-quit'),labels:/Главный|Сверху|Слева/.test((document.querySelector('.rk3g-sheet')||{}).textContent||'')}));
    if(q.ops!==4) A('РК3 инжа','задание','вариантов '+q.ops); if(!q.quit) A('РК3 инжа','задание','нет «Выйти»'); if(q.labels) A('РК3 инжа','задание','на листе остались подписи видов');
    const before=await page.evaluate(()=>document.querySelector('.rk3g-q').textContent+document.querySelector('.rk3g-op svg').innerHTML.length);
    await page.click('.rk3g-op[data-i="0"]'); await page.waitForTimeout(400);
    const a=await page.evaluate(()=>({y:document.querySelectorAll('.rk3g-op.y').length,n:document.querySelectorAll('.rk3g-op.n').length,fb:!!document.querySelector('.rk3g-fb'),next:!!document.querySelector('[data-n]'),
      col:getComputedStyle(document.querySelector('.rk3g-op.y')).boxShadow}));
    if(a.y!==1) A('РК3 инжа','ответ','верный вариант не выделен'); if(!a.fb||!a.next) A('РК3 инжа','ответ','нет пояснения или «Дальше»');
    if(!/rgb\((19, 128, 78|61, 190, 122)\)/.test(a.col)) A('РК3 инжа','ответ','контур верного не зелёный: '+a.col);
    await page.waitForTimeout(5000);
    const still=await page.evaluate(()=>document.querySelector('.rk3g-q').textContent+document.querySelector('.rk3g-op svg').innerHTML.length);
    if(still!==before) A('РК3 инжа','ответ','задание переключилось само');
    await page.click('[data-n]'); await page.waitForSelector('.rk3g-op:not(.y):not(.n)',{timeout:8000}).catch(()=>A('РК3 инжа','дальше','следующее задание не открылось'));
    const w=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(w>1) A('РК3 инжа','ширина','прокрутка вбок на '+w+' px');
    await page.click('.rk3g-quit'); await page.waitForTimeout(600);
    const e=await page.evaluate(()=>({run:!!document.querySelector('.rk3g-run'),n:(document.querySelector('.rk3g-st b')||{}).textContent}));
    if(e.run) A('РК3 инжа','выйти','окно задания не закрылось'); if(e.n!=='1') A('РК3 инжа','выйти','«решено задач» = '+e.n+' (нужно 1)'); }
  page.off('pageerror',onErr); errs.forEach(x=>A('РК3 инжа','ошибка JS',x));
  return bad; }

module.exports={rk3igCheck,bankCheck};
if(require.main===module){ (async()=>{ const http=require('http'); let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
  const ROOT=path.join(__dirname,'..'), TY={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'Content-Type':TY[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(s)); });
  const b=await chromium.launch(), pg=await b.newPage({viewport:{width:390,height:844}});
  const bad=await rk3igCheck(pg,'http://127.0.0.1:'+srv.address().port+'/'); await b.close(); srv.close();
  bad.forEach(x=>console.log('✗',x.name,'·',x.rule,'·',x.msg)); console.log(bad.length?bad.length+' замечаний':'РК3 по инже: всё в порядке'); process.exit(bad.length?1:0); })(); }
