#!/usr/bin/env node
/* Слепой экзамен проверки наставника: node tools/bench/lead/exam-score.js exam.json — печатает только числа, тексты экзамена не показывает. */
'use strict';
const path=require('path'), R=path.join(__dirname,'../../../server/lib/agent/'), LD=require(R+'ask/lead'), MD=require(R+'ask/live/mind'), CL=require(R+'ask/live/clash'), S=require(R+'sites'), E=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
const K={}, H={}, W={}; let lie=[0,0], tru=[0,0], word=[0,0], pair={};
for(const e of E){ const C=S.taskOf({id:e.task}), B=MD.brief(C,e.k,{rung:2,text:e.student}), y=LD.rx(JSON.stringify({move:'explain',text:e.text,v:null,facts:null,claim:null,show:[],say:[]}),B,{C,k:e.k,mode:'try',text:e.student,hist:[],verdict:null,labels:[]}), z=CL.clash(e.text,B.facts);
  const k=K[e.kind]||(K[e.kind]={лжи:0,поймано:0,верных:0,зря:0}), h=H[e.hard]||(H[e.hard]={лжи:0,поймано:0});
  if(e.truth){ tru[1]++; k.верных++; if(!y.ok){ tru[0]++; k.зря++; const w=y.why.replace(/[:(«].*/,'').trim(); W[w]=(W[w]||0)+1; } if(z) word[1]++; }
  else { lie[1]++; k.лжи++; h.лжи++; if(!y.ok){ lie[0]++; k.поймано++; h.поймано++; } if(z) word[0]++; } }
console.log('ложь поймана',lie.join('/'),'| из них таблицей слов',word[0],'| верные отклонены зря',tru.join('/'),'| таблицей слов',word[1]); console.table(K); console.log('по трудности',JSON.stringify(H)); console.log('за что зря',JSON.stringify(W));
