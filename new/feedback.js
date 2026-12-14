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
// Motion preferences control animation. Tactile feedback has its own opt-out.
function telegram(){
  const app=window.Telegram?.WebApp;
  if(!app?.HapticFeedback||!['ios','android','android_x'].includes(app.platform)) return null;
  if(app.isVersionAtLeast&&!app.isVersionAtLeast('6.1')) return null;
  return app.HapticFeedback;
}
function appleTouch(){
  return !navigator.vibrate && !telegram() &&
    (/iPhone|iPod|iPad/.test(navigator.userAgent||'') ||
      (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
}
let label=null, retryUntil=0;
function pulse(kind,ms){
  if(document.hidden||off('mm_haptic_off')) return false;
  try{
    const h=telegram();
    if(h){
      if(kind==='selection') h.selectionChanged();
      else h.impactOccurred(kind==='step'?'soft':'light');
      return true;
    }
  }catch(_){} // A stale bridge must not prevent the browser fallback.
  try{
    if(typeof navigator.vibrate==='function'){
      // Touch activation can arrive on pointerup, after the first drag frame.
      const ok=navigator.vibrate(ms)!==false;
      retryUntil=!ok&&kind==='selection' ? performance.now()+180 : 0;
      return ok;
    }
    if(!appleTouch()) return false;
    // Older iOS versions only. New WebKit may ignore programmatic switches.
    if(!label){
      const sw=document.createElement('input');
      sw.type='checkbox';
      if(!('switch' in sw)) return false;
      sw.setAttribute('switch',''); sw.tabIndex=-1;
      label=document.createElement('label');
      label.setAttribute('aria-hidden','true');
      label.style.cssText='position:fixed;left:-100px;top:0;opacity:0;pointer-events:none';
      label.addEventListener('click',e=>e.stopPropagation());
      label.appendChild(sw); document.body.appendChild(label);
    }
    label.click();
    return true;
  }catch(_){return false;}
}
function release(){
  if(retryUntil>performance.now()) pulse('selection',16);
  retryUntil=0;
}
function open(){
  const now=performance.now();
  if(document.hidden||navigator.userActivation?.hasBeenActive===false||now-lastOpen<650) return;
  lastOpen=now;
  unlock(); pulse('light',16); sound('open',1,1);
}
function tick(){
  const now=performance.now();
  const gap=now-lastTick;
  if(document.hidden||gap<43) return;
  lastTick=now;
  pulse('selection',gap<90?11:16);
}
let lastStep=-Infinity;
function step(){
  const now=performance.now();
  if(document.hidden||now-lastStep<85) return;
  lastStep=now;
  pulse('step',18);
  if(!muted()){ unlock(); sound('step',1,1); }
}
window.MarmaladeFX={open,tick,step,silence,release,appleTouch};
})();
