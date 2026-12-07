/* Оценка Мармелада на эталоне (tests/mm-golden.json): доля вопросов, на которые движок ответил нужной темой или нужным способом,
   и доля честных «не знаю» на вопросах не про курс. Ворота дистилляции: новое выученное не должно ронять точность.
   node tools/mm/eval.js [--learned=файл.json] [--min=0.9] [--json]
   evaluate(page, golden, learned?) — для tests/mm.js и tools/mm/distill.js. */
'use strict';
const fs=require('fs'), path=require('path'), {withSite,ROOT}=require('./site');
const GOLD=path.join(ROOT,'tests','mm-golden.json');
async function evaluate(page,items,learned){ return page.evaluate(([items,learned])=>{
  if(learned){ try{ localStorage.setItem('mm_learned',JSON.stringify((learned.items||[]).map(x=>Object.assign({},x,{local:0})))); localStorage.setItem('mm_alias',JSON.stringify(learned.alias||[])); }catch(e){} }
  MM._reset(); const out=items.map(([q,exp])=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} let a=null; try{ a=MM.ask(q); }catch(e){ return {q,exp,got:'ошибка: '+e.message,ok:false}; }
    const via=a?a.via:'none', unit=a&&a.unit||'', ok=/^(route|quiz|compare|none)$/.test(exp)?via===exp:unit.indexOf(exp)===0;
    return {q,exp,got:via+(unit?' '+unit:''),ok}; });
  try{ localStorage.removeItem('mm_learned'); localStorage.removeItem('mm_alias'); }catch(e){} MM._reset();
  const n=out.length, ok=out.filter(x=>x.ok).length, off=out.filter(x=>x.exp==='none'), offOk=off.filter(x=>x.ok).length;
  return {n,ok,acc:ok/n,honest:off.length?offOk/off.length:1,miss:out.filter(x=>!x.ok)}; },[items,learned||null]); }
module.exports={evaluate,GOLD};
if(require.main===module) (async()=>{ const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):null; };
  const items=JSON.parse(fs.readFileSync(GOLD,'utf8')).items, L=arg('learned')?JSON.parse(fs.readFileSync(arg('learned'),'utf8')):null, min=+(arg('min')||0.9);
  const r=await withSite(page=>evaluate(page,items,L));
  if(process.argv.includes('--json')) console.log(JSON.stringify(r)); else {
    console.log('Мармелад на эталоне: '+r.ok+'/'+r.n+' ('+Math.round(r.acc*100)+' %), честное «не знаю» вне курса — '+Math.round(r.honest*100)+' %');
    r.miss.forEach(x=>console.log('  ✗ «'+x.q+'» → ждали '+x.exp+', ответил '+x.got)); }
  process.exit(r.acc>=min?0:1); })().catch(e=>{ console.error(e); process.exit(1); });
