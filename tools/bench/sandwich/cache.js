/* Сэндвич S5: замер кэша частых вопросов (AGENT_ASK_CACHE) без живой модели и сети.
   Модели — фейки с подсчётом вызовов и ₽ по runtime/models.rub: рассказчик — FK.narrator('good') (qwen3.6-35b-a3b), понимальщик — правила ВХОДА,
   поданные как JSON-ответ модели (aliceai-llm-flash; AGENT_ASK_SW=model), чтобы мерить и его кэш.
   ① Точность: blind-v2 (184 вопроса) и set-dialog-v1 (273 хода) — без кэша и с кэшем; судья тот же (judge.js). Требование: сводки совпадают,
      каждый ответ совпадает до знака.
   ② Поток «200 студентов × 14 дней» (S4 память вкл.): распределение задано так (оценка, не данные — живых логов вопросов нет):
      - день: студент активен с вероятностью 0,5; у активного 1 + Пуассон(2) эпизодов; эпизод — одиночный вопрос (70 %) или цепочка диалога (30 %);
      - тема дня: неделя 1 — первые 8 типов задач, неделя 2 — остальные 7 (как идут ДЗ); тип — равномерно из недели;
      - вопрос — из набора вопросов этого типа (set-v1, blind-v1, blind-v2; цепочки — set-dialog-v1) по закону Ципфа (s = 1) от случайного,
        но фиксированного рейтинга: частые вопросы задают чаще; шаг и режим — как у вопроса в наборе;
      - seed задачи: «личный» — у каждого студента свой seed на тип (как выдаёт ядро сейчас: случайный 1…99999);
        «группа» — 8 групп по 25 студентов, у группы общий seed на тип (общее ДЗ / билет).
   node tools/bench/sandwich/cache.js [--acc] [--flow] [--out]  (по умолчанию — оба; --out пишет result-cache.json) */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'../../..');
const RUN=require('./run'), J=require('./judge');
const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory'));
const ROUTE=require(path.join(ROOT,'server/lib/agent/route')), T=require(path.join(ROOT,'server/lib/rk3/tutor'));
const ARGS=process.argv.slice(2), set=n=>JSON.parse(fs.readFileSync(path.join(__dirname,'set-'+n+'.json'),'utf8'));
const pct=(a,b)=>b?Math.round(1000*a/b)/10:0;

/* ① точность: те же ответы с кэшем и без */
async function accuracy(){ const out={};
  for(const fake of [false,true]){ const tag=fake?'понимальщик-фейк':'правила';
    const B=set('blind-v2'), a=await RUN.run('n',{set:B}), b=await RUN.run('n',{set:B, cache:true, fake}), a2=fake?await RUN.run('n',{set:B, fake}):a;
    const same=a2.replies.filter((r,i)=>r.text===b.replies[i].text).length;
    out['blind-v2 / '+tag]={off:a2.summary, on:b.summary, same, n:B.items.length};
    const D=set('dialog-v1'), c=await RUN.runDialog('dn',{set:D, fake}), d=await RUN.runDialog('dn',{set:D, cache:true, fake});
    const sd=c.replies.filter((r,i)=>r.text===d.replies[i].text).length;
    out['set-dialog-v1 / '+tag]={off:c.summary, on:d.summary, same:sd, n:c.replies.length}; }
  return out; }

/* ② поток */
function rng(seed){ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const poisson=(r,l)=>{ let k=0, p=1; const L=Math.exp(-l); for(;;){ p*=r(); if(p<=L) return k; k++; } };
const hash=s=>{ let h=2166136261; for(const c of String(s)) h=Math.imul(h^c.charCodeAt(0),16777619); return h>>>0; };
function pools(){ const by={}, add=(t,x)=>(by[t]=by[t]||{q:[], d:[]}, by[t]);
  for(const n of ['v1','blind-v1','blind-v2']) for(const it of set(n).items) add(it.task.t).q.push({k:it.k, mode:it.mode, q:it.q, sel:it.sel||null});
  for(const ch of set('dialog-v1').items) add(ch.task.t).d.push({k:ch.k, mode:ch.mode, turns:ch.turns.map(t=>({q:t.q, sel:t.sel||null, gap:t.gap||1}))});
  const R=rng(11); for(const t of Object.keys(by)) for(const f of ['q','d']){ const a=by[t][f]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } }   /* рейтинг популярности */
  return by; }
const zipf=(r,n)=>{ let s=0; for(let i=1;i<=n;i++) s+=1/i; let x=r()*s; for(let i=1;i<=n;i++){ x-=1/i; if(x<=0) return i-1; } return n-1; };

async function flow(o){ const P=pools(), TYPES=Object.keys(P).sort(), W=[TYPES.slice(0,8),TYPES.slice(8)];
  const st=memoryStore(), clock={t:Date.parse('2026-12-01T08:00:00Z')}, CN=RUN.counted({fake:true});
  const G=ROUTE.agent({store:st, now:()=>clock.t, cfg:{on:true, ask:true, askSw:'model', askNarr:true, askMemo:true, askCache:!!o.cache, askTimeout:8000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}, models:CN.models, iamToken:()=>''});
  const r=rng(2026), texts=[], tasks=new Map(); let turns=0, sw=0, nh=0, nm=0, uh=0, um=0, leaks=0; const lk={};
  const seedOf=(s,t)=>o.group?1+hash('g'+(s%8)+t)%99999:1+hash('s'+s+t)%99999;
  const taskOf=(t,seed,k,mode)=>{ const id=t+':'+seed; let C=tasks.get(id); if(C===undefined){ C=T.taskOf({id:t, seed, k:0, mode:'try'})||null; tasks.set(id,C); } return C; };
  async function ask(C,k,mode,q,sel,sid){ CN.ctx({C, k, sel:sel||undefined}); const x=await G.ask.turn({C, k, mode, text:q, sid, sel:sel||undefined, attempted:false}); turns++;
    const c=x.trace&&x.trace.sw&&x.trace.sw.cache; if(x.trace&&x.trace.sw) sw++; if(c){ nh+=c.n==='hit'; nm+=c.n==='miss'; uh+=c.u==='hit'; um+=c.u==='miss'; } leaks+=(x.trace.leaks||[]).length; (x.trace.leaks||[]).forEach(l=>{ const w=(x.trace.sw?'sw/'+(x.trace.sw.say||''):'t3')+':'+l.kind; lk[w]=(lk[w]||0)+1; }); texts.push(x.text); }
  for(let day=0;day<14;day++){ const types=W[day<7?0:1];
    for(let s=0;s<200;s++){ if(r()>=0.5) continue; clock.t=Date.parse('2026-12-01T08:00:00Z')+day*864e5+s*97e3; const sid='st'+s;
      const t=types[Math.floor(r()*types.length)], seed=seedOf(s,t), ep=1+poisson(r,2), pool=P[t];
      for(let e=0;e<ep;e++){ clock.t+=3*6e4;
        if(r()<0.3&&pool.d.length){ const ch=pool.d[zipf(r,pool.d.length)], C=taskOf(t,seed); if(!C||ch.k>=C.q.steps.length) continue;
          for(const tu of ch.turns){ clock.t+=tu.gap*6e4; await ask(C,ch.k,ch.mode,tu.q,tu.sel,sid); } }
        else { const it=pool.q[zipf(r,pool.q.length)], C=taskOf(t,seed); if(!C||it.k>=C.q.steps.length) continue; await ask(C,it.k,it.mode,it.q,it.sel,sid); } } } }
  return {turns, sw, lk, narr:CN.n.narr, read:CN.n.read, rub:Math.round(CN.n.rub*100)/100, nh, nm, uh, um, leaks, tasks:tasks.size, texts}; }

if(require.main===module)(async()=>{ const acc=!ARGS.includes('--flow')||ARGS.includes('--acc'), fl=!ARGS.includes('--acc')||ARGS.includes('--flow'), res={};
  if(acc){ res.accuracy=await accuracy();
    for(const [k,v] of Object.entries(res.accuracy)){ const f=x=>JSON.stringify({stepOk:x.stepOk, partsOk:x.partsOk, all:x.all, confErr:x.confErr, leaks:x.leaks, calls:x.calls}), strip=x=>JSON.stringify(Object.assign({},x,{calls:null, narrator:null, rub:null}));
      console.log(k+': ответы совпали '+v.same+' / '+v.n+', сводки судьи '+(strip(v.off)===strip(v.on)?'совпали':'РАЗНЫЕ')+'\n  без кэша '+f(v.off)+'\n  с кэшем  '+f(v.on)); } }
  if(fl){ res.flow={};
    for(const g of [false,true]){ const a=await flow({group:g}), b=await flow({group:g, cache:true}), same=a.texts.filter((x,i)=>x===b.texts[i]).length, n=g?'группа':'личный';
      delete a.texts; delete b.texts; res.flow[n]={off:a, on:b, same};
      console.log('поток / seed '+n+': ходов '+a.turns+' (сэндвич '+a.sw+'), задач '+a.tasks+'; ответы совпали '+same+' / '+a.turns
        +'\n  рассказчик: вызовов '+a.narr+' → '+b.narr+' (попаданий '+b.nh+' / '+(b.nh+b.nm)+' = '+pct(b.nh,b.nh+b.nm)+' %)'
        +'\n  понимальщик: вызовов '+a.read+' → '+b.read+' (попаданий '+b.uh+' / '+(b.uh+b.um)+' = '+pct(b.uh,b.uh+b.um)+' %)'
        +'\n  ₽: '+a.rub+' → '+b.rub+' (−'+pct(a.rub-b.rub,a.rub)+' %); вырезано guard (до студента не дошло) '+a.leaks+' / '+b.leaks+' '+JSON.stringify(b.lk)); } }
  if(ARGS.includes('--out')) fs.writeFileSync(path.join(__dirname,'result-cache.json'),JSON.stringify(res,null,1)+'\n'); })().catch(e=>{ console.error(e); process.exit(1); });
module.exports={accuracy, flow};
