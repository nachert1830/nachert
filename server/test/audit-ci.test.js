/* Аудит п.10–11: проверки выкладки (club.yml) и единый источник флагов выпуска агента (.github/agent-flags.env). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const GH=path.join(__dirname,'..','..','.github'), W=n=>fs.readFileSync(path.join(GH,'workflows',n),'utf8');

test('club.yml: тесты по одному файлу, lk/** в paths, нет YC_SA_KEY — ошибка, финальный push с pull --rebase и повтором',()=>{
  const y=W('club.yml');
  assert.match(y,/node --test --test-concurrency=1 server\/test\/\*\.test\.js/);
  assert.match(y,/paths:\s*\[[^\]]*'lk\/\*\*'/); assert.match(y,/'\.github\/agent-flags\.env'/);
  assert.match(y,/::error::Развёртывание не выполнено[^\n]*\n\s*exit 1|::error::Развёртывание не выполнено[^\n]*exit 1/); assert.doesNotMatch(y,/::warning::Развёртывание пропущено/);
  assert.match(y,/git pull --rebase origin/); assert.match(y,/for i in 1 2 3 4/);
  assert.doesNotMatch(y,/Автозапуск по пушу отключён/); });
test('pages.yml: комментарий не утверждает, что автозапуска нет',()=>{ const y=W('pages.yml'); assert.doesNotMatch(y,/только ручной запуск: в закрытом репозитории Actions не стартуют/); assert.match(y,/site\.yml|pull\.yml/); });

const KEYS=['AGENT_SHARE','AGENT_HOLD','AGENT_OUT','AGENT_CHAIN','AGENT_BRIDGE','AGENT_BREAKER','AGENT_SAFETY','AGENT_NAV','AGENT_HELP'];
test('флаги выпуска агента — один файл .github/agent-flags.env; в club / nightly / canary они не заданы заново и файл подключён шагом',()=>{
  const F=Object.fromEntries(fs.readFileSync(path.join(GH,'agent-flags.env'),'utf8').split('\n').map(l=>l.replace(/#.*/,'').trim()).filter(Boolean).map(l=>{ const i=l.indexOf('='); return [l.slice(0,i),l.slice(i+1)]; }));
  for(const k of KEYS) assert.ok(k in F,'в agent-flags.env нет '+k);
  assert.ok(+F.AGENT_SHARE>=0&&+F.AGENT_SHARE<=100); assert.ok(+F.AGENT_HOLD>=0&&+F.AGENT_HOLD<=50);
  for(const n of ['club.yml','agent-nightly.yml','agent-canary.yml']){ const y=W(n);
    assert.match(y,/agent-flags\.env[^\n]*GITHUB_ENV|GITHUB_ENV[^\n]*agent-flags\.env/,n+': шаг подключения файла флагов');
    for(const k of KEYS) assert.doesNotMatch(y,new RegExp('^\\s+'+k+':','m'),n+': '+k+' задан заново — источник один (agent-flags.env)'); } });
