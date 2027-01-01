/* Короткая задача на пробел: один чертёж, ответ одним касанием.
   window.FPTASK.mount(host, {load, check, onDone}) → {destroy()}
     load()      → Promise {text, svg, options:[{id,label}], tap:'line'|'point'|'text'}   (server/lib/agent/fp/task.js, make)
     check(pick) → Promise {ok, why, miss}
     once: true  — одна попытка без разбора (проверка за 5 минут): после ответа сразу onDone({r}), где r — ответ check
     onDone({tries}) — один раз, когда выбран верный вариант; tries — сколько всего было ответов, считая прошлые задачи этого экрана
   Ход: мимо — miss и вторая попытка; снова мимо — why и кнопка «Ещё задача»; верно — why и onDone.
   Выбрать можно касанием на чертеже (в пределах 24 px от линии, точки или номера) и кнопкой под ним — это одно и то же.
   svg готовит сайт, он вставляется как разметка; остальные строки — как текст. Сети и хранения здесь нет. */
(function(root){
'use strict';
const REACH=24, TIE=5;   /* px экрана: радиус касания (зона 48 px) и разница, при которой выбор неясен */

/* ── логика без браузера ── */
const segD=(p,a,b)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))); return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t); };
/* список вариантов [{id, pts:[[x,y]…], badge:[x,y]}] и касание p — в одних координатах, px — сколько пикселей экрана в единице */
function nearest(list,p,px){ const L=list.map(o=>{ let d=1e9; if(o.pts.length===1) d=Math.hypot(p[0]-o.pts[0][0],p[1]-o.pts[0][1]); for(let i=1;i<o.pts.length;i++) d=Math.min(d,segD(p,o.pts[i-1],o.pts[i]));
    const b=o.badge?Math.max(0,Math.hypot(p[0]-o.badge[0],p[1]-o.badge[1])-10):1e9; return {id:o.id,d:Math.min(d,b)*px,on:b===0}; }).sort((a,b)=>a.d-b.d);
  if(!L.length||L[0].d>REACH) return {id:null,why:'far'}; if(L[0].on||!L[1]||L[1].d-L[0].d>=TIE) return {id:L[0].id}; return {id:null,why:'tie'}; }
/* состояние: load → ask → wait → ask (вторая попытка) | over (дважды мимо) | done */
function step(s,e){ switch(e.t){
  case 'load': return {st:'load',n:0,bad:[],tries:s?s.tries:0,pick:null,msg:'',kind:''};
  case 'task': return Object.assign({},s,{st:'ask'});
  case 'loadfail': return Object.assign({},s,{st:'loadfail'});
  case 'pick': return s.st!=='ask'||s.bad.includes(e.id)?s:Object.assign({},s,{st:'wait',pick:e.id,msg:'',kind:''});
  case 'fail': return s.st!=='wait'?s:Object.assign({},s,{st:'ask',pick:null,kind:'fail',msg:'Не получилось проверить. Нажми ещё раз.'});
  case 'answer': { if(s.st!=='wait') return s; const r=e.r||{}, n=s.n+1, tries=s.tries+1; if(r.ok) return Object.assign({},s,{st:'done',n,tries,kind:'ok',msg:String(r.why||'')});
    const bad=s.bad.concat(s.pick); if(n<2) return Object.assign({},s,{st:'ask',n,tries,bad,kind:'miss',msg:String(r.miss||'Не то.'),pick:null}); return Object.assign({},s,{st:'over',n,tries,bad,kind:'over',msg:String(r.why||''),miss:String(r.miss||''),pick:null}); }
  } return s; }

const CSS=`
.fpt{font-family:var(--sans,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);color:var(--ink,#15161a);max-width:640px;margin:0 auto;box-sizing:border-box}
.fpt *{box-sizing:border-box}
.fpt-q{margin:0 0 12px;font-size:17px;line-height:1.45;font-weight:600;overflow-wrap:break-word}
.fpt-q:focus{outline:none}
.fpt-d{background:#fff;border:1px solid var(--line,#d6e0ec);border-radius:14px;overflow:hidden}
.fpt-d svg{display:block;width:100%;max-width:520px;height:auto;margin:0 auto;-webkit-user-select:none;user-select:none}
.fpt-tap .fpt-d{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.fpt-d .fo-m,.fpt-d .fo-c,.fpt-d .fo-b,.fpt-d .fo-t{transition:stroke .15s,fill .15s}
.fpt-d .hot .fo-m{stroke-width:4}.fpt-d .hot .fo-b{fill:#dce8fa}
.fpt-d .bad .fo-m,.fpt-d .bad .fo-c,.fpt-d .bad .fo-b{stroke:#a3a9b4}.fpt-d .bad .fo-m{stroke-dasharray:5 5}.fpt-d .bad .fo-t{fill:#7b818c}
.fpt-d .good .fo-m,.fpt-d .good .fo-c,.fpt-d .good .fo-b{stroke:#1f7a4f}.fpt-d .good .fo-m{stroke-width:4}.fpt-d .good .fo-b{fill:#1f7a4f}.fpt-d .good .fo-t{fill:#fff}
.fpt-l{display:grid;gap:8px;margin:12px 0 0;padding:0;list-style:none}
.fpt-l.short{grid-template-columns:repeat(2,minmax(0,1fr))}
.fpt-o,.fpt-b{font:600 16px/1.3 var(--sans,system-ui,sans-serif);min-height:48px;padding:10px 14px;border-radius:12px;cursor:pointer;width:100%;touch-action:manipulation}
.fpt-o{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;background:var(--surf,#fff);color:var(--ink,#15161a);border:1.5px solid var(--line,#c9d3e0)}
.fpt-o span{min-width:0;overflow-wrap:break-word}
.fpt-o i{flex:none;font-style:normal;font-size:14px}
.fpt-l.short .fpt-o{padding:10px 12px}.fpt-l.short .fpt-o *{white-space:nowrap}.fpt-l.short .fpt-o i{font-size:13px}
.fpt-o[aria-disabled=true]{cursor:default}
.fpt-o.bad{color:var(--mut,#5f6168);border-style:dashed}
.fpt-o.good{border-color:var(--grn,#1f7a4f);box-shadow:inset 0 0 0 1px var(--grn,#1f7a4f)}
.fpt-o.wait{border-color:var(--acc,#2a5aa6)}
@media(hover:hover){.fpt-o:not([aria-disabled=true]):hover{border-color:var(--acc,#2a5aa6)}}
.fpt-o:focus-visible,.fpt-b:focus-visible{outline:3px solid var(--acc,#2a5aa6);outline-offset:2px}
.fpt-m{margin:12px 0 0;font-size:16px;line-height:1.45}
.fpt-m:empty{display:none}
.fpt-m p{margin:0;padding:10px 14px;border-left:3px solid var(--line,#c9d3e0);overflow-wrap:break-word}
.fpt-m p+p{margin-top:6px}
.fpt-m.ok p{border-left-color:var(--grn,#1f7a4f)}.fpt-m.miss p,.fpt-m.over p{border-left-color:var(--acc,#2a5aa6)}
.fpt-b{margin-top:12px;background:var(--acc,#2a5aa6);color:var(--on-acc,#fff);border:0}
.fpt-w{padding:28px 0;color:var(--mut,#5f6168);font-size:16px}
@media(prefers-reduced-motion:reduce){.fpt *{transition:none!important}}`;

function mount(host,o){ o=o||{}; const doc=host.ownerDocument; let s=null, task=null, dead=false, run=0, said=false;
  if(!doc.getElementById('fpt-css')){ const st=doc.createElement('style'); st.id='fpt-css'; st.textContent=CSS; doc.head.appendChild(st); }
  const el=(t,c,x)=>{ const e=doc.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const box=el('section','fpt'), body=el('div'), msg=el('div','fpt-m'), act=el('div'); box.setAttribute('aria-label','Короткая задача'); msg.setAttribute('role','status'); msg.setAttribute('aria-live','polite'); box.append(body,msg,act); host.appendChild(box);
  let q=null, draw=null, btn={};
  const grp=id=>draw?[...draw.querySelectorAll('[data-o]')].find(g=>g.getAttribute('data-o')===id):null;
  const hot=(id,on)=>{ const g=grp(id); if(g) g.classList.toggle('hot',on); };

  function build(){ body.textContent=''; btn={}; q=el('p','fpt-q',task.text); q.tabIndex=-1; draw=el('div','fpt-d'); draw.innerHTML=task.svg; const list=el('ul','fpt-l'+(task.options.every(x=>String(x.label).length<=12)?' short':'')); list.setAttribute('aria-label','Варианты ответа');
    task.options.forEach(x=>{ const li=el('li'), b=el('button','fpt-o'), id=String(x.id); b.type='button'; b.append(el('span','',x.label),el('i')); b.addEventListener('click',()=>pick(id)); b.addEventListener('pointerenter',()=>{ if(s.st==='ask'&&!s.bad.includes(id)) hot(id,true); }); b.addEventListener('pointerleave',()=>hot(id,false)); b.addEventListener('focus',()=>{ if(s.st==='ask'&&!s.bad.includes(id)) hot(id,true); }); b.addEventListener('blur',()=>hot(id,false)); btn[id]=b; li.appendChild(b); list.appendChild(li); });
    body.append(q,draw,list); box.classList.toggle('fpt-tap',task.tap!=='text'); if(task.tap!=='text') draw.addEventListener('click',onTap); }
  const geom=()=>[...draw.querySelectorAll('[data-o]')].filter(g=>!s.bad.includes(g.getAttribute('data-o'))).map(g=>{ const m=g.querySelector('.fo-m'), b=g.querySelector('.fo-b'), n=(e,a)=>+e.getAttribute(a); return {id:g.getAttribute('data-o'),pts:m.tagName.toLowerCase()==='circle'?[[n(m,'cx'),n(m,'cy')]]:m.getAttribute('points').trim().split(/\s+/).map(z=>z.split(',').map(Number)),badge:b?[n(b,'cx'),n(b,'cy')]:null}; });
  function onTap(e){ if(s.st!=='ask') return; const svg=draw.querySelector('svg'), m=svg&&svg.getScreenCTM(); if(!m) return; const p=[(e.clientX-m.e)/m.a,(e.clientY-m.f)/m.d], r=nearest(geom(),p,m.a);
    if(r.id) pick(r.id); else if(r.why==='tie') say([(task.tap==='point'?'Точки':'Линии')+' здесь рядом. Коснись номера.'],'hint'); }
  function say(L,k){ msg.className='fpt-m '+(k||''); msg.textContent=''; L.filter(Boolean).forEach(t=>msg.appendChild(el('p','',t))); }
  function paint(){ const wait=s.st==='wait', end=s.st==='over'||s.st==='done'; box.setAttribute('aria-busy',String(wait||s.st==='load')); act.textContent='';
    for(const id in btn){ const b=btn[id], bad=s.bad.includes(id), good=s.st==='done'&&s.pick===id; b.className='fpt-o'+(bad?' bad':'')+(good?' good':'')+(wait&&s.pick===id?' wait':''); b.setAttribute('aria-disabled',String(bad||wait||end)); b.lastChild.textContent=bad?'не то':good?'✓ верно':''; const g=grp(id); if(g){ g.classList.toggle('bad',bad); g.classList.toggle('good',good); if(bad||end) g.classList.remove('hot'); } }
    say(s.kind==='ok'?['Верно. '+s.msg]:s.kind==='miss'?[s.msg,'Есть ещё одна попытка.']:s.kind==='over'?[s.miss,s.msg]:[s.msg],s.kind);
    if(s.st==='over'){ const b=el('button','fpt-b','Ещё задача на эту тему'); b.type='button'; b.addEventListener('click',()=>next(true)); act.appendChild(b); } }
  function pick(id){ const was=s; s=step(s,{t:'pick',id}); if(s===was) return; const my=run; paint();
    Promise.resolve().then(()=>o.check(id)).then(r=>{ if(dead||my!==run) return; if(!r||typeof r!=='object') throw new Error('пустой ответ'); if(o.once){ if(!said){ said=true; if(o.onDone) o.onDone({r}); } return; } s=step(s,{t:'answer',r}); paint(); if(s.st==='done'&&!said){ said=true; if(o.onDone) o.onDone({tries:s.tries}); } })
      .catch(e=>{ if(dead||my!==run||s.st!=='wait'){ if(s.st!=='wait'&&root.console) root.console.error(e); return; } s=step(s,{t:'fail'}); paint(); }); }
  function next(focus){ const my=++run; s=step(s,{t:'load'}); btn={}; draw=null; task=null; body.textContent=''; body.appendChild(el('p','fpt-w','Готовлю чертёж…')); say([]); act.textContent=''; box.setAttribute('aria-busy','true');
    Promise.resolve().then(()=>o.load()).then(t=>{ if(dead||my!==run) return; if(!t||!Array.isArray(t.options)||!t.options.length) throw new Error('пустая задача'); task=t; build(); s=step(s,{t:'task'}); paint(); if(focus) q.focus({preventScroll:false}); })
      .catch(()=>{ if(dead||my!==run) return; s=step(s,{t:'loadfail'}); box.setAttribute('aria-busy','false'); body.textContent=''; say(['Задача не загрузилась.'],'fail'); const b=el('button','fpt-b','Загрузить ещё раз'); b.type='button'; b.addEventListener('click',()=>next(true)); act.textContent=''; act.appendChild(b); }); }
  next(false);
  return {destroy(){ if(dead) return; dead=true; run++; box.remove(); }}; }

root.FPTASK={mount,_:{nearest,step,REACH,TIE}};
})(typeof window!=='undefined'?window:globalThis);
