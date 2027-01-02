/* ═══ Помощник: модель диалога — ответ на СВОЙ вопрос, сразу под ним; поток; таймаут; действия модели по списку объектов ═══
   Ловит жалобу «пишу вопрос, а он отвечает на предыдущий»: старшая модель подменена (fetch с задержкой), два вопроса подряд —
   первый отвечается медленно (900 мс), второй быстро (150 мс). Правильно: под вторым вопросом — ответ на второй; ответ на первый
   не появляется после второго вопроса (прерван, запрос отменён AbortController). Тот же сценарий — в облачке у чертежа (luka.js).
   Ещё: первый видимый отклик («Думаю…») быстрее 300 мс; текст модели приходит потоком (видно до конца генерации);
   модель молчит — через MM_DEEP_MS понятное сообщение, а не зависание; действия модели с id не из списка объектов отбрасываются.
   node tests/mm-dialog.js */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'..');
const {withSite}=require(path.join(ROOT,'tools','mm','site.js'));
const bad=[], ok=[], B=(rule,msg)=>bad.push(rule+': '+String(msg).slice(0,300)), OK=m=>ok.push(m);
const Q1='жбщ фывап первый вопрос', Q2='жбщ фывап второй вопрос';
/* подмена сети: /api/mm/ask отвечает потоком (text/event-stream) через заданную задержку; «молчи» — не отвечает никогда */
function stubNet(){
  self.CLUB_API='https://api.test'; localStorage.setItem('mm_ai','{"v":1}'); window.__calls=[];   /* согласие на модель уже дано нажатием (new/ask-once.js) */
  const real=window.fetch.bind(window);
  window.fetch=(url,o)=>{ if(!/\/api\/(mm\/ask|marmelad)$/.test(String(url))) return real(url,o);   /* единый вход — /api/marmelad */
    const b=JSON.parse(o.body), call={q:b.q,page:b.page,aborted:false,t:performance.now()}; window.__calls.push(call);
    const plan=(window.__plan||{})[b.q]||{ms:200,text:'ответ'};
    return new Promise((res,rej)=>{ const sig=o.signal; if(sig) sig.addEventListener('abort',()=>{ call.aborted=true; rej(new DOMException('aborted','AbortError')); });
      if(plan.never) return;
      setTimeout(()=>{ if(call.aborted) return; const enc=new TextEncoder(); let ctl;
        const st=new ReadableStream({start(c){ ctl=c; }});
        const ev=(e,d)=>ctl.enqueue(enc.encode('event: '+e+'\ndata: '+JSON.stringify(d)+'\n\n'));
        res(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
        const parts=plan.text.split('|'); ev('delta',{t:parts[0]});
        setTimeout(()=>{ if(call.aborted) return; parts.slice(1).forEach(p=>ev('delta',{t:p})); ev('done',{id:'x'+b.q.length,answer:parts.join(''),verdict:'cut',sources:[],actions:plan.actions||[]}); ctl.close(); },plan.gap||250);
      },plan.ms); }); };
}
(async()=>{ await withSite(async(page,base)=>{
  await page.evaluate(stubNet);
  /* предусловие: оба вопроса локальный каскад не знает — ответ только от «модели» */
  const pre=await page.evaluate(([a,b])=>[MM.ask(a),MM.ask(b)],[Q1,Q2]); if(pre[0]||pre[1]) B('предусловие','локальный каскад ответил на тестовый вопрос');
  /* ── 1. #/ai — окно Наставника во весь экран (06.12: один агент, отдельного чата нет) ── */
  await page.goto(base+'/new/#/ai'); await page.waitForSelector('.rk3t.on.full textarea'); await page.evaluate(stubNet);
  await page.evaluate(([a,b])=>{ window.__plan={[a]:{ms:1200,text:'ответ на первый'},[b]:{ms:150,gap:700,text:'ответ на второй|, полностью'}}; },[Q1,Q2]);
  const send=async q=>page.evaluate(q=>{ const W=document.querySelector('.rk3t'), t0=performance.now(); W.querySelector('textarea').value=q;
    W.querySelector('[data-form]').requestSubmit(); const m=[...W.querySelectorAll('[data-log] .rk3t-m')].pop(); return {first:m&&/rk3t-dots|Думаю/.test(m.outerHTML)?performance.now()-t0:null}; },q);
  const msgs=()=>page.evaluate(()=>[...document.querySelectorAll('.rk3t [data-log] .rk3t-m')].map(x=>(x.classList.contains('me')?'Я: ':'Он: ')+x.innerText.replace(/\s+/g,' ').trim()));
  const f1=await send(Q1); await page.waitForTimeout(550); const f2=await send(Q2); await page.waitForTimeout(450);
  if(!(f1.first!=null&&f1.first<300)) B('скорость','нет «Думаю…» в том же кадре после вопроса 1: '+JSON.stringify(f1)); else OK('чат: «Думаю…» через '+f1.first.toFixed(1)+' мс');
  /* поток: через ~500 мс после второго вопроса уже виден первый кусок, но ещё не весь ответ */
  await page.waitForTimeout(60);
  const mid=await msgs(), midLast=mid[mid.length-1]||''; if(!/ответ на второй/.test(midLast)||/полностью/.test(midLast)) B('поток','текст модели не виден по мере генерации: «'+midLast+'»'); else OK('чат: текст модели виден до конца генерации');
  await page.waitForTimeout(1400);
  const log=await msgs(), i2=log.findIndex(x=>x==='Я: '+Q2), after=log.slice(i2+1);
  if(i2<0) B('чат','второго вопроса нет в окне: '+JSON.stringify(log));
  else { if(!/ответ на второй, полностью/.test(after[0]||'')) B('гонка','под вторым вопросом не его ответ: '+JSON.stringify(log));
    if(log.some(x=>/ответ на первый/.test(x))) B('гонка','ответ на первый вопрос всё же показан: '+JSON.stringify(log)); }
  if(await page.evaluate(()=>document.querySelectorAll('.rk3t [data-log] .rk3t-m.pend').length)) B('гонка','остался вечный «Думаю…»');
  const calls=await page.evaluate(()=>window.__calls.map(c=>({q:c.q,aborted:c.aborted})));
  if(!calls.find(c=>c.q===Q1&&c.aborted)) B('отмена','запрос первого вопроса не отменён: '+JSON.stringify(calls)); else OK('чат: запрос первого вопроса отменён (AbortController)');
  if(!bad.length) OK('чат: два вопроса подряд — под каждым свой ответ');
  /* ── 2. таймаут модели — понятное сообщение ── */
  await page.evaluate(()=>{ self.MM_DEEP_MS=600; window.__plan={'жбщ фывап молчит':{never:1}}; });
  await send('жбщ фывап молчит'); await page.waitForTimeout(1000);
  const tlast=await page.evaluate(()=>{ const L=[...document.querySelectorAll('.rk3t [data-log] .rk3t-m')], m=L[L.length-1]; return (m&&!m.classList.contains('pend')?'done ':'')+(m?m.innerText:''); });
  if(!/done/.test(tlast)||!/не успела|перестал ждать/.test(tlast)) B('таймаут','нет понятного сообщения: '+tlast.slice(0,160)); else OK('чат: модель молчит — «не успела», без зависания');
  await page.evaluate(()=>{ self.MM_DEEP_MS=0; });
  /* ── 3. у чертежа (luka.js в окне Наставника, 06.12 — один агент): те же два вопроса ── */
  await page.goto(base+'/new/#/ng5/4'); await page.waitForSelector('.pl-paper'); await page.evaluate(stubNet);
  await page.evaluate(([a,b])=>{ window.__plan={[a]:{ms:900,text:'ответ на первый'},[b]:{ms:150,text:'ответ на второй'}}; try{ localStorage.removeItem('lk_tok'); }catch(e){} RK3T.open(); },[Q1,Q2]);
  await page.waitForTimeout(400);
  const lsend=q=>page.evaluate(q=>{ const W=document.querySelector('.rk3t'); W.querySelector('textarea').value=q; W.querySelector('[data-form]').requestSubmit(); },q);
  await lsend(Q1); await page.waitForTimeout(120); await lsend(Q2); await page.waitForTimeout(1500);
  const lk=await page.evaluate(()=>{ const W=document.querySelector('.rk3t'), A=W.querySelectorAll('.lkm .lk-host'); return {me:[...W.querySelectorAll('.rk3t-m.me')].map(x=>x.textContent.trim()),say:A.length?A[A.length-1].textContent:'',all:W.querySelector('[data-log]').innerText}; });
  if(!/ответ на второй/.test(lk.say)) B('гонка у чертежа','текущий ответ не на второй вопрос: '+lk.say.slice(0,120));
  else if(lk.me[lk.me.length-1]!==Q2) B('гонка у чертежа','над ответом не второй вопрос: '+JSON.stringify(lk.me));
  else if(/ответ на первый/.test(lk.all)) B('гонка у чертежа','ответ на первый вопрос всё же показан');
  else OK('у чертежа: под вторым вопросом — ответ на второй, первый отменён');
  /* ── 4. действия старшей модели: только объекты страницы ── */
  if(!(await page.evaluate(()=>!!window.MMS))){ B('контекст страницы','нет MMS (new/mm/scene.js)'); return; }
  const acts=await page.evaluate(()=>{ const P=MMS.page(); return {n:P.objects.length,kept:MM.checkActs([{do:'highlight',target:'pl:Σ'},{do:'highlight',target:'pl:Выдумка'},{do:'step',k:3},{do:'step',k:99},{do:'rm',target:'x'},{do:'view',view:'top'}],P).map(x=>x.do+':'+(x.target||x.k||x.view))}; });
  if(JSON.stringify(acts.kept)!==JSON.stringify(['highlight:pl:Σ','step:3','view:top'])) B('действия модели','проверка по списку объектов: '+JSON.stringify(acts)); else OK('действия модели: чужой id, лишний шаг и неизвестное действие отброшены');
  /* модель вернула действие — 3D разбора открывается и подсвечивает плоскость Σ */
  await page.evaluate(()=>{ window.__plan={'жбщ фывап покажи':{ms:50,text:'Это плоскость Σ.',actions:[{do:'highlight',target:'pl:Σ'},{do:'highlight',target:'pl:Выдумка'}]}}; const W=document.querySelector('.rk3t'); W.querySelector('textarea').value='жбщ фывап покажи'; W.querySelector('[data-form]').requestSubmit(); });
  await page.waitForTimeout(2200);
  const st=await page.evaluate(()=>window.TASK3D&&TASK3D.state());
  if(process.env.DBG) console.log(await page.evaluate(()=>JSON.stringify({calls:window.__calls.map(c=>c.q),say:(document.querySelector('.rk3t [data-log]')||{}).innerHTML})));
  if(!st||!st.open||!/pl:Σ/.test(JSON.stringify(st.hl.concat([st.view])))) B('действия модели','3D не показало плоскость Σ: '+JSON.stringify(st)); else OK('действия модели: 3D открыто, плоскость Σ подсвечена');
  const sent=await page.evaluate(()=>{ const c=window.__calls[window.__calls.length-1]; return c&&c.page?c.page.objects.map(o=>o.id):[]; });
  if(!sent.includes('pl:Σ')) B('контекст','модели не ушёл список объектов страницы: '+JSON.stringify(sent).slice(0,200)); else OK('контекст страницы (задача, шаг, '+sent.length+' объектов) уходит модели');
  page.errors.forEach(e=>B('ошибка JS',e));
});
  ok.forEach(m=>console.log('✓ '+m)); if(bad.length){ bad.forEach(b=>console.log('✗ '+b)); process.exit(1); } console.log('Помощник · диалог: ошибок нет'); })().catch(e=>{ console.error(e); process.exit(1); });
