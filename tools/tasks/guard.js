/* Защита очереди задач (docs/tasks): pull request строителя [S…] и проверяющего [P…] меняет только свои файлы и не ослабляет тесты.
   Имя ветки не важно (Codex называет ветки сам) — задача узнаётся по коду в начале названия PR.
     TITLE='[S1] …' node tools/tasks/guard.js <база>      check(title, files) → [замечания]; files — [{s:'A|M|D|R', f:путь}] */
'use strict';
const S=[/^lk\/teacher\//,/^server\/lib\/mm\/aliases\.json$/,/^lk\/tests\/teacher-[\w.-]+\.js$/,/^server\/test\/mm-aliases\.test\.js$/,
  /^new\/fp-(ui|find|map)\.js$/,/^new\/fp-(demo|poster)\.html$/,/^server\/lib\/agent\/fp\/find\.js$/,/^server\/test\/agent-fp-find\.test\.js$/,/^tests\/fp-[\w.-]+\.test\.js$/];   /* S6–S10: экраны «отпечатка ошибки» */
const P=[/^tests\/second\/(?!dump\.js$|site-answers\.json$)/,/^server\/test\/second-[\w.-]+\.test\.js$/,/^docs\/tasks\/reports\//];
const KEEP=/(^|\/)(lab|ask)[^/]*\.json$|\.env$|\.pem$|\.key$/i;   /* выгрузки студентов и ключи — никогда */
function check(title,files){ const m=/^\s*\[([SP])(\d{1,2})(?:[ .-][^\]]*)?\]/i.exec(String(title||'')), out=[];
  if(!m) return ['В начале названия PR нужен код задачи: [S1] … или [P1] … (docs/tasks/README.md).'];
  const own=m[1].toUpperCase()==='S'?S:P;
  if(!files.length) out.push('В PR нет изменений.');
  for(const {s,f} of files){
    if(KEEP.test(f)) out.push('Такой файл в открытый репозиторий класть нельзя: '+f);
    else if(!own.some(r=>r.test(f))) out.push('Чужой файл: '+f+' — опиши нужную правку в тексте PR, её сделает Claude.');
    else if(s==='D'&&/test/.test(f)) out.push('Тест удалён: '+f); }
  return out; }
module.exports={check};
if(require.main===module){ const base=process.argv[2]||'origin/main', cp=require('child_process');
  const raw=cp.execFileSync('git',['diff','--no-renames','--name-status','-z',base+'...HEAD'],{encoding:'utf8'}).split('\0').filter(Boolean), files=[];
  for(let i=0;i<raw.length;i+=2) files.push({s:raw[i][0],f:raw[i+1]});
  const bad=check(process.env.TITLE,files); if(bad.length){ console.error(bad.join('\n')); process.exit(1); } console.log('Границы задачи соблюдены, файлов: '+files.length); }
