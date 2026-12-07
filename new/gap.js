/* ═══ GAPUI — кнопка «Почему так? Подробнее» у шага РК3 (ядро — ../lk/lib/gap.js, показ — SAP v1 через window.CAM) ═══
   Под открытым шагом: панель «откуда точки этого шага» — цепочка элементарных действий, каждое звено проверено ядром.
   Не проверилось — честно: «точка берётся по таблице» / «лежит на линии, место — по данным». В сам разбор шаги не добавляются.
   В «Решу сам» кнопка есть только у уже сверенных шагов (чертёж шага открыт). Показ — только объекты шагов ≤ k (SAP.validate). */
(function(){ 'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let B=null;
/* развилка эксперимента: нет помощника LABC.on или он бросил ошибку — как сегодняшний сайт (кнопка есть) */
const labOn=id=>{ try{ if(!window.LABC||!LABC.on) return true; if(LABC.pick&&LABC.pick(id)==null) return true;   /* записи нет (гипотеза снята) — тоже как сегодня */
  return LABC.on(id)!==false; }catch(e){ return true; } };
function bind(v,CUR,upd){ B={v,CUR,upd}; }
function css(){ if(document.getElementById('gapCss')) return; const s=document.createElement('style'); s.id='gapCss';
  s.textContent='.gap-b{margin:8px 0 0;min-height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--line,#ccc);background:transparent;color:var(--acc,#3567b5);font:700 13px var(--sans,system-ui);cursor:pointer}'
   +'.gap-p{margin:8px 0 0;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#ddd);font:500 13.5px/1.45 var(--sans,system-ui)}.gap-p ol{margin:4px 0 6px;padding-left:20px}.gap-p li{cursor:pointer}'
   +'.gap-p .gap-ok{color:var(--grn,#1e8a4c);font-weight:700}.gap-p .gap-no{color:var(--mute,#777)}.gap-p h5{margin:6px 0 0;font-size:13.5px}';
  document.head.appendChild(s); }
function plan(CUR,k){ const G=self.GAP; if(!G||!CUR||!CUR.sq) return null; CUR.gap=CUR.gap||{}; const key=CUR.seed+':'+k; if(!CUR.gap[key]) CUR.gap[key]=G.plan(CUR.sq,k); return CUR.gap[key]; }
function panel(R){ if(!R.points.length) return '<p class="gap-no">На этом шаге новых точек нет — линии проводятся через уже найденные.</p>';
  return R.points.map((o,i)=>`<h5>${esc([...new Set(o.plan.filter(x=>x.op==='meet').map(x=>x.out))].join(', ')||o.name)} ${o.certified?'<span class="gap-ok">✓ проверено ядром</span>':''}</h5>`
    +(o.plan.length?`<ol>${o.plan.map((x,j)=>`<li data-gapl="${i}:${j}">${esc(x.say)}</li>`).join('')}</ol>`:'')
    +(o.certified?'':`<p class="gap-no">${o.reason==='by_table'?'Точка берётся по таблице (координаты из условия), а не построением.':o.reason==='on'?'Лежит на линии «'+esc(o.on)+'»; где именно — откладывают по данным шага, построением это место не выводится.':'Остальную цепочку ядро не подтвердило — показываю только проверенное.'}</p>`)).join(''); }
/* вызывается из solHTML (S4): кнопка и, если открыта, панель */
function btn(CUR,k){ if(!self.GAP||!CUR||!CUR.sq||k<0) return ''; if(!labOn('e6-gap')) return '';   /* эксперимент e6-gap: ветвь off — без кнопки */ css(); const open=CUR.gapOpen===CUR.seed+':'+k;
  return `<button type="button" class="gap-b" data-gap="${k}" aria-expanded="${open}">${open?'Скрыть подробности':'Почему так? Подробнее'}</button>`+(open?`<div class="gap-p" data-gapp>${panel(plan(CUR,k))}</div>`:''); }
function show(seq,k){ if(!self.SAP||!SAP.validate||!SAP.run||!B) return; const C=B.CUR, v=SAP.validate(seq,SAP.registryRk3(C.sq),k);
  SAP.run(v.seq.filter(a=>a.do!=='step'),{root:()=>document.querySelector('#rk3Sol .rk3-fig')}); }
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-gap],[data-gapl]'); if(!b||!B||!B.CUR) return; const C=B.CUR;
  if(b.hasAttribute('data-gap')){ const k=+b.dataset.gap, key=C.seed+':'+k; C.gapOpen=C.gapOpen===key?null:key; B.upd();
    if(C.gapOpen){ const R=plan(C,k); if(R) setTimeout(()=>show(R.seq,k),150); try{ window.TRACK&&TRACK('gap',{k}); }catch(_){} try{ window.LABC&&LABC.ev('gap',{t:C.id,sd:(C.seed>>>0).toString(36),k}); }catch(_){} } return; }
  const [i,j]=b.dataset.gapl.split(':').map(Number), k=+(C.gapOpen||'').split(':')[1], R=plan(C,k), x=R&&R.points[i]&&R.points[i].plan[j]; if(x) show([{do:'highlight',targets:x.see}],k); });
self.GAPUI={bind,btn,labOn,_plan:plan};
})();
