/* ═══════════ Подготовка к ДЗ по начерту — один в один как подготовка к РК (копия /new/, 02.12.2026) ═══════════
   #/prep            → подготовка к ближайшему ДЗ начерта (по сроку; начатое и не сданное — первым)
   #/prep/ngN        → как «Подготовка к РК3»: вкладки ДЗ 1…5, большая плашка (название, «Пройдено k из N шагов», %, полоса, «Начать / Продолжить: шаг N») и ровно N шагов строками;
                       последний шаг — само задание (свой вариант)
   #/prep/ngN/<тема> → как шаг РК3: заголовок, условие, чертёж по шагам, подпись шага, «Шаг k из N», «← Назад / Дальше →»;
                       на последнем шаге — главное и «Следующий шаг →» (после последнего навыка — «Задание →»),
                       ниже — «Другая задача этого типа». Дойти до последнего шага — шаг засчитан (PREP.K.setDone).
   Навыки — PREP.PLANS (prep/plans.js), чертежи и шаги — темы PREP.TOPICS (prep/*.js), «Найти / Дано» — PREP.TASK.
   Инжа, РК и прежние адреса (#/prep/all, тест уровня) — как раньше, prep/engine.js. Разметка и стили — те же, что у РК. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const P=()=>window.PREP;
const DZ=['ng1','ng2','ng3','ng4','ng5'], DZI=['ig2','ig3','ig4','ig5','ig6'], ALL=DZ.concat(DZI);
const isIg=k=>/^ig/.test(k);
const listOf=k=>isIg(k)?DZI:DZ;
const isDz=k=>ALL.includes(k)&&!!(P()&&P().PLANS&&P().PLANS[k]);
const buzz=k=>{ try{ window.FX&&FX.buzz&&FX.buzz(k||'tick'); }catch(e){} };
const KEY='nch_prepdz';   /* {ngN:1} — открыл задание с конца пути подготовки */
const fin=k=>{ try{ return !!(JSON.parse(localStorage.getItem(KEY)||'{}')||{})[k]; }catch(e){ return false; } };
const setFin=k=>{ try{ const o=JSON.parse(localStorage.getItem(KEY)||'{}')||{}; o[k]=1; localStorage.setItem(KEY,JSON.stringify(o)); }catch(e){} };
const done=(k,j)=>{ try{ return !!P().K.stDone(k,j); }catch(e){ return false; } };
const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c;

/* к какому ДЗ готовиться: последнее начатое и не пройденное, иначе ближайшее по сроку, иначе первое непройденное */
function autoKey(){ const G=P(); const ks=DZ.filter(isDz); if(!ks.length) return null;
  const left=k=>G.K.planProg(k).done<G.K.planProg(k).n;
  const lk=G.K.lastKey&&G.K.lastKey(); if(lk&&ks.includes(lk)&&left(lk)) return lk;
  const wk=G.semWeek?G.semWeek():0, w=k=>G.PLANS[k].w||99, open=ks.filter(left);
  return open.filter(k=>w(k)>=wk).sort((a,b)=>w(a)-w(b))[0]||open[0]||ks[0]; }

/* задание в конце пути: свой вариант, если выбран и разобран, иначе страница задания (там выбирается вариант) */
function taskOf(k){ const d=window.DZR&&DZR.get&&DZR.get(k); let v=0; try{ v=d&&typeof dzMyN==='function'?dzMyN(d):0; }catch(e){}
  const has=v&&DZR.has&&DZR.has(k,v), h=typeof HDZ==='function'?(has?HDZ(k,v):HDZ(k)):'#/dz';
  return {v:has?v:0,h,t:has?'Задание · вариант '+v:'Задание: свой вариант'}; }

function steps(k){ const p=P().PLANS[k], T=taskOf(k);
  /* инжа: шаг — задача тетради ИГ (s.see), открыл — шаг засчитан (data-pdzsk) */
  return p.skills.map((s,j)=>({t:s.t,h:s.topic?'#/prep/'+k+'/'+s.topic:(s.see||'#/prep/'+k),ok:done(k,j),sk:s.topic?null:j})).concat([{t:T.t,h:T.h,ok:fin(k),task:1}]); }

function tabsHTML(cur){ return `<div class="rk-tabs" role="tablist" aria-label="Домашние задания">${listOf(cur).filter(isDz).map(k=>{ const g=P().K.planProg(k), pc=g.n?Math.round(g.done/g.n*100):0, on=k===cur;
  return `<a role="tab" class="rkt${on?' on':''}" href="#/prep/${k}" aria-selected="${on}"><b>ДЗ ${P().PLANS[k].n}</b>${pc?`<small>${pc} %</small>`:''}</a>`; }).join('')}</div>`; }

/* ── экран «путь»: как «Подготовка к РК3» ── */
function hubView(v,k){ const p=P().PLANS[k], L=steps(k), N=L.length, dn=L.filter(x=>x.ok).length, cur=L.findIndex(x=>!x.ok), pc=Math.round(dn/N*100);
  const go=cur<0?L[0]:L[cur], last=L[N-1];
  v.innerHTML=pageHTML({crumbs:null,next:null,noBottom:true,cls:'rkp-page rkq pdz-page',body:`
   ${tabsHTML(k)}
   <section class="rkp-hero rkq-hero">
    <h1>Подготовка к ${esc(p.label)}</h1>
    <div class="rkq-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${dn}" aria-label="Пройдено ${dn} из ${N} шагов">
     <div class="rkq-mt"><b>${dn===N?'Все шаги пройдены':'Пройдено '+dn+' из '+N+' '+plural(N,'шага','шагов','шагов')}</b><span>${pc}%</span></div>
     <div class="rkq-bar"><i style="width:${pc}%"></i></div></div>
    <a class="btn pri lg rkp-go" href="${cur<0?last.h:go.h}"${(cur<0||go.task)?` data-pdzfin="${k}"`:''}${cur>=0&&go.sk!=null?` data-pdzsk="${k}:${go.sk}"`:''}>${cur<0?esc(last.t):dn?'Продолжить: шаг '+(cur+1):'Начать: шаг 1'} →</a>
   </section>
   <ol class="rkq-steps" aria-label="${N} ${plural(N,'шаг','шага','шагов')}">${L.map((x,i)=>`<li class="${x.ok?'ok':''}${i===cur?' now':''}"><a href="${x.h}"${x.task?` data-pdzfin="${k}"`:''}${x.sk!=null?` data-pdzsk="${k}:${x.sk}"`:''}><span class="rkq-n">${x.ok?'✓':i+1}</span><b>${esc(x.t)}</b></a></li>`).join('')}</ol>`});
  try{ P().K.lastKey&&P().K.lastKey(k); }catch(e){}
  return 'Подготовка к '+p.label+(isIg(k)?' · Инж. графика':' · Начерт'); }

/* ── экран шага: как шаг РК3 — чертёж по шагам ── */
let CUR=null;   /* {k,id,V,S,i} */
function pick(T){ const W=T.watch; let V=null,S=null; for(let t=0;t<50&&!S;t++){ V=W.V?W.V.call(T):T.make.call(T); try{ S=V&&T.scene(V,null); }catch(e){ S=null; } } return {V,S}; }
function stepView(v,k,id){ const G=P(), p=G.PLANS[k], j=p.skills.findIndex(s=>s.topic===id), T=G.TOPICS[id];
  if(j<0||!T||!T.watch||!T.watch.steps||!T.watch.steps.length) return null;
  const sk=p.skills[j], task=(G.TASK||{})[id]||{find:sk.t,given:''}, info=window.PREPROG&&PREPROG.BY&&PREPROG.BY[id];
  if(!CUR||CUR.k!==k||CUR.id!==id){ CUR=Object.assign({k,id,i:0},pick(T)); }
  if(!CUR.S) return null;
  try{ G.K.css&&G.K.css(); }catch(e){}
  const N=T.watch.steps.length, nxt=p.skills[j+1], TK=taskOf(k);
  const nextH=nxt?'#/prep/'+k+'/'+nxt.topic:TK.h, nextL=nxt?'Следующий шаг →':(TK.v?'Задание · вариант '+TK.v+' →':'Задание →');
  const draw=()=>{ const i=CUR.i, s0=T.watch.steps[i], last=i===N-1, ok=done(k,j);
    v.innerHTML=pageHTML({crumbs:[[p.label,'#/prep/'+k],['Шаг '+(j+1)]],next:null,noBottom:true,cls:'rkp-page rk3-page rkp-one pdz-page',body:`
     <div class="rkp-th"><span class="rkp-dot big${ok?' done':''}">${ok?'✓':j+1}</span><div><h1>${esc(sk.t)}</h1></div></div>
     <section class="rkp-pane rkp-p-sol"><div class="rk3-sol" id="rk3Sol">
      <div class="rkp-tq"><p>${task.find?esc(task.find)+'.':''}${task.given?' <span class="pdz-given">Дано: '+esc(task.given)+'.</span>':''}</p></div>
      <div class="sheet rkp-fig rk3-fig pp pdz-fig"><svg class="pdz-svg" role="img" aria-label="Чертёж: шаг ${i+1} из ${N}"></svg></div>
      <div class="rkp-solt" aria-live="polite"><p>${esc(s0.cap)}</p>${last&&info&&info.new?`<p class="rk3-ans"><b>Главное.</b> ${esc(info.new)}</p>`:''}</div>
      <div class="gp-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${N}" aria-valuenow="${i+1}"><i style="width:${Math.round((i+1)/N*100)}%"></i><em>Шаг ${i+1} из ${N}</em></div>
      <div class="rk3-sb"><button type="button" class="btn ghost" data-sstep="-1"${i?'':' disabled'}>← Назад</button>${last?`<a class="btn pri" href="${nextH}" data-sfin${nxt?'':` data-pdzfin="${k}"`}>${nextL}</a>`:`<button type="button" class="btn pri" data-sstep="1">Дальше →</button>`}</div>
      ${last?`<p class="rk3-sa"><button type="button" class="rkp-ansb" data-snew>Другая задача этого типа</button></p>`:''}</div></section>`});
    const svg=v.querySelector('.pdz-svg'), prev=i?T.watch.steps[i-1].roles:[], fresh=s0.roles.filter(r=>!prev.includes(r));
    try{ G.draw(svg,CUR.S,s0.roles,fresh); if(i&&fresh.length) svg.querySelectorAll('[data-role]').forEach(n=>{ if(!fresh.includes(n.dataset.role)) n.classList.add('pp-old'); }); }catch(e){ console.error(e); }
    if(last&&!ok){ try{ G.K.setDone(k,j,{t:Date.now(),ok:1,stars:1,how:'steps'}); }catch(e){} try{ buzz('success'); window.toast&&toast('Шаг пройден'); }catch(e){} }
    bind(); { const el=v.querySelector('#rk3Sol'); if(el&&typeof gemPin==='function') gemPin(el,{fig:'.rk3-fig'}); } };
  const keep=()=>{ const el=v.querySelector('#rk3Sol'), y0=el?el.getBoundingClientRect().top:null; draw(); const e2=v.querySelector('#rk3Sol'); if(e2&&y0!=null) window.scrollBy(0,e2.getBoundingClientRect().top-y0); };
  const bind=()=>{
    v.querySelectorAll('[data-sstep]').forEach(b=>b.addEventListener('click',()=>{ CUR.i=Math.max(0,Math.min(N-1,CUR.i+(+b.dataset.sstep))); buzz('tick'); keep(); }));
    const fg=v.querySelector('.pdz-fig'); if(fg) fg.addEventListener('click',e=>{ if(e.target.closest('button,a')) return; if(CUR.i<N-1){ CUR.i++; buzz('tick'); keep(); } });
    const sn=v.querySelector('[data-snew]'); if(sn) sn.addEventListener('click',()=>{ Object.assign(CUR,pick(T),{i:0}); buzz('tick'); draw(); const el=v.querySelector('#rk3Sol'); if(el) el.scrollIntoView({block:'start'}); });
    const sf=v.querySelector('[data-sfin]'); if(sf) sf.addEventListener('click',()=>{ if(window.GEM&&GEM.unpin) GEM.unpin(); CUR=null; }); };
  try{ G.K.lastKey&&G.K.lastKey(k); }catch(e){}
  draw(); return sk.t+' · Подготовка к '+p.label; }

/* роутер: r = {tab, item} из #/prep/<tab>/<item>; null — экран не наш, рисует prep/engine.js */
function view(v,r){ if(!P()||!P().PLANS||typeof pageHTML!=='function') return null;
  if(!r.tab){ const k=autoKey(); if(!k) return null; location.replace('#/prep/'+k); return 'Подготовка'; }
  const k=r.tab==='for'?r.item:r.tab; if(!isDz(k)) return null;
  if(r.tab==='for'||!r.item||r.item==='go') return hubView(v,k);
  if(/^test\d+$/.test(r.item)) return null;
  return stepView(v,k,r.item); }

/* «Задание» в конце пути: засчитать шаг; разбор — сразу, без экрана «подготовка или решение» */
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('[data-pdzfin]'); if(!a) return; const k=a.dataset.pdzfin;
  if(P()&&P().K.planProg(k).done>=P().K.planProg(k).n) setFin(k);
  try{ P().skipGate&&P().skipGate(k); }catch(_){} });

/* инжа: открыл задачу тетради из подготовки — шаг засчитан */
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('[data-pdzsk]'); if(!a) return; const [k,j]=a.dataset.pdzsk.split(':');
  try{ if(!done(k,+j)) P().K.setDone(k,+j,{t:Date.now(),ok:1,stars:1,how:'wb'}); }catch(_){} });
/* вкладки ДЗ 1…5 — в один ряд, как РК1…РК3 */
try{ const st=document.createElement('style'); st.textContent='.pdz-page .rk-tabs{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))}.pdz-page .rk-tabs .rkt{min-width:0}.pdz-page .rk-tabs .rkt b{white-space:nowrap}.pdz-given{font-weight:inherit}'; document.head.appendChild(st); }catch(e){}
window.PREPDZ={view,autoKey,steps,hub:k=>'#/prep/'+k};
})();
