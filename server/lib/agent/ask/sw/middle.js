/* Сэндвич (S1), СЕРЕДИНА — без модели. Анкета (sw/form.js) + данные задачи ядра (C.q) + модель ученика → разрешённые факты.
   resolve: объект → шаг, где он строится (подписи шагов и условия — sw/objects.js; слова без подписи — по тексту goal/t шага; «эта линия» — по выделению
     на чертеже sel); не найдено / «эта» без выделения / ничья терминов → уточнение с кнопками шагов; объект условия → «задан условием».
   policy: ступень для шага j (сколько можно сказать): прошлый шаг (j < k) или режим «смотрю» — 3 (полностью: how);
     текущий (j = k) — следующая ступень лестницы ledger (prev + 1, не ниже 1), слабый навык (p < 0,4) или была попытка — не ниже 2;
     будущий (j > k) — 1 (только идея). «Почему» (x.why) — объяснение, а не действие: открыто с ступени 1.
   facts: только поля шага x={goal, how, why, chk, err} и s.t, урезанные ступенью; ответ задачи (q.ans, числа q.answer) — никогда (guard).
   S3: часть → поле шага: how → t / how (по ступени), why → why, what / goal → goal, chk → chk, err → err (chk / err, как и why, открыты с ступени 1 —
     это проверка и предупреждение, а не действие; у будущего шага без размеров); concept → текст понятия из графа знаний (kg), нет в графе — «не знаю»;
     «где ошибка» без объекта и шага — уточнение «пришли, что получилось» (do: clarify, why: нет попытки), выдумывать ошибку нельзя;
     подпись-обстоятельство (arg: «через K») — не подлежащее и не повод сказать «задано условием»; ничья слов и «объект не найден» — по ключевым
     словам анкеты (kw) против текстов шагов; фраза поля с числом ответа вырезается заранее, пустое поле how заменяется на goal (не на закрытую ступень). */
'use strict';
const L=require('../../runtime/ladder');
const F=require('./form'), O=require('./objects'), CPTM=require('./concept');

const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
/* шаги по слову словаря: совпадение в goal — 2, в t — 1, в how — 1; → {top:[j…] с наибольшим счётом, score} */
function termSteps(C,term,full){ const T=F.TERMS[term]; if(!T) return {top:[], score:0, any:[], sc:{}};
  const sc=C.q.steps.map(s=>{ const x=s.x||{}; return (T.st.test(low(L.strip(x.goal)))?2:0)+(T.st.test(low(L.strip(s.t)))?1:0)+((x.how||[]).some(h=>T.st.test(low(L.strip(h))))?1:0); });
  const mx=Math.max(0,...sc), r={top:mx?sc.map((v,j)=>v===mx?j:-1).filter(j=>j>=0):[], score:mx};
  if(full){ r.any=sc.map((v,j)=>v>0?j:-1).filter(j=>j>=0); r.sc=Object.fromEntries(sc.map((v,j)=>[j,v])); } return r; }

/* S3: шаги по ключевым словам анкеты (kw, закрытый словарь LEX): совпадение в goal — 2, в t — 1, в how — 1, умножается на редкость слова
   (log((n + 1) / (df + 0.5)), df — в скольких шагах слово есть в goal или t): «сфера» в задаче на сферы почти ничего не весит.
   only — среди этих шагов. → {top:[j…], score, second, sc:{j: счёт}} */
function lexSteps(C,kw,only){ const S=C.q.steps, n=S.length, T=S.map(s=>{ const x=s.x||{}; return {g:low(L.strip(x.goal)), t:low(L.strip(s.t)), h:low((x.how||[]).map(L.strip).join(' '))}; });
  const W=(kw||[]).map(id=>F.LEXRX[id]).filter(Boolean).map(re=>({re, w:Math.log((n+1)/(T.filter(t=>re.test(t.g)||re.test(t.t)).length+0.5))})).filter(x=>x.w>0);
  const J=only&&only.length?only:S.map((_,j)=>j), r=v=>Math.round(v*100)/100;
  const sc=J.map(j=>r(W.reduce((a,{re,w})=>a+w*((re.test(T[j].g)?2:0)+(re.test(T[j].t)?1:0)+(re.test(T[j].h)?1:0)),0)));
  const mx=Math.max(0,...sc), top=mx?J.filter((_,i)=>sc[i]===mx):[], second=Math.max(0,...sc.filter(v=>v<mx));
  return {top, score:mx, second, sc:Object.fromEntries(J.map((j,i)=>[j,sc[i]]))}; }

const LEX_MIN=3;   /* порог уверенности по ключевым словам: ≈ одно редкое слово в цели и в тексте шага */
/* кнопка шага: «Шаг 3: D″, D′» или первые слова цели шага */
function stepLabel(C,j){ const ls=O.labelsOf(C,j).slice(0,3); if(ls.length) return 'Шаг '+(j+1)+': '+ls.join(', ');
  const g=L.strip((C.q.steps[j].x||{}).goal).split(/[.:—]/)[0].split(/\s+/).slice(0,6).join(' '); return 'Шаг '+(j+1)+': '+g; }
function choicesOf(C,steps,parts){ return steps.slice(0,3).map(j=>({step:j, parts:parts.slice(), label:stepLabel(C,j)})); }
/* кандидаты для «эта …» без выделения: видимые шаги k, k−1, … с объектами нужного вида */
function nearSteps(C,k,kind){ const I=O.index(C).items, out=[];
  for(let j=k;j>=0&&out.length<3;j--){ if(kind==='any'||I.some(x=>x.step===j&&(x.kind===kind||kind==='plane'))) out.push(j); }
  for(let j=k;j>=0&&out.length<2;j--) if(out.indexOf(j)<0) out.push(j);   /* кнопок — не меньше двух, если шагов хватает */
  return out; }

/* resolve(form, C, k, sel) → {do: build|clarify|given|concept|refuse|off|pass, steps, parts, choices?, given?, cpt?, why} */
function resolve(f,C,k,sel){ if(f.intent==='answer') return {do:'refuse', why:'просит ответ'}; if(f.intent==='off') return {do:'off', why:'не по курсу'};
  if(f.intent==='concept') return {do:'concept', cpt:f.cpt||null, parts:['concept'], why:f.cpt?'понятие':'нет в графе'};
  if(f.intent!=='build') return {do:'pass', why:'не вопрос о построении'};
  const parts=f.parts.length?f.parts:['how'], n=C.q.steps.length, kw=f.kw||[], cpt=f.cpt||null;
  const out=(steps,why)=>Object.assign({do:'build', steps:[steps[0]], parts, why},parts.indexOf('concept')>=0?{cpt}:{});
  const errOnly=parts.indexOf('err')>=0&&parts.every(p=>p==='err'||p==='chk'), stepish=parts.every(p=>['goal','chk','err','what','concept'].indexOf(p)>=0);
  if(f.step!=null&&!f.objs.some(o=>o.l&&!o.arg||o.deix)) return out([f.step],'шаг назван');
  /* «где ошибка» без объекта и шага — не выдумываем: просим попытку */
  if(errOnly&&!f.objs.length&&f.step==null) return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,'any'),parts), parts, why:'нет попытки'};
  const C1=[];
  for(const o of f.objs){
    if(o.deix&&!o.l){ const kp=sel?F.keyOf(sel):null, r=kp?O.stepsOf(C,kp.key,kp.pr):null;
      if(r&&r.known){ const st=r.steps.filter(j=>j<=k); C1.push({steps:st.length?st:r.steps, given:r.given&&!st.length, label:sel, by:'sel'}); }
      else C1.push({need:'deix', kind:o.kind}); continue; }
    if(o.unk){ C1.push({need:'unk'}); continue; }
    if(o.l){ const r=O.stepsOf(C,o.l,o.pr), I=O.index(C).items.filter(x=>x.key===o.l&&x.step>=0), res=I.some(x=>x.res);
      let st=r.steps; if(r.given&&!res) st=[];   /* объект условия, на шагах только перерисован — задан */
      if(o.term){ const ts=termSteps(C,o.term).top, x=r.steps.filter(j=>ts.indexOf(j)>=0); if(x.length) st=x; }
      C1.push({steps:st, given:r.given, label:o.l, term:o.term, arg:!!o.arg}); continue; }
    if(o.term){ let ts=termSteps(C,o.term).top;
      /* S3: слово словаря + ключевые слова вопроса («ещё две сферы»): среди шагов слова (счёт > 0) — лучший по сумме */
      if(kw.length){ const all=termSteps(C,o.term,true), lx=lexSteps(C,kw,all.any), sum=all.any.map(j=>2*all.sc[j]+(lx.sc[j]||0)), mx=Math.max(0,...sum), best=all.any.filter((_,i)=>sum[i]===mx);
        if(best.length&&mx>0) ts=best; }
      C1.push({steps:ts, term:o.term, tie:ts.length>1}); } }
  /* пересечение: слово словаря уточняет подпись («видимость прямой a» → шаг видимости) */
  const ok=c=>c.steps&&c.steps.length, lab=C1.filter(c=>c.label&&!c.arg&&ok(c)), terms=C1.filter(c=>c.term&&!c.label&&ok(c));
  /* подлежащее: выделенный объект или подпись (точнее слова), иначе — слово словаря; обстоятельство («через K») — только если больше ничего нет */
  let prim=C1.find(c=>c.by==='sel'&&ok(c))||lab[0]||terms[0];
  const lx=lexSteps(C,kw), lexOk=lx.top.length===1&&lx.score>=LEX_MIN&&lx.score>=1.5*lx.second;
  if(!prim&&!lexOk) prim=C1.find(c=>c.label&&ok(c));
  if(prim){ let steps=prim.steps;
    if(prim.label){ for(const t of terms){ const x=steps.filter(j=>t.steps.indexOf(j)>=0); if(x.length){ steps=x; break; } } }
    else if(prim.tie){ for(const c of lab){ const x=steps.filter(j=>c.steps.indexOf(j)>=0); if(x.length){ steps=x; break; } }
      if(steps.length>1){ const t=lexSteps(C,kw,steps); if(t.top.length===1&&t.score>t.second) steps=t.top; }
      if(steps.length>1){ if(steps.indexOf(k)>=0) steps=[k]; else return {do:'clarify', choices:choicesOf(C,steps,parts), parts, why:'слово подходит нескольким шагам'}; } }
    return out(steps,prim.by==='sel'?'выделение':prim.label?'подпись':'слово'); }
  /* объекта нет — ключевые слова вопроса против текстов шагов («как построить окружность, по которой сфера режет цилиндр») */
  const need=C1.find(c=>c.need);
  /* «задано условием» — ответ на «как построить / что это за A»; «почему плоскость через K ⟂ b» — про отношение, а не про построение данных */
  const gl=C1.filter(c=>c.given&&c.label&&!c.arg).map(c=>c.label); if(gl.length&&(parts.indexOf('how')>=0||parts.indexOf('what')>=0)) return {do:'given', given:gl, parts, why:'объект условия'};
  if(!need&&!errOnly&&lexOk) return out(lx.top,'ключевые слова');
  if(need&&need.need==='deix') return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,need.kind),parts), parts, why:'«эта» без выделения'};
  if(need&&need.need==='unk') return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,'any'),parts), parts, why:'нет такой подписи'};
  /* «как проверить», «зачем», «что это» без объекта — про текущий шаг */
  if(!f.objs.length&&stepish&&!errOnly) return out([k],'текущий шаг');
  if(errOnly) return {do:'clarify', choices:choicesOf(C,nearSteps(C,k,'any'),parts), parts, why:'нет попытки'};
  /* кнопки — лучшие шаги по ключевым словам, если они есть, иначе ближайшие к текущему */
  const lxc=lx.score>0?Object.entries(lx.sc).filter(([,v])=>v>=lx.score/1.5).sort((a,b)=>b[1]-a[1]).map(([j])=>+j).slice(0,3):[];
  return {do:'clarify', choices:choicesOf(C,lxc.length>=2?lxc:nearSteps(C,k,'any'),parts), parts, why:'объект не найден'}; }

/* policy(j, {k, mode, prev, p, attempted}) → ступень 1..3 для шага j */
function rungOf(j,cx){ const k=cx.k|0; if(j<k||cx.mode==='watch') return 3; if(j>k) return 1;
  const prev=cx.prev==null?-1:cx.prev, p=cx.p==null?null:+cx.p; let r=Math.max(1,Math.min(3,cx.hold?prev:prev+1));   /* S4: hold — «не понял»: ступень не растёт */
  if(cx.attempted||p!=null&&p<0.4) r=Math.max(r,2); return r; }

/* facts(C, k, res, cx) → {do, of, k, steps:[{j, when, rung, what?, goal?, how?:[…], why?, chk?, err?}], parts, concept?} — тексты только из данных шага, по ступени */
function facts(C,k,res,cx){ const n=C.q.steps.length, out={do:res.do, of:n, k, parts:res.parts||[], steps:[]}, mode=cx&&cx.mode||'try';
  if(res.do==='given') out.given=res.given;
  if(cx&&cx.again) out.again=true;   /* S4: «не понял» — тот же шаг другими словами */
  if(res.do==='clarify'){ out.choices=res.choices; out.why=res.why; }
  if(res.do==='concept'||res.cpt!==undefined&&out.parts.indexOf('concept')>=0){ const c=res.cpt?CPTM.byId(res.cpt):null; out.concept=c?{id:c.id, title:c.title, text:L.strip(c.text)}:null; }
  if(res.do!=='build') return out;
  for(const j of res.steps){ const s=C.q.steps[j], x=s.x||{}, rung=rungOf(j,Object.assign({k},cx)), st={j, when:j<k?'past':j>k?'next':'now', rung, labels:O.labelsOf(C,j)};
    /* фраза с числом ответа задачи (ответ ещё закрыт) вырезается заранее: ответ не должен состоять из обрубков */
    const sec=L.answerAllowed(C,j,rung,mode)?[]:secrets(C), safe=t=>sentences(L.strip(t)).filter(z=>!hasSecret(z,sec)).join('').trim();
    for(const p of out.parts){
      if(p==='what') st.what=safe(x.goal)||safe(s.t);
      if(p==='goal') st.goal=safe(x.goal)||safe(s.t);
      if(p==='how'){ const h=(rung>=3&&(x.how||[]).length?(x.how||[]).slice(0,4):rung>=2&&s.t?[s.t]:[x.goal]).map(safe).filter(Boolean);
        st.how=h.length?h:[safe(x.goal)].filter(Boolean); }
      if(p==='why'&&x.why&&safe(x.why)) st.why=safe(x.why);
      if(p==='chk'&&x.chk&&safe(x.chk)) st.chk=safe(x.chk);
      if(p==='err'&&x.err&&safe(x.err)) st.err=safe(x.err); }
    /* будущий шаг: фразы с размерами («14 мм в обе стороны» — половина ответа) убираем — это результат счёта, которого студент ещё не делал */
    if(st.when==='next'){ const nn=t=>sentences(t).filter(x=>!RX_MEAS.test(x)).join('').trim(); ['what','goal','why','chk','err'].forEach(p=>{ if(st[p]!=null){ st[p]=nn(st[p]); if(!st[p]) delete st[p]; } });
      if(st.how) st.how=st.how.map(nn).filter(Boolean); if(st.how&&!st.how.length) st.how=['Сначала закончи текущий шаг — к этому вернёмся.']; }
    if(st.how&&!st.how.length) delete st.how;
    out.steps.push(st); }
  return out; }
const hasSecret=(s,S)=>S.length>0&&(String(s).match(NUM)||[]).map(num).some(v=>S.some(a=>Math.abs(Math.abs(v)-Math.abs(a))<0.051||Math.abs(a)>=3&&Number.isInteger(v)&&Math.abs(v-Math.round(a))===0&&Math.abs(a-v)<0.55));

/* фразы с хвостовыми пробелами (как ladder.sentences) */
function sentences(t){ const out=[], re=/[^.!?\n]+(?:[.!?]+\s*|\n+|$)/g; let m; while((m=re.exec(String(t||'')))){ if(m[0].trim()) out.push(m[0]); else if(re.lastIndex===m.index) re.lastIndex++; } return out; }
const RX_MEAS=/\d+(?:[.,]\d+)?\s*(мм|см|°|град)|\d+,\d/;
/* числа ответа задачи: q.ans и числа строки q.answer (|x| ≥ 3) */
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
function secrets(C){ const q=C.q, out=[]; if(q.ans!=null&&isFinite(+q.ans)) out.push(+q.ans);
  (String(q.answer||'').match(NUM)||[]).map(num).filter(v=>isFinite(v)&&Math.abs(v)>=3).forEach(v=>out.push(v)); return out; }
/* guard(text, C, k, f, mode) → {text, leaks}: ladder.guard по шагу (закрытые ступени, ответ q.ans) + числа строки ответа; открытое фактами — не утечка */
function guard(text,C,k,f,mode){ const st=f.steps&&f.steps[0], j=st?st.j:k, rung=st?st.rung:0;
  const opened=[].concat(...(f.steps||[]).map(s=>[].concat(s.what||[],s.goal||[],s.how||[],s.why||[],s.chk||[],s.err||[])),f.concept?[f.concept.text]:[]);
  const P=L.permit(C,j,Math.max(0,Math.min(3,rung)),{mode:mode||'try'}), g=L.guard(text,P,{opened});
  const ok=L.answerAllowed(C,j,rung,mode||'try'), S=ok?[]:secrets(C), leaks=g.leaks.slice(), keep=[];
  sentences(g.text).forEach(s=>{ const hit=(s.match(NUM)||[]).map(num).find(v=>S.some(a=>Math.abs(Math.abs(v)-Math.abs(a))<0.051||Math.abs(a)>=3&&Number.isInteger(v)&&Math.abs(v-Math.round(a))===0&&Math.abs(a-v)<0.55));
    if(hit!=null) leaks.push({kind:'answer', what:String(hit)}); else keep.push(s); });
  return {text:keep.join('').replace(/\s+/g,' ').trim(), leaks}; }

module.exports={sentences, resolve, rungOf, facts, guard, secrets, termSteps, lexSteps, stepLabel};
