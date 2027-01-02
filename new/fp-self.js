/* «А если подвинуть точку?»: три вопроса по своему варианту перед защитой, без чисел в ответе.
   window.FPSELF.mount(host, {load, check, onDone}) → {destroy()}
     load()         → Promise {items:[{id,text,options:[{id,label}]}]} | null — вопросов для этого задания нет
     check(answers) → Promise {right:[bool], why:[строка], topic:[тема]}; answers — id выбранных вариантов по порядку
     onDone({right, topic}) — один раз, когда показан разбор
   Ход: вопрос → касание → следующий; после третьего — разбор всех трёх. Строки вставляются как текст. Сети и хранения здесь нет. */
(function(root){
'use strict';

const CSS=`
.fps{font-family:var(--sans,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);color:var(--ink,#15161a);max-width:640px;margin:0 auto;box-sizing:border-box}
.fps *{box-sizing:border-box}
.fps-h{margin:0 0 4px;font-size:20px;line-height:1.3;overflow-wrap:break-word}
.fps-n{margin:0 0 6px;font-size:14px;color:var(--mut,#5f6168)}
.fps-q{margin:0 0 12px;font-size:17px;line-height:1.45;font-weight:600;overflow-wrap:break-word}
.fps-h:focus,.fps-q:focus{outline:none}
.fps-l{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.fps-o,.fps-b{font:600 16px/1.3 var(--sans,system-ui,sans-serif);min-height:48px;padding:10px 14px;border-radius:12px;cursor:pointer;width:100%;touch-action:manipulation}
.fps-o{text-align:left;background:var(--surf,#fff);color:var(--ink,#15161a);border:1.5px solid var(--line,#c9d3e0)}
@media(hover:hover){.fps-o:hover{border-color:var(--acc,#2a5aa6)}}
.fps-o:focus-visible,.fps-b:focus-visible{outline:3px solid var(--acc,#2a5aa6);outline-offset:2px}
.fps-b{margin-top:12px;background:var(--acc,#2a5aa6);color:var(--on-acc,#fff);border:0}
.fps-r{display:grid;gap:10px;margin:12px 0 0;padding:0;list-style:none}
.fps-r li{background:var(--surf,#fff);border:1px solid var(--line,#c9d3e0);border-left:4px solid var(--acc,#2a5aa6);border-radius:12px;padding:12px 14px;overflow-wrap:break-word}
.fps-r li.good{border-left-color:var(--grn,#1f7a4f)}
.fps-r p{margin:0;font-size:16px;line-height:1.45}
.fps-r p+p{margin-top:6px}
.fps-r .fps-a{font-size:14px;color:var(--mut,#5f6168)}
.fps-w{margin:0;padding:24px 0 0;color:var(--mut,#5f6168);font-size:16px}
.fps-w:empty{display:none}`;

function mount(host,o){ o=o||{}; const doc=host.ownerDocument;
  if(!doc.getElementById('fps-css')){ const st=doc.createElement('style'); st.id='fps-css'; st.textContent=CSS; doc.head.appendChild(st); }
  const el=(t,c,x)=>{ const e=doc.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const box=el('section','fps'), body=el('div'), msg=el('p','fps-w'); box.setAttribute('aria-label','А если подвинуть точку?'); msg.setAttribute('role','status'); msg.setAttribute('aria-live','polite'); box.append(body,msg); host.appendChild(box);
  let items=null, got=[], dead=false, run=0, said=false;
  const clear=()=>{ body.textContent=''; msg.textContent=''; };
  const busy=on=>box.setAttribute('aria-busy',String(on));
  const focus=e=>{ e.tabIndex=-1; e.focus({preventScroll:false}); };
  const button=(text,fn)=>{ const b=el('button','fps-b',text); b.type='button'; b.addEventListener('click',fn); return b; };

  function fail(text,again,label){ busy(false); clear(); msg.textContent=text; const b=button(label,again); body.appendChild(b); return b; }

  function load(byUser){ const my=++run; clear(); busy(true); msg.textContent='Готовлю вопросы…';
    Promise.resolve().then(()=>o.load()).then(r=>{ if(dead||my!==run) return; if(r===null){ busy(false); clear(); msg.textContent='Для этого задания таких вопросов пока нет.'; return; }
        if(!r||!Array.isArray(r.items)||!r.items.length) throw new Error('пустой ответ'); items=r.items; got=[]; busy(false); ask(byUser); })
      .catch(()=>{ if(dead||my!==run) return; const b=fail('Вопросы не загрузились.',()=>load(true),'Загрузить ещё раз'); if(byUser) b.focus(); }); }

  /* move — увести фокус на новый вопрос: после нажатия — да, при первом показе чужую страницу не прокручиваем */
  function ask(move){ const i=got.length, q=items[i]; clear();
    const head=el('p','fps-n',(i?'':'А если подвинуть точку? ')+'Вопрос '+(i+1)+' из '+items.length), text=el('p','fps-q',q.text), list=el('ul','fps-l');
    list.setAttribute('aria-label','Варианты ответа');
    q.options.forEach(x=>{ const li=el('li'), b=el('button','fps-o',x.label); b.type='button';
      /* второе касание двойного щелчка не должно отвечать на следующий вопрос */
      b.addEventListener('click',e=>{ if(e.detail>1||got.length!==i) return; got.push(String(x.id)); if(got.length<items.length) ask(true); else send(); }); li.appendChild(b); list.appendChild(li); });
    body.append(head,text,list); if(move) focus(text); }

  function send(){ const my=++run; clear(); busy(true); msg.textContent='Проверяю…';
    Promise.resolve().then(()=>o.check(got.slice())).then(r=>{ if(dead||my!==run) return; if(!r||!Array.isArray(r.right)||!Array.isArray(r.why)) throw new Error('пустой ответ'); busy(false); show(r); })
      .catch(()=>{ if(dead||my!==run) return; fail('Не получилось проверить. Ответы сохранены.',send,'Проверить ещё раз').focus(); }); }

  function show(r){ clear(); const n=items.filter((q,i)=>r.right[i]===true).length, all=n===items.length;
    const h=el('h2','fps-h',all?'Всё верно. Этот чертёж ты понимаешь.':n?'Верно '+n+' из '+items.length+'. Остальное глянь до защиты.':'Пока мимо. Разбери это до защиты — как раз успеешь.'), list=el('ol','fps-r');
    items.forEach((q,i)=>{ const ok=r.right[i]===true, li=el('li',ok?'good':''), mine=q.options.find(x=>String(x.id)===got[i]);
      li.append(el('p','',q.text), el('p','fps-a',(ok?'✓ Верно: ':'✗ Не так. Твой ответ: ')+(mine?mine.label.toLowerCase():'—')), el('p','',String(r.why[i]||''))); list.appendChild(li); });
    body.append(h,list); focus(h);
    if(!said){ said=true; if(o.onDone) try{ o.onDone({right:r.right.slice(), topic:(r.topic||[]).slice()}); }catch(e){ if(root.console) root.console.error(e); } } }

  load(false);
  return {destroy(){ if(dead) return; dead=true; run++; box.remove(); }}; }

root.FPSELF={mount};
})(typeof window!=='undefined'?window:globalThis);
