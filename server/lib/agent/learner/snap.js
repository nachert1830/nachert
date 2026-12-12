/* Модель ученика — снимки свёртки (долгая память: ученик учится годами, журнал растёт; читать его целиком каждый ход нельзя).
   Снимок = состояние fold по событиям с t < cut, известным к моменту at (двойное время: recorded_at ≤ at, не закрытым к at).
   Чтение: снимок + хвост журнала (query ag_ev по h = sid, r > ISO(cut − 1)) — O(хвост), а не O(журнал).
   ИНВАРИАНТ: fold(снимок) + хвост ≡ fold(весь журнал). Его ломают только события, пришедшие поздно (t < cut, а узнали после at),
   и закрытие (invalidate) уже свёрнутого факта. Оба пути идут через learner.record / invalidate и увеличивают счётчик «поздних»
   ag_cfg 'late|<sid>' (сначала запись события, потом счётчик). Строитель читает счётчик ДО чтения журнала и кладёт его в снимок;
   при чтении счётчик ≠ снимку → снимок не используется (полная свёртка и новый снимок). Позднее событие: t ≤ момент записи − lag;
   cut = момент чтения − 2·lag (запись события, начатая раньше чтения строителем, не успевает «спрятаться» под cut).
   Хранение: ag_snap (h = sid): строка 'meta' {gen, parts, cut, at, late, fp, n, last, bytes} и части 'p.<gen>.<i>' — JSON состояния без
   калибровочного S.log, deflate + base64, по PART знаков (ограничение размера строки документной таблицы). Новое поколение пишется
   целиком до meta, старое удаляется после. fp — отпечаток версии модели, параметров и графа: сменились — снимок не годится. */
'use strict';
const zlib=require('zlib'), crypto=require('crypto');
const TABLE='ag_snap', CFG='ag_cfg', VERSION=1, PART=180000;
const iso=t=>new Date(t).toISOString();
/* r события = ISO(t)#случайное; r > afterOf(cut) ⇔ t ≥ cut (cut — целое, мс) */
const afterOf=cut=>iso(cut-1)+'$';
const lateKey=sid=>'late|'+sid;

function fingerprint(params,graphId){ return 'v'+VERSION+'.'+crypto.createHash('sha256').update(JSON.stringify(params)+'|'+String(graphId||'')).digest('hex').slice(0,16); }

/* состояние → строка для хранения (без S.log: он нужен только офлайн-калибровке по fold) */
function encode(S){ const log=S.log; S.log=undefined; try{ return JSON.stringify(S); } finally{ S.log=log; } }
const pack=json=>zlib.deflateRawSync(Buffer.from(json,'utf8'),{level:6}).toString('base64');
const unpack=b64=>zlib.inflateRawSync(Buffer.from(b64,'base64')).toString('utf8');
const parse=json=>{ const S=JSON.parse(json); S.log=[]; return S; };

async function late(store,sid){ const x=await store.get(CFG,lateKey(sid)); return x&&+x.v||0; }
const bump=(store,sid)=>store.incr(CFG,lateKey(sid),'v',1);
const meta=(store,sid)=>store.get(TABLE,{h:sid,r:'meta'});

/* кэш процесса: sid → {gen, json} (функция живёт недолго, но ходы одного ученика часто попадают в тот же экземпляр) */
function cache(max){ const m=new Map(); max=max||64;
  return {get(sid,gen){ const x=m.get(sid); if(!x||x.gen!==gen) return null; m.delete(sid); m.set(sid,x); return x.json; },
    set(sid,gen,json){ m.delete(sid); m.set(sid,{gen,json}); while(m.size>max) m.delete(m.keys().next().value); },
    drop(sid){ m.delete(sid); }, clear(){ m.clear(); }}; }

/* прочитать состояние снимка (null — части потеряны или битые) */
async function read(store,sid,M,C){ const hit=C&&C.get(sid,M.gen); if(hit) return parse(hit);
  try{ const parts=await Promise.all(Array.from({length:M.parts},(_,i)=>store.get(TABLE,{h:sid,r:'p.'+M.gen+'.'+i})));
    if(parts.some(p=>!p||typeof p.b!=='string')) return null;
    const json=unpack(parts.map(p=>p.b).join('')); if(C) C.set(sid,M.gen,json); return parse(json); }
  catch(e){ return null; } }

/* записать снимок: части нового поколения → meta → удалить части прошлого поколения */
async function write(store,sid,json,m,C){ const prev=await meta(store,sid), b=pack(json);
  const gen=Math.max(0,Math.round(m.at)).toString(36)+crypto.randomBytes(3).toString('hex'), parts=Math.max(1,Math.ceil(b.length/PART));
  for(let i=0;i<parts;i++) await store.put(TABLE,{h:sid,r:'p.'+gen+'.'+i,b:b.slice(i*PART,(i+1)*PART)});
  const M={h:sid,r:'meta',gen,parts,cut:m.cut,at:m.at,late:m.late,fp:m.fp,n:m.n,last:m.last,bytes:b.length};
  await store.put(TABLE,M); if(C) C.set(sid,gen,json);
  if(prev&&prev.gen&&prev.gen!==gen) for(let i=0;i<(prev.parts|0);i++){ try{ await store.del(TABLE,{h:sid,r:'p.'+prev.gen+'.'+i}); }catch(e){} }
  return M; }

/* все строки снимков ученика (для forget) */
async function drop(store,sid,C){ const rows=await store.query(TABLE,String(sid)); for(const x of rows) await store.del(TABLE,{h:x.h,r:x.r});
  try{ await store.del(CFG,lateKey(sid)); }catch(e){} if(C) C.drop(sid); return rows.length; }

module.exports={TABLE,CFG,VERSION,PART,afterOf,lateKey,fingerprint,encode,pack,unpack,parse,late,bump,meta,cache,read,write,drop};
