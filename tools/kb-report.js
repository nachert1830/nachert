/* Ядро знаний: отчёт полноты по охвату семестра (начерт ДЗ №4–5, ИГ ДЗ №5–6, тетрадь начерта 68–89, тетрадь ИГ с 7-го).
   Читает пакеты наставника server/lib/tutor/<пакет>.json и словарь GLOSS из new/index.html (без браузера).
   Таблица: задание · вариантов · шагов · без идеи · без чисел/точек · без «проверь себя» · терминов без статьи.
   «Без чисел/точек» не считает шаги, где чисел нет по смыслу (дано, ось, разрезы, обводка, готовый лист) — их список ниже, NUMLESS.
   Термины — словарь предмета TERMS (что встречается в шагах); статья есть, если хоть одна статья GLOSS узнаёт термин.
   node tools/kb-report.js            — таблица и список дыр
   node tools/kb-report.js --json     — то же в JSON (для отчёта)
   node tools/kb-report.js --strict   — код выхода 1, если по охвату не нули */
'use strict';
const fs=require('fs'), path=require('path'), vm=require('vm');
const ROOT=path.join(__dirname,'..'), PK=d=>path.join(ROOT,'server','lib','tutor',d+'.json');
const SCOPE=[['ng4','Начерт ДЗ №4'],['ng5','Начерт ДЗ №5'],['ig5','ИГ ДЗ №5'],['ig6','ИГ ДЗ №6'],['wb-ng','Тетрадь начерта 68–89'],['wb-ig','Тетрадь ИГ 7+']];
/* шаги без чисел по смыслу */
const NUMLESS=/^(Дано|Готовый лист|Обводка|Ось симметрии|Фронтальный разрез|Профильный разрез|Разрез А–А|Видимость|Ответ|Анализ)/;
/* термины предмета: [как называем, где ищем в тексте шага] */
const TERMS=[
  ['Эпюр','эпюр'],['Линия связи','лини\\S* связи'],['Ось проекций','ос\\S* проекций'],['След плоскости','(^|[^а-яё])след(?!у|ов|ст|ует)'],
  ['Натуральная величина','натуральн\\S* величин'],['Конкурирующие точки','конкурир'],['Видимость','видимост'],['Горизонталь','горизонтал(?!ьн)'],['Фронталь','фронтал(?!ьн)'],
  ['Посредник','посредник'],['Вспомогательная секущая плоскость','вспомогательн\\S* (секущ\\S* )?плоскост'],['Сфера-посредник','сфер\\S*[- ]посредник|концентрическ\\S* сфер|эксцентрическ\\S* сфер'],
  ['Опорные точки','опорн\\S* точ'],['Очерк','очерк'],['Образующая','образующ'],['Параллель','(^|[^а-яё])параллел[ьия](?![нь])'],['Меридиан','меридиан'],
  ['Замена плоскостей проекций','замен\\S* плоскост'],['Вращение','вращени'],['Проецирующая плоскость','проецирующ'],['Плоскость уровня','плоскост\\S* уровня'],
  ['Линия пересечения поверхностей','лини\\S* пересечени'],['Точки входа и выхода','точк\\S* (входа|выхода)|вход\\S* и выход'],['Касательная плоскость','касательн\\S* плоскост'],['Нормаль','нормал'],
  ['Развёртка','развёртк|развертк'],['Сечение','(^|[^а-яё])сечени'],['Разрез','разрез'],['Штриховка','штриховк'],['Местный разрез','местн\\S* разрез'],['Полуразрез','полуразрез|половин\\S* вида'],
  ['Осевая линия','осев|штрихпунктир'],['Конус','(^|[^а-яё])конус'],['Цилиндр','цилиндр'],['Тор','(^|[^а-яё])тор(?![а-яё])|полутор'],['Сфера','(^|[^а-яё])сфер'],['Призма','призм'],['Пирамида','пирамид'],
  ['Гипербола','гипербол'],['Парабола','парабол'],['Эллипс','эллипс'],['Профильная проекция','профильн'],['Вид слева','вид\\S* слева'],['Главный вид','главн\\S* вид'],
  ['Вырожденная проекция','вырожденн'],['Соосные поверхности','соосн'],['Теорема Монжа','монж'],['Линия наибольшего ската','наибольш\\S* ската'],
  ['Сквозное отверстие','сквозн\\S* отверсти'],['Проекционная связь','проекционн\\S* связ'],['Размерная линия','размерн\\S* лини|выносн'],['Основная надпись','основн\\S* надпис']];

/* словарь из new/index.html: массив строк [regex, термин, статья] */
function loadGloss(){ const h=fs.readFileSync(path.join(ROOT,'new','index.html'),'utf8'), a=h.indexOf('window.GLOSS=(function(){'), b=h.indexOf('const G=[',a)+'const G='.length, e=h.indexOf('].map(a=>({re:',b);
  const arr=vm.runInNewContext(h.slice(b,e+1)); return arr.map(x=>({re:new RegExp(x[0],'i'),t:x[1],d:x[2]})); }
const strip=s=>String(s||'').replace(/<[^>]+>/g,' ');

function report(){ const G=loadGloss(), rows=[], holes=[], termSeen={}, termMiss=new Set();
  const hasArticle=name=>G.some(g=>g.re.test(name)||g.t.toLowerCase().replace(/\s*\(.*\)$/,'')===name.toLowerCase());
  for(const [dz,label] of SCOPE){ if(!fs.existsSync(PK(dz))){ rows.push({dz,label,missing:true}); continue; }
    const p=JSON.parse(fs.readFileSync(PK(dz),'utf8')), V=p.variants||{}, r={dz,label,variants:Object.keys(V).length,steps:0,noIdea:0,noNums:0,noCheck:0,numless:0,noAnswer:0,terms:0,termsMiss:0};
    const isWb=/^wb-/.test(dz), isNg=p.kind==='ng';
    for(const [n,v] of Object.entries(V)){
      if(isNg&&!isWb&&!(v.answer||'').trim()){ r.noAnswer++; holes.push(dz+'/'+n+': нет ответа варианта'); }
      if(isNg&&!isWb&&!(v.type&&p.method.types&&p.method.types[v.type])) holes.push(dz+'/'+n+': нет методики типа');
      for(const s of v.steps){ r.steps++; const txt=[s.title,s.idea,s.short,s.more].map(strip).join(' ');
        if(!String(s.idea||'').trim()){ r.noIdea++; holes.push(dz+'/'+n+' шаг '+s.k+' «'+s.title+'»: нет идеи'); }
        if(!/Проверь себя/.test(s.more||'')){ r.noCheck++; holes.push(dz+'/'+n+' шаг '+s.k+' «'+s.title+'»: нет «проверь себя»'); }
        const nums=(s.points&&s.points.length)||(s.labels&&s.labels.length)||/\d/.test(strip(s.short)+' '+strip(s.more).replace(/Проверь себя:.*/s,''));
        if(!nums){ if(NUMLESS.test(s.title)) r.numless++; else { r.noNums++; holes.push(dz+'/'+n+' шаг '+s.k+' «'+s.title+'»: нет чисел и точек'); } }
        for(const [name,re] of TERMS) if(new RegExp(re,'i').test(txt)){ termSeen[name]=(termSeen[name]||0)+1; (r._t=r._t||new Set()).add(name); } } }
    const ts=[...(r._t||[])]; delete r._t; r.terms=ts.length; const miss=ts.filter(t=>!hasArticle(t)); r.termsMiss=miss.length; miss.forEach(t=>termMiss.add(t));
    if(p.method&&!isWb&&!(p.method.mistakes||[]).length&&!Object.values(p.method.types||{}).some(T=>(T.mistakes||[]).length)) holes.push(dz+': нет частых ошибок методики');
    rows.push(r); }
  /* заготовки по типам вариантов охвата: на каждый тип ≥ 3 частых вопроса */
  const LIB=JSON.parse(fs.readFileSync(path.join(ROOT,'new','luka-lib.json'),'utf8')).replies, lib=[];
  for(const dz of ['ng4','ng5','ig5','ig6']){ const p=JSON.parse(fs.readFileSync(PK(dz),'utf8')), types=Object.keys(p.method.types||{}); (types.length?types:['—']).forEach(t=>{
    const n=LIB.filter(r=>[].concat(r.where||'*').some(w=>w===dz+':*'||w.startsWith(dz+':'))&&(!r.type||r.type===t)).length, wn=LIB.filter(r=>[].concat(r.where||'*').includes('*')).length;
    lib.push({dz,type:t,n,general:wn}); if(n<3) holes.push(dz+' тип '+t+': заготовок '+n+' (нужно ≥ 3)'); }); }
  return {rows,holes,lib,termsMissing:[...termMiss].sort(),termSeen,glossSize:G.length}; }

if(require.main===module){ const R=report();
  if(process.argv.includes('--json')){ console.log(JSON.stringify(R,null,1)); }
  else { const pad=(s,n)=>String(s).padEnd(n), num=(s,n)=>String(s).padStart(n);
    console.log(pad('задание',24)+num('вар.',6)+num('шагов',7)+num('без идеи',10)+num('без чисел',11)+num('без проверки',14)+num('терминов',10)+num('без статьи',12));
    for(const r of R.rows) console.log(r.missing?pad(r.label,24)+'  нет пакета':pad(r.label,24)+num(r.variants,6)+num(r.steps,7)+num(r.noIdea,10)+num(r.noNums,11)+num(r.noCheck,14)+num(r.terms,10)+num(r.termsMiss,12));
    const t=R.rows.filter(r=>!r.missing).reduce((a,r)=>({steps:a.steps+r.steps,noIdea:a.noIdea+r.noIdea,noNums:a.noNums+r.noNums,noCheck:a.noCheck+r.noCheck,numless:a.numless+r.numless}),{steps:0,noIdea:0,noNums:0,noCheck:0,numless:0});
    console.log(pad('итого',24)+num('',6)+num(t.steps,7)+num(t.noIdea,10)+num(t.noNums,11)+num(t.noCheck,14)+num('',10)+num(R.termsMissing.length,12));
    console.log('\nЗаготовки по типам вариантов (сверх '+(R.lib[0]||{}).general+' общих): '+R.lib.map(x=>x.dz+(x.type!=='—'?'/'+x.type:'')+' '+x.n).join(', '));
    console.log('Шагов без чисел по смыслу (дано, ось, разрезы, обводка, лист): '+t.numless+'. Статей в словаре: '+R.glossSize+'.');
    if(R.termsMissing.length) console.log('Термины шагов без статьи в словаре: '+R.termsMissing.join(', '));
    if(R.holes.length){ console.log('\nДыры ('+R.holes.length+'):'); R.holes.slice(0,40).forEach(h=>console.log('  · '+h)); if(R.holes.length>40) console.log('  … ещё '+(R.holes.length-40)); } }
  if(process.argv.includes('--strict')&&(R.holes.length||R.termsMissing.length)) process.exit(1); }
module.exports={report,TERMS,SCOPE};
