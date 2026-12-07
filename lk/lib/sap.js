/* ═══ SAP v1 — «Покажи на чертеже»: единый формат действий агента на чертеже (docs/RESEARCH-AGENT-2026-12-07.md, раздел 4) ═══
   Один валидатор для сервера (require) и браузера (self.SAP; исполнитель — new/sap.js через window.CAM).
   Последовательность: [{do, …}], не больше 12 действий:
     {do:'step', k}                     — открыть шаг k (0-based, −1 — условие); не дальше cap
     {do:'focus', targets:[…], zoom?}   — кадр на объекты (zoom 1–4, по умолчанию 1,6)
     {do:'zoom', s}                     — масштаб 0,5–4
     {do:'highlight', targets:[…]}      — подсветить объекты
     {do:'draw', targets:[…], ms?}      — прорисовать объекты (ms 300–1500)
     {do:'reset'}                       — снять кадр и подсветку
   targets — подписи объектов из реестра места (A″, h′, 1′…), не больше 8. Реестр: {подпись: шаг, на котором объект появился (−1 — дано)}.
   Правило «только открытое»: объект виден, если его шаг ≤ cap (в «Решу сам» до сверки cap = k − 1, в «Смотрю» — текущий шаг).
   validate(seq, reg, cap) → {seq:[прошедшие], dropped:[{i, why}]}. Порядок и смысл прошедших не меняются. */
(function(){ 'use strict';
const MAX=12, MAXT=8, DO=['step','focus','zoom','highlight','draw','reset'];
const num=(v,a,b,d)=>{ v=+v; return Number.isFinite(v)?Math.max(a,Math.min(b,v)):d; };
const clean=l=>String(l==null?'':l).replace(/<[^>]+>/g,'').replace(/''/g,'″').replace(/'/g,'′').replace(/\s+/g,'').trim();
/* реестр из задачи РК3 (gen.js: given / steps[].it с подписями l) */
function registryRk3(q){ const reg={}; if(!q) return reg; const add=(it,k)=>(it||[]).forEach(x=>{ const l=clean(x&&x.l); if(l&&!(l in reg)) reg[l]=k; });
  add(q.given,-1); (q.steps||[]).forEach((s,k)=>add(s.it||s.add,k)); return reg; }
function validate(seq,reg,cap){ reg=reg||{}; cap=Number.isFinite(+cap)?+cap:Infinity; const out=[], dropped=[], drop=(i,why)=>dropped.push({i,why});
  (Array.isArray(seq)?seq:[]).forEach((a,i)=>{ if(!a||typeof a!=='object'||DO.indexOf(a.do)<0) return drop(i,'неизвестное действие');
    if(out.length>=MAX) return drop(i,'больше '+MAX+' действий');
    if(a.do==='reset'){ out.push({do:'reset'}); return; }
    if(a.do==='zoom'){ out.push({do:'zoom',s:num(a.s,0.5,4,1)}); return; }
    if(a.do==='step'){ const k=Math.round(+a.k); if(!Number.isFinite(k)||k<-1) return drop(i,'нет шага'); if(k>cap) return drop(i,'шаг ещё закрыт'); out.push({do:'step',k}); return; }
    const T=(Array.isArray(a.targets)?a.targets:[a.targets]).map(clean).filter(Boolean);
    const ok=[], bad=[]; T.forEach(l=>{ if(!(l in reg)) bad.push(l+': нет на чертеже'); else if(reg[l]>cap) bad.push(l+': шаг ещё закрыт'); else if(ok.indexOf(l)<0) ok.push(l); });
    if(!ok.length) return drop(i,bad.join('; ')||'нет целей');
    const o={do:a.do,targets:ok.slice(0,MAXT)};
    if(a.do==='focus') o.zoom=num(a.zoom,1,4,1.6); if(a.do==='draw') o.ms=num(a.ms,300,1500,700);
    const prev=out[out.length-1]; if(prev&&prev.do===o.do&&JSON.stringify(prev.targets)===JSON.stringify(o.targets)) return drop(i,'повтор');
    out.push(o); if(bad.length) dropped.push({i,why:bad.join('; ')}); });
  return {seq:out,dropped}; }
/* предел «что открыто»: РК3 «Решу сам» до сверки — шаги до k−1; «Смотрю» — до k; закрытый билет — только «дано» */
function capRk3(C,st){ if(C&&C.kind==='ticket') return C.open?Infinity:-1; if(!st||st.k==null) return Infinity; if(st.mode==='try'&&!st.rev) return st.k-1; return st.k; }
/* старые диалекты → SAP: РК3 {do:'step'|'show'|'3d'} (3D остаётся своим действием — его исполняет окно 3D) */
const from={ rk3(acts){ const seq=[]; (acts||[]).forEach(a=>{ if(!a) return;
    if(a.do==='step'&&Number.isFinite(+a.k)) seq.push({do:'step',k:+a.k-1});
    else if(a.do==='show'&&Array.isArray(a.labels)&&a.labels.length){ seq.push({do:'focus',targets:a.labels}); seq.push({do:'highlight',targets:a.labels}); }
    else if(a.do==='focus'&&Array.isArray(a.labels)&&a.labels.length){ seq.push({do:'focus',targets:a.labels,zoom:a.zoom}); seq.push({do:'highlight',targets:a.labels}); } });
  return seq; } };
const M={MAX,DO,validate,registryRk3,capRk3,from,clean};
if(typeof module!=='undefined'&&module.exports) module.exports=M; else self.SAP=Object.assign(self.SAP||{},M);
})();
