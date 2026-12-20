/* Карточка системы (tools/card/make.js → docs/agent/SYSTEM-CARD.md) и реестр рисков (docs/agent/RISKS.md):
   повторяемость сборки, целые ссылки на файлы, флаги карточки = флаги кода, карточка актуальна. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), path=require('path');
const C=require('../../tools/card/make.js');
const rd=f=>fs.readFileSync(path.join(C.ROOT,f),'utf8');

test('сборка повторяема при заданных дате, коммите и хеше кода',()=>{
  const o={date:'2026-01-01', commit:'abc', codeHash:'0'.repeat(64)};
  const a=C.build(o), b=C.build(o);
  assert.equal(a,b);
  assert.match(a,/\| дата сборки \| 2026-01-01 \|/);
  assert.match(a,/`abc`/);
});

test('все ссылки на файлы в карточке, реестре рисков и памятке существуют',()=>{
  for(const f of [C.OUT, C.RISKS, 'docs/agent/OVERSIGHT.md']){ const t=rd(f);
    assert.ok((t.match(/`(server|tools|docs|lk|tests|\.github)\//g)||[]).length>=5, f+': ссылок на файлы почти нет');
    assert.deepEqual(C.badRefs(t),[],f+': битые ссылки'); }
  assert.deepEqual(C.badRefs('`server/lib/no-such-file.js:1`').length,1,'проверка ссылок ловит несуществующий файл');
  assert.deepEqual(C.badRefs('`server/lib/llm-gate.js:99999`').length,1,'и несуществующую строку');
});

test('реестр рисков: ≥ 15 пунктов, у каждого все поля, мера со ссылкой на код или тест',()=>{
  const rows=rd(C.RISKS).split('\n').filter(l=>/^\| \d+ \|/.test(l));
  assert.ok(rows.length>=15,'пунктов '+rows.length);
  for(const r of rows){ const c=r.split(/(?<!\\)\|/).slice(1,-1).map(s=>s.trim());
    assert.equal(c.length,7,'7 полей: '+r.slice(0,60));
    c.forEach((x,i)=>assert.ok(x.length>0,'пустое поле '+i+': '+r.slice(0,60)));
    assert.match(c[2],/^(низк|сред|выс)/); assert.match(c[3],/^(низк|сред|выс)/);
    assert.match(c[6],/разработчик|оператор|ответственный|преподаватель/,'владелец — роль'); }
  const withRef=rows.filter(r=>/`(server|tools|\.github|tests)\/[^`]+`/.test(r)).length;
  assert.ok(withRef>=rows.length-2,'мера без ссылки на код у '+(rows.length-withRef)+' пунктов');
});

test('флаги: каждый флаг кода описан, лишних описаний нет; в карточке — все',()=>{
  const d=C.flagDiff();
  assert.deepEqual(d.missing,[],'флаги без описания в tools/card/flags.js');
  assert.deepEqual(d.stale,[],'описаны, но в коде нет');
  const card=rd(C.OUT);
  for(const k of d.found.keys()) assert.ok(card.includes('| `'+k+'` |'),'нет в карточке: '+k);
  assert.ok(d.found.size>=60,'флагов найдено '+d.found.size);
});

test('новый флаг в коде без описания → сборка карточки падает',()=>{
  const extra=[{file:'server/lib/agent/x.js', text:"const on=/^1$/.test(String(env.AGENT_TOTALLY_NEW||''));\n/* AGENT_ONLY_IN_COMMENT */"}];
  const d=C.flagDiff(extra);
  assert.deepEqual(d.missing,['AGENT_TOTALLY_NEW'],'флаг из комментария не считается');
});

test('карточка актуальна (make.js --check: без блока сборки и номеров строк)',()=>{
  const r=require('child_process').spawnSync(process.execPath,[path.join(C.ROOT,'tools/card/make.js'),'--check'],{encoding:'utf8'});
  assert.equal(r.status,0,(r.stderr||'')+(r.stdout||''));
  /* сравнение терпит сдвиг строк, но не смену факта */
  assert.equal(C.norm('`server/lib/pii.js:4` x'),C.norm('`server/lib/pii.js:9` x'));
  assert.notEqual(C.norm('a `server/lib/pii.js:4`'),C.norm('b `server/lib/pii.js:4`'));
});

test('без сети и моделей: сборка не трогает fetch',()=>{
  const f=global.fetch; let n=0; global.fetch=()=>{ n++; throw new Error('сеть'); };
  try{ C.build({date:'2026-01-01', commit:'x', codeHash:'0'}); }finally{ global.fetch=f; }
  assert.equal(n,0);
});
