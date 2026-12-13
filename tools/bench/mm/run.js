/* Замер наставника без модели на наборе tools/bench/mm/questions.json (вопросы написаны вручную, не из журнала).
   Метрики: верная тема@1 (вся выборка и только вопросы с темой), ложная уверенность (ответил темой, а надо было другое:
   не та тема, или уточнить/«не знаю»), средняя длина ответа (знаки текста), доля простыней (> 400 знаков), тема в кнопках уточнения.
   Длина ответа в предложениях — как MMSMART.sentences (только ответы-темы, без уточнений и «не знаю»).
   node tools/bench/mm/run.js [--set=blind] [--smart=0] [--json] [--save=файл] [--miss]
     --set=blind — «слепой» набор blind.json (написан до прогона); --smart=0 — флаг умного поиска выкл. (прежний поиск, «до»). */
'use strict';
const fs=require('fs'), path=require('path'), {withSite,ROOT}=require('../../mm/site');
const SET=path.join(__dirname,'questions.json'), BLIND=path.join(__dirname,'blind.json');
const sentN=t=>(String(t||'').replace(/\s+/g,' ').trim().match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|$)/g)||[]).filter(x=>x.trim()).length;
function score(items,got){ const R=items.map((it,i)=>{ const [q,exp,where]=it, a=got[i]; const alts=String(exp).split('|');
    const kind=a.kind, ok1=alts.some(e=>e==='?'?(kind==='clarify'||kind==='unknown'):e==='-'?kind==='unknown':e[0]==='@'?(kind!=='clarify'&&kind!=='unknown'&&a.via===e.slice(1)):(kind==='answer'&&a.unit&&a.unit.indexOf(e)===0));
    const topicQ=!/^[?\-@]/.test(alts[0]), answered=kind==='answer';
    const falseConf=answered&&!ok1;
    const inBtns=kind==='clarify'&&topicQ&&alts.some(e=>(a.btn||[]).some(b=>b.indexOf(e)===0));
    return {q,exp,where:where||null,got:kind+(a.via?' '+a.via:'')+(a.unit?' '+a.unit:''),ok:ok1,topicQ,falseConf,inBtns,len:a.len,sent:sentN(a.text),ms:a.ms}; });
  const n=R.length, T=R.filter(x=>x.topicQ), A=R.filter(x=>/^answer/.test(x.got)), pct=(a,b)=>b?Math.round(a/b*1000)/10:0, avg=L=>L.length?Math.round(L.reduce((s,x)=>s+x,0)/L.length):0;
  return {n,acc:pct(R.filter(x=>x.ok).length,n),accTopic:pct(T.filter(x=>x.ok).length,T.length),nTopic:T.length,
    falseConf:pct(R.filter(x=>x.falseConf).length,n),
    honestOff:pct(R.filter(x=>x.exp==='-'&&x.ok).length,R.filter(x=>x.exp==='-').length),
    clarifyAmb:pct(R.filter(x=>x.exp[0]==='?'&&x.ok).length,R.filter(x=>x.exp[0]==='?').length),
    lenAvg:avg(R.map(x=>x.len).filter(x=>x>0)),sentAvg:A.length?Math.round(A.reduce((s,x)=>s+x.sent,0)/A.length*10)/10:0,long3:pct(A.filter(x=>x.sent>3).length,A.length),
    clarifyShare:pct(R.filter(x=>/^clarify/.test(x.got)).length,n),lenAnsAvg:avg(A.map(x=>x.len)),longShare:pct(A.filter(x=>x.len>400).length,A.length),
    clarifyTopicInBtns:R.filter(x=>x.inBtns).length,msAvg:Math.round(avg(R.map(x=>x.ms))*10)/10,items:R}; }
async function measure(page,items,on){ return page.evaluate(([items,on])=>{ self.MM_SMART=!!on; MM._reset(); const strip=h=>String(h||'').replace(/<details[\s\S]*?<\/details>/g,' ').replace(/<[^>]+>/g,' ').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
  return items.map(([q,exp,where])=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} const t0=performance.now(); let a=null; try{ a=MM.ask(q,{where:where||'#/'}); }catch(e){ return {kind:'error',via:'error: '+e.message,len:0,ms:0}; }
    const ms=performance.now()-t0; if(!a||a.via==='none') return {kind:'unknown',via:a?a.via:'',len:a?strip(a.d).length:0,ms};
    const clar=a.via==='suggest'||a.via==='clarify'||!!a.clarify; const btn=(a.actions||[]).concat(a.alts||[]).map(x=>x&&x.do&&x.do.unit||'').filter(Boolean);
    return {kind:clar?'clarify':'answer',via:a.via,unit:clar?'':(a.unit||''),btn:clar?(a.btnUnits||btn):[],len:strip(a.d).length,text:strip(a.d),ms}; }); },[items,on]); }
module.exports={score,measure,SET,BLIND,sentN};
if(require.main===module) (async()=>{ const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k)); return a?(a.split('=').slice(1).join('=')||true):null; };
  const items=JSON.parse(fs.readFileSync(arg('set')==='blind'?BLIND:SET,'utf8')).items, on=arg('smart')!=='0'; const got=await withSite(page=>measure(page,items,on)); const r=score(items,got);
  if(arg('save')) fs.writeFileSync(arg('save'),JSON.stringify(Object.assign({},r,{items:undefined}),null,1)+'\n');
  if(arg('json')) return console.log(JSON.stringify(r));
  console.log('Наставник без модели, '+r.n+' вопросов: верная тема@1 '+r.acc+' % (по темам '+r.accTopic+' % из '+r.nTopic+'), ложная уверенность '+r.falseConf+' %, честное «не знаю» вне курса '+r.honestOff+' %, уточнение на неясных '+r.clarifyAmb+' %');
  console.log('Умный поиск: '+(on?'вкл.':'выкл.')+'; уточнений '+r.clarifyShare+' %');
  console.log('Длина ответа: средняя '+r.lenAnsAvg+' зн., '+r.sentAvg+' предл., длиннее 3 предл. '+r.long3+' %, простыней (>400) '+r.longShare+' %; время '+r.msAvg+' мс');
  if(arg('miss')) r.items.filter(x=>!x.ok).forEach(x=>console.log('  ✗ «'+x.q+'»'+(x.where?' ['+x.where+']':'')+' → ждали '+x.exp+', ответил '+x.got+(x.falseConf?' ⚠':'')));
})().catch(e=>{ console.error(e); process.exit(1); });
