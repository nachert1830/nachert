/* Для печати достаточно агрегатов. Скрытые числа не участвуют даже в сортировке. */
'use strict';
function weekReport(p,prev){
  const visible=c=>c&&!c.hidden&&Number.isFinite(c.v);
  const topics=p.changed?[]:p.topics;
  const hard=topics.filter(t=>visible(t.dropShare)&&t.dropShare.v>0)
    .sort((a,b)=>b.dropShare.v-a.dropShare.v).slice(0,3);
  const i=p.avail.indexOf(p.week);
  const previous=i>=0?p.avail[i+1]:null;
  const comparable=t=>visible(t.correct)&&visible(t.checks)&&t.checks.v>0;
  let best=null;
  if(previous&&prev&&!prev.changed&&prev.week===previous&&p.group.gid===prev.group.gid){
    const before=new Map(prev.topics.filter(comparable).map(t=>[t.topic,t.correct.v]));
    for(const t of topics){
      if(!comparable(t)||!before.has(t.topic)) continue;
      const from=before.get(t.topic), to=t.correct.v;
      const points=Math.round((to-from)*100);
      if(!best||points>best.points) best={topic:t.topic,from,to,points};
    }
  }
  return {hard,best,previous:p.changed?null:previous};
}
if(typeof module!=='undefined') module.exports=weekReport;
