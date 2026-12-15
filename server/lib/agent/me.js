/* GET /api/agent/me — «Что я о тебе знаю»: сводка модели ученика ТОЛЬКО о самом студенте (learner → освоение по KC, ближайший повтор,
   частые ошибки). Только вошедшим (маршрут в таблице A — без входа 401); id берётся из сессии, чужой ?id= → 403.
   Без текста студента, без чужих данных; вне доли агента (плечо не 'on') — {agent:0}, ничего не считается.
   Подключение — одной строкой в route.js (register). Тест — server/test/agent-me.test.js. */
'use strict';
const DAY=864e5, MAXKC=40, MAXERR=5;

/* освоено / в процессе / дыра — по порогу модели (p ≥ 0,8 — освоено; < 0,45 — дыра) */
const stateOf=p=>p>=0.8?'ok':p<0.45?'gap':'mid';

function summary(view,diag,t,KG){ const title=id=>{ try{ const n=KG.node(id); return (n&&n.title)||id; }catch(e){ return id; } };
  const kc=Object.keys(view.kc).map(id=>{ const c=view.kc[id]; if(!(c.n>0)) return null;
    /* FSRS: шанс вспомнить падает до 90 % через s суток после последней встречи → «начнёшь забывать» */
    const due=c.stab>0&&c.last?Math.round(((c.last+c.stab*DAY)-t)/DAY):null;
    return {id,title:title(id),p:Math.round(c.p*100)/100,state:stateOf(c.p),n:c.n,due:due}; })
    .filter(Boolean).sort((a,b)=>a.p-b.p).slice(0,MAXKC);
  const errors=diag.slice(0,MAXERR).map(e=>({id:e.err,title:title(e.err),n:e.a,post:Math.round(e.post*100)/100}));
  return {agent:1,kc,errors,spatial:Math.round(view.theta_spatial*100)/100}; }

function register(A,ctx){ const {get,armOf,fail,json,now,SID,KG}=ctx;
  A['GET /api/agent/me']=async(req,S)=>{ const sid=String(S.user.id); if(!SID.test(sid)) fail(400,'Нет id.');
    const q=req.query&&req.query.id; if(q!=null&&String(q)!==sid) fail(403,'Это не твои данные.');
    if((await armOf(sid))!=='on') return json(200,{agent:0});
    const L=get().learner, v=await L.state(sid), d=await L.diagnose(sid,MAXERR);
    return json(200,summary(v,d,now(),KG)); }; }

module.exports={register,summary,stateOf};
