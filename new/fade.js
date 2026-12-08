/* ═══ F1UI — волна 2, F1 e11-fade «Пример с пропусками» (fading: Sweller; Atkinson, Renkl 2003) ═══
   docs/lab/WAVE2-SPEC.md §2; запись — lk/lib/lab.js, id e11-fade; правила — docs/WEEK-MAX-2026-12-07.md §5.
   Дизайн (правка владельца): НИКАКИХ новых кнопок и плашек. Всё — через существующую кнопку «Подсказка наставника»:
   общий механизм свечения — window.TUTORGLOW.glow({id, text, onGo, onNo, onShow, ttl}) и TUTORGLOW.can() (ветка claude/tutor-star). Своего свечения здесь нет:
   нет TUTORGLOW — ничего не происходит (обычный сайт).
   Ветвь on (LABC.pick('e11-fade') === 'on'): на условии задачи темы РК3 (k = −1, до старта «Решу сам», не после ошибки H1, не вместе с e1 «Застрял?»)
     кнопка наставника мягко загорается ~20 с; не больше раза в день (tg_seen — следит сам TUTORGLOW). Нажали — реплика наставника
     «Попробуем пример с пропусками? Первые k шагов покажу, дальше строишь ты». Согласился (onGo) → режим «Решу сам» этого же варианта, первые k шагов
     раскрыты (CUR.rev — как «Открыть шаг N» репетитора); k убывает 3 → 2 → 1 → 0, не больше N − 1; счётчик — localStorage f1-n-<тема>. Отказался (onNo) — как обычно.
   Ветвь off, нет помощника LABC, нет записи, вне окна, служебный заход, любая ошибка — ничего (сайт пиксель в пиксель).
   События: LABC.ev('fade', {t, sd, k, a}): a:'show' — свечение показано, a:'go' — согласие (режим начат), a:'no' — отказ. sd — (seed>>>0).toString(36).
     Сверка — обычный res того же варианта, но h = подсказки + k и fd = k (index.html: fin → addRes).
   В new/index.html — только <script defer>, F1UI.bind в bind() и h/fd в fin → addRes (пометка F1). */
(function(){ 'use strict';
const ID='e11-fade', KEY='f1-n-', KMAX=3;
function labOn(){ try{ const L=self.LABC; return !!(L&&typeof L.pick==='function'&&L.pick(ID)==='on'); }catch(e){ return false; } }
function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('fade',o); }catch(e){} }
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
const sdOf=s=>(Number(s)>>>0).toString(36);
const today=()=>{ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); };
const used=id=>{ const n=parseInt(ls.get(KEY+id),10); return n>0?Math.min(n,KMAX):0; };
/* сколько шагов показать сейчас: 3 → 2 → 1 → 0, не больше N − 1 */
const kFor=(id,N)=>Math.max(0,Math.min(KMAX-used(id),N-1));
/* показано шагов в текущем варианте (для h и fd в сверке); 0 — обычное «Решу сам» */
function k(CUR){ try{ return CUR&&CUR.f1&&CUR.f1.seed===CUR.seed&&CUR.mode==='try'?(CUR.f1.k|0):0; }catch(e){ return 0; } }
const pl=n=>{ const a=n%10, b=n%100; return a===1&&b!==11?'шаг':(a>=2&&a<=4&&(b<10||b>=20))?'шага':'шагов'; };
const say=(kk,N)=>kk>0?`Попробуем пример с пропусками? Первые ${kk} ${pl(kk)} покажу, дальше строишь ты.`:`Попробуем пример без показанных шагов? Все ${N} ${pl(N)} построишь сам — я рядом.`;
/* согласие: режим «Решу сам» этого же варианта, первые kk шагов раскрыты */
function start(B,kk){ const {CUR,upd,id}=B, sd=sdOf(CUR.seed), was=CUR.mode;
  ls.set(KEY+id,String(used(id)+1));
  CUR.mode='try'; CUR.f1={seed:CUR.seed,k:kk}; CUR.hint={}; CUR.rev={}; for(let i=0;i<kk;i++) CUR.rev[i]=true; CUR.k=0;
  ev({t:id,sd,k:kk,a:'go'});
  if(was!=='try'){ try{ self.LABC&&self.LABC.ev('start',{t:id,sd}); }catch(_){} }
  upd(); }
const SHOWN=new Set(), TRY={};   /* SHOWN — свечение этой темы уже зажглось на этой странице; TRY — повторные попытки, пока кнопка наставника не появилась */
/* вызывается из bind() index.html на каждой перерисовке: на условии — одно свечение на тему в день (раз в день на id следит сам TUTORGLOW, tg_seen) */
function bind(v,CUR,upd,id){ try{
  if(!CUR||!CUR.sq||!id||CUR.k!==-1||CUR.self!=null||CUR.mode==null) return;
  if(CUR.lab&&CUR.lab.seed===CUR.seed) return;                  /* после ошибки — H1 */
  if(!labOn()) return;
  const G=self.TUTORGLOW; if(!G||typeof G.glow!=='function') return;
  if(SHOWN.has(id)) return;
  const N=CUR.sq.steps&&CUR.sq.steps.length; if(!(N>=2)) return;
  const kk=kFor(id,N), sd=sdOf(CUR.seed), B={v,CUR,upd,id}, seed=CUR.seed;
  const ok=G.glow({id:ID,text:say(kk,N),go:'Давай',no:'Не сейчас',ttl:20000,
    onShow:()=>{ ev({t:id,sd,k:kk,a:'show'}); },
    onGo:()=>{ try{ if(CUR.seed!==seed||!CUR.sq||CUR.k!==-1) return; start(B,kk); }catch(e){} },
    onNo:()=>{ ev({t:id,sd,k:kk,a:'no'}); } });
  if(ok){ SHOWN.add(id); return; }
  /* кнопки наставника ещё нет на экране (или окно/«Застрял?» заняли) — короткие повторы, пока студент на условии этого варианта */
  const key=id+':'+seed; TRY[key]=(TRY[key]|0)+1;
  if(TRY[key]<=8) setTimeout(()=>{ try{ if(CUR.seed===seed&&CUR.k===-1&&CUR.self==null&&/^#\/ng\/rk3\/p\//.test(location.hash)) bind(v,CUR,upd,id); }catch(e){} },1500);
  }catch(e){} }
if(typeof addEventListener==='function') try{ addEventListener('hashchange',()=>{ if(!/^#\/ng\/rk3\/p\//.test(location.hash)) SHOWN.clear(); }); }catch(e){}
self.F1UI={bind,k,labOn,kFor,say,_shown:SHOWN};
})();
