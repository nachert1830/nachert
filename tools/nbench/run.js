/* NachertBench — прогон и оценка (docs/NACHERTBENCH.md).
   node tools/nbench/run.js --mode=oracle|random|engine|model [--model=anthropic/claude-haiku-5-5] [--kind=text,image,trap] [--limit=N] [--out=файл]
     oracle — ответы ядра (проверка самой оценки: должно быть 100 %);
     random — случайный выбор / случайное число (нижняя граница);
     engine — движок Мармелада в браузере (new/mm/engine.js), только текст и ловушки (картинок он не видит);
     model  — языковая модель через ProxyAPI (ключ PROXYAPI_KEY): текст — условие, картинка — PNG эпюра.
   Оценка: число — в допуске (0,5 мм / 0,5°), точка — все координаты в допуске, выбор — точное совпадение, ловушка — «недостаточно данных».
   Итог: доля верных, доля уверенно неверных, отказов «не знаю» — всего и по семействам. */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..');
const arg=(k,d)=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):d; };
const BENCH=JSON.parse(fs.readFileSync(path.join(__dirname,'nachertbench.json'),'utf8')), mode=arg('mode','oracle'), kinds=arg('kind','text,image,trap').split(',');
const norm=s=>String(s==null?'':s).toLowerCase().replace(/ё/g,'е').replace(/[«»"'.]/g,'').replace(/\s+/g,' ').trim();
const ABSENT=/недостаточно|не хватает|нельзя определить|невозможно (определить|найти|вычислить)|нет данных|не задан/;
function grade(it,ans){ const a=it.answer; if(ans==null||ans.abstain) return a.type==='absent'?'right':'unknown';
  if(a.type==='absent') return ABSENT.test(norm(ans.text||ans.value))?'right':'wrong';
  if(ABSENT.test(norm(ans.text||''))&&ans.value==null) return 'unknown';
  if(a.type==='num') return Math.abs(+ans.value-a.value)<=a.tol?'right':'wrong';
  if(a.type==='vec'){ const v=ans.value; return Array.isArray(v)&&v.length>=a.value.length&&a.value.every((x,i)=>Math.abs(+v[i]-x)<=a.tol)?'right':'wrong'; }
  if(a.type==='choice') return norm(ans.value)===norm(a.value)?'right':'wrong'; return 'wrong'; }
let s=7; const rnd=()=>{ s=(s*16807)%2147483647; return s/2147483647; };
const fam2key={'t-nv':'nv','t-alpha':'alpha','t-dist':'dist','t-pip':'z','t-trace':'H','t-lineplane':'K'};
async function answers(items){
  if(mode==='oracle') return items.map(it=>it.answer.type==='absent'?{text:'недостаточно данных'}:{value:it.answer.value});
  if(mode==='random') return items.map(it=>{ const a=it.answer; if(a.type==='choice') return {value:a.options[Math.floor(rnd()*a.options.length)]}; if(a.type==='num') return {value:rnd()*100}; if(a.type==='vec') return {value:[rnd()*100,rnd()*100,rnd()*100]}; return {value:rnd()*100}; });
  if(mode==='engine'){ const {withSite}=require(path.join(ROOT,'tools','mm','site.js'));
    return withSite(page=>page.evaluate(L=>{ const KIND={g:'общего положения',h:'горизонталь',f:'фронталь',p:'профильная прямая',hp:'горизонтально-проецирующая',fp:'фронтально-проецирующая',pp:'профильно-проецирующая'}, REL={par:'параллельны',cross:'пересекаются',skew:'скрещиваются'};
      return L.map(it=>{ if(it.kind==='image') return {abstain:true}; try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} const a=MM.ask(it.q); if(!a) return {abstain:true};
        const txt=(a.d||'').replace(/<[^>]+>/g,' '); if(!a.answer) return /недостат|не хватает/.test(txt)?{text:txt}:{abstain:true,text:txt};
        const v=a.answer.values||{}, key=({'t-nv':'nv','t-alpha':'alpha','t-dist':'dist','t-pip':'z','t-trace':'H','t-lineplane':'K'})[it.fam];
        if(/недостат|не хватает/.test(txt)) return {text:txt};
        if(key) return {value:v[key]}; if(it.fam==='t-line') return {value:KIND[v.kind]}; if(it.fam==='t-2lines') return {value:REL[v.kind]}; if(it.fam==='t-linecone') return {value:v.K?String(v.K.length):null};
        if(it.fam==='t-conic') return {value:v.kind}; return {abstain:true}; }); },items)); }
  if(mode==='model'){ const LLM=require(path.join(ROOT,'server','lib','tutor','llm.js')), key=process.env.PROXYAPI_KEY; if(!key) throw new Error('Нужен PROXYAPI_KEY для --mode=model');
    const model=arg('model','anthropic/claude-haiku-5-5'), out=[]; let png={};
    const imgs=items.filter(x=>x.image); if(imgs.length){ const {chromium}=require('playwright'), b=await chromium.launch(), p=await b.newPage({viewport:{width:800,height:800}});
      for(const it of imgs){ await p.goto('file://'+path.join(__dirname,it.image)); const el=await p.$('svg'); png[it.id]='data:image/png;base64,'+(await el.screenshot()).toString('base64'); } await b.close(); }
    const SYS='Ты решаешь задачи по начертательной геометрии. '+BENCH.coords+' Ответь строго JSON: {"value": число | [x, y, z] | "вариант из списка", "text": "кратко"}. Если данных не хватает — {"value": null, "text": "недостаточно данных"}.';
    for(const it of items){ const opts=it.answer.options?'\nВарианты: '+it.answer.options.join(' | '):'', content=it.image?[{type:'text',text:it.q+opts},{type:'image_url',image_url:{url:png[it.id]}}]:it.q+opts;
      try{ const r=await LLM.chat({key},{model:LLM.pxModel(model),url:LLM.PX_URL},{messages:[{role:'system',content:SYS},{role:'user',content}],max:400,temperature:0,timeout:60000});
        let j=null; try{ j=JSON.parse(String(r.message.content).replace(/^```(?:json)?\s*|```\s*$/g,'')); }catch(e){ const m=/\{[\s\S]*\}/.exec(r.message.content||''); try{ j=m&&JSON.parse(m[0]); }catch(_){} }
        out.push(j||{text:r.message.content}); }catch(e){ out.push({abstain:true,error:String(e.message).slice(0,120)}); } }
    return out; }
  throw new Error('mode: oracle | random | engine | model'); }
(async()=>{ let items=BENCH.items.filter(x=>kinds.includes(x.kind)); const lim=+arg('limit',0); if(lim){ const by={}; items=items.filter(x=>(by[x.fam]=(by[x.fam]||0)+1)<=Math.max(1,Math.round(lim/19))); }
  const A=await answers(items), rows=items.map((it,i)=>({id:it.id,fam:it.fam,kind:it.kind,grade:grade(it,A[i]),got:A[i]&&(A[i].value!=null?A[i].value:A[i].text||null)}));
  const st=L=>{ const n=L.length||1; return {n:L.length,right:+(100*L.filter(r=>r.grade==='right').length/n).toFixed(1),wrong:+(100*L.filter(r=>r.grade==='wrong').length/n).toFixed(1),unknown:+(100*L.filter(r=>r.grade==='unknown').length/n).toFixed(1)}; };
  const fams=[...new Set(rows.map(r=>r.fam))], res={bench:BENCH.name+' '+BENCH.version,mode,model:mode==='model'?arg('model','anthropic/claude-haiku-5-5'):null,date:new Date().toISOString().slice(0,10),all:st(rows),byKind:{},byFam:{},rows};
  ['text','image','trap'].forEach(k=>{ const L=rows.filter(r=>r.kind===k); if(L.length) res.byKind[k]=st(L); }); fams.forEach(f=>{ res.byFam[f]=st(rows.filter(r=>r.fam===f)); });
  const out=arg('out',path.join(__dirname,'results',mode+(res.model?'-'+res.model.replace(/\W+/g,'_'):'')+'.json')); fs.mkdirSync(path.dirname(out),{recursive:true}); fs.writeFileSync(out,JSON.stringify(res,null,1));
  console.log('NachertBench · '+mode+(res.model?' · '+res.model:'')+': верно '+res.all.right+' %, неверно '+res.all.wrong+' %, «не знаю» '+res.all.unknown+' % ('+rows.length+' задач)');
  Object.entries(res.byKind).forEach(([k,v])=>console.log('  '+k+': верно '+v.right+' %, неверно '+v.wrong+' %, не знаю '+v.unknown+' %'));
  Object.entries(res.byFam).forEach(([k,v])=>console.log('    '+k.padEnd(13)+' '+String(v.right).padStart(5)+' % верно, '+String(v.wrong).padStart(5)+' % неверно')); })().catch(e=>{ console.error(e.message); process.exit(1); });
