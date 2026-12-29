/* ═══ Граф предмета (Мармелад-2, слой 1): текстовые правила компилятора — без языковой модели ═══
   • words/stem — слова текста и их основы (русская морфология грубо: у слова из 5–6 букв срезаем 1, из 7–8 — 2, длиннее — 3);
   • matcher — «упоминается ли понятие в тексте»: все основы фразы (или ¾ из длинной) стоят рядом, в окне из нескольких слов.
     Основа из заголовка («авто») не тянет длинные родственные слова: «параллель» ловит «параллели», но не «параллельно»;
     основы из базы Мармелада (kw: «натуральн величин») — уже основы, их берём как есть;
   • slug — читаемый латинский id из текста источника (когда у источника нет своего ключа);
   • overlap — сколько значимых основ у двух текстов общие (правило best-text-match).
   Всё детерминировано: одинаковый вход — одинаковый граф. */
'use strict';

const STOP=new Set('и в во на к ко с со по для при от до из а или не как что это о об же ли то за под над между через у его ее их все всё'.split(' '));
const norm=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&[a-z]+;/g,' ').replace(/∩/g,' пересечение ').toLowerCase().replace(/ё/g,'е');
const words=s=>norm(s).match(/[a-zа-я0-9]+/g)||[];
const stem=w=>w.length<=4?w:w.slice(0,w.length-(w.length>=9?3:w.length>=7?2:1));
const key5=w=>w.slice(0,5);   /* основа для сравнения заголовков между собой */
const clean=t=>String(t||'').replace(/\([^)]*\)/g,' ');   /* «Опорные (характерные) точки» → «Опорные точки» */

/* фраза: [{s: основа, auto}] — auto: основа срезана здесь (ограничиваем длину слова), иначе дана источником */
const phraseOf=(text,auto)=>words(clean(text)).filter(w=>!STOP.has(w)&&w.length>1).map(w=>({s:auto?stem(w):w,auto:!!auto}));
const hit=(w,p)=>w.startsWith(p.s)&&(!p.auto||w.length<=p.s.length+(p.s.length<=3?2:4));   /* «тор» → «тора», «тором», но не «торцом» */

/* matcher(фразы) → (слова текста) → true/false. Нужно ⌈¾n⌉ основ фразы в окне max(4, 3n) слов */
/* начала слов текста (две буквы) — чтобы сразу отбросить фразы, которых в тексте заведомо нет: результат тот же, счёт в разы быстрее */
const HEADS=new WeakMap();
const heads=ws=>{ let h=HEADS.get(ws); if(!h) HEADS.set(ws,h=new Set(ws.map(w=>w.slice(0,2)))); return h; };
function matcher(phrases){ const ps=phrases.filter(p=>p.length).map(p=>Object.assign(p.slice(),{h:p.map(q=>q.s.slice(0,2))}));
  return ws=>{ const H=heads(ws); return ps.some(p=>{ const n=p.length, need=Math.ceil(n*0.75), W=Math.max(4,3*n);
    let may=0; for(const x of p.h) if(x.length<2||H.has(x)) may++; if(may<need) return false;
    for(let i=0;i<ws.length;i++){ if(!p.some(q=>hit(ws[i],q))) continue; let c=0;
      for(const q of p){ for(let j=i;j<Math.min(ws.length,i+W);j++) if(hit(ws[j],q)){ c++; break; } }
      if(c>=need) return true; }
    return false; }); }; }

const TR={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
const slug=(s,n)=>words(clean(s)).filter(w=>!STOP.has(w)).slice(0,n||5).map(w=>[...w].map(c=>TR[c]!=null?TR[c]:c).join('')).join('-')||'x';

/* значимые основы текста (слова от 4 букв, кроме самых частых в начерте) */
const COMMON=new Set(['прям','точк','прое','плос','пров','лини','чере','этой','этог','того','нужн','тольк','всег','одна','одно','один','если','когд','надо']);
const sig=s=>new Set(words(s).filter(w=>w.length>=4&&!STOP.has(w)).map(w=>w.slice(0,5)).filter(w=>!COMMON.has(w.slice(0,4))));
const overlap=(a,b)=>{ let n=0; for(const x of a) if(b.has(x)) n++; return n; };

module.exports={norm,words,stem,key5,clean,phraseOf,matcher,slug,sig,overlap,STOP};
