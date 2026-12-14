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
ring.by(1);advance(100);assert.equal(ring.cur,1);assert.equal(sounds.length,1);
stage.wheel({deltaX:95,deltaY:0,preventDefault:noop});advance(5);
assert.equal(ring.cur,2);assert.equal(sounds.length,2);
env.MarmaladeFX.open();env.MarmaladeFX.open();assert.equal(sounds.length,3);
assert.deepEqual(buzz,[6,6,10]);assert.equal(buffers,2);
settings.snd_off='1';advance(20);env.MarmaladeFX.tick(3);assert.equal(sounds.length,3);assert.equal(buzz.length,4);
settings.mm_haptic_off='1';settings.snd_off='0';advance(20);
env.MarmaladeFX.tick(4);env.MarmaladeFX.tick(5);
assert.equal(sounds.length,4);assert.equal(buzz.length,4);assert.equal(buffers,2);
env.document.hidden=true;advance(50);env.MarmaladeFX.open();assert.equal(sounds.length,4);
env.document.hidden=false;
env.MarmaladeFX.step();env.MarmaladeFX.step();
assert.equal(sounds.length,5);assert.equal(buffers,3);
advance(20);settings.snd_off='1';env.MarmaladeFX.step();
assert.equal(sounds.length,5);
console.log('OK');
