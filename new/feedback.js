/* Original UI sounds, mono PCM. Render once per context, never allocate samples per detent. */
(function(){
'use strict';
function synth(kind,rate){
  const bell=kind==='open';
  const step=kind==='step';
  const data=new Float32Array(Math.ceil(rate*(bell ? 1.15 : step ? .125 : .033)));
  const tau=2*Math.PI;
  let seed=72681;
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
  }else if(step){
    // A single damped pulse with a soft attack and a gentle pitch drop.
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      data[i]=(1-Math.exp(-t/.004))*(.064*Math.sin(tau*(233*t+1.55*(1-Math.exp(-t/.018))))*Math.exp(-t/.024)
        +.015*Math.sin(tau*392*t)*Math.exp(-t/.014));
    }
  }else{
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      data[i]=(1-Math.exp(-t/.00025))*(
        .096*Math.sin(tau*795*t)*Math.exp(-t/.0046)+
        .068*Math.sin(tau*1640*t)*Math.exp(-t/.0027)+
        .028*(seed/2147483648-1)*Math.exp(-t/.0015));
    }
  }
  const fade=Math.ceil(rate*(bell ? .055 : .004));
  for(let i=0;i<fade;i++) data[data.length-1-i]*=i/fade;
  return data;
}
let ctx,cache={},lastOpen=-Infinity,lastTick=-Infinity;
function off(k){try{return localStorage.getItem(k)==='1';}catch(_){return false;}}
function unlock(){
  if(document.hidden||off('snd_off')) return;
  try{
    if(!ctx||ctx.state==='closed'){
      ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
      cache={};
    }
    if(ctx.state==='suspended'||ctx.state==='interrupted') ctx.resume().catch(()=>{});
  }catch(_){}
}
function sound(kind,gain,pitch){
  if(!ctx||off('snd_off')||ctx.state==='closed') return;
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
    src.onended=()=>{src.disconnect();volume.disconnect();};
    src.start();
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
function tick(index){
  const now=performance.now(),dt=now-lastTick;
  if(document.hidden||dt<46) return;
  lastTick=now;
  pulse('tick');
  const speed=Math.min(1,85/dt);
  sound('tick',.86-.36*speed,1+.055*speed+.012*(index%3-1));
}
let lastStep=-Infinity;
function step(){
  const now=performance.now();
  if(document.hidden||off('snd_off')||now-lastStep<85) return;
  lastStep=now; unlock(); sound('step',1,1);
}
window.MarmaladeFX={unlock,open,tick,step};
})();
