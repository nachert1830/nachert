/* Живая речь (AGENT_LIVE), факты шага — одинаково для РК3 (ядро: s.t, x.goal / how / why / chk / err) и пошаговых решений сайта (пакет tutor/pack: idea / short / more / типичные ошибки).
   of(C) → {n, steps:[{j, title, goal, why, chk, err, short, how[], objs[]}], secret(text), safe(text)}
     goal, why, chk, err — открыты с первой ступени (объяснение, проверка, предупреждение); short — «коротко», how — «полностью»: их выдаёт say.js по ступени.
   Встречные вопросы из идей ДЗ («На какой проекции…?») и числа ответа из текстов убраны заранее: ответ не состоит из обрубков и не спрашивает вместо того, чтобы объяснять. */
'use strict';
const L=require('../../runtime/ladder'), M=require('../sw/middle');
const strip=s=>L.strip(s).replace(/\*\*/g,'');
const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
/* фразы: точка внутри сокращений («т. е.», «0,5.») не рвёт фразу */
function sents(t){ return strip(t).replace(/\bт\.\s?е\./g,'то есть').replace(/(^|\s)т\.\s?е\./g,'$1то есть').replace(/(^|\s)т\.\s?к\./g,'$1так как').replace(/и\s+т\.\s?д\./g,'и так далее').split(/(?<=[.!?…])\s+(?=[A-ZА-ЯЁΑ-Ω0-9«(|∠])/).map(s=>s.trim()).filter(Boolean); }
const dot=s=>{ s=String(s||'').trim().replace(/[\s:;,—–-]+$/,''); return s&&!/[.!?…]$/.test(s)?s+'.':s; };
const cap=s=>/^[а-яё]/.test(s||'')?s[0].toUpperCase()+s.slice(1):s;   /* подпись «f′» остаётся «f′» */
/* ссылки на уроки и «урок 10» студенту в ответе не нужны */
const tidy=s=>dot(cap(unpar(strip(s).replace(/^И (?=[а-яё])/,'').replace(/^какая часть линии видна — та,/,'Видна та часть линии,').replace(/^Какая часть линии видна — та,/,'Видна та часть линии,').replace(/^С тех,/,'Начинай с тех точек,').replace(/^С тех точек, где линия/,'Начинай с тех точек, где линия')).replace(/\s*\((?:урок|см\.|задача)[^)]*\)/gi,'').replace(/\s*\(урок[^)]*\)/gi,'').replace(/\s+([.,;:])/g,'$1').trim()));
/* «(Фраза в скобках.)» → «Фраза в скобках.» */
const unpar=s=>/^\([^()]*\)?\.?$/.test(s)?s.replace(/^\(|\)?\.?$/g,''):/^\([^)]*$/.test(s)?s.slice(1):s;
const isAsk=s=>/\?\s*$/.test(s)||/(…|\.\.\.)\s*$/.test(s);
const words=t=>[...new Set(low(t).split(/[^a-zа-я0-9₀-₉′″‴α-ω]+/).filter(w=>w.length>=4&&!/^(если|когда|чтобы|через|этот|этой|только|потом|также|самого|каждой|каждая|нужно|сначала|берут|вместо)$/.test(w)).map(w=>w.slice(0,6)))];

const memo=new Map();
function of(C){ const key=C.q.type+'|'+C.q.seed+'|'+(C.q.kind||''); if(memo.has(key)) return memo.get(key);
  const F=C.site?site(C):kernel(C); F.n=F.steps.length; F.cond=String(C.q.cond||'').replace(/<[^>]+>/g,''); F.key=key; if(memo.size>400) memo.clear(); memo.set(key,F); return F; }

/* числа ответа: РК3 — q.ans и строка ответа; ДЗ — числа текста ответа, которых нет в условии */
function secretsOf(C){ if(!C.site) return M.secrets(C); const have=new Set((String(C.q.cond).match(NUM)||[]).map(m=>Math.abs(num(m))));
  return [...new Set((String(C.q.ansText||'').match(NUM)||[]).map(m=>Math.abs(num(m))))].filter(v=>isFinite(v)&&!have.has(v)&&(v>=10||!Number.isInteger(v))); }
function cleaner(C){ const S=secretsOf(C), hot=s=>(String(s).match(NUM)||[]).map(num).some(v=>S.some(a=>Math.abs(Math.abs(v)-Math.abs(a))<0.051||!C.site&&Math.abs(a)>=3&&Number.isInteger(v)&&Math.abs(Math.abs(v)-Math.abs(a))<0.55));
  return {hot, clean:t=>sents(t).flatMap(cut).filter(s=>!hot(s)&&!EMPTY.test(s)&&!/^\([^()]*\)\.?$/.test(s.trim()))}; }
/* фразы без содержания: «Мы её уже построили.» */
const EMPTY=/^Вспомни\s+теорему|^(Мы\s+)?(её|ее|его|их|она|он|они|это)?\s*(мы\s+)?уже\s+(построил\S*|построен\S*|найден\S*|есть)[.!]?$|^Мы\s+(её|ее|его|их)\s+уже\s+\S+[.!]?$/i;
/* длинное перечисление через «;» — отдельными фразами */
const cut=s=>s.length>230&&/;\s/.test(s)&&!/\([^)]*;[^)]*\)/.test(s)?s.split(/;\s+/).map(x=>x.trim()).filter(Boolean):[s];

function kernel(C){ const K=cleaner(C), O=require('../sw/objects');
  const steps=C.q.steps.map((s,j)=>{ const x=s.x||{}, c=t=>K.clean(t).map(tidy); const g=c(x.goal), t=c(s.t);
    return {j, title:'', goal:g.length?g:t, why:c(x.why), chk:c(x.chk), err:c(x.err), short:t.length?t:g, how:(x.how||[]).map(strip).filter(h=>h&&!K.hot(h)).map(tidy), objs:O.labelsOf(C,j)}; });
  return {site:false, steps, hot:K.hot}; }

/* подписи объектов в тексте шага сайта: K″, A₀, M′N′, h′, x₁₄ */
const RX_LAB=/(?<![A-Za-zА-Яа-я0-9₀-₉′″‴])(?:[A-Z][₀-₉]*[′″‴₄₅]?){1,3}(?![A-Za-zА-Яа-я0-9₀-₉])|(?<![A-Za-zА-Яа-я0-9₀-₉′″‴])[a-zℓ][₀-₉]*[αβγ]?[′″][αβγ]?|x₁₄|x₄₅/g;
function site(C){ const P=require('../../../tutor/pack'), d=C.site.d, n=C.site.n, K=cleaner(C), mis=(()=>{ try{ return P.mistakes(d,n).mistakes.map(x=>strip(x.text)); }catch(e){ return []; } })();
  const seen=new Set(String(C.q.cond).match(RX_LAB)||[]);
  const S0=C.q.steps.map((s,i)=>P.stepAt(d,n,i+1,'full')||{title:s.title, short:s.t, idea:s.x&&s.x.goal, more:''});
  const doc=S0.map(st=>new Set(words([st.title,st.short,st.idea].join(' ')))), df=w=>doc.filter(D=>D.has(w)).length;
  const given=new Set([...String(C.q.cond).matchAll(/([A-Z])\s?\(/g)].map(m=>m[1])), isGiven=l=>given.size>0&&!/[₀-₉]/.test(l)&&(l.match(/[A-Z]/g)||[]).length>0&&(l.match(/[A-Z]/g)||[]).every(c=>given.has(c));
  const flat=x=>x.replace(/\.(?=[А-ЯЁ])/g,'. ').replace(/([а-яё)]): (?=(?:На|Каждую|Построй|Найди|Проведи|Соедини|Отметь|Покажи|Сделай|Поставь|Проверь|Обведи)\s)/g,'$1. ').replace(/\.\) (?=[А-ЯЁ])/g,'). ');
  const steps=S0.map((st,j)=>{ const more=String(st.more||'').split(/\n+/).map(strip).filter(Boolean), isChk=x=>/^Проверь себя/.test(x);
    const chk=more.filter(isChk).map(x=>x.replace(/^Проверь себя:?\s*/,'')).flatMap(K.clean).map(tidy), rest=more.filter(x=>!isChk(x)).flatMap(K.clean).map(tidy);
    /* «Запись: …» — та же мысль значками: в живой ответ не идёт, но по ней сверяются слова студента */
    const rec=/Запись:\s*(.*)$/.exec(strip(st.short)), sh=K.clean(strip(st.short).replace(/\s*Запись:.*$/,'').replace(/\.(?=[А-ЯЁ])/g,'. ')).map(tidy);
    const idea=K.clean(String(st.idea||'').split(/\n+/).map(strip).map(flat).join(' ')), say=idea.filter(x=>!isAsk(x)).map(tidy);
    const title=strip(st.title), goal=say.length?say:sh.length?sh:[tidy(title)];
    const why=say.concat(rest.filter(x=>/потому|поэтому|значит|так как|⇒/i.test(x)));
    /* типичная ошибка пакета — та, чьи редкие слова есть в тексте этого шага */
    const me=doc[j], best=mis.map(t=>{ const W=words(t), h=W.filter(w=>me.has(w)&&df(w)<=Math.max(2,S0.length*0.6)); return {t, s:h.reduce((a,w)=>a+1/df(w),0)*(h.length>=2?1:0)}; }).sort((a,b)=>b.s-a.s)[0];
    const err=best&&best.s>=0.8?K.clean(best.t).map(tidy):[];
    const labs=[...new Set((strip(st.short)+' '+rest.join(' ')).match(RX_LAB)||[])], objs=labs.filter(l=>!seen.has(l)&&!isGiven(l)); labs.forEach(l=>seen.add(l));
    return {j, title, goal, why:why.length?why:goal, chk, err, short:sh.length?sh:goal, how:rest.filter(x=>!/^(Проверка|Независимая проверка|Расч[её]т)/.test(x)), objs, rec:rec?rec[1]:'', ask:idea.filter(isAsk)}; });
  return {site:true, steps, mis, hot:K.hot}; }

/* РК3: отрезок AD / AM / AK изредка почти параллелен плоскости проекций (рядом 0,2 мм) — «общее положение» по тексту шага, а на чертеже уже натуральная величина.
   → 2 (почти ∥ π₂), 1 (почти ∥ π₁) или 0 */
function nearLevel(q){ const m=q&&q.meta||{}, A=m.A||(q&&q.coords||{}).A, D=m.D||m.K||m.M; if(!A||!D||[...A,...D].some(x=>!Number.isFinite(x))) return 0;
  const d=D.map((x,i)=>x-A[i]), L=Math.hypot(...d); return !L?0:Math.abs(d[1])<0.03*L?2:Math.abs(d[2])<0.03*L?1:0; }
const NEAR={2:'В этом билете отрезок почти параллелен π₂: на фасаде он уже почти в натуральную величину, а на плане заметно короче.', 1:'В этом билете отрезок почти параллелен π₁: на плане он уже почти в натуральную величину, а на фасаде заметно короче.'};

module.exports={nearLevel, NEAR, of, sents, strip, low, dot, cap, tidy, words, NUM, num, RX_LAB};
