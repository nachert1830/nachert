/* Ответы сайта по всем вариантам ДЗ 1–5 → tests/second/site-answers.json: числа для независимой сверки (docs/tasks/checker.md, P1).
   Нужен браузер (решатели живут на странице): node tests/second/dump.js. Руками файл не править. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
  if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
  r.writeHead(200,{'content-type':T[path.extname(p)]||'application/octet-stream'}); r.end(fs.readFileSync(p)); });
srv.listen(0,'127.0.0.1',async()=>{ const base='http://127.0.0.1:'+srv.address().port, {chromium}=require('playwright'), b=await chromium.launch(), out={};
  try{ const c=await b.newContext({serviceWorkers:'block'}); await c.route(u=>!u.href.startsWith(base)&&!/^(data|blob):/.test(u.href),r=>r.abort());
    const p=await c.newPage(); await p.goto(base+'/new/#/dz'); await p.waitForFunction(()=>window.DZR&&DZR.get('ng5'),null,{timeout:30000});
    for(const d of ['ng1','ng2','ng3','ng4','ng5']){ out[d]={}; for(let n=1;n<=30;n++) out[d][n]=await p.evaluate(([d,n])=>{ const r=DZR.solve(d,n), t=r.task||{};
        const a={answers:r.answers, calc:d==='ng4'?undefined:r.calc, text:(t.parts||[t]).map(x=>String(x.ans||'').replace(/<br>/g,' ').replace(/<[^>]+>/g,'').trim()).filter(Boolean)};
        const seen=new WeakSet(); return JSON.parse(JSON.stringify(a||null,(k,v)=>{ if(typeof v==='function') return undefined; if(typeof v==='number') return Math.round(v*1e4)/1e4; if(v&&typeof v==='object'){ if(seen.has(v)) return undefined; seen.add(v); } return v; })); },[d,n]); }
    fs.writeFileSync(path.join(__dirname,'site-answers.json'),'{\n'+Object.entries(out).map(([d,v])=>JSON.stringify(d)+':{\n'+Object.entries(v).map(([n,a])=>JSON.stringify(n)+':'+JSON.stringify(a)).join(',\n')+'}').join(',\n')+'\n}\n');
    Object.entries(out).forEach(([d,v])=>console.log(d,Object.values(v).filter(x=>x&&x.answers&&x.text.length).length+' из 30',JSON.stringify(v[1]).slice(0,700)));
  }finally{ await b.close(); srv.close(); } });
