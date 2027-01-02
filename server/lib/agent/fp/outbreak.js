/* «Вспышка»: одна и та же тема стала пробелом сразу у многих в группе — преподавателю одна фраза и задача для доски.
   Чистые функции, без хранилища и сети. Согласие и состав когорты решает вызывающий (lib/teacher).
     students = [{row — строка «Моих пробелов» (book.js), jt — когда вступил в группу, named — дал поимённое согласие}]
     assess(students, t, {k, seed}) → {state:'outbreak'|'none'|'few'|'hidden', outbreak:{topic,title,n,of,minutes,trend?,example}|null}
     outbreak(students, t, opt)     → сама вспышка или null
   Вспышка: тема не закрыта, пробел появился за последние 14 дней у ≥ 30 % тех, у кого есть данные, и не меньше чем у 5.
   of — студенты с данными: хоть один пробел или верный ответ после вступления в группу (события до вступления не читаются).
   В ответе нет имён и id: только тема и два числа. */
'use strict';
const B=require('./book'), T=require('./task');
const WIN=14*B.DAY, MIN=5, SHARE=.3, STEP=.1, MINUTES=5;

/* события темы. Строки, записанные до появления log: время — из at (или due у промаха в проверке за 5 минут) */
function events(x){ if(x.log) return x.log; const t=x.at||(x.miss?x.due:0); return t&&(x.gaps||x.miss||x.ok)?[[t,B.state(x)==='ok'?0:1]]:[]; }
const since=(x,jt,T_)=>events(x).filter(e=>e[0]>=jt&&e[0]<=T_);
const entries=s=>Object.entries(s.row&&s.row.topics||{}).filter(([id])=>B.known(id));
const hasData=(s,t)=>entries(s).some(([,x])=>since(x,s.jt,t).length);
/* пробел на момент t: последнее из «появился / закрыт» — «появился», и не раньше чем 14 дней назад */
function openAt(s,x,t){ const e=since(x,s.jt,t).filter(e=>e[1]!==2).pop(); return !!e&&e[1]===1&&e[0]>t-WIN; }

/* сравнение с прошлыми 14 днями — на одних и тех же студентах, у которых уже тогда была записанная история */
function trend(students,topic,t){ const old=students.filter(s=>entries(s).some(([,x])=>x.log&&since(x,s.jt,t-WIN).length));
  if(old.length<MIN) return null; const count=T_=>old.filter(s=>{ const x=(s.row.topics||{})[topic]; return x&&openAt(s,x,T_); }).length;
  const d=(count(t)-count(t-WIN))/old.length; return d>=STEP-1e-9?'растёт':d<=-STEP+1e-9?'проходит':'так же'; }

/* задача для доски — из тех же генераторов, что и у студента; верный вариант находим их же проверкой */
function example(topic,seed){ for(let i=0;i<4;i++){ try{ const s=(seed>>>0)+i, q=T.make(topic,s); if(!q) return null;
      for(const o of q.options){ const r=T.check(topic,s,o.id); if(r&&r.ok) return {text:q.text, svg:q.svg, options:q.options, answer:{id:o.id,label:o.label}, why:r.why}; } }catch(e){} }
  return null; }

function assess(students,t,opt){ opt=opt||{}; const k=opt.k||MIN, data=(students||[]).filter(s=>hasData(s,t));
  const res=(state,o)=>({state, outbreak:o||null});
  if(data.length<Math.max(MIN,k)) return res('few');
  /* правило панели: видно, если в наборе ≥ k и среди них ≥ k без поимённого согласия (или таких с согласием нет) */
  const enough=set=>{ if(set.length<k) return false; const un=set.filter(s=>!s.named).length; return un===0||un>=k; };
  const found=[]; let hidden=false;
  for(const id of Object.keys(B.TOPICS)){ const who=[], rest=[]; let sure=0;
    for(const s of data){ const x=(s.row.topics||{})[id]; if(x&&openAt(s,x,t)){ who.push(s); if(x.sure) sure++; } else rest.push(s); }
    if(who.length<MIN||who.length<SHARE*data.length-1e-9) continue;
    if(!enough(who)||rest.length&&!enough(rest)){ hidden=true; continue; }   /* «все минус показанные» не должно выдавать отдельного человека */
    found.push({id, n:who.length, sure}); }
  if(!found.length) return res(hidden?'hidden':'none');
  const top=found.sort((a,b)=>b.n-a.n||b.sure-a.sure)[0], tr=trend(data,top.id,t);
  return res('outbreak',Object.assign({topic:top.id, title:B.TOPICS[top.id].title, n:top.n, of:data.length, minutes:MINUTES},
    tr?{trend:tr}:{}, {example:example(top.id,opt.seed||1)})); }
const outbreak=(students,t,opt)=>assess(students,t,opt).outbreak;
module.exports={assess,outbreak,example,WIN,MIN,SHARE,MINUTES};
