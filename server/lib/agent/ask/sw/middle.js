/* Сэндвич (S1), СЕРЕДИНА — без модели. Анкета (sw/form.js) + данные задачи ядра (C.q) + модель ученика → разрешённые факты.
   resolve: объект → шаг, где он строится (подписи шагов и условия — sw/objects.js; слова без подписи — по тексту goal/t шага; «эта линия» — по выделению
     на чертеже sel); не найдено / «эта» без выделения / ничья терминов → уточнение с кнопками шагов; объект условия → «задан условием».
   policy: ступень для шага j (сколько можно сказать): прошлый шаг (j < k) или режим «смотрю» — 3 (полностью: how);
     текущий (j = k) — следующая ступень лестницы ledger (prev + 1, не ниже 1), слабый навык (p < 0,4) или была попытка — не ниже 2;
     будущий (j > k) — 1 (только идея). «Почему» (x.why) — объяснение, а не действие: открыто с ступени 1.
   facts: только поля шага x={goal, how, why} и s.t, урезанные ступенью; ответ задачи (q.ans, числа q.answer) — никогда (guard). */
'use strict';
const L=require('../../runtime/ladder');
const F=require('./form'), O=require('./objects');

const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
/* шаги по слову словаря: совпадение в goal — 2, в t — 1, в how — 1; → {top:[j…] с наибольшим счётом, score} */
function termSteps(C,term){ const T=F.TERMS[term]; if(!T) return {top:[], score:0};
  const sc=C.q.steps.map(s=>{ const x=s.x||{}; return (T.st.test(low(L.strip(x.goal)))?2:0)+(T.st.test(low(L.strip(s.t)))?1:0)+((x.how||[]).some(h=>T.st.test(low(L.strip(h))))?1:0); });
  const mx=Math.max(0,...sc); return {top:mx?sc.map((v,j)=>v===mx?j:-1).filter(j=>j>=0):[], score:mx}; }

/* кнопка шага: «Шаг 3: D″, D′» или первые слова цели шага */
function stepLabel(C,j){ const ls=O.labelsOf(C,j).slice(0,3); if(ls.length) return 'Шаг '+(j+1)+': '+ls.join(', ');
  const g=L.strip((C.q.steps[j].x||{}).goal).split(/[.:—]/)[0].split(/\s+/).slice(0,6).join(' '); return 'Шаг '+(j+1)+': '+g; }
function choicesOf(C,steps,parts){ return steps.slice(0,3).map(j=>({step:j, parts:parts.slice(), label:stepLabel(C,j)})); }
/* кандидаты для «эта …» без выделения: видимые шаги k, k−1, … с объектами нужного вида */
function nearSteps(C,k,kind){ const I=O.index(C).items, out=[];
  for(let j=k;j>=0&&out.length<3;j--){ if(kind==='any'||I.some(x=>x.step===j&&(x.kind===kind||kind==='plane'))) out.push(j); }
  for(let j=k;j>=0&&out.length<2;j--) if(out.indexOf(j)<0) out.push(j);   /* кнопок — не меньше двух, если шагов хватает */
  return out; }

/* resolve(form, C, k, sel) → {do: build|clarify|given|refuse|off|pass, steps, parts, choices?, given?, why} */
function resolve(f,C,k,sel){ if(f.intent==='answer') return {do:'refuse', why:'просит ответ'}; if(f.intent==='off') return {do:'off', why:'не по курсу'};
  if(f.intent!=='build') return {do:'pass', why:'не вопрос о построении'};
  const parts=f.parts.length?f.parts:['how'], n=C.q.steps.length;
  if(f.step!=null&&!f.objs.some(o=>o.l||o.deix)) return {do:'build', steps:[f.step], parts, why:'шаг назван'};
  const C1=[];
  for(const o of f.objs){
    if(o.deix&&!o.l){ const kp=sel?F.keyOf(sel):null, r=kp?O.stepsOf(C,kp.key,kp.pr):null;
      if(r&&r.known){ const st=r.steps.filter(j=>j<=k); C1.push({steps:st.length?st:r.steps, given:r.given&&!st.length, label:sel, by:'sel'}); }
      else C1.push({need:'deix', kind:o.kind}); continue; }
    if(o.unk){ C1.push({need:'unk'}); continue; }
    if(o.l){ const r=O.stepsOf(C,o.l,o.pr), I=O.index(C).items.filter(x=>x.key===o.l&&x.step>=0), res=I.some(x=>x.res);
      let st=r.steps; if(r.given&&!res) st=[];   /* объект условия, на шагах только перерисован — задан */
      if(o.term){ const ts=termSteps(C,o.term).top, x=r.steps.filter(j=>ts.indexOf(j)>=0); if(x.length) st=x; }
      C1.push({steps:st, given:r.given, label:o.l, term:o.term}); continue; }
    if(o.term){ const ts=termSteps(C,o.term); C1.push({steps:ts.top, term:o.term, tie:ts.top.length>1}); } }
  /* пересечение: слово словаря уточняет подпись («видимость прямой a» → шаг видимости) */
  const lab=C1.filter(c=>c.label&&c.steps&&c.steps.length), terms=C1.filter(c=>c.term&&!c.label&&c.steps&&c.steps.length);
  /* подлежащее: выделенный объект или подпись (точнее слова), иначе — слово словаря; по порядку упоминания */
  const prim=C1.find(c=>c.by==='sel'&&c.steps&&c.steps.length)||C1.find(c=>c.label&&c.steps&&c.steps.length)||C1.find(c=>c.steps&&c.steps.length);
  if(prim){ let steps=prim.steps;
    if(prim.label){ for(const t of terms){ const x=steps.filter(j=>t.steps.indexOf(j)>=0); if(x.length){ steps=x; break; } } }
    else if(prim.tie){ for(const c of lab){ const x=steps.filter(j=>c.steps.indexOf(j)>=0); if(x.length){ steps=x; break; } }
      if(steps.length>1){ if(steps.indexOf(k)>=0) steps=[k]; else return {do:'clarify', choices:choicesOf(C,steps,parts), parts, why:'слово подходит нескольким шагам'}; } }
    return {do:'build', steps:[steps[0]], parts, why:prim.by==='sel'?'выделение':prim.label?'подпись':'слово'}; }
  const gl=C1.filter(c=>c.given&&c.label).map(c=>c.label); if(gl.length) return {do:'given', given:gl, parts, why:'объект условия'};
  const need=C1.find(c=>c.need);
  if(need&&need.need==='deix') return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,need.kind),parts), parts, why:'«эта» без выделения'};
  if(need&&need.need==='unk') return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,'any'),parts), parts, why:'нет такой подписи'};
  return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,'any'),parts), parts, why:'объект не найден'}; }

/* policy(j, {k, mode, prev, p, attempted}) → ступень 1..3 для шага j */
function rungOf(j,cx){ const k=cx.k|0; if(j<k||cx.mode==='watch') return 3; if(j>k) return 1;
  const prev=cx.prev==null?-1:cx.prev, p=cx.p==null?null:+cx.p; let r=Math.max(1,Math.min(3,prev+1));
  if(cx.attempted||p!=null&&p<0.4) r=Math.max(r,2); return r; }

/* facts(C, k, res, cx) → {do, of, k, steps:[{j, when, rung, what?, how?:[…], why?}], parts} — тексты только из данных шага, по ступени */
function facts(C,k,res,cx){ const n=C.q.steps.length, out={do:res.do, of:n, k, parts:res.parts||[], steps:[]};
  if(res.do==='given') out.given=res.given;
  if(res.do==='clarify'){ out.choices=res.choices; out.why=res.why; }
  if(res.do!=='build') return out;
  for(const j of res.steps){ const s=C.q.steps[j], x=s.x||{}, rung=rungOf(j,Object.assign({k},cx)), st={j, when:j<k?'past':j>k?'next':'now', rung, labels:O.labelsOf(C,j)};
    for(const p of out.parts){
      if(p==='what') st.what=L.strip(x.goal);
      if(p==='how') st.how=rung>=3&&(x.how||[]).length?(x.how||[]).slice(0,4).map(L.strip):rung>=2&&s.t?[L.strip(s.t)]:[L.strip(x.goal)];
      if(p==='why'&&x.why) st.why=L.strip(x.why); }
    /* будущий шаг: фразы с размерами («14 мм в обе стороны» — половина ответа) убираем — это результат счёта, которого студент ещё не делал */
    if(st.when==='next'){ const nn=t=>sentences(t).filter(x=>!RX_MEAS.test(x)).join('').trim(); if(st.what) st.what=nn(st.what); if(st.why) st.why=nn(st.why);
      if(st.how) st.how=st.how.map(nn).filter(Boolean); if(st.how&&!st.how.length) st.how=['Сначала закончи текущий шаг — к этому вернёмся.']; }
    out.steps.push(st); }
  return out; }

/* фразы с хвостовыми пробелами (как ladder.sentences) */
function sentences(t){ const out=[], re=/[^.!?\n]+(?:[.!?]+\s*|\n+|$)/g; let m; while((m=re.exec(String(t||'')))){ if(m[0].trim()) out.push(m[0]); else if(re.lastIndex===m.index) re.lastIndex++; } return out; }
const RX_MEAS=/\d+(?:[.,]\d+)?\s*(мм|см|°|град)|\d+,\d/;
/* числа ответа задачи: q.ans и числа строки q.answer (|x| ≥ 3) */
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
function secrets(C){ const q=C.q, out=[]; if(q.ans!=null&&isFinite(+q.ans)) out.push(+q.ans);
  (String(q.answer||'').match(NUM)||[]).map(num).filter(v=>isFinite(v)&&Math.abs(v)>=3).forEach(v=>out.push(v)); return out; }
/* guard(text, C, k, f, mode) → {text, leaks}: ladder.guard по шагу (закрытые ступени, ответ q.ans) + числа строки ответа; открытое фактами — не утечка */
function guard(text,C,k,f,mode){ const st=f.steps&&f.steps[0], j=st?st.j:k, rung=st?st.rung:0;
  const opened=[].concat(...(f.steps||[]).map(s=>[].concat(s.what||[],s.how||[],s.why||[])));
  const P=L.permit(C,j,Math.max(0,Math.min(3,rung)),{mode:mode||'try'}), g=L.guard(text,P,{opened});
  const ok=L.answerAllowed(C,j,rung,mode||'try'), S=ok?[]:secrets(C), leaks=g.leaks.slice(), keep=[];
  sentences(g.text).forEach(s=>{ const hit=(s.match(NUM)||[]).map(num).find(v=>S.some(a=>Math.abs(Math.abs(v)-Math.abs(a))<0.051||Math.abs(a)>=3&&Number.isInteger(v)&&Math.abs(v-Math.round(a))===0&&Math.abs(a-v)<0.55));
    if(hit!=null) leaks.push({kind:'answer', what:String(hit)}); else keep.push(s); });
  return {text:keep.join('').replace(/\s+/g,' ').trim(), leaks}; }

module.exports={sentences, resolve, rungOf, facts, guard, secrets, termSteps, stepLabel};
