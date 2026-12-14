const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
let time=1000,frames=[],sounds=[],buzz=[],buffers=0;
const settings={};
const noop=()=>{};
function el(){
 const children={};
 return {clientWidth:360,style:{setProperty:noop},dataset:{},classList:{add:noop,toggle:noop},
   querySelector:k=>children[k]??=el(),addEventListener(k,f){this[k]=f},appendChild:noop,setAttribute:noop};
}
class AudioContext {
 sampleRate=44100;
 createBuffer(_,length){buffers++;return {getChannelData:()=>new Float32Array(length)}}
 createBufferSource(){return {playbackRate:{},connect:noop,start(){sounds.push(this.playbackRate.value)}}}
 createGain(){return {gain:{},connect:noop}}
}
const env={performance:{now:()=>time},localStorage:{getItem:k=>settings[k]},innerWidth:360,
 navigator:{vibrate:ms=>buzz.push(ms)},document:{createElement:el},AudioContext,
 clearTimeout:noop,setTimeout:noop,requestAnimationFrame:f=>frames.push(f)};
env.window=env;
vm.runInNewContext(fs.readFileSync(__dirname+'/../new/feedback.js','utf8'),env);
vm.runInNewContext(fs.readFileSync(__dirname+'/../new/ring.js','utf8'),env);
function advance(n){for(let i=0;i<n;i++){time+=16;frames.splice(0).forEach(f=>f(time))}}
const host=el(),ring=env.RING.mount(host,{items:Array.from({length:89},(_,n)=>({n}))});
const stage=host.querySelector('.rg-stage');
assert.equal(sounds.length,0);
ring.by(1);advance(100);assert.equal(ring.cur,1);
stage.wheel({deltaX:95,deltaY:0,preventDefault:noop});advance(5);
assert.equal(ring.cur,2);assert.deepEqual(buzz,[6,6]);
assert.equal(sounds.length,0);assert.equal(buffers,0);
env.MarmaladeFX.open();env.MarmaladeFX.open();
assert.equal(sounds.length,1);assert.deepEqual(buzz,[6,6,10]);
advance(10);
env.MarmaladeFX.step();env.MarmaladeFX.step();
assert.equal(sounds.length,2);assert.equal(buffers,2);
assert.deepEqual(buzz,[6,6,10,6]);
settings.snd_off='1';advance(50);
env.MarmaladeFX.step();env.MarmaladeFX.open();env.MarmaladeFX.tick();
assert.equal(sounds.length,2);assert.deepEqual(buzz.slice(4),[6,10,6]);
settings.mm_haptic_off='1';settings.snd_off='0';advance(20);
env.MarmaladeFX.tick();env.MarmaladeFX.step();
assert.equal(buzz.length,7);assert.equal(sounds.length,3);
env.document.hidden=true;advance(50);env.MarmaladeFX.open();assert.equal(sounds.length,3);
console.log('OK');
