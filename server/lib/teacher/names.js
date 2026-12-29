/* Названия тем и шагов для панели преподавателя. Только тексты сайта: пакеты ДЗ и тетради (lib/tutor/pack.js), темы РК3 (lib/rk3/gen.js),
   блоки «Подготовки к ДЗ» (site-steps.json собирает tools/teacher-steps.js). Здесь нет данных группы: название шага не зависит от того,
   у кого какой вариант, — берётся только общее для всех вариантов (или для всех чисел задачи РК3), иначе названия нет.
   Ключи тем (поле t событий lab): тема РК3; ngN:навык (подготовка к ДЗ); раздел:задача — пошаговое решение (m = sol), в нём номер шага
   события уже тот, что показывает сайт (0 — «Дано»). */
'use strict';
const P=require('../tutor/pack'), GEN=require('../rk3/gen'), SITE=require('./site-steps.json');

const SOL=/^(tasks|rk2|surf|ig|dz|check):/;
const isSol=t=>SOL.test(t);
/* решения одного ДЗ разных вариантов — одна тема: по вариантам в ячейке почти никогда не набралось бы 5 человек */
const keyOf=t=>{ const m=/^dz:((?:ng|ig)\d)\/\d+$/.exec(t); return m?'dz:'+m[1]:t; };

const plain=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/[ \t]+/g,' ').trim();
const uniq=a=>[...new Set(a)];
/* общее для всех вариантов или пусто */
const same=a=>a.length&&a.every(x=>x===a[0])?a[0]:'';
const checkOf=more=>{ const m=/Проверь себя:\s*([^\n]+)/.exec(String(more||'')); return m?plain(m[1]):''; };
const goalOf=idea=>{ const p=String(idea||'').split(/\n+/).map(plain).filter(Boolean); return p.length>1&&/\?$/.test(p[0])?p[0]+' '+p[1]:p[0]||''; };
const first=s=>{ const t=plain(s), m=/^[\s\S]+?[.!?](?=\s+[А-ЯЁA-Z«(]|$)/.exec(t); return m?m[0]:t; };
/* названия шага по вариантам: одно — оно; два-три — все; больше — не называем */
function nameOf(titles){ const u=uniq(titles.filter(Boolean)).sort(); if(u.length===1) return {name:u[0], note:''};
  if(u.length===2||u.length===3) return {name:'', note:'название зависит от варианта: '+u.map(x=>'«'+x+'»').join(' или ')};
  return {name:'', note:'название зависит от варианта'}; }
const PARTS='в задании несколько частей, и по этим данным не видно, в какой из них этот шаг';
const multiPart=v=>uniq(v.steps.map(s=>s.part||String(s.id||'').replace(/s\d+$/,''))).length>1;

function fromSteps(variants,no){
  if(variants.some(multiPart)) return {name:'', goal:'', check:'', note:PARTS};
  const st=variants.map(v=>v.steps[no-1]).filter(Boolean); if(!st.length) return {name:'', goal:'', check:'', note:''};
  const n=nameOf(st.map(s=>plain(s.title)));
  return {name:n.name, note:n.note, goal:same(st.map(s=>goalOf(s.idea))), check:same(st.map(s=>checkOf(s.more)))}; }

/* РК3: шаги строятся по числам задачи — общий текст берём из первых SEEDS задач темы */
const SEEDS=30, memo=new Map();
function rk3Steps(id){ if(memo.has(id)) return memo.get(id); const all=[];
  for(let s=1;s<=SEEDS;s++){ try{ all.push(GEN.make(id,s).steps); }catch(e){} }
  memo.set(id,all); return all; }
function rk3Step(id,no){ const st=rk3Steps(id).map(x=>x[no-1]).filter(Boolean);
  const x=s=>s.x||{};
  return {name:same(st.map(s=>first(s.t))), goal:same(st.map(s=>plain(x(s).goal))), check:same(st.map(s=>plain(x(s).chk))), note:''}; }

const dzPack=k=>{ const p=/^(?:ng|ig)\d$/.test(k)&&P.pack(k); return p&&p.variants?p:null; };
const SECT={rk2:'РК2',surf:'Поверхности',check:'Проверка',ig:'Инж. графика',tasks:'Тетрадь по начерту',dz:'ДЗ'};

/* тема → {title, link (страница сайта, '' — такой нет)} */
function topic(t){
  let m=/^dz:((?:ng|ig)\d)$/.exec(t);
  if(m&&dzPack(m[1])) return {title:P.courseLabel(m[1])+' — '+dzPack(m[1]).title, link:'#/'+m[1]};
  if(SITE[t]) return {title:'Подготовка к ДЗ '+t.slice(0,2).replace('ng','НГ-').replace('ig','ИГ-')+t.charAt(2)+': '+SITE[t].t, link:'#/prep/'+t.replace(':','/')};
  m=/^tasks:(\d+)$/.exec(t);
  if(m) return {title:'Тетрадь по начерту, задача '+m[1], link:'#/ng/tasks/'+m[1]};
  const T=GEN.TOP(t); if(T) return {title:'РК3: '+T.t, link:'#/ng/rk3/p/'+t};
  m=SOL.exec(t); if(m) return {title:SECT[m[1]]+': '+t.slice(m[0].length), link:''};
  return {title:t, link:''}; }

/* шаг темы с номером no — тем, что показывает сайт → {name, goal, check, note}; пустая строка — общего текста нет */
function step(t,no){ const none={name:'', goal:'', check:'', note:''};
  if(no===0&&isSol(t)) return Object.assign(none,{name:'Дано — чтение условия'});
  let m=/^dz:((?:ng|ig)\d)$/.exec(t);
  if(m&&/^ng/.test(m[1])&&dzPack(m[1])) return Object.assign(none,fromSteps(Object.values(dzPack(m[1]).variants),no));
  if(SITE[t]) return Object.assign(none,{name:SITE[t].s[no-1]||''});
  m=/^tasks:(\d+)$/.exec(t);
  if(m){ const v=P.variant('wb-ng',m[1]); return v&&v.steps?Object.assign(none,fromSteps([v],no)):none; }
  if(GEN.TOP(t)) return Object.assign(none,rk3Step(t,no));
  return none; }

/* «Что разобрать на семинаре»: до трёх тем с наибольшей долей незаконченных разборов — только там, где открыты и доля, и шаг.
   Берёт лишь уже открытые ячейки карты трудности, новых чисел не считает. */
function seminar(topics){ const vis=c=>c&&!c.hidden;
  return topics.filter(t=>vis(t.dropShare)&&t.dropShare.v>0&&vis(t.dropStep))
    .sort((a,b)=>b.dropShare.v-a.dropShare.v||b.dropStep.n-a.dropStep.n||(a.topic<b.topic?-1:1)).slice(0,3)
    .map(t=>{ const s=step(t.topic,t.dropStep.v);
      return {topic:t.topic, title:t.title, step:t.dropStep.v, stepName:s.name.replace(/\.$/,''), goal:s.goal, check:s.check, note:s.note, link:topic(t.topic).link, share:t.dropShare}; }); }

module.exports={isSol, keyOf, topic, step, seminar};
