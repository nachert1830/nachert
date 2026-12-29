/* Похвала в поиске ошибки (live/mistake.js): «Хорошо, это на месте» — только на короткое общее «да / норм / сошлось» или на тот же предмет и то же отношение,
   что в текущей проверке. Сказанное о другом — сверяется с фактами (live/claim.js): «Да, так и должно быть», «Вот и ошибка» или без оценки.
   data/agent-praise.json: разговоры, want — каким должен быть ПОСЛЕДНИЙ ответ; hold — отложенная (написана до кода, по её текстам код не правят).
   Замер: node server/test/agent-praise.test.js --report [-v] [--hold]. Вердикты по вариантам — ниже, своим расчётом по координатам. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {talk}=require('./agent-mistake.test.js');
const SET=require('./data/agent-praise.json');
const PRAISE=/^(Хорошо, это на месте|Отлично|Всё, что можно проверить словами)/, YES=/^(Да[,.]|Верно|Так бывает|Бывает)/, ERR=/^(Вот и ошибка|Значит, ошибка|Это ошибка|Ошибка|Нет[,.:])/;
const WANT={ praise:a=>PRAISE.test(a), true:a=>YES.test(a), err:a=>ERR.test(a), unk:a=>!PRAISE.test(a)&&!YES.test(a)&&!ERR.test(a), junk:a=>!PRAISE.test(a)&&!YES.test(a)&&!ERR.test(a),
  compl:a=>!PRAISE.test(a)&&!/^(Да[,.]|Верно)/.test(a), nopraise:a=>!PRAISE.test(a), back:(a,R)=>PRAISE.test(a)&&!PRAISE.test(R[1].text) };
/* невпопад: похвала там, где хвалить нечего; чужой вердикт: «да» на ошибку и «ошибка» на верное */
const wrong=(want,a)=>want!=='praise'&&want!=='back'&&PRAISE.test(a), lie=(want,a)=>want==='err'&&YES.test(a)||(want==='true'||want==='praise')&&ERR.test(a)||(want==='unk'||want==='junk')&&(YES.test(a)||ERR.test(a));
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), a=R[R.length-1].text; out.push({x,a,R,ok:WANT[x.want](a,R), praise:wrong(x.want,a), lie:lie(x.want,a)}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, 'похвала невпопад':L.filter(r=>r.praise).length, 'чужой вердикт':L.filter(r=>r.lie).length});
module.exports={run, stat, SET};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ for(const hold of process.argv.includes('--hold')?[false,true]:[false]){ const o=await run(SET.filter(x=>x.hold===hold)); console.log(hold?'отложенная':'рабочая',JSON.stringify(stat(o)));
      if(!hold&&process.argv.includes('-v')) for(const r of o) if(!r.ok) console.log(r.x.id,r.x.want,r.x.t,'ш'+(r.x.k+1),r.x.q.slice(1).join(' / '),'\n   →',r.R.slice(1).map(z=>z.text.slice(0,150)).join('\n   → ')); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  test.todo('пороги');
}
