/* ═══ Мармелад: построения верны, движок отвечает, сцена открывается, контур обучения цел ═══
   1. Геометрия (без браузера, 200 случайных наборов данных на построение): приём курса даёт то же, что прямой расчёт —
      натуральная величина = |AB|, K лежит и на прямой, и в плоскости, точки 1 и 2 посредника лежат в плоскости, основание
      перпендикуляра — в плоскости, замена плоскостей и вращение дают ту же длину, точки сечений и линии пересечения лежат на
      обеих поверхностях, проекции точки на эпюре — на одной линии связи.
   2. Движок на эталоне tests/mm-golden.json — не ниже 95 %; слепой набор tests/mm-holdout.json — не ниже первого замера (68 %);
      вне курса — честное «не знаю» (100 %).
   3. Сцена: каждое построение открывается, все шаги рисуются, на эпюре есть линии; без ошибок JS.
   4. Главная: «построй натуральную величину AB, A(…) B(…)» → карточка с ответом и кнопкой → сцена 3D + эпюр.
   5. База ядра сервера (server/lib/mm/kb.json) совпадает с сайтом.
   node tests/mm.js */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const G=require(path.join(ROOT,'new','mm','geo.js')), V=G.v;
const {withSite}=require(path.join(ROOT,'tools','mm','site.js')), {evaluate}=require(path.join(ROOT,'tools','mm','eval.js'));
const bad=[], B=(rule,msg)=>bad.push({name:'Мармелад',rule,msg:String(msg).slice(0,300)});
let seed=1830; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; }, R=(a,b)=>Math.round(a+(b-a)*rnd()), P=()=>[R(5,95),R(5,60),R(5,70)];
const near=(a,b,e)=>Math.abs(a-b)<=(e||1e-6);
const all=c=>c.steps.reduce((L,s)=>L.concat(s.add||[]),[]), pt=(c,n)=>{ const o=all(c).filter(x=>x.k==='pt'&&x.n===n); return o.length?o[o.length-1].p:null; };
const onPlane=(p,A,Bp,C)=>{ const n=V.crs(V.sub(Bp,A),V.sub(C,A)); return Math.abs(V.dot(n,V.sub(p,A)))/V.len(n); };
const onLine=(p,A,Bp)=>V.len(V.crs(V.sub(p,A),V.sub(Bp,A)))/V.len(V.sub(Bp,A));
function geometry(){ let n=0;
  for(let i=0;i<200;i++){ const A=P(), Bp=P(), C=P(), D=P(), E=P();
    if(V.len(V.sub(Bp,A))<5) continue; n++;
    /* отрезок: н. в. и углы */
    const s=G.build('segment',{A,B:Bp}); if(!near(s.answer.values.nv,V.len(V.sub(Bp,A)),1e-6)) B('отрезок','н. в. '+s.answer.values.nv+' ≠ |AB|');
    const ep=all(s).filter(x=>x.k==='ep'&&x.t==='seg'&&x.c==='res')[0]; if(ep&&!near(Math.hypot(ep.b[0]-ep.a[0],ep.b[1]-ep.a[1]),V.len(V.sub(Bp,A)),1e-6)) B('отрезок','гипотенуза треугольника на эпюре ≠ |AB|');
    /* замена плоскостей и вращение — та же длина */
    const rp=G.build('replace',{A,B:Bp}); if(rp.answer.values.nv!=null&&!near(rp.answer.values.nv,V.len(V.sub(Bp,A)),1e-6)) B('замена','A₄B₄ ≠ |AB|');
    const ro=G.build('rotate',{A,B:Bp}); if(!near(ro.answer.values.nv,V.len(V.sub(Bp,A)),1e-6)) B('вращение','A″B₁″ ≠ |AB|');
    if(!near(ro.answer.values.B1[1],A[1],1e-9)) B('вращение','после поворота AB₁ не фронталь');
    /* следы: H на π₁, F на π₂, оба на прямой */
    const tr=G.build('traces',{A,B:Bp}), Hh=tr.answer.values.H, Ff=tr.answer.values.F;
    if(Hh&&(!near(Hh[2],0)||onLine(Hh,A,Bp)>1e-6)) B('следы','H не на π₁ или не на прямой'); if(Ff&&(!near(Ff[1],0)||onLine(Ff,A,Bp)>1e-6)) B('следы','F не на π₂ или не на прямой');
    if(G.planeKind(A,Bp,C).code==='none') continue;
    /* пересечение прямой с плоскостью: K на DE и в ABC; точки посредника 1, 2 — в ABC и на одной вертикальной плоскости с DE */
    const lp=G.build('linePlane',{A,B:Bp,C,D,E}), K=lp.answer.values.K;
    if(K){ if(onPlane(K,A,Bp,C)>1e-6) B('прямая ∩ плоскость','K не в плоскости'); if(onLine(K,D,E)>1e-6) B('прямая ∩ плоскость','K не на прямой');
      const p1=pt(lp,'1'), p2=pt(lp,'2'); if(p1&&p2){ if(onPlane(p1,A,Bp,C)>1e-6||onPlane(p2,A,Bp,C)>1e-6) B('прямая ∩ плоскость','точки посредника не в плоскости');
        if(onLine(K,p1,p2)>1e-4) B('прямая ∩ плоскость','K не на линии 12 (приём посредника не сходится с расчётом)'); } }
    /* перпендикуляр: основание в плоскости, DK ⟂ сторонам */
    const pr=G.build('perpendicular',{A,B:Bp,C,D}), Kf=pr.answer.values.K; if(Kf){ if(onPlane(Kf,A,Bp,C)>1e-6) B('перпендикуляр','основание не в плоскости');
      const dk=V.sub(Kf,D); if(V.len(dk)>1e-6&&(Math.abs(V.dot(dk,V.sub(Bp,A)))>1e-6*V.len(dk)*V.len(V.sub(Bp,A))||Math.abs(V.dot(dk,V.sub(C,A)))>1e-6*V.len(dk)*V.len(V.sub(C,A)))) B('перпендикуляр','DK не ⟂ плоскости');
      if(!near(pr.answer.values.dist,V.len(dk),1e-6)) B('перпендикуляр','расстояние ≠ |DK|'); }
    /* точка в плоскости: построенная K в плоскости */
    const pp=G.build('pointInPlane',{A,B:Bp,C,K:[D[0],D[1],null]}); const Kp=pt(pp,'K'); if(Kp&&onPlane(Kp,A,Bp,C)>1e-6) B('точка в плоскости','K не в плоскости');
    /* две плоскости: K₁, K₂ в обеих */
    const tp=G.build('twoPlanes',{A,B:Bp,C,D,E,F:P()}); if(tp.answer.values.K1){ const F2=all(tp).filter(x=>x.k==='pt'&&x.n==='F')[0].p;
      [tp.answer.values.K1,tp.answer.values.K2].forEach(k=>{ if(onPlane(k,A,Bp,C)>1e-6||onPlane(k,D,E,F2)>1e-6) B('две плоскости','точка линии пересечения не в обеих плоскостях'); }); }
    /* две прямые: «пересекаются» — общая точка на обеих */
    const tl=G.build('twoLines',{A,B:Bp,C,D}); if(tl.answer.values.kind==='cross'){ const k=pt(tl,'K'); if(onLine(k,A,Bp)>1e-6||onLine(k,C,D)>1e-6) B('две прямые','точка пересечения не на обеих'); } }
  /* пересекающиеся прямые по построению */
  { const A=[10,10,10], Bp=[70,40,50], M=V.lerp(A,Bp,0.4), C=[20,50,5], D=V.add(C,V.mul(V.sub(M,C),2)), tl=G.build('twoLines',{A,B:Bp,C,D}); if(tl.answer.values.kind!=='cross') B('две прямые','пересекающиеся прямые не узнаны: '+tl.answer.values.kind); }
  /* поверхности: точки на поверхности, сечения в плоскости и на поверхности, линия пересечения на обеих */
  const cone=(p,O,R0,H)=>{ const r=R0*(1-(p[2]-O[2])/H); return Math.abs(Math.hypot(p[0]-O[0],p[1]-O[1])-r); };
  for(let i=0;i<40;i++){ const x=R(-25,25), z=R(5,60);
    const sp=G.build('surfacePoint',{surf:'cone',K:[50+x,null,z]}); if(sp.answer.values.K&&cone(sp.answer.values.K,[50,45,0],38,80)>1e-6) B('точка на конусе','K не на конусе');
    const ss=G.build('surfacePoint',{surf:'sphere',K:[50+x*0.8,null,45+(z-35)*0.8]}); if(ss.answer.values.K&&Math.abs(V.len(V.sub(ss.answer.values.K,[50,45,45]))-35)>1e-6) B('точка на сфере','K не на сфере');
    const phi=R(0,85), sc=G.build('section',{surf:'cone',phi}), loop=all(sc).filter(o=>o.k==='crv'&&o.closed)[0];
    if(loop) loop.p.forEach(p=>{ if(cone(p,[50,45,0],38,80)>1e-6&&p[2]>1e-6) B('сечение конуса','точка не на конусе (φ='+phi+')'); if(Math.abs(p[2]-(32+Math.tan(phi*Math.PI/180)*(p[0]-50)))>1e-6) B('сечение конуса','точка не в плоскости'); });
    const k=sc.answer.values.kind, gam=Math.atan2(80,38)*180/Math.PI; if(phi>0&&phi<gam-0.1&&k!=='эллипс'||phi>gam+0.1&&k!=='гипербола') B('сечение конуса','тип кривой '+k+' при φ='+phi); }
  { const sf=G.build('surfaces',{}), loop=all(sf).filter(o=>o.k==='crv'&&o.closed)[0]; loop.p.forEach(p=>{ if(cone(p,[50,45,0],40,85)>1e-6||Math.abs(V.len(V.sub(p,[78,45,30]))-28)>1e-6) B('конус ∩ сфера','точка линии не на обеих поверхностях'); }); }
  /* прямая ∩ поверхность: K на поверхности и на прямой; развёртка цилиндра: в начале — на цилиндре, в конце — плоская, длина 2πR */
  for(let i=0;i<60;i++){ const A=[R(-10,110),R(-10,100),R(0,90)], Bq=[R(-10,110),R(-10,100),R(0,90)]; if(V.len(V.sub(Bq,A))<10) continue;
    [['cone',p=>cone(p,[50,45,0],38,80)],['sphere',p=>Math.abs(V.len(V.sub(p,[50,45,40]))-32)],['cylinder',p=>Math.abs(Math.hypot(p[0]-50,p[1]-45)-28)]].forEach(([s,err])=>{
      const r=G.build('lineSurface',{surf:s,A,B:Bq}); (r.answer.values.K||[]).forEach(k=>{ if(err(k)>1e-6||onLine(k,A,Bq)>1e-6) B('прямая ∩ '+s,'K не на поверхности или не на прямой'); }); }); }
  { const dv=G.build('development',{}), mw=dv.steps[0].add.find(o=>o.k==='mwire'), L0=mw.f(0), L1=mw.f(1), ring=L1[L1.length-1], ln=ring.slice(1).reduce((s,p,i)=>s+V.len(V.sub(p,ring[i])),0);
    if(L0.slice(0,24).some(l=>l.some(p=>Math.abs(Math.hypot(p[0]-50,p[1]-45)-22)>0.05))) B('развёртка','в начале образующие не на цилиндре');
    if(L1.some(l=>l.some(p=>Math.abs(p[1]-(45+22))>0.2))) B('развёртка','в конце поверхность не плоская');
    if(Math.abs(ln-2*Math.PI*22)>0.5) B('развёртка','длина развёрнутой окружности '+ln.toFixed(2)+' ≠ 2πR'); }
  /* эпюр: проекции точки — на одной линии связи; разбор координат из текста */
  const e=[12,34,56]; if(G.e1(e)[0]!==G.e2(e)[0]) B('эпюр','A′ и A″ не на одной линии связи');
  const pa=G.parse('построй A(20;30;40) и B(−10, 5, 60) под 40° конус'); if(String(pa.A)!=='20,30,40'||String(pa.B)!=='-10,5,60'||pa.phi!==40||pa.surf!=='cone') B('разбор данных',JSON.stringify(pa));
  return n; }

async function site(){ const golden=JSON.parse(fs.readFileSync(path.join(ROOT,'tests','mm-golden.json'),'utf8')).items, hold=JSON.parse(fs.readFileSync(path.join(ROOT,'tests','mm-holdout.json'),'utf8')).items;
  return withSite(async(page)=>{
    const g=await evaluate(page,golden), h=await evaluate(page,hold);
    if(g.acc<0.95) B('эталон','точность '+Math.round(g.acc*100)+' %: '+g.miss.slice(0,5).map(x=>'«'+x.q+'» → '+x.got).join('; '));
    if(h.acc<0.68) B('слепой набор','точность упала ниже первого замера: '+Math.round(h.acc*100)+' %');
    if(g.honest<1||h.honest<1) B('честность','вопрос не про курс получил ответ');
    /* наставник без модели на наборе tools/bench/mm/questions.json: поиск по смыслу подключён, тема@1 ≥ 80 %, ложная уверенность ≤ 5 %, ответы короче исходных */
    /* умный поиск за флагом (по умолчанию выкл.): без флага — прежний путь, с флагом — поиск по смыслу */
    if(await page.evaluate(()=>{ self.MM_SMART=false; MM._reset(); return !!MM.smart('что такое эпюр',{}); })) B('поиск по смыслу','флаг выключен, а поиск по смыслу работает');
    if(!(await page.evaluate(()=>{ self.MM_SMART=true; MM._reset(); return !!window.MMSMART&&!!MM.smart('что такое эпюр',{}); }))) B('поиск по смыслу','new/mm/smart.js не подключён — движок ответил бы прежним путём');
    { const BM=require(path.join(ROOT,'tools','bench','mm','run.js')), set=JSON.parse(fs.readFileSync(BM.SET,'utf8')).items, r=BM.score(set,await BM.measure(page,set,true)), b0=JSON.parse(fs.readFileSync(path.join(ROOT,'tools','bench','mm','before.json'),'utf8'));
      if(r.acc<80) B('замер наставника','тема@1 '+r.acc+' % < 80 %'); if(r.falseConf>5) B('замер наставника','ложная уверенность '+r.falseConf+' % > 5 %');
      if(r.lenAnsAvg>=b0.lenAnsAvg) B('замер наставника','ответы не короче исходных: '+r.lenAnsAvg+' зн. (было '+b0.lenAnsAvg+')'); }
    /* сцена: все построения, все шаги */
    const st=await page.evaluate(()=>GEO.CAT.map(c=>{ const ok=STAGE.open(c.id); if(!ok) return c.id+': не открылось'; const n=STAGE.state().n; for(let k=1;k<=n;k++) STAGE.go(k);
      const paths=document.querySelectorAll('.stg-ep svg path').length, cv=document.querySelector('.stg-3d canvas'); STAGE.close(); return paths<2?c.id+': пустой эпюр':!cv?c.id+': нет 3D':null; }).filter(Boolean));
    st.forEach(x=>B('сцена',x));
    /* главная → #/ai — окно Наставника во весь экран (06.12: один агент, new/rk3tutor.js): вопрос → ответ с числом → кнопка открывает сцену; «покажи … в 3д» — сцена сама */
    await page.goto(page.url().split('#')[0]+'#/ai'); await page.waitForSelector('.rk3t.on textarea',{timeout:20000}).catch(()=>{});
    if(!(await page.$('.rk3t.on textarea'))) B('чат','нет строки вопроса в #/ai'); else {
      await page.fill('.rk3t textarea','найди натуральную величину AB, A(10;40;10) B(70;10;50)'); await page.press('.rk3t textarea','Enter'); await page.waitForTimeout(1200);
      const card=await page.evaluate(()=>{ const m=[...document.querySelectorAll('.rk3t .lkm')].pop(); return m?m.textContent:''; }); if(!/Натуральная величина\s+\d/.test(card)) B('чат','нет ответа с числом: '+card.slice(0,120));
      const btn=await page.$('.rk3t .lkm:last-child [data-mm]'); if(!btn) B('чат','нет кнопки «Построить в 3D»'); else { await btn.click(); await page.waitForTimeout(800); const id=await page.evaluate(()=>STAGE.state()&&STAGE.state().id); if(id!=='segment') B('чат','кнопка не открыла сцену: '+id); await page.evaluate(()=>STAGE.close()); }
      await page.goto(page.url().split('#')[0]+'#/ai'); await page.waitForSelector('.rk3t.on textarea');
      await page.fill('.rk3t textarea','покажи пересечение прямой с плоскостью в 3д'); await page.press('.rk3t textarea','Enter'); await page.waitForTimeout(1800);
      const id2=await page.evaluate(()=>STAGE.state()&&STAGE.state().id); if(id2!=='linePlane') B('чат','«покажи … в 3д» не открыло сцену само: '+id2); try{ await page.evaluate(()=>STAGE.close()); }catch(e){} }
    page.errors.forEach(e=>B('ошибки JS',e));
    return {g,h}; }); }

(async()=>{ const n=geometry(); console.log('Мармелад · геометрия: '+n+' случайных наборов данных × 9 построений, поверхности — 40, прямая ∩ поверхность — 60 × 3 тела, развёртка');
  const {g,h}=await site(); console.log('Мармелад · эталон '+g.ok+'/'+g.n+', слепой набор '+h.ok+'/'+h.n+', вне курса честно — '+Math.round(Math.min(g.honest,h.honest)*100)+' %');
  try{ require('child_process').execFileSync(process.execPath,[path.join(ROOT,'tools','mm','build-kb.js'),'--check'],{stdio:'pipe'}); }catch(e){ B('база сервера',String(e.stderr||e.message)); }
  /* NachertBench: оценщик принимает ответы ядра (100 %), движок на тексте и ловушках — без уверенно неверных */
  { const cp=require('child_process'), run=m=>{ try{ return cp.execFileSync(process.execPath,[path.join(ROOT,'tools','nbench','run.js'),'--mode='+m,'--kind=text,trap','--limit=190','--out='+path.join(require('os').tmpdir(),'nb-'+m+'.json')],{encoding:'utf8',timeout:400000}); }catch(e){ return String(e.stdout||'')+String(e.message); } };
    const o=run('oracle'), e=run('engine'); if(!/oracle: верно 100 %/.test(o)) B('NachertBench','оценщик не принимает ответы ядра: '+o.split('\n')[0]);
    const w=/неверно ([\d.]+) %/.exec(e); if(!w||+w[1]>0) B('NachertBench','движок уверенно ошибается: '+e.split('\n')[0]); else console.log(e.split('\n')[0]); }
  if(bad.length){ bad.forEach(b=>console.log('✗ '+b.rule+': '+b.msg)); process.exit(1); } console.log('Мармелад: ошибок нет'); })().catch(e=>{ console.error(e); process.exit(1); });
