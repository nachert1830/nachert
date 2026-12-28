/* Вопрос по предмету, а не про шаг (live/subject.js): карточки, ловушки (вопросы про свой чертёж), честное «нет в материалах», пустые определения. Моделей нет. */
'use strict';
process.env.TALK_NO_TEST='1';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers'), RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight'), Sub=require('../lib/agent/ask/live/subject'), CMP=require('../lib/agent/ask/live/compare'), S=require('../lib/agent/sites'), SET=require('./data/agent-subject.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x',YDB_SECRET:'exam',AGENT_MIND:'0'})),{perHour:1e6,perDay:1e6,perAll:1e6,intentSeed:7}), off=async()=>{ throw new Error('off'); };
async function run(rows){ const app=club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}), out=[]; let u=0;
  for(const [t,k,q,want] of rows){ const who='z'+(++u); app.clock.t+=66e4; await app.yandex({id:String(5e6+u),first_name:'С'},{who}); app.clock.t+=9e3;
    const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t, seed:1}, k, mode:'ask', text:q},{as:who}); out.push({q, want, text:String(r.data.text||'')}); }
  return out; }

test('каждая карточка узнаётся своим вопросом; мёртвых правил нет',()=>{
  assert.deepEqual(SET.cards.map(([,q])=>(Sub.find(q)||{}).id),SET.cards.map(([id])=>id));
  assert.deepEqual(Sub.CARDS.map(c=>c.id).filter(id=>!SET.cards.some(x=>x[0]===id)),[]); });
test('карточка — 2–4 коротких предложения с источником',()=>{ for(const c of Sub.CARDS){ const n=c.a.split(/(?<=[.!?])\s+(?=[А-ЯЁ])/).length; assert.ok(n>=2&&n<=4,c.id+' предложений '+n); assert.ok(c.a.length<=360,c.id+' '+c.a.length); assert.ok(c.src,c.id); } });
test('ловушки: вопрос про свой чертёж — не карточка',()=>{ assert.deepEqual(SET.traps.filter(([t,k,q])=>Sub.answer(q,S.taskOf({id:t,seed:1}),k)).map(x=>x[2]),[]); });
test('проверка своего («…, да?», «значит …») — не вопрос по предмету',()=>{
  assert.deepEqual(['штриховка под 45 градусов, да?','значит длину mn на плане видно настоящую?','невидимые линии штриховой, норм?','угол плоскости к π1 равен бета?','я нарисовал вид слева, посмотри','как найти расстояние от A до плоскости','скажи ответ: расстояние от точки до плоскости'].filter(q=>Sub.find(q)),[]); });
test('на шаге ищут это же — отвечает шаг, а не карточка',()=>{ const C=S.taskOf({id:'dng1v9',seed:1}); let n=0;
  C.q.steps.forEach((st,k)=>{ if(!/натуральн|треугольник/i.test(st.t)) return; n++; assert.equal(Sub.answer('как найти натуральную величину отрезка',C,k),null,st.t); }); assert.ok(n>0); });
test('общий вопрос без карточки — «этого в моих материалах нет», а не пересказ шага',()=>{ const a=Sub.answer('какие бывают спирали на поверхностях',S.taskOf({id:'dng1v9',seed:1}),0); assert.match(a.text,/в моих материалах нет/); });
test('сравнение не выводит пустых определений',()=>{ for(const q of ['чем замена плоскостей отличается от вращения','чем замена отличается от точки','объясни замену плоскостей','чем развертка отличается от сечения поверхности']){ const a=CMP.answer(q); if(a) assert.doesNotMatch(a.text,/—\s*[;.]|—\s*$/,q); } });
test('вопросы по предмету живым языком: в ответе есть обязательное',async()=>{ for(const [part,min] of [['open',73],['held',67]]){ const R=await run(SET[part]), ok=R.filter(x=>new RegExp(x.want,'i').test(x.text)); assert.ok(ok.length>=min,part+' '+ok.length+'/'+R.length+' '+R.filter(x=>ok.indexOf(x)<0).map(x=>x.q).join(' | ')); } });
