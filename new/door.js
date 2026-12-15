/* ═══ DOOR — «сайт подстраивается под тебя»: видимая персонализация ═══
   (а) DOOR.hub(v,c) — на странице РК3 (#/ng/rk3): «Твой следующий шаг» (главная кнопка + ещё два хода из RK3E.today),
       у каждого — строка «почему» фактом (RK3E.whyText); список всех тем свёрнут под «Все темы ▾».
   (б) DOOR.know(v,c) — экран «Что я о тебе знаю» (#/me/know): по темам — освоено / в процессе / дыра, когда начнёшь забывать,
       типичные срывы, прогноз готовности (с пометкой «прогноз»). Гость — по движку в браузере (localStorage nch2_rk3p, lk/lib/rk3engine.js);
       вошедший — дополнительно сводка Мармелада-2 с сервера (GET /api/agent/me, только о нём самом).
   Работает офлайн и без ИИ: сервер — добавка; нет ответа / агент выключен — блока нет. Движок не загрузился — ничего не меняется.
   В new/index.html — две точки вызова (hubView и OWNER.view). Классы — префикс dr-, стили — door.css. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* на плане РК3 слова «билет» нет (правило сайта) — частота подписывается «прошлых РК» */
const NN=o=>Object.assign({},o,{noun:'прошлых РК'});
const KNOW='#/me/know', STEP=id=>'#/ng/rk3/p/'+id;
const days=n=>{ n=Math.abs(n); const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?'день':(m>=2&&m<=4&&(h<12||h>14))?'дня':'дней'); };

/* ── (а) лента на странице РК3 ── */
function hub(v,c){ if(!window.RK3E||!c) return;
  const hero=v.querySelector('.rkp-hero'), go=hero&&hero.querySelector('.rkp-go[data-rk3pick]'); if(!go) return;
  let pl; try{ pl=RK3E.today(c.s,3,c.o); }catch(e){ return; } if(!pl||!pl.length) return;
  const main=pl[0], why=hero.querySelector('.rkp-why');
  /* главная карточка: подпись и название над кнопкой, «почему» фактом под ней */
  if(main.kind==='step'){ const k=document.createElement('div'); k.className='dr-k';
    k.innerHTML='<span>Твой следующий шаг</span><b>Шаг '+(RK3E.IDS.indexOf(main.id)+1)+' · '+esc(c.title(main.id))+'</b>'; go.parentNode.insertBefore(k,go); }
  else { const k=document.createElement('div'); k.className='dr-k'; k.innerHTML='<span>Твой следующий шаг</span>'; go.parentNode.insertBefore(k,go); }
  let wt=''; try{ wt=RK3E.whyText(main,c.s,NN(c.o)); }catch(e){}
  if(wt){ if(why) why.textContent=wt; else { const p=document.createElement('p'); p.className='rkp-why'; p.textContent=wt; go.after(p); } }
  /* ещё два хода на сегодня */
  const more=pl.slice(1).filter(p=>p.kind==='step'&&!c.lock(p.id));
  const box=document.createElement('div'); box.className='dr-more';
  box.innerHTML=(more.length?'<p class="dr-h">Потом сегодня</p>'+more.map((p,i)=>{ let w=''; try{ w=RK3E.whyText(p,c.s,NN(c.o)); }catch(e){}
      return '<a class="dr-row" href="'+STEP(p.id)+'" data-dr="'+i+'"><b>Шаг '+(RK3E.IDS.indexOf(p.id)+1)+' · '+esc(c.title(p.id))+'</b><span>'+esc(w)+'</span></a>'; }).join(''):'')
    +'<a class="dr-know" href="'+KNOW+'">Что я о тебе знаю →</a>';
  (why||go).after(box);
  box.querySelectorAll('[data-dr]').forEach(a=>a.addEventListener('click',()=>{ try{ c.pick(more[+a.dataset.dr]); }catch(e){} }));
  /* все темы — под «Все темы ▾» (один тап) */
  const ol=v.querySelector('.rkq-steps'); if(ol&&!ol.closest('.dr-all')){ const d=document.createElement('details'); d.className='dr-all';
    d.innerHTML='<summary>Все темы <i aria-hidden="true">▾</i></summary>'; ol.parentNode.insertBefore(d,ol); d.appendChild(ol); } }

/* ── (б) «Что я о тебе знаю» ── */
const STATE={ok:['Освоено','ok'],mid:['В процессе','mid'],gap:['Дыра','gap'],none:['Не начато','none']};
function serverHTML(j,title){ if(!j||j.agent!==1||!(j.kc||[]).length) return '';
  const row=k=>'<li><b>'+esc(k.title)+'</b><span class="dr-p dr-'+k.state+'">'+Math.round(k.p*100)+' %</span>'+(k.due!=null&&k.state!=='gap'?'<em>'+(k.due<=0?'пора повторить':'повтор через '+days(k.due))+'</em>':'')+'</li>';
  const weak=j.kc.filter(k=>k.state!=='ok').slice(0,8), ok=j.kc.filter(k=>k.state==='ok').length;
  return '<section class="dr-box"><h2>Что ещё помнит Мармелад</h2><p class="dr-m">Сводка с сервера — только о тебе. Освоено понятий: <b>'+ok+'</b> из '+j.kc.length+' встреченных.</p>'
    +(weak.length?'<ul class="dr-ls">'+weak.map(row).join('')+'</ul>':'')
    +((j.errors||[]).length?'<h3>Ошибки, которые повторяются</h3><ul class="dr-ls">'+j.errors.map(e=>'<li><b>'+esc(e.title)+'</b><em>'+e.n+' '+(e.n%10===1&&e.n%100!==11?'раз':'раза')+'</em></li>').join('')+'</ul>':'')+'</section>'; }

function know(v,c){ const title=c.title;
  let K=null; if(window.RK3E){ try{ K=RK3E.know(c.s,c.o); }catch(e){} }
  const crumbs=[['Что я о тебе знаю']];
  let body;
  if(!K){ body='<div class="intro"><h1>Что я о тебе знаю</h1><p class="lead">Движок ещё грузится — открой страницу ещё раз через секунду.</p></div>'; }
  else {
    const S=K.steps, by=st=>S.filter(x=>x.state===st);
    const li=x=>'<li><a href="'+STEP(x.id)+'"><b>Шаг '+x.no+' · '+esc(title(x.id))+'</b>'
      +'<span class="dr-p dr-'+x.state+'">'+Math.round(x.p*100)+' %</span>'
      +(x.state==='ok'&&x.forget!=null?'<em>начнёшь забывать через '+(x.forget>=90?'3 месяца и больше':days(x.forget))+'</em>':x.state==='gap'?'<em>'+(x.fails?'не сходилось '+x.fails+' из '+x.tries:'вспомнить и решить сам')+'</em>':'')+'</a></li>';
    const grp=(st,open)=>{ const L=by(st); return L.length?'<details class="dr-g dr-g-'+st+'"'+(open?' open':'')+'><summary><span class="dr-dot"></span>'+STATE[st][0]+' <b>'+L.length+'</b></summary><ul class="dr-ls">'+L.map(li).join('')+'</ul></details>':''; };
    const bad=S.filter(x=>x.fails||x.hints).sort((a,b)=>b.fails-a.fails||b.hints-a.hints).slice(0,5);
    const R=K.ready;
    body='<div class="intro"><h1>Что я о тебе знаю</h1><p class="lead">Считается у тебя в браузере по тому, что ты решал в «Решу сам». Без интернета и без ИИ. Это подсказка, с чего начать, — не оценка.</p></div>'
      +(K.any?'<section class="dr-box dr-ready"><div><span class="dr-tag">прогноз</span><b>Готов к РК3 на '+R.pct+' %</b></div><p class="dr-m">Оценка по модели памяти на день РК3 — она может ошибаться. Чем больше решаешь, тем она точнее.</p></section>'
        +'<section class="dr-box"><h2>По темам</h2>'+grp('gap',true)+grp('mid',true)+grp('ok',true)+grp('none',false)+'</section>'
        +(bad.length?'<section class="dr-box"><h2>Где срывается</h2><ul class="dr-ls">'+bad.map(x=>'<li><a href="'+STEP(x.id)+'"><b>Шаг '+x.no+' · '+esc(title(x.id))+'</b><em>'+(x.fails?'не сошлось '+x.fails+' из '+x.tries:'')+(x.fails&&x.hints?', ':'')+(x.hints?'с подсказкой '+x.hints:'')+'</em></a></li>').join('')+'</ul></section>':'')
        :'<section class="dr-box"><p class="dr-m">Пока я о тебе ничего не знаю: нет ни одного решения. Реши один шаг — и здесь появится картина.</p><a class="btn pri" href="#/ng/rk3">К РК3 →</a></section>')
      +'<div id="drSrv"></div><a class="btn ghost dr-back" href="#/ng/rk3">← К подготовке к РК3</a>'; }
  v.innerHTML=c.page({crumbs,next:null,noBottom:true,cls:'dr-page',body});
  /* вошедший: сводка Мармелада-2 с сервера (если агент включён); нет ответа — блока нет */
  try{ const A=String(self.CLUB_API||'').replace(/\/$/,''); let t=''; try{ const x=localStorage.getItem('lk_tok'); try{ t=JSON.parse(x)||x||''; }catch(_){ t=x||''; } }catch(_){}
    if(A&&/^[A-Za-z0-9_-]{20,64}$/.test(String(t))&&window.fetch) fetch(A+'/api/agent/me',{headers:{authorization:'Bearer '+t},credentials:'omit',cache:'no-store'})
      .then(r=>r.ok?r.json():null).then(j=>{ const n=v.querySelector('#drSrv'); if(n&&v.isConnected) n.innerHTML=serverHTML(j,title); }).catch(()=>{}); }catch(e){}
  return 'Что я о тебе знаю'; }

window.DOOR={hub,know,_:{serverHTML,days}};
})();
