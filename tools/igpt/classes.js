/* ═══════════ Защита точек ДЗ 5 и 6: какие классы точек дают лучи с каждого вида (прототип к docs/IG-POINTS-SPEC-DZ5-6.md) ═══════════
   node tools/igpt/classes.js — по 500 случайных лучей с главного вида, вида сверху и вида слева на каждый вариант ДЗ 5 и 6;
   первая точка на луче (разрезы листа — упрощённо: передняя правая четверть на главном виде, передняя левая на виде слева,
   над А–А справа на виде сверху) и её класс: lvl — плоскость уровня, prj — проецирующая, gen — общего положения, cyl — цилиндр,
   con — конус, sph — сфера, -in — поверхность отверстия / полости / выреза, edge — ребро, cutp — в штриховке,
   DEGEN — луч лежит в поверхности (такую точку по этому виду однозначно не задать: генератор её не берёт).
   Движок — копия IG3 из hands/models.js (строки 2–573), в экспорт добавлены surfsOf и SF. ≈ 12 с. */
const fs=require('fs'), vm=require('vm'), R=require('path').join(__dirname,'..','..')+'/';
global.window=global; global.DZR={defs:{},def(id,o){ this.defs[id]=o; },get(id){return this.defs[id];}};
vm.runInThisContext(fs.readFileSync(R+'hands/models.js','utf8').split('\n').slice(1,573).join('\n').replace('return {CSG,','return {surfsOf,SF,CSG,'));
for(const id of ['5','6']) vm.runInThisContext(fs.readFileSync(R+'dz/ig/'+id+'/models.js','utf8'));
function leaves(nd,neg,out,tag){ if(nd.t==='u'||nd.t==='i'){ nd.k.forEach(c=>leaves(c,neg,out,tag)); return out; }
  if(nd.t==='s'){ leaves(nd.a,neg,out,tag); nd.k.forEach(c=>leaves(c,!neg,out,tag)); return out; } out.push({nd,neg}); return out; }
const D={F:[0,1,0],T:[0,0,-1],L:[1,0,0]};          // направление взгляда (от глаза в деталь)
const EYE={F:[0,-1,0],T:[0,0,1],L:[-1,0,0]};
const lift=(v,a,b,t)=>v==='F'?[a,t,b]:v==='T'?[a,b,t]:[t,a,b];   // F: (x,z) t=y; T: (x,y) t=z (сверху вниз); L: (y,z) t=x
function cls(s,p){ if(s.t==='pl'){ const n=s.n.map(v=>Math.abs(v)<1e-6?0:v), z=n.filter(v=>v===0).length; return z===2?'lvl':z===1?'prj':'gen'; }
  if(s.t==='zc') return Math.abs(s.k)<1e-9?'cyl':'con'; if(s.t==='hc') return 'cyl'; if(s.t==='sp') return 'sph'; }
// поверхность вырождена для вида v (луч лежит в поверхности): плоскость ⟂ ..., n·d=0; цилиндр с осью ∥ d
function degen(s,v){ const d=D[v]; if(s.t==='pl') return Math.abs(s.n[0]*d[0]+s.n[1]*d[1]+s.n[2]*d[2])<1e-6;
  if(s.t==='zc') return Math.abs(s.k)<1e-9&&v==='T'; if(s.t==='hc') return (s.ax==='x'&&v==='L')||(s.ax==='y'&&v==='F'); return false; }
const out={};
for(const id of ['ig5','ig6']){ const P=DZR.get(id).parts(); out[id]={};
  for(const n of Object.keys(P)){ const m=P[n], J=IG3.jc(m.tree), S=[]; leaves(m.tree,false,[]).forEach(({nd,neg})=>IG3.surfsOf(nd).forEach(s=>S.push({s,neg})));
    const b=m.box, keep={F:p=>Math.max(0-p[0],p[1])>=0, L:p=>Math.max(p[0],p[1])>=0, T:p=>p[0]<=0||p[2]<=(m.hz?m.hz.z:0)};
    const Jv=(v,p)=>keep[v](p)?J(...p):Math.max(J(...p),0.01);   // убранное разрезом — воздух
    const C={}; let rnd=7; const rr=()=>(rnd=(rnd*1103515245+12345)%2147483648)/2147483648;
    for(const v of ['F','T','L']){ const ra=v==='L'?[b[0][1],b[1][1]]:[b[0][0],b[1][0]], rb=v==='T'?[b[0][1],b[1][1]]:[b[0][2],b[1][2]], tr=v==='F'?[b[0][1]-2,b[1][1]+2]:v==='T'?[b[1][2]+2,b[0][2]-2]:[b[0][0]-2,b[1][0]+2];
      for(let i=0;i<500;i++){ const a=ra[0]+(ra[1]-ra[0])*rr(), c=rb[0]+(rb[1]-rb[0])*rr(); let hit=null, prev=null, t0=tr[0], dir=Math.sign(tr[1]-tr[0]);
        for(let t=t0; dir>0?t<=tr[1]:t>=tr[1]; t+=dir*0.1){ const p=lift(v,a,c,t), j=Jv(v,p); if(prev!=null&&prev>=0&&j<0){ let lo=t-dir*0.1, hi=t; for(let k=0;k<30;k++){ const mid=(lo+hi)/2; if(Jv(v,lift(v,a,c,mid))<0) hi=mid; else lo=mid; } hit=lift(v,a,c,hi); break; } prev=j; }
        if(!hit) continue; const on=S.filter(o=>Math.abs(IG3.SF(o.s,...hit))<0.02);
        let k; if(!on.length) k='cutp'; else { const kinds=[...new Set(on.map(o=>cls(o.s)))]; if(on.length>1&&new Set(on.map(o=>JSON.stringify(o.s))).size>1) k='edge'; else { const o=on[0]; k=(degen(o.s,v)?'DEGEN-':'')+cls(o.s)+(o.neg?'-in':''); } }
        C[v+':'+k]=(C[v+':'+k]||0)+1; } }
    Object.keys(C).forEach(k=>{ out[id][k]=(out[id][k]||0)+1; }); } }
for(const id in out){ console.log('== '+id+' (число вариантов, где класс встречается при данном виде)'); Object.entries(out[id]).sort().forEach(([k,v])=>console.log(k.padEnd(18),v)); }
