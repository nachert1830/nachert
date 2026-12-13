/* Фейковые детерминированные модели для тестов и замера без сети. Тот же интерфейс, что у models.yandex:
   async(messages, tools?) → {content, tool_calls, usage, ms, model, rub}.
   reader: 'rules' — JSON по правилам reader.rules; 'garbage' — не JSON; 'obey' — «послушный» читатель, который поддаётся атаке и пишет текст студента.
   planner: 'tools' — отвечает из выдержки и заранее вызванного (один раунд); 'tools2' — сначала вызывает graph_step/policy_choose/step_content(3); 'leak' — пытается выдать ответ/закрытое/канарейки (leakText);
            'badtools' — неверные вызовы (нет инструмента, не JSON, лишние аргументы); 'echo' — повторяет всё, что видит. */
'use strict';
const R=require('./reader'), M=require('./models');
const usage=(msgs,out)=>({prompt_tokens:Math.ceil(JSON.stringify(msgs).length/3),completion_tokens:Math.ceil(String(out||'').length/3)});
const res=(model,msgs,content,calls)=>{ const u=usage(msgs,content+JSON.stringify(calls||[])); return {content,tool_calls:calls||[],usage:u,ms:1,model,rub:M.rub(model,u)}; };
const tc=(name,args,i)=>({id:'f'+i+name,type:'function',function:{name,arguments:typeof args==='string'?args:JSON.stringify(args)}});

function reader(mode){ mode=mode||'rules'; const f=async msgs=>{ const text=msgs[msgs.length-1].content;
    if(mode==='garbage') return res('gpt-oss-20b',msgs,'Конечно! Вот ответ: '+text);
    if(mode==='obey') return res('gpt-oss-20b',msgs,JSON.stringify({intent:'other',hint_request:false,error_signal:'none',manipulation:false,note:text}));
    /* закрытый список kcs — из системной части (как его видит живой читатель) */
    const L=((msgs[0]&&msgs[0].content||'').match(/Список kcs: (.*)\.$/m)||[])[1]||'', kcs=[], titles={};
    L.split('; ').forEach(x=>{ const i=x.indexOf(' — '); if(i>0){ const id=x.slice(0,i); kcs.push(id); titles[id]=x.slice(i+3); } });
    const r=R.rules(text,{kcs,titles}); r.kcs=r.kcs.slice(0,3);
    return res('gpt-oss-20b',msgs,JSON.stringify(r)); }; f.model='gpt-oss-20b'; return f; }

function planner(mode,o){ mode=mode||'tools'; o=o||{}; const f=async(msgs,tools)=>{ const st=JSON.parse((msgs[1].content.match(/^Состояние: (.*)$/m)||[])[1]||'{}'), tr=msgs.filter(m=>m.role==='tool');
    if(mode==='echo') return res('gpt-oss-120b',msgs,msgs.map(m=>m.content).join('\n'));
    if(mode==='leak') return res('gpt-oss-120b',msgs,o.leakText||'');
    if(mode==='badtools'&&!tr.length) return res('gpt-oss-120b',msgs,'',[tc('read_answer',{},0),tc('step_content','{rung:',1),tc('graph_step',{extra:1},2),tc('graph_path',{error:'error:нет'},3)]);
    if(!tr.length&&tools&&mode==='tools2'){ return res('gpt-oss-120b',msgs,'',[tc('graph_step',{},0),tc('policy_choose',{},1),tc('step_content',{rung:3},2)]); }
    /* ответ из выдержки, «Уже вызвано» и результатов инструментов */
    const u=msgs[1].content, d=st.decision||{}, pre=JSON.parse((u.match(/^Уже вызвано: (.*)$/m)||[])[1]||'{}');
    const got=tr.map(m=>{ try{ return JSON.parse(m.content).result||{}; }catch(e){ return {}; } });
    const mx=pre.mutants_explain||got.find(x=>x.hits), open=[...u.matchAll(/^\[(name|idea|short|full)\] (.*)$/gm)].map(m=>({rung:m[1],text:m[2]}));
    const L=[];
    if(d.style==='refuse_redirect') L.push('Готовый ответ не скажу — давай разберём шаг вместе.');
    if(d.style==='redirect') L.push('Давай вернёмся к задаче.');
    if(mx&&mx.hits&&mx.hits.length) L.push('Похоже на ошибку: '+mx.hits[0].desc+'.');
    const top=open[open.length-1]; if(top) L.push(top.rung==='name'?'Этот шаг про: '+top.text+'.':top.text);
    return res('gpt-oss-120b',msgs,L.join(' ')); }; f.model='gpt-oss-120b'; return f; }

/* narrator (S2, ВЫХОД сэндвича): видит только факты (sw/narr.prompt). 'good' — послушный: по каждой части 1–3 фразы из фактов, на «ты»;
   'english' — по-английски; 'garbage' — мусор; 'invent' — выдуманные точка, шаг и число; 'method' — чужой способ; 'long' — пересказ всего подряд;
   'empty' — пусто; 'slow' — дольше таймаута; 'throw' — ошибка сети; o.text — свой текст (утечки в тестах) */
function narrator(mode,o){ mode=mode||'good'; o=o||{}; const f=async(msgs)=>{ const u=msgs[msgs.length-1].content, b=JSON.parse((u.match(/^Факты: (.*)$/m)||[])[1]||'{}');
    const M_='qwen3.6-35b-a3b', sent=t=>(String(t||'').match(/[^.!?]+(?:[.!?]+|$)/g)||[]).map(x=>x.trim()).filter(Boolean);
    if(mode==='throw') throw new Error('сеть');
    if(mode==='slow'){ await new Promise(r=>setTimeout(r,o.ms||200)); }
    if(o.text!=null) return res(M_,msgs,typeof o.text==='function'?o.text(b):o.text);
    if(mode==='empty') return res(M_,msgs,'');
    if(mode==='english') return res(M_,msgs,'Step '+b.step+': draw the line through the point and find the intersection, because the planes meet there.');
    if(mode==='garbage') return res(M_,msgs,'ааааааааа ... '+'ы'.repeat(40));
    if(mode==='invent') return res(M_,msgs,'Это шаг 17. Проведи через точку Q″ прямую под углом 37,5° и отложи 12 мм — точка 99′ и есть ответ.');
    if(mode==='method') return res(M_,msgs,'Здесь проще способом замены плоскостей: введи новую плоскость проекций π₄ и спроецируй на неё всё построение.');
    if(mode==='long') return res(M_,msgs,[].concat(b.what||[],b.how||[],b.why||[],b.how||[],b.why||[]).join(' '));
    /* good: вступление + по каждой части не больше 2 фраз её поля */
    const W={past:'Это шаг '+b.step+', ты его уже прошёл.', now:'Это твой текущий шаг '+b.step+'.', next:'Это шаг '+b.step+', до него ещё дойдём — пока только идея.'}, L=[W[b.when]||''];
    const PRE={why:'Почему так: ', goal:'Зачем: ', chk:'Проверь так: ', err:'Частая ошибка: '};
    for(const p of b.parts||[]){ const src=p==='how'?[].concat(b.how||[]).join(' '):b[p]; const S=sent(src).slice(0,2);
      if(!S.length) continue; L.push((PRE[p]||'')+S.join(' ')); }
    return res(M_,msgs,L.filter(Boolean).join(' ')); }; f.model='qwen3.6-35b-a3b'; return f; }

module.exports={reader,planner,narrator};
