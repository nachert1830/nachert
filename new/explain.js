/* ═══ V5 e12-explain «Объясни одной фразой» — по ШАГУ (волна 2, docs/lab/WAVE2-SPEC.md §3 и «Подача через наставника») ═══
   «Решу сам» РК3. Ключевой шаг варианта — k = QV(Q.why.k, q) (тот же шаг, где в «Смотрю» стоит вопрос «почему»), если есть шаг k + 1.
   Вопрос, три объяснения и пояснение — Q.why этой темы (server/lib/rk3/gen.js → QS, сервер считает его на задаче: index.js → qsFor);
   верное объяснение — o[0] (так у всех вопросов шага), на экране — вперемешку.
   События (LABC.ev; поля — server/lib/lab/index.js → clean2):
     stp {t, sd, k, h, ks}  — каждое «Сверить» шага в «Решу сам», В ОБЕИХ ветвях (h — ступень подсказки 0–2, ks:1 — ключевой шаг);
     chk {t, sd, m, ok}     — итог «Сверь лист по пунктам», В ОБЕИХ ветвях (m — 0/1 по пунктам; у задачи с ответом числом m:'');
     expl {t, sd, k, a}     — a='show' кнопка наставника загорелась, 'go' — нажал «Давай», 'no' — «Не сейчас» (только ветвь on);
     expl {t, sd, k, ok}    — ответ на вопрос (ok — верный).
   Ветвь шага — LABC.stepOn('e12-explain', t, sd, k) (lab_force_e12-explain=on — включено на каждом ключевом шаге, для показа).
   on: после «Сверить» ключевого шага существующая кнопка наставника мягко загорается (TUTORGLOW); нажал — в окне наставника его
   репликой вопрос и три объяснения его кнопками; ответ — «Верно.» или «Вот почему так: …» одной фразой. Ничего не запирает,
   в подсказки (h) не входит. Не нажал — гаснет при переходе к другому шагу. off — свечения нет, сайт как есть.
   Не загорается после неверной сверки (H1) и если на шаге была строка e1 «Застрял?»; одно свечение за раз — очередь TUTORGLOW.
   Всё в try/catch: сбой = обычный сайт. Вызовы — из new/index.html (метки S4): EXPL.stp на «Сверить», EXPL.chk в итоге «Решу сам». */
(function(){ 'use strict';
const ID='e12-explain', FAILTAIL=15000, DELAY=700, TTL=180000;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip=h=>String(h==null?'':h).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const QV=(x,q)=>typeof x==='function'?x(q):x;
const sdOf=CUR=>(CUR.seed>>>0).toString(36);
const ev=(e,o)=>{ try{ if(window.LABC&&LABC.ev) LABC.ev(e,o); }catch(x){} };
/* одна фраза пояснения: первое предложение Q.why.e */
const first=s=>{ s=strip(s); const m=/^(.+?[.!?])(\s+(?=[А-ЯЁA-Z«])|$)/.exec(s); return m?m[1]:s; };

/* ключевой шаг варианта; -1 — нет (нет вопроса «почему», нет следующего шага, не «Решу сам», «Пример с пропусками») */
function key(CUR){ try{ if(!CUR||CUR.mode!=='try'||CUR.fd!=null||!CUR.sq||!CUR.sq.steps) return -1; const W=CUR.Q&&CUR.Q.why; if(!W) return -1;
  const k=+QV(W.k,CUR.sq), N=CUR.sq.steps.length; return Number.isInteger(k)&&k>=0&&k+1<N?k:-1; }catch(e){ return -1; } }

/* только что была неверная сверка (момент H1): карточка ошибки на экране или событие fail / res ok=0 за последние FAILTAIL */
let failT=0;
function h1(){ try{ if(document.querySelector('[data-labfail]')) return true; }catch(e){} return Date.now()-failT<FAILTAIL; }
/* e1 «Застрял?» был на этом шаге (строка на экране сейчас или событие nudge этого шага в этом варианте) */
let nudged={};
function e1(id,sd,k){ try{ if(document.querySelector('.lab-nudge')) return true; }catch(e){} return !!nudged[id+':'+sd+':'+k]; }
/* слежение за событиями сайта: nudge и неверные сверки — из журнала LABC.sent (каждая запись — один раз); раз в секунду на шагах РК3 */
const SEEN=typeof WeakSet==='function'?new WeakSet():null;
function scan(){ try{ const S=window.LABC&&LABC.sent; if(!S||!SEEN) return; const C=ctx();
  for(const x of S){ if(!x||typeof x!=='object'||SEEN.has(x)) continue; SEEN.add(x);
    if(x.e==='nudge'&&C&&C.kind==='topic'&&x.t===C.id) nudged[x.t+':'+sdOf(C)+':'+x.k]=1;
    if(x.e==='fail'||(x.e==='res'&&x.ok===0)) failT=Date.now(); } }catch(e){} }
setInterval(()=>{ if(/^#\/ng\/rk3\/p\//.test(location.hash||'')) scan(); },1000);
const ctx=()=>{ try{ return window.RK3P&&RK3P.tutorCtx?RK3P.tutorCtx():null; }catch(e){ return null; } };
const same=(id,seed,k)=>{ const C=ctx(); return !!C&&C.kind==='topic'&&C.mode==='try'&&C.id===id&&C.seed===seed&&C.k===k; };

/* свечение живёт, пока студент на этом шаге; ушёл — гаснет */
let mine=null, poll=0;
function watch(){ clearInterval(poll); poll=setInterval(()=>{ try{ const G=window.TUTORGLOW; if(!mine){ clearInterval(poll); poll=0; return; }
  const act=G&&G.active===mine.gid;
  if(!same(mine.id,mine.seed,mine.k)){ if(act) G.clear(); mine=null; return; }
  if(G&&!act&&mine.lit) mine=null; }catch(e){ mine=null; } },400); }

/* «Сверить» шага k в «Решу сам» (вызов — до перерисовки шага) */
function stp(CUR,id,k){ try{ scan(); if(!CUR||CUR.mode!=='try'||!CUR.sq||!id||!(k>=0)) return;
  const sd=sdOf(CUR), kk=key(CUR), ks=kk>=0&&k===kk, h=Math.max(0,Math.min(2,+((CUR.hint||{})[k])||0));
  const e={t:id,sd,k,h}; if(ks) e.ks=1; ev('stp',e);
  if(!ks) return;
  if(!(window.LABC&&LABC.stepOn&&LABC.stepOn(ID,id,sd,k)===true)) return;   /* off — сайт как есть */
  if(e1(id,sd,k)) return;                                                   /* строка e1 была на этом шаге — свечения нет */
  const seed=CUR.seed, W=CUR.Q.why, q=CUR.sq;
  setTimeout(()=>{ try{ light(CUR,id,sd,seed,k,W,q); }catch(x){} },DELAY); }catch(x){} }

function light(CUR,id,sd,seed,k,W,q){ const G=window.TUTORGLOW; scan();
  if(!G||!G.glow||!same(id,seed,k)||h1()||e1(id,sd,k)) return false;
  const o=QV(W.o,q); if(!Array.isArray(o)||o.length<3||!strip(QV(W.q,q))) return false;
  const gid='e12:'+id+':'+sd+':'+k, base={t:id,sd,k};
  const ok=G.glow({id:gid,text:'Шаг '+(k+1)+' сверен. Объяснишь одной фразой, почему он именно такой?',go:'Давай',no:'Не сейчас',ttl:TTL,
    onShow(){ if(!same(id,seed,k)){ try{ G.clear(); }catch(x){} return; } if(mine&&mine.gid===gid) mine.lit=1; ev('expl',Object.assign({a:'show'},base)); },
    onGo(){ ev('expl',Object.assign({a:'go'},base)); ask(base,W,q); },
    onNo(){ ev('expl',Object.assign({a:'no'},base)); }});
  if(ok){ mine={gid,id,seed,k,lit:G.active===gid?1:0}; watch(); }
  return ok; }

/* вопрос в окне наставника: реплика и три объяснения его кнопками; ответ — одна фраза */
/* три объяснения — длинные фразы: те же кнопки ответов наставника, только столбцом и с переносом строк */
function css(){ try{ if(document.getElementById('ex-css')) return; const st=document.createElement('style'); st.id='ex-css';
  st.textContent='.rk3t .lk-host .ex-q{flex-direction:column;align-items:stretch;margin-top:10px}.rk3t .lk-host .ex-q button{justify-content:flex-start;text-align:left;white-space:normal;border-radius:14px;padding:9px 13px;line-height:1.3}';
  document.head.appendChild(st); }catch(e){} }
const shuf=a=>{ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
function ask(base,W,q){ try{ const R=window.RK3T; if(!R||!R.lk) return; css();
  const text=strip(QV(W.q,q)), o=QV(W.o,q).slice(0,3).map(strip), e=QV(W.e,q), ord=shuf([0,1,2]); let done=0;
  const head='<p><b>'+esc(text)+'</b></p>';
  const h=head+'<div class="tg-q lk-q ex-q">'+ord.map(i=>'<button type="button" data-ex="'+i+'">'+esc(o[i])+'</button>').join('')+'</div>';
  R.lk({h,hs:head,bind:host=>{ try{ if(!host) return; host.querySelectorAll('[data-ex]').forEach(b=>{ b.disabled=!!done; b.onclick=()=>{ try{ if(done) return; done=1;
      host.querySelectorAll('[data-ex]').forEach(x=>{ x.disabled=true; }); const i=+b.dataset.ex, right=i===0;
      ev('expl',Object.assign({},base,{ok:right?1:0}));
      R.lk({q:o[i],h:right?'<p><b>Верно.</b></p>':'<p><b>Вот почему так:</b> '+esc(first(e))+'</p>'}); }catch(x){} }; }); }catch(x){} }}); }catch(x){} }

/* итог «Решу сам»: «Сверь лист по пунктам» (m — 0/1 по отмеченным пунктам) или ответ числом (m:'') — в обеих ветвях */
function chk(CUR,id,ok,num){ try{ scan(); if(!CUR||CUR.mode!=='try'||!CUR.sq||!id) return; let m='';
  if(!num){ const L=[].slice.call(document.querySelectorAll('#rk3Sol [data-schk] [data-schki]')).sort((a,b)=>+a.dataset.schki - +b.dataset.schki);
    m=L.map(x=>x.checked?'1':'0').join(''); if(m.length>40) m=m.slice(0,40); }
  ev('chk',{t:id,sd:sdOf(CUR),m,ok:ok?1:0}); }catch(x){} }

window.EXPL={stp,chk,key,_:{first,h1,e1,light,ask,scan,get mine(){ return mine; }}};
})();
