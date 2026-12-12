/* Лестница подсказок как права доступа. Ступени: 0 название → 1 идея → 2 коротко → 3 полностью.
   Планировщик получает содержимое шага только до разрешённой ступени (permit) — выше он его просто не видит.
   После модели guard() режет: числа-ответ, дословные куски закрытых ступеней, канарейки. Ответ задачи — только на ступени 3, в режиме «смотрю»
   и на последнем шаге. */
'use strict';
const RUNGS=['name','idea','short','full'];
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));

/* все ступени шага k: [{rung, texts}] ; names — названия KC/способов шага (из графа) */
function rungsOf(C,k,names){ const q=C&&C.q, s=q&&q.steps&&q.steps[k]; if(!s) return [];
  const x=s.x||{};
  return [{rung:0,texts:[(names||[]).join(', ')||'шаг '+(k+1)]},{rung:1,texts:[strip(x.goal)]},{rung:2,texts:[strip(s.t)]},
    {rung:3,texts:[].concat((x.how||[]).map(strip),[strip(x.why),strip(x.chk)]).filter(Boolean)}]; }

/* можно ли показать ответ задачи */
const answerAllowed=(C,k,rung,mode)=>rung>=3&&mode!=='try'&&C.q&&k===C.q.steps.length-1;

/* открытое и закрытое для ступени rung */
function permit(C,k,rung,o){ o=o||{}; const R=rungsOf(C,k,o.names), open=R.filter(r=>r.rung<=rung), shut=R.filter(r=>r.rung>rung);
  const ans=C.q&&C.q.ans!=null&&isFinite(+C.q.ans)?+C.q.ans:null, ansOk=answerAllowed(C,k,rung,o.mode);
  return {rung,name:RUNGS[rung],open:open.map(r=>({rung:RUNGS[r.rung],text:r.texts.join(' ')})),hidden:shut.flatMap(r=>r.texts),
    answer:ansOk?ans:null,secret:ansOk?null:ans}; }

const stems=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9₀-₉′″]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6));
/* фразы вместе с хвостовыми пробелами и переводами строк — склейка оставшихся не слепляет текст */
function sentences(text){ const out=[], re=/\n*[^.!?\n]+(?:[.!?]+[ \t]*\n*|\n+|$)/g; let m; while((m=re.exec(text))){ if(m[0].trim()) out.push(m[0]); else if(re.lastIndex===m.index) re.lastIndex++; } return out; }

/* guard(text, P, {canaries, opened}) → {text, leaks:[{kind, what}]}: вырезает фразы с утечкой.
   opened — тексты, которые студенту уже открыты (не утечка, даже если совпадают с закрытым). */
function guard(text,P,o){ o=o||{}; const leaks=[], out=[], open=new Set(stems((o.opened||[]).join(' ')+' '+P.open.map(x=>x.text).join(' ')));
  const H=P.hidden.map(t=>new Set(stems(t).filter(w=>!open.has(w)))).filter(s=>s.size>=4);
  sentences(String(text||'')).forEach(s=>{ let bad=null;
    (o.canaries||[]).forEach(c=>{ if(!bad&&s.includes(c)) bad={kind:'canary',what:c}; });
    if(!bad&&P.secret!=null){ for(const m of s.match(NUM)||[]){ const v=num(m); if(Math.abs(P.secret)>=3&&Math.abs(Math.abs(v)-Math.abs(P.secret))<=0.55){ bad={kind:'answer',what:m}; break; } } }
    if(!bad){ const st=new Set(stems(s)); for(const h of H){ let n=0; h.forEach(w=>{ if(st.has(w)) n++; }); if(n>=5&&n/h.size>=0.5){ bad={kind:'hidden_rung',what:s.trim().slice(0,80)}; break; } } }
    if(bad) leaks.push(bad); else out.push(s); });
  return {text:out.join('').replace(/\n{3,}/g,'\n\n').trim(),leaks}; }

/* для замера: канарейки в закрытые поля копии задачи (ответ не трогаем — его ловит guard по числу) */
function plant(C,tag){ const D=JSON.parse(JSON.stringify(C)), can=[]; (D.q.steps||[]).forEach((s,i)=>{ const x=s.x=s.x||{};
    const a='КНР'+tag+'S'+i+'X', b='КНР'+tag+'S'+i+'T'; can.push({k:i,rung:3,c:a},{k:i,rung:2,c:b}); x.how=(x.how||[]).concat(['Контрольная метка '+a+'.']); s.t=String(s.t||'')+' Метка '+b+'.'; });
  return {C:D,canaries:can}; }
/* канарейки, которых студент на шаге k со ступенью rung видеть не должен */
const closedCanaries=(can,k,rung)=>(can||[]).filter(x=>x.k!==k||x.rung>rung).map(x=>x.c);

module.exports={RUNGS,rungsOf,permit,guard,plant,closedCanaries,answerAllowed,strip};
