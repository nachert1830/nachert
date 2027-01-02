/* «Проверь свой лист» — экран ДЗ: студент решил на бумаге, сайт находит, где ошибка и чего он не понял, и даёт короткую задачу.
   window.FP.mount(host, {dz:'ng3', n, count, api, token, login, setN, openStep(шаг), start:'quiz'?}) → {destroy()}
   Ход: вариант и задача → «Уверен, что решил верно?» → «Расскажу, как делал» (касания, без чисел) или «Впишу ответ» →
   версия ошибки → «Так и было» → что верно и почему → короткая задача (fp-task.js) → когда вернуться → «Мои пробелы» (fp-map.js).
   Вся геометрия — на сервере (server/lib/agent/fp): верных чисел сюда не приходит. Замеры вводятся через fp-ui.js. */
(function(root){
'use strict';
const CSS=`
.fpx{font-family:var(--sans,system-ui,sans-serif);color:var(--ink,#15161a);max-width:680px;margin:0 auto}
.fpx *{box-sizing:border-box}
.fpx h2{font-size:22px;line-height:1.25;margin:0 0 6px}.fpx h2:focus,.fpx-q:focus{outline:none}
.fpx p{margin:0 0 12px;font-size:16px;line-height:1.5}
.fpx-mut{color:var(--mut,#5f6168)}
.fpx-card{background:var(--surf,#fff);border:1px solid var(--line,#d6dce6);border-radius:16px;padding:18px;margin:0 0 14px}
.fpx-q{font-size:18px;line-height:1.4;font-weight:650;margin:0 0 12px}
.fpx-row{display:flex;gap:10px;flex-wrap:wrap}.fpx-row>*{flex:1 1 200px}
.fpx-b,.fpx-o{font:600 16px/1.35 var(--sans,system-ui,sans-serif);min-height:48px;padding:11px 16px;border-radius:12px;border:1.5px solid var(--line,#c9d3e0);background:var(--surf,#fff);color:var(--ink,#15161a);cursor:pointer;text-align:left;width:100%;touch-action:manipulation}
.fpx-b small{display:block;font-weight:400;font-size:14px;color:var(--mut,#5f6168);margin-top:2px}
.fpx-b.pri{background:var(--acc,#2a5aa6);border-color:var(--acc,#2a5aa6);color:#fff;text-align:center}
.fpx-b.pri small{color:inherit;opacity:.85}
.fpx-b.c{text-align:center}.fpx-l{display:grid;gap:8px}
.fpx-b:focus-visible,.fpx-o:focus-visible,.fpx select:focus-visible{outline:3px solid var(--acc,#2a5aa6);outline-offset:2px}
.fpx-b[disabled],.fpx-o[disabled]{opacity:.55;cursor:default}
@media(hover:hover){.fpx-b:not(.pri):not([disabled]):hover,.fpx-o:not([disabled]):hover{border-color:var(--acc,#2a5aa6)}}
.fpx-pics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:8px}
.fpx-pics .fpx-o{padding:0;overflow:hidden;background:#fff}.fpx-pics svg{display:block;width:100%;height:auto}
.fpx-dots{display:flex;gap:6px;margin:0 0 12px}.fpx-dots i{width:22px;height:4px;border-radius:2px;background:var(--line,#d6dce6)}.fpx-dots i.on{background:var(--acc,#2a5aa6)}
.fpx label{display:block;font-size:14px;color:var(--mut,#5f6168);margin:0 0 4px}
.fpx select{font:600 16px/1.3 var(--sans,system-ui,sans-serif);min-height:48px;width:100%;max-width:220px;padding:10px 12px;border-radius:12px;border:1.5px solid var(--line,#c9d3e0);background:var(--surf,#fff);color:inherit;margin-bottom:14px}
.fpx-fix{border-left:3px solid var(--grn,#1f7a4f);padding:2px 0 2px 14px;margin:0 0 14px}
.fpx-err{border-left:3px solid var(--acc,#2a5aa6);padding:2px 0 2px 14px;margin:0 0 14px;font-size:17px;line-height:1.45}
/* экран замеров (fp-ui.js) — в том же виде */
.fpx .fp-ui :is(button,a){display:block;width:100%;max-width:none;min-height:48px;margin:8px 0 0;padding:11px 16px;border-radius:12px;border:1.5px solid var(--line,#c9d3e0);background:var(--surf,#fff);color:var(--ink,#15161a);font:600 16px/1.35 var(--sans,system-ui,sans-serif);text-align:left}
.fpx .fp-ui input{min-height:48px;border-radius:12px;font-size:17px}.fpx .fp-ui small{font-size:14px}
:root[data-theme=dark] .fpx{--grn:#5fd39a}
.fpx-back{background:none;border:0;padding:8px 0;min-height:44px;font:600 15px/1.3 var(--sans,system-ui,sans-serif);color:var(--acc,#2a5aa6);cursor:pointer}`;
const plural=(n,a,b,c)=>{ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c); };

function mount(host,o){ const doc=host.ownerDocument; let dead=false, sub=null, run=0, S={task:null, sure:null, hazy:false};
  if(!doc.getElementById('fpx-css')){ const s=doc.createElement('style'); s.id='fpx-css'; s.textContent=CSS; doc.head.appendChild(s); }
  const el=(t,c,x)=>{ const e=doc.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const box=el('section','fpx'), stage=el('div'), gaps=el('div'); box.append(stage,gaps); host.appendChild(box);
  const W=root.FPWAY.open(root.localStorage), wk=()=>o.dz+'|'+o.n; let dueN=null, wayEl=null;   /* «навигатор»: сколько осталось (fp-way.js) */
  const wayShow=()=>{ if(!wayEl||!wayEl.isConnected||!list||list.n!==o.n||dueN==null) return; const D=W.done(wk()); wayEl.textContent=W.text(wk(),list.items.filter(t=>!D.includes(t.id)).length,dueN); };
  let list=null;   /* {n, items} — задачи варианта: у разных вариантов ДЗ они разные */
  const btn=(text,f,c,small)=>{ const b=el('button','fpx-b'+(c?' '+c:''),text); b.type='button'; if(small) b.appendChild(el('small','',small)); b.addEventListener('click',()=>f(b)); return b; };
  const clear=()=>{ run++; if(sub){ try{ sub.destroy(); }catch(e){} sub=null; } stage.textContent=''; };
  const q=()=>({dz:o.dz, task:S.task&&S.task.id, n:o.n});
  async function call(b){ const r=await fetch(o.api+'/api/agent/fp',{method:b?'POST':'GET',headers:Object.assign({authorization:'Bearer '+o.token},b?{'content-type':'application/json'}:{}),credentials:'omit',cache:'no-store',body:b?JSON.stringify(b):undefined});
    const j=await r.json().catch(()=>({})); if(!r.ok){ const e=new Error(j.error||'Не получилось. Нажми ещё раз.'); e.status=r.status; throw e; } return j; }
  /* карточка экрана: заголовок получает фокус, чтобы диктор прочитал новое */
  function card(title,cls){ clear(); const c=el('div','fpx-card'), h=el(cls||'h2',cls?'fpx-q':'',title); h.tabIndex=-1; c.appendChild(h); stage.appendChild(c); if(S.moved) h.focus({preventScroll:true}); S.moved=true; if(stage.getBoundingClientRect().top<0) stage.scrollIntoView({block:'start'}); return c; }
  const back=(c,f,t)=>{ const b=el('button','fpx-back',t||'← К задачам'); b.type='button'; b.addEventListener('click',f||home); c.appendChild(b); };
  /* запрос с состоянием «жду» и понятной ошибкой: кнопки снова живые, выбор не теряется */
  async function ask(c,b,then){ const my=run, B=[...c.querySelectorAll('button')]; B.forEach(x=>x.disabled=true); c.setAttribute('aria-busy','true'); let m=c.querySelector('.fpx-m'); if(!m){ m=el('p','fpx-m fpx-mut'); m.setAttribute('role','status'); c.appendChild(m); } m.textContent='';
    try{ const r=await call(b); if(dead||my!==run) return; then(r); }
    catch(e){ if(dead||my!==run) return; B.forEach(x=>x.disabled=false); c.removeAttribute('aria-busy'); m.textContent=e.status===401?'Вход закончился. Войди снова — прогресс сохранён.':e.status===429?'Слишком часто. Подожди минуту.':e.status===400?e.message:'Нет связи. Нажми ещё раз.'; } }

  function home(){ S={task:null, sure:null, hazy:false, moved:S.moved}; const c=card('Проверь свой лист');
    c.appendChild(el('p','fpx-mut',/^ig/.test(o.dz)?'Начерти лист. Потом сравни его с моими вопросами: я найду, где ошибка, и покажу, чего ты не понял.':'Реши задачу на бумаге. Потом я найду, где ошибка, и покажу, чего ты не понял. Готовый ответ не покажу.'));
    if(!o.token){ login(c); return; }
    const l=el('label','','Твой вариант'), s=el('select'); s.id='fpxN'; l.htmlFor='fpxN'; s.appendChild(new Option('Выбери','')); for(let i=1;i<=o.count;i++) s.appendChild(new Option('Вариант '+i,i,false,i===o.n)); c.append(l,s);
    const L=el('div','fpx-l'), note=el('p','fpx-mut'); note.setAttribute('role','status'); wayEl=el('p'); wayEl.setAttribute('role','status'); c.append(wayEl,L,note); const show=()=>{ L.textContent=''; note.textContent=''; const D=W.done(wk()); list.items.forEach(t=>L.appendChild(btn(t.title,()=>{ S.task=t; W.start('sheet'); sure(); },'',D.includes(t.id)?'Сошлось':''))); wayShow();
      if(list.self){ const p=el('p','fpx-mut','Чертёж уже готов и скоро защита?'); p.style.margin='12px 0 0'; L.append(p,btn('А если подвинуть точку?',moved,'','Три вопроса по твоему варианту. Кто чертил сам — ответит')); } };
    const load=async()=>{ L.textContent=''; wayEl.textContent=''; if(!o.n) return; if(list&&list.n===o.n) return show(); const n=o.n, my=run; note.textContent='Загружаю задачи…'; try{ const r=await call({a:'tasks',dz:o.dz,n}); if(dead||my!==run||n!==o.n) return; list={n,items:r.items,self:r.self,find:r.find};  show(); }
      catch(e){ if(dead||my!==run||n!==o.n) return; note.textContent=e.status===401?'Вход закончился. Войди снова.':'Нет связи.'; if(e.status!==401) L.appendChild(btn('Загрузить ещё раз',load)); } };
    s.addEventListener('change',()=>{ o.n=+s.value||0; if(o.n&&o.setN) o.setN(o.n); load(); }); load(); const Z=el('p','fpx-mut','Ещё не чертил?'); Z.style.margin='16px 0 8px'; const P=el('div','fpx-l'); if(/^ng/.test(o.dz)) P.appendChild(btn('Найди чужую ошибку',()=>find1(c),'','Чужое решение, в одном шаге ошибка. Найдёшь её здесь — не сделаешь у себя')); P.appendChild(btn('Проверка за 5 минут',quizStart,'','По короткой задаче на каждую тему')); c.append(Z,P); map(); }

  /* ── проверка за 5 минут: по задаче на тему, одна попытка, разбор — в конце ── */
  function quizStart(){ S={task:null,sure:null,hazy:false,moved:S.moved}; const c=card('Проверка за 5 минут'); c.appendChild(el('p','fpx-mut','По одной короткой задаче на каждую тему. В конце покажу, что ты понял, а где пробел. Не знаешь — так и скажи: угадывать невыгодно.'));
    if(!o.token){ login(c); return; } c.appendChild(btn('Начать',()=>ask(c,{a:'quiz',course:/^ig/.test(o.dz)?'ig':'ng'},r=>r.topics.length?quiz(r.topics,0,[]):quizEnd([])),'pri')); back(c,home,'← Проверить свой лист'); map(); }
  function quiz(T,i,R){ if(i>=T.length) return quizEnd(R); clear(); gaps.textContent=''; const h=el('div','fpx-card'), top=el('p','fpx-mut',(i+1)+' из '+T.length), H=el('div'), topic=T[i], check=pick=>call({a:'pick',topic,pick,once:true}); top.style.marginBottom='8px'; h.append(top,H); stage.appendChild(h); if(stage.getBoundingClientRect().top<0) stage.scrollIntoView({block:'start'});
    const next=r=>{ R.push({topic,ok:!!r.right,text:r.text}); quiz(T,i+1,R); };
    sub=root.FPTASK.mount(H,{once:true, load:()=>call({a:'task',topic}), check, onDone:x=>next(x.r)}); const f=el('div'); f.appendChild(btn('Не знаю',b=>{ b.disabled=true; ask(f,{a:'pick',topic,pick:'',once:true},next); },'c')); f.style.marginTop='8px'; h.appendChild(f); back(h,quizStart,'← Прервать'); }
  /* «Найди чужую ошибку»: прививка до своей (fp-find.js, сервер find.js) */
  function find1(c,topic){ ask(c,{a:'find',dz:o.dz,topic},r=>{ clear(); gaps.textContent=''; const h=el('div','fpx-card'), H=el('div'), F=el('div'); h.append(H,F); stage.appendChild(h); if(stage.getBoundingClientRect().top<0) stage.scrollIntoView({block:'start'});
      sub=root.FPFIND.mount(H,{title:'Где ошибка? '+r.title, steps:r.steps, check:async i=>{ const x=await call({a:'findck',topic:r.topic,s:r.s,i}); return {ok:x.right,half:x.half,why:x.why,rule:x.rule}; },
        onDone:()=>{ const L=el('div','fpx-l'); L.style.marginTop='12px'; L.append(btn('Ещё одно решение',()=>find1(h),'pri'),btn('Решить самому задачу на эту тему',()=>task(r.topic),'c')); F.appendChild(L); }}); back(h); }); }
  /* подряд одна тема — решаешь по образцу; вперемешку — сначала надо понять, что за задача */
  const mix=L=>{ const a=L.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  /* «А если подвинуть точку?»: на эти вопросы отвечает тот, кто понимает свой чертёж (fp-self.js) */
  function moved(){ clear(); gaps.textContent=''; const h=el('div','fpx-card'), H=el('div'); h.appendChild(H); stage.appendChild(h); if(stage.getBoundingClientRect().top<0) stage.scrollIntoView({block:'start'}); let d=0; const at={dz:o.dz,n:o.n};
    sub=root.FPSELF.mount(H,{load:async()=>{ const r=await call({a:'self',...at}); d=r.d; return r.items.length?r:null; }, check:ans=>call({a:'selfck',...at,d,ans}), onDone:map}); back(h); }
  async function quizEnd(R){ const c=card('Что получилось'), ok=R.filter(x=>x.ok).length; if(!R.length){ c.appendChild(el('p','','Все темы закрыты, повторять сегодня нечего.')); back(c); return map(); }
    c.appendChild(el('p','',ok===R.length?'Все '+R.length+' с первого раза. Завтра спрошу ещё раз другими задачами: решить один раз — ещё не значит помнить.':'Верно '+ok+' из '+R.length+'. Остальное — пробелы, они ниже. Начни с первого: там короткая задача с разбором.'));
    c.appendChild(el('p','fpx-mut','Одна задача на тему — это прикидка, а не оценка.')); back(c); await map(); }
  const login=c=>{ const a=el('a','fpx-b pri','Войти, чтобы проверить'); a.href=o.login; a.style.cssText='display:block;text-decoration:none'; c.appendChild(a); };

  /* уверенность спрашиваем до проверки: «уверен и ошибся» — скрытый пробел, он важнее обычной ошибки */
  function sure(){ const c=card('Ты уверен, что решил верно?','p'), r=el('div','fpx-row'); [['Уверен',true],['Сомневаюсь',false]].forEach(([t,v])=>r.appendChild(btn(t,()=>{ S.sure=v; way(); },'c'))); c.appendChild(r); back(c); }
  function way(){ if(!S.task.say) return nums(card('Загружаю…','p')); if(!S.task.num) return tell(card('Загружаю…','p'),{a:'ask',...q(),i:0});
    const c=card('Как проверим?','p'), L=el('div','fpx-l'); L.append(btn('Расскажу, как делал',()=>tell(c,{a:'ask',...q(),i:0}),'','Несколько касаний, без чисел'),btn('Впишу ответ',()=>nums(c),'','Точнее: одно число, иногда ещё один замер')); if(S.task.find) L.appendChild(btn('Найти место ошибки',()=>find(c,[]),'','Знаю, что неверно, но не вижу где. Проверю лист по местам')); c.appendChild(L); back(c); }

  /* ── путь без чисел ── */
  function tell(c,b){ ask(c,b,r=>{ if(r.kind==='guess') return guess(r,{via:'tell'}); if(r.kind==='done') return done(r); question(r); }); }
  function question(r){ const c=card(r.text,'p'); const d=el('div','fpx-dots'); d.setAttribute('aria-hidden','true'); for(let i=0;i<r.of;i++) d.appendChild(el('i',i<=r.i?'on':'')); c.insertBefore(d,c.firstChild); if(r.note) c.appendChild(el('p','fpx-mut',r.note));
    const go=id=>{ if(id==='none') S.hazy=true; tell(c,{a:'tell',...q(),i:r.i,pick:id,hazy:S.hazy}); }, L=el('div',r.kind==='pics'?'fpx-pics':'fpx-l');
    r.options.forEach((x,i)=>{ const b=el('button','fpx-o',x.svg?null:x.label); b.type='button'; if(x.svg){ b.innerHTML=x.svg; b.setAttribute('aria-label','Вид '+(i+1)); } b.addEventListener('click',()=>go(x.id)); L.appendChild(b); }); c.appendChild(L);
    if(r.kind!=='pics') L.appendChild(btn('Не помню',()=>go('none'))); else c.appendChild(btn('Ни один не похож',()=>go('none'),'c')); back(c); }
  function done(r){ if(r.seen==='all') good(); const c=card({all:'Ход решения верный',part:'Ошибок не видно'}[r.seen]||'Так ошибку не найти'); c.appendChild(el('p','',r.text)); const F=S.task.find&&r.seen!=='all'; if(F) c.appendChild(btn('Найти место ошибки',()=>find(c,[]),'pri','Проверишь лист по местам — станет видно, где сломалось')); if(S.task.num) c.appendChild(btn('Вписать ответ',()=>nums(c),F?'':'pri')).style.marginTop=F?'8px':''; back(c); }

  /* ── «поиск прокола»: ошибка незнакома — студент сам проверяет лист место за местом (сервер: where.js) ── */
  function find(c,ans){ ask(c,{a:'where',...q(),ans},r=>r.kind==='check'?spot(r,ans):r.kind==='place'?place(r,ans):clearAll(r)); }
  function spot(r,ans){ const c=card(r.text,'p'); c.insertBefore(el('p','fpx-mut',ans.length?'Осталось проверить не больше '+plural(r.left,'места','мест','мест'):'Смотри на свой лист. У тебя так?'),c.firstChild); c.appendChild(el('p','fpx-mut',r.how));
    const L=el('div','fpx-l'), go=v=>()=>find(c,ans.concat([[r.id,v]])); L.append(btn('Да, у меня так',go(1)),btn('Нет, не так',go(0)),btn('Не знаю, как проверить',go(-1))); c.appendChild(L); back(c); }
  function place(r,ans){ const c=card(r.hazy?'Начни отсюда':'Нашли место'); c.appendChild(el('p','',r.text)); c.appendChild(btn('Почему так и как исправить',()=>ask(c,{a:'yes',via:'where',...q(),ans,sure:S.sure},fixed),'pri')); back(c); }
  function clearAll(r){ const c=card('Все места сошлись'); c.appendChild(el('p','',r.text)); if(S.task.num) c.appendChild(btn('Вписать ответ заново',()=>nums(c),'pri')); back(c); }

  /* ── путь с числом: fp-ui.js; отвергнутые версии помним, чтобы не повторять ── */
  function nums(c){ ask(c,{a:'start',...q()},st=>{ clear(); const no=[]; let last=null; const h=el('div','fpx-card'); stage.appendChild(h); const H=el('div'); h.appendChild(H);
      sub=root.FPUI.mount(H,{title:st.title, fields:st.fields, sure:S.sure, onDone:home, onFind:S.task.find?()=>find(h,[]):null, judge:async p=>{ const V=Object.assign({},p.values), base={...q(),values:V};
        if(p.reply==='yes'||p.pick){ const r=await call({a:'yes',...base,no,last:last.last,code:p.pick||last.code,sure:S.sure}); fixed(r,last); return {kind:'end'}; }
        if(p.reply==='no'){ call({a:'no'}).catch(()=>{}); if(last.code) no.push(last.code); (last.options||[]).forEach(x=>no.push(x.code)); } else no.length=0;
        const fin=!!p.last, r=await call({a:'judge',...base,no,last:fin}); last=Object.assign(r,{last:fin}); if(r.kind==='ok') good(); return r.kind==='guess'?{kind:'guess',text:r.text+' Так и было?'}:r.kind==='pick'?{kind:'pick',text:r.text,options:r.options.map(x=>({id:x.code,label:x.text}))}:r.kind==='ok'?{kind:'ok',text:'Сошлось. Можешь идти дальше.'}:r; }}); back(h); }); }

  function guess(r,w){ const c=card('Похоже, нашёл'); c.appendChild(el('p','fpx-err',r.text)); const R=el('div','fpx-row'); R.append(btn('Так и было',()=>ask(c,{a:'yes',...w,...q(),code:r.code,sure:S.sure},x=>fixed(x,r)),'pri'),btn('Нет, по-другому',()=>{ call({a:'no'}).catch(()=>{}); S.task.find?find(c,[]):S.task.num?nums(c):way(); },'c')); c.appendChild(R); back(c); }
  /* ошибка признана: правило, потом сразу задача на эту тему */
  const good=()=>{ W.stop('sheet'); if(S.task) W.ok(wk(),S.task.id,true); };
  function fixed(r){ W.stop('sheet'); if(S.task) W.ok(wk(),S.task.id,false); const c=card('Как верно'); c.appendChild(el('p','fpx-fix',r.fix)); c.appendChild(el('p','fpx-mut',(S.sure?'Ты был уверен, поэтому эту тему поставил первой. ':'')+'Проверим её на другом чертеже — это минута.'));
    const R=el('div','fpx-l'); R.appendChild(btn('Решить короткую задачу',()=>task(r.topic),'pri')); c.appendChild(R); if(o.openStep&&S.task) R.appendChild(btn('Посмотреть этот шаг в разборе',()=>o.openStep(r.step),'c')); back(c); map(); }
  function task(topic){ clear(); W.start('task'); const h=el('div','fpx-card'), H=el('div'), foot=el('div'); h.append(H,foot); stage.appendChild(h); let end=null;
    sub=root.FPTASK.mount(H,{ load:()=>call({a:'task',topic}), check:async pick=>{ const r=await call({a:'pick',dz:o.dz,topic,pick}); end=r; return {ok:r.right, why:r.text, miss:r.text}; },
      onDone:()=>{ W.stop('task'); const r=end||{}, p=el('p','fpx-mut',r.state==='ok'?'Тема закрыта: ты решил её сам и не забыл. Повторим через '+plural(r.due,'день','дня','дней')+'.':r.state==='work'?'Хорошо. Вернись через '+plural(Math.max(1,r.due),'день','дня','дней')+': если решишь снова без подсказок — тема закрыта.':'Со второй попытки — значит, ещё не твёрдо. Реши похожую.');
        foot.append(p); if(r.state==='gap') foot.append(btn('Ещё задача',()=>task(topic),'pri')); foot.append(btn('Исправил лист — проверить снова',()=>S.task?sure():home(),r.state==='gap'?'c':'pri')); map(); } }); back(h); }

  async function map(){ if(!o.token) return; const my=++map.n; try{ const r=await call(); if(dead||my!==map.n) return; gaps.textContent=''; dueN=r.items.filter(x=>x.due<=0).length; wayShow(); try{ root.localStorage.setItem('nch_fpq',JSON.stringify({t:Date.now(),L:r.items.filter(x=>x.state!=='gap').map(x=>[x.title,x.due])})); }catch(e){} if(!r.items.length) return; const c=el('div','fpx-card'); c.appendChild(el('h2','','Мои пробелы')); const due=r.items.filter(x=>x.due<=0).map(x=>x.id); if(due.length>1) c.appendChild(btn('Повторить вперемешку',()=>quiz(mix(due).slice(0,5),0,[]),'pri','Темы идут не по порядку — как на защите')).style.marginBottom='10px'; const H=el('div'); c.appendChild(H); gaps.appendChild(c); root.FPMAP.mount(H,{items:r.items,onPick:id=>task(id)}); }catch(e){} }
  map.n=0;
  (o.start==='quiz'?quizStart:home)(); return {destroy(){ dead=true; clear(); box.remove(); }}; }
root.FP={mount};
})(typeof window!=='undefined'?window:globalThis);
