/* ═══ Помощник: набор приёмки — «покажи и объясни в 3D ровно то, о чём спросили» ═══
   Для каждой формулировки — ожидаемый тип объекта и действие в 3D. Точка вместо плоскости — провал (жалоба 02.12).
   Контексты страницы: главная (чертежа нет — построение ядра того же типа), разбор ДЗ 5 начерта (плоскость Σ, след, AB, K₁ K₂, конус),
   разбор ДЗ 4 (поверхности и линии их пересечения), разбор ДЗ 3 (несколько плоскостей — «Ты про эту плоскость?»),
   сцена построения «плоскость» (STAGE). Плюс два вопроса подряд (ответ на каждый свой) и вопросы не по курсу (честное «не знаю»).
   node tests/mm-accept.js [--v] */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'..');
const {withSite}=require(path.join(ROOT,'tools','mm','site.js'));
const V=process.argv.includes('--v');
/* [вопрос, ожидаемый тип, действие в 3D] — тип: plane | line | trace | surface | section | intersection | nv | point | none;
   действие: '3d' — есть показ в 3D (сцена, объект, модель) кнопкой или сразу; 'auto' — показывает сразу; 'ask' — «Ты про это?» кнопками с подсветкой; '-' — без 3D */
const HOME=[
  ['покажи плоскость','plane','auto'],
  ['покажи плоскость Σ в 3D','plane','auto'],
  ['почему плоскость проецирующая','plane','3d'],
  ['покажи след плоскости на π1','trace','auto'],
  ['покажи прямую AB','line','auto'],
  ['натуральная величина треугольника ABC в 3D','nv','auto'],
  ['покажи конус и сечение','section','auto'],
  ['где линия пересечения плоскостей','intersection','3d'],
  ['что за плоскость на этом шаге','plane','3d'],
  ['покажи пл-ть ABC в 3д','plane','auto'],
  ['покаж плоскасть','plane','auto'],
  ['плоскость сигма покажи в 3д','plane','auto'],
  ['натуралка треугольника','nv','3d'],
  ['покажи сечене цилиндра','section','auto'],
  ['следы плоскости покажи','trace','auto'],
  ['покажи отрезок AB в 3D','line','auto'],
  ['покажи конус','surface','auto'],
  ['построй плоскость A(10;20;30) B(40;50;10) C(70;10;40)','plane','auto'],
  ['покажи плоскость A(80;10;20) B(50;45;60) C(15;20;10) в 3D','plane','auto'],
  ['покажи точку A(20;30;40)','point','auto'],
  ['какая погода завтра','none','-'],
  ['курс доллара на сегодня','none','-'],
  ['кто выиграл чемпионат мира по футболу','none','-']];
const NG5=[
  ['покажи плоскость','plane','auto'],
  ['что за плоскость на этом шаге','plane','3d'],
  ['покажи плоскость Σ в 3D','plane','auto'],
  ['почему плоскость проецирующая','plane','3d'],
  ['покажи след плоскости на π1','trace','auto'],
  ['где линия пересечения','intersection','3d'],
  ['покажи прямую AB','line','auto'],
  ['чо за пл-ть тут','plane','3d'],
  ['а где тут сигма','plane','3d'],
  ['покажи поверхность','surface','auto'],
  ['что за плоскость на шаге 2','plane','3d'],
  ['покажи вот эту плоскость в 3д','plane','auto'],
  ['где точки пересечения прямой с конусом','intersection','3d'],
  ['покажи прямую АВ','line','auto']];
const NG4=[
  ['где линия пересечения','intersection','3d'],
  ['какие тут линии пересечения','intersection','ask'],
  ['покажи линию пересечения полутора и конуса','intersection','auto'],
  ['покажи поверхности','surface','auto']];
const NG3=[
  ['покажи плоскость','plane','ask'],
  ['покажи плоскость ABC в 3D','plane','auto'],
  ['что за плоскость SAB','plane','3d']];
const STG=[
  ['что за плоскость','plane','3d'],
  ['покажи след плоскости на π2','trace','auto'],
  ['почему плоскость не проецирующая','plane','3d']];
const GEO_T={plane:'plane',nvTriangle:'nv',linePlane:'intersection',twoPlanes:'intersection',lineSurface:'intersection',surfaces:'intersection',segment:'line',traces:'trace',section:'section',surfacePoint:'surface',point:'point',pointInPlane:'point',perpendicular:'line',twoLines:'line',replace:'line',rotate:'line',development:'surface'};
(async()=>{ const res=[];
  await withSite(async(page,base)=>{
    const run=async(ctx,L)=>{ const r=await page.evaluate(L=>L.map(([q,exp,act])=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){}
        let a=null; try{ a=MM.ask(q); }catch(e){ return {q,exp,act,err:e.message}; }
        const P=window.MMS?MMS.page():{objects:[]}, byId={}; (P.objects||[]).forEach(o=>{ byId[o.id]=o; });
        const ty=x=>!x?null:x.type==='line'&&(x.kind==='section'||x.kind==='intersection')?x.kind:x.type;
        let got='none', how='-';
        if(a){ const u=String(a.unit||'');
          if(/^scene:grp:/.test(u)) got='intersection'; else if(/^scene:/.test(u)) got=ty(byId[u.slice(6)]);
          else if(a.via==='suggest'&&a.cands) got=a.cands.map(id=>ty(byId[id])).filter(Boolean)[0]||a.objType||'?';
          else if(/^geo:/.test(u)) got=({plane:'plane'})[u.slice(4)]||null;
          if(got==='none'||got==null){ const g=/^geo:(\w+)/.exec(u)||/^stage:(\w+)/.exec(u); got=g?(window.__GT[g[1]]||g[1]):a.objType||(a.via==='none'?'none':(a.unit||a.via)); }
          if(a.objType&&/^geo:/.test(u)&&a.objType!==got) got=a.objType;
          const acts=(a.actions||[]).concat(a.alts||[]), t3=x=>x&&x.do&&/^(scene|stage|model)$/.test(x.do.t);
          how=a.via==='suggest'&&acts.some(x=>x.hover)?'ask':a.auto&&/^(scene|stage|model)$/.test(a.auto.t)?'auto':acts.some(t3)?'3d':'-'; }
        return {q,exp,act,got,how,via:a&&a.via,t:a&&a.t}; }),L); r.forEach(x=>res.push(Object.assign({ctx},x))); };
    await page.evaluate(m=>{ window.__GT=m; },GEO_T);
    await run('главная',HOME);
    const openDz=async(h,k)=>{ await page.evaluate(()=>{ try{ TASK3D.close(); STAGE.close(); }catch(e){} }); await page.goto(base+'/new/'+h); await page.waitForSelector('.pl-paper'); await page.waitForTimeout(400); await page.evaluate(m=>{ window.__GT=m; },GEO_T);
      await page.evaluate(k=>{ const p=[...document.querySelectorAll('.pl-paper')].find(x=>x.__lk); MMS.use(p.__lk); if(k) p.__lk.goGlobal(null,k); },k); };
    await openDz('#/ng5/4',2); await run('ДЗ 5, шаг 2',NG5);
    await openDz('#/ng4/2',7); await run('ДЗ 4, шаг 7',NG4);
    await openDz('#/ng3/2',0); await run('ДЗ 3',NG3);
    await page.goto(base+'/new/#/'); await page.waitForTimeout(300); await page.evaluate(m=>{ window.__GT=m; STAGE.open('plane',{}); STAGE.go(6); },GEO_T); await run('сцена «плоскость»',STG);
    /* «Ты про эту плоскость?» — наведение на кандидата подсвечивает его в 3D */
    await openDz('#/ng3/2',0);
    const hov=await page.evaluate(()=>{ const p=[...document.querySelectorAll('.pl-paper')].find(x=>x.__lk); p.__lk.open3d(null); return new Promise(r=>setTimeout(()=>{ const a=MM.ask('покажи плоскость'), box=document.createElement('div'); document.body.appendChild(box); box.innerHTML=MM.html(a); MM.bind(box,a,()=>{});
      const b=box.querySelector('[data-hover]'); if(!b) return r({ok:false,why:'нет кнопок-кандидатов'}); b.dispatchEvent(new Event('mouseenter')); setTimeout(()=>{ const st=TASK3D.state(); box.remove(); r({ok:st.hl.includes(b.dataset.hover),hl:st.hl,want:b.dataset.hover}); },120); },700)); });
    res.push({ctx:'ДЗ 3, 3D',q:'наведение на кандидата «Ты про эту плоскость?»',exp:'plane',act:'ask',got:hov.ok?'plane':'нет: '+JSON.stringify(hov),how:'ask'});
    /* показ: объект действительно подсвечен в 3D (плоскость Σ, взгляд вдоль неё) */
    await openDz('#/ng5/4',2);
    const shown=await page.evaluate(()=>new Promise(r=>{ const a=MM.ask('почему плоскость Σ проецирующая'); const act=(a.actions||[]).find(x=>x.do&&x.do.t==='scene'&&x.do.edge); if(!act) return r({ok:false,why:'нет «посмотреть вдоль»',a:a&&a.t}); MM.run(act.do);
      setTimeout(()=>{ const st=TASK3D.state(); r({ok:st.open&&/edge:pl:Σ/.test(st.view)&&st.hl.includes('pl:Σ'),st:{open:st.open,view:st.view,hl:st.hl}}); },2000); }));
    res.push({ctx:'ДЗ 5, 3D',q:'почему плоскость Σ проецирующая → «посмотреть вдоль»',exp:'plane',act:'3d',got:shown.ok?'plane':'нет: '+JSON.stringify(shown),how:'3d'});
    /* два вопроса подряд — под каждым свой ответ (локальный каскад через модель диалога) */
    let two=await page.evaluate(()=>{ const out=[]; const d=MMD.create({noAuto:true,render:t=>{ if(t.state==='done') out.push([t.q,t.a&&t.a.t,t.a&&t.a.unit]); }});
      d.ask('покажи прямую AB'); d.ask('покажи плоскость Σ'); d.ask('а почему?'); const last=d.ask('какая погода завтра'); const st=last.state; d.abort(); return {out,st}; });
    /* «погода» — вне курса: с 03.12 старшая модель включена по умолчанию (mm/dialog.js consent()), поэтому вопрос уходит в MM.deep
       асинхронно и в синхронном срезе остаётся ходом «думаю» (а не готовым ответом). Устаревшим был прежний ожидаемый результат
       «4 готовых ответа сразу». Проверяем главное: «погода» не получает ответ про AB/Σ (контекст не «залипает») и не смешивается с прошлым. */
    const ans=two.out, okTwo=ans.length>=3&&/AB/.test(ans[0][1])&&/Σ/.test(ans[1][1])&&/Σ/.test(ans[2][1]+ans[2][2])&&(ans.length===3?/^(thinking|streaming)$/.test(two.st):!/Σ|AB/.test(String(ans[3][1])));
    two=ans;
    res.push({ctx:'диалог',q:'4 вопроса подряд: AB → Σ → «а почему?» → погода',exp:'—',act:'—',got:okTwo?'—':'нет: '+JSON.stringify(two),how:'—'});
    if(page.errors.length) res.push({ctx:'JS',q:'ошибки страницы',exp:'0',act:'-',got:page.errors.join(' | ').slice(0,300),how:'-'});
  });
  let pass=0; res.forEach(x=>{ const typeOk=x.got===x.exp, actOk=x.act==='—'||x.how===x.act||(x.act==='3d'&&(x.how==='auto'||x.how==='ask'))||(x.act==='auto'&&x.how==='ask'&&x.exp!=='none');
    const point=x.exp!=='point'&&x.exp!=='none'&&x.got==='point'; x.ok=typeOk&&actOk&&!point; if(x.ok) pass++;
    if(!x.ok||V) console.log((x.ok?'✓':'✗')+' ['+x.ctx+'] «'+x.q+'» → '+x.got+' / '+x.how+(x.ok?'':'  (ждали '+x.exp+' / '+x.act+')')+(V&&x.t?' — '+x.t:'')); });
  console.log('Помощник · приёмка: '+pass+' из '+res.length);
  process.exit(pass===res.length?0:1); })().catch(e=>{ console.error(e); process.exit(1); });
