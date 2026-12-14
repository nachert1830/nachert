/* ═══ Мармелад-2: пошаговые решения сайта вне РК3 — тетрадь НГ/ИГ (wb-ng, wb-ig) и ДЗ (ng1–5, ig3–6) ═══
   Одна задача браузера → одна «задача агента». Идентификатор t — тот же формат, что у тем РК3 (a-z0-9, до 12 знаков), seed всегда 1:
     w<ng|ig><N>      — задача тетради N          (wng68, wig7)  → ref 'wb:ng68' / 'wb:ig7'
     d<ngM|igM>v<N>   — вариант N ДЗ              (dng1v7, dig3v12) → ref 'dz:ng1.7'
   Шаг k (с 0) = шаг k+1 пакета server/lib/tutor/pack.js; ref шага — '<ref>:<k+1>' (так его разрешает kg.qmatrix).
   Сопоставление шаг → KC — только из графа (kg.qmatrix, детерминированно, без модели). Задача берётся, если KC есть хотя бы у одного шага;
   шаг без KC — вне контракта графа: агент на нём молчит (stepOk → false), события шага не пишутся. Ничего не выдумывается.
   Синтетическая задача C повторяет форму задачи РК3 (kind 'topic', q.steps[{t, x}]), чтобы рантайм, лестница подсказок и страж утечки
   работали без изменений: ступени — название (KC) → идея → коротко (short) → полностью (more). Ответ задачи — текст пакета (q.ansText):
   страж режет и его слова, и его числа, пока ступень не позволяет. */
'use strict';
const P=require('../tutor/pack'), KG=require('./kg');

const RE_WB=/^w(ng|ig)(\d{1,3})$/, RE_DZ=/^d((?:ng|ig)\d)v(\d{1,3})$/;
/* t → {kind, d (пакет), ref (без шага), n, label} или null */
function parse(t){ t=String(t==null?'':t); let m=RE_WB.exec(t);
  if(m) return {kind:'wb', t, d:'wb-'+m[1], n:m[2], ref:'wb:'+m[1]+m[2]};
  m=RE_DZ.exec(t); if(m) return {kind:'dz', t, d:m[1], n:m[2], ref:'dz:'+m[1]+'.'+m[2]};
  return null; }
const isSite=t=>!!parse(t);
/* ref шага k (с 0) и всей задачи */
const stepRef=(t,k)=>{ const s=parse(t); return s?s.ref+':'+((k|0)+1):null; };
const ansRef=t=>{ const s=parse(t); return s?s.ref+':ans':null; };
/* миграция событий (learner/migrate.js): k здесь — номер шага с 0, как в браузере; null — не задача сайта */
function refOf(t,k){ const s=parse(t); return s?s.ref+':'+(k==null?'ans':(k|0)+1):null; }

const plain=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const variantOf=s=>{ try{ const p=P.pack(s.d), v=p&&p.variants&&p.variants[s.n]; return v&&Array.isArray(v.steps)&&v.steps.length?v:null; }catch(e){ return null; } };
const memo=new Map();
/* шаг имеет KC в графе — агент на нём работает */
const kcsAt=(t,k)=>{ const r=stepRef(t,k); return r?KG.qmatrix(r):[]; };

/* задача агента по t или null: нет пакета, нет шагов, ни у одного шага нет KC */
function taskOf(tk){ const t=tk&&tk.id; const s=parse(t); if(!s) return null;
  if(memo.has(t)) return memo.get(t);
  const v=variantOf(s); let C=null;
  if(v&&v.steps.some((_,i)=>kcsAt(t,i).length)){
    const steps=v.steps.map(st=>({t:plain(st.short||st.title), x:{goal:plain(st.idea||st.title), how:String(st.more||'').split(/\n+/).map(plain).filter(Boolean), why:'', chk:''}, title:plain(st.title), it:[]}));
    const ansText=plain(v.answer||(v.parts||[]).map(p=>p.answer).join(' ')), cond=plain((v.task||'')+(v.note?' '+v.note:''));
    C={kind:'topic', id:t, T:null, site:{t, kind:s.kind, d:s.d, n:s.n, ref:s.ref, title:plain(v.title)},
      q:{type:t, seed:1, kind:'', cond:cond.slice(0,600), steps, given:[], ans:null, ansText}}; }
  memo.set(t,C); if(memo.size>300) memo.clear(); return C; }

/* шаг k разрешён агенту: у него есть KC */
const stepOk=(t,k)=>Number.isInteger(k)&&k>=0&&kcsAt(t,k).length>0;

/* все задачи, которые покрывает агент: [{t, steps, kcSteps}] — для отчёта и теста */
function list(){ const out=[];
  ['wb-ng','wb-ig'].forEach(d=>Object.keys(P.pack(d).variants).forEach(n=>out.push('w'+d.slice(3)+n)));
  P.dzList.filter(d=>!/^wb-/.test(d)).forEach(d=>Object.keys(P.pack(d).variants).forEach(n=>out.push('d'+d+'v'+n)));
  return out.map(t=>{ const C=taskOf({id:t}), n=(variantOf(parse(t))||{steps:[]}).steps.length;
    return {t, steps:n, covered:!!C, kcSteps:C?C.q.steps.map((_,i)=>stepOk(t,i)).filter(Boolean).length:0}; }); }

module.exports={parse, isSite, stepRef, ansRef, refOf, taskOf, stepOk, kcsAt, list, RE_WB, RE_DZ};
