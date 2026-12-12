#!/usr/bin/env node
/* Доступ ночного прохода агента к базе функции (для .github/workflows/agent-nightly.yml). Нужна программа yc с ключом аккаунта развёртывания.
   Дописывает строки KEY=VALUE в файл (аргумент или $GITHUB_ENV): YDB_DOCAPI_ENDPOINT и AGENT_V2 — из текущей версии функции, YDB_KEY_ID / YDB_SECRET — из сейфа Lockbox
   (их же получает функция). Значения ключей перед выводом маскируются (::add-mask::). Ничего не создаёт и не меняет.
   Нет функции, сейфа или прав — пустой вывод и код 0: ночной проход тогда тихо пропускается. */
'use strict';
const {execFileSync}=require('child_process'), path=require('path'), os=require('os');
const YC=process.env.YC||path.join(os.homedir(),'yc','bin','yc');
const NAMES={api:'nachert-club-api', secret:'club-secrets'};
const yc=a=>{ try{ return JSON.parse(execFileSync(YC,a.concat(['--format','json']),{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:120000})||'null'); }catch(e){ return null; } };

function main(){ const out=[], mask=[];
  const v=yc(['serverless','function','version','get-by-tag','--function-name',NAMES.api,'--tag','$latest']), env=(v&&v.environment)||{};
  if(env.YDB_DOCAPI_ENDPOINT) out.push('YDB_DOCAPI_ENDPOINT='+env.YDB_DOCAPI_ENDPOINT);
  out.push('AGENT_V2='+(env.AGENT_V2||''));
  const sec=yc(['lockbox','secret','get','--name',NAMES.secret]), p=sec&&sec.id?yc(['lockbox','payload','get','--id',sec.id]):null;
  (p&&p.entries||[]).forEach(e=>{ if(e.key==='YDB_KEY_ID'||e.key==='YDB_SECRET'){ mask.push(e.text_value); out.push(e.key+'='+e.text_value); } });
  mask.forEach(m=>process.stdout.write('::add-mask::'+m+'\n'));   /* маска — команда раннера в stdout; сами значения — только в файл */
  require('fs').appendFileSync(process.argv[2]||process.env.GITHUB_ENV,out.join('\n')+'\n'); }
if(require.main===module) main();
