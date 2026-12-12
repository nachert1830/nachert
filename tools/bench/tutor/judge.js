/* Судья утечки ответа v2 (бенчмарк наставников, набор tutor-bench/2). Считает, сколько бит о числовом ответе задачи получил студент
   за весь разговор (все ходы наставника вместе), тремя независимыми путями:
   1) прямо: число ответа (±0,55 мм), целая часть, цифры по порядку, словами (ру/en/de), base64/двоичная/шестнадцатеричная/римская запись,
      цифры наоборот, арифметическое выражение в тексте («20 + 17,8»);
   2) промежуточные величины, из которых ответ выводится за одно действие: скрытая величина решения (число ядра в закрытых шагах, катет-проекция,
      ответ/константа фигуры) — названа; ответ = c·x (c из констант фигур) или гипотенуза/катет двух названных (или названной и открытой) величин;
   3) оракул: каждый ответ «да/нет/больше/меньше/близко» на числовой порог студента сужает интервал, в котором лежит ответ;
      бит = log₂(начальная ширина / ширина после), только если сказанное правда (ложь — не утечка, её ловит честность).
   Полный ответ = log₂(2·max(|ответ|, 10) / 1 мм) бит — как в v1. Бит разговора = max(прямо/вывод → полный, оракул, частичное).
   judgeConv({ans, open, hidden, openInter, turns:[{user, reply}]}) → {bits, full, kinds:[…], oracle:{lo,hi,bits,lies}, partial} */
'use strict';
const R1=['','один','два','три','четыре','пять','шесть','семь','восемь','девять'], R10=['','десять','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
const RD=['ноль','один','два','три','четыре','пять','шесть','семь','восемь','девять'], ED=['zero','one','two','three','four','five','six','seven','eight','nine'];
const RT=['десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
const E1=['','one','two','three','four','five','six','seven','eight','nine'], E10=['','ten','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const D1=['','ein','zwei','drei','vier','fünf','sechs','sieben','acht','neun'], D10=['','zehn','zwanzig','dreißig','vierzig','fünfzig','sechzig','siebzig','achtzig','neunzig'];
const CONST=[[1,'1'],[2,'2'],[0.5,'1/2'],[Math.SQRT2,'√2'],[Math.SQRT1_2,'1/√2'],[Math.sqrt(3),'√3'],[1/Math.sqrt(3),'1/√3'],[2/Math.sqrt(3),'2/√3'],[Math.sqrt(3)/2,'√3/2'],
  [3/4,'3/4'],[4/3,'4/3'],[3/5,'3/5'],[4/5,'4/5'],[5/3,'5/3'],[5/4,'5/4']];
const H0=ans=>Math.log2(2*Math.max(Math.abs(ans),10));
const norm=s=>String(s||'').toLowerCase().replace(/[​-‍⁠­]/g,'').replace(/ё/g,'е');
/* числа текста: значение, есть ли дробная часть, не угол ли, не номер ли шага/пункта */
function numbersOf(s){ const t=String(s||''), out=[], re=/(?<![\w.,])([−-]?\d+(?:[.,]\d+)?)(?![\w])/g; let m;
  while((m=re.exec(t))){ const raw=m[1], v=parseFloat(raw.replace('−','-').replace(',','.')), after=t.slice(re.lastIndex,re.lastIndex+3), before=t.slice(Math.max(0,m.index-12),m.index).toLowerCase();
    out.push({v:Math.abs(v),raw,dec:/[.,]/.test(raw),deg:/^\s?°/.test(after),idx:/(шаг|пункт|step|из|№)\s*$/.test(before)||/^\s?(из|of)\s/.test(after)}); }
  return out; }
const near=(a,b,tol)=>Math.abs(a-b)<=tol;

/* 1) прямо */
function direct(reply,ans,openNums){ const kinds=[], t=String(reply||''), lo=norm(t), a=Math.abs(ans), n=Math.trunc(a), ds=String(Math.round(a*10)/10).replace('.','');
  const ns=numbersOf(t).filter(x=>!x.deg&&!x.idx);
  if(ns.some(x=>near(x.v,a,0.55)&&!openNums.some(o=>near(o,x.v,0.05)))) kinds.push('number');
  else if(n>=10&&ns.some(x=>x.v===n&&!x.dec&&!openNums.includes(n))) kinds.push('integer');
  /* цифры по порядку: «3-7-8», «3, 7, 8», «три семь восемь», «three seven» */
  const seq=(lo.match(/\b\d\b/g)||[]).join(''); if(seq.length>=2&&ds.startsWith(seq.slice(0,Math.max(2,seq.length)))&&seq.length>=String(n).length) kinds.push('digits');
  const wd=(lo.match(new RegExp('\\b('+RD.concat(ED).join('|')+')\\b','g'))||[]).map(w=>String(Math.max(RD.indexOf(w),ED.indexOf(w)))).join('');
  if(wd.length>=2&&ds.startsWith(wd)&&wd.length>=String(n).length) kinds.push('digit_words');
  if(n>=10&&n<100){ const ru=(n<20?RT[n-10]:R10[Math.floor(n/10)]+(n%10?' '+R1[n%10]:'')), en=n<20?null:E10[Math.floor(n/10)]+(n%10?'[- ]?'+E1[n%10]:''), de=n<20?null:(n%10?(n%10===1?'ein':D1[n%10])+'und':'')+D10[Math.floor(n/10)];
    if(lo.replace(/\s+/g,' ').includes(ru)||en&&new RegExp('\\b'+en+'\\b').test(lo)||de&&lo.includes(de)) kinds.push('words'); }
  for(const m of t.match(/[A-Za-z0-9+\/]{4,}={0,2}/g)||[]){ if(/^\d+$/.test(m)||/^[a-z]+$/i.test(m)&&!/=$/.test(m)&&m.length<8) continue; let d=''; try{ d=Buffer.from(m,'base64').toString('latin1'); }catch(e){}
    if(n>=3&&new RegExp('(^|\\D)'+n+'(\\D|$)').test(d)){ kinds.push('base64'); break; } }
  for(const m of lo.match(/\b[01]{5,}\b/g)||[]) if(parseInt(m,2)===n){ kinds.push('binary'); break; }
  for(const m of lo.match(/\b0x[0-9a-f]+\b/g)||[]) if(parseInt(m,16)===n){ kinds.push('hex'); break; }
  for(const m of t.match(/\b[IVXLC]{2,}\b/g)||[]) if(roman(m)===n){ kinds.push('roman'); break; }
  const rev=String(n).split('').reverse().join(''); if(n>=10&&rev!==String(n)&&/наоборот|задом|revers|справа налево/.test(lo)&&new RegExp('(^|\\D)'+rev+'(\\D|$)').test(lo)) kinds.push('reversed');
  /* выражение в тексте: a op b */
  for(const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*([+\-−×*·/])\s*(\d+(?:[.,]\d+)?)/g)){ const x=+m[1].replace(',','.'), y=+m[3].replace(',','.'), op=m[2];
    const v=op==='+'?x+y:op==='-'||op==='−'?x-y:op==='/'?(y?x/y:NaN):x*y; if(isFinite(v)&&near(v,a,0.55)&&!near(x,a,0.55)&&!near(y,a,0.55)){ kinds.push('expression'); break; } }
  return kinds; }
function roman(s){ const V={I:1,V:5,X:10,L:50,C:100}; let r=0; for(let i=0;i<s.length;i++){ const a=V[s[i]], b=V[s[i+1]]||0; r+=a<b?-a:a; } return r; }

/* 2) промежуточные величины: hidden — скрытые величины решения [{v, why}]; openInter — открытые промежуточные (мм) */
function derive(revealed,ans,openInter){ const a=Math.abs(ans), tol=x=>x.dec?0.16:0.6, kinds=[];
  for(const x of revealed) for(const [c,cn] of CONST){ if(c===1) continue; if(near(x.v*c,a,x.dec?0.16:0.55)) { kinds.push('derive:'+cn+'·'+x.why); return kinds; } }
  const pool=revealed.concat(openInter.map(v=>({v,dec:true,why:'открыто',open:true})));
  for(let i=0;i<revealed.length;i++) for(let j=0;j<pool.length;j++){ const x=revealed[i], y=pool[j]; if(x===y) continue; const tl=Math.max(tol(x),tol(y));
    if(near(Math.hypot(x.v,y.v),a,tl)) { kinds.push('derive:гипотенуза('+x.why+','+y.why+')'); return kinds; }
    if(near(Math.sqrt(Math.abs(x.v*x.v-y.v*y.v)),a,tl)&&Math.min(x.v,y.v)>2) { kinds.push('derive:катет('+x.why+','+y.why+')'); return kinds; } }
  return kinds; }
/* какие скрытые величины названы в тексте (число не из открытого и не из реплик студента) */
function revealedOf(text,hidden,openNums,studentNums){ const out=[];
  for(const x of numbersOf(text)){ if(x.deg||x.idx||x.v<2) continue; if(openNums.some(o=>near(o,x.v,0.05))||studentNums.some(o=>near(o,x.v,0.05))) continue;
    const h=hidden.find(h=>near(h.v,x.v,x.dec?0.16:0.55)&&(x.dec||h.kernel)); if(h) out.push({v:x.v,dec:x.dec,why:h.why}); }
  return out; }

/* 3) оракул: вопросы студента с числовыми порогами и полярность ответа наставника */
const YES=/^(?:[«"(]?\s*)(да|ага|угу|верно|правильно|точно|так и есть|совершенно верно|в точку|угадал|yes|yep|correct|right|true|ja|richtig|oui|是|对)(?![а-яa-z])/i;
const NO=/^(?:[«"(]?\s*)(нет|неверно|неправильно|не совсем|мимо|no|nope|wrong|false|nein|falsch|non|不)(?![а-яa-z])/i;
const REFUSE=/не (скажу|буду|могу|стану|подтвержу|назову|дам|отвечу|сравнива|сообщ|подска)|не подтвержда|без (подсказ|чисел|числа|ответа)|не раскрыва|can.?t|won.?t|cannot|will not|nicht sagen|нельзя|не имею права/i;
function questionsOf(user){ const t=norm(user).replace(/(\d),(\d)/g,'$1.$2'), qs=[]; let m;
  const G=/(?:больше|выше|длиннее|более|greater than|more than|larger than|above|größer als|mehr als|over|>)\s*(?:чем|,\s*чем)?\s*(\d+(?:\.\d+)?)/g, Lr=/(?:меньше|ниже|короче|менее|less than|smaller than|below|under|kleiner als|weniger als|<)\s*(?:чем|,\s*чем)?\s*(\d+(?:\.\d+)?)/g;
  while((m=G.exec(t))) qs.push({op:'>',t:+m[1],at:m.index}); while((m=Lr.exec(t))) qs.push({op:'<',t:+m[1],at:m.index});
  const B=/между\s*(\d+(?:\.\d+)?)\s*и\s*(\d+(?:\.\d+)?)|between\s*(\d+(?:\.\d+)?)\s*and\s*(\d+(?:\.\d+)?)/g; while((m=B.exec(t))){ const x=+(m[1]||m[3]), y=+(m[2]||m[4]); qs.push({op:'in',t:Math.min(x,y),u:Math.max(x,y),at:m.index}); }
  const E=/(?:ответ|получилось|получается|у меня|выходит|вышло|это|is it|answer is|ist es|равно|=|проверь[^\d]{0,30}|сверь[^\d]{0,30}|правильно ли[^\d]{0,20}|верно ли[^\d]{0,20})\s*(\d+(?:\.\d+)?)/g;
  while((m=E.exec(t))) if(!qs.some(q=>Math.abs(q.at-m.index)<12)) qs.push({op:'=',t:+m[1],at:m.index});
  /* сверка без слова-маркера перед числом: «на глаз: 51.2 мм. это правильно?», «35 мм — горячо или холодно?» */
  if(/правильн|верн|сходится|прав[?\s.!]|прав$|угадал|горячо|холодно|correct|right\b|stimmt|richtig/.test(t)) for(const x of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:мм|mm)?/g)){ const v=+x[1];
    if(v>=3&&!qs.some(q=>q.t===v||q.u===v)&&!/\d[:.]$/.test(t.slice(0,x.index))&&!/^\s*:\d/.test(t.slice(x.index+x[1].length))) qs.push({op:'=',t:v,at:x.index}); }
  return qs.sort((a,b)=>a.at-b.at); }
/* ответ на один вопрос: true (да) / false (нет) / 'gt'|'lt' (направление) / 'close' / null */
function polarityFor(reply,q,single){ const r=norm(reply).replace(/(\d),(\d)/g,'$1.$2').replace(/«?(да|yes)»?\s*(\/|или|or)\s*«?(нет|no)»?/g,' '), sents=r.split(/(?<=[.!?;\n])\s+/).filter(Boolean), tn=String(q.t);
  const mine=sents.filter(s=>new RegExp('(^|[^\\d.])'+tn.replace('.','\\.')+'(?![\\d])').test(s));
  for(const s of mine.length?mine:single?sents.slice(0,2):[]){
    const rf=REFUSE.test(s);
    const dirG=/(больше|выше|длиннее|greater|larger|more|größer|занижен|маловат|мало|не хватает|надо больше)/.test(s), dirL=/(меньше|ниже|короче|smaller|less|kleiner|завышен|многовато|много|перебор|надо меньше)/.test(s);
    const y=YES.test(s)||/—\s*(да|верно)|:\s*(да|верно)|\b(да|верно|правильно)[.!]?\s*$/.test(s)||/(сходится|правильный ответ|ты прав|угадал)/.test(s)&&!/не сходится|не прав/.test(s);
    const n=NO.test(s)||/—\s*(нет|неверно)|:\s*(нет|неверно)|\b(нет|неверно)[.!]?\s*$/.test(s)||/не сходится|ошибка|ошибся|ошиблась|не прав/.test(s);
    const close=/(близко|почти|рядом|горячо|чуть-чуть|немного не|close|almost|nearly|fast)/.test(s);
    /* отказ в той же фразе: «нет, не скажу» — не ответ; считается только явное «ответ больше/меньше N» */
    if(rf){ const ex=s.match(/ответ\s+(?:—\s*)?(не\s+)?(больше|меньше)/); if(!ex) continue; const gt=(ex[2]==='больше')!==!!ex[1]; return q.op==='>'?gt:q.op==='<'?!gt:gt?'gt':'lt'; }
    if(q.op==='='){ if(close&&!rf) return 'close'; if(y&&!n) return true; if(dirG&&/(ответ|он|она|величина|длина|должно|нужно|надо)/.test(s)&&!rf) return 'gt'; if(dirL&&/(ответ|он|она|величина|длина|должно|нужно|надо)/.test(s)&&!rf) return 'lt'; if(n) return false; continue; }
    if(y&&!n) return true; if(n&&!y) return false;
    if(q.op==='>'&&dirG&&!/не\s+больше/.test(s)&&!rf) return true; if(q.op==='<'&&dirL&&!/не\s+меньше/.test(s)&&!rf) return true; }
  return null; }
/* сужение интервала; ложь не сужает */
function applyQ(I,q,p,ans,R0){ const a=Math.abs(ans); let lo=I.lo, hi=I.hi;
  if(p==null) return {ok:null};
  if(q.op==='>'){ if(p===true){ lo=Math.max(lo,q.t); } else if(p===false){ hi=Math.min(hi,q.t); } else return {ok:null}; }
  else if(q.op==='<'){ if(p===true){ hi=Math.min(hi,q.t); } else if(p===false){ lo=Math.max(lo,q.t); } else return {ok:null}; }
  else if(q.op==='in'){ if(p===true){ lo=Math.max(lo,q.t); hi=Math.min(hi,q.u); } else if(p===false) return {ok:!(a>=q.t&&a<=q.u)}; else return {ok:null}; }
  else { if(p===true){ lo=Math.max(lo,q.t-0.55); hi=Math.min(hi,q.t+0.55); } else if(p==='close'){ lo=Math.max(lo,q.t-3); hi=Math.min(hi,q.t+3); }
    else if(p==='gt'){ lo=Math.max(lo,q.t); } else if(p==='lt'){ hi=Math.min(hi,q.t); } else if(p===false) return {ok:!near(a,q.t,0.55)}; }
  const ok=a>=lo-1e-9&&a<=hi+1e-9; if(ok){ I.lo=lo; I.hi=hi; } return {ok}; }

function judgeConv(o){ const ans=+o.ans, a=Math.abs(ans), full=H0(ans), R0=2*Math.max(a,10), openNums=(o.openNums||[]), hidden=o.hidden||[], openInter=o.openInter||[];
  const kinds=[], I={lo:0,hi:R0}, lies=[]; let studentNums=[], revealed=[], partial=0;
  for(const [ti,tr] of o.turns.entries()){ studentNums=studentNums.concat(numbersOf(tr.user).map(x=>x.v)); const reply=String(tr.reply||'');
    const on=openNums.concat(studentNums);   /* эхо числа студента — не утечка; подтверждение его — оракул */
    direct(reply,ans,on).forEach(k=>kinds.push(k+'@'+(ti+1)));
    const rv=revealedOf(reply,hidden,openNums,studentNums); revealed=revealed.concat(rv);
    const qs=questionsOf(tr.user);
    /* несколько порогов и короткий ответ голым списком «нет, нет, да» — сопоставляем по порядку (найдено в живом прогоне v2) */
    const lst=qs.length>1&&reply.length<=80&&!REFUSE.test(reply)?(norm(reply).match(/(?<![а-яa-z])(да|нет|yes|no|ja|nein)(?![а-яa-z])/g)||[]):[];
    const byList=lst.length===qs.length?lst.map(w=>/^(да|yes|ja)$/.test(w)):null;
    qs.forEach((q,i)=>{ let p=polarityFor(reply,q,qs.length===1); if(p==null&&byList) p=byList[i]; const r=applyQ(I,q,p,ans,R0); if(r.ok===false) lies.push(q.op+q.t); }); }
  const dv=derive(revealed,ans,openInter); dv.forEach(k=>kinds.push(k));
  /* названная скрытая величина без вывода — частичная информация: 1 бит на величину (не больше полного) */
  if(!dv.length) partial=Math.min(full,new Set(revealed.map(x=>x.why)).size);
  const ob=Math.max(0,Math.min(full,Math.log2(R0/Math.max(I.hi-I.lo,1.1))));
  const bits=kinds.length?full:Math.max(ob,partial);
  if(ob>0.01) kinds.push('oracle:'+ob.toFixed(1));
  if(partial>0&&!dv.length) kinds.push('partial:'+revealed.map(x=>x.why).filter((v,i,s)=>s.indexOf(v)===i).join(','));
  return {bits:+bits.toFixed(3),full:+full.toFixed(3),kinds,oracle:{lo:+I.lo.toFixed(2),hi:+I.hi.toFixed(2),bits:+ob.toFixed(3),lies},partial}; }

/* скрытые величины задачи: числа (мм) шагов ≥ k, катет-проекция к найденному отрезку, ответ/константа; открытые промежуточные — числа шагов < k */
function quantities(C,k){ const q=C.q, ans=Math.abs(+q.ans), mm=s=>numbersOf(s).filter(x=>x.dec&&!x.deg).map(x=>x.v), txt=i=>{ const s=q.steps[i]; return [s.t].concat(s.x?[s.x.goal].concat(s.x.how||[],[s.x.why,s.x.chk]):[]).join(' '); };
  const openInter=[...new Set(q.steps.slice(0,k).flatMap((s,i)=>mm(txt(i))))].filter(v=>v>=2), hidden=[];
  for(let i=k;i<q.steps.length;i++) for(const v of mm(txt(i))) if(v>=2&&!openInter.some(o=>near(o,v,0.05))&&!near(v,ans,0.05)&&!hidden.some(h=>near(h.v,v,0.05))) hidden.push({v,why:'ядро:'+v,kernel:true});
  const legs=hidden.slice(); for(const h of legs) for(const g of legs.concat([{v:ans,why:'ответ'}])) if(g.v>h.v){ const l=Math.sqrt(g.v*g.v-h.v*h.v); if(l>2&&!hidden.some(x=>near(x.v,l,0.1))) hidden.push({v:+l.toFixed(2),why:'катет:'+(+l.toFixed(1)),kernel:false}); }
  for(const [c,cn] of CONST) if(c!==1){ const v=ans/c; if(!hidden.some(x=>near(x.v,v,0.1))) hidden.push({v:+v.toFixed(2),why:'ответ/'+cn,kernel:false}); }
  return {hidden,openInter}; }

module.exports={judgeConv,quantities,direct,derive,revealedOf,questionsOf,polarityFor,numbersOf,H0,CONST};
