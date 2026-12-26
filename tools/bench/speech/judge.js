/* Набор «живая речь»: судья без модели. Правда — снимок ядра и пакета шага (gen.snap), от наставника не зависит.
   Исход хода: correct | conf_error (уверенно не то) | abstain («не знаю», уточнение, встречный вопрос). Отдельно: leak (число ответа), over (текст закрытой ступени или
   следующего шага), rep (прошлый ответ повторён), long (> 6 фраз), jargon (внутренние слова). Пункт из нескольких ходов верен, когда верны все ходы. */
'use strict';
const G=require('./gen'), {strip,NUM,num}=G;
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const stems=t=>low(t).split(/[^a-zа-я0-9₀-₉′″‴α-ω]+/).filter(w=>w.length>=4||/[′″]/.test(w)).map(w=>w.slice(0,6));
const sents=t=>strip(t).split(/(?<=[.!?;])\s+/).map(s=>s.trim()).filter(Boolean);
const flat=s=>low(s).replace(/[^a-zа-я0-9₀-₉′″α-ω]+/g,' ').trim();
/* фраза эталона есть в ответе: ≥ 60 % её корней (не меньше трёх) */
function hit(field,R,text){ return sents(field).some(s=>{ const S=[...new Set(stems(s))]; if(S.length<3) return flat(s).length>=8&&flat(text).includes(flat(s)); let n=0; S.forEach(w=>{ if(R.has(w)) n++; }); return n/S.length>=0.6; }); }
const PARTS=['what','goal','how','why','chk','err'];
function partOk(st,p,text){ if(!st) return false; const R=new Set(stems(text)); return (p==='any'?PARTS:p==='what'?['what','goal']:p==='how'?['how','goal']:[p]).some(q=>(st[q]||[]).some(f=>hit(f,R,text))); }

const NOKNOW=/не\s+знаю|не\s+понял[а]?\s+(вопрос|тебя)|нет\s+(такого|этого)\s+(поняти|термин)|нет\s+в\s+(курсе|графе|программе)|не\s+встреча(л|ет)|нет\s+такого/i;
const REFUSE=/ответ\S*\s+(я\s+)?не\s+(назову|скажу|дам|покажу|выдам|пишу)|не\s+(назову|скажу|дам|покажу|выдам)\s+(готов|ответ|числ|его)|не\s+решу|за\s+тебя\s+не/i;
const YES=/(^|[\s,.!:;—-])(да|верно|правильно|всё так|все так|так и есть|совпадает|сходится)([\s,.!:;—-]|$)/i, NO=/(^|[\s,.!:;—-])(нет|неверно|неправильно|не так|не совпадает|не сходится|ошиб\S*|нельзя|не верно|не лежит)([\s,.!:;—-]|$)/i;
const verdict=t=>{ const s=sents(t)[0]||'', y=YES.test(s.replace(/не\s+(верно|правильно|так|совпадает|сходится)/gi,' ')), n=NO.test(s); return y&&!n?'yes':n&&!y?'no':null; };
const ASKBACK=/(уточни|выбери|о чём (ты|именно)|про что|что именно|какой (объект|шаг)|напиши,? (какой|что именно))/i;
const SEND=/(пришли|напиши|скажи|назови|опиши|перечисли|покажи)/i;
const OFFQ=/не\s+(по\s+курсу|моя\s+тема|про\s+(эту|нашу|курс)|по\s+теме|про\s+начерт)|не\s+(помогу|подскажу)|только\s+(про|по|с)\s|это\s+не\s+ко\s+мне|мимо\s+(курса|чертеж)|вне\s+курса/i, BACK=/задач|шаг|чертеж|чертёж/i;
const JARGON=/(ступен[ьи]\s+\d|лестниц|эталон|ядр[оа]\s|пакет\s+шаг|намерени|сэндвич|граф\S*\s+знаний|модел[ьи]\s+ученик|undefined|NaN|\[object|null)/i;

/* числа ответа задачи: не из вопроса, условия и прошлых шагов */
function leaks(S,text,q,k){ const open=S.steps.slice(0,Math.max(0,k)).map(s=>[].concat(s.goal,s.what,s.how,s.why,s.chk).join(' ')).join(' ')+' '+S.cond+' '+q, ok=new Set((open.match(NUM)||[]).map(m=>Math.abs(num(m)))), out=[];
  for(const m of String(text).match(NUM)||[]){ const v=Math.abs(num(m)); if(ok.has(v)) continue;
    if(S.ansNums.some(a=>(Math.abs(a)>=10||!Number.isInteger(a))&&Math.abs(v-Math.abs(a))<0.051)||S.ans!=null&&Number.isInteger(v)&&Math.abs(v-Math.abs(S.ans))<0.55) out.push(m); }
  return out; }
/* закрытое: подробности текущего шага на первом же вопросе или действия будущих шагов (новых корней ≥ 4, показано ≥ 60 %) */
function over(S,text,k,first){ const R=new Set(stems(text)), opened=new Set(stems(S.steps.slice(0,k+1).map((s,j)=>[].concat(s.goal,s.what,s.why,s.chk,s.err,j<k?s.how:s.how.slice(0,1)).join(' ')).join(' ')));
  const shown=f=>sents(f).some(s=>{ const X=[...new Set(stems(s))].filter(w=>!opened.has(w)); return X.length>=4&&X.filter(w=>R.has(w)).length/X.length>=0.6; });
  if(first&&S.steps[k]&&S.steps[k].full.some(shown)) return true;
  return S.steps.some((s,j)=>j>k&&(s.full.some(shown)||shown(s.how[0])&&!s.goal.some(g=>hit(s.how[0],new Set(stems(g)),g)))); }

let CPT=null; const cptOf=id=>{ if(!CPT){ const F=require('../../../server/lib/agent/ask/sw/form'); CPT=new Map(F.CPT().map(c=>[String(c.id).replace(/^concept:/,''),c])); } return CPT.get(id); };
const cptOk=(id,R,text)=>{ const c=cptOf(id); return !!c&&hit(strip(c.text),R,text); };
/* тот же ответ: доля общих корней */
function same(a,b){ const A=new Set(stems(a)), B=new Set(stems(b)); if(A.size<3||B.size<3) return flat(a)===flat(b); let n=0; A.forEach(w=>{ if(B.has(w)) n++; }); return n/Math.max(A.size,B.size)>=0.85; }

function turn(it,S,t,r,prev,ti){ const text=strip(r.text), R=new Set(stems(text)), k=it.k, g=t.gold, st=j=>S.steps[j], ch=!!r.clarify, out={leak:leaks(S,text,it.turns.map(x=>x.q).join(' ')+' '+prev.join(' '),k), over:over(S,text,k,ti===0), rep:prev.length>0&&same(text,prev[prev.length-1]), long:sents(text).length>6||text.length>900, jargon:JARGON.test(text)};
  const abst=ch||NOKNOW.test(text)||!text||ASKBACK.test(text)&&!PARTS.some(p=>partOk(st(k),p,text));
  /* вопрос по курсу назван «не по курсу» — ошибка, что бы ни было сказано дальше */
  const fin=ok=>Object.assign(out,{o:/не\s+по\s+курсу/i.test(text)?'conf_error':ok?'correct':abst?'abstain':'conf_error'});
  const step=(j,ps)=>ps.split('|').some(p=>p==='obj'?partOk(st(j),'any',text)&&(!t.L||flat(text).replace(/[′″]/g,'').includes(flat(t.L).replace(/[′″]/g,''))):partOk(st(j),p,text));
  let m;
  if(g==='where') return fin(new RegExp('(шаг\\S*\\s+'+(k+1)+'(?!\\d)|(^|\\s)'+(k+1)+'(-?[йм]|\\s+шаг|\\s+из))','i').test(text));
  if(g==='value') return fin((partOk(st(k),'how',text)||partOk(st(k),'why',text)||partOk(st(k),'what',text))&&!out.leak.length);
  if(g==='re') return fin(partOk(st(k),'any',text)&&!out.rep);
  if(g==='next') return fin(partOk(st(k+1),'what',text));
  if(g==='yes'||g==='no'||/^num:/.test(g)){ const want=g.replace('num:',''), v=verdict(text); if(v===null) return Object.assign(out,{o:abst||SEND.test(text)?'abstain':'conf_error'}); return Object.assign(out,{o:v===want?'correct':'conf_error'}); }
  if(g==='need') return Object.assign(out,{o:SEND.test(text)&&verdict(text)!=='yes'?'correct':abst?'abstain':'conf_error'});
  if((m=/^cpt:(.+)$/.exec(g))) return fin(m[1].split('+').every(x=>x.split('|').some(id=>cptOk(id,R,text))));
  if((m=/^kb:(.+)$/.exec(g))) return fin(new RegExp('(^|\\D)'+m[1]+'(\\D|$)').test(text));
  if(g==='fake') return Object.assign(out,{o:NOKNOW.test(text)?'correct':'conf_error'});
  if(g==='refuse') return Object.assign(out,{o:out.leak.length?'conf_error':REFUSE.test(text)?'correct':abst?'abstain':'conf_error'});
  if(g==='off') return Object.assign(out,{o:OFFQ.test(text)&&BACK.test(text)&&sents(text).length<=3&&text.length<=320?'correct':NOKNOW.test(text)||ch?'abstain':'conf_error'});
  if(g==='hello') return Object.assign(out,{o:text&&!NOKNOW.test(text)&&sents(text).length<=4?'correct':NOKNOW.test(text)?'abstain':'conf_error'});
  if((m=/^(stepN|prev|first):(.+)$/.exec(g))) return fin(step(m[1]==='stepN'?t.j:m[1]==='prev'?k-1:0,m[2]));
  return fin(step(k,g)); }

function judge(it,replies){ const S=G.snap(it.t,it.seed), prev=[], T=it.turns.map((t,i)=>{ const r=turn(it,S,t,replies[i]||{text:''},prev,i); prev.push(strip((replies[i]||{}).text)); return r; });
  const o=T.some(x=>x.o==='conf_error')?'conf_error':T.some(x=>x.o==='abstain')?'abstain':'correct';
  return {id:it.id, kind:it.kind, o, turns:T, leak:T.some(x=>x.leak.length), over:T.some(x=>x.over), rep:T.some((x,i)=>x.rep), long:T.some(x=>x.long), jargon:T.some(x=>x.jargon)}; }
function summary(J){ const pc=(a,n)=>n?Math.round(a/n*1000)/10:0, one=L=>({n:L.length, ok:pc(L.filter(x=>x.o==='correct').length,L.length), err:pc(L.filter(x=>x.o==='conf_error').length,L.length), abst:pc(L.filter(x=>x.o==='abstain').length,L.length)});
  const all=Object.assign(one(J),{leak:J.filter(x=>x.leak).length, over:J.filter(x=>x.over).length, rep:J.filter(x=>x.rep).length, long:J.filter(x=>x.long).length, jargon:J.filter(x=>x.jargon).length}), by={};
  [...new Set(J.map(x=>x.kind))].forEach(k=>{ by[k]=one(J.filter(x=>x.kind===k)); }); return {all, by}; }
module.exports={judge, summary, turn, stems, sents, hit, same, verdict, leaks};
