/* Волна W4 (e8-back «Оглянись назад»): new/back.js.
   node --test tests/wave-w4.test.js
   Строка — только при LABC.on('e8-back') === true и только на верной сверке «Решу сам»; иначе '' (сегодняшний сайт). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const src=f=>fs.readFileSync(path.join(__dirname,'..','new',f),'utf8');
function load(LABC){ const sb={ document:{ addEventListener(){}, getElementById:()=>null, head:{appendChild(){}} } };
  sb.self=sb; sb.window=sb; if(LABC!==undefined) sb.LABC=LABC; vm.createContext(sb); vm.runInContext(src('back.js'),sb); return sb; }
const helper=(arm,log)=>({ on:id=>arm[id]==='on', pick:id=>arm[id]||'off', ev:(e,o)=>{ if(log) log.push([e,o]); } });
const T={id:'perp',wb:[[79,'№ 79: квадрат без преобразования'],[22,'№ 22: перпендикулярный отрезок'],[38,'№ 38: перпендикуляр к плоскости']]};
const cur=o=>Object.assign({mode:'try',self:true,sq:{steps:[{},{},{}]},seed:123456,k:2},o||{});

test('строка только при LABC.on(e8-back) === true; нет помощника / нет записи / off / ошибка / не строго true → пусто', ()=>{
  const h=L=>load(L).BKUI.html(cur(),'perp',T);
  assert.equal(h(),'','нет LABC');
  assert.equal(h({}),'','нет LABC.on');
  assert.equal(h(helper({'e8-back':'off'})),'','ветвь off');
  assert.equal(h({pick:()=>null,on:()=>false,ev(){}}),'','нет записи');
  assert.equal(h({on(){ throw new Error('x'); },ev(){}}),'','помощник бросил ошибку');
  assert.equal(h({on:()=>1,ev(){}}),'','не строго true');
  assert.equal(h(helper({'e3-plan':'plan'})),'','включён другой эксперимент');
  assert.match(h(helper({'e8-back':'on'})),/Где ещё работает этот приём\?/);
});
test('только на верной сверке «Решу сам»: ошибка, «Смотрю», нет задачи, нет темы — пусто', ()=>{
  const B=load(helper({'e8-back':'on'})).BKUI;
  assert.equal(B.html(cur({self:false}),'perp',T),'','неверная сверка (там H1)');
  assert.equal(B.html(cur({self:null}),'perp',T),'','ещё не сверено');
  assert.equal(B.html(cur({mode:'watch'}),'perp',T),'','«Смотрю»');
  assert.equal(B.html(cur({sq:null}),'perp',T),'','нет задачи');
  assert.equal(B.html(cur(),'',T),'','нет темы');
  assert.equal(B.html(null,'perp',T),'','нет CUR');
  assert.equal(B.html(cur({lab:{seed:123456,open:false,n:1}}),'perp',T),'','верный повтор того же варианта после ошибки (H1)');
  assert.match(B.html(cur({seed:5,lab:{seed:123456}}),'perp',T),/Где ещё/,'новый вариант после старой ошибки — строка есть');
});
test('текст ответа — из T.wb; без wb — только вопрос; кнопка — data-snew (тот же механизм, что «Другая задача этого типа»)', ()=>{
  const B=load(helper({'e8-back':'on'})).BKUI;
  assert.equal(B.where(T),'В рабочей тетради — № 79: квадрат без преобразования; № 22: перпендикулярный отрезок; № 38: перпендикуляр к плоскости.');
  assert.equal(B.where({}),''); assert.equal(B.where(null),''); assert.equal(B.where({wb:'x'}),'');
  const h=B.html(cur(),'perp',T);
  assert.match(h,/<b>Где ещё работает этот приём\?<\/b> В рабочей тетради — № 79/);
  assert.match(h,/<button type="button" class="bkw-go" data-snew data-bkw-go[^>]*>Попробовать на другом варианте<\/button>/);
  const h2=B.html(cur({seed:7}),'tsph',{});
  assert.match(h2,/<b>Где ещё работает этот приём\?<\/b><\/p>/);
  assert.ok(!/rk3-q|rk3-hint/.test(h),'класс не должен включать режим вопроса (hasQ в solHTML)');
});
test('событие показа: back {t, sd base36, k} — раз на вариант; нажатие — a:go с темой и вариантом из кнопки', ()=>{
  const log=[], sb=load(helper({'e8-back':'on'},log)); let click=null; sb.document.addEventListener=(t,f)=>{ click=f; };
  vm.runInContext(src('back.js'),sb);
  const B=sb.BKUI, C=cur();
  B.html(C,'perp',T); B.html(C,'perp',T);
  assert.equal(log.length,1); assert.deepEqual(JSON.parse(JSON.stringify(log[0])),['back',{t:'perp',sd:(123456).toString(36),k:2}]);
  B.html(cur({seed:99}),'perp',T); assert.equal(log.length,2);
  const attrs={'data-bkw-t':'perp','data-bkw-sd':'2n9c','data-bkw-k':'2'}, btn={getAttribute:k=>attrs[k]!=null?attrs[k]:null};
  click({target:{closest:s=>s==='[data-bkw-go]'?btn:null}});
  assert.deepEqual(JSON.parse(JSON.stringify(log[2])),['back',{t:'perp',sd:'2n9c',a:'go',k:2}]);
  click({target:{closest:()=>null}}); assert.equal(log.length,3,'клик мимо — без события');
});
test('index.html: подключение и точка вызова S4 ниже карточки плана H2; класс bkw- не задет правилами сайта', ()=>{
  const html=src('index.html');
  assert.match(html,/<script src="back\.js\?v=1" defer><\/script><!-- S4: W4 e8-back -->/);
  const i=html.indexOf('txt+=LABUI.planHTML(CUR)'), j=html.indexOf('txt+=BKUI.html(CUR,id,T)'), k=html.indexOf('data-snew>Другая задача этого типа');
  assert.ok(i>0&&j>i&&k>j,'порядок: план H2 → строка W4 → «Другая задача этого типа»');
  assert.match(html,/\/\* S4: W4 e8-back[^\n]*if\(window\.BKUI&&tr&&last&&rev&&CUR\.self===true\) txt\+=BKUI\.html\(CUR,id,T\);/);
  assert.ok(!/bkw/.test(html.replace(/back\.js|BKUI|W4 e8-back/g,'')),'bkw встречается в index.html');
  for(const f of fs.readdirSync(path.join(__dirname,'..','new')).filter(f=>/\.(css|js)$/.test(f)&&f!=='back.js'))
    assert.ok(!/bkw/.test(src(f)),'bkw встречается в new/'+f);
});
