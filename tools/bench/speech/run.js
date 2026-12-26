/* Набор «живая речь»: прогон. Тот же объект, что у функции (route.agent → ask.turn), боевые флаги, модели подменены (0 ₽).
   node tools/bench/speech/run.js [work|held] [--old] [--miss] [--kind=step,check] [--shard=0/4] [--json=файл]
     --old  — без слоя живой речи (AGENT_LIVE=0): замер «до»; --miss — печатать промахи (только для рабочей части: отложенную не смотрим) */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'../../..');
const G=require('./gen'), J=require('./judge');
const FLAGS={AGENT_V2:'1', AGENT_ASK:'1', AGENT_ASK_MODEL:'0', AGENT_ASK_MEM:'0', AGENT_ASK_SW:'hybrid', AGENT_ASK_SHADOW:'0', AGENT_ASK_NARR:'0', AGENT_ASK_MEMO:'1', AGENT_INTENT:'1', AGENT_ASK_CACHE:'1', AGENT_CHAIN:'', AGENT_HASH_SALT:'bench'};
function create(){ const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory')), ROUTE=require(path.join(ROOT,'server/lib/agent/route')), FK=require(path.join(ROOT,'server/lib/agent/runtime/fake'));
  const clock={t:Date.parse('2026-12-01T10:00:00Z')}, no=async()=>{ throw new Error('модель выключена'); };
  const cfg=Object.assign(ROUTE.fromEnv(FLAGS),{perHour:1e6,perDay:1e6,perAll:1e6,evHour:1e6,foreign:null,intentSeed:7});
  const A=ROUTE.agent({store:memoryStore(), now:()=>clock.t, cfg, models:{reader:no, planner:no}, iamToken:()=>''});
  return {async item(it){ const C=G.taskOf(it.t,it.seed), out=[]; clock.t+=31*6e4;
    for(const t of it.turns){ clock.t+=2e4; let r; try{ r=await A.ask.turn({C, k:it.k, mode:'try', text:t.q, sid:'sp-'+it.id, attempted:false}); }catch(e){ r={text:'', err:String(e&&e.stack||e)}; }
      const ch=r.ui&&r.ui.choices; out.push({text:String(r.text||''), clarify:Array.isArray(ch)&&ch.length>0, err:r.err, do:r.ui&&r.ui.ask&&r.ui.ask.do, why:r.trace&&r.trace.ask&&r.trace.ask.why}); }
    return out; }}; }
const load=p=>JSON.parse(fs.readFileSync(G.FILE(p),'utf8')).items;
async function run(part,o){ o=o||{}; let items=load(part); if(o.kind) items=items.filter(x=>o.kind.indexOf(x.kind)>=0); if(o.shard) items=items.filter((x,i)=>i%o.shard[1]===o.shard[0]);
  const A=create(), R=[], L=[]; for(const it of items){ const r=await A.item(it); R.push({it,r}); L.push(J.judge(it,r)); } return {judged:L, replies:R}; }
if(require.main===module)(async()=>{ const a=process.argv.slice(2), arg=n=>{ const x=a.find(y=>y.startsWith('--'+n+'=')); return x&&x.split('=').slice(1).join('='); }, part=a.includes('held')?'held':'work';
  if(a.includes('--old')) process.env.AGENT_LIVE='0'; const fz=JSON.parse(fs.readFileSync(path.join(__dirname,'frozen.json'),'utf8'))[part].sha256; if(G.sha(fs.readFileSync(G.FILE(part)))!==fz){ console.error('Набор '+part+' изменён после заморозки'); process.exit(2); }
  const sh=arg('shard'), r=await run(part,{kind:arg('kind')&&arg('kind').split(','), shard:sh&&sh.split('/').map(Number)}), s=J.summary(r.judged);
  if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify(part==='held'?{judged:r.judged.map(({turns,...x})=>x)}:r));
  console.log(part+' '+JSON.stringify(s.all)); Object.entries(s.by).forEach(([k,v])=>console.log('  '+k.padEnd(8)+JSON.stringify(v)));
  if(a.includes('--miss')&&part==='work') r.replies.forEach(({it,r:rep},i)=>{ const j=r.judged[i]; if(j.o==='correct'&&!j.leak&&!j.over&&!j.rep&&!j.long&&!j.jargon) return;
    console.log('\n'+it.id+' '+it.kind+' '+it.t+'|'+it.seed+' шаг '+(it.k+1)+' → '+j.o+(j.leak?' УТЕЧКА':'')+(j.over?' ВЫШЕ':'')+(j.rep?' ПОВТОР':'')+(j.long?' ДЛИННО':'')+(j.jargon?' ТЕРМИН':'')); it.turns.forEach((t,n)=>console.log('  В: '+t.q+' ['+t.gold+'] '+j.turns[n].o+(j.turns[n].leak.length?' '+j.turns[n].leak:'')+'\n  О: '+rep[n].text.slice(0,420).replace(/\n/g,' ⏎ ')+(rep[n].err?' ОШИБКА '+rep[n].err.slice(0,300):''))); });
})().catch(e=>{ console.error(e); process.exit(1); });
module.exports={run, create, load};
