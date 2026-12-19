#!/usr/bin/env node
/* Ворота подбора параметров модели ученика (server/lib/agent/learn/tune.js) на живой базе — DRY: ничего не пишет, только агрегаты в журнал.
   node tools/agent/tune-gate-live.js [--retro=3]  — нужны YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET (server/tools/agent-env.js);
   node tools/agent/tune-gate-live.js --snapshot snap.json — то же по снимку {ag_cfg:[…], lab:[…]} (в git не класть).
   Сравнивает: (а) новые ворота — 5-кратная CV по студентам + бутстрэп-ДИ выигрыша; (б) прежние — 20 % отложенных и ≥ 300 наблюдений; (в) 20 % и ≥ 150.
   База — действующий чемпион из ag_cfg 'learner|params' (или умолчания). Плюс журнал выбора стиля живого наставника (ag_ix sty|…): показы по источнику и плечу.
   Защита данных: нет lid, текста и id — только числа. */
'use strict';
const fs=require('fs'), ROOT='../../server/lib/';
const TUNE=require(ROOT+'agent/learn/tune');
const DAY=864e5, WEEK=7*DAY, EV=new Set(['res','gs','retry']);
async function scanAll(store,t,filter){ const out=[]; let cur=null; if(!store.scanPage) return store.scan(t,filter);
  do{ const P=await store.scanPage(t,cur,1000); for(const x of P.items||[]) if(!filter||filter(x)) out.push(x); cur=P.next||null; }while(cur); return out; }
const pick=r=>({mode:r.mode||'holdout', students:r.students, val_students:r.val, val_n:r.val_n, accepted:r.accepted, why:r.why, base:r.base||null, cand:r.cand||null, gain:r.gain==null?null:r.gain, ci:r.ci||null, fit_all:r.fit_all||null, from:r.from|0});
async function main(argv){ const A={}; argv.forEach(a=>{ if(a.startsWith('--')){ const [k,v]=a.slice(2).split('='); A[k]=v==null?true:v; } });
  let store; if(A.snapshot){ const {memoryStore}=require(ROOT+'store/memory'); store=memoryStore(); const snap=JSON.parse(fs.readFileSync(A.snapshot,'utf8')); for(const t of Object.keys(snap)) for(const x of snap[t]) await store.put(t,x); }
  else { const env=process.env; if(!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ console.log('Нет доступа к базе — пропуск.'); return 3; }
    store=require(ROOT+'store/ydb').ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'}); }
  const now=Date.now(), rows=(await scanAll(store,'lab',x=>x&&EV.has(x.e)&&Number.isFinite(x.ts)&&x.ts>now-90*DAY));
  let champ=null; try{ champ=await store.get('ag_cfg',TUNE.CFG_ID); }catch(e){}
  /* хранилище только для чтения чемпиона: запись — в никуда (dry и так не пишет) */
  const ro={get:async(t,id)=>t==='ag_cfg'&&id===TUNE.CFG_ID?champ:null, put:async()=>{}};
  const out={at:new Date(now).toISOString(), lab_rows:rows.length, champion:champ?{cur:champ.cur|0, versions:(champ.vers||[]).length}:null, runs:{}};
  for(const [name,opt] of [['cv5',{}],['holdout20_min300',{mode:'holdout',minVal:300}],['holdout20_min150',{mode:'holdout',minVal:150}],['holdout20_min0',{mode:'holdout',minVal:0}]]){ const t0=Date.now();
    const r=await TUNE.nightly({store:ro, now, rows, opt, dry:true}); out.runs[name]=Object.assign(pick(r),{sec:Math.round((Date.now()-t0)/1000)}); }
  const retro=+A.retro||0; out.cv_retro=[];
  if(retro>0){ const tEnd=rows.reduce((a,r)=>Math.max(a,r.ts),0)||now;
    for(let k=retro;k>=1;k--){ const cut=tEnd-k*WEEK*0.5, sub=rows.filter(r=>r.ts<=cut); const r=await TUNE.nightly({store:ro, now:cut, rows:sub, dry:true}); out.cv_retro.push(Object.assign({cut:new Date(cut).toISOString().slice(0,10)},pick(r))); } }
  /* живой наставник: журнал выбора стиля (после выкладки live.js) */
  try{ const AS=require(ROOT+'agent/store'), ix=await scanAll(store,AS.IX,x=>String(x.h).startsWith('sty|')), by={};
    ix.forEach(x=>{ const k=(x.src||'agent')+'|'+(x.sa||'?'); const a=by[k]||(by[k]={n:0, rewarded:0, r1:0, fb:0, rep:0}); a.n++; if(x.done&&x.rw!=null){ a.rewarded++; a.r1+=x.rw; } if(x.fb) a.fb++; if(x.rep) a.rep++; });
    out.style_log=by; }catch(e){ out.style_log={error:String(e.message).slice(0,80)}; }
  console.log('TUNE-GATE '+JSON.stringify(out)); return 0; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0),e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={main};
