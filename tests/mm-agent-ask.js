/* ═══ T6 (AGENT_ASK): старый чат перенаправляет вопрос по задаче в шторку Мармелада-2 (new/mm/engine.js → window.Marmelad.ask) ═══
   Шторка подменена (сервер не нужен): canAsk() — флаг сервера (cfg.ask), here() — шаг задачи, ask() — ход /api/agent/turn.
   Проверяется: флаг выкл. — всё как раньше (тот же ответ); без o.remote (окна без ожидания) — как раньше; действие сайта — остаётся в чате;
   вопрос по задаче — ответ агента текстом (esc), кнопки уточнения — темы; шторка не ответила — местный ответ; диалог MMD ждёт ответ агента.
   node tests/mm-agent-ask.js */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'..');
const {withSite}=require(path.join(ROOT,'tools','mm','site.js'));
const bad=[], ok=[], B=(rule,msg)=>bad.push(rule+': '+String(msg).slice(0,300)), OK=m=>ok.push(m);

(async()=>{ await withSite(async page=>{
  const r=await page.evaluate(async()=>{ self.MM_SMART=true; const out={}, calls=[];
    window.__on=false; window.__fail=false;
    window.Marmelad={canAsk:()=>window.__on, here:()=>({t:'perp', seed:1001, k:0}),
      ask:(p,x)=>{ calls.push({p, x}); if(window.__fail) return Promise.reject(new Error('нет связи'));
        return Promise.resolve({text:'Горизонталь — прямая, параллельная π₁. <b>x</b>', decision_id:'ask.d1', ui:{ask:{do:'clarify'}, choices:[{topic:'gl:Горизонталь', label:'Горизонталь'},{topic:'gl:Фронталь', label:'Фронталь'}]}}); }};
    const Q='что такое горизонталь', NEW=()=>sessionStorage.removeItem('mm_ctx');   /* каждый случай — новый разговор: один и тот же ответ подряд движок не повторяет (tests/mm-talk.js) */
    const off=MM.ask(Q,{where:'#/', remote:true}); MM._reset(); NEW(); const base=MM.ask(Q,{where:'#/'});
    out.off={via:off&&off.via, same:!!off&&!!base&&off.t===base.t&&off.via===base.via};
    window.__on=true; NEW();
    const nor=MM.ask(Q,{where:'#/'}); out.noRemote=nor&&nor.via;
    NEW(); const a=MM.ask(Q,{where:'#/ng1', remote:true}); out.on={via:a&&a.via, fn:!!a&&typeof a.remote==='function', local:!!(a&&a.local)};
    const x=await a.remote(); out.ans={via:x&&x.via, d:x&&x.d, acts:x&&x.actions.map(y=>y.do&&y.do.t+':'+y.do.topic)};
    out.sent=calls.map(c=>({t:c.p.t, k:c.p.k, text:c.x.text, where:c.x.where}));
    /* агент дал тот же текст второй раз подряд — вместо него свой ответ другим способом */
    const rp=await MM.ask('не понял',{where:'#/ng1', remote:true}).remote(); out.rep={via:rp&&rp.via, same:!!rp&&MMTALK.same(rp.d,x.d)};
    const site=MM.ask('открой вариант 7 дз 2',{where:'#/', remote:true}); out.site=site&&site.via;
    NEW(); window.__fail=true; const f=MM.ask(Q,{where:'#/', remote:true}); const fx=await f.remote(); out.fail=fx&&fx.via; window.__fail=false;
    /* кнопка уточнения: тема базы уходит шторке как topic */
    let cbA=null; MM.run({t:'agentq', topic:'gl:Фронталь', q:'Фронталь'},(ans,q)=>{ cbA={via:ans&&ans.via, q}; }); await new Promise(r=>setTimeout(r,50));
    out.btn={cb:cbA, sent:calls[calls.length-1].x};
    /* диалог MMD (окна помощника): ждёт ответ агента, рисует его в свой ход */
    NEW(); const D=MMD.create({where:'#/', noAuto:true, render:()=>{}}); const t=D.ask(Q); await new Promise(r=>setTimeout(r,80)); out.dlg={state:t.state, via:t.a&&t.a.via};
    NEW(); window.__on=false; const t2=D.ask('что такое фронталь'); out.dlgOff={state:t2.state, via:t2.a&&t2.a.via};
    return out; });
  if(process.env.DBG) console.log(JSON.stringify(r,null,1));
  if(r.off.via==='agent'||!r.off.same) B('флаг выкл.','ответ изменился: '+JSON.stringify(r.off)); else OK('флаг выкл. — ответ чата прежний ('+r.off.via+')');
  if(r.noRemote==='agent') B('без ожидания','окно без o.remote получило заглушку агента'); else OK('окна без ожидания (rk3tutor, luka, stage) — как раньше');
  if(!(r.on.via==='agent'&&r.on.fn&&r.on.local)) B('перенаправление','вопрос по задаче не ушёл агенту: '+JSON.stringify(r.on)); else OK('вопрос по задаче → шторка Мармелада-2 (местный ответ — запасной)');
  if(!(r.ans.via==='agent'&&/&lt;b&gt;/.test(r.ans.d)&&!/<b>/.test(r.ans.d)&&r.ans.acts.join()==='agentq:gl:Горизонталь,agentq:gl:Фронталь')) B('ответ агента','не текстом или без кнопок тем: '+JSON.stringify(r.ans)); else OK('ответ агента — только текст (esc), кнопки уточнения — темы базы');
  if(!(r.sent[0]&&r.sent[0].t==='perp'&&r.sent[0].text==='что такое горизонталь'&&r.sent[0].where==='#/ng1')) B('запрос','не тот ход: '+JSON.stringify(r.sent)); else OK('в шторку — шаг задачи, вопрос и страница (where)');
  if(r.rep.same) B('повтор агента','тот же текст подряд: '+JSON.stringify(r.rep)); else OK('агент повторился — ответ другой ('+(r.rep.via||'уходит серверу')+')');
  if(r.site==='agent') B('действие сайта','переход по варианту ушёл агенту'); else OK('действие сайта остаётся в чате ('+r.site+')');
  if(r.fail==='agent'||!r.fail) B('нет связи','нет местного ответа: '+r.fail); else OK('шторка не ответила — местный ответ ('+r.fail+')');
  if(!(r.btn.cb&&r.btn.cb.via==='agent'&&r.btn.sent.topic==='gl:Фронталь'&&!r.btn.sent.text)) B('кнопка уточнения',JSON.stringify(r.btn)); else OK('кнопка уточнения → topic без текста');
  if(!(r.dlg.state==='done'&&r.dlg.via==='agent')) B('диалог',JSON.stringify(r.dlg)); else OK('диалог помощника ждёт ответ агента');
  if(r.dlgOff.via==='agent') B('диалог, флаг выкл.',JSON.stringify(r.dlgOff)); else OK('диалог, флаг выкл. — как раньше ('+r.dlgOff.via+')');
  page.errors.forEach(e=>B('ошибка JS',e));
});
  ok.forEach(m=>console.log('✓ '+m)); if(bad.length){ bad.forEach(b=>console.log('✗ '+b)); process.exit(1); } console.log('Мармелад · вопрос агенту из чата: ошибок нет'); })().catch(e=>{ console.error(e); process.exit(1); });
