/* Мармелад-2, безопасность (практики медицины и авиации; разведка и источники — docs/agent/SAFETY.md):
     warn      — ранняя тревога (аналог NEWS2): шкала риска «бросит / провалит РК» → уровни эскалации (warn.js);
     triage    — триаж навыков до РК: вес × пробел × время (triage.js) → coach.route ({triage:1});
     blackbox  — чёрный ящик инцидентов без текста и ПДн, ночная сводка (blackbox.js; разбор — tools/agent/incidents.js);
     preflight — чек-лист перед выпуском политики (preflight.js; скрипт — tools/agent/preflight.js);
     breaker   — «не навреди»: авто-откат вмешательства при вреде группе (breaker.js).
   Всё за флагами, по умолчанию выключено. Флаг, меняющий поведение агента для студента (GATED), включается по умолчанию или из окружения
   (AGENT_SAFETY=warn,triage) только при штампе пройденного чек-листа в STAMPS; без штампа — live() его не включит.
   blackbox и breaker поведение для студента не меняют (журнал и откат к прежнему) — им штамп не нужен. */
'use strict';
const PF=require('./preflight');
const MECH=Object.freeze(['warn','triage','blackbox','breaker']);
const GATED=Object.freeze(['warn','triage']);
const FLAGS=Object.freeze({warn:0, triage:0, blackbox:0, breaker:0});
/* штампы чек-листа: {flag: {at, ok, fail, src}} — пишутся только по итогу tools/agent/preflight.js */
const STAMPS=Object.freeze({});
/* привязка штампа к сборке (аудит S2): code — sha256 кода server/lib/agent (*.js, *.json; без этого файла — в нём сами штампы),
   flags — sha256 набора флагов выпуска AGENT_* (как в .github/workflows/club.yml). Код или флаги другие — штамп не действует. */
const BUILD_FLAGS=Object.freeze(['AGENT_V2','AGENT_SHARE','AGENT_HOLD','AGENT_OUT','AGENT_BRIDGE','AGENT_BREAKER','AGENT_SAFETY','AGENT_NAV','AGENT_ENGAGE']);
const sha=x=>require('crypto').createHash('sha256').update(x).digest('hex');
function flagsHash(env){ env=env||{}; return sha(JSON.stringify(BUILD_FLAGS.map(k=>[k,String(env[k]==null?'':env[k]).trim()]))); }
let CODE=null;
function codeHash(){ if(CODE) return CODE; const fs=require('fs'), path=require('path'), root=path.join(__dirname,'..'), self=path.resolve(__filename), h=require('crypto').createHash('sha256');
  const walk=(dir,rel)=>{ for(const f of fs.readdirSync(dir).sort()){ const p=path.join(dir,f), r=rel?rel+'/'+f:f; if(f.startsWith('.')) continue;
    if(fs.statSync(p).isDirectory()) walk(p,r); else if(/\.(js|json)$/.test(f)&&path.resolve(p)!==self){ h.update(r+'\0'); h.update(fs.readFileSync(p)); h.update('\0'); } } };
  walk(root,''); return CODE=h.digest('hex'); }
/* штамп действует: пройден (gate пересчитан), снят с этого кода и этих флагов */
function bound(st,env){ return !!(st&&st.ok&&st.r&&PF.gate(st.r).ok&&st.code===codeHash()&&st.flags===flagsHash(env||process.env)); }
const stamped=(f,env)=>GATED.indexOf(f)<0||bound(STAMPS[f],env);
/* для двойника и тестов: явное включение (как policy/engage.js → flags) */
const flags=over=>{ const f=Object.assign({},FLAGS); for(const k of Object.keys(over||{})) if(MECH.indexOf(k)>=0) f[k]=over[k]?1:0; return f; };
/* для живого сервера: окружение AGENT_SAFETY, но только флаги со штампом; заблокированные — в blocked */
function live(env){ const want=String((env||process.env).AGENT_SAFETY||'').split(/[,\s]+/).filter(k=>MECH.indexOf(k)>=0), f=Object.assign({},FLAGS), blocked=[];
  for(const k of Object.keys(f)) if(f[k]&&!stamped(k,env||process.env)){ f[k]=0; blocked.push(k); }
  for(const k of want){ if(stamped(k,env||process.env)) f[k]=1; else blocked.push(k); }
  return {flags:f, blocked}; }
module.exports={MECH, GATED, FLAGS, STAMPS, stamped, flags, live, BUILD_FLAGS, flagsHash, codeHash, bound,
  warn:require('./warn'), triage:require('./triage'), blackbox:require('./blackbox'), preflight:PF, breaker:require('./breaker')};
