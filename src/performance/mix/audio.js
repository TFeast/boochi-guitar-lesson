import {chain,db,effects,gain,set as ramp,tone} from '../guitar/effects.js'
import {tracks} from './settings.js'

const room={ambience:'room',preDelay:14,verbHP:110,verbLP:7200,damping:3,decay:1.25,trails:'on'}

// Moving one fader shouldn't restart ramps on every other strip and filter.
const targets=new WeakMap()
function set(param,value,at){
  if(targets.get(param)===value)return
  targets.set(param,value)
  ramp(param,value,at)
}

// Link both channels with a rectified envelope. A native compressor on just
// one instrument would shift its transients by 6 ms against the other players.
// Above -22 dB the gain curve approaches 4:1 at the full setting.
const rectify=Float32Array.from({length:1025},(_,i)=>Math.abs(i/512-1))
const reduction=Float32Array.from({length:8193},(_,i)=>{
  const level=(i/4096-1)*4
  return level<=.08?0:(.08/level)**.75-1
})
function compressor(ctx,input,output){
  const rect=ctx.createWaveShaper(),curve=ctx.createWaveShaper()
  rect.curve=rectify
  curve.curve=reduction
  const envelope=tone(ctx,'lowpass',18,-6),amount=gain(ctx,0)
  envelope.channelCountMode='explicit'
  envelope.channelCount=1
  chain(input,gain(ctx,.25),rect,envelope,curve,amount,output.gain)
  return amount.gain
}

function strip(ctx,master){
  // Upmix a mono mic to identical L/R before the stereo balance control.
  // Otherwise even a centred StereoPanner attenuates it by 3 dB.
  const input=gain(ctx),pan=ctx.createStereoPanner(),output=gain(ctx)
  input.channelCountMode='explicit'
  input.channelCount=2
  const low=tone(ctx,'lowshelf',110),mid=tone(ctx,'peaking',1000,.85),high=tone(ctx,'highshelf',6000)
  const dynamics=gain(ctx),fx=effects(ctx)
  chain(input,low,mid,high,dynamics,fx.input)
  chain(fx.output,pan,output)
  let amount,wet=0,cleanup
  function update(p,muted,at){
    set(low.gain,p.low??0,at)
    set(mid.gain,p.mid??0,at)
    set(high.gain,p.high??0,at)
    if(!master&&(p.comp||amount)){
      amount??=compressor(ctx,high,dynamics)
      set(amount,(p.comp??0)/100,at)
    }
    if(wet!==(p.reverb??0)){
      clearTimeout(cleanup)
      wet=p.reverb??0
      fx.update({...room,reverb:wet},at)
      if(!wet)cleanup=setTimeout(fx.stop,1500)
    }
    set(pan.pan,(p.pan??0)/100,at)
    set(output.gain,muted||p.mute||p.db<=-60?0:db(p.db??0),at)
  }
  function stop(){
    clearTimeout(cleanup)
    fx.stop()
  }
  function reset(){
    stop()
    if(wet)fx.update({...room,reverb:wet})
  }
  return {input,output,update,reset,dispose(){stop();input.disconnect();output.disconnect()}}
}

// Scale into and back out of a fixed stereo ceiling without lookahead.
// At 0 dB bypass the shaper entirely so WAV export can normalise overs.
const ceiling=Float32Array.from({length:8193},(_,i)=>{
  const x=i/2048-2,a=Math.abs(x)
  return a<=.95?x:Math.sign(x)*(.95+.05*Math.tanh((a-.95)/.05))
})
function limiter(ctx,input,main){
  const dry=gain(ctx),wet=gain(ctx,0)
  chain(input,dry,main)
  let drive,trim,last=0
  function update(level,at){
    if(last===level)return
    last=level
    set(dry.gain,level<0?0:1,at)
    set(wet.gain,level<0?1:0,at)
    if(!level)return
    const max=db(level)
    if(!drive){
      const limit=ctx.createWaveShaper()
      limit.curve=ceiling
      drive=gain(ctx,.5/max)
      trim=gain(ctx,max)
      chain(input,drive,limit,trim,wet,main)
      return
    }
    // Ramp both gains exponentially so they stay reciprocal. Independent
    // linear ramps would boost quiet signals during a large ceiling change.
    for(const [param,target] of [[drive.gain,.5/max],[trim.gain,max]]){
      const start=param.value
      param.cancelScheduledValues(at)
      param.setValueAtTime(start,at)
      param.exponentialRampToValueAtTime(target,at+.018)
    }
  }
  return {update,dispose(){dry.disconnect();wet.disconnect()}}
}

// Only tap the audio graph while the console is actually polling it.
function tap(ctx,source){
  const split=ctx.createChannelSplitter(2)
  source.connect(split)
  const samples=new Float32Array(2048)
  const channels=[0,1].map(i=>{
    const meter=ctx.createAnalyser()
    meter.fftSize=samples.length
    split.connect(meter,i)
    return meter
  })
  function peak(meter){
    meter.getFloatTimeDomainData(samples)
    let value=0
    for(let i=0;i<samples.length;i++)value=Math.max(value,Math.abs(samples[i]))
    return value
  }
  return {read:()=>channels.map(peak),close(){source.disconnect(split);split.disconnect()}}
}

export function createMix(ctx,main,mix,offline=false,meterSpeech=false){
  const channels={},inputs={},master=strip(ctx,true)
  // Keep the original band compressor's timing and unity preset. Spoken
  // dialogue bypasses this compressor, but follows the main strip and solos.
  const band=ctx.createDynamicsCompressor()
  band.knee.value=5
  band.attack.value=.002
  band.release.value=.13
  band.connect(master.input)
  for(const role of tracks){
    const ch=channels[role]=strip(ctx,false)
    inputs[role]=ch.input
    ch.output.connect(band)
  }
  inputs.speech=gain(ctx)
  inputs.speech.connect(master.input)
  const limit=limiter(ctx,master.output,main)
  let initial=true
  function update(value){
    const at=initial?null:ctx.currentTime
    initial=false
    const solo=tracks.some(key=>value?.[key]?.solo)
    for(const role of tracks){
      const p=value?.[role]??{}
      channels[role].update(p,solo&&!p.solo,at)
    }
    set(inputs.speech.gain,solo?0:1,at)
    const p=value?.master??{},comp=p.comp??50
    set(band.threshold,-6*(comp/50)**1.5,at)
    set(band.ratio,1+comp/10,at)
    master.update(p,false,at)
    limit.update(p.limiter??0,at)
  }
  update(mix)
  const all=[...Object.values(channels),master]
  let taps,timer
  function untap(){
    clearTimeout(timer)
    if(taps)for(const [,t] of taps)t.close()
    taps=null
  }
  function meters(){
    if(offline||ctx.state!=='running')return {}
    if(!taps){
      taps=[...tracks,'master'].map(k=>[k,tap(ctx,k==='master'?main:channels[k].output)])
      if(meterSpeech)taps.push(['speech',tap(ctx,inputs.speech)])
    }
    clearTimeout(timer)
    timer=setTimeout(untap,1000)
    return Object.fromEntries(taps.map(([key,t])=>[key,t.read()]))
  }
  function dispose(){
    untap()
    for(const ch of all)ch.dispose()
    inputs.speech.disconnect()
    band.disconnect()
    limit.dispose()
  }
  return {inputs,update,meters,stop(){for(const ch of all)ch.reset()},dispose}
}
