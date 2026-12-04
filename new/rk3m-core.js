/* ═══ РК3: модель умения, готовность «на X %», план до даты РК3, затухающие примеры (docs/RK3-WORLD-CLASS.md) ═══
   Чистые функции без DOM: их же проверяет server/test/rk3-mastery.test.js.
   Данные шага — те же, что у раздела РК3 (new/index.html, ключ rk3p): st = {ok, sol, d, w, r:[[день, сошлось 1/0, подсказок]]}.
   • know(st, diag) — вероятность «умеет» по Байесовскому отслеживанию знаний (BKT, Corbett & Anderson): старт — по диагностике,
     каждое «сошлось»/«не сошлось» обновляет. Решение с подсказками или показанными шагами — слабое свидетельство (угадать легко).
   • retention(st, t) — вероятность вспомнить через t дней после последнего решения, кривая FSRS: R = (1 + 19/81·t/S)^−0,5;
     устойчивость S растёт с числом чистых решений подряд (3 → 8 → 20 → 45 дней).
   • readiness — сколько из трёх задач билета студент, по этим данным, решит в день РК3: Σ по частям А, Б, В
     (частота шага в билетах × умеет × вспомнит). Считается только доказанное: без решённой задачи шаг даёт 0.
   • plan — дни до РК3: новые шаги (пробелы диагностики и частые в билетах — раньше), повторы по сроку забывания вперемешку,
     последний день — пробный РК3 на 90 минут.
   • fade — сколько первых шагов разбора показать в «реши сам»: досмотрел разбор → половину, каждое «сошлось» с опорой → на один меньше,
     решил сам → ни одного (Renkl, Atkinson: затухающие примеры). */
(function(root,factory){ const M=factory(); if(typeof module==='object'&&module.exports) module.exports=M; else root.RK3MC=M; })(this,function(){
'use strict';
const P0=[0.05,0.12,0.2], T=0.25, SLIP=0.1, GUESS=0.08, GUESS_HELP=0.6;
const SDAYS=[1,3,8,20,45];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const res=st=>{ const r=(st&&st.r)||[]; return r.length||!(st&&st.ok)?r:[[st.w||0,1,0]]; };   /* пройден до журнала решений — одно чистое */
function upd(p,ok,g){ const post=ok?p*(1-SLIP)/(p*(1-SLIP)+(1-p)*g):p*SLIP/(p*SLIP+(1-p)*(1-g)); return post+(1-post)*T; }
function know(st,diag){ let p=P0[diag==null?0:clamp(diag|0,0,2)];
  res(st).forEach(([,ok,h])=>{ p=upd(p,!!ok,ok&&h?GUESS_HELP:GUESS); }); return p; }
/* чистые решения подряд с конца и день последнего «сошлось» (любого) */
function streak(st){ const r=res(st); let n=0; for(let i=r.length-1;i>=0&&r[i][1]&&!r[i][2];i--) n++;
  let last=null; for(let i=r.length-1;i>=0;i--) if(r[i][1]){ last=r[i][0]; break; } return {n,last}; }
const stab=n=>SDAYS[Math.min(n,SDAYS.length-1)];
function retention(st,day){ const {n,last}=streak(st); if(last==null) return 0; const t=Math.max(0,day-last); return Math.pow(1+19/81*t/stab(n),-0.5); }
/* готовность шага к дню РК3 */
const ready=(st,diag,examDay)=>know(st,diag)*retention(st,examDay);

/* готовность: s — прогресс раздела ({t:{id:st}}), diag — {id: верных из 2}, F — частоты по частям ({A:{id:доля},…}) */
function readiness(s,diag,F,MAIN,today,examDay){ const t=(s&&s.t)||{}, ex=Math.max(today,examDay==null?today:examDay), parts={}, per={};
  MAIN.forEach(T_=>{ per[T_.id]=ready(t[T_.id],diag&&diag[T_.id],ex); });
  ['A','B','V'].forEach(P=>{ const f=(F&&F[P])||{}; parts[P]=Object.keys(f).reduce((z,id)=>z+f[id]*(per[id]||0),0); });
  const v=(parts.A+parts.B+parts.V)/3;
  return {pct:Math.round(100*v),tasks:Math.round(30*v)/10,parts,per}; }

/* уровень шага для карты пробелов */
function level(st,diag,today,examDay){ st=st||{}; const r=res(st), {n,last}=streak(st);
  if(r.some(x=>x[1]&&!x[2])){ const R=retention(st,Math.max(today,examDay)); return R<0.85?{k:'stale',t:'забудется к РК3 — повтори'}:{k:'own',t:'решаешь сам'}; }
  if(last!=null) return {k:'help',t:'решал с опорой'};
  if(r.length) return {k:'fail',t:'не сошлось — разбери ещё раз'};
  if(st.sol||st.d||st.w) return {k:'seen',t:'разбор досмотрен, сам не решал'};
  if(diag!=null) return diag>=1?{k:'idea',t:'идею знаешь, задачу не решал'}:{k:'gap',t:'пробел по диагностике'};
  return {k:'none',t:'не начат'}; }

/* затухающие примеры: сколько первых шагов разбора показать в «реши сам» (N — шагов в задаче) */
function fade(st,N){ st=st||{}; const r=res(st); if(r.some(x=>x[1]&&!x[2])) return 0; if(!(st.sol||st.d||r.length)) return 0;
  const base=Math.max(1,Math.ceil(N/2)); if(r.length&&!r[r.length-1][1]) return base;
  let k=0; for(let i=r.length-1;i>=0&&r[i][1];i--) k++; return Math.max(0,base-k); }

/* план до РК3: дни today … examDay−1 — шаги и повторы, examDay (или последний день) — пробный РК3 */
function plan(s,diag,F,MAIN,today,examDay){ const t=(s&&s.t)||{}, n=Math.max(1,(examDay==null?today+7:examDay)-today), last=today+n-1;
  const w=T_=>{ if(T_.id==='perp') return 9; const f=F&&F[T_.g]&&F[T_.g][T_.id]; return f==null?0.05:f; };
  const dk=id=>{ const d=diag&&diag[id]; return d==null?1:d===0?1.5:d===1?1:0.6; };
  const own=id=>res(t[id]).some(x=>x[1]&&!x[2]);
  const fresh=MAIN.filter(T_=>!own(T_.id)).sort((a,b)=>w(b)*dk(b.id)-w(a)*dk(a.id));
  const days=[]; for(let i=0;i<n;i++) days.push({d:today+i,items:[],exam:i===n-1});
  const study=Math.max(1,n-1), per=Math.ceil(fresh.length/study);
  if(n>1) fresh.forEach((T_,j)=>{ const i=Math.min(study-1,Math.floor(j/per)); days[i].items.push({k:'new',id:T_.id});
    if(i+2<n-1) days[i+2].items.push({k:'rev',id:T_.id}); });   /* новый шаг — ещё раз через день, на свежей задаче */
  MAIN.filter(T_=>own(T_.id)).forEach(T_=>{ const {n:k,last:l}=streak(t[T_.id]); let due=Math.min(l+stab(k),last-1); if(due<today) due=today;
    const i=Math.min(n-1,due-today); if(!days[i].items.some(x=>x.id===T_.id)) days[i].items.push({k:'rev',id:T_.id}); });
  /* вперемешку: повтор между новыми, а не блоком */
  days.forEach(D=>{ const nw=D.items.filter(x=>x.k==='new'), rv=D.items.filter(x=>x.k==='rev'), out=[];
    while(nw.length||rv.length){ if(nw.length) out.push(nw.shift()); if(rv.length) out.push(rv.shift()); } D.items=out; });
  return {days,n}; }

return {know,retention,ready,readiness,level,fade,plan,streak,stab};
});
