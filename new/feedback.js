/* Original UI sounds, mono PCM. Render once per context, never allocate samples per detent. */
(function(){
'use strict';
function synth(kind,rate){
  const bell=kind==='open';
  const data=new Float32Array(Math.ceil(rate*(bell ? 1.15 : .158)));
  const tau=2*Math.PI;
  if(bell){
    // Slow consonant bloom. No metallic high partials.
    for(const [f,delay,amp,decay] of [
      [110,0,.055,.24],[164.81,.008,.066,.26],[220,.017,.062,.25],
      [277.18,.049,.047,.23],[329.63,.068,.044,.23],[415.3,.102,.024,.18],
      [493.88,.132,.016,.17],[330.42,.169,.014,.20],[220.6,.208,.011,.18]
    ]){
      for(let i=Math.ceil(rate*delay);i<data.length;i++){
        const t=i/rate-delay;
        const a=amp*(1-Math.exp(-t/.024))*Math.exp(-t/decay);
        data[i]+=a*Math.sin(tau*f*(t-.0009*(1-Math.exp(-t/.038))));
      }
    }
  }else{
    // Rounded onset, stable pitch and a quiet fifth. No impact noise.
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      const env=(1-Math.exp(-t/.009))**2*Math.exp(-t/.031);
      data[i]=env*(.064*Math.sin(tau*261.63*t)+.014*Math.sin(tau*392*t));
    }
  }
  const fade=Math.ceil(rate*(bell ? .055 : .004));
  for(let i=0;i<fade;i++) data[data.length-1-i]*=i/fade;
  return data;
}
const playing=new Set();
let ctx,cache={},lastOpen=-Infinity,lastTick=-Infinity;
function off(k){try{return localStorage.getItem(k)==='1';}catch(_){return false;}}
function muted(){return window.SND ? window.SND.off() : off('snd_off');}
function silence(){
  for(const src of playing){try{src.stop();}catch(_){}}
  playing.clear();
}
function unlock(){
  if(document.hidden||muted()) return;
  try{
    if(!ctx||ctx.state==='closed'){
      ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
      cache={};
    }
    if(ctx.state==='suspended'||ctx.state==='interrupted') ctx.resume().catch(()=>{});
  }catch(_){}
}
function sound(kind,gain,pitch){
  if(!ctx||muted()||ctx.state==='closed') return;
  try{
    if(!cache[kind]){
      const samples=synth(kind,ctx.sampleRate);
      const buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      cache[kind]=buffer;
    }
    const src=ctx.createBufferSource(), volume=ctx.createGain();
    src.buffer=cache[kind]; src.playbackRate.value=pitch;
    volume.gain.value=gain;
    src.connect(volume); volume.connect(ctx.destination);
    src.onended=()=>{playing.delete(src);src.disconnect();volume.disconnect();};
    src.start(); playing.add(src);
  }catch(_){}
}
function pulse(pattern){
  if(off('mm_haptic_off')||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  try{
    if(typeof FX!=='undefined'&&FX.buzz) FX.buzz(pattern);
    else navigator.vibrate?.(pattern==='light'?10:6);
  }catch(_){}
}
function open(){
  const now=performance.now();
  if(document.hidden||navigator.userActivation?.hasBeenActive===false||now-lastOpen<650) return;
  lastOpen=now;
  unlock(); pulse('light'); sound('open',1,1);
}
function tick(){
  const now=performance.now();
  if(document.hidden||now-lastTick<46) return;
  lastTick=now;
  pulse('tick');
}
let lastStep=-Infinity;
function step(){
  const now=performance.now();
  if(document.hidden||now-lastStep<85) return;
  lastStep=now;
  pulse('tick');
  if(!muted()){ unlock(); sound('step',1,1); }
}
window.MarmaladeFX={open,tick,step,silence};
})();
