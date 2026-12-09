/* РК3: после выреза чисел на сайте (new/blue.js, «без точностей») в текстах шагов не должно оставаться обрывков:
   «радиусом мм», «( )», «контроль: )», «R =», двойных знаков. Прогоняет тот же фильтр по всем шагам, пояснениям x, вопросам и ответам.
   node tests/rk3-numchk.js [--n=60] — сколько номеров задач на шаг (обычная и трудная). */
'use strict';
const path=require('path'), fs=require('fs');
const G=require(path.join(__dirname,'..','server','lib','rk3','gen'));
const src=fs.readFileSync(path.join(__dirname,'..','new','blue.js'),'utf8');
const NUM=new RegExp(/const NUM=\/(.*)\/g;/.exec(src)[1],'g'), ANS=new RegExp(/const ANS=\/(.*)\/g;/.exec(src)[1],'g');
const VAR=new RegExp(/const VAR=\/(.*)\/g;/.exec(src)[1],'g');
const clean=t=>t.replace(ANS,'$1').replace(VAR,'').replace(NUM,'').replace(/\(\s*[,;]?\s*\)/g,'').replace(/\s+([,.;]|:(?!\s*[\dA-ZА-Я]))/g,'$1').replace(/([,;])\s*([,;.])/g,'$2').replace(/ {2,}/g,' ');
const BAD=[[/(радиус(ом|а)?|длин(ой|а)|R|r|ρ|d|L|Δ[xyz]|h|m|k)\s*(мм|см)\b/,'единица без числа'],[/\(\s*(контроль|проверка)\s*:?\s*\)/,'пустой «контроль»'],
  [/[=≈~]\s*(?=[.,;:)]|$)/,'знак равенства без значения'],[/\b(мм|см)\s*(мм|см)\b/,'двойная единица'],[/\(\s*[—–-]?\s*\)/,'пустые скобки'],[/:\s*[.,;)]/,'двоеточие без продолжения'],
  [/\b(на|в|из|до|от|радиусом|длиной)\s*[.,;)]/,'предлог без продолжения'],[/,\s*\./,'запятая перед точкой'],[/′′|″″/,'склеились подписи точек (съеден номер точки)'],
  /* 09.12: «(z = 4 мм)» → «(z)», «y ≈ 41 мм (спереди)» → «y (спереди)» — обозначение величины, у которого вырезали значение */
  /* 09.12: «BC = 1,4·AB» → «BC·AB», «MB = MC = 1,5/2 · AM» → «MC/2» — вырезан коэффициент условия */
  [/\b[A-Z]{2}\s*:\s*[A-Z]{2}\s*:\s*\d/,'вырезана часть отношения'],
  [/(?:Сторона|Основание|Диагональ|Гипотенуза|высота|половина диагонали)(?:\s+[А-Яа-яA-Z]{1,12})?\s*[;,]|(?:;\s*|, )[A-Z]{2}\s*$|\|[A-Z]{2}\|\s*$/,'ответ без значения'],
  [/[,:]\s*(?:[xyz]|Rmin|Rmax|R[₀-₉])\s*[.;:)]|[A-Z][′″][A-Z][′″]\s*\(/,'обозначение без значения'],
  [/(?:^|[^\wА-Яа-я])(?:[A-ZА-Я]{1,2}|основание|высота)\s*·\s*(?:[A-ZА-Я]{1,2}|высот)|=\s*[A-Z]{2}\s*\/\s*\d/,'вырезан коэффициент'],
  [/\(\s*(?:[xyzρRrdhLk]|Rmin|Rmax|Δ[xyz]|R[₀-₉])\s*\)|\b(?:глубин[аеыу]|высот[аеуы]|радиус[ыа]?)\s+(?:[xyz]\b)?\s*(?:\(|и\s|$)/,'обозначение без значения']];
function numchk(N){ const out=new Map(); let texts=0, tasks=0;
  function look(where,t){ if(typeof t!=='string'||!t) return; texts++; const c=clean(t.replace(/<[^>]+>/g,''));
  for(const [re,why] of BAD){ if(re.test(c)&&!re.test(t.replace(/<[^>]+>/g,''))){ const k=why+' · '+where; if(!out.has(k)) out.set(k,{why,where,before:t.slice(0,240),after:c.slice(0,240)}); } } }
  function walkX(where,x){ if(!x) return; ['goal','why','chk','err'].forEach(k=>look(where+'.x.'+k,x[k])); (x.how||[]).forEach((h,i)=>look(where+'.x.how'+i,h)); }

for(const T of G.TOPICS) for(let s=1;s<=N;s++) for(const h of [false,true]){ const q=G.make(T.id,s*37+11,h); if(!q) continue; tasks++;
  look(T.id+'.cond',q.cond); look(T.id+'.answer',q.answer);
  (q.steps||[]).forEach((st,i)=>{ look(T.id+'.step'+i+'('+(q.kind||'')+')',st.t); walkX(T.id+'.step'+i+'('+(q.kind||'')+')',st.x); }); }
return {tasks,texts,bad:[...out.values()]}; }
module.exports={numchk,clean};
if(require.main===module){ const r=numchk(+((process.argv.find(a=>a.startsWith('--n='))||'').split('=')[1]||60));
  console.log('РК3 numchk: задач '+r.tasks+', текстов '+r.texts+', обрывков после выреза чисел: '+r.bad.length);
  for(const v of r.bad) console.log('✗ '+v.why+' — '+v.where+'\n   было: '+v.before+'\n   стало: '+v.after);
  process.exitCode=r.bad.length?1:0; }
