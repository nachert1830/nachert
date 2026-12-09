/* ═══ РК3: диагностика и покрытие билетов (docs/RK3-WORLD-CLASS.md) ═══
   • TICKETS — типы задач из 9 билетов (docs/tickets/rk3-bilety.pdf, фото 2024/25): что спрашивали, каким шагом и видом генератора это решается.
     Отсюда же частоты для оценки «готов к РК3 на X %» (new/rk3m-core.js) — их сервер отдаёт клиенту вместе с диагностикой.
   • diag(seed) — входная диагностика: по два вопроса на каждый из основных шагов (что сделать первым, где ошибка) из банка вопросов шага
     (gen.js → QS.pre / QS.fin). Вопросы с текстом «от задачи» вычисляются на задаче шага с этим номером. Верный вариант — индекс 0,
     порядок перемешивает клиент. Диагностика даёт только «знаком с идеей», а не «освоил»: освоение — только решённая задача (rk3m-core.js).
   Файл только читает gen.js, генерацию не меняет. */
'use strict';
const GEN=require('./gen');

/* билет → [часть, шаг, вид генератора] */
const TICKETS=[
 {n:12,A:['fig','parR']},
 {n:10,A:['fig','par'],B:['tcone','cone'],V:['proj','ycylc']},
 {n:13,A:['apex','iso'],B:['ttor','lem'],V:['lsurf','lem']},
 {n:4, A:['apex','eq'], B:['tcone','cone'],V:['lsurf','cone']},
 {n:14,A:['fig','eq'], B:['tsph','hem'], V:['proj','hemcyl']},
 {n:2, A:['fig','iso'], B:['tsph','sph'], V:['csph','sc']},
 {n:16,A:['fig','rhomb'],B:['tcone','cone'],V:['proj','ycylc']},
 {n:20,A:['apex','rt'], B:['ttor','lem'], V:['proj','lemfc']},
 {n:34,A:['fig','eq']}];
/* вопросы теории в билетах: Б — одна формулировка; В — по способу */
const THEORY={B:'tan',V:{lsurf:'lsurf',proj:'proj',csph:'csph'}};

/* частоты шагов по частям билета: {A:{fig:6/9,…},B:{…},V:{…}} */
function freq(){ const out={A:{},B:{},V:{}};
  ['A','B','V'].forEach(P=>{ const L=TICKETS.filter(t=>t[P]); L.forEach(t=>{ const id=t[P][0]; out[P][id]=(out[P][id]||0)+1/L.length; }); });
  return out; }

const rnd=seed=>{ let a=(seed>>>0)||1; return ()=>{ a=(a*1103515245+12345)>>>0; return a/4294967296; }; };
const QV=GEN.QV;
/* один вопрос шага в виде для клиента; null — если текст не собрался */
function item(T,key,seed){ const Q=(GEN.QS[T.id]||{})[key]; if(!Q) return null;
  let q=null; const dyn=[Q.q,Q.o,Q.e].some(x=>typeof x==='function');
  if(dyn){ q=GEN.make(T.id,seed,false); if(!q) return null; }
  try{ const o=QV(Q.o,q); if(!Array.isArray(o)||o.length<2) return null;
    return {id:T.id,key,num:GEN.NUM(T),t:T.t,g:T.g,q:String(QV(Q.q,q)),o:o.map(String),e:String(QV(Q.e,q)||'')}; }catch(e){ return null; } }
/* диагностика: по шагу — «с чего начать» (pre) и «найди ошибку» (fin); порядок шагов — вперемешку по частям А/Б/В.
   Шаги по билетам кафедры (T.of — вариант шага fig / tcone / lsurf) в диагностику не входят: их тип уже проверяет основной шаг */
const DIAG=()=>GEN.MAIN.filter(T=>!T.of);
function diag(seed){ seed=seed||1; const r=rnd(seed), items=[];
  DIAG().forEach(T=>['pre','fin'].forEach(k=>{ const x=item(T,k,seed); if(x) items.push(x); }));
  for(let i=items.length-1;i>0;i--){ const j=Math.floor(r()*(i+1)); [items[i],items[j]]=[items[j],items[i]]; }
  return {seed,items,freq:freq(),min:Math.max(1,Math.round(items.length*25/60))}; }

/* покрытие: каждый тип из билетов генерируется своим шагом и видом (замер — tests/rk3-coverage.js) */
function coverage(n){ n=n||20; const rows=[];
  TICKETS.forEach(t=>['A','B','V'].forEach(P=>{ if(!t[P]) return; const [id,kind]=t[P]; let ok=0, made=0;
    for(let s=1;s<=n;s++){ const q=GEN.make(id,1000+s*37,false,kind); if(!q) continue; made++;
      if(P==='B'&&q.s3?(q.s3[0]&&(kind==='hem'?q.s3[0].k==='hem':kind==='sph'?q.s3[0].k==='sph':q.s3[0].k===kind)):(q.kind===kind)) ok++; }
    rows.push({n:t.n,P,id,kind,made,ok,of:n}); }));
  return rows; }

module.exports={DIAG,TICKETS,THEORY,freq,diag,coverage,item};
