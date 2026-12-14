#!/usr/bin/env node
/* Описательные факты по выгрузке lab (и журналу наставника РК3) — только итоги, без строк учеников.
   node tools/lab/facts.js lab.json [asklog.json] — текст в stdout. Не A/B (это tools/analyze-ab.js и tools/lab/*-ab.js):
   здесь — как студенты на самом деле пользовались пошаговыми решениями, угадыванием, подсказками, сверкой и наставником. */
'use strict';
const fs=require('fs');
const L=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const A=process.argv[3]&&fs.existsSync(process.argv[3])?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):[];
const pc=(a,b)=>b?(100*a/b).toFixed(1)+' %':'—', med=a=>{ if(!a.length) return '—'; const s=a.slice().sort((x,y)=>x-y); return s[Math.floor(s.length/2)]; };
const q=(a,p)=>{ if(!a.length) return '—'; const s=a.slice().sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(p*s.length))]; };
const out=[]; const say=s=>out.push(s);
const by=(arr,f)=>{ const m=new Map(); arr.forEach(x=>{ const k=f(x); if(!m.has(k)) m.set(k,[]); m.get(k).push(x); }); return m; };
const H=3600e3, MSK=3*H;

/* 0. объёмы */
const lids=new Set(L.map(x=>x.lid)), E=by(L,x=>x.e);
say('# Факты по выгрузке lab');
say('строк '+L.length+', студентов (lid) '+lids.size+', с '+new Date(L[0]&&L[0].ts).toISOString().slice(0,16)+' по '+new Date(L.length&&L[L.length-1].ts).toISOString().slice(0,16));
say('события: '+[...E].sort((a,b)=>b[1].length-a[1].length).map(([k,v])=>k+' '+v.length+' ('+new Set(v.map(x=>x.lid)).size+' студ.)').join(', '));
const perLid=[...by(L,x=>x.lid).values()].map(v=>v.length);
say('событий на студента: медиана '+med(perLid)+', p90 '+q(perLid,.9)+', макс '+Math.max(0,...perLid));
const days=[...by(L,x=>x.lid).values()].map(v=>new Set(v.map(x=>Math.floor((x.ts+MSK)/864e5))).size);
say('дней активности на студента: 1 день — '+pc(days.filter(d=>d===1).length,days.length)+', 2+ — '+pc(days.filter(d=>d>=2).length,days.length)+', 3+ — '+pc(days.filter(d=>d>=3).length,days.length));
const byDay=by(L,x=>new Date(x.ts+MSK).toISOString().slice(0,10));
say('по дням (МСК): '+[...byDay].sort().map(([d,v])=>d.slice(5)+': '+new Set(v.map(x=>x.lid)).size+' студ./'+v.length).join('; '));
const hr=new Array(24).fill(0); L.forEach(x=>hr[new Date(x.ts+MSK).getUTCHours()]++);
say('по часам (МСК), доля событий: '+hr.map((c,h)=>h+'ч '+(100*c/L.length).toFixed(0)).join(' '));

/* 1. пошаговые решения: сеанс = (lid, t, sd, m) */
const stp=E.get('stp')||[], fin=E.get('fin')||[];
const S=by(stp.filter(x=>x.m),x=>x.lid+'|'+x.t+'|'+x.sd+'|'+x.m);
const finK=new Set(fin.map(x=>x.lid+'|'+x.t+'|'+x.sd+'|'+x.m));
say('\n## Пошаговые решения (stp с режимом m)');
for(const m of ['watch','try','sol','dz']){ const ss=[...S].filter(([k])=>k.endsWith('|'+m)); if(!ss.length) continue;
  const frac=ss.map(([k,v])=>{ const n=v[0].n; return (Math.max(...v.map(x=>x.k))+1)/n; });
  const done=ss.filter(([k])=>finK.has(k)).length, hint=ss.filter(([k,v])=>v.some(x=>x.h>0)).length;
  const lastStepSeen=ss.filter(([k,v])=>Math.max(...v.map(x=>x.k))>=v[0].n-1).length;
  say(m+': сеансов '+ss.length+' ('+new Set(ss.map(([k])=>k.split('|')[0])).size+' студ.); дошли до fin '+pc(done,ss.length)+'; увидели последний шаг '+pc(lastStepSeen,ss.length)+
    '; медиана пройденной доли шагов '+(+med(frac)).toFixed(2)+'; бросили до половины '+pc(frac.filter(f=>f<.5).length,frac.length)+'; с подсказкой хоть раз '+pc(hint,ss.length));
  const sec=v=>v.map(x=>x.s).filter(s=>s!=null); const allS=[].concat(...ss.map(([k,v])=>sec(v)));
  if(allS.length) say('   секунд на шаг: медиана '+med(allS)+', p90 '+q(allS,.9)); }

/* 2. угадывание «Что строим дальше?» (gs) — и что было после угадывания */
const gs=E.get('gs')||[];
if(gs.length){ say('\n## Угадывание шага (gs)');
  say('угадываний '+gs.length+' ('+new Set(gs.map(x=>x.lid)).size+' студ.), верно '+pc(gs.filter(x=>x.ok).length,gs.length)+
    '; время до выбора: медиана '+(med(gs.map(x=>x.ms).filter(v=>v!=null))/1000).toFixed(1)+' с');
  const ms=gs.filter(x=>x.ms!=null); const fast=ms.filter(x=>x.ms<3000), slow=ms.filter(x=>x.ms>=10000);
  say('быстрые (<3 с): '+fast.length+', верно '+pc(fast.filter(x=>x.ok).length,fast.length)+'; думали ≥10 с: '+slow.length+', верно '+pc(slow.filter(x=>x.ok).length,slow.length));
  /* по номеру угадывания у студента: учится ли угадывать */
  const G=by(gs,x=>x.lid); const nth=[[],[],[],[]]; G.forEach(v=>v.sort((a,b)=>a.ts-b.ts).forEach((x,i)=>nth[Math.min(3,i<1?0:i<5?1:i<15?2:3)].push(x.ok)));
  say('точность по опыту студента: 1-е '+pc(nth[0].filter(Boolean).length,nth[0].length)+', 2–5-е '+pc(nth[1].filter(Boolean).length,nth[1].length)+
    ', 6–15-е '+pc(nth[2].filter(Boolean).length,nth[2].length)+', 16+ '+pc(nth[3].filter(Boolean).length,nth[3].length));
  /* после угадывания в решении (sec,id): досмотрел ли до конца (open→next…); ушёл ли в «сам» */
  const opens=by((E.get('open')||[]).concat(E.get('next')||[],E.get('reveal')||[],E.get('self')||[]).filter(x=>x.sec),x=>x.lid+'|'+x.sec+'|'+x.id);
  const gsess=by(gs,x=>x.lid+'|'+x.sec+'|'+x.id);
  let withSelf=0, withRev=0; gsess.forEach((v,k)=>{ const o=opens.get(k)||[]; if(o.some(x=>x.e==='self')) withSelf++; if(o.some(x=>x.e==='reveal')) withRev++; });
  say('задач с угадыванием '+gsess.size+': в них «сам» (self) '+pc(withSelf,gsess.size)+', полный разбор (reveal) '+pc(withRev,gsess.size)); }

/* 3. B0 по сайту: open / next / reveal / self */
const B=['open','next','reveal','self'].map(e=>(E.get(e)||[]).filter(x=>x.sec));
if(B[0].length){ say('\n## Решения по всему сайту (B0: open / next / reveal / self)');
  const T=by([].concat(...B),x=>x.lid+'|'+x.sec+'|'+x.id); let n=0,rev=0,self=0,selfOk=0,onlyOpen=0,nexts=[];
  T.forEach(v=>{ if(!v.some(x=>x.e==='open')) return; n++; const r=v.some(x=>x.e==='reveal'), s=v.filter(x=>x.e==='self'), nx=v.filter(x=>x.e==='next').length;
    if(r) rev++; if(s.length){ self++; if(s.some(x=>x.ok)) selfOk++; } if(!r&&!s.length&&!nx) onlyOpen++; nexts.push(nx); });
  say('открытых задач (студент×задача) '+n+': полный разбор '+pc(rev,n)+'; «решу сам» '+pc(self,n)+' (верно '+pc(selfOk,self)+'); открыл и ничего '+pc(onlyOpen,n)+'; шагов «дальше» медиана '+med(nexts));
  const bySec=by([...T].filter(([k,v])=>v.some(x=>x.e==='open')),([k])=>k.split('|')[1]);
  say('по разделам: '+[...bySec].map(([s,v])=>s+' '+v.length+' (разбор '+pc(v.filter(([k,w])=>w.some(x=>x.e==='reveal')).length,v.length)+', сам '+pc(v.filter(([k,w])=>w.some(x=>x.e==='self')).length,v.length)+')').join('; ')); }

/* 4. сверка РК3 (res): подсказки, время, калибровка прогноза движка */
const res=E.get('res')||[];
if(res.length){ say('\n## Сверка задач РК3 (res)');
  say('сверок '+res.length+' ('+new Set(res.map(x=>x.lid)).size+' студ.), верно '+pc(res.filter(x=>x.ok).length,res.length));
  for(const [lab,f] of [['без подсказок',x=>!x.h],['1 подсказка',x=>x.h===1],['2',x=>x.h===2],['3+',x=>x.h>=3]]){ const r=res.filter(f); say('  '+lab+': '+r.length+', верно '+pc(r.filter(x=>x.ok).length,r.length)); }
  const pp=res.filter(x=>x.pp!=null); if(pp.length){ const br=pp.reduce((s,x)=>s+Math.pow(x.pp/100-(x.ok?1:0),2),0)/pp.length, base=pp.filter(x=>x.ok).length/pp.length;
    say('прогноз движка до попытки (pp): '+pp.length+' сверок; Брайер '+br.toFixed(3)+' (константа-база '+(base*(1-base)).toFixed(3)+')');
    const bins=[[0,40],[40,60],[60,80],[80,101]]; say('  калибровка: '+bins.map(([a,b])=>{ const r=pp.filter(x=>x.pp>=a&&x.pp<b); return a+'–'+Math.min(b,100)+': прогноз '+(r.length?(r.reduce((s,x)=>s+x.pp,0)/r.length).toFixed(0):'—')+' / факт '+pc(r.filter(x=>x.ok).length,r.length)+' (n '+r.length+')'; }).join('; ')); }
  const pk=res.filter(x=>x.pk!=null); if(pk.length) say('шаг выбран кнопкой движка: '+pc(pk.filter(x=>x.pk).length,pk.length)+'; верно с кнопки '+pc(pk.filter(x=>x.pk&&x.ok).length,pk.filter(x=>x.pk).length)+', без кнопки '+pc(pk.filter(x=>!x.pk&&x.ok).length,pk.filter(x=>!x.pk).length));
  const sec=res.filter(x=>x.s!=null&&x.s>0); if(sec.length){ const ok=sec.filter(x=>x.ok).map(x=>x.s), no=sec.filter(x=>!x.ok).map(x=>x.s); say('секунд на задачу: верно — медиана '+med(ok)+', неверно — '+med(no)); }
  /* повтор после ошибки: retry */
  const re=E.get('retry')||[]; if(re.length) say('повторы после ошибки (retry): '+re.length+', верно '+pc(re.filter(x=>x.ok).length,re.length)); }

/* 5. «Как думаешь, что дальше?» (pred), смотрю (watch), застревание, просьбы */
const pred=E.get('pred')||[], pskip=E.get('pred_skip')||[];
if(pred.length+pskip.length) say('\n## Прочее\nпрогноз шага в «Смотрю» (pred): ответили '+pred.length+', верно '+pc(pred.filter(x=>x.ok).length,pred.length)+'; пропустили '+pc(pskip.length,pred.length+pskip.length));
const w=E.get('watch')||[], we=E.get('watch_end')||[]; if(w.length) say('«Смотрю»: начато '+w.length+', досмотрено '+we.length+' ('+pc(we.length,w.length)+')');
const st=E.get('stuck')||[]; if(st.length) say('застревание (stuck): '+st.length+'; по сигналам '+[...by(st,x=>x.sig||'?')].map(([k,v])=>k+' '+v.length).join(', '));
for(const e of ['expl','conf','gap','back','bank','aar','fade','rk3res','dzq','dzt','svy','use']){ const v=E.get(e)||[]; if(!v.length) continue; const a=by(v,x=>x.a||'ответ');
  say(e+': '+[...a].map(([k,r])=>k+' '+r.length+(r.some(x=>x.ok!=null)?' (верно '+pc(r.filter(x=>x.ok).length,r.length)+')':'')).join(', ')); }
const rk3=E.get('rk3')||[]; if(rk3.length) say('самоотчёт после РК3 (rk3): '+rk3.length);

/* 6. ветви: сколько студентов попало в эксперименты */
const arms=new Map(); L.forEach(x=>{ if(!x.arms) return; Object.entries(x.arms).forEach(([k,v])=>{ const key=k+'='+v; if(!arms.has(key)) arms.set(key,new Set()); arms.get(key).add(x.lid); }); });
if(arms.size) say('\n## Ветви (студентов)\n'+[...arms].sort().map(([k,v])=>k+' '+v.size).join(', '));

/* 7. журнал наставника РК3 */
if(A.length){ say('\n## Наставник РК3 (журнал без текстов)');
  say('вопросов '+A.length+', аккаунтов '+new Set(A.map(x=>x.ah).filter(Boolean)).size+', платных '+pc(A.filter(x=>x.paid).length,A.length));
  const via=by(A,x=>x.via||x.model||'?'); say('кто ответил: '+[...via].sort((a,b)=>b[1].length-a[1].length).slice(0,8).map(([k,v])=>k+' '+v.length).join(', '));
  const cls=by(A,x=>x.cls||'?'); say('классы вопросов: '+[...cls].sort((a,b)=>b[1].length-a[1].length).slice(0,10).map(([k,v])=>k+' '+v.length).join(', '));
  const md=by(A,x=>x.mode||'?'); say('режимы: '+[...md].map(([k,v])=>k+' '+v.length).join(', '));
  const rated=A.filter(x=>x.good!=null); say('оценены '+rated.length+': 👍 '+pc(rated.filter(x=>x.good===1||x.good===true).length,rated.length));
  const hid=A.filter(x=>x.hid>0); say('страж «не выдать ответ» вырезал фразы в '+pc(hid.length,A.length)+' ответов (вырезано всего '+A.reduce((s,x)=>s+(+x.cut||0),0)+', из них стражем '+A.reduce((s,x)=>s+(+x.hid||0),0)+')');
  const o=A.filter(x=>x.out!=null); if(o.length) say('первая сверка того же варианта за 30 мин после ответа верна: '+pc(o.filter(x=>x.out===1).length,o.length)+' (n '+o.length+')');
  const ms=A.map(x=>x.ms).filter(v=>v>0); if(ms.length) say('время ответа: медиана '+med(ms)+' мс, p95 '+q(ms,.95));
  const hrA=new Array(24).fill(0); A.forEach(x=>hrA[new Date(x.ts+MSK).getUTCHours()]++); say('по часам (МСК): '+hrA.map((c,h)=>h+'ч '+c).join(' ')); }
console.log(out.join('\n'));
