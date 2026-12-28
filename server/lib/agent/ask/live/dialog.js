/* Нить разговора на 3–5 реплик. Предмет разговора: о чём речь (основы слов курса), что спрашивали первым, что уже сказано. Новое слово предмета его меняет; без нового слова
   предмет прежний; «вернёмся к …» — возврат. Этот слой работает ПОСЛЕ всех путей и переписывает ответ, только когда тот повторяет сказанное, уводит от предмета
   или на «проще / ещё раз» пересказывает шаг. Новый текст — только из фактов шага (follow.units);«Да / нет» этот слой не говорит: судит yn.js (до него). Память в процессе, 15 минут. */
'use strict';
const F=require('./facts'), FW=require('./follow'), MEAN=require('./mean');
const TTL=15*6e4;
const norm=t=>MEAN.norm(t);
/* слова без предмета: просьбы, связки, общие глаголы и слова самого разговора */
const GENERIC=new Set(FW.terms('понял поняла понимаю понятно ясно проще еще раз другому непонятно догнал вообще тут здесь это она оно они его ее их им ней нее там тогда так же ли раз давай вернемся вернуться ладно '+
  'делать делаем сделать строить строим построить проводить провести брать беру возьми взять искать найти получить получается выходит значит есть будет можно нельзя надо нужно какой какая какие каким как что чем где куда '+
  'текущий текущему этот этому шагу вернемся вопрос откуда зачем почему если то наоборот просто любой сразу нормально скажи объясни покажи сначала потом дальше теперь задача шаг чертеж виду вид'));
/* слова, по которым фразу не выбрать: они есть почти в каждой */
const COMMON=new Set(FW.terms('точка линия проекция плоскость прямая отрезок построение'));
/* мои же зачины — в предмет прошлого ответа не идут */
const HEADS=/^(Наверняка не скажу[^.]*\. А записано вот что\.|Проще\.|Возвращаемся\.)\s*/;
const SIMPLER=/(^| )(не (понял\S*|понимаю|понятно|догнал\S*|въехал\S*|дошло|ясно|вкурил\S*)|непонят\S*|проще|еще раз\S*|по другому|другими словами|разжуй\S*)( |$)/;
const BACK=/(^| )(вернемся|вернись|вернуться|снова про|опять про) (\S+ )?(к|ко|про)? ?(.+)$/;
const CLAIMQ=/^ ?(то есть|тоесть|значит|получается|выходит|то бишь)( |$)|^ ?(а |и |ну )?(если|почему не наоборот)( |$)|(^| )наоборот( |$)/;
const WHY=/^ ?(а |и |ну )?(почему|почиму|зачем|с чего|отчего)( |$)/;
const HOW=/^ ?(а |и |ну )?(как|чем|откуда|куда)( |$)/;
const DEIXIS=/(^| )(он|она|оно|они|его|ее|их|ей|ему|ней|нее|этот|эта|это|эту|эти|этой|туда|там же|там)( |$)/;
const FOLLOW=/^ ?(а|и|ну|но|тогда|значит|то есть|тоесть|ладно|ок|так)( |$)/;
/* ответ-отписка: пересказ шага вместо ответа на реплику */
const RETELL=/^(Давай по порядку|Давай проще|Коротко и по-человечески|Это (было|будет) на шаге|Всё о том же|Про такой вариант|Не понял вопрос|Не уверен, что понял|Уточни,|Фигура сечения зависит|Вернёмся к задаче|Давай по шагам)/;
const CAUSE=/потому|чтобы|поэтому|значит|иначе|так как|без искажени|только|не даст|не дойд|—/i;
const REASON=/потому|чтобы|поэтому|значит|иначе|так как|без искажени/i;
const CONSEQ=/иначе|если|не получ|не выйдет|ошиб|нельзя|искаж|короче|разъехал|не даст|скрещива/i;
const NUM=/\d+(,\d+)?\s*(мм|°)|\d,\d|\(\d+[;,]/;
const ASKBACK=['Что из этого у тебя уже есть на чертеже?','Попробуй сам: какую линию тут проведёшь первой?','Найди это у себя на чертеже — на какой проекции удобнее смотреть?','Скажи своими словами, что тут от чего зависит?','Покажи, на каком месте сейчас застрял?'];

/* слово реплики есть в фразе: та же основа или внутри составного («цилиндр» — «полуцилиндр») */
const wordsOf=t=>norm(t).split(' ').filter(Boolean);
const has=(W,s)=>W.some(w=>w.indexOf(s)===0||s.length>=4&&w.indexOf(s)>0);

function create(o){ o=o||{}; const now=o.now||Date.now, M=new Map();
  const get=(sid,key)=>{ const x=M.get(sid); return x&&x.key===key&&now()-x.t<TTL?x:null; };
  const put=(sid,x)=>{ x.t=now(); if(M.size>4000) M.delete(M.keys().next().value); M.set(sid,x); };

  /* фразы шага для ответа: без вопросов, чисел расчёта и чужих шагов */
  function units(C,k,FX){ return FW.units(C,k,FX,3,false).filter(u=>u.src!=='past'&&u.src!=='ahead'&&u.src!=='table'&&!NUM.test(u.t)&&!/^(да|нет)(?![а-я])|[?]\s*$/i.test(u.t)&&!/^[A-Z0-9][₀-₉′″]*\s*\(/.test(u.t)&&!/на чертеже и скажи|^В конце проверь|Точки шага:/i.test(u.t))
      .map(u=>Object.assign(u,{W:wordsOf(u.t)})); }
  function weights(U,list){ const m=new Map(); list.forEach(s=>{ const d=U.filter(u=>has(u.W,s)).length; if(d) m.set(s,Math.log(1+U.length/d)/Math.log(1+U.length)); }); return m; }
  const share=(m,W)=>{ let a=0,b=0; m.forEach((x,s)=>{ b+=x; if(has(W,s)) a+=x; }); return b?a/b:0; };

  /* лучшие фразы: слова реплики — главное, потом предмет разговора и прошлый ответ; сказанное не берём */
  function best(U,x){ const own=weights(U,x.own), top=weights(U,x.top), prev=weights(U,x.prev);
    return U.filter(u=>!said(u.t,x.said)).map(u=>{ const a=share(own,u.W), b=share(top,u.W), c=share(prev,u.W);
      let s=a*3+b*1.6+c*(x.prevW||0.8)+u.w*0.25; if(x.cue&&x.cue.test(u.t)) s+=x.cueW||0.5; if(x.view&&x.view.test(u.t)) s+=0.8; if(x.how&&u.src==='how') s+=1; return {u, s, a, b, c}; }).sort((p,q)=>q.s-p.s); }
  const said=(t,L)=>{ const h=F.low(t).replace(/[.!?…]+$/,'').slice(0,60); return L.some(b=>F.low(b).indexOf(h)>=0)||FW.repeats(t,L,0.5); };

  /* r — готовый ответ. guard(text, used) → текст после стража | null. → {text, rule} | null (ответ не меняем); память пишется всегда */
  function turn(inp,r,x){ const {C,FX,k,guard,locked,off}=x, sid=String(inp.sid||'anon'), key=FX.key+'|'+k, text=String(inp.text||'').slice(0,300);
    const old=get(sid,key), S=old||{key, said:[], topic:[], first:[], stack:[], n:0};
    const q=norm(text), prev=S.said[S.said.length-1];
    const U=units(C,k,FX), vocab=new Set(); U.forEach(u=>u.W.forEach(w=>vocab.add(w))); wordsOf([FX.steps[k].title||''].concat(FX.steps[k].goal).join(' ')).forEach(w=>vocab.add(w)); const V=[...vocab];
    const back=BACK.exec(q), own=FW.terms(back?back[5]:text).filter(w=>!GENERIC.has(w)&&(has(V,w)||/^[a-z]/.test(w)));
    /* предмет: новое слово меняет, без него прежний, «вернёмся к …» берёт старый набор с этим словом */
    let topic=S.topic;
    if(back){ const hit=S.stack.slice().reverse().find(t=>own.some(w=>t.indexOf(w)>=0)); topic=hit?[...new Set(own.concat(hit))]:own.length?own:S.topic; }
    else if(own.length) topic=DEIXIS.test(q)||own.length<2&&FOLLOW.test(q)?[...new Set(own.concat(S.topic.slice(0,3)))].slice(0,6):own.slice(0,6);
    let out=null;
    if(prev!==undefined&&!off&&!x.other&&!(S.other&&!own.length)) out=decide({text, q, r, S, U, own, topic, prev, back:!!back, guard, locked});
    const final=out?out.text:r.text;
    if(own.length&&S.topic.length) S.stack=S.stack.concat([S.topic]).slice(-5);
    S.topic=topic.length?topic:S.topic; S.other=!!x.other; if(!S.n) S.first=own; S.n++; S.said=S.said.concat(String(final)).slice(-6);
    put(sid,S); return out; }

  function decide(x){ const {text,q,r,S,U,own,topic,prev,back,guard,locked}=x;
    const simpler=SIMPLER.test(q), claim=!simpler&&CLAIMQ.test(q), verdict=/^(Да|Нет)(?![а-яё])/.test(r.text), rep=FW.repeats(r.text,S.said,0.6), retell=RETELL.test(r.text);
    const prevHead=F.sents(prev.replace(HEADS,'')).filter(s=>!RETELL.test(s)||s.length>60).slice(0,2).join(' '), pw=FW.terms(prevHead).filter(w=>!GENERIC.has(w));
    const v=FW.views(text), view=v.length===1?v[0]==='фасад'?/″|π₂|фасад|главн/:/′|π₁|план|сверху/:null;
    const base={own, view, how:HOW.test(q), top:topic.concat(S.first), prev:pw, said:S.said};
    /* ответ прежнего пути потерял предмет: в нём почти нет слов прошлого ответа и предмета */
    const P=weights(U,pw.concat(topic)), now=share(P,wordsOf(r.text));
    const pack=(list,head,tail,rule)=>{ const out=[], used=[]; for(const c of list){ if(out.length&&(FW.repeats(c.u.t,out,0.4)||out.join(' ').length+c.u.t.length>380)) continue; const g=guard(c.u.t,[c.u.t]); if(!g) continue; out.push(g); used.push(g); if(out.length>=(x.one?1:2)) break; }
      if(!out.length) return null; const t=(head+out.join(' ')+(tail?' '+tail:'')).replace(/\s+/g,' ').trim(); return FW.repeats(t,[prev],0.6)?null:{text:t, rule}; };
    const askback=()=>ASKBACK.find(t=>!S.said.some(b=>b.indexOf(t)>=0))||ASKBACK[S.n%ASKBACK.length];

    if(locked||/подробн|теорем|как называ/.test(q)) return null;   /* «подробнее» ведут ступени лестницы */
    /* ② «проще», «ещё раз»: о том же, что прошлый ответ, другими фразами — факт, причина, наводящий вопрос */
    if(simpler&&!back){ if(!(rep||retell)&&now>=0.5) return null;
      const L=best(U,Object.assign({},base,{prevW:2.2})).filter(c=>c.a+c.b+c.c>0); if(!L.length) return null;
      const step=c=>/^(goal|why|chk|err|short|how)$/.test(c.u.src), fact=L.find(c=>step(c)&&c.u.src!=='why')||L.find(step)||L[0], why=L.find(c=>c!==fact&&CAUSE.test(c.u.t)&&!FW.repeats(c.u.t,[fact.u.t],0.4));
      return pack([fact].concat(why?[why]:[], L.filter(c=>c!==fact&&c!==why)),'Проще. ',askback(),'simpler'); }
    /* ③ «вернёмся к …» — факты о названном */
    if(back){ const L=best(U,base).filter(c=>c.a>0||c.b>0); return own.length?pack(L,'Возвращаемся. ','','back'):null; }
    if(verdict&&!rep) return null;
    const L=best(U,Object.assign({},base,{said:claim?[prev]:S.said, cue:WHY.test(q)?CAUSE:CLAIMQ.test(q)?CONSEQ:HOW.test(q)?/бер|снима|отклад|провод|опус|соедин|перенос|раствор/i:null, prevW:claim?1.6:own.length?0.5:1.2}));
    const top=L[0], W=wordsOf(r.text), T=weights(U,own), cover=share(T,W);
    /* ④ «то есть …?», «а если …?» без вердикта yn.js — честно: не уверен, и что записано о предмете */
    if(claim){ if(!(rep||retell||own.length&&cover<0.5||now<0.2)) return null; 
      const c=L.filter(c=>c.a+c.b+c.c>0); return pack(c,c.length&&CONSEQ.test(c[0].u.t)&&c[0].a>0?'':'Наверняка не скажу — прямо так на шаге не записано. А записано вот что. ','','claim-unsure'); }
    if(!top) return null;
    const rare=own.filter(w=>!COMMON.has(w)), R=weights(U,rare);
    /* две названные вещи: в ответе нет фразы с обеими, а на шаге она есть */
    if(rare.length>1&&!F.sents(r.text).some(s=>share(R,wordsOf(s))>0.9)){ const tells=c=>/(^| )не |—/i.test(c.u.t)?0:1, c=best(U,Object.assign({},base,{said:[prev]})).filter(c=>share(R,c.u.W)>0.9).sort((p,q)=>tells(p)-tells(q)||p.u.t.length-q.u.t.length); if(c.length){ x.one=true; return pack(c,'','','pair'); } }
    /* ⑤ названа новая вещь, а ответ не о ней: фраза, где есть всё названное */
    if(rare.length&&share(R,W)<0.5){ const c=L.filter(c=>share(R,c.u.W)>0.75); if(c.length) return pack(c,'','','subject'); }
    /* ⑥ повтор или пересказ вместо ответа на реплику вслед */
    /* ответ начинается с уже сказанной фразы — то же, что повтор */
    const echo=F.sents(r.text)[0]||'', stale=echo.length>=40&&S.said.some(b=>b.indexOf(echo)>=0);
    if(rep||retell||stale){ let c=L.filter(c=>c.a+c.b+c.c>0.3); if(stale&&!rep&&!retell&&WHY.test(q)){ c=c.filter(y=>REASON.test(y.u.t)); if(!c.length) return null; } return pack(c,'','',rep?'repeat':stale?'echo':'retell'); }
    /* ⑦ «он», «она», «а это как» (не «почему»: причина часто сказана другими словами) — ответ потерял предмет прошлой реплики */
    if(DEIXIS.test(q)&&!WHY.test(q)&&!own.length&&now<0.15&&top.b+top.c>0.8) return pack(L.filter(c=>c.b+c.c>0.6),'','','lost');
    return null; }
  return {turn}; }
module.exports={create};
