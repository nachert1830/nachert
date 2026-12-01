/* ═══════════ Картина студента — одна на все экраны (копия /new/) ═══════════
   Мармелад — один агент на главной, у чертежа, в методичке, в подготовке и в РК. Чтобы он «помнил» студента везде, всё, что
   сайт знает о студенте, собирается здесь в одну картину (только в этом браузере, без имени):
     • методичка ДЗ (localStorage nch_mk: прочитанные главы, галочки, ответы защиты) — METHOD.progress;
     • подготовка к ДЗ и РК (prep/engine.js) — PREP.planProg;
     • тренажёр пространства (SPACE.today: разминка сегодня, последний замер);
     • повторение задач тетради (LEARN.dueList) и карточки методички (свои, ниже);
     • где застрял у чертежа (BRAIN.lastStuck), попытки «сначала сам», «объясни сам», «проверь себя», «узнай тип», разминки.
   Свои данные — localStorage mm_student = {v, ev:[{k, t, …}], rep:{id:{q, a, src, href, b, d, n}}, mood}.
   Карточки повторяются по той же лесенке, что задачи тетради (LEARN.IV: 1 → 3 → 7 → 16 → 35 дней): «знал» — ступень выше,
   «не знал» — завтра. Источник карточки — вопрос защиты из методики ДЗ или «проверь себя» из шага решателя.
   Перенос в кабинет: ключ mm_student попадает в файл «Сохранить в файл» (Тренировка дня) вместе с nch2_*; перенос через сервер
   кабинета требует деплоя club.yml — не сделано (docs/REPORT-NIGHT.md).
   API: STUDENT.log(вид, данные) · STUDENT.events(вид) · STUDENT.card(id, {q,a,src,href}, знал) · STUDENT.due() · STUDENT.grade(id, знал)
        STUDENT.picture() — сводка · STUDENT.path(d) — путь по ДЗ «подготовка → метод → вариант → самопроверка → защита»
        STUDENT.plan() — до трёх дел на сегодня · STUDENT.greet() — одна фраза Мармелада для главной с кнопками
        STUDENT.mood(m?) — общее настроение желе на всех экранах */
(function(){
'use strict';
const K='mm_student', DAY=864e5;
const IV=()=>(window.LEARN&&LEARN.IV)||[1,3,7,16,35];
const get=()=>{ try{ const o=JSON.parse(localStorage.getItem(K)||'null'); if(o&&o.v===1) return Object.assign({ev:[],rep:{}},o); }catch(e){} return {v:1,ev:[],rep:{}}; };
const save=o=>{ try{ localStorage.setItem(K,JSON.stringify(o)); }catch(e){} };
const day=t=>Math.floor(((t||Date.now())-new Date().getTimezoneOffset()*60000)/DAY);
const plural=(n,a,b,c)=>{ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c); };
const fire=()=>{ try{ document.dispatchEvent(new CustomEvent('student')); }catch(e){} };

/* ── события ── */
function log(k,o){ const s=get(); s.ev.push(Object.assign({k,t:Date.now()},o||{})); s.ev=s.ev.slice(-400); save(s); fire(); }
function events(k){ return get().ev.filter(e=>!k||e.k===k); }

/* ── карточки повторения ── */
function card(id,c,ok){ const s=get(), t=day(), o=s.rep[id]||Object.assign({b:0,n:0,s:t},c||{}), L=IV();
  Object.assign(o,c||{}); if(ok===true){ o.b=o.n?Math.min(o.b+1,L.length-1):1; o.d=t+L[o.b]; } else if(ok===false){ o.b=0; o.d=t+1; } else if(o.d==null) o.d=t+1;
  o.n++; o.l=t; s.rep[id]=o; save(s); fire(); return o; }
function grade(id,ok){ const o=get().rep[id]; if(o) card(id,null,ok); }
function due(){ const t=day(), R=get().rep; return Object.keys(R).map(id=>Object.assign({id},R[id])).filter(o=>o.d<=t).sort((a,b)=>a.d-b.d); }
function cards(){ const R=get().rep; return Object.keys(R).map(id=>Object.assign({id},R[id])); }

/* ── настроение желе: одно на все экраны (sessionStorage — живёт, пока открыта вкладка) ── */
function mood(m){ try{ if(m){ sessionStorage.setItem('mm_mood',JSON.stringify({m,t:Date.now()})); return m; } const o=JSON.parse(sessionStorage.getItem('mm_mood')||'null'); return o&&Date.now()-o.t<10*60e3?o.m:'idle'; }catch(e){ return 'idle'; } }

/* ── ДЗ: ближайшее по сроку, путь по методичке ── */
const allDz=()=>{ try{ return window.DZR?['ng','ig'].flatMap(c=>DZR.list(c)):[]; }catch(e){ return []; } };
const dueOf=d=>{ try{ return typeof dzDue==='function'?dzDue(d):null; }catch(e){ return null; } };
const myN=d=>{ try{ return typeof dzMyN==='function'?dzMyN(d):0; }catch(e){ return 0; } };
const href=(id,n)=>{ try{ if(typeof HDZ==='function') return n!=null?HDZ(id,n):HDZ(id); }catch(e){} return '#/'+id+(n!=null?'/'+n:''); };
function nextDz(){ const L=allDz().map(d=>({d,u:dueOf(d)})).filter(x=>x.u&&x.u.left>=0).sort((a,b)=>a.u.left-b.u.left); return L[0]||null; }
const mk=id=>{ try{ return (JSON.parse(localStorage.getItem('nch_mk')||'{}')||{})[id]||{}; }catch(e){ return {}; } };
/* путь по ДЗ: путь навыков → решение своего варианта → защита. done — пройдено; now — первый непройденный.
   Объяснения (метод, проверка) — у Мармелада по запросу, в путь не входят */
function path(d){ const st=mk(d.id), q=st.q||{}, n=myN(d), seen=(()=>{ try{ return typeof dzSeen==='function'?dzSeen(d.id)||{}:{}; }catch(e){ return {}; } })();
  let prep=null; try{ prep=window.PREP&&PREP.PLANS&&PREP.PLANS[d.id]?PREP.planProg(d.id):null; }catch(e){}
  let defN=0; try{ defN=window.METHOD&&METHOD.defense?METHOD.defense(d).length:0; }catch(e){}
  const known=Object.keys(q).filter(k=>q[k]===1).length, has=n&&window.DZR&&DZR.has(d.id,n);
  const S=[
    {k:'prep',t:'Путь',done:!prep||!prep.n||prep.done>=prep.n,sub:prep&&prep.n?prep.done+' из '+prep.n:'',href:href(d.id)},
    {k:'var',t:'Решение',done:!!(n&&seen['var']),sub:n?'вариант '+n:'выбери вариант',href:has?href(d.id,n):href(d.id)},
    {k:'def',t:'Защита',done:!defN||known>=defN,sub:defN?known+' из '+defN:'',href:'#/'+d.id+'/m/def'}];
  const now=S.find(x=>!x.done)||null; return {steps:S,now,known,defN}; }

/* ── сводка ── */
function picture(){ const s=get(), nx=nextDz(), st=(()=>{ try{ return window.BRAIN&&BRAIN.lastStuck(); }catch(e){ return null; } })();
  let mkp=null; if(nx) try{ mkp=window.METHOD&&METHOD.progress(nx.d); }catch(e){}
  let sp=null; try{ sp=window.SPACE?SPACE.today():null; }catch(e){}
  let tasks=0; try{ tasks=window.LEARN?LEARN.dueList().length:0; }catch(e){}
  const sx=s.ev.filter(e=>e.k==='selfx'), ck=s.ev.filter(e=>e.k==='check');
  return {next:nx&&{id:nx.d.id,label:nx.d.label,title:nx.d.title,course:nx.d.course,left:nx.u.left,mk:mkp,path:path(nx.d),n:myN(nx.d)},
    stuck:st&&Date.now()-st.t<14*DAY?st:null,cards:due().length,tasks,space:sp,
    selfx:{n:sx.length,ok:sx.filter(e=>e.ok).length},check:{n:ck.length,ok:ck.filter(e=>e.ok).length},tries:s.ev.filter(e=>e.k==='try').length}; }

/* ── план на сегодня: до трёх дел, по важности ── */
function plan(){ const P=picture(), out=[];
  if(P.cards) out.push({k:'cards',t:'Повторить '+plural(P.cards,'карточку','карточки','карточек'),d:'вопросы защиты и «проверь себя», которые пора вспомнить',act:'review'});
  if(P.stuck) out.push({k:'stuck',t:'Вернуться: '+(P.stuck.l||P.stuck.src),d:'здесь ты застрял'+(Date.now()-P.stuck.t>20*3600e3?' — повтори этот шаг сам':''),href:P.stuck.h});
  if(P.next&&P.next.path.now){ const s=P.next.path.now; out.push({k:'dz',t:P.next.label+': '+s.t.toLowerCase(),d:(P.next.left===0?'сдать сегодня':'сдать через '+plural(P.next.left,'день','дня','дней'))+(s.sub?' · '+s.sub:''),href:s.href}); }
  /* модель знаний (new/mm/mastery.js): самый слабый навык из начатых */
  try{ const w=window.MASTERY&&MASTERY.plan(1)[0]; if(w&&out.length<3) out.push({k:'skill',t:'Подтянуть: '+w.label,d:'владение '+Math.round(w.p*100)+' % — повтори, пока не забылось',href:w.href||undefined,act:w.href?undefined:'review'}); }catch(e){}
  if(P.tasks&&out.length<3) out.push({k:'tasks',t:'Решить по памяти: '+plural(Math.min(P.tasks,3),'задача','задачи','задач'),d:'тетрадь — интервальное повторение',href:'#/ng/learn'});
  if(P.space&&!P.space.done&&out.length<3) out.push({k:'space',t:'Разминка пространства',d:'6 заданий, ≈ 4 мин',href:'#/ng/learn/space/'+(P.space.tested?'mix':'test')});
  return out.slice(0,3); }

/* ── одна фраза Мармелада на главной: по картине, с кнопками; без картины — null ── */
function greet(){ const P=picture(), parts=[], acts=[];
  if(P.next){ parts.push(P.next.label+(P.next.course==='ig'?' по ИГ':'')+' — '+(P.next.left===0?'сдать сегодня':'через '+plural(P.next.left,'день','дня','дней')));
    if(P.next.mk&&P.next.mk.n) parts.push('путь '+P.next.mk.r+' из '+P.next.mk.n); }
  if(P.stuck){ const ago=Date.now()-P.stuck.t, when=ago<20*3600e3?'недавно':ago<44*3600e3?'вчера':'на днях'; parts.push(when+' застрял: '+(P.stuck.l||'шаг разбора')); acts.push({label:ago>20*3600e3?'Повторить сам':'Продолжим',href:P.stuck.h}); }
  if(P.cards) acts.push({label:'Повторить '+plural(P.cards,'карточку','карточки','карточек'),act:'review'});
  if(P.next&&P.next.path.now&&acts.length<3) acts.push({label:P.next.path.now.t,href:P.next.path.now.href});
  if(!parts.length&&!acts.length) return null;
  return {text:parts.join(', ')+(parts.length?'. ':'')+(P.stuck?'Продолжим?':P.cards?'Начнём с повторения?':'С чего начнём?'),actions:acts.slice(0,3)}; }

window.STUDENT={log,events,card,grade,due,cards,mood,path,picture,plan,greet,nextDz,_get:get,_day:day};
})();
