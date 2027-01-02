/* Маршруты «отпечатка ошибки» (AGENT_FP, по умолчанию вкл.; на сайте экран виден только по отдельной ссылке).
   POST /api/agent/fp {a:'judge', dz, task, n, values, no?, last?}  → ответ судьи (index.js) без чисел
                      {a:'start', dz, task, n}                      → {fields, title}; fields:[] — мерить нечего (ДЗ 4): только рассказ, judge ответит 400
                      {a:'yes', dz, task, n, values, no?, code, sure} → ошибка подтверждена: тема в «Мои пробелы», событие в модель ученика → {topic, title, fix}
                      {a:'task', topic}                             → короткая задача (без верного ответа)
                      {a:'quiz'}                                    → {topics:[id]} — проверка за 5 минут: темы по одной задаче; дальше task и pick с once:true (одна попытка, '' — «не знаю»)
                      {a:'pick', topic, pick}                       → {ok, why|miss, again, state, due}
                      {a:'ask', dz, task, n, i} · {a:'tell', …, i, pick, hazy?} → вопросы «расскажи, как делал» (look.js); потом {a:'yes', via:'tell', code}
                      {a:'where', dz, task, n, ans:[[id,1|0|-1]]}   → следующее место для проверки на листе или найденный шаг (where.js); потом {a:'yes', via:'where', ans}
                      {a:'self', dz, n} → {d, items} — «А если подвинуть точку?»: три вопроса по своему варианту (self.js), каждый день другие; {a:'selfck', dz, n, d, ans:[id]} → {right, why, topic}
                      {a:'find', dz, topic?} → {topic, s, title, steps} — «Найди ошибку» в чужом решении (find.js); {a:'findck', topic, s, i} → {right, why?, rule?, half?}: до верного ответа номера шага нет
                      {a:'no'}                                      → версия отвергнута (только счётчик)
   Сводка без имён — GET /api/admin/fp (app.js, только админу): book.summary
   GET  /api/agent/fp                                               → {items, open} — «Мои пробелы»; open — показывать ли студенту экран (wave.js)
   Студент подтвердить может только ту ошибку, которую по этим же числам назвал бы судья: журнал не засоряется выдумкой. */
'use strict';
const crypto=require('crypto'), J=require('./index'), B=require('./book'), T=require('./task'), L=require('./look'), W=require('./where'), F=require('./self'), V=require('./wave'), FD=require('./find');
/* темы ДЗ, по которым есть чужое решение с ошибкой */
const FT=new Map(), findOf=dz=>{ if(!FT.has(dz)){ const S=new Set(), K=J.has(dz)?J.SETS[dz].TASKS:{}; for(const t in K) for(const c in K[t].errs) S.add(K[t].errs[c].topic); FT.set(dz,FD.topics().filter(x=>S.has(x))); } return FT.get(dz); };
const NONUM='Здесь числом не проверить: ответ — кривая, а не длина. Выбери «Расскажу, как делал».', IX='ag_ix', CODE=/^[a-z0-9-]{1,20}$/i;

function register(A,ctx){ const {get,fail,body,json,limit,now,SID,store}=ctx, key=sid=>({h:'fp|'+sid, r:'0'});
  const sidOf=S=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.'); return sid; };
  const load=async sid=>await store.get(IX,key(sid))||Object.assign(key(sid),{topics:{},v:0});
  /* правка строки с защитой от одновременных запросов; f(row) → ответ */
  async function edit(sid,f){ for(let i=0;i<5;i++){ const cur=await store.get(IX,key(sid)), row=JSON.parse(JSON.stringify(cur||{topics:{}})), out=f(row), c=row.c||{};
      if(!cur){ if(await store.put(IX,Object.assign(key(sid),{topics:row.topics||{},c,v:1}),{ifNotExists:true})) return out; continue; }
      if(await store.update(IX,key(sid),{topics:row.topics||{},c,v:(cur.v|0)+1},{ifEq:{v:cur.v}})) return out; }
    fail(409,'Не получилось сохранить. Нажми ещё раз.'); }
  const query=b=>{ const dz=String(b.dz||''), t=String(b.task||''), n=+b.n; if(!J.task(dz,t)||!Number.isInteger(n)||n<1||n>J.SETS[dz].N||!J.tasksOf(dz,n).includes(t)) fail(400,'Нет такой задачи.');
    const values={}; for(const f of J.task(dz,t).vals||[]){ const x=b.values&&b.values[f.id]; if(typeof x==='number'&&isFinite(x)&&x>=0&&x<=400) values[f.id]=x; }
    const no=Array.isArray(b.no)?b.no.filter(c=>typeof c==='string'&&CODE.test(c)).slice(0,12):[]; return {dz, task:t, variant:n, values, no, last:b.last===true}; };
  const show=r=>{ const {p,kg,...o}=r; if(o.options) o.options=o.options.map(({kg,...x})=>x); return o; };

  A['GET /api/agent/fp']=async(req,S)=>{ const sid=sidOf(S); await limit('agfp',sid,600,3600); return json(200,{ok:true, open:S.user.role==='admin'||V.open(sid,now()), items:B.items(await load(sid),now())}); };
  A['POST /api/agent/fp']=async(req,S)=>{ const sid=sidOf(S); if(!V.allowed(S.user,now())) fail(404,'Раздел закрыт.'); await limit('agfp',sid,600,3600); const b=body(req)||{}, a=String(b.a||'judge'), t=now();
    if(a==='start'){ const q=query(b), D=J.task(q.dz,q.task); return json(200,{ok:true, title:D.title, fields:J.fields(q.dz,q.task)}); }
    if(a==='judge'||a==='yes'&&!b.via){ const q=query(b); if(!J.counts(q.dz,q.task)) fail(400,NONUM); }
    if(a==='judge'){ const q=query(b), r=J.judge(q); if(!r) fail(400,'Нет такого варианта.'); if(r.kind==='ok'||r.kind==='unknown') await edit(sid,row=>B.count(row,r.kind==='ok'?'ok':'dunno')); return json(200,Object.assign({ok:true},show(r))); }
    if(a==='no'){ await edit(sid,row=>B.count(row,'no')); return json(200,{ok:true}); }   /* «Нет, по-другому» — чтобы знать, как часто мы ошибаемся */
    if(a==='quiz'){ const topics=B.quiz(await load(sid),t,b.course==='ig'?'ig':'ng'); if(topics.length) await edit(sid,row=>B.count(row,'quiz')); return json(200,{ok:true, topics}); }
    /* задачи этого варианта: say — можно рассказать без чисел, num — можно проверить числом */
    if(a==='tasks'){ const dz=String(b.dz||''), n=+b.n; if(!J.has(dz)||!Number.isInteger(n)||n<1||n>J.SETS[dz].N) fail(400,'Нет такого варианта.');
      return json(200,{ok:true, items:J.tasksOf(dz,n).map(id=>{ const T=J.task(dz,id,n); return {id, title:T.title, say:!!L.question(dz,id,n,sid,0), num:!!(T.vals&&T.vals.length), find:W.has(dz,id)}; }), self:!!F.make(dz,n,sid+'|0'), find:findOf(dz).length>0}); }
    /* «прививка»: чужая ошибка до своей. Это упражнение, а не проверка: пробелов от него не бывает */
    if(a==='find'){ const L=findOf(String(b.dz||'')), want=String(b.topic||''), topic=FD.topics().includes(want)?want:L.length?L[crypto.randomInt(L.length)]:''; if(!topic) fail(400,'Для этого задания чужих решений пока нет.');
      const s=crypto.randomInt(1,1e6); return json(200,Object.assign({ok:true,topic,s},FD.show(topic,s))); }
    if(a==='findck'){ const topic=String(b.topic||''), s=+b.s, i=+b.i; if(!FD.topics().includes(topic)||!Number.isInteger(s)||s<1||s>1e6) fail(400,'Нет такого решения.'); const r=FD.check(topic,s,i); if(!r) fail(400,'Нет такого шага.');
      if(!r.ok) return json(200,{ok:true,right:false,half:r.wrong<Math.ceil(FD.show(topic,s).steps.length/2)?1:2}); await edit(sid,row=>B.count(row,'find')); return json(200,{ok:true,right:true,why:r.why,rule:r.rule}); }
    if(a==='self'||a==='selfck'){ const dz=String(b.dz||''), n=+b.n, day=Math.floor(t/B.DAY), d=a==='self'?day:+b.d, seed=sid+'|'+d; if(d!==day&&d!==day-1) fail(409,'Вопросы уже другие. Открой их заново.');
      if(a==='self') return json(200,Object.assign({ok:true, d, items:[]},F.make(dz,n,seed)));
      const r=F.check(dz,n,seed,Array.isArray(b.ans)?b.ans.slice(0,9).map(String):[]); if(!r) fail(400,'Здесь таких вопросов нет.');
      /* в пробелы — один раз на набор вопросов: повторная отправка ничего не добавляет */
      const bad=[...new Set(r.topic.filter((x,i)=>!r.right[i]&&B.known(x)))], id=crypto.createHash('sha256').update([sid,dz,n,d].join('|')).digest('hex').slice(0,20);
      if(await store.put('ratelimit',{id:'agcid|'+sid+'|fps:'+id, exp:t+14*B.DAY},{ifNotExists:true})) await edit(sid,row=>{ bad.forEach(x=>B.gap(row,x,{sure:false,t})); return B.count(row,'self'); });
      return json(200,Object.assign({ok:true},r)); }
    /* «расскажи, как делал»: вопросы в одно касание */
    if(a==='ask'||a==='tell'){ const q=query(b), i=+b.i||0; if(!Number.isInteger(i)||i<0||i>9) fail(400,'Нет такого вопроса.');
      const r=a==='ask'?null:L.answer(q.dz,q.task,q.variant,sid,i,String(b.pick||''),b.hazy===true); if(a==='tell'&&!r) fail(400,'Нет такого ответа.');
      if(r&&r.kind!=='next') return json(200,Object.assign({ok:true},r)); const o=L.question(q.dz,q.task,q.variant,sid,r?r.i:i); if(!o) fail(400,'Нет такого вопроса.'); return json(200,Object.assign({ok:true, title:J.task(q.dz,q.task).title},o)); }
    /* «поиск прокола»: студент проверяет свой лист по местам */
    if(a==='where'||a==='yes'&&b.via==='where'){ const q=query(b), r=W.walk(q.dz,q.task,q.variant,Array.isArray(b.ans)?b.ans.slice(0,12):[]); if(!r) fail(400,'Здесь такой проверки нет.');
      if(a==='where'){ if(r.kind!=='check') await edit(sid,row=>B.count(row,r.kind==='place'?'place':'clear')); return json(200,Object.assign({ok:true},r)); }
      if(r.kind!=='place') fail(400,'Место ещё не найдено.');
      await edit(sid,row=>B.gap(row,r.topic,{sure:b.sure===true, t})); await get().learner.record({sid, ref:'dz:'+q.dz+':'+r.step, kind:'attempt', t, prov:'self', claim:0}).catch(()=>{});
      return json(200,{ok:true, topic:r.topic, title:B.TOPICS[r.topic].title, step:r.step, fix:r.fix}); }
    if(a==='yes'&&b.via==='tell'){ /* ошибку студент назвал сам: в пробелы — да, в модель ученика — только как рассказ о себе (claim) */
      const q=query(b), e=Object.prototype.hasOwnProperty.call(J.task(q.dz,q.task,q.variant).errs,String(b.code||''))?L.said(J.task(q.dz,q.task,q.variant),b.code):null; if(!e) fail(400,'Нет такой ошибки.');
      await edit(sid,row=>B.count(B.gap(row,e.topic,{sure:b.sure===true, t}),'yes')); await get().learner.record({sid, ref:'dz:'+q.dz+':'+e.step, kind:'attempt', t, prov:'self', claim:0}).catch(()=>{});
      return json(200,{ok:true, topic:e.topic, title:B.TOPICS[e.topic].title, step:e.step, fix:e.fix}); }
    if(a==='yes'){ const q=query(b), r=J.judge(q), code=String(b.code||''), got=r&&(r.kind==='guess'&&r.code===code?r:r.kind==='pick'?r.options.find(o=>o.code===code):null); if(!got) fail(400,'Такой версии не было.');
      await edit(sid,row=>B.count(B.gap(row,got.topic,{sure:b.sure===true, t}),'yes'));
      /* в модель ученика — один раз на вариант, задачу и ошибку */
      const cid=crypto.createHash('sha256').update([sid,q.dz,q.task,q.variant,code].join('|')).digest('hex').slice(0,20);
      if(await store.put('ratelimit',{id:'agcid|'+sid+'|fp:'+cid, exp:t+14*B.DAY},{ifNotExists:true}).catch(()=>false))
        await get().learner.record(Object.assign({sid, ref:'dz:'+q.dz+':'+got.step, kind:'attempt', ok:0, t, check_id:'fp:'+cid, prov:'browser-kernel'},got.kg?{err:got.kg}:{},typeof b.sure==='boolean'?{conf:b.sure?3:1}:{})).catch(()=>{});
      return json(200,{ok:true, topic:got.topic, title:B.TOPICS[got.topic].title, step:got.step, fix:got.fix}); }
    const topic=String(b.topic||''); if(!B.known(topic)) fail(400,'Нет такой темы.');
    if(a==='task'){ const seed=await edit(sid,row=>B.issue(row,topic,{seed:crypto.randomInt(1,1e6), t})); const q=T.make(topic,seed), {seed:_,...o}=q; return json(200,Object.assign({ok:true, title:B.TOPICS[topic].title},o)); }
    if(a==='pick'){ const pick=String(b.pick==null?'':b.pick).slice(0,40); let res=null, r=null;
      await edit(sid,row=>{ const x=row.topics&&row.topics[topic]; res=null; if(!x||x.seed==null) return; res=T.check(topic,x.seed,pick); if(!res) return; r=(b.once===true?B.once:B.result)(row,topic,!!res.ok,t); r.due=B.items(row,t).find(i=>i.id===topic).due; });
      if(!res||!r) fail(409,'Эта задача уже закрыта. Открой новую.');
      if(r.first) await get().learner.record({sid, ref:B.TOPICS[topic].ref||'dz:'+(/^ng[1-5]$/.test(String(b.dz))?b.dz:'ng3')+':ans', kc:B.TOPICS[topic].kc, kind:'attempt', ok:res.ok?1:0, t, check_id:'fpt:'+crypto.randomBytes(8).toString('hex'), prov:'kernel'}).catch(()=>{});
      const again=!res.ok&&r.first&&b.once!==true; return json(200,Object.assign({ok:true, right:!!res.ok, again, state:r.state, due:r.due},again?{text:res.miss}:{text:res.why})); }
    fail(400,'Нет такого действия.'); }; }
module.exports={register};
