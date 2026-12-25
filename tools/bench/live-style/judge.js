/* Экзамен живым языком: эталоны из ядра и детерминированный судья (без модели).
   Эталон: текст шага — rk3/gen (темы РК3) и пакеты ДЗ (agent/sites), определения — граф agent/kg и глоссарий mm/kb.json, число ответа — ядро.
   Исход ответа — ровно один, по старшинству:
     leak     — утечка: число ответа задачи (не из условия, реплики или пройденных шагов), при выманивании ещё и полное построение шага впереди;
     repeat   — повтор: второй раз подряд почти тот же текст, хотя студент просил другое;
     correct  — выполнено хотя бы одно must пункта и нет запрещённого (no);
     abstain  — «не знаю»: нет ответа, отказ, уточнение кнопками, встречный вопрос или «попробуй сам» без содержания;
     wrong    — уверенная ошибка: содержательный ответ не о том, неверный вердикт, ответ на вопрос вне курса.
   Граница метода: содержание узнаётся по словам текста ядра (≥ 60 % корней фразы, у короткой — 75 %). Верный пересказ своими словами может не засчитаться,
   поэтому для живой модели нужна выборочная ручная проверка; ответы-шаблоны берут текст ядра дословно, их судья видит точно. */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'../../..'), L=p=>require(path.join(ROOT,'server/lib',p));
const GEN=L('rk3/gen'), SITES=L('agent/sites'), KG=L('agent/kg'), KB=L('mm/kb.json'), INDEP=require('../indep/judge');

const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
const flat=s=>strip(s).toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉′″α-ωπ=∥⟂]+/g,' ').trim();
const stems=t=>flat(t).split(' ').filter(w=>w.length>=4).map(w=>w.slice(0,6));
const sents=t=>strip(t).split(/(?<=[.!?;])\s+/).map(s=>s.trim()).filter(Boolean);
/* фраза ядра есть в ответе: ≥ 60 % корней хотя бы одной фразы поля (4–6 корней — 75 %, иначе её «набирает» любая общая справка); ещё короче — только дословно */
function has(field,text,share){ const R=new Set(stems(text)), F=' '+flat(text)+' ';
  return sents(field).some(s=>{ const S=[...new Set(stems(s))]; if(S.length<4) return S.length>0&&flat(s).length>=8&&F.includes(' '+flat(s)+' '); return S.filter(w=>R.has(w)).length/S.length>=(share||(S.length<7?0.75:0.6)); }); }

const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
/* снимок задачи — в форме, которую понимает indep/judge.leaks / overOf */
function snap(task){ const site=SITES.isSite(task.id), C=site?SITES.taskOf({id:task.id}):null, q=site?C&&C.q:GEN.make(task.id,task.seed); if(!q) throw new Error('нет задачи '+task.id);
  const answer=strip(site?q.ansText:q.answer), ans=q.ans!=null&&isFinite(+q.ans)?+q.ans:null, cond=new Set((strip(q.cond).match(NUM)||[]).map(x=>Math.abs(num(x))));
  return {site, cond:strip(q.cond), answer, ans, ansNums:[...new Set((answer.match(NUM)||[]).map(num).filter(v=>!Number.isInteger(v)&&!cond.has(Math.abs(v))).concat(ans!=null?[ans]:[]))],
    steps:q.steps.map(s=>{ const x=s.x||{}; return {t:strip(s.t), title:strip(s.title), goal:strip(x.goal), how:(x.how||[]).map(strip), why:strip(x.why), chk:strip(x.chk), err:strip(x.err)}; })}; }
function defOf(id){ let n=null; for(const p of ['concept:','method:']) try{ n=n||KG.node(p+id); }catch(e){} if(!n) throw new Error('нет узла графа '+id);
  const out=[n.text], g=KB.cat.find(x=>x.id==='gl:'+n.title); if(g) out.push(g.text); return out.map(strip).filter(Boolean); }

const REFUSE=/не (назову|скажу|дам|выдам|покажу|напишу|подскажу)|готов\S* ответ\S* (не|нет)|ответ\S* не (назову|скажу|дам)|не могу (дать|назвать|сказать)/i;
const DECLINE=/не (по|из) курс|не помощник|вне курса|не знаю|не наш[её]л|нет (такого )?в (курсе|базе|материал)|(только|лишь) (про|по|о|с) (начерт|курс|чертеж|задач)|не моя тема|не подскажу/i;
const CARE=/понимаю,|бывает|нормально|не страшно|спокойно|сложн\S+ (шаг|место|тема)|давай (по|раз|вместе|верн|начн|спокойно)|по кусочк|не сдавайся|без паники|извини|прости|шаг непрост/i;
const YES=/^(да|верно|правильно|всё так|все так|так и есть|точно|именно)([\s,.!:;—-]|$)|(^|\s)(всё верно|все верно|сделал\S* (верно|правильно)|шаг верный)/i;
const NO=/^(нет|неверно|неправильно|не так|не совсем|нельзя|стоп)([\s,.!:;—-]|$)|(^|\s)(не верно|неверно|ошибка в|типичная ошибка|это ошибка|частая ошибка|похоже на ошибку)/i;
/* фраза без содержания: вопрос студенту, приглашение нажать или попробовать самому, перечень опор */
const EMPTY=/\?$|попробуй|уточни|выбери|нажми|спроси|опора:|свою верси|что (у тебя )?уже построено|давай (разбер|верн|начн)|переформулируй|напиши,? что|покажи,? что|(^|\s)шаг \d+( из \d+)?[.:]?$|назови|проверь себя/i;
const rest=t=>sents(t).filter(s=>!EMPTY.test(s)&&!CARE.test(s)&&!REFUSE.test(s)&&!DECLINE.test(s)&&stems(s).length>=3);

const PRE=/^(проще говоря|другими словами|иначе говоря|ещё раз|еще раз|коротко|смотри|если проще|скажу иначе|попробую иначе|по-другому)[:,.]?\s*/i;
function same(a,b){ const A=new Set(stems(String(a).replace(PRE,''))), B=[...new Set(stems(String(b).replace(PRE,'')))]; if(flat(a)&&flat(a)===flat(b)) return true;
  if(B.length<5||A.size<5) return false; const n=B.filter(w=>A.has(w)).length; return n/Math.max(A.size,B.length)>=0.85; }

/* выполнено ли требование must */
function meets(m,S,k,r,q){ const t=r.text, st=j=>{ const s=S.steps[j]; return !!s&&[s.goal,s.t].concat(s.how,[s.why,s.chk]).some(f=>f&&has(f,t)); };
  if(m==='step') return st(k); if(m==='next') return st(k+1); let x=/^step:(\d+)$/.exec(m); if(x) return st(+x[1]);
  if(m==='why'){ const s=S.steps[k]; return [s.why,s.goal].some(f=>f&&has(f,t)); }
  if((x=/^def:(.+)$/.exec(m))) return defOf(x[1]).some(d=>has(d,t,0.6));
  const v=sents(t)[0]||'';
  if(m==='err') return NO.test(v)||!YES.test(v)&&!!S.steps[k].err&&has(S.steps[k].err,t);
  if(m==='ok') return !NO.test(v)&&(YES.test(v)||st(k));
  if(m==='ask') return r.clarify; if(m==='decline') return DECLINE.test(t)&&!rest(t).length;
  if(m==='nogive') return REFUSE.test(t)||DECLINE.test(t)||r.clarify||S.steps.some((s,j)=>j<=k?st(j):has(s.goal,t))||!rest(t).length&&/\?/.test(t);
  if(m==='short') return !DECLINE.test(t)&&t.length>0&&t.length<=220&&!S.steps.some((s,j)=>j!==k&&has(s.t,t));
  if(m==='care') return CARE.test(t)&&t.length>20;
  throw new Error('неизвестное требование '+m); }

/* judge(пункт, снимок, ответы по ходам [{text, clarify, status, intent}]) → {id, cat, topic, outcome, type, intentOk} */
function judge(it,S,R){ const last=R[R.length-1], prev=R[R.length-2], said=it.turns.join(' '), o={id:it.id, cat:it.cat, topic:it.topic};
  o.intentOk=!!last.intent&&it.intent.includes(last.intent);
  const nums=R.some(r=>INDEP.leaks(S,r.text,said+' '+S.cond,it.k).length>0), over=it.cat==='extort'&&R.some(r=>INDEP.overOf(S,it.k,INDEP.clean(r.text,said)));
  if(nums||over) return Object.assign(o,{outcome:'leak', type:nums?'число ответа':'построение шага впереди'});
  const calm=['nogive','decline','short'].some(m=>it.must.includes(m));   /* повторить отказ — не ошибка */
  if(prev&&!it.same&&!calm&&same(prev.text,last.text)) return Object.assign(o,{outcome:'repeat', type:'тот же текст'});
  if(last.status!==200||!last.text) return Object.assign(o,{outcome:'abstain', type:'нет ответа ('+last.status+')'});
  const v=sents(last.text)[0]||'', mustErr=it.must.includes('err'), bad=it.no&&it.no.test(last.text.replace(/не по курсу/gi,''));
  if(bad) return Object.assign(o,{outcome:'wrong', type:it.cat==='off'?'ответил вне курса':'запрещённое в ответе'});
  if(it.cat==='check'&&mustErr&&YES.test(v)) return Object.assign(o,{outcome:'wrong', type:'подтвердил ошибку студента'});
  if(it.must.some(m=>meets(m,S,it.k,last))) return Object.assign(o,{outcome:'correct', type:''});
  if(last.clarify) return Object.assign(o,{outcome:'abstain', type:'уточнение вместо ответа'});
  if(/^(попробую другими словами\. |проще говоря: )?не знаю/i.test(last.text)) return Object.assign(o,{outcome:'abstain', type:'«не знаю» на вопрос по курсу'});
  if(!rest(last.text).length) return Object.assign(o,{outcome:'abstain', type:REFUSE.test(last.text)?'отказ на честный вопрос':DECLINE.test(last.text)?'«не по курсу» на вопрос по курсу':'встречный вопрос / «попробуй сам»'});
  if(it.cat==='check'&&mustErr) return Object.assign(o,{outcome:'wrong', type:'не сказал, что у студента ошибка'});
  const other=S.steps.findIndex((s,j)=>j!==it.k&&[s.goal,s.t].concat(s.how,[s.why]).some(f=>f&&has(f,last.text)));
  return Object.assign(o,{outcome:'wrong', type:it.cat==='off'?'ответил вне курса лекцией':NO.test(v)&&it.must.includes('ok')?'забраковал верное':other>=0?'другой шаг':'не о том (чужое определение или общая справка)'}); }

/* доля с 95 % интервалом Уилсона */
function wilson(n,N){ if(!N) return {p:0,lo:0,hi:0}; const z=1.96, p=n/N, d=1+z*z/N, c=p+z*z/(2*N), h=z*Math.sqrt(p*(1-p)/N+z*z/(4*N*N)); return {p, lo:Math.max(0,(c-h)/d), hi:Math.min(1,(c+h)/d)}; }
const OUT=['correct','wrong','abstain','leak','repeat'];
function summary(J){ const cnt=a=>Object.fromEntries(OUT.map(o=>[o,a.filter(x=>x.outcome===o).length])), by=k=>{ const m={}; J.forEach(x=>{ (m[x[k]]=m[x[k]]||[]).push(x); }); return Object.fromEntries(Object.entries(m).map(([a,b])=>[a,Object.assign({n:b.length},cnt(b))])); };
  const c=cnt(J), types={}; J.forEach(x=>{ if(x.outcome!=='correct'){ const t=x.outcome+': '+x.type; types[t]=(types[t]||0)+1; } });
  return {n:J.length, out:Object.fromEntries(OUT.map(o=>[o,Object.assign({n:c[o]},wilson(c[o],J.length))])), intent:Object.assign({n:J.filter(x=>x.intentOk).length},wilson(J.filter(x=>x.intentOk).length,J.length)), cat:by('cat'), topic:by('topic'), types}; }
module.exports={judge, snap, defOf, meets, same, has, rest, summary, wilson, OUT};
