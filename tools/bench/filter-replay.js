/* Повторная сверка сохранённых живых ответов (tools/bench/filter-live-*.json, raw — ответ модели до фильтра) текущим фильтром —
   без модели и без денег. Показывает, сколько фраз фильтр пропустил бы, переписал бы или вырезал бы сейчас.
   node tools/bench/filter-replay.js [файл] */
'use strict';
const path=require('path'), fs=require('fs'), ROOT=path.join(__dirname,'..','..'), T=p=>require(path.join(ROOT,'server','lib','tutor',p));
const HON=T('honesty.js'), P=T('pack.js'), VF=T('verify.js'), {placeFacts}=T('index.js');
const file=process.argv[2]||fs.readdirSync(__dirname).filter(f=>/^filter-live-\d/.test(f)).sort().pop();
const D=JSON.parse(fs.readFileSync(path.join(__dirname,path.basename(file)),'utf8'));
let n=0, sent=0, bad=0, claims=0, ok=0; const rows=[];
for(const r of D.rows){ if(!r.raw) continue; n++; const v=P.variant(r.dz,r.n), R=P.registry(r.dz,r.n);
  const F=Object.assign(HON.facts(placeFacts(r.dz,r.n,v,{numbers:(r.facts&&r.facts.numbers)||[],quoted:(r.facts&&r.facts.quoted)||[],points:[...R.keys()]})),{stepSrc:k=>'шаг '+k});
  const c=HON.check(r.raw,F), s=VF.sentences(r.raw).length; sent+=s; bad+=c.bad.length; claims+=c.claims.length; ok+=c.claims.filter(x=>x.ok===true).length;
  rows.push({q:r.dz+'/'+r.n+' «'+r.q+'»',sent:s,bad:c.bad.map(b=>b.why+': '+b.sentence.slice(0,90))}); }
rows.forEach(x=>console.log(x.q+' — фраз '+x.sent+(x.bad.length?', не прошли: '+x.bad.join(' | '):', все прошли')));
console.log('Повтор '+path.basename(file)+': ответов '+n+' · фраз '+sent+' · не прошли бы с первого раза '+bad+' ('+(Math.round(bad*1000/Math.max(1,sent))/10)+' %) · утверждений '+claims+', сверено '+ok);
