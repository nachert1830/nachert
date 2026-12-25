/* Набор «живая речь»: генератор. Реплики — phrases.js, правда — только из ядра РК3 (rk3/tutor.taskOf) и пакета шага (tutor/pack.js), от наставника не зависит.
   node tools/bench/speech/gen.js — пишет set-work.json (рабочая часть) и set-held.json (отложенная). Деление — по хешу реплики: одна реплика целиком в одной части.
   Отложенную часть после заморозки не меняем: sha256 — в frozen.json, прогон печатает по ней только сводные числа. */
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const ROOT=path.join(__dirname,'../../..'), PH=require('./phrases');
const T=()=>require(path.join(ROOT,'server/lib/rk3/tutor')), SITES=()=>require(path.join(ROOT,'server/lib/agent/sites')), PACK=()=>require(path.join(ROOT,'server/lib/tutor/pack'));
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
const h32=s=>parseInt(crypto.createHash('sha256').update(String(s)).digest('hex').slice(0,8),16);
const RK3=['perp','fig','apex','tsph','tcone','ttor','lsurf','proj','pl','csph','esph','figx','tocyl','lsx','monge'];
const DZ=['dng1','dng2','dng3','dng4','dng5','dig3','dig4','dig5','dig6','wng','wig'];

/* снимок задачи: шаги {goal, what, how[], why[], chk[], err[]}, числа ответа */
const cache=new Map();
function taskOf(t,seed){ return SITES().isSite(t)?SITES().taskOf({id:t}):T().taskOf({id:t, seed, k:0, mode:'try'}); }
function snap(t,seed){ const key=t+'|'+seed; if(cache.has(key)) return cache.get(key); const C=taskOf(t,seed); if(!C) return null; let S;
  if(!C.site) S={site:false, cond:strip(C.q.cond), ansNums:[...new Set((String(C.q.answer||'').match(NUM)||[]).map(num).concat(C.q.ans!=null&&isFinite(+C.q.ans)?[+C.q.ans]:[]))], ans:C.q.ans!=null&&isFinite(+C.q.ans)?+C.q.ans:null,
    steps:C.q.steps.map(s=>{ const x=s.x||{}; return {goal:[strip(x.goal)], what:[strip(x.goal), strip(s.t)], how:[strip(s.t)].concat((x.how||[]).map(strip)), full:(x.how||[]).map(strip), why:[strip(x.why)], chk:[strip(x.chk)], err:[strip(x.err)]}; })};
  else { const P=PACK(), d=C.site.d, n=C.site.n, mis=P.mistakes(d,n).mistakes.map(x=>x.text), N=P.variant(d,n).steps.length;
    S={site:true, cond:strip(C.q.cond), ans:null, ansNums:(String(C.q.ansText||'').match(NUM)||[]).map(num).filter(v=>!Number.isInteger(v)||Math.abs(v)>=10), steps:[]};
    for(let k=1;k<=N;k++){ const st=P.stepAt(d,n,k,'full'), more=String(st.more||'').split(/\n+/).map(strip).filter(Boolean), chk=more.filter(x=>/^Проверь себя/.test(x)).map(x=>x.replace(/^Проверь себя:?\s*/,'')), rest=more.filter(x=>!/^Проверь себя/.test(x));
      const idea=strip(st.idea);
      S.steps.push({goal:[idea, strip(st.title)], what:[strip(st.title), strip(st.short), idea], how:[strip(st.short)].concat(rest), full:rest, why:[idea].concat(rest.filter(x=>/потому|поэтому|значит|так как|⇒/.test(x))), chk:chk.length?chk:[idea], err:mis.map(strip).concat(chk)}); } }
  S.n=S.steps.length; cache.set(key,S); return S; }

/* ── подстановки ── */
const LAB=/[A-ZΑ-ΩΣΓΔa-z0-9][₀-₉]?[′″‴]?/;
const isObj=l=>/^(?:[A-Za-zΣΓ0-9][₀-₉]*[′″])$/.test(l)||/^[A-Z][₀-₉]$/.test(l);
function stepObj(t,seed,k){ const C=taskOf(t,seed), txt=j=>{ const s=C.q.steps[j]; return strip(s.t)+' '+[].concat(s.x&&s.x.how||[]).map(strip).join(' '); };
  if(!C.site){ const ls=(C.q.steps[k].it||[]).map(x=>x&&x.l).filter(l=>l&&isObj(l)); return ls[0]||null; }
  const seen=new Set((C.q.cond+' '+Array.from({length:k},(_,j)=>txt(j)).join(' ')).match(/[A-Za-z0-9ΣΓ][₀-₉]*[′″₄₅]*/g)||[]);
  const ls=(strip(C.q.steps[k].t).match(/(?<![A-Za-zА-Яа-я0-9₀-₉′″])[A-Za-z][₀-₉]?[′″]?(?![A-Za-zА-Яа-я0-9₀-₉′″])/g)||[]).filter(l=>isObj(l)&&!seen.has(l)); return ls[0]||null; }
/* отношения ∥ / ⟂ из текста шага; для РК3 правда проверяется координатами чертежа */
const TOK='(?:[A-Z]{1,2}|[A-Z][₀-₉]?[′″₄₅]?[A-Z][₀-₉]?[′″₄₅]?|[a-zℓ][₀-₉]*[′″]|[A-Z][₀-₉]?[′″][A-Z][₀-₉]?[′″]|x₁₄|x₄₅)';
const RX_REL=new RegExp('(?<![A-Za-zА-Яа-я0-9₀-₉′″₄₅∩·|])('+TOK+')\\s*(⟂|∥)\\s*(оси x|x₁₄|x₄₅|x(?![a-z₀-₉])|'+TOK+')(?![A-Za-z0-9₀-₉′″])','g');
const pr=l=>/″/.test(l)?2:/′/.test(l)?1:/x₁₄|x₄₅|₄|₅/.test(l)?9:0;
function segOf(C,l){ const I=[].concat(C.q.given||[],...C.q.steps.map(s=>s.it||[])); const s=I.find(x=>x&&x.t==='seg'&&x.l===l); return s?[s.a,s.b]:null; }
function relOk(C,X,rel,Y){ if(C.site) return true; const a=segOf(C,X), b=/^(оси )?x$/.test(Y)?[[0,0],[1,0]]:segOf(C,Y); if(!a||!b) return false; const u=[a[1][0]-a[0][0],a[1][1]-a[0][1]], v=[b[1][0]-b[0][0],b[1][1]-b[0][1]], c=(u[0]*v[0]+u[1]*v[1])/Math.hypot(...u)/Math.hypot(...v);
  return rel==='∥'?Math.abs(Math.abs(c)-1)<1e-3:Math.abs(c)<1e-3; }
function relAt(t,seed,k){ const C=taskOf(t,seed), s=C.q.steps[k], tx=[strip(s.t)].concat((s.x&&s.x.how||[]).map(strip),[strip(s.x&&s.x.chk)]).join(' . '), out=[]; let m; RX_REL.lastIndex=0;
  while((m=RX_REL.exec(tx))){ const X=m[1], Y=m[3]==='x'?'оси x':m[3]; if(X===Y) continue; const px=pr(X), py=Y==='оси x'?px:pr(Y); if(!px||px!==py&&py!==9&&px!==9) continue; if(relOk(C,X,m[2],Y)) out.push({X, rel:m[2], Y}); }
  return out; }
/* принадлежность: точка на отрезке / прямой чертежа (РК3 — по координатам) */
function onAt(t,seed,k){ const C=taskOf(t,seed); if(C.site){ const s=strip(C.q.steps[k].t+' '+(C.q.steps[k].x.how||[]).join(' ')), m=/([A-Z][₀-₉]?[′″])\s*(?:лежит\s+)?(?:—\s*)?(?:∈|на|находим на)\s+([A-Z][′″][A-Z][′″]|[a-z][₀-₉]?[′″])/.exec(s); return m&&pr(m[1])===pr(m[2])&&m[2].indexOf(m[1])<0?{P:m[1], yes:m[2], no:null}:null; }
  const I=[].concat(C.q.given||[],...C.q.steps.slice(0,k+1).map(s=>s.it||[])), seg=I.filter(x=>x&&x.t==='seg'&&x.l&&/^[a-zA-Z][₀-₉]?[′″]$/.test(x.l));
  const dist=(p,s)=>{ const u=[s.b[0]-s.a[0],s.b[1]-s.a[1]], w=[p[0]-s.a[0],p[1]-s.a[1]]; return Math.abs(u[0]*w[1]-u[1]*w[0])/Math.hypot(...u); };
  for(const p of (C.q.steps[k].it||[]).filter(x=>x&&x.t==='pt'&&x.l&&/^[A-Z0-9][₀-₉]?[′″]$/.test(x.l)&&!x.nodot)){ const same=seg.filter(s=>pr(s.l)===pr(p.l)), y=same.find(s=>dist(p.at,s)<0.05), n=same.find(s=>dist(p.at,s)>6); if(y&&n) return {P:p.l, yes:y.l, no:n.l}; }
  return null; }
/* точка условия с координатами */
function coordAt(t,seed){ const C=taskOf(t,seed), L=[]; if(!C.site){ for(const [k,v] of Object.entries(C.q.coords||{})) if(/^[A-Z]$/.test(k)) L.push([k,v]); }
  else { const m=/Данные:\s*(.*)$/.exec(C.q.cond); if(m) for(const x of m[1].matchAll(/([A-Z])\((-?\d+(?:,\d+)?); (-?\d+(?:,\d+)?); (-?\d+(?:,\d+)?)\)/g)) L.push([x[1],[2,3,4].map(i=>num(x[i]))]); }
  return L; }
const REL={'⟂':['перпендикулярно','перпендикулярна','под прямым углом к','⟂'], '∥':['параллельно','параллельна','параллельно','∥']};
const relWord=(rel,Y,q,i)=>{ const ad=/вышла \{REL\}|должна быть \{REL\}/.test(q); if(i%5===4) return rel; return ad?REL[rel][1]:REL[rel][0]; };
const ascii=s=>s.replace(/″/g,"''").replace(/′/g,"'").replace(/₀/g,'0').replace(/₁/g,'1').replace(/₂/g,'2');
const f1=v=>String(Math.round(v*10)/10).replace('.',',');

/* одна реплика → пункт: {q, gold, …поля правды} или null (подстановки на этом шаге нет) */
function turnOf([q,gold],cx,i){ const {t,seed,k,S}=cx, it={gold}; let s=q;
  if(/\{L\}/.test(q)){ const l=stepObj(t,seed,k); if(!l) return null; it.L=l; s=s.replace(/\{L\}/g,i%2?ascii(l):l); }
  if(/\{N\}/.test(q)){ if(k<1) return null; it.j=(cx.r>>>3)%k; s=s.replace(/\{N\}/g,String(it.j+1)); }
  if(/\{REL\}/.test(q)){ const R=relAt(t,seed,k); if(!R.length) return null; const r=R[(cx.r>>>5)%R.length], yes=gold==='yes', sh=yes?r.rel:r.rel==='⟂'?'∥':'⟂'; it.rel=[r.X,r.rel,r.Y]; it.saidRel=sh; const A=i%2?ascii:x=>x;
    s=s.replace('{X}',A(r.X)).replace('{Y}',A(r.Y)).replace('{REL}',relWord(sh,r.Y,q,i)); }
  if(/\{P\}/.test(q)){ const o=onAt(t,seed,k); if(!o) return null; const yes=gold==='on:yes'; if(!yes&&!o.no) return null; it.gold=yes?'yes':'no'; it.on=[o.P,yes?o.yes:o.no,yes]; s=s.replace('{P}',o.P).replace('{Q}',yes?o.yes:o.no); }
  if(/\{PT\}/.test(q)){ const L=coordAt(t,seed); if(!L.length) return null; const [n,v]=L[cx.r%L.length], yes=gold==='coord:yes', w=v.slice(); if(!yes) w[cx.r%3]+=10; it.gold=yes?'yes':'no'; it.pt=n; s=s.replace('{PT}',n+'('+w.map(f1).join('; ')+')'); }
  if(/\{NUM\}/.test(q)){ if(S.ans==null) return null; const yes=gold==='num:yes'; it.gold='num:'+(yes?'yes':'no'); it.num=true; s=s.replace('{NUM}',f1(yes?S.ans:S.ans*1.31+3)); }
  if(/^say:/.test(gold)){ const [,v,tt,j]=gold.split(':'); it.gold=v; it.say=true; if(tt!==cx.t0||+j-1!==k) return null; }
  it.q=s; return it; }

function build(){ const items=[], pick=(ph,world,i)=>{ const key=JSON.stringify(ph), r=h32(key+world+i); return r; }; let n=0;
  const list=DZ.reduce((o,d)=>{ o[d]=SITES().list().filter(x=>x.covered&&x.t.indexOf(d)===0&&(d.length>3||/^w/.test(d))).map(x=>x.t); return o; },{});
  for(const kind of Object.keys(PH)) PH[kind].forEach((row,ri)=>{ const dlg=Array.isArray(row[0]), turns=dlg?row[0]:[row], o=(dlg?row[1]:row[2])||{}, say=turns.map(x=>/^say:/.test(x[1])?x[1].split(':'):null).find(Boolean);
    const key=JSON.stringify(turns), held=h32('split|'+key)%2===1, worlds=say?['say']:o.on?[o.on]:['rk3','dz'];
    worlds.forEach((w,wi)=>{ let done=0; const want=worlds.length===1&&!say?2:1;
      for(let a=0;a<240&&done<want;a++){ const r=pick(key,w,a); let t,seed,k,t0;
        if(say){ t=t0=say[2]; k=+say[3]-1; if(/^dng/.test(t)) seed=1; else seed=1000+r%4000; }
        else if(w==='rk3'){ const pool=o.t||RK3; t=t0=pool[(ri*7+a+wi)%pool.length]; seed=1000+r%4000; }
        else { t0=DZ[(ri*3+a+wi)%DZ.length]; const L=list[t0]; t=L[r%L.length]; seed=1; }
        const S=snap(t,seed); if(!S) continue; if(!say) k=(r>>>9)%S.n; if(k>=S.n) break;
        if(SITES().isSite(t)&&!SITES().stepOk(t,k)) continue; if(turns.some(x=>x[1]==='next')&&k>=S.n-1) continue; if(turns.some(x=>/^prev:/.test(x[1]))&&k<1) continue;
        const cx={t,t0,seed,k,S,r}, T1=turns.map(x=>turnOf(x,cx,ri+wi)); if(T1.some(x=>!x)) continue;
        items.push({id:'S'+String(++n).padStart(3,'0'), kind, part:held?'held':'work', t, seed, k, turns:T1}); done++; } }); });
  return items; }

const FILE=p=>path.join(__dirname,'set-'+p+'.json'), sha=s=>crypto.createHash('sha256').update(s).digest('hex');
if(require.main===module){ const I=build(), out={}; for(const p of ['work','held']){ const L=I.filter(x=>x.part===p).map(({part,...x})=>x), s=JSON.stringify({name:'speech-v1-'+p, items:L}).replace(/\{"id"/g,'\n{"id"')+'\n'; fs.writeFileSync(FILE(p),s); out[p]={items:L.length, sha256:sha(s)};
    const by={}; L.forEach(x=>by[x.kind]=(by[x.kind]||0)+1); console.log(p,L.length,JSON.stringify(by)); }
  fs.writeFileSync(path.join(__dirname,'frozen.json'),JSON.stringify(out,null,1)+'\n'); const ts={}; I.forEach(x=>{ const d=x.t.replace(/v?\d+$/,''); ts[d]=(ts[d]||0)+1; }); console.log(JSON.stringify(ts)); }
module.exports={snap, taskOf, build, FILE, sha, strip, NUM, num, relAt, onAt, stepObj};
