/* Шторка Мармелада — каркас без дизайна (вид — new/shtorka.css, тексты — new/shtorka-text.js; заметка — docs/agent/SHTORKA.md).
   Говорит с сервером только через window.Marmelad (new/agent-wire.js, контракт docs/agent/UI-CONTRACT.md).
   Появляется, только если сервер включил агента (Marmelad.cfg(): agent:1 — плечо 'on'); иначе страница не меняется.
   Поле вопроса — только при ask:1; без него — предложения и кнопки агента (onUi). Серверный текст — только textContent.
   Камеры, микрофона, чтения клавиатуры нет. Согласие — галочка, снятая по умолчанию, только при bridge:1.
   Логика (create) отделена от DOM: проверяется в node — server/test/shtorka.test.js.
   21.12: один Мармелад — при window.ONE_AGENT шторка не рисует свою кнопку и панель: всё уходит в окно new/rk3tutor.js (drawOne). */
(function(root){
'use strict';
var POS={closed:1, half:1, full:1};
function str(x,n){ return typeof x==='string'?x.slice(0,n||2000):''; }
function lst(a,n){ return Array.isArray(a)?a.slice(0,n):[]; }

/* ответ агента (ui) → то, что рисуем; null — молчать */
function view(ui){
  if(!ui||typeof ui!=='object'||ui.silent) return null;
  if(ui.state==='offer'){ var o=ui.offer||{}; return str(o.text)?{offer:{text:str(o.text), mo:o.mo, act:o.act}}:null; }
  var v={offer:null, open:ui.state==='open'||ui.state==='recall', text:str(ui.text),
    buttons:lst(ui.buttons,4).filter(function(b){ return b&&typeof b.act==='string'&&str(b.label); }).map(function(b){ return {act:b.act, label:str(b.label,80)}; }),
    choices:lst(ui.choices,3).filter(function(c){ return c&&typeof c.topic==='string'&&str(c.label); }).map(function(c){ return {topic:c.topic, label:str(c.label,80)}; }),
    recall:null, rate:ui.ask&&ui.ask.rate===true&&typeof ui.did==='string'?ui.did:null};
  if(ui.state==='recall'&&ui.recall&&str(ui.recall.q)) v.recall={q:str(ui.recall.q), options:lst(ui.recall.options,3).filter(function(o){ return o&&/^[abc]$/.test(o.id)&&str(o.text); }).map(function(o){ return {id:o.id, text:str(o.text,300)}; })};
  /* наставник-модель (server/lib/agent/ask/lead.js): быстрые ответы, что подсветить на чертеже, сверка, передача человеку — только когда их прислал сервер */
  var L=ui.lead; if(L&&typeof L==='object') v.lead={move:str(L.move,12), fixed:L.fixed===true, card:L.card===true, human:L.human===true, say:lst(L.say,2).map(function(x){ return str(x,44); }).filter(Boolean),
    hl:lst(ui.hl,6).filter(function(x){ return typeof x==='string'&&/^[A-Za-z][₀-₉]*[′″‴]?$/.test(x); })};
  return v.text||v.buttons.length||v.choices.length||v.recall?v:null; }

/* тело хода /turn по месту студента */
function body(p,x){ var b={task:{id:p.t, seed:p.seed}, k:p.k, mode:p.mode==='watch'?'watch':'try'}; if(p.hard===true) b.task.hard=true; for(var k in x) b[k]=x[k]; return b; }

/* логика шторки без DOM. D: {M — window.Marmelad, now(), change(s) — перерисовать} */
function create(D){ var M=D.M, now=D.now||Date.now, change=D.change||function(){};
  var s={on:false, ask:false, bridge:false, pos:'closed', log:[], offer:null, busy:false, err:false, consent:null, openedAt:0};
  function ch(){ try{ change(s); }catch(e){} }
  function here(){ try{ return M.here&&M.here(); }catch(e){ return null; } }
  function take(ui){ if(!s.on) return; var v=view(ui); if(!v) return;
    if(v.offer){ if(s.pos==='closed'){ s.offer=v.offer; ch(); } return; }
    s.log.push({who:'ag', text:v.text, buttons:v.buttons, choices:v.choices, recall:v.recall, rate:v.rate, lead:v.lead||null, shownAt:now()}); if(s.log.length>60) s.log.splice(0,s.log.length-60);
    s.offer=null; if(v.open&&s.pos==='closed'){ s.pos='half'; s.openedAt=now(); }   /* агент открывает сам не больше чем наполовину */
    ch(); }
  function run(pr){ s.busy=true; s.err=false; ch();
    return Promise.resolve(pr).then(function(r){ s.busy=false; if(!r) s.err=true; ch(); return r; },function(){ s.busy=false; s.err=true; ch(); return null; }); }
  var A={
    state:function(){ return s; },
    init:function(){ return Promise.resolve(M&&M.cfg?M.cfg():null).then(function(c){
        s.on=!!(c&&c.agent===1); s.ask=s.on&&c.ask===1; s.bridge=s.on&&c.bridge===1;
        if(s.on&&M.onUi) M.onUi(take); ch(); return s.on; },function(){ return false; }); },
    open:function(src){ if(!s.on||s.pos!=='closed') return; root?.MarmaladeFX?.open(); var p=here(), off=s.offer;
      s.pos='half'; s.openedAt=now(); s.offer=null;
      if(p){ M.open(p,src==='offer'?'offer':'self'); M.pos(p,'closed','half'); }
      if(src==='offer'&&off&&p){ M.offer(p,'go',off.mo); run(M.turn(body(p,{offer:off.mo}))); }
      if(s.bridge&&!s.consent&&M.consent) Promise.resolve(M.consent()).then(function(c){ if(c&&typeof c==='object'){ s.consent={on:c.on===true&&c.stale!==true, cur:c.cur, text:str(c.text,6000)}; ch(); } },function(){});
      ch(); },
    dismiss:function(){ var p=here(), off=s.offer; if(!off) return; s.offer=null; if(p) M.offer(p,'no',off.mo); ch(); },
    close:function(from){ if(s.pos==='closed') return; var p=here(); if(p){ M.pos(p,s.pos,'closed'); M.close(p,now()-s.openedAt,from); } s.pos='closed'; ch(); },
    size:function(to){ if(!POS[to]||to===s.pos||s.pos==='closed'||to==='closed') return; var p=here(); if(p) M.pos(p,s.pos,to); s.pos=to; ch(); },
    /* свой вопрос — только при ask:1 и известном шаге */
    send:function(text){ text=str(text,1500).trim(); var p=here(); if(!s.on||!s.ask||!text||!p||s.busy) return null;
      s.log.push({who:'me', text:text}); return run(M.ask(p,{text:text, where:str(root&&root.location?root.location.hash:'',48)})); },
    act:function(a){ var p=here(); if(!s.on||!p||s.busy||typeof a!=='string') return null; M.act(p,a,'go'); return run(M.turn(body(p,{act:a}))); },
    topic:function(t){ var p=here(); if(!s.on||!s.ask||!p||s.busy||typeof t!=='string') return null; return run(M.ask(p,{topic:t})); },
    pick:function(id){ var p=here(), last=s.log[s.log.length-1]; if(!p||!last||!last.recall) return; M.recall(p,id,now()-(last.shownAt||now())); last.recall=null; ch(); },
    rate:function(good){ var last=s.log[s.log.length-1]; if(!last||!last.rate) return; M.rate(last.rate,good===true); last.rate=null; last.rated=true; ch(); },
    agree:function(on){ if(!s.consent) return; s.consent.on=!!on; ch(); return on?M.agree(s.consent.cur):M.revoke(); }
  };
  return A; }

if(typeof module!=='undefined'&&module.exports) module.exports={create:create, view:view, body:body};
if(!root||!root.document) return;

/* ─── DOM: вёрстка только классами sht-*, вид — shtorka.css ─── */
var d=root.document, T=root.SHTORKA_TEXT||{};
function t(k){ return typeof T[k]==='string'?T[k]:''; }
function el(tag,cls,txt){ var e=d.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; }
function btn(cls,txt,fn){ var b=el('button',cls,txt); b.type='button'; b.addEventListener('click',fn); return b; }
var R=null, back=null, W={};
/* один Мармелад на странице (window.ONE_AGENT и окно new/rk3tutor.js — RK3T.lk): своей кнопки и панели у шторки нет.
   Предложение агента — свечение звезды Мармелада (TUTORGLOW), реплики и кнопки приёмов — в общем окне; логика (create) та же. */
/* ловушка поздних частей (tools/site-build.js, lateLoader): само обращение к RK3T догрузило бы их раньше простоя — сначала смотрим, не ловушка ли это */
function oneOk(){ var x=Object.getOwnPropertyDescriptor(root,'RK3T'); if(!x||x.get) return false; return !!(root.ONE_AGENT&&root.RK3T&&root.RK3T.one&&typeof root.RK3T.lk==='function'); }
/* 27.12: какой вид — решает только ONE_AGENT. При входе через главную части страницы догружаются по очереди, и окно (rk3tutor.js) появляется
   позже шторки: раньше она в этот миг рисовала свою голую панель и кнопку до конца визита. Теперь ждёт окно. */
function oneWait(){ if(ONE.wait) return; ONE.wait=setTimeout(function(){ ONE.wait=0; if(R) drawOne(R.state()); },300); }
function start(){ if(!root.Marmelad) return; var one=!!root.ONE_AGENT;
  var C=create({M:root.Marmelad, change:function(s){ if(one) drawOne(s); else draw(s); }});
  C.init().then(function(on){ if(!on) return; R=C; if(!one) build(); if(one) drawOne(C.state()); else draw(C.state()); }); }
function esc(x){ return String(x==null?'':x).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
var ONE={off:null, busy:false, err:false, obs:null, wait:0};
/* подписи из ответа — живые: касание мигает этой точкой на чертеже */
function pts(text,hl){ var h=esc(text); if(!hl.length) return h; var L=hl.slice().sort(function(a,b){ return b.length-a.length; }), re;
  try{ re=new RegExp('(^|[^A-Za-zА-Яа-яЁё0-9₀-₉′″‴])('+L.join('|')+')(?![A-Za-zА-Яа-яЁё0-9₀-₉′″‴;])','g'); }catch(e){ return h; }
  return h.replace(re,function(_,a,l){ return a+'<button type="button" class="ld-pt" data-ld-pt="'+l+'" aria-label="Показать '+l+' на чертеже">'+l+'</button>'; }); }
function svgNow(){ var a=d.querySelectorAll('.pl-paper svg.dwg,.pl-paper svg,.igb-pic svg'); for(var i=0;i<a.length;i++){ var b=a[i].getBoundingClientRect(); if(b.width>40&&b.bottom>0&&b.top<root.innerHeight) return a[i]; } return a[0]||null; }
function flash(L){ try{ var v=svgNow(); if(v&&root.ORIGIN&&ORIGIN.hl) ORIGIN.hl(v,L); }catch(e){} }
function leadHTML(m){ var L=m.lead, h='<p class="ld-t">'+pts(m.text,L.hl)+'</p>';
  if(L.human||/^(explain|near|check)$/.test(L.move)) h+='<p class="ld-ok">'+esc(t(L.human?'leadHuman':L.fixed?'leadFixed':'leadOk'))+(L.card?' · '+esc(t('leadCard')):'')+'</p>';
  var b=L.say.map(function(x){ return '<button type="button" class="rk3t-ch" data-ld-say="'+esc(x)+'">'+esc(x)+'</button>'; });
  if(L.human) b.push('<a class="rk3t-a pri" href="#/ask">'+esc(t('leadAsk'))+'</a>');
  return h+(b.length?'<div class="rk3t-acts">'+b.join('')+'</div>':''); }
function oneHTML(m,s){ if(m.lead) return leadHTML(m); var h='<p>'+esc(m.text)+'</p>', b=[];
  if(m.recall){ h+='<p><b>'+esc(t('recallTitle'))+'.</b> '+esc(m.recall.q)+'</p>'; m.recall.options.forEach(function(o){ b.push('<button type="button" class="rk3t-a" data-sht-pick="'+esc(o.id)+'">'+esc(o.text)+'</button>'); }); }
  if(m.choices.length){ h+='<p>'+esc(t('clarify'))+'</p>'; m.choices.forEach(function(c){ b.push('<button type="button" class="rk3t-a" data-sht-topic="'+esc(c.topic)+'">'+esc(c.label)+'</button>'); }); }
  m.buttons.forEach(function(x){ b.push('<button type="button" class="rk3t-a" data-sht-act="'+esc(x.act)+'">'+esc(x.label)+'</button>'); });
  if(m.rate){ b.push('<button type="button" class="rk3t-a" data-sht-rate="1">'+esc(t('rateUp'))+'</button>'); b.push('<button type="button" class="rk3t-a" data-sht-rate="0">'+esc(t('rateDown'))+'</button>'); }
  if(b.length) h+='<div class="rk3t-acts">'+b.join('')+'</div>';
  if(s.bridge&&s.consent&&!s.consent.on) h+='<label class="rk3t-cons"><input type="checkbox" data-sht-cons> '+esc(t('consentLabel'))+'</label>';
  return h; }
function oneBind(el){ function on(sel,f){ el.querySelectorAll(sel).forEach(function(b){ b.addEventListener('click',function(){ f(b); }); }); }
  on('[data-sht-act]',function(b){ R.act(b.getAttribute('data-sht-act')); }); on('[data-sht-topic]',function(b){ R.topic(b.getAttribute('data-sht-topic')); });
  on('[data-sht-pick]',function(b){ R.pick(b.getAttribute('data-sht-pick')); }); on('[data-sht-rate]',function(b){ R.rate(b.getAttribute('data-sht-rate')==='1'); });
  on('[data-ld-pt]',function(b){ flash([b.getAttribute('data-ld-pt')]); });
  on('[data-ld-say]',function(b){ var q=b.getAttribute('data-ld-say'); if(R.state().busy) return; try{ root.RK3T.lk({q:q, pend:1}); }catch(e){} R.send(q); });
  var cb=el.querySelector('[data-sht-cons]'); if(cb) cb.addEventListener('change',function(){ R.agree(cb.checked); }); }
/* окно Мармелада закрыли — шторка тоже закрыта (позиция и время открытия — в события агента, как у своей панели) */
function oneWatch(s){ if(s.pos==='closed'||ONE.obs) return; var w=d.querySelector('section.rk3t'); if(!w||!root.MutationObserver) return;
  ONE.obs=new MutationObserver(function(){ if(!w.classList.contains('on')&&R&&R.state().pos!=='closed'){ R.close('x'); } if(!R||R.state().pos==='closed'){ ONE.obs.disconnect(); ONE.obs=null; } });
  ONE.obs.observe(w,{attributes:true, attributeFilter:['class']}); }
function drawOne(s){ if(!oneOk()){ oneWait(); return; } var K=root.RK3T;
  try{
    if(s.offer&&s.pos==='closed'&&ONE.off!==s.offer){ ONE.off=s.offer; var o=s.offer;
      if(root.TUTORGLOW&&TUTORGLOW.glow) TUTORGLOW.glow({id:'sht:'+String(o.mo||''), text:o.text, go:t('offerGo'), no:t('offerNo'), onGo:function(){ R.open('offer'); }, onNo:function(){ R.dismiss(); }}); }
    if(s.busy&&!ONE.busy) K.lk({pend:1}); ONE.busy=s.busy;
    s.log.forEach(function(m){ if(m.who!=='ag'||m.one) return; m.one=1; K.lk({h:oneHTML(m,s), hs:'<p>'+esc(m.text)+'</p>', bind:oneBind}); ONE.last=m.text; root.AG_SHOWN=m.text; if(m.lead&&m.lead.hl.length) setTimeout(function(){ flash(m.lead.hl); },350); });   /* ответ уже в окне: тот, кто спрашивал (luka.js), второй раз его не печатает */
    if(s.err&&!s.busy&&!ONE.err) K.lk({h:'<p>'+esc(t('failed'))+'</p>'}); ONE.err=s.err&&!s.busy;
    oneWatch(s);
  }catch(e){} }
function build(){
  var css=el('link'); css.rel='stylesheet'; css.href='shtorka.css?v=1'; d.head.appendChild(css);
  var box=el('div','sht'); box.setAttribute('data-sht','');
  W.offer=el('div','sht-offer'); W.offer.hidden=true;
  W.offerText=btn('sht-offer-text','',function(){ back=d.activeElement; R.open('offer'); });
  W.offer.appendChild(W.offerText); W.offer.appendChild(btn('sht-offer-go',t('offerGo'),function(){ back=d.activeElement; R.open('offer'); }));
  W.offer.appendChild(btn('sht-offer-no',t('offerNo'),function(){ R.dismiss(); }));
  W.launch=btn('sht-launch',t('launcher'),function(){ back=W.launch; R.open('self'); });
  W.launch.setAttribute('aria-label',t('launcherAria')); W.launch.setAttribute('aria-expanded','false'); W.launch.setAttribute('aria-controls','shtPanel');
  W.panel=el('section','sht-panel'); W.panel.id='shtPanel'; W.panel.setAttribute('role','dialog'); W.panel.setAttribute('aria-label',t('panelAria')); W.panel.hidden=true;
  var head=el('header','sht-head'); head.appendChild(el('h2','sht-title',t('title')));
  W.size=btn('sht-size','',function(){ var s=R.state(); R.size(s.pos==='full'?'half':'full'); });
  head.appendChild(W.size);
  var x=btn('sht-close',t('close'),function(){ R.close('x'); }); x.setAttribute('aria-label',t('closeAria')); head.appendChild(x);
  W.log=el('div','sht-log'); W.log.setAttribute('aria-live','polite'); W.log.setAttribute('role','log');
  W.acts=el('div','sht-acts');
  W.consent=el('div','sht-consent'); W.consent.hidden=true;
  W.form=el('form','sht-form'); W.form.hidden=true;
  var lab=el('label','sht-label',t('inputLabel')); lab.htmlFor='shtIn';
  W.input=el('textarea','sht-input'); W.input.id='shtIn'; W.input.rows=2; W.input.maxLength=1500; W.input.placeholder=t('inputPlaceholder');
  W.input.setAttribute('autocomplete','off'); W.input.setAttribute('spellcheck','true');
  W.send=el('button','sht-send',t('send')); W.send.type='submit';
  W.form.appendChild(lab); W.form.appendChild(W.input); W.form.appendChild(W.send);
  W.form.addEventListener('submit',function(e){ e.preventDefault(); var v=W.input.value; if(R.send(v)) W.input.value=''; });
  W.input.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); if(W.form.requestSubmit) W.form.requestSubmit(); else W.send.click(); } });
  W.panel.appendChild(head); W.panel.appendChild(W.log); W.panel.appendChild(W.acts); W.panel.appendChild(W.consent); W.panel.appendChild(W.form);
  box.appendChild(W.offer); box.appendChild(W.launch); box.appendChild(W.panel); d.body.appendChild(box);
  d.addEventListener('keydown',function(e){ if(e.key==='Escape'&&R&&R.state().pos!=='closed'){ e.stopPropagation(); R.close('esc'); } },true);
  W.wasPos='closed'; }
function line(cls,who,text){ var r=el('div','sht-msg '+cls); r.appendChild(el('span','sht-who',who)); r.appendChild(el('p','sht-text',text)); return r; }
function draw(s){ if(!W.panel) return;
  var open=s.pos!=='closed', p=R&&root.Marmelad.here&&root.Marmelad.here();
  W.offer.hidden=open||!s.offer; if(s.offer) W.offerText.textContent=s.offer.text;
  W.launch.hidden=open; W.launch.setAttribute('aria-expanded',open?'true':'false');
  W.panel.hidden=!open; W.panel.setAttribute('data-pos',s.pos);
  W.size.textContent=s.pos==='full'?t('collapse'):t('expand');
  /* лента */
  W.log.textContent='';
  if(!s.log.length) W.log.appendChild(line('sht-msg-ag',t('agent'),p?(s.ask?t('hello'):t('helloNoAsk')):t('noTask')));
  s.log.forEach(function(m){ if(m.text) W.log.appendChild(line(m.who==='me'?'sht-msg-me':'sht-msg-ag',m.who==='me'?t('you'):t('agent'),m.text)); });
  if(s.busy) W.log.appendChild(el('p','sht-status',t('thinking')));
  else if(s.err) W.log.appendChild(el('p','sht-status sht-err',t('failed')));
  W.log.scrollTop=W.log.scrollHeight;
  /* действия последней реплики агента */
  W.acts.textContent=''; var last=s.log[s.log.length-1];
  if(last&&last.who==='ag'&&!s.busy){
    if(last.recall){ var rc=el('div','sht-recall'); rc.appendChild(el('p','sht-recall-title',t('recallTitle'))); rc.appendChild(el('p','sht-recall-q',last.recall.q));
      last.recall.options.forEach(function(o){ rc.appendChild(btn('sht-btn sht-opt',o.text,function(){ R.pick(o.id); })); }); W.acts.appendChild(rc); }
    if(last.choices.length){ W.acts.appendChild(el('p','sht-clarify',t('clarify'))); last.choices.forEach(function(c){ W.acts.appendChild(btn('sht-btn sht-choice',c.label,function(){ R.topic(c.topic); })); }); }
    last.buttons.forEach(function(b){ var e=btn('sht-btn sht-act',b.label,function(){ R.act(b.act); }); e.setAttribute('data-act',b.act); W.acts.appendChild(e); });
    if(last.rate){ W.acts.appendChild(btn('sht-btn sht-rate sht-rate-up',t('rateUp'),function(){ R.rate(true); })); W.acts.appendChild(btn('sht-btn sht-rate sht-rate-down',t('rateDown'),function(){ R.rate(false); })); }
    else if(last.rated) W.acts.appendChild(el('p','sht-status',t('rateThanks'))); }
  W.acts.hidden=!W.acts.childNodes.length;
  /* согласие: только при bridge:1, галочка снята, пока студент сам не поставил */
  W.consent.hidden=!s.consent;
  if(s.consent&&!W.consent.firstChild){
    var cb=el('input','sht-consent-box'); cb.type='checkbox'; cb.id='shtConsent'; cb.checked=false;
    cb.addEventListener('change',function(){ R.agree(cb.checked); });
    var cl=el('label','sht-consent-label',t('consentLabel')); cl.htmlFor='shtConsent';
    var more=el('p','sht-consent-text'); more.hidden=true; more.id='shtConsentText';
    var mb=btn('sht-consent-more',t('consentMore'),function(){ more.hidden=!more.hidden; mb.textContent=more.hidden?t('consentMore'):t('consentLess'); mb.setAttribute('aria-expanded',more.hidden?'false':'true'); });
    mb.setAttribute('aria-controls','shtConsentText'); mb.setAttribute('aria-expanded','false');
    W.consent.appendChild(cb); W.consent.appendChild(cl); W.consent.appendChild(mb); W.consent.appendChild(more); W.cbox=cb; W.ctext=more; }
  if(s.consent&&W.cbox){ W.cbox.checked=s.consent.on===true; W.ctext.textContent=s.consent.text||''; }
  /* поле вопроса: только при ask:1 и известном шаге */
  W.form.hidden=!(s.ask&&p); W.input.disabled=s.busy; W.send.disabled=s.busy;
  /* фокус: открыли — в шторку, закрыли — обратно */
  if(open&&W.wasPos==='closed'){ var f=!W.form.hidden?W.input:W.panel.querySelector('.sht-act,.sht-close'); if(f) try{ f.focus(); }catch(e){} }
  if(!open&&W.wasPos!=='closed'){ var b=back&&d.contains(back)&&!back.hidden?back:W.launch; try{ b.focus(); }catch(e){} back=null; }
  W.wasPos=s.pos; }
if(d.readyState==='loading') d.addEventListener('DOMContentLoaded',start); else start();
root.Shtorka={state:function(){ return R?R.state():null; }};
})(typeof window!=='undefined'?window:null);
