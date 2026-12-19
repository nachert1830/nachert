/* Подача ответа живого наставника по стилю бандита (learn/live.js → apply). 19.12, релиз: БЕЗ ПОТЕРИ СОДЕРЖАНИЯ.
   Прежде apply звал intent/index.js → shape: short оставлял 1–2 фразы, socratic заменял ответ вопросом — у большинства ответов терялось содержание.
   Здесь стиль меняет только порядок и подачу; каждая фраза ответа модели остаётся в тексте дословно (тест server/test/learn-present.test.js):
     short    — главная (первая) фраза жирным, остальное как было под «Пояснение:» (не «Подробнее» — так называется кнопка под ответом);
     steps    — те же фразы нумерованным списком (ответ уже со списком — без изменений);
     analogy  — тот же ответ + пример: ctx.example (если есть данные шага), иначе — «примерь на свой чертёж» с подписями открытого шага;
     socratic — тот же ответ + в конце «Проверь себя: …» (наводящий вопрос из intent/variants.js).
   Новых вызовов модели и чисел нет: добавляются только общие формулировки и подписи открытого шага. */
'use strict';
const VV=require('../intent/variants').V;
const LIST=/^\s*(\d{1,2}[.)]|[-•–])\s+/m;
/* фразы строки: конец предложения + пробел + заглавная/цифра/кавычка (не режет «т. е.», «и т. д.» перед строчной) */
const sentsOf=line=>String(line||'').split(/(?<=[.!?…])\s+(?=[«"(*\dA-ZА-ЯЁ])/).map(s=>s.trim()).filter(Boolean);
const allSents=t=>String(t||'').replace(/\r/g,'').split('\n').map(l=>l.trim().replace(/^(\d{1,2}[.)]|[-•–])\s+/,'')).filter(Boolean).reduce((a,l)=>a.concat(sentsOf(l)),[]);
const labs=ctx=>{ const L=((ctx&&ctx.labels)||[]).map(x=>String(x).trim()).filter(x=>x&&x.length<=12).slice(0,4); return L.length?' ('+L.join(', ')+')':''; };
const fill=(s,v)=>String(s).replace(/\{(\w+)\}/g,(_,k)=>v[k]==null?'':v[k]);
const pickOf=(arr,seed)=>{ let h=0; const k=String(seed||''); for(let i=0;i<k.length;i++) h=h*31+k.charCodeAt(i)>>>0; return arr[h%arr.length]; };

/* → текст в стиле; неизвестный стиль, пустой текст — как есть. seed — id показа (выбор формулировки детерминирован) */
function present(text,style,ctx,seed){ const s=String(text==null?'':text); if(!s.trim()) return text; ctx=ctx||{};
  const body=s.replace(/\r/g,'').trim();
  if(style==='short'){ const lines=body.split('\n'), i=lines.findIndex(l=>l.trim()), first=lines[i].trim(), S=sentsOf(first);
    if(LIST.test(first)||!S.length) return s;
    const head=S[0], restLine=first.slice(first.indexOf(head)+head.length).trim(), rest=[restLine].concat(lines.slice(i+1)).join('\n').replace(/^\s*\n/,'').trim();
    if(!rest) return s;
    const H=/\*\*/.test(head)?head:'**'+head+'**';
    return H+'\n\nПояснение:\n'+rest; }
  if(style==='steps'){ if(LIST.test(body)) return s; const S=allSents(body); if(S.length<2) return s;
    return pickOf(VV.steps,seed)+'\n'+S.map((x,i)=>(i+1)+'. '+x).join('\n'); }
  if(style==='analogy'){ const ex=String(ctx.example||'').trim(), L=labs(ctx);
    return body+'\n\n'+(ex?'**Пример.** '+ex:'Примерь на свой чертёж'+(L?': найди '+L.slice(2,-1)+' и пройди по ним каждую фразу выше.':': пройди каждую фразу выше по объектам на нём.')); }
  if(style==='socratic') { const q=fill(pickOf(VV.socratic,seed),{labels:labs(ctx)}); return body+'\n\nПроверь себя: '+(/^[А-ЯЁ][а-яё]/.test(q)?q[0].toLowerCase()+q.slice(1):q); }
  return s; }
module.exports={present, allSents, sentsOf};
