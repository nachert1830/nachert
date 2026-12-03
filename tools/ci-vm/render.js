/* Собрать user-data машины проверки: cloud-init.yaml + setup.sh (с токеном) + idle.sh. node render.js <token> <owner/repo> <раннеров> > user-data.yaml */
'use strict';
const fs=require('fs'), path=require('path'), rd=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const [token,repo,n]=process.argv.slice(2);
if(!/^[A-Za-z0-9_-]{20,200}$/.test(token||'')) { console.error('токен регистрации раннера: буквы, цифры, _ и -'); process.exit(2); }
if(!/^[\w.-]+\/[\w.-]+$/.test(repo||'')) { console.error('репозиторий: owner/name'); process.exit(2); }
const N=Math.max(1,Math.min(6,parseInt(n,10)||3));
const ind=s=>s.replace(/\n$/,'').split('\n').map(l=>'      '+l).join('\n');
const setup=rd('setup.sh').replace("TOKEN='__TOKEN__'","TOKEN='"+token+"'").replace("REPO='__REPO__'","REPO='"+repo+"'").replace("N='__N__'","N='"+N+"'");
process.stdout.write(rd('cloud-init.yaml').replace('__IDLE__',ind(rd('idle.sh'))).replace('__SETUP__',ind(setup)));
