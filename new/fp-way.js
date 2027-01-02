/* «Навигатор»: сколько осталось на сегодня и сколько это займёт в темпе самого студента. Ошибся — маршрут перестроился, без упрёков.
   Память — только в этом браузере (nch_fpr): {t:{sheet:[сек…],task:[сек…]}, ok:{'ng3|4':['a',…]}, was:число тем в прошлый раз}.
     line({left, due, t, was}) → текст строки; времени нет, пока нет хотя бы двух своих замеров каждого нужного дела: чужих средних не выдумываем.
     open(storage)             → {start(kind), stop(kind), ok(key,id,on), done(key), text(key,left,due)} */
(function(root){
'use strict';
const KEY='nch_fpr', KEEP=9, MAXS=15*60, NEED=2;
const plural=(n,a,b,c)=>{ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c); };
const mid=L=>{ const a=L.slice().sort((x,y)=>x-y), k=a.length>>1; return a.length%2?a[k]:(a[k-1]+a[k])/2; };
function line(x){ const P=[], t=x.t||{}; if(x.left) P.push('проверить '+plural(x.left,'задачу','задачи','задач')); if(x.due) P.push('повторить '+plural(x.due,'тему','темы','тем'));
  if(!P.length) return 'На сегодня всё: лист сошёлся, повторять нечего.';
  const want=[['sheet',x.left],['task',x.due]].filter(k=>k[1]), know=want.every(([k])=>(t[k]||[]).length>=NEED), m=know?Math.max(1,Math.round(want.reduce((s,[k,n])=>s+n*mid(t[k]),0)/60)):0;
  return (x.was!=null&&x.due>x.was?'Маршрут чуть изменился. ':'')+'Осталось на сегодня: '+P.join(' и ')+'.'+(m?' В твоём темпе — около '+plural(m,'минуты','минут','минут')+'.':''); }
function open(st,now){ now=now||Date.now; const at={}; let was;
  const get=()=>{ try{ const o=JSON.parse(st.getItem(KEY)||'{}'); return o&&typeof o==='object'?o:{}; }catch(e){ return {}; } }, put=o=>{ try{ st.setItem(KEY,JSON.stringify(o)); }catch(e){} };
  return {start(k){ at[k]=now(); },
    stop(k){ const s=at[k]?(now()-at[k])/1e3:0; delete at[k]; if(!(s>=3&&s<=MAXS)) return; const o=get(); o.t=o.t||{}; o.t[k]=(o.t[k]||[]).concat(Math.round(s)).slice(-KEEP); put(o); },
    ok(key,id,on){ const o=get(), L=new Set((o.ok=o.ok||{})[key]||[]); on?L.add(id):L.delete(id); o.ok[key]=[...L]; put(o); },
    done:key=>(get().ok||{})[key]||[],
    text(key,left,due){ const o=get(); if(o.was!==due){ was=o.was; o.was=due; put(o); } return line({left,due,t:o.t,was}); }}; }
const M={line,open}; if(typeof module!=='undefined'&&module.exports) module.exports=M; if(typeof window!=='undefined') root.FPWAY=M;
})(typeof window!=='undefined'?window:globalThis);
