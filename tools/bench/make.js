/* Бенчмарк «ИИ в геометрии» — набор вопросов с точными ответами из ядра сайта (docs/TUTOR.md, «Бенчмарк»).
   Источник — пакеты знаний наставника (server/lib/tutor/ng5.json — решения решателя DZR.solve), ничего не считается заново.
   ДЗ №5 по начерту, 30 вариантов × 8 вопросов = 240: все шесть координат K₁ и K₂ (мм, допуск 0,5),
   способ (выбор из трёх), видимость участка AB внутри тела (да/нет).
   Условие — текстом, как в задании: тип поверхности и её размеры, координаты A и B.
   Не вошли (30.11.2026): ДЗ №4 — условие в пакете полное, но точки линии пересечения пронумерованы решателем без однозначного
   описания («точка 4» не определяется условием), вопрос был бы неоднозначен; ИГ №5–6 — в пакете нет текста условия, ответ «какой
   разрез / видна ли» не однозначен без чертежа.
   node tools/bench/make.js → tools/bench/geo-bench.json */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), P=require(path.join(ROOT,'server','lib','tutor','pack.js'));
const f1=v=>String(Math.round(v*10)/10).replace('.',',');
const METHOD={cone:'А',cyl:'Б',ogive:'В'};
const METHOD_Q='Каким вспомогательным построением находят точки пересечения прямой AB с этой поверхностью? Ответь буквой: А — плоскость через AB и вершину поверхности (режет по образующим); Б — плоскость через AB, параллельная образующим; В — проецирующая плоскость-посредник через AB и сечение поверхности по параллелям.';
function build(){ const out=[], pk=P.pack('ng5');
  for(let n=1;n<=30;n++){ const v=P.variant('ng5',n); if(!v) continue; const T=pk.method.types[v.type]||{};
    const shape=String(T.idea||'').split(/(?<=\.)\s/)[0];   /* первая фраза идеи типа — форма поверхности */
    const ctx=v.task.replace(/^ДЗ №5 · вариант \d+\.\s*/,'')+'\nПоверхность: '+shape+'\nТочки пересечения называем K₁ (ближняя к A) и K₂.';
    const R=P.registry('ng5',n), K1=R.get('K₁'), K2=R.get('K₂'), src=k=>'ng5:'+n+':'+k;
    if(!K1||!K2) continue;
    const q=(id,question,answer,o)=>out.push(Object.assign({id:'ng5-'+n+'-'+id,dz:'ng5',n,question,context:ctx,answer},o));
    q('k1z','Найди координату z точки K₁ (мм).',K1.z,{kind:'number',unit:'мм',tol:0.5,source:src(K1.k)});
    q('k1x','Найди координату x точки K₁ (мм).',K1.x,{kind:'number',unit:'мм',tol:0.5,source:src(K1.k)});
    q('k1y','Найди координату y точки K₁ (мм).',K1.y,{kind:'number',unit:'мм',tol:0.5,source:src(K1.k)});
    q('k2x','Найди координату x точки K₂ (мм).',K2.x,{kind:'number',unit:'мм',tol:0.5,source:src(K2.k)});
    q('k2y','Найди координату y точки K₂ (мм).',K2.y,{kind:'number',unit:'мм',tol:0.5,source:src(K2.k)});
    q('k2z','Найди координату z точки K₂ (мм).',K2.z,{kind:'number',unit:'мм',tol:0.5,source:src(K2.k)});
    q('method',METHOD_Q,METHOD[v.type],{kind:'choice',options:['А','Б','В'],source:'ng5:'+n+':1'});
    q('vis','Виден ли на фронтальной проекции участок прямой AB между K₁ и K₂? Ответь «да» или «нет».','нет',{kind:'choice',options:['да','нет'],source:src(K2.k+1)}); }
  return out; }
if(require.main===module){ const B=build(), file=path.join(__dirname,'geo-bench.json');
  fs.writeFileSync(file,JSON.stringify({about:'Бенчмарк «ИИ в геометрии»: вопросы с точными ответами из ядра Начерта (решатель ДЗ №5). Собирает tools/bench/make.js; прогон — tools/bench/run.js.',
    v:1,count:B.length,items:B},null,1)+'\n');
  const by={}; B.forEach(x=>{ by[x.kind]=(by[x.kind]||0)+1; }); console.log('Записан '+path.relative(ROOT,file)+': '+B.length+' вопросов ('+Object.entries(by).map(([k,v])=>k+' '+v).join(', ')+').'); }
module.exports={build};
