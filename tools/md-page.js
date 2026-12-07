/* Markdown → простая страница сайта. Нужен, чтобы описание проверки (tests/README.md) было на сайте и после закрытия
   репозитория: публикация (.github/workflows/pages.yml) кладёт его в /check/. Понимает заголовки, абзацы, списки, таблицы,
   **жирный**, `код` и [ссылки](…). Ссылки на файлы репозитория (не http и не #) становятся текстом: самого репозитория не видно.
   node tools/md-page.js <вход.md> <выход.html> "<заголовок>" */
'use strict';
const fs=require('fs'), path=require('path');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function inline(s){ s=esc(s);
  s=s.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<i>$2</i>');
  return s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,t,u)=>/^(https?:|#|\.\.\/|\/)/.test(u)&&!/github\.com\/[^/]+\/nachert/.test(u)?'<a href="'+u.replace(/"/g,'%22')+'">'+t+'</a>':t); }
function md(src){ const L=src.replace(/\r/g,'').split('\n'), out=[]; let i=0;
  while(i<L.length){ const l=L[i];
    if(!l.trim()){ i++; continue; }
    let m=/^(#{1,4})\s+(.*)$/.exec(l); if(m){ const n=Math.min(4,m[1].length+0); out.push('<h'+n+'>'+inline(m[2])+'</h'+n+'>'); i++; continue; }
    if(/^\|/.test(l)){ const rows=[]; while(i<L.length&&/^\|/.test(L[i])){ rows.push(L[i]); i++; }
      const cells=r=>r.replace(/^\||\|$/g,'').split('|').map(c=>c.trim()), body=rows.filter(r=>!/^\|[\s:|-]+\|$/.test(r));
      out.push('<div class="tw"><table>'+body.map((r,j)=>'<tr>'+cells(r).map(c=>j?'<td>'+inline(c)+'</td>':'<th>'+inline(c)+'</th>').join('')+'</tr>').join('')+'</table></div>'); continue; }
    if(/^\s*([-*]|\d+\.)\s+/.test(l)){ const ol=/^\s*\d+\./.test(l), it=[]; while(i<L.length&&/^\s*([-*]|\d+\.)\s+/.test(L[i])){ let t=L[i].replace(/^\s*([-*]|\d+\.)\s+/,''); i++;
        while(i<L.length&&L[i].trim()&&/^\s{2,}\S/.test(L[i])&&!/^\s*([-*]|\d+\.)\s+/.test(L[i])){ t+=' '+L[i].trim(); i++; } it.push('<li>'+inline(t)+'</li>'); }
      out.push((ol?'<ol>':'<ul>')+it.join('')+(ol?'</ol>':'</ul>')); continue; }
    const p=[]; while(i<L.length&&L[i].trim()&&!/^(#|\||\s*([-*]|\d+\.)\s)/.test(L[i])){ p.push(L[i].trim()); i++; } out.push('<p>'+inline(p.join(' '))+'</p>'); }
  return out.join('\n'); }
function page(title,body){ return '<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' — Начерт</title>'+
  '<meta name="robots" content="noindex"><style>body{margin:0;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0e1730;background:#fff}main{max-width:860px;margin:0 auto;padding:24px 18px 64px}'+
  'h1{font-size:28px;line-height:1.2}h2{margin-top:32px}code{font:14px ui-monospace,monospace;background:#eef2f8;padding:1px 5px;border-radius:5px}.tw{overflow-x:auto}table{border-collapse:collapse;margin:10px 0}'+
  'td,th{border:1px solid #d0d8e6;padding:6px 9px;text-align:left;vertical-align:top;font-size:14px}th{background:#eef2f8}a{color:#1e6fd9}.back{display:inline-block;margin-bottom:12px}'+
  '@media (prefers-color-scheme:dark){body{background:#0b1222;color:#e6ecf7}code,th{background:#16213a}td,th{border-color:#2a3a58}a{color:#6aa5ff}}</style></head>'+
  '<body><main><a class="back" href="../new/#/about/legal">← На сайт</a>\n'+body+'\n</main></body></html>\n'; }
if(require.main===module){ const [inp,outp,title]=process.argv.slice(2); if(!inp||!outp){ console.error('node tools/md-page.js <in.md> <out.html> "<заголовок>"'); process.exit(2); }
  fs.mkdirSync(path.dirname(outp),{recursive:true}); fs.writeFileSync(outp,page(title||'Начерт',md(fs.readFileSync(inp,'utf8')))); console.log('→ '+outp); }
module.exports={md,page};
