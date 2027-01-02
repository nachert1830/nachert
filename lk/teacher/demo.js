/* Только для ?demo=1. Вся история и изменения живут до перезагрузки. */
(function(){
'use strict';
const DAY=864e5, WEEK=7*DAY, MSK=3*3600e3, now=Date.now();
const date=t=>new Date(t).toISOString().slice(0,10);
const today=new Date(now+MSK);
const monday=Date.parse(date(today))-(today.getUTCDay()+6)%7*DAY-MSK;
const since=monday-6*WEEK;
const avail=Array.from({length:6},(_,i)=>date(monday-(i+1)*WEEK+MSK));
const hidden={hidden:true,why:'мало данных'};
const cell=(n,v)=>n<5?hidden:{n,v};
const share=(n,d)=>Math.round(100*n/d)/100;
const count=n=>n<5?'<5':n;

/* Шаги примера — те же тексты, что даёт настоящий кабинет (server/lib/teacher/names.js; сверяет server/test/teacher-path.test.js) */
const STEPS={
  'ДЗ 3 · Пирамида и замена плоскостей':{"part":"а) высота","stepName":"Вершина S на новом виде","goal":"Та же процедура для вершины S.","check":"Расстояние S₄ от новой оси — высота S над π₁ (её z), взятая с фронтальной проекции.","note":"","link":"#/ng3"},
  'ДЗ 2 · Многогранник по условиям':{"part":"","stepName":"","goal":"","check":"","note":"название зависит от варианта: «Перпендикуляр n к плоскости α в точке A» (варианты 1–10); «Плоскость μ ⟂ BC через K» (варианты 11–20); «Вершина B = EF ∩ μ» (варианты 21–30)","link":"#/ng2"},
  'ДЗ 1 · Построение плоских фигур':{"part":"","stepName":"Высота AK ⟂ MN","goal":"","check":"На главной проекции угол между AK и MN — прямой (приложи угольник); K — на обеих проекциях MN, на одной линии связи.","note":"","link":"#/ng1"}
};
const where=topic=>{ const part=(STEPS[topic]||{}).part||''; return {p:part?1:0,part}; };
// Одна попытка на тему за неделю. На последней неделе трое перестали заниматься.
function lesson(i){
  const n=i===5?24:27;
  const topics=[
    ['ДЗ 3 · Пирамида и замена плоскостей',4,9+i,10,n],
    ['ДЗ 2 · Многогранник по условиям',3,6,9+2*i,n],
    ['ДЗ 1 · Построение плоских фигур',2,5,18,n],
    ['РК 2 · Следы плоскости',1,2,2,4]
  ].map(([topic,step,drops,ok,total])=>({
    topic,title:topic,students:cell(total,total),correct:cell(total,share(ok,total)),checks:cell(total,total),
    hints:cell(total,share(total-ok,total)),dropShare:cell(total,share(drops,total)),
    dropStep:drops<5?hidden:{n:drops,v:step,...where(topic)},dropSteps:drops<5?[]:[{step,...where(topic),...cell(drops,drops)}]
  }));
  const asks=n+10, give=10-i;
  const partial=i>0&&i<5;
  const classes=[['hint',n],['give',give],['why',i]].filter(([,k])=>k)
    .map(([cls,k])=>k<5?{cls,...hidden}:partial?{cls,n:k}:{cls,n:k,v:share(k,asks),asks:k});
  const ai={classes,asks:cell(n,asks),giveShare:cell(give,share(give,asks)),giveAsks:cell(give,give),
    refused:cell(give,give),refusedShare:cell(give,1)};
  const checks=3*n+4;
  const seminar=topics.filter(t=>!t.dropShare.hidden&&!t.dropStep.hidden).sort((a,b)=>b.dropShare.v-a.dropShare.v).slice(0,3).map(t=>{
    return {topic:t.topic,title:t.title,step:t.dropStep.v,...STEPS[t.topic],share:t.dropShare};
  });
  return {topics,seminar,ai,row:{week:avail[5-i],active:cell(n,n),checks:cell(n,checks),
    correct:cell(n,share(10+9+2*i+18+2,checks)),aiAsks:ai.asks}};
}
const lessons=Array.from({length:6},(_,i)=>lesson(i));
/* «вспышка» примера: задача — снимок генератора (server/lib/agent/fp/outbreak, example('rasst-zameny',5)) */
const FP={state:'outbreak',outbreak:{topic:'rasst-zameny',title:'Какое расстояние переносить на новый вид',n:9,of:25,minutes:5,
  example:{"text":"Точку A построили на π₄. Что скажешь?","svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 328 320.72\" role=\"img\" aria-label=\"Чертёж к задаче\" font-family=\"'NchGost','NchSerif',serif\" font-weight=\"700\"><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M181.78,13.36L181.78,133.15\" stroke=\"#9dbbe0\" stroke-width=\"0.9\"/><path d=\"M181.78,133.15L89.15,307.36\" stroke=\"#9dbbe0\" stroke-width=\"0.9\"/><path d=\"M97.22,87.35L266.33,87.35\" data-n=\"x_{12}\" stroke=\"#15161a\" stroke-width=\"1.3\"/><path d=\"M186.1,275.11L61.67,208.95\" data-n=\"x_{14}\" stroke=\"#15161a\" stroke-width=\"1.3\"/></g><circle cx=\"181.78\" cy=\"13.36\" r=\"3\" data-n=\"A″\" fill=\"#15161a\"/><circle cx=\"181.78\" cy=\"133.15\" r=\"3\" data-n=\"A′\" fill=\"#15161a\"/><circle cx=\"89.15\" cy=\"307.36\" r=\"3\" data-n=\"A^{IV}\" fill=\"#b02a26\"/><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></g><g text-anchor=\"middle\" stroke=\"#fff\" stroke-width=\"3\" paint-order=\"stroke\" stroke-linejoin=\"round\"><text x=\"195.3\" y=\"18.96\" font-size=\"16\" fill=\"#15161a\">A″</text><text x=\"195.3\" y=\"138.75\" font-size=\"16\" fill=\"#15161a\">A′</text><text x=\"106.67\" y=\"312.96\" font-size=\"16\" fill=\"#b02a26\">A<tspan font-size=\"10.2\" dy=\"-6.1\">IV</tspan></text><text x=\"260.33\" y=\"105.31\" font-size=\"16\" fill=\"#15161a\">x<tspan font-size=\"10.9\" dy=\"4.2\">12</tspan></text><text x=\"103.22\" y=\"104.52\" font-size=\"13.76\" fill=\"#5f6168\">π<tspan font-size=\"9.4\" dy=\"3.6\">1</tspan></text><text x=\"103.22\" y=\"79.8\" font-size=\"13.76\" fill=\"#5f6168\">π<tspan font-size=\"9.4\" dy=\"3.6\">2</tspan></text><text x=\"75.07\" y=\"202.12\" font-size=\"16\" fill=\"#15161a\">x<tspan font-size=\"10.9\" dy=\"4.2\">14</tspan></text><text x=\"188.08\" y=\"263.42\" font-size=\"13.76\" fill=\"#5f6168\">π<tspan font-size=\"9.4\" dy=\"3.6\">1</tspan></text><text x=\"173.52\" y=\"290.8\" font-size=\"13.76\" fill=\"#5f6168\">π<tspan font-size=\"9.4\" dy=\"3.6\">4</tspan></text></g></svg>","options":[{"id":"1","label":"Всё верно"},{"id":"2","label":"От x₁₄ отложили y вместо z"},{"id":"3","label":"От x₁₄ отложили расстояние от A′ до x₁₄"},{"id":"4","label":"Линия связи не ⟂ x₁₄"}],"answer":{"id":"1","label":"Всё верно"},"why":"Линия связи идёт из A′ ⟂ x₁₄, и на ней от x₁₄ откладывают z — расстояние от x₁₂ до A″. Здесь так и сделано."}}};
const groupOf=g=>({gid:g.gid,name:g.name});
function panel(g,w){
  const week=avail.includes(w)?w:avail[0], from=Date.parse(week)-MSK;
  const l=g.initial?lessons[5-avail.indexOf(week)]:null;
  return {group:groupOf(g),k:5,week,from,to:from+WEEK,avail,members:count(g.students.length),
    cohort:g.initial?27:'<5',changed:false,active:l?l.row.active:hidden,topics:l?l.topics:[],seminar:l?l.seminar:[],
    ai:l?l.ai:{classes:[],asks:hidden,giveShare:hidden,giveAsks:hidden,refused:hidden,refusedShare:hidden},
    weeks:g.initial?lessons.map(x=>x.row):[],
    fp:g.initial?FP:{state:'few',outbreak:null}};
}

// Формат CSV и тексты согласия сверяются с server/lib/teacher в тесте.
function toCsv(A){ const out=[['раздел','ключ','метрика','значение','студентов']];
  const add=(sec,key,met,c)=>out.push([sec,key,met,c&&!c.hidden?(c.v==null?'доля скрыта':c.v):'мало данных',c&&!c.hidden?c.n:'']);
  add('период',A.week,'неделя (пн–вс МСК)',{v:A.week,n:''}); add('группа','','вступили с согласием',{v:A.members,n:''});
  add('группа','','активных студентов',A.active);
  A.topics.forEach(t=>{ const name=t.title||t.topic; add('тема',name,'студентов',t.students); add('тема',name,'сверок',t.checks); add('тема',name,'доля верных сверок',t.correct);
    add('тема',name,'подсказок в среднем',t.hints); add('тема',name,'доля брошенных решений',t.dropShare); add('тема',name,'чаще бросают на шаге',t.dropStep);
    t.dropSteps.forEach(s=>add('шаг',name+(s.part?' / '+s.part:'')+' / шаг '+s.step,'бросили на шаге',s)); });
  A.ai.classes.forEach(c=>add('вопросы ИИ',c.cls,'доля вопросов',c));
  add('вопросы ИИ','всего','вопросов',A.ai.asks); add('вопросы ИИ','дай ответ','доля просьб готового ответа',A.ai.giveShare);
  add('вопросы ИИ','дай ответ','просьб готового ответа',A.ai.giveAsks); add('вопросы ИИ','дай ответ','ИИ отклонил',A.ai.refused); add('вопросы ИИ','дай ответ','доля отклонённых',A.ai.refusedShare);
  A.weeks.forEach(w=>{ add('неделя',w.week,'активных студентов',w.active); add('неделя',w.week,'сверок',w.checks); add('неделя',w.week,'доля верных',w.correct); add('неделя',w.week,'вопросов ИИ',w.aiAsks); });
  const q=v=>{ const s=String(v==null?'':v); return /[",;\n\r]/.test(s)||/^[=+\-@]/.test(s)?'"'+s.replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')+'"':s; };
  return '\ufeff'+out.map(r=>r.map(q).join(';')).join('\r\n')+'\r\n'; }

const SEES=['карта трудности по темам и шагам: доля верных сверок, среднее число подсказок, на каком шаге бросают',
  'какие классы вопросов задают Мармеладу (без текста вопросов) и как часто просят готовый ответ',
  'динамику группы по неделям',
  'только числа по группе: любая ячейка, где меньше 5 студентов, скрыта'];
const NOT_SEES=['твоё имя, почту, Telegram и любые данные о тебе лично','тексты твоих вопросов и ответы Мармелада','отдельные события и попытки'];
const LEAVE='Выйти из группы можно в любой момент — тогда твои данные перестанут входить в числа группы.';
/* отдельное согласие на поимённый вид — тот же текст на экране вступления, на странице группы и в API */
const NAMED_SEES=['твоё имя и статус по каждому ДЗ и РК: не начато, в работе, сдано, сверено',
  'на каком шаге ты остановился и когда последний раз занимался',
  'сколько раз ты спрашивал Мармелада и сколько раз просил готовый ответ — только классы вопросов, без текста',
  'ленту твоей работы по шагам и кривую прогресса — с момента вступления в группу'];
const NAMED_NOT=['тексты твоих вопросов Мармеладу и его ответы','почту и Telegram'];
const NAMED_OFF='Галочку можно снять в любой момент на странице группы — ты сразу пропадёшь из поимённого списка и останешься только в общих числах.';
const MSG_NOTE='Если ты сам напишешь преподавателю, он увидит твоё имя, сообщение и прикреплённую задачу — даже без поимённого вида. При выходе из группы переписка удаляется.';

const consent={sees:SEES,notSees:NOT_SEES,leave:LEAVE,cv:'2026-12-20',
  namedSees:NAMED_SEES,namedNot:NAMED_NOT,namedOff:NAMED_OFF,nv:'2026-12-21',msgNote:MSG_NOTE};
const teacher='Преподаватель';
const cols=['dz:ng1','dz:ng2','dz:ng3'];
function student(j,at=since,named=true){
  const uid='s'+j, name='Студент '+String(j).padStart(2,'0');
  return {uid,name,since:at,namedAt:named?at:null,msgs:[],unread:0,readAt:0,left:5};
}
function progress(s){
  const works={}, timeline=[], curve=[];
  const {uid,name,since:at}=s;
  const j=+uid.slice(1), late=j<=3;
  let last=0,hints=0,give=0;
  function log(w,ts,e,data){
    timeline.unshift({w,ts,e,...data});
    const c=works[w]||(works[w]={st:'work',first:ts,last:ts,step:null,hints:0,give:0,checks:0,okn:0});
    last=c.last=ts;
    if(e==='agint'){ hints++; c.hints++; give+=data.give; c.give+=data.give; }
    if(e==='res'){ c.checks++; c.okn+=data.ok; c.st=c.okn?'ok':'done'; }
    if(e==='stp'&&c.st!=='ok') c.step={k:data.k,n:data.n,since:ts};
  }
  if(j<=27){
    lessons.forEach(({row},i)=>{
      if(late&&i===5) return;
      let t=since+i*WEEK+4*DAY+12*3600e3+j*60000;
      const rank=i===5?j-4:j-1;
      const before=timeline.length;
      cols.forEach((w,k)=>{
        if(k===2){
          log(w,t+=60000,'agint',{i:'hint',give:0});
          if(rank<10-i) log(w,t+=60000,'agint',{i:'give',give:1,st:'refuse'});
          else if(rank<10) log(w,t+=60000,'agint',{i:'why',give:0});
        }
        const ok=+(k===2?rank>=row.active.v-10:rank<[18,9+2*i][k]);
        if(k===2) timeline[0].out=ok?'ok':'no';
        log(w,t+=60000,'res',{ok,h:1-ok});
        if(k===2&&rank<9+i) log(w,t+=60000,'stp',{k:4,n:7,m:'dz'});
      });
      curve.push({d:date(t),started:3,done:3,ok:Object.values(works).filter(c=>c.okn).length,act:timeline.length-before});
    });
    // После конца отчётной недели группа вернулась к задаче, кроме первых троих.
    if(!late){
      if(works['dz:ng3'].okn) log('dz:ng3',now,'open',{});
      else log('dz:ng3',now,'stp',{k:4,n:7,m:'dz'});
      curve.push({...curve.at(-1),d:date(now),act:1});
    }
  }
  const idleDays=last?Math.floor((now-last)/DAY):null;
  const row={uid,name,since:at,works,last,hints,give,stuckDays:late?idleDays:0,
    stuckWork:late?'dz:ng3':null,idleDays,manyHints:hints>=12};
  return {row,timeline,curve};
}

// Контрольные замеры: числа и названия выдуманы, настоящие считает только сервер.
const SAMPLE=[['Пример: отрезок на первом виде','мм',1.5,40],['Пример: отрезок на втором виде','мм',1.5,70],['Пример: угол с осью x','°',2,20]];
function control(dz,from,to){
  const rows=[];
  for(let n=from;n<=to;n++) rows.push({variant:n,caught:6,total:10,share:.6,items:SAMPLE.map(([title,unit,tol,base],i)=>(
    {task:'demo',id:'m'+i,title,what:'Выдуманное место замера: здесь будет написано, где приложить линейку или транспортир.',value:base+n%10,unit,tol,finds:['demo']}))});
  return {dz,from,to,rows,quality:{at:Date.now(),sheets:1500,broken:0,ok:99,hit:90,wrong:2,by:Object.fromEntries(['ng1','ng2','ng3','ng5'].map(k=>[k,{ok:99,hit:90,wrong:2}]))}};
}

const groups=[];
function addGroup(name,initial=false){
  const id=String(groups.length+2);
  const g={gid:'gdemo00'+id,name,code:('DEMOAAA'+id).slice(-8),createdAt:initial?since:Date.now(),
    initial,students:initial?Array.from({length:27},(_,i)=>student(i+1)):[],ctrl:null,ann:[]};
  groups.push(g);
  return g;
}
function info(g){
  const c=g.ctrl;
  return {...groupOf(g),code:g.code,createdAt:g.createdAt,members:count(g.students.length),
    ctrl:c&&c.to>Date.now()?{...c,active:c.from<=Date.now()}:null,own:g.own!==false};
}
function send(s,from,text,ctx=null,ts=Date.now()){
  const msg={id:'m'+s.msgs.length,ts,from,text:text.trim(),ctx};
  s.msgs.push(msg);
  s.unread=from==='s'?s.unread+1:0;
  s.left=from==='s'?s.left-1:5;
  return msg;
}
const first=addGroup('НГ-101',true);
send(first.students[0],'s','На четвёртом шаге строю новый вид пирамиды. С какого вида брать расстояние до новой оси?',
  {kind:'dz',dz:'ng3',step:4,of:7},now-3600000);

// Ссылка с кодом открывает пример от лица ещё одного участника.
let joined=null;
function leave(){
  if(joined) joined.students=joined.students.filter(s=>s.uid!=='s28');
  joined=null;
}
async function req(method,path,b={},raw){
  const url=new URL(path,'https://demo.invalid'), q=url.searchParams;
  const g=groups.find(x=>x.gid===(q.get('gid')||b?.gid));
  const uid=q.get('uid')||b?.uid;
  const s=g?.students.find(x=>x.uid===uid);
  const me=joined?.students.find(x=>x.uid==='s28');
  const ctrl=joined&&info(joined).ctrl;
  const active=ctrl?.active?{to:ctrl.to}:null;
  const invitation=groups.find(x=>x.code===(q.get('code')||b?.code));
  const t=Date.now();
  switch(method+' '+url.pathname){
    case 'GET /api/teacher/me':
      return {teacher:true,k:5,ctrl:true,groups:groups.map(x=>({...info(x),
        unread:x.students.reduce((n,u)=>n+u.unread,0),named:x.students.filter(u=>u.namedAt).length}))};
    case 'POST /api/teacher/groups': return {ok:true,group:info(addGroup(b.name))};
    case 'POST /api/teacher/own': g.own=!!b.on; return {ok:true,own:g.own};
    case 'POST /api/teacher/ctrl': {
      const from=Math.max(t-60000,b.from||t);
      if(!b.off&&!(b.minutes>=10&&b.minutes<=360)) throw Error('Длительность — от 10 до 360 минут.');
      if(!b.off&&from>t+14*DAY) throw Error('Начало — не позже чем через 14 дней.');
      g.ctrl=b.off?null:{from,to:from+Math.floor(b.minutes)*60000};
      return {ok:true,ctrl:info(g).ctrl};
    }
    case 'GET /api/teacher/control': return control(q.get('dz'),+q.get('from')||1,+q.get('to')||30);
    case 'GET /api/teacher/panel': return panel(g,q.get('week'));
    case 'GET /api/teacher/export': return new Blob([toCsv(panel(g,q.get('week')))],{type:'text/csv; charset=utf-8'});
    case 'GET /api/teacher/roster': {
      const students=g.students.filter(u=>u.namedAt).map(u=>progress(u).row);
      return {group:groupOf(g),now,cols:g.initial?cols:[],students,manyHints:g.initial?12:10,
        named:students.length,others:count(g.students.length-students.length)};
    }
    case 'GET /api/teacher/student': {
      if(!s?.namedAt) throw Error('Нет согласия на поимённый вид.');
      const {row,timeline,curve}=progress(s);
      return {group:groupOf(g),now,student:{uid,name:s.name,since:s.since,namedAt:s.namedAt},
        works:row.works,timeline,curve,titles:{},events:timeline.length};
    }
    case 'GET /api/teacher/inbox': {
      const threads=g.students.filter(u=>u.msgs.length).map(u=>{
        const m=u.msgs.at(-1);
        return {uid:u.uid,name:u.name,last:m.ts,lastFrom:m.from,unread:u.unread,n:u.msgs.length,named:!!u.namedAt};
      }).sort((a,b)=>b.last-a.last);
      return {group:groupOf(g),threads,ann:g.ann.slice().reverse()};
    }
    case 'GET /api/teacher/thread':
      s.unread=0;
      return {student:{uid,name:s.name,named:!!s.namedAt},msgs:s.msgs};
    case 'POST /api/teacher/msg': return {ok:true,msg:send(s,'t',b.text)};
    case 'POST /api/teacher/announce': {
      const ann={id:'a'+g.ann.length,ts:t,text:b.text.trim()};
      g.ann.push(ann);
      return {ok:true,ann};
    }
    case 'GET /api/group/preview':
      if(!invitation) throw Error('Код группы не найден.');
      return {name:invitation.name,teacher,...consent};
    case 'POST /api/group/join':
      if(!invitation||!b.consent) throw Error('Нужны код группы и согласие.');
      leave();
      joined=invitation;
      joined.students.push(student(28,t,!!b.named));
      return {ok:true,group:{name:joined.name,since:t},named:!!b.named};
    case 'POST /api/group/lid': return me?{ok:true}:{ok:true,group:null};
    case 'POST /api/group/named':
      me.namedAt=b.on?(me.namedAt||t):null;
      return {ok:true,named:me.namedAt?{at:me.namedAt}:null};
    case 'GET /api/group/me': {
      const unread=me?me.msgs.filter(m=>m.from==='t'&&m.ts>me.readAt).length+
        joined.ann.filter(a=>a.ts>=me.since&&a.ts>me.readAt).length:0;
      return {...consent,group:me?{name:joined.name,since:me.since,ctrl:active,named:me.namedAt?{at:me.namedAt}:null,unread}:null};
    }
    case 'GET /api/group/msgs': {
      const ann=joined.ann.map(a=>({...a,unread:a.ts>=me.since&&a.ts>me.readAt}));
      me.readAt=t;
      return {group:{name:joined.name,teacher},msgs:me.msgs,ann,ctrl:active,left:me.left,max:1000,note:MSG_NOTE};
    }
    case 'POST /api/group/msg':
      if(active) throw Error('Идёт контрольная.');
      if(!me.left) throw Error('Подожди ответа преподавателя.');
      return {ok:true,msg:send(me,'s',b.text),left:me.left};
    case 'POST /api/group/leave': {
      const left=!!me;
      leave();
      return {ok:true,left};
    }
    default: throw Error('В примере нет такого запроса.');
  }
}
// Подсказка для первого просмотра берёт только открытые ячейки последних недель.
req.summary=function(gid){
  if(gid!==first.gid) return '';
  const [pyramid,solid]=lessons[5].topics, before=lessons[4].topics[1].correct;
  if([pyramid.dropStep,solid.correct,before].some(c=>c.hidden)) return '';
  return 'За последнюю завершённую неделю. В ДЗ 3 чаще всего останавливались на шаге '+pyramid.dropStep.v+
    '. В ДЗ 2 доля верных сверок выросла с '+Math.round(before.v*100)+'% до '+Math.round(solid.correct.v*100)+
    '%. Во вкладке «Студенты» выберите «Не заходили неделю», чтобы увидеть, кто отстаёт.';
};
window.teacherDemo=req;
})();
