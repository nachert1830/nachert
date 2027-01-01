/* «Расскажи, как делал» — ошибка без единого числа, в несколько касаний (студенты числа вводят неохотно, это проверено).
   Первый вопрос, где вид чертежа говорит сам за себя (pix), — картинки: верный вид и до трёх заметно других, от самых частых ошибок.
   Дальше — короткие вопросы о действиях (ask в описании задачи): «как взял радиус?». Верный вариант среди них никак не отмечен.
     question(dz, task, n, salt, i) → {i, of, kind:'pics'|'words', text, options:[{id, label?|svg?}]} | null — вопросы кончились
     answer(dz, task, n, salt, i, id) → {kind:'guess', code, step, topic, text, fix} | {kind:'next', i} | {kind:'done', text}; id 'none' — «не помню / ни один не похож»
   Вид на листе может быть повёрнут или отражён: формы сравниваем по расстояниям между точками, рисуем в одном положении.
   id варианта зависит от соли студента — по нему верный не угадать.
   Вопрос задачи: {q, right, errs:{код: вариант}}. Вариант — строка, {t, svg} (у всех вариантов вопроса есть рисунок — показываем картинки) или {t, same:[коды], did, fix}: same — ошибки того же рода, про которые студент ответит то же самое
   (тема одна, разбираем первую по ходу построения); did и fix — слова сразу для всех. В {скобках} — слова варианта (words(v) у ДЗ): «на π₁» вместо «там, где MN наклонена». */
'use strict';
const crypto=require('crypto'), J=require('./index'), {dist,sub,add,mul,un,rot,dot}=require('./geo');
const MIN=.16, MAXP=3;   /* насколько заметно виды должны отличаться (доля размера); сколько ошибочных картинок */
const SUBS={A:'A',B:'B',C:'C',S:'S',T:'T'};

/* форма вида: попарные расстояния в долях наибольшего */
function shape(w,T){ const K=Object.keys(w.p).sort(), L=[]; K.forEach((a,i)=>K.slice(i+1).forEach(b=>L.push(dist(w.p[a],w.p[b])))); if(T.axis) K.forEach(k=>L.push(Math.abs(w.p[k][1]))); const m=Math.max(...L)||1; return L.map(x=>x/m); }
const differ=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));

const opt=x=>typeof x==='string'?{t:x}:x, same=x=>opt(x).same||[];
const asked=T=>new Set((T.ask||[]).flatMap(q=>Object.entries(q.errs).flatMap(([c,x])=>[c,...same(x)])));
/* ошибки, которые рассказ не покажет: про них нет вопроса, и вид их не выдаёт */
function unseen(T,v){ const s=asked(T); if(T.pix){ const L=pool(T,v); if(L.length>1) L.slice(1).forEach(o=>[o.c,...o.same].forEach(c=>s.add(c))); } return Object.keys(T.errs).filter(c=>!s.has(c)); }
/* варианты для картинок: верный первым, дальше — жадно по частоте, каждый заметно отличается от уже взятых. Ошибки с тем же видом — в same */
function pool(T,v){ const ok=T.run(v).view, out=[{c:null,w:ok,s:shape(ok,T),same:[]}];
  for(const [c,e] of Object.entries(T.errs).filter(([c])=>!asked(T).has(c)).sort((a,b)=>b[1].w-a[1].w||(a[0]<b[0]?-1:1))){ const w=T.run(v,new Set([c])).view; if(!Object.values(w.p).every(q=>q.every(isFinite))||span(w)>380) continue; const s=shape(w,T), near=out.find(o=>differ(o.s,s)<MIN);
    if(near){ near.same.push(c); continue; } if(out.length<=MAXP) out.push({c,w,s,same:[]}); }
  return out; }
const span=w=>{ const P=Object.values(w.p), x=P.map(p=>p[0]), y=P.map(p=>p[1]); return Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)); };

const h=(...a)=>crypto.createHash('sha256').update(a.join('|')).digest('hex');

/* ── рисунок 200×150: одно положение для всех — первая пара точек горизонтально (у видов с осью — ось горизонтальна) ── */
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function draw(T,w){ const N=w.p, K=Object.keys(N); let P={}; const sfx=T.sfx||'';
  if(T.axis) for(const k of K) P[k]=[N[k][0],-N[k][1]]; else { const [a,b]=w.l[0], u=un(sub(N[b],N[a])), q=rot(u); for(const k of K){ const d=sub(N[k],N[a]); P[k]=[dot(d,u),-dot(d,q)]; } if(K.reduce((s,k)=>s+P[k][1],0)>0) for(const k of K) P[k][1]=-P[k][1]; }
  const pts=Object.values(P).concat(T.axis?[[Object.values(P)[0][0],0]]:[]), x=pts.map(p=>p[0]), y=pts.map(p=>p[1]), x0=Math.min(...x), x1=Math.max(...x), y0=Math.min(...y), y1=Math.max(...y), k=Math.min(148/Math.max(x1-x0,1),98/Math.max(y1-y0,1),4);
  const at=p=>[100+(p[0]-(x0+x1)/2)*k,75+(p[1]-(y0+y1)/2)*k], f=z=>z.toFixed(1), cx=[100,75];
  let o='<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(T.pic)+'">';
  if(T.axis){ const a=at([x0,0])[1]; o+='<line x1="8" y1="'+f(a)+'" x2="192" y2="'+f(a)+'" stroke="#8a909c" stroke-width="1"/><text x="10" y="'+f(a>130?a-5:a+13)+'" font-size="11" fill="#5f6168">x₁₄</text>'; }
  for(const [a,b] of w.l){ const p=at(P[a]), q=at(P[b]), thin=a==='S'&&T.axis; o+='<line x1="'+f(p[0])+'" y1="'+f(p[1])+'" x2="'+f(q[0])+'" y2="'+f(q[1])+'" stroke="'+(thin?'#8a909c':'#15161a')+'" stroke-width="'+(thin?1.2:2.2)+'" stroke-linecap="round"/>'; }
  /* совпавшие точки — одной подписью «A ≡ B» */
  const G=[]; for(const key of K){ const p=at(P[key]), g=G.find(g=>dist(g.p,p)<9); g?g.n.push(key):G.push({p,n:[key]}); }
  for(const g of G){ const d=un(add(sub(g.p,cx),[0,-.01])), t=add(g.p,mul(d,13)); o+='<circle cx="'+f(g.p[0])+'" cy="'+f(g.p[1])+'" r="2.6" fill="#15161a"/><text x="'+f(Math.max(12,Math.min(188,t[0])))+'" y="'+f(Math.max(12,Math.min(146,t[1]+4)))+'" font-size="13" text-anchor="middle" fill="#15161a" stroke="#fff" stroke-width="3" paint-order="stroke">'+esc(g.n.map(z=>SUBS[z]+sfx).join(' ≡ '))+'</text>'; }
  return o+'</svg>'; }

/* описание ошибки: если вариант ответа общий для нескольких — общими словами */
const said=(T,c)=>{ const x=(T.ask||[]).map(q=>Object.prototype.hasOwnProperty.call(q.errs,c)?opt(q.errs[c]):null).find(Boolean)||{}; return Object.assign({},T.errs[c],x.did?{did:x.did}:{},x.fix?{fix:x.fix}:{}); };
const guess=(T,c)=>{ const e=said(T,c); return {kind:'guess', code:c, step:e.step, topic:e.topic, text:'Похоже, '+e.did+'.', fix:e.fix}; };
const fill=(s,w)=>s.replace(/\{(\w+)\}/g,(_,k)=>w[k]);
/* «всё верно» — только когда вопросы видят каждую ошибку; иначе честно: ошибок не видно. У задач без чисел (ДЗ 4) вписывать нечего */
const TXT={ done:'По твоему рассказу всё сделано верно. Если сомневаешься в ответе — впиши его, проверю числом.', part:'По твоему рассказу ошибок не видно. Но спросил я не про всё. Впиши свой ответ — проверю числом.', hazy:'Где именно ошибка, так не понять. Впиши свой ответ — проверю числом.',
  partNo:'По твоему рассказу ошибок не видно. Но сам чертёж я не вижу. Сверь его с разбором по шагам.', hazyNo:'Где именно ошибка, так не понять. Пройди разбор по шагам и найди первый, где твой чертёж отличается.'};
const last=(T,v,hazy)=>{ const n=!(T.vals||[]).length, all=!hazy&&!n&&!unseen(T,v).length; return {kind:'done', text:TXT[(hazy?'hazy':all?'done':'part')+(n?'No':'')], sure:all, seen:hazy?'hazy':all?'all':'part'}; };
/* вопросы задачи для варианта: [{kind, text, L:[{id, c, label|w}]}] */
function plan(dz,task,n,salt){ const T=J.task(dz,task,n), v=T&&J.SETS[dz].given(n); if(!v) return null; const W=J.SETS[dz].words?J.SETS[dz].words(v):{}, Q=[], put=(i,L)=>L.map(o=>Object.assign(o,{id:h(salt,dz,task,n,i,o.c||'ok').slice(0,8)})).sort((a,b)=>a.id<b.id?-1:1);
  if(T.pix){ const L=pool(T,v); if(L.length>1) Q.push({kind:'pics', text:'Какой вид похож на твой? Он может быть повёрнут или отражён.', note:T.pic, L:put(0,L)}); }
  for(const q of T.ask||[]) { const L=[[null,q.right],...Object.entries(q.errs)].map(([c,x])=>({c, label:fill(opt(x).t,W), svg:opt(x).svg})); Q.push({kind:L.every(o=>o.svg)?'pics':'words', text:fill(q.q,W), note:q.note, L:put(Q.length,L)}); }
  return {T,v,Q}; }
function question(dz,task,n,salt,i){ const P=plan(dz,task,n,salt), q=P&&P.Q[i]; return q?Object.assign({i, of:P.Q.length, kind:q.kind, text:q.text, options:q.L.map(o=>q.kind==='pics'?{id:o.id, svg:o.svg||draw(P.T,o.w)}:{id:o.id, label:o.label})},q.note?{note:q.note}:{}):null; }
function answer(dz,task,n,salt,i,id,hazy){ const P=plan(dz,task,n,salt), q=P&&P.Q[i]; if(!q) return null; const o=q.L.find(x=>x.id===id); if(!o&&id!=='none') return null; if(o&&o.c) return guess(P.T,o.c);
  return i+1<P.Q.length?{kind:'next', i:i+1}:last(P.T,P.v,!!hazy||!o); }
module.exports={question,answer,plan,pool,draw,asked,unseen,said,MIN};
