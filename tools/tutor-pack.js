/* Наставник: пакеты знаний ДЗ (server/lib/tutor/<дз>.json) — из того же кода, что рисует решение на сайте.
   ИГ №4 (ig4.json): для каждого из 30 вариантов — IG4S.tutor(n): шаги и точки с координатами из 3D-модели; плюс методика ДЗ.
   ИГ №3, №5, №6 (ig3, ig5, ig6.json): шаги плеера IGUI.tutor — элементы детали по порядку, точки пронумерованы как на чертеже шагов.
   Начерт №1–5 (ng1…ng5.json): для каждого варианта — решение решателя DZR.solve: шаги плеера с лесенкой «намёк → почему →
   шаг → числа → проверь себя» (подзадачи а), б)… — подряд), точки с координатами из «Чисел», ответ; методика типа варианта.
   Тетради (wb-ng.json — начерт, задачи 68–89; wb-ig.json — ИГ, задания с 7-го): шаги плеера задачи — идея («почему так»), шаг, точки
   шага по подписям чертежа; «проверь себя» — по точкам шага (в тетради своего «проверь себя» нет). У ИГ идея и «проверь себя» шага —
   правило вида шага (IG_STEP: дано, ось, элемент, разрезы, лист) — одно на ДЗ №3, №5, №6 и тетрадь.
   node tools/tutor-pack.js [ig4 ng2 …]          — собрать и записать (по умолчанию все; ≈ 1–2 мин, браузер Playwright)
   node tools/tutor-pack.js --check [ig4 ng2 …]  — только сравнить с файлами: код выхода 1, если решение на сайте поменялось, а пакет нет
   Тот же снимок делает tests/tutor.js (выборочно), поэтому забытая пересборка видна в проверке сайта. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), outOf=dz=>path.join(ROOT,'server','lib','tutor',dz+'.json'), OUT=outOf('ig4');
const ALL=['ig4','ng1','ng2','ng3','ng4','ng5','ig3','ig5','ig6','wb-ng','wb-ig'];
/* ИГ: идея и «проверь себя» по виду шага (id шага плеера IGUI: given, axis, topk-…, feat-…, cutF, cutL, aa, sheet) */
const IG_STEP={
  given:{idea:'Сначала прочитай деталь: какое тело, где сквозное отверстие K и как оно идёт. Главный вид — основной: по нему достраиваем вид сверху и строим вид слева.',
    check:'Назови тело и форму отверстия K; покажи на главном виде, где K входит в тело и где выходит.'},
  axis:{idea:'Вид слева строим от его оси симметрии: глубины откладываем от неё так же, как на виде сверху от его оси; высоты — общие с главным видом, их переносим горизонтальными линиями связи.',
    check:'Вид слева на одной высоте с главным видом, его ширина равна глубине вида сверху.'},
  topk:{idea:'Отверстие на виде сверху достраиваем по главному виду: ширины переносим вертикальными линиями связи, глубины точек — по поверхности тела, на которой они лежат.',
    check:'Каждая точка отверстия на виде сверху — на одной вертикальной линии связи со своей проекцией на главном виде.'},
  feat:{idea:'Каждую точку выреза находим на поверхности тела: на ребре — линией связи до проекции ребра; на проецирующей грани — по её вырожденной проекции; на поверхности вращения — через параллель (окружность на высоте точки).',
    check:'Точка на виде слева: высота — как на главном виде, расстояние от оси — как глубина на виде сверху.'},
  cutF:{idea:'Фронтальный разрез: мысленно убираем переднюю часть детали — внутренний контур отверстия становится видимым, фигуру сечения штрихуем. Симметричную деталь режем наполовину: половина вида и половина разреза по оси.',
    check:'Штриховка только там, где секущая плоскость прошла по материалу; граница вида и разреза — по оси симметрии.'},
  cutL:{idea:'Профильный разрез на виде слева: секущая плоскость через ось детали, левую часть мысленно убираем; линии отверстия становятся видимыми, сечение штрихуем.',
    check:'Штриховка того же наклона и шага, что на других разрезах этой детали; отверстие внутри — без штриховки.'},
  aa:{idea:'Разрез А–А — горизонтальный: секущая плоскость на уровне отверстия, на главном виде её показывают разомкнутой линией со стрелками и буквами, сам разрез ставят на место вида сверху.',
    check:'Буквы А–А есть и у линии сечения, и над разрезом; разрез в проекционной связи с главным видом.'},
  top:{idea:'Вид сверху ставим под главным видом в проекционной связи: ширины переносим вертикальными линиями связи, глубины берём из формы тела (у шара и цилиндра контур сверху — окружность того же диаметра).',
    check:'Вид сверху точно под главным видом, ширины совпадают по вертикальным линиям связи; невидимый контур — штриховой линией.'},
  sheet:{idea:'Оформление по ГОСТ: видимый контур — сплошной основной линией, оси — штрихпунктирной, штриховка под 45°, размеры и основная надпись.',
    check:'Все разрезы обозначены или стоят по правилам без обозначения, штриховка одинаковая на всех разрезах, размерные линии не ближе 10 мм к контуру.'}};

/* снимок в браузере: страница сайта уже открыта, DZR и IG4S загружены */
function snapshot(list){ /* выполняется в браузере */
  const txt=h=>String(h==null?'':h).replace(/<li>/g,'\n• ').replace(/<br\s*\/?>/g,'\n').replace(/<\/p>\s*<p>/g,'\n').replace(/<[^>]+>/g,'')
    .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/[ \t]+\n/g,'\n').trim();
  const D=DZR.get('ig4'), M=D.method, T=M.types&&M.types.all||{};
  const method={essence:txt(M.essence),idea:txt(M.idea),plan:(T.plan||[]).map(p=>({t:txt(p.t),d:txt(p.d),why:txt(p.why)})),answer:txt(T.answer),
    check:(T.check||[]).map(txt),mistakes:(M.mistakes||[]).map(txt),defense:(M.defense||[]).map(q=>({q:txt(q.q),a:txt(q.a)})),sheet:(M.sheet||[]).map(txt)};
  const variants={};
  list.forEach(n=>{ const m=D.part(n); if(!m) return; const t=IG4S.tutor(m);
    variants[n]={title:t.title,note:txt(m.note||''),steps:t.steps.map(s=>({k:s.k,id:s.id,title:s.title,short:s.short,more:s.more,
      points:s.points.map(p=>({n:p.n,x:p.x,y:p.y,z:p.z,how:p.how}))}))}; });
  return {dz:'ig4',title:D.title,label:D.label,text:txt(D.text),method,variants}; }

/* снимок ДЗ по начерту (выполняется в браузере): решение каждого варианта — DZR.solve(dz, n) */
function snapshotNg(a){ const dz=a.dz, list=a.list;
  const txt=h=>String(h==null?'':h).replace(/<li>/g,'\n• ').replace(/<br\s*\/?>/g,'\n').replace(/<\/p>\s*<p>/g,'\n').replace(/<\/(?:div|tr)>/g,'\n').replace(/<\/t[dh]>/g,' ')
    .replace(/<sub>([^<]*)<\/sub>/g,(m,a)=>a.replace(/\d/g,d=>'₀₁₂₃₄₅₆₇₈₉'[d])).replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{2,}/g,'\n').trim();
  /* таблица данных: «B(115; 100; 125), C(…)» */
  const table=h=>{ const rows=[...String(h||'').matchAll(/<tr>(.*?)<\/tr>/g)].map(m=>[...m[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map(c=>txt(c[1])));
    if(rows.length<2) return txt(h); const head=rows[0].slice(1); return rows.slice(1).map(r=>r[0]+'('+r.slice(1).map(v=>String(v).replace('.',',')).join('; ')+')'+(head.join('')==='xyz'?'':' ['+head.join(', ')+']')).join(', '); };
  /* лесенка шага из вёрстки плеера: l1 намёк, l2 почему так, l3 шаг, l4 числа, l5 проверь себя */
  const ladder=s=>{ const L={}; for(const m of String(s.tbl||'').matchAll(/<details class="hw-l (l\d)[^>]*><summary>[^<]*<\/summary>([\s\S]*?)<\/details>/g)) L[m[1]]=txt(m[2]);
    if(!L.l3) L.l3=txt(s.d||s.tbl); if(!L.l2&&s.why) L.l2=txt(s.why); return L; };
  const SUB='₀₁₂₃₄₅₆₇₈₉', norm=l=>String(l).replace(/<sub>([^<]*)<\/sub>/g,(m,a)=>a.replace(/\d/g,d=>SUB[d])).replace(/<[^>]+>/g,'').replace(/[″′‴'"]+/g,'').trim();
  /* точки шага: подписи точек (A″, 1′, A₁ ≡ N…) без штрихов — имена; номера-цифры — числа (их проверяет сверщик) */
  const ptName=/^(?:\d{1,3}|[A-ZА-Я][₀-₉]*|[A-ZА-Я]?\d{1,2}[₀-₉]*)$/;
  const pointsOf=(s,coords)=>{ const seen=new Set(), out=[];
    (s.add||[]).forEach(it=>{ if(it.t!=='pt'||!it.l) return; String(it.l).split(/\s*[≡=]\s*/).forEach(l=>{ const n=norm(l); if(!n||!ptName.test(n)||seen.has(n)) return; seen.add(n);
      const c=coords[n]; out.push(Object.assign({n:/^\d+$/.test(n)?+n:n},c?{x:c[0],y:c[1],z:c[2]}:{})); }); });
    return out; };
  /* второй проход: шаг без точек, а в тексте шага названы точки, построенные на других шагах (S, T₁, 3) — это его точки */
  const namesFromText=steps=>{ const known=new Map(); steps.forEach(s=>s.points.forEach(p=>{ if(!known.has(String(p.n))) known.set(String(p.n),p); }));
    steps.forEach(s=>{ if(s.points.length) return; const seen=new Set();
      for(const m of String(s.short||'').matchAll(/(?<![A-Za-zА-Яа-я₀-₉\d])([A-ZА-Я][₀-₉]*|\d{1,2})(?![a-zа-я\d])/g)){ const p=known.get(m[1])||(/^[A-Z][₀-₉]+$/.test(m[1])?{n:m[1]}:null);
        if(p&&!seen.has(m[1])){ seen.add(m[1]); s.points.push(p); } } }); };
  /* подписи линий и плоскостей шага (a″, h′, γ) — тоже факты чертежа */
  const labelsOf=s=>{ const out=new Set(); (s.add||[]).forEach(it=>{ if(it.t==='pt'||!it.l) return; const n=norm(it.l); if(n&&n.length<=4) out.add(n); }); return [...out]; };
  /* на шаге нет подписанных точек (только линии) — точки по подписям в тексте шага: «S′P′», «S T₁ T₂» с проекциями */
  const ptsOrText=(pts,t,coords)=>{ if(pts.length) return pts; const seen=new Set(), out=[];
    for(const m of String(t||'').matchAll(/(?<![A-Za-zА-Яа-я])([A-ZА-Я][₀-₉]*|\d{1,2})[″′‴]/g)){ const n=m[1]; if(seen.has(n)) continue; seen.add(n); const c=coords[n];
      out.push(Object.assign({n:/^\d+$/.test(n)?+n:n},c?{x:c[0],y:c[1],z:c[2]}:{})); }
    return out; };
  /* тетрадь начерта: шаги плеера задачи (t, d, why, add) — своей лесенки нет; «проверь себя» — найти точки шага на линиях связи */
  if(a.wb){ const variants={}, W=WB3.tasks.filter(t=>typeof t.n==='number'&&t.n>=68&&t.n<=89);
    W.forEach(t=>{ const parts=t.parts&&t.parts.length?t.parts:[{l:'',q:'',steps:t.steps||[],ans:t.ans}], steps=[]; let k=0;
      parts.forEach((p,pi)=>(p.steps||[]).forEach((s,si)=>{ k++; const pts=pointsOf(s,{}), names=pts.map(x=>String(x.n));
        const lbl=labelsOf(s);
        steps.push({k,id:'p'+(pi+1)+'s'+(si+1),part:p.l?txt(p.l):undefined,title:txt(s.t),idea:txt(s.why||''),short:txt(s.d||''),labels:lbl.length?lbl:undefined,
          more:names.length?'Точки шага: '+names.join(', ')+'.\nПроверь себя: найди на чертеже '+names.slice(0,6).join(', ')+' и скажи, из какого правила получилась каждая (оно — в «почему так»).':'Проверь себя: что нового появилось на чертеже на этом шаге и из какого правила оно следует?',
          points:pts}); }));
      namesFromText(steps);
      variants[t.n]={title:'Задача №'+t.n+(t.sec?' · '+txt(t.sec):''),type:null,task:txt(t.q),parts:parts.length>1?parts.map((p,pi)=>({l:txt(p.l),q:txt(p.q),answer:txt(p.ans),from:steps.findIndex(s=>s.id==='p'+(pi+1)+'s1')+1})):undefined,
        answer:txt(t.ans||parts.map(p=>p.ans&&(txt(p.l)+': '+txt(p.ans))).filter(Boolean).join('\n')),steps}; });
    return {dz,kind:'ng',course:'ng',title:'Рабочая тетрадь по начертательной геометрии',label:'Тетрадь начерта',text:'',
      method:{essence:'Задачи рабочей тетради: каждую решаем по шагам плеера.',idea:'Каждый шаг опирается на одно правило — оно в «почему так» шага.',mistakes:[],defense:[],sheet:[],types:{}},variants}; }
  const D=DZR.get(dz), M=D.method;
  const plan=T=>(T&&T.plan||[]).map(p=>typeof p==='string'?{t:txt(p),d:'',why:''}:{t:txt(p.t),d:txt(p.d),why:txt(p.why)});
  const types={}; Object.keys(M.types||{}).forEach(code=>{ const T=M.types[code]; types[code]={idea:txt(T.idea),plan:plan(T),answer:txt(T.answer),check:(T.check||[]).map(txt),
    mistakes:(T.mistakes||[]).map(txt),defense:(T.defense||[]).map(q=>({q:txt(q.q),a:txt(q.a)}))}; });
  const method={essence:txt(M.essence),idea:txt(M.idea),mistakes:(M.mistakes||[]).map(txt),defense:(M.defense||[]).map(q=>({q:txt(q.q),a:txt(q.a)})),sheet:(M.sheet||[]).map(txt),types};
  const variants={};
  list.forEach(n=>{ let r; try{ r=DZR.solve(dz,n); }catch(e){ return; } if(!r||!r.task) return; const t=r.task, ty=DZR.typeOf(dz,n)||{};
    const parts=t.parts&&t.parts.length?t.parts:[{l:'',q:'',steps:t.steps||[],ans:t.ans}], steps=[]; let k=0;
    parts.forEach((p,pi)=>(p.steps||[]).forEach((s,si)=>{ const L=ladder(s), coords={};
      for(const m of (L.l4||'').matchAll(/([A-ZА-Я][₀-₉]*|\d{1,2})\s*\(\s*([−-]?\d+(?:,\d+)?)\s*;\s*([−-]?\d+(?:,\d+)?)\s*;\s*([−-]?\d+(?:,\d+)?)\s*\)/g))
        coords[m[1]]=[m[2],m[3],m[4]].map(v=>+v.replace('−','-').replace(',','.'));
      k++; steps.push({k,id:'p'+(pi+1)+'s'+(si+1),part:p.l?txt(p.l):undefined,title:txt(s.t),idea:[L.l1,L.l2].filter(Boolean).join('\n'),short:L.l3||'',more:[L.l4,L.l5&&('Проверь себя: '+L.l5)].filter(Boolean).join('\n'),
        points:ptsOrText(pointsOf(s,coords),L.l3,coords)}); }));
    namesFromText(steps);
    /* размеры поверхности под таблицей данных (<p class="hw-dim">: «Конус: основание ⌀100 на z = 10, ось: x = 90, y = 60…») — часть условия */
    const dims=[...String(t.data||'').matchAll(/<p class="hw-dim">([\s\S]*?)<\/p>/g)].map(m=>txt(m[1])).join(' ');
    variants[n]={title:ty.name||D.title,type:ty.code||null,task:txt(t.q)+(t.data?'\nДанные: '+table(t.data):'')+(dims?'\n'+dims:''),
      parts:parts.length>1?parts.map((p,pi)=>({l:txt(p.l),q:txt(p.q),answer:txt(p.ans),from:steps.findIndex(s=>s.id==='p'+(pi+1)+'s1')+1})):undefined,
      answer:txt(t.ans||parts.map(p=>p.ans&&(txt(p.l)+': '+txt(p.ans))).filter(Boolean).join('\n')),steps}; });
  return {dz,kind:'ng',course:'ng',title:D.title,label:D.label,text:'',method,variants}; }

/* снимок ИГ №3, №5, №6 (выполняется в браузере): шаги плеера IGUI (тот же список, что видит студент), точки — как на чертеже шагов */
function snapshotIg(a){ const dz=a.dz, list=a.list;
  const txt=h=>String(h==null?'':h).replace(/<li>/g,'\n• ').replace(/<br\s*\/?>/g,'\n').replace(/<\/p>\s*<p>/g,'\n').replace(/<[^>]+>/g,'')
    .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/[ \t]+\n/g,'\n').trim();
  const D=DZR.get(dz), M=D.method, T=M.types&&M.types.all||{};
  const method={essence:txt(M.essence),idea:txt(M.idea),plan:(T.plan||[]).map(p=>({t:txt(p.t),d:txt(p.d),why:txt(p.why)})),answer:txt(T.answer),
    check:(T.check||[]).map(txt),mistakes:(M.mistakes||[]).map(txt),defense:(M.defense||[]).map(q=>({q:txt(q.q),a:txt(q.a)})),sheet:(M.sheet||[]).map(txt)};
  const variants={};
  const R=a.rules||{}, rule=id=>R[String(id).replace(/[-\d]+$/,'')]||{};
  const stepsOf=(m,why)=>IGUI.tutor(m,0).map(s=>{ const r=rule(s.id);
    return {k:s.k,id:s.id,title:s.title,idea:s.id==='given'&&why?txt(why)+'\n'+(r.idea||''):(r.idea||''),short:s.short,more:r.check?'Проверь себя: '+r.check:'',points:s.points}; });
  list.forEach(n=>{ const m=D.part(n); if(!m) return;
    variants[n]={title:txt(m.title||''),note:txt(m.note||''),steps:stepsOf(m)}; });
  return {dz,kind:'ig',course:'ig',title:D.title,label:D.label,text:txt(D.text),method,variants}; }
/* тетрадь ИГ (выполняется в браузере): задания с 7-го, шаги — тот же IGUI.tutor, идея задания — «Как получается ответ» (why) */
function snapshotWbIg(a){ const txt=h=>String(h==null?'':h).replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/[ \t]+\n/g,'\n').trim();
  const R=a.rules||{}, rule=id=>R[String(id).replace(/[-\d]+$/,'')]||{}, variants={};
  IG_WB.filter(t=>t.n>=7).forEach(t=>{ variants[t.n]={title:'Задание '+t.n+'. '+txt(t.title),task:txt(t.q),note:txt(t.why),
    steps:IGUI.tutor(t,0).map(s=>{ const r=rule(s.id); return {k:s.k,id:s.id,title:s.title,idea:s.id==='given'?txt(t.why)+'\n'+(r.idea||''):(r.idea||''),short:s.short,more:r.check?'Проверь себя: '+r.check:'',points:s.points}; })}; });
  return {dz:'wb-ig',kind:'ig',course:'ig',title:'Рабочая тетрадь по инженерной графике, раздел 5',label:'Тетрадь ИГ',text:'',
    method:{essence:'Тела со сквозными отверстиями: достроить вид сверху, построить вид слева, выполнить разрезы.',idea:IG_STEP_IDEA,plan:[],answer:'Три вида с разрезами: главный, сверху, слева.',check:[],mistakes:[],defense:[],sheet:[]},variants}; }
const IG_STEP_IDEA='Точки отверстия находим на поверхности тела и переносим линиями связи: высоты — с главного вида, глубины — с вида сверху на вид слева от оси.';

function serve(){ return new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'Content-Type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(s)); }); }

/* пакет без даты и прочего шума: одинаковый код — одинаковый файл */
const stringify=o=>JSON.stringify(o,null,0).replace(/\},\{"k"/g,'},\n{"k"').replace(/\},"(\d+)":\{/g,'},\n"$1":{')+'\n';

async function build(page,list){ return page.evaluate(snapshot,list); }
/* любой ДЗ: ig4 — снимок IG4S, начерт — снимок решателя */
async function buildDz(page,dz,list){ if(dz==='wb-ng') return page.evaluate(snapshotNg,{dz,list:[],wb:true});
  if(dz==='wb-ig') return page.evaluate(new Function('a','const IG_STEP_IDEA='+JSON.stringify(IG_STEP_IDEA)+';return ('+snapshotWbIg+')(a);'),{rules:IG_STEP});
  return dz==='ig4'?build(page,list):/^ig/.test(dz)?page.evaluate(snapshotIg,{dz,list,rules:IG_STEP}):page.evaluate(snapshotNg,{dz,list}); }
module.exports={snapshot,snapshotNg,snapshotIg,snapshotWbIg,build,buildDz,OUT,outOf,ALL,stringify,IG_STEP};

if(require.main===module)(async()=>{
  let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
  const check=process.argv.includes('--check'), want=process.argv.slice(2).filter(a=>!a.startsWith('--')), list=want.length?want:ALL;
  const bad=list.filter(d=>!ALL.includes(d)); if(bad.length){ console.error('✖ нет такого ДЗ: '+bad.join(', ')+' (есть: '+ALL.join(', ')+')'); process.exit(1); }
  const srv=await serve();
  const browser=await chromium.launch({executablePath:fs.existsSync('/opt/pw-browsers/chromium')?'/opt/pw-browsers/chromium':undefined}).catch(()=>chromium.launch());
  const page=await browser.newPage(), errs=[]; page.on('pageerror',e=>errs.push(e.message));
  await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); }catch(e){} }); await page.goto('http://127.0.0.1:'+srv.address().port+'/new/#/ig/dz/4/1'); await page.waitForFunction(()=>window.IG4S&&window.IGUI&&IGUI.tutor&&window.DZR&&DZR.get('ig4')&&DZR.get('ng1')&&window.IG_WB,null,{timeout:30000});
  let fail=0;
  for(const dz of list){ const pack=await buildDz(page,dz,Array.from({length:30},(_,i)=>i+1)), n=Object.keys(pack.variants).length, OUTF=outOf(dz);
    const want=await page.evaluate(dz=>{ if(dz==='wb-ng') return WB3.tasks.filter(t=>t.n>=68&&t.n<=89).length; if(dz==='wb-ig') return IG_WB.filter(t=>t.n>=7).length;
      const D=DZR.get(dz); return D.part?Array.from({length:30},(_,i)=>i+1).filter(n=>D.part(n)).length:30; },dz);   /* ИГ №5: моделей 27 из 30 */
    if(n!==want||errs.length){ console.error('✖ '+dz+': собрано вариантов '+n+' из '+want+(errs.length?'; ошибки JS: '+errs.join(' / '):'')); fail=1; continue; }
    const out=stringify(pack);
    if(check){ const cur=fs.existsSync(OUTF)?fs.readFileSync(OUTF,'utf8'):'';
      if(cur===out) console.log(dz+': пакет наставника совпадает с решением на сайте.');
      else { console.error('✖ '+dz+': пакет наставника устарел — решение на сайте поменялось. Пересоберите: node tools/tutor-pack.js '+dz); fail=1; } continue; }
    fs.mkdirSync(path.dirname(OUTF),{recursive:true}); fs.writeFileSync(OUTF,out);
    console.log('Записан '+path.relative(ROOT,OUTF)+': '+n+' вариантов, '+Math.round(out.length/1024)+' КБ'); }
  await browser.close(); srv.close(); process.exit(fail);
})().catch(e=>{ console.error(e); process.exit(1); });
