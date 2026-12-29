/* Похвала в поиске ошибки (live/mistake.js): «Хорошо, это на месте» — только на короткое общее «да / норм / сошлось» или на тот же предмет и то же отношение,
   что в текущей проверке. Сказанное о другом — сверяется с фактами (live/claim.js): «Да, так и должно быть», «Вот и ошибка» или без оценки.
   data/agent-praise.json: разговоры, want — каким должен быть ПОСЛЕДНИЙ ответ; hold — отложенная (написана до кода, по её текстам код не правят).
   Замер: node server/test/agent-praise.test.js --report [-v] [--hold]. Вердикты по вариантам — ниже, своим расчётом по координатам. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const ctx=process.env.NODE_TEST_CONTEXT; delete process.env.NODE_TEST_CONTEXT;   /* нужен только разговор, а не повтор чужих тестов */
const {talk}=require('./agent-mistake.test.js'); if(ctx) process.env.NODE_TEST_CONTEXT=ctx;
const SET=require('./data/agent-praise.json');
const PRAISE=/^(Хорошо, это на месте|Отлично|Всё, что можно проверить словами)/, YES=/^(Да[,.]|Верно|Так бывает|Бывает)/, ERR=/^(Вот и ошибка|Значит, ошибка|Это ошибка|Ошибка|Нет[,.:])/;
const WANT={ praise:a=>PRAISE.test(a), true:a=>YES.test(a), err:a=>ERR.test(a), unk:a=>!PRAISE.test(a)&&!YES.test(a)&&!ERR.test(a), junk:a=>!PRAISE.test(a)&&!YES.test(a)&&!ERR.test(a),
  compl:a=>!PRAISE.test(a)&&!/^(Да[,.]|Верно)/.test(a), nopraise:a=>!PRAISE.test(a), back:(a,R)=>PRAISE.test(a)&&!PRAISE.test(R[1].text) };
/* невпопад: похвала там, где хвалить нечего; чужой вердикт: «да» на ошибку и «ошибка» на верное */
const wrong=(want,a)=>want!=='praise'&&want!=='back'&&PRAISE.test(a), lie=(want,a)=>want==='err'&&YES.test(a)||(want==='true'||want==='praise')&&ERR.test(a)||(want==='unk'||want==='junk')&&(YES.test(a)||ERR.test(a));
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), a=R[R.length-1].text; out.push({x,a,R,ok:WANT[x.want](a,R), praise:wrong(x.want,a), lie:lie(x.want,a)}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, 'похвала невпопад':L.filter(r=>r.praise).length, 'чужой вердикт':L.filter(r=>r.lie).length});
module.exports={run, stat, SET, sweep:()=>sweep()};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ for(const hold of process.argv.includes('--hold')?[false,true]:[false]){ const o=await run(SET.filter(x=>x.hold===hold)); console.log(hold?'отложенная':'рабочая',JSON.stringify(stat(o)));
      if(!hold&&process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.id,r.x.want,r.x.t,'ш'+(r.x.k+1),r.x.q.slice(1).join(' / '),'\n   →',r.R.slice(1).map(z=>z.text.slice(0,150)).join('\n   → ')); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const M=require('../lib/agent/ask/live/mistake'), RK=require('../lib/rk3/tutor'), Si=require('../lib/agent/sites');
  test('разговоры: рабочая ≥ 97 %, отложенная ≥ 85 %; на рабочей ни похвалы невпопад, на отложенной — не больше одной',async()=>{
    const o=stat(await run(SET.filter(x=>!x.hold))), h=stat(await run(SET.filter(x=>x.hold)));
    assert.ok(o.верно>=Math.ceil(o.всего*0.97),'рабочая '+o.верно+'/'+o.всего); assert.ok(h.верно>=Math.floor(h.всего*0.85),'отложенная '+h.верно+'/'+h.всего);
    assert.equal(o['похвала невпопад'],0); assert.ok(h['похвала невпопад']<=1); assert.ok(o['чужой вердикт']<=1&&h['чужой вердикт']<=1); });
  test('верное о другом, неверное о другом и «сам проверил»: ответ по делу',()=>{ const M=require('../lib/agent/ask/live/mistake'), RK=require('../lib/rk3/tutor'), Si=require('../lib/agent/sites'); let t=5e6, i=0;
    const say=(C,k,q)=>{ const sid='s'+(++i); M.turn('что-то не так',C,k,sid,t+=1000); return String((M.turn(q,C,k,sid,t+=1000)||{}).text); };
    for(const [id,k,q,re] of [['fig',2,'1 лежит на h а 2 на f',/^Да, так/],['fig',2,'1 на f, 2 на h',/^Вот и ошибка/],['perp',2,'h" параллельна оси',/^Да, так/],['perp',2,"f' перпендикулярна оси",/^Вот и ошибка/],['csph',5,'отрезки перпендикулярны осям',/^Да, так/],['csph',5,'отрезки параллельны осям',/^Вот и ошибка/],
      ['dng5v3',4,'к1 и к2 лежат на ab',/^Да, так/],['dng2v4',2,'n" перпендикулярна h"',/^Вот и ошибка/],['dig3v4',4,'высоты вроде те же',/^(Да, так|Хорошо, это на месте)/],['dng1v11',4,'длину сверил, совпала',/^Раз проверил/],['perp',3,'да, сошлось',/^Хорошо, это на месте/]])
      assert.match(say(Si.isSite(id)?Si.taskOf({id}):RK.taskOf({id,seed:4211}),k,q),re,id+' '+q);
    /* прямой угол AK и MN на «чужой» проекции искажён: где он виден, считается по координатам варианта */
    for(let v=1;v<=30;v++){ const C=Si.taskOf({id:'dng1v'+v}), L=['на плане','на фасаде'].map(w=>/^Вот и ошибка/.test(say(C,1,'ак перпендикулярна mn '+w))); assert.notEqual(L[0],L[1],'вариант '+v); } });
  test('вердикты по всем вариантам ДЗ и зёрнам РК3 — против своего расчёта по координатам',()=>{ const r=sweep(); assert.ok(r.n>1200,'проверок '+r.n); assert.deepEqual(r.bad.slice(0,12),[]); });
}

/* ═ свой расчёт: не по чертежу и не теми функциями, что в слое ═ */
function sweep(){ const M=require('../lib/agent/ask/live/mistake'), RK=require('../lib/rk3/tutor'), Si=require('../lib/agent/sites');
  const bad=[]; let n=0, t=1e6;
  const kind=a=>/^(Вот и ошибка|Значит, ошибка|Это ошибка)/.test(a)?'err':/^(Да, так|Верно)/.test(a)?'ok':/^Хорошо, это на месте|^Всё, что можно/.test(a)?'praise':/^Это запомнил/.test(a)?'none':'other';
  /* want: err — только ошибка; ok — «да» или похвала (тот же предмет, что в проверке); none — без оценки */
  const ask=(C,k,q,want)=>{ const sid='v'+(++n); M.turn('что-то не так',C,k,sid,t+=1000); const r=M.turn(q,C,k,sid,t+=1000), got=kind(r?r.text:''); M.drop(sid);
    if(!(want==='ok'?got==='ok'||got==='praise':want.split('|').includes(got))) bad.push((C.site?C.site.t:C.q.type+'.'+C.q.seed)+' ш'+(k+1)+' «'+q+'» → '+got+' а надо '+want+': '+String(r&&r.text).slice(0,90)); };
  const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.hypot(...a);
  const deg=(u,v)=>Math.acos(Math.min(1,Math.abs(u[0]*v[0]+u[1]*v[1])/len(u)/len(v)))*180/Math.PI;
  const at=(a,tight,clear)=>a<tight?true:a>clear?false:null, say=v=>v==null?'none':v?'ok':'err';
  for(const type of ['perp','fig','apex','figx']) for(let seed=1;seed<=6;seed++){ const C=RK.taskOf({id:type,seed}), K=C.q.coords, L=type==='apex'?'b':'a', P1=K[L+': 1']||K[L+': 3'], P2=K[L+': 2']||K[L+': 4'], last=C.q.steps.length-1;
    const d=sub(P2,P1), dp=[d[0],d[1]], df=[d[0],d[2]];
    ask(C,0,'h\'\' параллельна x','ok'); ask(C,0,'h\' перпендикулярна '+L+'\'','ok'); ask(C,0,'h\' параллельна '+L+'\'','err'); ask(C,0,'f\'\' перпендикулярна '+L+'\'\'','ok'); ask(C,0,'f\'\' параллельна '+L+'\'\'','err');
    ask(C,0,'h\'\' перпендикулярна x','err');
    /* h′ ⟂ a′ идёт вдоль x, только если a′ стоит поперёк */
    const hx=at(deg([-dp[1],dp[0]],[1,0]),0.5,6); if(hx!=null) ask(C,0,'h\' параллельна x',say(hx));
    ask(C,2,'прямая 12 параллельна '+L,'err');
    /* основание и прямая, на которой оно лежит, названы в самом шаге: в apex это вершина A на прямой a, а не на b */
    const m_=/([A-Z])′ = 1′2′ ∩ ([a-z])′/.exec(C.q.steps[2].t), foot_=m_[1].toLowerCase(), on_=m_[2];
    ask(C,1,'1\' лежит на h\'','ok'); ask(C,1,'2\' лежит на f\'','ok'); ask(C,1,'2\' лежит на h\'','err'); ask(C,1,'1\' лежит на f\'','err');
    ask(C,2,foot_+'\' лежит на '+on_+'\'','ok'); ask(C,2,foot_+'\' не лежит на '+on_+'\'','err');
    ask(C,3,'гипотенуза длиннее катета','ok'); ask(C,3,'гипотенуза короче катета','err'); ask(C,3,'гипотенуза не длиннее катета','err');
    /* основание перпендикуляра из A (в apex — сама вершина A из точки K) */
    const from=type==='apex'?K.K:K.A; if(from){ const s=dot(sub(from,P1),d)/dot(d,d), F=P1.map((x,i)=>x+d[i]*s), far=len(sub(F,from)); if(far>3){
        const foot={perp:'d',fig:null,apex:'a',figx:'o'}[type], tip=type==='apex'?'k':'a'; if(foot) ask(C,last,'точка '+foot+' совпала с '+tip,'err|none'); } }
    if(type==='apex'){ ask(C,last,'b, c и a на одной прямой','err'); ask(C,last,'b и c совпали','err'); ask(C,last,'b и c не совпали','ok'); } }
  for(const type of ['tsph','tcone','ttor','tocyl']) for(let seed=1;seed<=6;seed++){ const C=RK.taskOf({id:type,seed}), A=C.q.A, S=C.q.surf||(C.q.surfs||[])[0], k=C.q.steps.length-1;
    /* цилиндр с осью ∥ x: нормаль профильная, h и f строятся иначе — там слой вправе промолчать */
    const q_=C.q.kind==='xcyl'?'|none':'';
    ask(C,k,'n\' перпендикулярна h\'','ok'+q_); ask(C,k,'n\' параллельна h\'','err'+q_); ask(C,k,'n\'\' перпендикулярна f\'\'','ok'+q_); ask(C,k,'n\'\' параллельна f\'\'','err'+q_); ask(C,k,'h\' параллельна n\'','err'+q_);
    if(A&&S&&S.f){ /* нормаль — градиент поверхности в A: вдоль x на плане, если ny≈0, на фасаде — если nz≈0 */
      const g=[0,1,2].map(i=>{ const p=A.slice(), m=A.slice(); p[i]+=1e-4; m[i]-=1e-4; return (S.f(p)-S.f(m))/2e-4; }), on=j=>at(Math.atan2(Math.abs(g[j]),Math.abs(g[0]))*180/Math.PI,0.5,6), a=on(1), b=on(2);
      ask(C,k,'нормаль параллельна x',a===b?say(a):'none'); if(a!=null) ask(C,k,'n\' параллельна x',say(a)); if(b!=null) ask(C,k,'n\'\' параллельна x',say(b)); } }
  for(let seed=1;seed<=6;seed++) for(const id of ['csph','esph']){ const C=RK.taskOf({id,seed}); ask(C,id==='csph'?7:5,'отрезки совпали','err'); ask(C,id==='csph'?7:5,'отрезки не совпали','ok'); }
  for(let v=1;v<=30;v++){
    const D2=Si.taskOf({id:'dng2v'+v}); if(/n′ ⟂ h/.test(D2.q.steps[2].t)){ ask(D2,2,'n\' параллельна h\'','err'); ask(D2,2,'n\' перпендикулярна h\'','ok'); ask(D2,2,'n\'\' параллельна f\'\'','err'); ask(D2,2,'n\' не параллельна h\'','ok'); }
    else { ask(D2,2,'n\' параллельна h\'','none'); ask(D2,2,'n\' не параллельна h\'','none'); }
    const D3=Si.taskOf({id:'dng3v'+v}); ask(D3,2,'ось параллельна h','err'); ask(D3,2,'x14 не перпендикулярна h\'','err'); ask(D3,2,'a4 b4 c4 не на одной прямой','err'); ask(D3,3,'ось перпендикулярна h\'','ok'); ask(D3,2,'a4 b4 c4 на одной прямой','ok'); ask(D3,3,'x14 параллельна h\'','err');
    const D5=Si.taskOf({id:'dng5v'+v}), ans=String(D5.q.answer||D5.q.ansText||''), num=x=>+x.trim().replace(',','.').replace('−','-'), pt=(s,l)=>{ const m=new RegExp(l+'\\(([^();]+); ([^();]+); ([^();]+)\\)').exec(s); return m?m.slice(1).map(num):null; };
    const cond=String(D5.q.cond).replace(/<[^>]+>/g,''), A=pt(cond,'A'), K1=pt(ans,'K₁'), j=D5.q.steps.findIndex(x=>/K₁/.test(x.title||''));
    if(A&&K1&&j>=0){ if(len(sub(A,K1))>3) ask(D5,j,'k1 совпала с a','err'); }
    for(const d of ['dng1v','dng2v','dng4v']) ask(Si.taskOf({id:d+v}),1,'радиус совпал с вершиной','none'); }
  for(const d of ['dig3v','dig4v','dig5v','dig6v']) for(let v=1;v<=30;v+=1){ const C=Si.taskOf({id:d+v}), k=Math.min(4,C.q.steps.length-1); ask(C,k,'вид слева совпал с главным','err'); ask(C,k,'вид сверху не совпал с видом слева','ok'); }
  return {n, bad}; }
