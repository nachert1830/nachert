/* Мармелад: система понимания намерения и планирования ответа (флаг AGENT_INTENT, по умолчанию выкл. — ответы прежние).
     ① ПОНИМАНИЕ (ensemble.js): правила taxonomy.rules + при неуверенности модель Яндекса (JSON по схеме, вето правил, кэш) → намерение, слоты, продолжение (fu).
     ② ДИАЛОГ (dialog.js): ходы сессии; «а почему?», «не понял», «ещё раз», «другое», повтор вопроса → смена стратегии (проще → пример → по шагам → вопрос), не тот же текст.
     ③ ПЛАНИРОВЩИК (planner.js): намерение + стратегия → тип ответа с маской «ответ задачи не выдаётся».
     ④ ОТВЕТ: прямой (приветствие, «кто ты», вне курса, просьба ответа, растерянность, уточнение) — наборы формулировок variants.js без повторов;
        остальное — прежний путь (сэндвич / T3), текст ответа переформируется стратегией (shape) и проходит анти-повтор.
     ⑤ ВЫХОД: {intent, reply_id, suggest ≤ 3} для интерфейса и петли обучения. Текст студента не хранится: только структура. Haiku здесь не участвует. */
'use strict';
const crypto=require('crypto'), T=require('./taxonomy'), V=require('./variants'), D=require('./dialog'), P=require('./planner'), E=require('./ensemble');

const OPT={explain:'объяснение понятия', hint:'подсказка к шагу', why:'разбор «почему так»', check:'проверка твоего решения', compare:'сравнение способов', define:'определение термина', where:'что дальше по плану', confused:'разбор по маленьким шагам'};
const CHIP={explain:'Объясни понятие', hint:'Дай подсказку к шагу', why:'Почему так?', check:'Проверь моё решение', compare:'Сравни способы', define:'Дай определение термина', where:'Что дальше?', simpler:'Объясни проще', example:'Покажи на примере', steps:'Расскажи по шагам', socratic:'Наведи вопросом'};
const POOL={hint:['why','simpler','check','where'], why:['simpler','example','hint','where'], explain:['why','example','hint','steps'], define:['example','why','hint','steps'], compare:['why','example','hint','steps'],
  where:['hint','why','simpler'], check:['hint','why','where'], confused:['hint','simpler','steps','socratic'], greet:['hint','where','explain'], meta:['hint','where','explain'], give:['hint','socratic','steps'], off:['where','hint'], other:['hint','explain','where']};
const STRAT_CHIP={simple:'simpler', example:'example', steps:'steps', socratic:'socratic'};
const NODIRECT=['clarify','unknown','refuse','check','offer'];
const ORD=['Сначала:','Потом:','Затем:','В конце:'];
const sents=t=>String(t||'').split(/(?<=[.!?…])\s+/).map(s=>s.trim()).filter(Boolean);
const rid=t=>'r'+crypto.createHash('sha1').update(D.nrm(t)).digest('hex').slice(0,10);
const lcFirst=s=>/^[А-ЯЁ][а-яё]/.test(s)?s[0].toLowerCase()+s.slice(1):s;

function create(o){ o=o||{}; const now=o.now||Date.now, rnd=typeof o.rnd==='function'?o.rnd:()=>crypto.randomBytes(2).readUInt16BE(0)/65536;
  const ens=E.create({model:o.model, now, threshold:o.threshold}), dlg=D.create({now, ttl:o.ttl}), sty=o.styler||null;   /* styler — бандит стиля (learn/style.js): без него ответы прежние */
  const used=(s,k)=>s.used[k]||[];
  const lab=c=>{ const L=(c&&c.stepLabels||[]).slice(0,4); return L.length?' ('+L.join(', ')+')':''; };
  const titleOf=c=>{ const t=String(c&&c.stepTitle||'').trim(); return t&&!/\d/.test(t)&&t.length<=80?' («'+lcFirst(t)+'»)':''; };

  /* ① + ②: понимание с учётом диалога → u {intent, conf, slots, fu, rep, strat, clarify, by, plan} */
  async function understand(sid,text,ctx){ ctx=ctx||{}; const s=dlg.get(sid), raw=await ens.understand(text,ctx), u=dlg.resolve(s,raw);
    const rep=dlg.repeated(s,text)&&!u.fu, strat=dlg.strategy(s,u.fu,rep,u.intent), l=dlg.last(s);
    /* неоднозначность: один короткий вопрос с вариантами; подряд не переспрашиваем */
    const GR={explain:'k',define:'k',compare:'k',why:'k',hint:'s',where:'s',check:'c',confused:'f'}, cross=u.cands.length>=2&&GR[u.cands[0].i]&&GR[u.cands[1].i]&&GR[u.cands[0].i]!==GR[u.cands[1].i];
    const clarify=!!(u.ambiguous&&cross&&!(l&&l.do==='clarify')&&!u.fu&&u.cands.length>=2);
    const pl=P.plan({intent:u.intent, strat:u.fu||rep?strat:'plain', slots:u.slots, clarify});
    /* петля обучения: повторный вопрос / «не понял» — неудача прошлого ответа; новый вопрос — бандит выбирает стиль (холдаут 10 % — без стиля) */
    if(sty&&l&&l.rid&&(rep||u.fu==='dont_get'||u.fu==='again')) sty.repeat(l.rid);
    let sg=null; if(sty&&!u.fu&&!rep&&!clarify&&pl.do==='delegate'){ try{ sg=sty.pick({intent:u.intent, key:String(sid)+'|'+s.turns.length+'|'+now()}); }catch(e){ sg=null; } }
    return Object.assign(u,{rep, strat:pl.strat, clarify, plan:pl, q:text, sty:sg}); }

  /* ④ прямые ответы без пайплайна шага. stage 'early' — до прежнего пути (только то, что он не умеет: приветствие, «кто ты», явно вне курса, растерянность без вопроса);
     'late' — после него: просьба ответа (другой текст при том же отказе) и уточнение (когда прежний путь ничего не ответил) */
  function direct(sid,u,ctx,stage){ ctx=ctx||{}; stage=stage||'early'; const s=dlg.get(sid), t=T.fix(T.norm(u.q)), ids=[], ik=u.intent; let text=null;
    const pk=(kind,vars)=>{ const p=V.pick(kind,used(s,kind).concat(ids.filter(x=>x.indexOf(kind+'.')===0)),rnd,vars); ids.push(p.id); return p.text; };
    const fin=(doo,tx,x)=>({text:tx, do:doo, variants:ids.slice(), chips:x&&x.chips||null, ik:x&&x.ik||ik});
    if(stage==='late'){
      if(u.intent==='give'&&u.conf>=0.9) return fin('refuse',pk('give',{q:pk('giveq',{n:(ctx.k|0)+1})}));
      if(u.clarify){ const c=u.cands.slice(0,3).filter(x=>OPT[x.i]); if(c.length<2) return null; return fin('clarify',pk('clarify')+' '+c.map(x=>OPT[x.i]).join(', ')+'?',{chips:c.map(x=>CHIP[x.i]), ik:'other'}); }
      return null; }
    const words=t.split(' ').length;
    if(u.intent==='greet'&&u.conf>=0.8){ const kind=/спасибо|благодар|спс|мерси/.test(t)?'thanks':/пока|до свидан|до встреч/.test(t)?'bye':/как (твои )?дела|как жизнь|настроени|что нового|поболта|скучно/.test(t)?'chat':'greet'; return fin('direct',pk(kind)); }
    if(u.intent==='meta'&&u.conf>=0.8) return fin('direct',pk('meta'));
    if(u.intent==='off'&&u.conf>=0.85) return fin('direct',pk('off'));
    if(u.intent==='confused'&&u.conf>=0.85&&!/\?/.test(String(u.q||''))&&words<=12&&!u.fu) return fin('direct',pk('confused',{n:(ctx.k|0)+1, t:titleOf(ctx)})+' '+pk('confused2'));
    return null; }

  /* shape: текст базового ответа (уже прошёл честность и лестницу) → по стратегии; только подмножество его фраз и общие формулировки */
  function shape(text,strat,u,s,ctx){ const S=sents(text), ids=[]; if(!S.length) return {text, ids};
    const pk=(kind,vars)=>{ const p=V.pick(kind,used(s,kind).concat(ids),rnd,vars); ids.push(p.id); return p.text; };
    let out=text;
    /* стиль бандита (не просьба «проще / иначе»): меняется подача, содержание ответа — целиком; встречный вопрос — только после ответа, а не вместо него */
    if(!u.fu&&!u.rep){ const T=text.replace(/^Это текущий шаг \d+\.\s*/,'').replace(/^Идея:\s*/,'').replace(/(^|[.!?] )Как: /,'$1').replace(/(^|[.!?] )Почему: /,'$1Почему так: ');
      if(strat==='steps'&&S.length>=2) out=pk('steps')+' '+sents(T).map((x,i)=>(ORD[i]&&i<3?ORD[i]+' ':'')+(i<3?lcFirst(x):x)).join(' ');
      else if(strat==='socratic') out=T+' '+pk('giveq').replace(/^С чего начнём.*$/,'Скажи, что уже получилось, — и я проверю ход.');
      else if(strat==='simple') out=pk('simple')+' '+T; else out=T;
      return {text:out.trim(), ids}; }
    if(strat==='simple'){ const n=S[0].length<50&&S.length>1?2:1; out=pk('simple')+' '+S.slice(0,n).join(' '); }
    else if(strat==='steps'){ if(S.length>=2) out=pk('steps')+' '+S.slice(0,4).map((x,i)=>ORD[i]+' '+lcFirst(x)).join(' ');
      else { const sc=V.V.stepsScaf; out=pk('steps')+' Сначала: '+lcFirst(V.fill(sc[0],{labels:lab(ctx)}))+' Потом: '+lcFirst(S[0])+' В конце: '+lcFirst(sc[2]); } }
    else if(strat==='example'){ const L=lab(ctx); out=(L?pk('example',{labels:L.replace(/^ \(|\)$/g,'')}):pk('exampleNo'))+' '+S.slice(0,2).join(' '); }
    else if(strat==='reword'){ out=pk(u.fu==='again'?'again':'reword')+' '+S.slice(0,4).join(' '); }
    else if(strat==='socratic'){ out=pk('socratic',{labels:lab(ctx)}); }
    else if(strat==='offer'){ out=pk('offer'); }
    else if(strat==='ask'){ out=pk('confused2'); }
    return {text:out, ids}; }

  const chips=(u,strat,s,ctx)=>{ const prev=(dlg.last(s)||{}).sug||[], pool=(POOL[u.intent]||POOL.other).slice(), cur=D.nrm(u.q||''), bad=STRAT_CHIP[strat], out=[];
    const ok=k=>CHIP[k]&&D.nrm(CHIP[k])!==cur&&k!==bad;
    pool.filter(ok).sort((a,b)=>(prev.indexOf(CHIP[a])<0?0:1)-(prev.indexOf(CHIP[b])<0?0:1)).forEach(k=>{ if(out.length<3) out.push(CHIP[k]); });
    ['hint','where','explain'].forEach(k=>{ if(out.length<3&&ok(k)&&out.indexOf(CHIP[k])<0) out.push(CHIP[k]); });
    return out.slice(0,3); };

  /* ④/⑤: готовый ответ (прямой или пайплайна) → {text, intent, reply_id, suggest, strat}; анти-повтор; запись хода */
  function finish(sid,u,base,ctx){ ctx=ctx||{}; const s=dlg.get(sid); let text=String(base.text||''), strat=u.strat, ids=(base.variants||[]).slice(), doo=base.do||'';
    const stl=u.sty&&u.sty.style&&!u.fu&&!u.rep?u.sty:null, shapable=!base.direct&&text&&!/^(Такого понятия|Отдельного определения)/.test(text)&&NODIRECT.indexOf(doo)<0&&(u.fu||u.rep||stl);
    if(stl&&shapable) strat=stl.strat;
    if(shapable){ const sh=shape(text,strat,u,s,ctx); text=sh.text; ids=ids.concat(sh.ids); }
    /* предложение подсказки уже было — повторять его слово в слово нельзя: спросить, что именно непонятно, потом наводящий вопрос */
    if(doo==='offer'&&(u.fu||u.rep)&&dlg.seen(s,text)){ const rec=s.turns.slice(-3).map(x=>x.strat), nx=['ask','socratic','reword'].find(x=>rec.indexOf(x)<0)||'socratic'; strat=nx; const sh=shape(text,nx,u,s,ctx); text=sh.text; ids=ids.concat(sh.ids); }
    /* анти-повтор: тот же текст уже был в сессии → следующая ступень лестницы, затем смена формулировки; никогда подряд один и тот же ответ */
    let guard=0; const orig=base.text;
    while(text&&dlg.seen(s,text)&&guard++<4){ const next=['reword','simple','example','steps','socratic'].filter(x=>x!==strat)[guard-1]||'reword';
      if(base.direct&&base.regen){ const r=base.regen(ids); text=r.text; ids=ids.concat(r.variants); continue; }
      if(NODIRECT.indexOf(doo)>=0||!orig) { text=V.pick('reword',used(s,'reword'),rnd).text+' '+text; break; }
      strat=next; const sh=shape(orig,strat,u,s,ctx); text=sh.text; ids=ids.concat(sh.ids); }
    /* reply_id — id ПОКАЗА: хеш текста + случайный хвост. Только хеш (до 19.12) склеивал одинаковые ответы в одну строку журнала стиля и смещал IPS */
    const sug=base.chips&&base.chips.length?base.chips.slice(0,3):chips(u,strat,s,ctx), r=rid(text)+'.'+crypto.randomBytes(3).toString('hex');
    const usedSty=u.sty&&(u.sty.arm==='hold'||(stl&&shapable)&&strat===stl.strat)?u.sty:null; if(sty&&usedSty) sty.log(Object.assign({},usedSty,{rid:r}));
    dlg.record(sid,{intent:base.ik||u.intent, fu:u.fu, strat, rid:r, q:u.q, text, slots:u.slots, do:doo==='clarify'?'clarify':doo, suggest:sug, variants:ids});
    return Object.assign({text, intent:base.ik||u.intent, reply_id:r, suggest:sug, strat, plan:u.plan},usedSty?{style:usedSty.style||'', arm:usedSty.arm}:{}); }

  /* старый чат /api/mm/ask: ответ модели не трогаем — только поля интерфейса */
  async function decorate(sid,q,answer,ctx){ const u=await understand(sid,q,ctx), s=dlg.get(sid), text=String(answer||''), r=rid(text||q);
    const sug=chips(u,'plain',s,ctx); dlg.record(sid,{intent:u.intent, fu:u.fu, strat:'plain', rid:r, q, text:text||q, slots:u.slots, do:'mm', suggest:sug});
    return {intent:u.intent, reply_id:r, suggest:sug}; }

  /* синхронно, только правила (старый чат: ответ модели не меняется) */
  function decorateSync(sid,q,answer,ctx){ ctx=ctx||{}; const s=dlg.get(sid), r=T.rules(q,{labels:ctx.labels||[], k:ctx.k, steps:ctx.steps}), u=Object.assign(dlg.resolve(s,r),{q}), text=String(answer||''), id=rid(text||q);
    const sug=chips(u,'plain',s,ctx); dlg.record(sid,{intent:u.intent, fu:u.fu, strat:'plain', rid:id, q, text:text||q, slots:u.slots, do:'mm', suggest:sug}); return {intent:u.intent, reply_id:id, suggest:sug}; }
  /* вводная к ответу из фактов шага: честно сказать, что общей справки нет (explain/define/compare) */
  function lead(sid,intent){ if(intent!=='explain'&&intent!=='define'&&intent!=='compare') return ''; const s=dlg.get(sid), k=intent==='compare'?'leadCompare':'leadKnow'; return V.pick(k,used(s,k),rnd).text; }
  /* живая речь (ask/live): «не понял» — неудача прошлого ответа; тот же сигнал бандиту стиля, что и в understand */
  const miss=sid=>{ const l=dlg.last(dlg.get(sid)); if(sty&&l&&l.rid) sty.repeat(l.rid); };
  return {understand, direct, finish, miss, decorate, decorateSync, lead, shape, chips, ens, dlg, stats:()=>ens.stats()}; }
const seeded=x=>{ let a=(+x>>>0)||1; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; };
module.exports={seeded, create, CHIP, OPT, POOL, rid, E, T, V, D, P};
