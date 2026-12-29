/* Живая речь (AGENT_LIVE, по умолчанию вкл. вместе с AGENT_INTENT; AGENT_LIVE=0 — выкл.). Личный агент у задачи отвечает на то, что студент сказал на самом деле:
     ① реплика (parse.js) без уточнений относится к ТЕКУЩЕМУ шагу: «почему так», «а это что за линия», «как это сделать», «чему равно» → данные шага k (facts.js), РК3 и ДЗ одинаково;
     ② «проверь меня» → сверка с ядром (check.js): вердикт первой фразой; ③ «не понял», злость → тот же шаг другим способом (say.again), способы не повторяются;
     ④ понятие — из графа знаний; ⑤ вне курса — одна фраза и назад к шагу; ⑥ диалог: шаг, объект и часть прошлого ответа — в памяти диалога (sw/memo, только структура).
   Вопрос со своим предметом, которого нет в шаге, уходит прежним путём (справка, сэндвич); weak() решает, что его ответ не о том, и тогда отвечает шаг.
   Каждый ответ проходит стражей лестницы (sw/middle.guard): ответа задачи и закрытых ступеней в нём нет. Моделей здесь нет. */
'use strict';
/* «n штрих», «A два штриха» → n′, A″: без этого утверждение про одну проекцию проверялось как про прямые в пространстве */
const primes=t=>String(t||'').replace(/(?<![A-Za-zА-Яа-яЁё])([A-Za-z][0-9₀-₉]?)[\s-]+(?:(?:два|двойной|дважды|2)\s+штрих(?:а|ов)?|штрих\s+штрих)(?![а-яё])/gi,'$1″').replace(/(?<![A-Za-zА-Яа-яЁё])([A-Za-z][0-9₀-₉]?)[\s-]+штрих(?![а-яё])/gi,'$1′');
const F=require('./facts'), P=require('./parse'), S=require('./say'), K=require('./check'), WAYS=require('./ways'), ACTS=require('./acts'), CMP=require('./compare'), SITE=require('./site'), M=require('../sw/middle'), CPTM=require('./terms'), RULES=require('../sw/rules');
const TK=require('../../../../../new/mm/talk'), L=require('../../runtime/ladder');
const CLAIM=require('./wbclaim'), DZF=require('./dzfacts'), FW=require('./follow'), ELEM=require('./elem'), WBP=require('./wbproj'), YN=require('./yn'), POINT=require('./point'), DIALOG=require('./dialog');
const TTL=15*6e4, first=t=>F.sents(t)[0]||'';
const dash=c=>{ const t=String(c.text||'').trim(); return c.title.replace(/\s*\(.*\)$/,'')+' — '+F.dot(S.lc(t)); };
const short=t=>{ const s=S.lc(first(t)).replace(/[.!?…]+$/,'').replace(/^(.{16,}?):\s.*$/,'$1'); if(s.length<=90) return s; const c=s.slice(0,90).split(/[,:;—(]/); return (c.length>1&&c[0].length>=20?c[0]:s.slice(0,90).replace(/\s+\S*$/,'')).trim(); };
const ADJ=/н(ая|ый|ое|ые|ой|ую|ого|ому|ым|ом|ых|ыми)$/;   /* «горизонтальная проекция» — не «горизонталь» */
const OFF=['Это не по курсу — тут я не помощник.','С этим не помогу: не по курсу.','Не по курсу, увы — я только про начерталку.'];
const HUH=['Не понял вопрос, а гадать не буду — спроси другими словами.','Не уверен, что понял. Скажи чуть подробнее, о чём ты.'];
const NOANS=['Готовый ответ не назову — на контрольной его никто не подскажет.','Ответ не скажу, но дойти до него помогу.','Готовый ответ не дам: он нужен тебе в голове, а не на экране.'];
/* вариант с горизонталью BD, а общая формулировка шага называет её AD: в ответ чужие буквы не идут (тексты шагов не трогаем) */
/* «какое тут ребро …?» — не да/нет: вердикт перед ответом на такой вопрос был бы ложным */
const noVerdict=(text,q)=>/(^|[\s,])(стер|стёр|стерла|удалил\S*|выкинул\S*)(?![а-яё])/i.test(q)?String(text).replace(/^(Да, верно[^.]*|Нет, неверно)\.\s*/,''):/(^\s*(а\s+|и\s+)?как(ой|ая|ое|ие|ую|им)|(^|\s)(какого|каком|какому|сколько|почему|зачем|откуда|куда|где))(?![а-яё])/i.test(q)&&!/(^|[\s,])(да|так|верно|правильно|правда)\s*\?*\s*$/i.test(q)?String(text).replace(/^(Да, верно|Нет, неверно)\.\s*/,''):text;
function ownLetters(text,C){ let t=String(text||''); for(const st of (C&&C.q&&C.q.steps)||[]){ const m=/(?:горизонтал|фронтал)\S*\s+(h|f)\s*=\s*([A-Z]{2})(?![A-Z₀-₉])/i.exec(st.t||''); if(!m||m[2]==='AD'||m[2][1]!=='D') continue;
    t=t.replace(/(?<![A-Z])A([′″])D[′″]/g,m[1]+'$1').replace(/(?<![A-Z])AD(?![A-Z₀-₉′″])/g,m[1]); } return t; }
const PART_I={why:'why', goal:'why', how:'hint', what:'explain', chk:'hint', err:'hint', any:'hint', value:'hint'};

/* create({now}) → {read, answer(inp, d, cx), weak, note}: cx — {mem, prev, p, attempted, labels} */
function create(o){ o=o||{}; const now=o.now||Date.now, said=new Map(), hist=FW.store(now), dlg=DIALOG.create({now});   /* последние тексты НАШИХ ответов ученику — для «не повторять подряд»; реплик студента здесь нет */
  /* прямой ответ по таблицам (elem.js — инж. графика, wbproj.js — тетрадь) → {text, v, why} | null. Прошлый такой ответ помним, чтобы «а почему?» вслед было о нём же */
  const told=new Map(), WHYQ=/^ ?(а |и |ну |но )?(почему|зачем|отчего|а чего)( |$)/, WHYW=/^(а|и|ну|но|почему|зачем|отчего|чего|так|же|именно|это|тут|там|не|нет|надо|нужно|их|его|ее|убирают|пунктиром|пунктир|штриховой|штриховыми|сплошной|сплошная|сплошными|основной|жирной|тонкой|волнистой|штрихпунктирной|окружность|окружностью|эллипс|точка|прямая|отрезок)$/;
  function sure(inp){ const C=inp.C; if(!C.site) return null; const d=C.site.d, ig=/^(ig[3-6]|wb-ig)$/.test(d); if(!ig&&d!=='wb-ng') return null;
    const key=String(inp.sid||'anon')+'|'+d+'.'+C.site.n, k=Math.max(0,Math.min(C.q.steps.length-1,inp.k|0)), x=told.get(key), prev=x&&x.k===k&&now()-x.t<TTL?x.r:null, text=String(inp.text||'').slice(0,300);
    const q=require('./words').norm(text);
    let r=null;
    if(prev&&prev.why&&WHYQ.test(q)&&q.trim().split(' ').every(w=>WHYW.test(w))) r={text:prev.why, why:prev.why, v:null, fig:prev.fig};
    if(!r){ r=ig?ELEM.reply(text,C,k):WBP.reply(text,C,k,prev);
      /* прежняя карта шага уже отвечает на это (тот же вердикт; та же суть первой фразой) — её ответ не меняем; вердикты спорят — вердикта нет */
      const old=r&&ACTS.reply(primes(text),C,k);
      if(r&&old&&old.text){ if(r.v!=null&&old.v!=null&&old.v!==r.v) r={text:'Прямо «да» или «нет» здесь не скажу — проверь так. '+r.text.replace(/^(Да, верно|Нет, неверно): /,'').replace(/^./,c=>c.toUpperCase()), why:r.why, v:null};
        else if(r.v!=null&&old.v===r.v){ told.set(key,{r, k, t:now()}); return null; }
        else if(r.v==null&&r.key&&(r.need||ELEM.NEED[r.key])&&(r.need||ELEM.NEED[r.key]).test(first(old.text).toLowerCase())){ told.set(key,{r, k, t:now()}); return null; } } }
    if(told.size>4000) told.delete(told.keys().next().value);
    if(r) told.set(key,{r, k, t:now()}); else told.delete(key);
    return r; }
  const lastText=(sid,key)=>{ const x=said.get(sid); return x&&x.key===key&&now()-x.t<TTL?x.L:[]; };
  function keep(sid,key,text){ const L0=lastText(sid,key); if(said.size>4000) said.delete(said.keys().next().value); said.set(sid,{key, t:now(), L:L0.concat(text).slice(-3)}); }
  const ownOf=(()=>{ const m=new Map(); return (C,FX)=>{ if(m.has(FX.key)) return m.get(FX.key); const s=new Set(); FX.steps.forEach(st=>F.low([st.title].concat(st.goal,st.why,st.chk,st.err,st.short,st.how).join(' ')).split(/[^а-я]+/).forEach(w=>{ if(w.length>=4) s.add(w.slice(0,6)); }));
    if(m.size>200) m.clear(); m.set(FX.key,s); return s; }; })();

  /* подпись встречается в тексте шага */
  const inStep=(st,l)=>{ const b=P.bare(l).replace(/[^A-Za-z₀-₉ΣΓℓ0-9]/g,''); return !!b&&new RegExp('(?<![A-Za-z₀-₉])'+b+'(?![a-z₀-₉])').test(st.goal.concat(st.why,st.short,st.how,st.chk,st.err).join(' ')); };
  /* где строится объект с подписью l: шаг j | −1 (дан условием) | null (нет такого) */
  /* «задано условием» — только когда спрашивают про саму данную точку («где взять A», «как построить BC»), а не упоминают её: «какой раствор на поворот A» — вопрос о шаге */
  const GIVW=/^(как\S*|где|откуда|что|чо|че|взя\S*|брать|бер\S*|най\S*|наход\S*|постро\S*|строи\S*|пров[ео]\S*|получ\S*|нарис\S*|начерт\S*|чертит\S*|постав\S*|став\S*|отмет\S*|эт\S*|точк\S*|лини\S*|прям\S*|отрез\S*|вообще|надо|нужно|тут|там|здесь|сам\S*|блин|объясни\S*|скажи|мне|буква|лежит|так\S*|делать|появил\S*|задач\S*|чертеж\S*|шаге|для|она|он)$/;
  const aboutGiven=(q,l)=>{ const L=new Set(String(l).toLowerCase().split(/[′″‴]/)); return String(q).toLowerCase().split(/[^а-яёa-z0-9]+/).filter(w=>w.length>=3&&!L.has(w)&&!/^[a-z]+$/.test(w)&&!GIVW.test(w)).length===0; };
  function whereL(C,FX,l,k){ const b=P.bare(l); if(!C.site){ const O=require('../sw/objects'), key=require('../sw/form').keyOf(l), r=key.key?O.stepsOf(C,key.key,key.pr):null; if(r&&r.known){ if(r.steps.indexOf(k)>=0) return k; const st=r.steps.filter(j=>j<k); if(st.length) return st[0]; if(r.given) return -1; if(r.steps.length) return r.steps[0]; } }
    if(/^\d+$/.test(l)){ const re=new RegExp('(?<![\\d.,₀-₉])'+l+'[₁₂]?[′″]|точк\\S*\\s+(?:\\d+, )*'+l+'(?![\\d,.])'), T=st=>[st.title].concat(st.goal,st.short,st.how).join(' '); if(re.test(T(FX.steps[k]))) return k; const j=FX.steps.findIndex(st=>re.test(T(st))); return j<0?null:j; }
    if(FX.steps[k].objs.some(x=>x===l||P.bare(x)===b)) return k;
    for(let j=0;j<FX.n;j++) if(FX.steps[j].objs.some(x=>x===l||P.bare(x)===b&&(!/[′″‴]/.test(l)||!/[′″‴]/.test(x)))) return j;
    if(new RegExp('(?<![A-Za-z])'+b.replace(/[^A-Za-z₀-₉ΣΓℓ]/g,'')+'(?![a-z₀-₉])').test(C.q.cond)) return -1; return null; }

  /* слова вопроса → шаг: текущий, если в нём есть хотя бы половина редких слов вопроса */
  /* основа без окончания: «сферу» и «сфера» — одно слово */
  const stem=w=>w.length<=6?w.slice(0,Math.max(4,w.length-1)):w.slice(0,6);
  function locate(FX,k,own){ const W=[...new Set(own.map(w=>F.low(w)).filter(w=>w.length>=4).map(stem))]; if(!W.length) return {j:k, s:1, cur:1};
    const T=FX.steps.map(st=>new Set(F.low([st.title].concat(st.goal,st.why,st.short,st.chk,st.err,st.how).join(' ')).split(/[^а-яa-z0-9]+/).filter(w=>w.length>=4).map(stem)));
    const df=w=>T.filter(x=>x.has(w)).length, wt=w=>{ const d=df(w); return d?Math.log(1+FX.n/d)+0.2:1.2; }, tot=W.reduce((a,w)=>a+wt(w),0), sc=T.map(x=>W.reduce((a,w)=>a+(x.has(w)?wt(w):0),0)/tot), mx=Math.max(...sc);
    if(sc[k]>=0.5||sc[k]>0&&sc[k]>=mx*0.7) return {j:k, s:sc[k], cur:sc[k]}; let b=sc.indexOf(mx); for(let j=k;j>=0;j--) if(sc[j]===mx){ b=j; break; } return {j:b, s:mx, cur:sc[k]}; }

  /* прошлый ответ — живой (lv) или прежнего пути (шаг, части и объекты анкеты) */
  const lastOf=mem=>{ if(!mem) return null; if(mem.lv) return mem.lv; if(mem.j==null) return null; const P0=(mem.parts||[]).filter(p=>p!=='what'), O0=(mem.objs||[]).map(b=>b.l).filter(Boolean); return {a:'step', p:P0[0]||null, j:mem.j, l:O0.length===1?O0[0]:null, c:[], w:[], old:true}; };
  /* РК3: в реплике назван объект (подпись, термин) или он выбран на чертеже — точнее отвечает сэндвич: его анкета знает, на каком шаге что строится */
  function named(inp,d){ const C=inp.C; if(C.site||!/^(step|value|next|re)$/.test(d.act)||d.named||d.badStep) return false; if(inp.sel&&/(^|\s)(это|этот|эта|эту|эти|этой|она|он|ее|его|вот)(\s|$)/.test(d.q)) return true;
    /* предмет вопроса есть на текущем шаге, а другой шаг не назван — речь о текущем: не отдаём прежнему пути, он уводит на шаг, где предмет появился впервые */
    if(!d.labels.length&&d.j==null&&d.own&&d.own.length&&locate(F.of(C),inp.k|0,d.own).cur>0) return false;
    try{ const f=RULES.understand(d.src,{C, k:inp.k|0, sel:inp.sel}); if(!f||f.intent==='other') return false; const O1=F.of(C).steps[inp.k|0].objs, N1=f.objs.filter(b=>b.l&&!b.deix); if(N1.length) return !(d.labels.length&&N1.length===1&&!(d.also&&d.also.length)&&d.labels.some(l=>O1.indexOf(l)>=0||/^(why|goal|chk|err|any)$/.test(d.part||'any')&&inStep(F.of(C).steps[inp.k|0],l)));   /* подпись текущего шага — отвечаем по нему сами */
      /* только термин («касательная», «опорные точки»): если он есть на текущем шаге — речь о нём */
      if(!f.objs.some(b=>b.term)) return false; const k=inp.k|0, z=locate(F.of(C),k,d.own&&d.own.length?d.own:d.subj||[]); return !(z.cur>0); }catch(e){ return false; } }
  function understand(text,C,k,mem){ const FX=F.of(C); return P.read(primes(text),{C, k, n:FX.n, last:lastOf(mem), own:ownOf(C,FX), cpt:CPTM}); }

  /* норма оформления — статья словаря курса (умный поиск по базе ядра), фразы с ответом на вопрос первыми */
  function norm(d){ const SM=require('../../tools/smart'); let r=null; try{ r=SM.lookup(d.q,{}); }catch(e){} const t=r&&r.topic; if(!t||r.decision==='unknown'||r.conf<0.6||!/^(gl|th|faq|norm):/.test(t.id)) return null; const u=SM.unit(t.id); if(!u||!u.text) return null;
    const W=d.q.split(' ').filter(w=>w.length>=4).map(w=>w.slice(0,5)), T=F.low(u.title+' '+u.text); if(!W.some(w=>T.indexOf(w)>=0)) return null; return u.title+'. '+S.take(F.sents(u.text),3,420).join(' '); }

  /* ДЗ 1–5 начертательной: второй судья утверждений (wbclaim.js по фактам dzfacts.js) → {v, fact} | null */
  function judged(text,C,k){ if(!C.site||C.site.kind==='wb') return null; const X=DZF.of(C,k); return X?CLAIM.verdictDz(primes(text),X.facts,X.alias):null; }
  /* прежние правила отвечают первыми; судья — где вердикта не было; оба ответили и спорят — вердикта нет */
  function answer(inp,d,cx,hard){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0));
    if(d.sure){ const s=d.sure, chk=s.v!=null; return {act:chk?'check':'step', part:chk?'chk':'why', j:k, do:chk?'check':'build', v:s.v, fact:1, text:s.text, leaks:[], lv:{a:'step', p:chk?'chk':'why', j:k, l:null, c:null, w:[], way:1}}; }
    const r=answer0(inp,d,cx,hard), w=d.badStep?null:judged(d.src||d.t||d.q,C,k); if(!w) return r;
    const said=r&&/^(Да|Нет)(?![а-яё])/i.exec(r.text); if(said&&(said[1].toLowerCase()==='да')===w.v) return r;
    const t=said?'Прямо «да» или «нет» здесь не скажу — сверь с самим шагом. '+S.take(FX.steps[k].goal,1,300).join(' '):(w.v?'Да, верно. ':'Нет, неверно. ')+w.fact.t;
    const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:1, why:[said?FX.steps[k].goal[0]:w.fact.t]}], concept:null},inp.mode==='watch'?'watch':'try'); if(!g.text) return r;
    return {act:said?'step':'check', part:'chk', j:k, do:said?'build':'check', v:said?null:w.v, fact:1, text:g.text, leaks:g.leaks||[], lv:{a:'step', p:'chk', j:k, l:null, c:null, w:[], way:1}}; }

  /* answer → {text, act, part, j, rung?, do, lv, regen} | null (не наш вопрос — прежний путь) ; hard — прежний путь не ответил: отвечаем про шаг в любом случае */
  function answer0(inp,d,cx,hard){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), mode=inp.mode==='watch'?'watch':'try', mem=cx.mem, lv=lastOf(mem), sid=String(inp.sid||'anon'), key=FX.key+'|'+k, prevT=lastText(sid,key), seed=prevT.length+k+(cx.prev|0);
    const rungAt=(j,hold)=>M.rungOf(j,{k, mode, prev:cx.prev, p:cx.p, attempted:cx.attempted, hold});
    const near=lv&&lv.j!=null&&lv.j<FX.n?lv.j:null, calm=d.angry?S.pickOne(S.CALM,seed)+' ':'';
    /* страж: ступень шага j; открытое нами — не утечка */
    const pass=(text,used,j,rung,x)=>{ const f={steps:[{j, when:j<k?'past':j>k?'next':'now', rung, why:used||[]}], concept:null}, g=M.guard(text,C,k,f,mode); return g.text&&g.text.replace(/\s+/g,'').length>=text.replace(/\s+/g,'').length*0.45?Object.assign({text:g.text, leaks:g.leaks},x):null; };
    const mk=(r,x)=>r?Object.assign({act:d.act, part:null, j:k, do:'build', leaks:[]},x,{text:r.text, leaks:r.leaks||[]}):null;
    const more=cx.hint?' Всё ещё неясно — нажми «'+cx.hint+'» под ответом: подсказка скажет больше.':'';
    const lvOf=x=>Object.assign({a:d.act, p:null, j:k, l:null, c:null, w:[]},x);
    const fresh=t=>!prevT.some(p=>TK.same(p,t));

    /* шаг j, часть part; тот же ответ второй раз подряд не даём — следующий способ */
    const stepAns=(j,part,l,o2)=>{ o2=o2||{}; const how=part==='how', rung=rungAt(j,!how&&!(cx.prev<1)), r=S.step(FX,j,part,rung,{k, l, seed, next:j<FX.n-1, else:/(не по другому|почему нельзя|нельзя (просто|сразу)|а не )/.test(d.q)}); let tx=calm+r.text, us=r.used.slice(); for(const p2 of d.also||[]){ const r2=S.step(FX,j,p2,rung,{k, l, seed, next:false}), T2=r2.used.filter(x=>tx.indexOf(F.dot(x).slice(0,60))<0).slice(0,1); if(T2.length&&tx.length+T2[0].length<620){ tx+=' '+(p2==='why'?'Почему так: ':p2==='chk'?'Как проверить: ':p2==='err'?'Где ошибаются: ':'')+(p2==='why'||p2==='chk'||p2==='err'?S.lc(T2[0]):T2[0]); us=us.concat(T2); } }
      const g=pass(tx,us,j,rung);
      if(g&&fresh(g.text)) return mk(g,{act:'step', part, j, rung, how, lv:lvOf({a:'step', p:part, j, l:l||null, w:[]})});
      return againAns(j,how&&rung>=3?'more':'again',part,lv&&lv.w||[]); };
    const againAns=(j,kind,part,used)=>{ const deeper=kind==='more'&&part==='how', rung=rungAt(j,!deeper); let ways=S.wayOrder(kind,used), last=null; if(deeper){ const r=S.step(FX,j,'how',rung,{k, seed}), g=pass(calm+r.text,r.used,j,rung); if(g&&fresh(g.text)) return mk(g,{act:'re', part:'how', j, rung, how:true, lv:lvOf({a:'re', p:'how', j, w:used})}); }
      /* подробнее уже некуда: всё построение шага сказано — не ходим по кругу, а спрашиваем, где застрял */
      if(deeper&&rung>=3){ const c=FX.steps[j].chk, g=pass('Это уже всё построение шага. Напиши, на каком месте застрял, — разберу только его.'+(c.length?' А что уже готово, проверь так: '+S.lc(c[0]):''),c,j,rung); if(g&&fresh(g.text)) return mk(g,{act:'re', part:'how', j, rung, way:'more', lv:lvOf({a:'re', p:'how', j, w:used})}); }
      for(const w of ways){ const r=S.again(FX,j,w,part,rung,{k, seed, calm:!!calm, seen:prevT}), g=pass(calm+r.text+(used.length&&!d.angry&&kind!=='short'?more:''),r.used,j,rung); if(!g) continue; const y=mk(g,{act:'re', part, j, rung, way:w, lv:lvOf({a:'re', p:part||null, j, w:used.concat(w).slice(-5)})}); if(fresh(g.text)) return y; last=last||y; }
      return last; };

    /* конкретный вопрос о действии на текущем шаге («куда циркуль», «что соединять», «почему так», «проще», «я сделал так, верно?») — ответ из карты шага (acts.js), а не пересказ */
    /* сравнение двух понятий; РК3 — вопрос о шаге из самой задачи, раньше угадывания хода (rk3.js сам отсеивает просьбы, понятия и чужие темы) */
    const hf=!d.badStep&&K.hf(d.src||d.t||d.q); if(hf){ const g=pass(calm+hf,[hf],k,1); if(g) return mk(g,{act:'check', part:'chk', do:'check', v:false, fact:1, lv:lvOf({a:'step', p:'chk', way:1})}); }
    const cmp=CMP.answer(d.src||d.t||d.q); if(cmp){ const g=pass(cmp.text,[cmp.text],k,1); if(g) return mk(g,{act:'concept', do:'concept', lv:lvOf({a:'off'})}); }
    const org=SITE.answer(d.src||d.t||d.q); if(org){ const g=pass(org.text,[org.text],k,1); if(g&&fresh(g.text)) return mk(g,{act:'concept', do:'concept', lv:lvOf({a:'off'})}); }
    const mine=!d.badStep&&!/^(give|off|where|ack|next)$/.test(d.act)&&!(d.claim&&d.claim.kind==='coord')&&!(near!=null&&near!==k&&d.bareq);
    const card=(y)=>{ const g=y&&pass(calm+y.text,[y.text],k,1), part=y&&(y.intent==='why'||y.intent==='explain'||y.intent==='simple'?'why':y.intent==='check'||y.intent==='claim'?'chk':'how');
      return g&&fresh(g.text)?mk(g,{act:y.intent==='claim'?'check':'step', part, do:y.intent==='claim'?'check':'build', v:y.v, fact:1, lv:lvOf({a:'step', p:part, way:1})}):null; };
    /* понятие, «дальше», «вне курса», сверка — у них свои ветки; у сверки карта берёт только доказанный вердикт */
    if(!C.site&&!d.badStep&&!/^(off|concept|next|need|ack|where)$/.test(d.act)){ const y=ACTS.reply(d.src||d.t||d.q,C,k,{strict:!!(d.claim||d.act==='check')});
      /* «да» карты уступает сверке ядра, когда ядро само может решить утверждение */
      const core=y&&y.v===true&&d.claim?K.verdict(d.claim,{C,k,FX,text:d.t}):null;
      const x=y&&(y.v===false||y.v===true&&(!core||core.v==null)||!d.claim&&d.act!=='check')&&card(y); if(x) return x; }
    if(mine&&C.site){ const x=card(ACTS.reply(d.src||d.t||d.q,C,k)); if(x) return x; }
    /* вопрос или утверждение по сути метода — прямой ответ, а не пересказ шага (ways.js) */
    if(!/^(give|value|off|where|ack|next|need)$/.test(d.act)&&!(d.claim&&d.claim.kind==='coord')){ const y=WAYS.find(d.src||d.t||d.q,C), g=y&&pass(calm+y.text,[y.text],k,1); if(g&&fresh(g.text)) return mk(g,{act:y.v==null?'step':'check', part:y.v==null?'why':'chk', do:y.v==null?'build':'check', v:y.v, fact:1, lv:lvOf({a:'step', p:'why', way:1})});
      /* тот же вопрос второй раз или «это из-за неё?» сразу после такого ответа — не «не понял», а то же самое короче */
      const pv=prevT[prevT.length-1]||'', t0=y?y.text:d.act==='huh'&&lv&&lv.way?pv:'', sh=F.sents(t0).filter(x=>!/^(Да, верно|Нет, неверно|Всё о том же)/.test(x)).slice(0,1).join(' '), g2=sh&&pass('Всё о том же: '+S.lc(sh)+' Если застрял на другом — напиши, на чём именно.',[sh],k,1); if(g2&&fresh(g2.text)) return mk(g2,{act:'step', part:'why', fact:1, lv:lvOf({a:'step', p:'why', way:1})}); }
    if(mine&&(d.j==null||d.j===k)&&!d.claim&&d.act!=='check'&&d.act!=='need'){ const x=card(ACTS.ask(d.src||d.t||d.q,C,k)); if(x) return x; }
    if(d.act==='pass'||!hard&&named(inp,d)) return null;
    if(d.norm&&!hard){ const st=FX.steps[k], own=F.low([st.title].concat(st.short).join(' ')), hit=d.q.split(' ').filter(w=>w.length>=5&&/(штрих|формат|рамк|штамп|надпис|толщин|шрифт|масштаб|стрелк)/.test(w)).some(w=>own.indexOf(w.slice(0,5))>=0); const t=hit&&d.act==='step'?null:norm(d), g=t&&pass(t,[t],k,1); if(g&&fresh(g.text)) return mk(g,{act:'concept', do:'concept', lv:lvOf({a:'off'})}); }
    const back='Вернёмся к задаче — сейчас шаг '+(FX.steps[k].title?S.quote(FX.steps[k].title).replace(/^\s*—\s*/,''):'«'+short(FX.steps[k].goal[0])+'»')+'.';
    if(d.act==='off') return mk({text:(d.org?'Это не по курсу: про сроки, баллы и пары лучше спросить у преподавателя.':S.pickOne(OFF,seed))+' '+back},{act:'off', do:'unknown', lv:lvOf({a:'off'})});
    /* опоры нет: ни части, ни хода, ни слов задачи — честно сказать, а не читать лекцию */
    if(d.act==='huh') return mk({text:S.pickOne(HUH,seed)+' '+back+' Могу объяснить, зачем он, как его построить или как проверить.'},{act:'huh', do:'unknown', lv:lvOf({a:'off'})});
    if(d.act==='give'){ if(d.numb&&!hard&&named(inp,Object.assign({},d,{act:'value'}))) return null; const g=FX.steps[k].goal, r=pass(calm+S.pickOne(NOANS,seed)+' '+S.take(g,2,330).join(' '),g,k,1); return mk(r||{text:NOANS[0]+' Давай по шагам: попробуй этот шаг сам или возьми подсказку.'},{act:'give', do:'refuse', lv:lvOf({a:'give', p:'any'})}); }
    if(d.act==='where'){ const r=pass('Ты на шаге '+(k+1)+' из '+FX.n+S.quote(FX.steps[k].title)+'. '+S.take(FX.steps[k].goal,1,300).join(' '),FX.steps[k].goal,k,1); return mk(r,{act:'where', part:'what', lv:lvOf({p:'what'})}); }
    if(d.act==='ack'){ const n=FX.steps[k]; const t=S.pickOne(['Отлично! ','Хорошо! ','Супер! '],seed)+(n.chk.length?'Проверь себя и иди дальше: '+S.lc(n.chk[0]):'Попробуй сделать шаг сам, а я рядом.'); const r=pass(t,n.chk,k,1); return mk(r||{text:'Отлично! Попробуй сделать шаг сам, а я рядом.'},{act:'ack', part:'chk', lv:lvOf({p:'chk'})}); }
    if(d.act==='next'){ if(k>=FX.n-1){ const c=FX.steps[k].chk, r=pass('Это последний шаг. Проверь себя: '+S.lc(c[0]||FX.steps[k].goal[0])+' Сошлось — задача готова, обводи.',c.concat(FX.steps[k].goal),k,1); return mk(r,{act:'next', part:'chk', lv:lvOf({p:'chk'})}); }
      const nx=FX.steps[k+1], G=nx.goal.filter(s=>!/\d+(?:,\d+)?\s*(мм|°)|\d,\d/.test(s)), g=G.length?G:[F.dot(nx.title||'следующее построение')], r=pass('Дальше шаг '+(k+2)+S.quote(nx.title)+'. '+S.take(g,2,360).join(' ')+' Сначала закончи и проверь текущий шаг.',g,k+1,1); return mk(r,{act:'next', part:'goal', j:k+1, lv:lvOf({p:'goal', j:k+1})}); }
    if(d.act==='value'){ const rung=rungAt(k,true), r=S.value(FX,k,Math.max(1,rung),{seed}), g=pass(calm+r.text,r.used,k,rung); if(g&&fresh(g.text)) return mk(g,{part:'value', lv:lvOf({p:'how'})}); return againAns(k,'other','how',lv&&lv.w||[]); }
    if(d.act==='need'||d.act==='check'){ const cc={C, k, FX, text:d.t}, r=d.act==='need'?d.pt&&K.point(cc,d.pt===true?null:d.pt)||K.need(cc,false):K.verdict(d.claim,cc), g=r.own?{text:calm+r.text,leaks:[]}:pass(calm+r.text,r.used,r.j==null?k:r.j,1);   /* r.own — проверка точек с номерами: чисел расчёта в тексте нет, страж спутал бы номер точки с числом ответа */
      return mk(g||{text:r.v===true?'Да, верно.':r.v===false?'Нет, неверно — перепроверь построение этого шага.':'Напиши, что куда легло: какие линии провёл и что с чем совпало, — тогда сверю.'},{act:r.v==null?'need':'check', part:'chk', do:'check', v:r.v, j:r.j==null?k:r.j, why:r.why, lv:lvOf({a:r.v==null?'need':'check', p:'why', j:r.j==null?k:r.j})}); }
    if(d.act==='concept'){ const Cs=(d.cpts||[]).map(CPTM.byId).filter(c=>c&&String(c.text||'').trim()); if(!Cs.length){ if(!hard&&d.fake) return null; return d.sym?symbol(d.sym):unknownCpt(d.fake); }
      if(d.here){ const c=Cs[0], K1=CPTM.toks(c.title).map(CPTM.stem).filter(w=>w.length>=3); let s0=null, hj=k; for(let i=0;i<=k&&!s0;i++){ const st=FX.steps[k-i]; s0=st.goal.concat(st.why,st.short,st.how,st.chk).find(s=>s.length<=260&&K1.length&&F.low(s).split(/[^а-я]+/).some(w=>w.indexOf(K1[0])===0&&!ADJ.test(w))); if(s0) hj=k-i; }
        const g=pass(s0?(hj<k?'Это было на шаге '+(hj+1)+'. ':'')+s0:'На этом шаге отдельно не названо, поэтому точное место не скажу — чертежа я не вижу. '+first(c.text),[s0||c.text],hj,s0?rungAt(hj,true):1); if(g) return mk(g,{act:'concept', do:'concept', j:hj, lv:lvOf({a:'concept', c:[c.id]})}); }
      const two=Cs.length>1, tx=Cs.map(c=>two?dash({title:c.title, text:F.sents(c.text).slice(0,2).join(' ')}):dash({title:c.title, text:F.sents(c.text).slice(0,3).join(' ')})), ks=String(Cs[0].key||'').split(/\s+/).filter(x=>x.length>=4), inS=!two&&ks.length?FX.steps[k].goal.concat(FX.steps[k].why).find(s=>s.length<=220&&ks.every(x=>F.low(s).split(/[^а-яa-z0-9]+/).some(w=>w.indexOf(x)===0&&(!ADJ.test(w)||ADJ.test(F.low(Cs[0].title).split(' ').find(y=>y.indexOf(x)===0)||''))))):null;
      const raw=tx.join(' ')+(d.miss?' Второго слова в моём словаре нет — сравнить не возьмусь.':'')+(inS?' '+inS:''), g=pass(raw,Cs.map(c=>c.title+' '+c.text).concat(inS||[]),k,1); if(!g) return null;
      const x={act:'concept', do:'concept', lv:lvOf({a:'concept', c:Cs.map(c=>c.id).slice(0,2)})}; return fresh(g.text)?mk(g,x):cptAgain(Cs[0]); }
    /* понятия нет в словаре, но слово есть в самой задаче («раструб») — фраза задачи; иначе честное «не знаю» */
    function unknownCpt(x){ const W=CPTM.toks(x||'').filter(w=>w.length>=4).map(CPTM.stem); let hitS=null, hj=k; if(W.length) for(let i=0;i<=k&&!hitS;i++){ const j=k-i, st=FX.steps[j]; hitS=st.goal.concat(st.why,st.short).find(s=>s.length<=260&&W.every(w=>F.low(s).indexOf(w)>=0)); if(hitS) hj=j; } if(!hitS&&W.length) hitS=F.sents(F.strip(C.q.cond)).find(s=>s.length<=260&&W.every(w=>F.low(s).indexOf(w)>=0))||null;
      if(!hitS){ const own=require('./which').mentioned(C,k,inp.text); if(own.length){ const st=FX.steps[k], all=st.goal.concat(st.why,st.short,st.how,st.chk,F.sents(F.strip(C.q.cond))).filter(s=>s&&s.length<=260); hitS=all.find(s=>own.some(w=>F.low(s).indexOf(w)>=0))||st.goal[0]||null; hj=k; } }
      const g=pass(hitS?'Отдельного определения у меня нет, не знаю точной формулировки. В этой задаче о нём сказано так. '+hitS:'Такого понятия в моих материалах по курсу нет — не знаю и выдумывать не буду. '+back,hitS?[hitS]:[],hj,1); return mk(g,{act:'concept', do:'concept', fake:true, lv:lvOf({a:'off'})}); }
    /* «чё за бета»: греческая буква — объект задачи; фраза шага или условия с ней */
    function symbol(y){ let hitS=null, hj=k; for(let i=0;i<=k&&!hitS;i++){ const st=FX.steps[k-i]; hitS=st.goal.concat(st.why,st.short).find(s=>s.length<=260&&s.indexOf(y)>=0); if(hitS) hj=k-i; } if(!hitS) hitS=F.sents(F.strip(C.q.cond)).find(s=>s.length<=300&&s.indexOf(y)>=0)||null;
      const g=pass(hitS?y+' — обозначение из этой задачи. '+hitS:'На твоём шаге '+y+' ещё не встречалась — не знаю, где ты её увидел. '+back,hitS?[hitS]:[],hj,1); return mk(g,{act:'concept', do:'concept', lv:lvOf({a:'off'})}); }
    function cptAgain(c){ const ST=F.sents(c.text), st={title:c.title, short:[c.text], goal:[c.title]}; const V=['Давай проще. '+F.cap(S.lifeOf(st,c.title))+'. '+c.title.replace(/\s*\(.*\)$/,'')+' — '+S.lc(ST[0]),dash({title:c.title, text:ST[0]})+(ST[1]?' '+ST[1]:'')+' Найди её на своём чертеже и проверь это свойство.'];
      for(const t of V){ const g=pass(t,[c.text],k,1); if(g&&fresh(g.text)) return mk(g,{act:'concept', do:'concept', lv:lvOf({a:'concept', c:[c.id]})}); } return null; }
    if(d.act==='re'){ if(lv&&lv.a==='concept'&&lv.c&&lv.c.length){ const c=CPTM.byId(lv.c[0]), r=c&&cptAgain(c); if(r) return r; }
      const j=near!=null&&(lv.a==='step'||lv.a==='re'||lv.a==='next')?near:k; return againAns(j,d.kind==='wrong'?'wrong':d.kind,d.part||lv&&lv.p||null,lv&&lv.w||[]); }

    /* вопрос о шаге: объект, шаг прошлого ответа или текущий */
    let j=d.j, part=d.part||'any', l=null; const cont=/^(а|и|ну а|но|там|тогда)(\s|$)|(^|\s)(она|он|оно|ее|его|их|там|такое|из-за чего)(\s|$)/.test(d.q), here=/(этот шаг|этом шаге|на шаге|текущ|сейчас|тут|здесь|вернемся|этого шага)/.test(d.q), deic=here||/(^|\s)(это|этот|эта|эту|этой|этом|этого|эти|так)(\s|$)/.test(d.q);
    const LB=d.labels.filter(x=>/^(?:\d{1,2}$|[A-ZΣΓℓa-z][₀-₉]*[′″‴]?|\d{1,2}[′″]|(?:[A-Z][₀-₉]*[′″‴]?){2,3})$/.test(x)&&!/^[xyz]$/.test(x));
    if(LB.length&&!d.named){ const w=whereL(C,FX,LB[0],k); if(!C.site&&d.own&&d.own.length&&!hard) return null;
      if(w===-1&&/^(what|any|how)$/.test(part)&&!hard&&aboutGiven(d.q,LB[0])){ const st=FX.steps[k], us=st.goal.concat(st.why).find(s=>s.indexOf(LB[0])>=0||s.indexOf(P.bare(LB[0]))>=0), g=pass(LB[0]+' задано условием — строить не нужно, оно уже есть на чертеже.'+(us?' На этом шаге: '+S.lc(us):' '+S.take(st.goal,1,300).join(' ')),st.goal.concat(st.why),k,1); if(g&&fresh(g.text)) return mk(g,{act:'step', part:'what', do:'given', lv:lvOf({a:'step', p:'what', l:LB[0]})}); }
      if(w!=null&&w>=0) j=w!==k&&inStep(FX.steps[k],LB[0])?k:w; l=w===-1?null:LB[0]; if(part==='any') part='what'; }
    else if(!d.named){ if(near!=null&&lv.a!=='off'&&(cont||lv.a==='next')&&!here&&(d.bareq||!d.own.length)){ j=near; if(lv.l&&/(^|\s)(она|он|оно|ее|его)(\s|$)/.test(d.q)) l=lv.l; if(part==='any'&&lv.p&&lv.a==='step') part=lv.p; }
      else if(d.own&&d.own.length&&hard){ const z=locate(FX,k,d.own); if(!deic&&!z.cur&&z.j<k&&z.s>=0.75) j=z.j; }
      else if(d.own&&d.own.length){ const z=locate(FX,k,d.own); if(!C.site&&!(deic&&z.cur!==0&&z.j===k)) return null; if(z.j===k||z.cur>0) j=k; else if(z.j<=k&&d.own.some(w=>P.STUDY.test(w))&&(z.s>=0.6&&d.own.length>=2||z.s>=0.9)) j=z.j; else if(z.j<k&&!C.site) return null; else if(z.j<k) j=k; else if(z.j>k){ const tt=F.low(FX.steps[z.j].title); if(!(z.s>=0.9&&!z.cur&&d.own.some(w=>P.STUDY.test(w)&&tt.indexOf(F.low(w).slice(0,6))>=0))) return null; j=z.j; }   /* будущий шаг — только если предмет вопроса назван в его заголовке */ else if(z.s<0.34||!deic) return null; } }
    if(d.badStep){ const g=pass('В этой задаче '+FX.n+' '+(FX.n%10===1&&FX.n!==11?'шаг':FX.n%10>=2&&FX.n%10<=4&&!(FX.n>=12&&FX.n<=14)?'шага':'шагов')+', шага '+d.badStep+' нет. Сейчас шаг '+(k+1)+S.quote(FX.steps[k].title)+'. '+S.take(FX.steps[k].goal,1,300).join(' '),FX.steps[k].goal,k,1); return mk(g,{act:'where', lv:lvOf({p:'any'})}); }
    return stepAns(j,part,l); }

  /* разговор (follow.js): реплика вслед понимается через прошлые, сказанное второй раз не выдаётся. Без предыстории ответ прежний. → новый текст | null */
  function talk(inp,main){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), sid=String(inp.sid||'anon'), key=FX.key+'|'+k, text=String(inp.text||''), x=hist.get(sid,key), L=x?x.L:[];
    const note=(a,alt)=>{ const st=main.ui&&main.ui.ask&&main.ui.ask.live; hist.put(sid,key,Object.assign(FW.remember(C,k,FX,text,a,L[L.length-1]),YN.loose(text,C),{words:YN.words(text,C),j:st&&Number.isInteger(st.step)?st.step:null, alt:!!alt, cpt:!!(main.ui&&main.ui.ask&&(main.ui.ask.do==='concept'||st&&st.act==='concept'))})); };
    if(!L.length){ note(main.text); return null; }
    let out=null; try{ out=reply(inp,main,{C,FX,k,text,L}); }finally{ note(out&&out.text||main.text,!!out); } return out; }
  function reply(inp,main,x){ const {C,FX,k,text,L}=x, before=L.map(h=>h.a), mode=inp.mode==='watch'?'watch':'try', rung=Math.max(1,main.rung|0), d=understand(text,C,k,null), q=F.low(text), prev=L[L.length-1];
    const pass=(t,used,j)=>{ const g=M.guard(t,C,k,{steps:[{j:j==null?k:j, when:j<k?'past':'now', rung, why:used}], concept:null},mode); return g.text&&g.text.replace(/\s+/g,'').length>=t.replace(/\s+/g,'').length*0.7?g.text:null; };
    const follow=FW.isFollow(text), kind=FW.kindOf(text), ask=main.ui&&main.ui.ask||{}, live=ask.live||{}, blind=follow&&/^(Да|Нет)(?![а-яё])/.test(main.text)&&FW.elliptic(text), verdict=!blind&&/^(Да|Нет)(?![а-яё])/.test(main.text);
    /* отказ, «вне курса», «дальше», «другими словами», понятие сами меняют фразу: заменяем только дословный повтор */
    /* «кто ты», «что такое фронталь» и «а фронталь» после определения — не про прошлый ответ */
    if(/^(greet|meta)$/.test(main.intent||'')||!FW.repeats(main.text,before)&&(d.act==='concept'||live.act==='concept')&&(prev.cpt||/что так|что значит|что это|это что|определени/.test(q))) return null;
    const nm=FW.named(text,L); if(nm&&!verdict){ const p=primes(nm), r=ACTS.reply(p,C,k), w=r&&r.v!=null?{v:r.v, t:r.text}:(j=>j&&{v:j.v, t:(j.v?'Да, верно. ':'Нет, неверно. ')+j.fact.t})(judged(p,C,k)); const g=w&&pass(w.t,[w.t]); if(g) return {text:g, kind:'sum'}; }
    const own=/^(re|give|off|where|ack|next)$/.test(d.act)&&kind==='what'||/^(give|off|where)$/.test(d.act)||kind==='what'&&/^(chk|how|err)$/.test(d.part||'')&&!/^(а|и) /.test(q)||/^(refuse|unknown)$/.test(ask.do||'')&&live.act!=null&&/^(give|off)$/.test(live.act), rep=blind||FW.repeats(main.text,before,own?1:0.6);
    const fallback=follow&&/^Без этого не сделать следующий шаг[^.]*\.$/.test(main.text.trim())||/Не понял вопрос|Не уверен, что понял|Уточни, о чём|такого понятия|нажми «|выбери шаг/i.test(main.text)||(ask.do==='unknown'||ask.do==='clarify')&&!own;
    /* вперёд по шагам разговором не водим */
    const num=/(\d{1,2})\s*-?\S{0,3} шаг|шаг\S* (\d{1,2})/.exec(q), far=/последн\S* шаг|что (будет )?на следующ|в конце (задачи|всего)/.test(q)||num&&+(num[1]||num[2])>k+1;
    if(far&&(follow||/а потом/.test(q))) return {text:pick(['Вперёд не забегаю: сначала доделай этот шаг. ','Дальше расскажу, когда дойдёшь: пока этот шаг. ','Следующие шаги открываются по порядку. '],before)+S.take(FX.steps[k].goal,1,300).join(' ')};
    const ask4=()=>({text:FW.stuck(before)});
    if(!follow&&/^(спасибо|спс|понял|понятно|ясно|ок|окей|ага)(?![а-я])/.test(q)) return null;
    /* просьба ответа и числа — отказ прежний, но не теми же словами */
    if(/^(give|value)$/.test(d.act)&&!(follow&&/^(why|from|whatif|view|view2|count)$/.test(kind))||ask.do==='refuse'){ if(!rep) return null; const a=FW.answer({text,hist:L,C,k,FX,rung,pass,kind:'next'});
      return a?{text:pick(['Готовый ответ не назову: он получается построением на чертеже. ','Готовый ответ не скажу — число выйдет на твоём чертеже. ','Готовый ответ не назову, зато скажу, на что опереться. '],before)+a.text.replace(/^Дальше на этом же шаге\. /,''), used:a.used}:ask4(); }
    if(own&&!rep) return null;
    /* «а если …?» — не «верно ли»: объяснение верное, а «да / нет» перед ним лишнее */
    if(verdict&&kind==='whatif'&&!rep){ const t=main.text.replace(/^(Да, верно|Нет, неверно)\.\s*/,''); if(t.length>40&&!FW.repeats(t,before,0.5)) return {text:t, kind}; }
    /* прошлый ответ был про другой шаг («что было на шаге 3» → «а почему?») — его ведёт прежний путь */
    if(!rep&&!fallback&&(prev.j!=null&&prev.j!==k||live.step!=null&&live.step!==k)) return null;
    /* повтор: сначала то из прежнего ответа, чего ещё не говорили */
    const rest=rep&&!blind?main.text.split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z0-9])|\s+(?=\d\)\s)/).map(s=>s.replace(/^\s*\d\)\s*/,'').trim()).filter(s=>s.length>=25&&!/^(Давай по порядку|Без этого не сделать|Скажи, если|Не сходится|Попробуй)/.test(s)&&!before.some(b=>F.low(b).indexOf(F.low(s).replace(/^давай по порядку\.\s*|[.!?]+$/g,'').slice(0,70))>=0)&&!FW.repeats(s,before,0.5)).join(' '):'';
    if(rest.length>=40&&(!follow||/^(what|which|why)$/.test(kind))) return {text:rest};
    if(!follow){ if(!rep) return null; const a=FW.answer({text,hist:L,C,k,FX,rung,pass,kind,part:d.part}); return a||ask4(); }
    /* доказанный «да / нет» на вопрос-проверку и ответ «где ошибаются» на «а если не так» остаются */
    if(!rep&&!fallback&&(verdict&&/^(what|sum|count)$/.test(kind)||kind==='whatif'&&live.part==='err'||kind==='what'&&/^(chk|err)$/.test(d.part||'')&&live.part===d.part||kind==='why'&&live.part==='why'&&!prev.alt&&!FW.terms(text).length&&!/(^| )именно (им|ей|она|он|они)( |$)/.test(q)&&!/следующий шаг/.test(main.text)&&FX.steps[k].why.some(w=>{ const h=F.low(w).slice(0,60); return F.low(main.text).indexOf(h)>=0&&!before.some(b=>F.low(b).indexOf(h)>=0); })||/теорем|как называ/.test(q)&&!/теорем/i.test(before.join(' '))||d.act==='next'&&!/^(а|ну а|и)( |$)/.test(q))) return null;
    /* в реплике назван свой предмет («а глубина?», «а b чем станет?») и прежний ответ о нём, не повтор и не общая фраза — он и остаётся */
    /* билеты РК3: у них свои ответы на «почему» и «а если» — меняем только повтор и отказ */
    if(!C.site&&!rep&&!fallback) return null;
    if(!rep&&!fallback&&!verdict&&FW.about(text,main.text,kind)) return null;
    const a=FW.answer({text,hist:L,C,k,FX,rung,pass,kind, main:rep||fallback||verdict&&/^(whatif|why|view|view2|from)$/.test(kind)?null:{t:main.text, fact:live.fact}});
    if(a) return a.main?null:a; return rep||fallback?ask4():null; }
  const pick=(A,before)=>A.find(t=>!FW.repeats(t,before,0.4)&&!before.some(b=>b.indexOf(t.trim())===0))||A[before.length%A.length];
  /* прежний путь не ответил или ответил не о том: справка без слов вопроса, уточнение, «не знаю», «не по курсу» на вопрос по курсу */
  function weak(r,d){ const a=r&&r.ui&&r.ui.ask||{}, t=String(r&&r.text||''); if(!t) return true;
    if(a.do==='build'||a.do==='given'||a.do==='concept'||a.do==='check') return false;
    if(a.do==='refuse') return d.act!=='give'&&d.act!=='value'; if(a.do==='unknown'||a.do==='clarify'||a.do==='hint'||a.do==='offer') return true;
    const W=[...new Set((d.own||[]).filter(w=>w.length>=4).map(w=>w.slice(0,5)))]; if(!W.length) return true; const T=F.low(t+' '+(a.topic&&a.topic.title||'')); return W.filter(w=>T.indexOf(w)>=0).length/W.length<0.6; }
  /* ответ прежнего пути — без служебных меток «Это текущий шаг 2. Коротко: … Как: …» */
  const polish=t=>String(t||'').replace(/(^|[.!?]\s+)Это текущий шаг \d+\.\s*/g,'$1').replace(/Это шаг (\d+) — он уже пройден\.\s*/g,'Это было на шаге $1. ').replace(/(^|[.!?]\s+)(Коротко|Идея|Как|Проще говоря):\s+(\S)/g,(m,a,b,c)=>a+F.cap(c)).replace(/(^|[.!?]\s+)Почему:\s+(\S)/g,(m,a,c)=>a+F.cap(c)).trim();
  /* судья по фактам шагов (yn.js) поверх ответа любого пути: у ответа нет вердикта — даём свой; вердикт совпал — ответ не меняем; спорят — «да» и «нет» не говорим → новый текст | null */
  function yn(inp,r){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), y=YN.judge(String(inp.text||'').slice(0,300),C,k); if(!y) return null;
    const said=/^(Да|Нет)(?![а-яё])/i.exec(r.text); if(said&&(said[1].toLowerCase()==='да')===y.v&&(!y.fact.key||y.fact.key.test(r.text))) return null;
    /* слова похожи на фразу шага (check.words) — догадка; записанный факт её сильнее */
    if(said&&/^(Да, верно, так и делают|Нет, так неверно)/.test(r.text)&&(said[1].toLowerCase()==='да')!==y.v) return {text:ownLetters(y.text,C), v:y.v};
    const agree=said&&(said[1].toLowerCase()==='да')===y.v; if(agree) return {text:ownLetters(y.text,C), v:y.v};
    const t=said?'Прямо «да» или «нет» здесь не скажу — сверь с самим шагом. '+S.take(FX.steps[k].goal,1,300).join(' '):y.text;
    const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:1, why:[y.fact.t,FX.steps[k].goal[0]]}], concept:null},inp.mode==='watch'?'watch':'try'); if(!g.text) return null;
    keep(String(inp.sid||'anon'),FX.key+'|'+k,g.text); return {text:ownLetters(g.text,C), v:said?null:y.v}; }
  /* ответ по делу (point.js) поверх ответа любого пути: тот не о вопросе, а на шаге есть фраза о нём → новый текст | null */
  function point(inp,r){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), text=String(inp.text||'').slice(0,300), a=r.ui&&r.ui.ask||{}, L0=a.live||{};
    if(/^(give|off|where|ack|next|value)$/.test(L0.act||'')||/^(answer|off)$/.test(a.intent||'')||/^(refuse|given)$/.test(a.do||'')||/^(greet|meta)$/.test(r.intent||'')) return null;
    const d=understand(text,C,k,null), h=hist.get(String(inp.sid||'anon'),FX.key+'|'+k), again=!!(h&&h.L.length>1);   /* talk уже записал эту реплику: больше одной — разговор идёт */
    if(again&&FW.isFollow(text)||/^(re|give|off|where|ack|next)$/.test(d.act)||d.named||d.badStep||d.claim&&d.claim.kind==='coord') return null;
    const Z=C.q.steps&&C.q.steps[k]||{}, FS=Z.t?Object.assign({},FX,{steps:FX.steps.map((x,j)=>j===k?Object.assign({},x,{say:POINT.plain(Z.t)}):x)}):FX;
    const y=POINT.find(text,FS,k,{text:r.text, fact:!!L0.fact, concept:a.do==='concept'||L0.act==='concept', step:L0.step, again}); if(!y) return null;
    const g=M.guard(y.text,C,k,{steps:[{j:y.j, when:y.j<k?'past':'now', rung:Math.max(1,r.rung|0), why:y.used}], concept:null},inp.mode==='watch'?'watch':'try'); if(!g.text||g.text.replace(/\s+/g,'').length<y.text.replace(/\s+/g,'').length*0.9) return null;
    keep(String(inp.sid||'anon'),FX.key+'|'+k,g.text); return {text:ownLetters(g.text,C), j:y.j}; }
  /* понятия и разговор поверх ответа любого пути → новый текст | null. Ответ, где уже названо спрошенное, не трогаем */
  const stemW=w=>w.length<=4?w:w.slice(0,Math.max(4,w.length-2));
  const GR={гамм:'γ',сигм:'σ',альф:'α',бет:'β'};
  const has=(t,x)=>{ const T=F.low(t).replace(/[γσαβ]/g,c=>' '+Object.keys(GR).find(k=>GR[k]===c)+' '); return F.low(x).split(/[^а-яa-z0-9₀-₉]+/).filter(w=>w.length>=3||/^[a-z]/.test(w)).every(w=>T.indexOf(stemW(w))>=0); };
  function fill(inp,r){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), text=String(inp.text||'').slice(0,300), a=r.ui&&r.ui.ask||{};
    if(/^(give|off|where|ack|value)$/.test(a.live&&a.live.act||'')||/^(refuse|given)$/.test(a.do||'')||/^(greet|meta)$/.test(r.intent||'')) return null;
    const sid=String(inp.sid||'anon'), h=hist.get(sid,FX.key+'|'+k), L=h?h.L:[], before=L.slice(0,-1).map(x=>x.a), st=FX.steps[k];
    const out=(t,used)=>{ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:Math.max(1,r.rung|0), why:used}], concept:null},inp.mode==='watch'?'watch':'try'); if(!g.text||g.text.replace(/\s+/g,'').length<t.replace(/\s+/g,'').length*0.9) return null;
      keep(sid,FX.key+'|'+k,g.text); if(L.length) L[L.length-1].a=g.text; return {text:ownLetters(g.text,C)}; };
    const fresh=t=>!before.some(b=>b.indexOf(t)>=0);
    /* ① «что такое X тут», «чем X отличается от Y», «X и Y — одно и то же?»: оба слова и фраза шага о них */
    const W=CMP.asked(text);
    if(W){ const T=W.map(x=>CMP.term(x)), lines=[].concat(st.goal,st.why,st.chk,st.how,st.short).filter(s=>s.length>=25&&s.length<=260);
      const at=lines.find(s=>W.every(x=>has(s,x)))||lines.find(s=>W.some(x=>has(s,x)))||null, miss=!W.every(x=>has(r.text,x));
      if(miss&&T.every(t=>t&&t.def)){ const d=t=>t.title+' — '+t.def.replace(/[.]+$/,'')+'.', body=T.length===2&&T[0].id!==T[1].id?d(T[0])+' '+d(T[1]):d(T[0]);
        return out(body+(at?' На этом шаге: '+S.lc(at):' На этом шаге: '+S.lc(S.take(st.goal,1,260).join(' '))),[at||st.goal[0]].concat(T.map(t=>t.def))); }
      if(miss&&W.length===1&&at) return out('На этом шаге о нём сказано так. '+at,[at]);
      return null; }
    /* ② вторая реплика: предмет — из прошлой, значение или проекция — из этой */
    const cur=YN.loose(text), prev=L.length>1?L.slice(0,-1).reverse().find(x=>x.ent&&x.ent.length)||L[L.length-2]:null, follow=prev&&FW.isFollow(text);
    if(/^(Да|Нет)(?![а-яё])/.test(r.text)) return null;
    const gap=/^Про (фасад|план) отдельно здесь не записано/.test(r.text);
    if(follow&&gap&&cur.view){ const f=YN.about(prev.ent&&prev.ent.length?prev.ent:['inter'],cur.view,C,k).find(f=>fresh(f.t)); if(f) return out(f.t,[f.t]); }
    if(follow&&cur.bare&&prev.ent&&prev.ent.length){
      const rest=text.replace(/^\s*((а|и|ну|но|так|если|тогда)(\s+|(?=[,?]))[,]?\s*)+/i,'').replace(/\?+\s*$/,'');
      if(cur.view){ const f=YN.about(prev.ent,cur.view,C,k).find(f=>fresh(f.t)); const told=(cur.view==2?/″|π₂|фасад/:cur.view==1?/′|π₁|план/:/(?!)/).test(r.text)&&!FW.repeats(r.text,before,0.4)&&!/^(Давай|Это (было|будет)|Дальше)/.test(r.text);
        if(f&&!told&&!has(r.text,f.t.slice(0,40))&&prev.view!==cur.view) return out(f.t,[f.t]); }
      const y=cur.view?null:rest&&YN.judge(prev.words+' '+rest+'?',C,k); if(y&&fresh(y.fact.t)&&r.text.indexOf(y.fact.t)<0) return out((y.v?'Да, так можно. ':'Так не выйдет. ')+y.fact.t,[y.fact.t]); }
    /* ③ «по чему режется шар?», «как движется A на плане?» — факт шага о названном предмете */
    if(!(a.live&&a.live.fact&&r.text.length>=80&&/окружност|прям|эллипс|гипербол|параболл?|образующ/i.test(r.text)&&/реж/.test(F.low(text)))&&/(по чему|какой линией|чем) (\S+ )?реж|как (\S+ )?(движется|двигается|идет|едет)/.test(F.low(text))&&cur.ent.length){
      const e=cur.ent.filter(x=>x!=='path'&&x!=='sec'), list=YN.about(e.length?e:cur.ent,cur.view,C,k).concat(cur.ent.includes('path')?YN.about(['path'],cur.view,C,k):[]), f=list.find(f=>fresh(f.t));
      if(f){ const two=list.find(g=>g!==f&&fresh(g.t)&&g.views!==f.views&&g.now===f.now&&!cur.view), t=f.t+(two?' '+two.t:''); if(r.text.indexOf(f.t)<0) return out(t,[t]); } }
    /* ④ вопрос одного вида — фраза текущего шага этого вида: «зачем» → где сказано «чтобы, значит, поэтому»; «какую из двух» → кого берут; «сколько X» → число при X */
    const q=F.low(text), sents=[].concat(st.goal,st.why,st.how,st.chk,st.short).flatMap(s=>F.sents(s)).map(s=>s.trim()).filter(s=>s.length>=25&&s.length<=260&&!/\?$/.test(s)&&!/\d+(,\d+)?\s*(мм|°)|\d,\d/.test(s));
    const pick=(need,answered)=>{ if(answered.test(F.low(r.text))) return null; const s=sents.find(s=>need(F.low(s))&&fresh(s)&&r.text.indexOf(s)<0); return s?out(s,[s]):null; };
    const WHY=/(^|[^а-я])(чтобы|потому|поэтому|значит|иначе|так как|без искажени)/;
    /* «как найти …?», а в ответе одна короткая фраза без действия — добавить следующую фразу цели */
    if(/^(а )?как /.test(q)&&r.text.length<60){ const s=sents.find(s=>/(находят|находим|строят|строим|берут|проводят)/.test(F.low(s))&&r.text.indexOf(s)<0); if(s) return out(r.text+' '+s,[s]); }
    /* объяснять заново — только когда вместо причины стоит предупреждение или обрубок: готовое объяснение шага не меняем */
    if(/(^| )(почему|зачем)(?![а-я])/.test(q)&&(/^(Про это на шаге есть предупреждение|Так делать не надо)/.test(r.text))) return pick(s=>WHY.test(s),WHY);
    if(a.live&&a.live.fact&&r.text.length>=80) return null;
    if(/(как(ую|ой) из двух|а втор(ую|ой) (почему|куда)|какую (точку )?(брать|выбрать))/.test(q)) return pick(s=>/(бери|берут|выбира)\S* /.test(s)&&/ближн|дальн|видим|вид[нд]/.test(s),/ближн|дальн/);
    const n=/сколько ([а-я]{4,})/.exec(q); if(n) return pick(s=>s.indexOf(n[1].slice(0,4))>=0&&/(^| )(одн|две|два|три|четыре|\d)/.test(s),/(^| )(две|два|три|четыре)( |$)/);
    /* «что дает плоскость гамма?» — фраза шага с этим обозначением */
    const g=/что (дает|даст) (.+?)\??$/.exec(q.replace(/ё/g,'е')); if(g&&!has(r.text,g[2])) return pick(s=>has(s,g[2]),/(?!)/);
    return null; }
  /* реплика вслед по фактам шага: предмет — из прошлых реплик, утверждение или вопрос — из этой. «То есть с фасада?» → судим «катет с фасада»; «проще» → факт о предмете
     прошлого вопроса; «а почему не X?» → факт, который это запрещает; «а видимое?» → факт о названном. → {text, v?, rule} | null */
  const CLAIM_LEAD=/^\s*((а|и|ну|ага|ок|ладно|понял|поняла|ясно|так|стоп|погоди)[\s,.]+)*(то есть|тоесть|т\.?\s?е\.?|значит|получается|выходит|типа)[\s,]+/i, LEAD_ANY=/^\s*((а|и|ну|но|ага|ок|окей|ладно|понял|поняла|ясно|так|тогда|хорошо)(?![а-яё])[\s,.]*)+/i;
  const PRON_=/(?<![а-яё])(это|этот|эта|эти|он|она|оно|они|его|ее|её|их|у (него|нее|неё|них)|тут|там|я|мы|беру|берем|берём|буду|надо|нужно|просто|всегда)(?![а-яё])/i, PRON=new RegExp(PRON_.source,'gi');
  const QWORD=/(?<![а-яё])(почему|зачем|как|какой|какая|какое|какие|какую|где|куда|откуда|чем|что|кто|сколько|когда|если)(?![а-яё])/i, CAUSE=/(потому|поэтому|чтобы|значит|иначе|так как|только|без искажени|искаж|не даст|нельзя|короче)/i;
  function carry(inp,r){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), text=String(inp.text||'').slice(0,300), a=r.ui&&r.ui.ask||{}, sid=String(inp.sid||'anon'), h=hist.get(sid,FX.key+'|'+k), L=h?h.L:[];
    if(L.length<2||/^(give|off|where|value|next)$/.test(a.live&&a.live.act||'')||/^(refuse|given)$/.test(a.do||'')||/^(greet|meta)$/.test(r.intent||'')) return null;
    if(/^Это (было|будет) на шаге/.test(r.text)&&!CLAIM_LEAD.test(text)) return null;   /* речь ушла на другой шаг */
    const past=L.slice(0,-1).reverse(), subj=past.filter(x=>x.ent&&x.ent.length&&x.words).slice(0,2), before=past.map(x=>x.a), q=F.low(text), cur=YN.loose(text,C); if(!subj.length) return null;
    const out=(t,used,rule,v)=>{ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:Math.max(1,r.rung|0), why:used}], concept:null},inp.mode==='watch'?'watch':'try'); if(!g.text||g.text.replace(/\s+/g,'').length<t.replace(/\s+/g,'').length*0.9) return null;
      keep(sid,FX.key+'|'+k,g.text); L[L.length-1].a=g.text; return {text:ownLetters(g.text,C), rule, v}; };
    const fresh=f=>!before.some(b=>b.indexOf(f.t)>=0), V=v=>v==1?' на плане':v==2?' на фасаде':'', viewOf=x=>YN.VIEWN[x&&x.view]||null;
    /* проекция — из последней реплики, где она названа */
    const seen=past.map(viewOf).find(Boolean)||null;
    const judgeOn=rest=>{ for(const p of subj) for(const w of cur.view||!seen?['']:viewOf(past[0])?[V(seen)]:[V(seen),'']){ const y=YN.judge(p.words+w+' '+rest+'?',C,k); if(y) return y; } return null; };
    /* ① «то есть …?», «она настоящая?» — утверждение о прошлом предмете */
    const lead=CLAIM_LEAD.test(text), body=text.replace(CLAIM_LEAD,'').replace(LEAD_ANY,'').replace(/[?!.\s]+$/,'');
    if(!QWORD.test(body)&&(lead||!/(?<![а-яё])(можно|нельзя|годится|подойд[её]т)(?![а-яё])/i.test(body)&&/\?\s*$/.test(text)&&(PRON_.test(body)||body.split(/\s+/).length>1))){ if(/^(Да|Нет)(?![а-яё])/.test(r.text)) return null;
      const rest=body.replace(PRON,' ').replace(/\s+/g,' ').trim().replace(/^(ко?)\s+(?=[a-zа-я])/i,'перпендикулярно $1 '), y=rest&&(cur.bare?null:YN.judge(rest+'?',C,k))||rest&&judgeOn(rest); return y?out((y.v?'Да, верно. ':'Нет, неверно. ')+y.fact.t,[y.fact.t],'claim',y.v):lead||PRON_.test(body)?null:next(); }
    return next();
    function next(){
    if(r.trace&&r.trace.live&&r.trace.live.sure||/^(Да|Нет)(?![а-яё])/.test(r.text)) return null;
    /* ② «а почему не X?» — факт, по которому X не годится */
    const no=/(?:почему|зачем|чего)\s+(?:тогда\s+|именно\s+)?не(?:льзя)?\s+(.+?)[?!.\s]*$/i.exec(text);
    /* причина в готовом ответе уже есть, и он не повтор — дальше его не переписываем */
    const good=()=>(CAUSE.test(r.text)||/ (надо|нужно|нужна|нужен) |⇒/.test(r.text))&&!FW.repeats(r.text,before,0.4), keepIt=()=>({text:r.text, rule:'keep'});
    if(no){ if(good()) return keepIt(); const y=judgeOn(no[1]); return y&&!y.v&&(!CAUSE.test(r.text)||FW.repeats(r.text,before,0.4))&&r.text.indexOf(y.fact.t)<0?out(y.fact.t,[y.fact.t],'why-not'):null; }
    /* ⑤ «почему так?», «зачем?», «что это даёт?» — а в ответе причины нет: факт о предмете с причиной, иначе фраза шага «чтобы, поэтому, иначе» */
    if(/(?<![а-яё])(почему|зачем|что (это|он|она) да[её]т)(?![а-яё])/.test(text.toLowerCase())&&(cur.bare&&!body.replace(PRON,' ').replace(/(?<![а-яё])(почему|зачем|что|да[её]т|так|именно|вообще|же)(?![а-яё])/gi,' ').trim()||/что/.test(q))){ if(good()) return keepIt(); if(CAUSE.test(r.text)) return null; const st=FX.steps[k];
      const f=subj.map(p=>YN.about(p.ent,null,C,k).find(f=>f.now&&!f.need&&fresh(f)&&CAUSE.test(f.t))).find(Boolean); if(f&&r.text.indexOf(f.t)<0) return out(f.t,[f.t],'why');
      const s=[].concat(st.why,st.goal).flatMap(t=>F.sents(t)).map(t=>t.trim()).find(t=>t.length>=25&&t.length<=260&&CAUSE.test(t)&&!/\?$|\d+(,\d+)?\s*(мм|°)|\d,\d/.test(t)&&fresh({t})); return s?out(s,[s],'why'):null; }
    /* ③ «проще», «не понял», «ещё раз» — факт о предмете прошлого вопроса, а не весь шаг заново */
    if(/(^| )(не (понял\S*|понимаю|понятно|догнал\S*|дошло|ясно)|непонятно|проще|еще раз|другими словами)( |$|[,.?!])/.test(q)&&cur.bare){ if(past[0].cpt) return null; const f=YN.about(subj[0].ent,seen,C,k).find(f=>!f.need&&fresh(f)); return f&&r.text.indexOf(f.t)<0?out('Проще. '+f.t,[f.t],'simpler'):null; }
    /* ④ «а видимое?», «а высоту?» — вопрос прошлой реплики о другом предмете: факт о нём, если прежний ответ его не назвал */
    if(LEAD_ANY.test(text)&&!QWORD.test(body)&&!cur.bare&&body.split(/\s+/).length<=3){ const was=YN.about(subj[0].ent,null,C,k).flatMap(f=>f.yes), kin=f=>f.yes.some(v=>was.some(w=>v===w||YN.excl(v,w)));   /* факт того же рода, что в прошлом вопросе, и именно о названном */
      const f=YN.about(cur.ent,cur.view,C,k).find(f=>fresh(f)&&kin(f)&&f.keys.some(K=>K.every(w=>cur.ent.includes(w)))); if(!f||r.text.indexOf(f.t)>=0) return null;
      const stem=F.low(body).split(/[^а-яa-z0-9]+/).filter(w=>w.length>=4).map(w=>w.slice(0,5)), T=' '+F.low(r.text.slice(0,130)).replace(/[^а-яa-z0-9]+/g,' '); if(stem.length?stem.every(w=>T.indexOf(' '+w)>=0):cur.ent.every(e=>T.indexOf(e.replace(/^pt_/,''))>=0)) return null;
      return out(f.t,[f.t],'other'); }
    return null; } }
  /* нить разговора (live/dialog.js) поверх ответа любого пути → новый текст | null. Прямой ответ и вердикт не переписываем (locked), отказ и «вне курса» — тоже (off) */
  function thread(inp,r){ const C=inp.C, FX=F.of(C), k=Math.max(0,Math.min(FX.n-1,inp.k|0)), a=r.ui&&r.ui.ask||{}, L0=a.live||{}, mode=inp.mode==='watch'?'watch':'try';
    const off=/^(give|off|where|value|next)$/.test(L0.act||'')||/^(refuse|given)$/.test(a.do||'')||/^(greet|meta)$/.test(r.intent||''), locked=!!(r.trace&&(r.trace.carry||r.trace.live&&r.trace.live.sure))||!!(r.trace&&r.trace.yn!=null)||a.do==='concept'||L0.act==='concept';
    const guard=(t,used)=>{ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:Math.max(1,r.rung|0), why:used}], concept:null},mode); return g.text&&g.text.replace(/\s+/g,'').length>=t.replace(/\s+/g,'').length*0.9?g.text:null; };
    const other=Number.isInteger(L0.step)&&L0.step!==k||/^Это (было|будет) на шаге/.test(r.text)&&L0.act==='step';
    const out=dlg.turn(inp,r,{C,FX,k,guard,off,locked,other}); if(!out) return null; keep(String(inp.sid||'anon'),FX.key+'|'+k,out.text); return {text:ownLetters(out.text,C), rule:out.rule}; }
  const knows=(text,C,k)=>!!CMP.answer(text)||!!SITE.answer(text)||!!ACTS.reply(primes(text),C,k)||!!judged(text,C,k);
  const quiz=require('./quiz').create({now});
  return {quiz, sure, yn, thread, carry, fill, point, clean:POINT.clean, talk, ownLetters, noVerdict, knows, polish, understand, answer, weak, keep, lastText, PART_I, F, P, S, K}; }
module.exports={create};
