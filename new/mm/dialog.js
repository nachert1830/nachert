/* ═══ Помощник · модель диалога (MMD) — у каждого вопроса свой ход, ответ рисуется под своим вопросом ═══
   Причина жалобы «отвечает на предыдущий вопрос»: ответ старшей модели приходил асинхронно и рисовался в окне тем,
   что было на экране в момент прихода, — то есть под следующим вопросом; ожидание ничем не показывалось.
   Здесь — строго:
     • ход {id, q, state:'thinking'|'streaming'|'done'|'aborted', text, a, ms}; render(ход) рисует ИМЕННО этот ход (по id);
     • новый вопрос прерывает незаконченный прошлый ход (AbortController: запрос к модели отменяется), его ответ отбрасывается;
     • «думаю» — сразу (тот же кадр), локальный каскад (MM.ask) — синхронно, без искусственных пауз;
     • ответ старшей модели — потоком (MM.deep onDelta), по мере генерации, в свой ход;
     • голос (VOICE) читает только законченный ответ текущего хода; новый вопрос — голос замолкает;
     • продолжение темы («а почему?», «покажи в 3D», «подробнее») — в движке (sessionStorage mm_ctx), но вопрос со своим предметом важнее.
   API: var d=MMD.create({render(ход, d), where, augment(q, a)→a, onDone(ход), noAuto}); d.ask(q, {answer, remote(signal), deep, replace});
        d.abort(); d.cur; d.cb — колбэк для MM.bind (кнопки ответа: «Подробнее», «Спросить старшую модель» — в этот же диалог).
   Проверка — tests/mm-dialog.js (подменённый fetch с задержкой, два вопроса подряд). */
(function(){
'use strict';
var SEQ=0, ACTIVE=null;
var now=function(){ return (window.performance&&performance.now)?performance.now():Date.now(); };
/* старшая модель включена по умолчанию (03.12): вопрос уходит без имени, ответ сверяет ядро. Выключил сам (mm_cloud_ok = 0) — выключена */
var consent=function(){ try{ var v=localStorage.getItem('mm_cloud_ok'); return v==null?true:JSON.parse(v)===1; }catch(e){ return true; } };
/* локальный ответ слабый: совпало только слово из словаря, а спросили «почему / зачем / объясни» или длинным вопросом — лучше спросить модель */
var weak=function(a,q){ if(!a||a.via!=='term') return false; var c=+a.conf||0, n=String(q).trim().split(/\s+/).length;
  return c<0.8||(n>=5&&/(почему|зачем|объясни|как так|в чем смысл|в чём смысл|для чего)/i.test(q)); };
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
function voice(a){ try{ if(a&&window.VOICE&&VOICE.on&&VOICE.on()) VOICE.speak('<b>'+esc(a.t||'')+'.</b> '+(a.d||'')); }catch(e){} }
function hush(){ try{ window.VOICE&&VOICE.stop(); }catch(e){} }
function create(o){ o=o||{}; var D={turns:[],cur:null};
  var emit=function(t){ try{ if(o.render) o.render(t,D); }catch(e){ try{ console.error(e); }catch(_){} } };
  function finish(t,a){ if(t.state==='aborted'||(t.ctl&&t.ctl.signal&&t.ctl.signal.aborted&&!(a&&a.timeout))) return false;
    if(o.augment) try{ a=o.augment(t.q,a)||a; }catch(e){}
    t.state='done'; t.a=a; t.ms=Math.round(now()-t.t0); emit(t);
    if(D.cur===t){ voice(a); if(a&&a.auto&&!o.noAuto&&window.MM) setTimeout(function(){ if(D.cur===t&&t.state==='done') MM.run(a.auto,D.cb); },0); }
    if(o.onDone) try{ o.onDone(t,D); }catch(e){}
    return true; }
  D.abort=function(){ var p=D.cur; if(p&&p.state!=='done'&&p.state!=='aborted'){ p.state='aborted'; try{ p.ctl&&p.ctl.abort(); }catch(e){} emit(p); } hush(); };
  D.ask=function(q,x){ x=x||{}; q=String(q||'').trim(); if(!q) return null; ACTIVE=D;
    var prev=D.cur, reuse=x.replace&&prev&&prev.q===q;
    if(prev&&!reuse) D.abort(); else hush();
    var t=reuse?prev:{id:'t'+(++SEQ),q:q}; t.t0=now(); t.state='thinking'; t.text=''; t.a=null; t.ctl=typeof AbortController==='function'?new AbortController():null;
    if(!reuse) D.turns.push(t); D.cur=t; if(D.turns.length>60) D.turns.shift();
    emit(t);   /* «думаю» — сразу */
    /* 1. готовый ответ (кнопки шага у чертежа и т. п.) */
    if(x.answer){ finish(t,x.answer); return t; }
    /* 3а (T6, AGENT_ASK): движок отдал вопрос по задаче наставнику-агенту (a.remote) — ждём его так же, как свой удалённый источник */
    var a=null; if(!x.deep&&!x.remote){ try{ a=window.MM?MM.ask(q,{where:o.where||location.hash, remote:true}):null; }catch(e){ a=null; } if(a&&typeof a.remote==='function'){ x.remote=a.remote; a=null; } }
    /* 2. свой удалённый источник (наставник у чертежа) — с отменой */
    if(x.remote){ Promise.resolve().then(function(){ return x.remote(t.ctl?t.ctl.signal:null,t); }).then(function(a){ if(D.cur!==t) return; if(a&&a.next){ if(consent()) return D.ask(q,{deep:true,replace:true}); a=null; } finish(t,a||(window.MM?MM.unknown(q):null)); },function(){ if(D.cur===t) finish(t,{t:'Нет связи',d:'<p>Не получилось ответить — спроси ещё раз.</p>',via:'none',sources:[],actions:[]}); }); return t; }
    /* 3. локальный каскад — синхронно */
    if(!x.deep&&!a&&o.fallback) try{ a=o.fallback(q); }catch(e){}
    var local=null; if(a&&weak(a,q)&&consent()&&window.MM){ local=a; a=null; }
    if(a){ finish(t,a); return t; }
    /* 4. старшая модель — если студент уже разрешил (или нажал «Спросить»); иначе — предложение спросить */
    if(!(x.deep||consent())||!window.MM){ finish(t,window.MM?MM.unknown(q):{t:'Не знаю',d:'',via:'none'}); return t; }
    MM.deep(q,{signal:t.ctl?t.ctl.signal:undefined,where:o.where,timeout:o.timeout,onDelta:function(txt){ if(D.cur!==t||t.state==='aborted'||t.state==='done') return; t.state='streaming'; t.text=txt; emit(t); }})
      .then(function(r){ if(!r||r.aborted) return; if(local&&(r.via==='none'||!r.d||/^Не знаю/.test(r.t||''))) r=local; finish(t,r); });
    return t; };
  /* кнопки внутри ответа (MM.bind): синхронный ответ — новым ходом с подписью кнопки; «Спросить старшую модель» — в этот же ход */
  D.cb=function(a,q){ if(!q) return; D.ask(q,{answer:a||(window.MM?MM.unknown(q):null)}); };
  D.cb.dlg=D;
  return D; }
/* разметка хода для окон без своей вёрстки: «думаю», текст по мере генерации, прерванный ход */
function html(t,o){ o=o||{}; if(!t) return '';
  if(t.state==='thinking') return o.think||'<p class="mm-hide" aria-live="polite">Думаю…</p>';
  if(t.state==='streaming') return '<p>'+esc(t.text).replace(/\n+/g,'</p><p>')+'</p>';
  if(t.state==='aborted') return '<p class="mm-hide">Прервано: задан новый вопрос.</p>';
  return t.a&&window.MM?(o.title===false?'':'<b>'+esc(t.a.t||'')+'</b>')+MM.html(t.a):''; }
window.MMD={create:create,html:html,current:function(){ return ACTIVE; },_consent:consent};
})();
