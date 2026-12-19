import {opto} from './opto.js'

// All times are audio-clock times. Smooth live knob changes and initialise
// offline renders before their first sample, without ramping up from zero.
export const db=n=>10**(n/20)
// The limiter's attack can pass short overshoots when the player cranks
// several stages. Preserve the stereo waveform linearly up to -0.92 dBFS.
export function guardedOutput(ctx,source){
  const knee=ctx.createWaveShaper()
  knee.curve=Float32Array.from({length:16385},(_,i)=>{
    const x=i/2048-4,a=Math.abs(x)
    return a<=.9?x:Math.sign(x)*(.9+.085*Math.tanh((a-.9)/.085))
  })
  chain(source,gain(ctx,.25),knee,ctx.destination)
}
export function set(param,value,at){
  if(at==null)param.value=value
  else param.setTargetAtTime(value,at,.009)
}
export function gain(ctx,value=1){
  const node=ctx.createGain()
  node.gain.value=value
  return node
}
export function tone(ctx,type,hz,q=.707,level=0){
  const node=ctx.createBiquadFilter()
  node.type=type
  node.frequency.value=hz
  node.Q.value=q
  node.gain.value=level
  return node
}
export function chain(...nodes){
  nodes.reduce((input,output)=>input.connect(output))
  return nodes[0]
}

// A smoothed rectifier follows the pickup, not the amplified signal.
// Gain opens over a 12 dB range so a fading note isn't hard clipped.
export function dynamics(ctx){
  const input=gain(ctx),output=gain(ctx),gated=gain(ctx),dry=gain(ctx)
  const comp=ctx.createDynamicsCompressor(),wet=gain(ctx,0)
  chain(input,gated,dry,output)
  comp.knee.value=12
  const detector=ctx.createWaveShaper(),level=gain(ctx),envelope=tone(ctx,'lowpass',21,-3)
  const gate=ctx.createWaveShaper()
  detector.curve=Float32Array.from({length:1025},(_,i)=>Math.abs(i/512-1))
  gate.curve=Float32Array.from({length:1025},(_,i)=>{
    const x=Math.max(0,Math.min(1,(i/512-1-.125)/.375))
    return x*x*(3-2*x)
  })
  chain(detector,envelope,level,gate)
  let enabled=false,compressed=false,cell=null,parallel,gr=0,active=false
  function update(p,at){
    const on=p.gate>-80
    if(on!==enabled){
      if(on){input.connect(detector);gate.connect(gated.gain)}
      else{input.disconnect(detector);gate.disconnect()}
      enabled=on
    }
    set(gated.gain,on?0:1,at)
    set(level.gain,.25/db(p.gate),at)
    const optical=p.compressor==='opto'
    if(optical&&!cell){
      cell=opto(ctx)
      if(cell){
        gated.connect(cell,0,0)
        input.connect(cell,0,1)
        parallel=gain(ctx,0)
        chain(cell,parallel,output)
        cell.port.onmessage=e=>gr=e.data
      }
    }
    active=optical&&!!cell
    if(cell){
      for(const key of ['threshold','ratio','attack','release','makeup','mix']){
        const value=key==='mix'?p.compMix:p[key]
        set(cell.parameters.get(key),value,at)
      }
      set(parallel.gain,active?1:0,at)
    }
    const standard=!optical&&p.squeeze>0,compat=optical&&!cell
    if(!compressed&&(standard||compat)){
      chain(gated,comp,wet,output)
      compressed=true
    }
    set(comp.threshold,compat?p.threshold:-12-p.squeeze*3,at)
    set(comp.ratio,compat?p.ratio:1+p.squeeze*.68,at)
    set(comp.attack,p.attack/1000,at)
    set(comp.release,p.release/1000,at)
    set(dry.gain,compat?1-p.compMix/100:standard||active?0:1,at)
    set(wet.gain,compat?p.compMix/100*db(p.makeup+.6*p.threshold*(1-1/p.ratio)):standard?db(.84*p.squeeze):0,at)
  }
  return {input,output,update,reduction:()=>active?gr:-comp.reduction}
}

function chorus(ctx,input,output){
  const lfo=ctx.createOscillator(),mod=gain(ctx),tap=ctx.createDelay(.08),wet=gain(ctx)
  tap.delayTime.value=.019
  chain(lfo,mod,tap.delayTime)
  chain(input,tap,wet,output)
  lfo.start()
  return {update(p,at){
    set(lfo.frequency,p.rate,at)
    set(mod.gain,.00065*p.depth,at)
    set(wet.gain,p.chorus/100,at)
  },close(){lfo.stop();input.disconnect(tap);wet.disconnect()}}
}
function delay(ctx,input,output){
  const tap=ctx.createDelay(1.05),filter=tone(ctx,'lowpass',3900),loop=gain(ctx),wet=gain(ctx)
  chain(input,tap,filter,wet,output)
  chain(filter,loop,tap)
  return {update(p,at){
    set(tap.delayTime,p.delayTime/1000,at)
    set(loop.gain,p.feedback/100,at)
    set(wet.gain,p.delay/100,at)
  },close(){input.disconnect(tap);loop.disconnect();wet.disconnect()}}
}
// Four damped combs and two all-pass diffusers. The loop loss is specified
// by the requested time for each reflection to decay by 60 dB.
function reverb(ctx,input,output){
  const sum=gain(ctx),wet=gain(ctx)
  const send=gain(ctx),pre=ctx.createDelay(.21)
  const low=tone(ctx,'highpass',80,-3),high=tone(ctx,'lowpass',6000,-3)
  chain(input,send,pre,low,high)
  const taps=[.0297,.0371,.0411,.0437].map(seconds=>{
    const tap=ctx.createDelay(.14),damp=tone(ctx,'lowpass',4500),loop=gain(ctx)
    chain(high,tap,damp,sum)
    chain(damp,loop,tap)
    return {seconds,tap,damp,loop}
  })
  chain(sum,tone(ctx,'allpass',530,1),tone(ctx,'allpass',1830,1),wet,output)
  // Short reflections start just after the pre-delay.
  chain(high,gain(ctx,.55),sum)
  return {update(p,at){
    const size={room:.68,plate:1,hall:2.04}[p.ambience]
    set(send.gain,1,at)
    set(pre.delayTime,p.preDelay/1000,at)
    set(low.frequency,p.verbHP,at)
    set(high.frequency,Math.min(ctx.sampleRate*.49,p.verbLP),at)
    for(const {tap,damp,loop,seconds} of taps){
      const duration=seconds*size
      set(tap.delayTime,duration,at)
      set(loop.gain,.001**(duration/p.decay),at)
      set(damp.frequency,(p.ambience==='plate'?11800:9000)*.816**p.damping,at)
      damp.Q.value=-3
    }
    set(wet.gain,p.reverb/200,at)
  },decay(at){set(send.gain,0,at)},close(){
    input.disconnect(send)
    for(const {loop} of taps)loop.disconnect()
    wet.disconnect()
  }}
}

// Bypassed FX don't run feedback loops or oscillators. Throw away the delay
// lines on transport stop so seeking never resurrects the previous passage.
export function effects(ctx){
  const input=gain(ctx)
  let output=input
  const pedals=Object.entries({chorus,delay,reverb}).map(([key,create])=>{
    const before=output,after=output=gain(ctx)
    const dry=gain(ctx)
    chain(before,dry,after)
    let unit
    function stop(){unit?.close();unit=null}
    function update(p,at){
      if(key==='reverb'){
        set(dry.gain,1-p.reverb/100,at)
        if(!p.reverb&&p.trails==='on')return unit?.decay(at)
      }
      if(!p[key])return stop()
      if(!unit){unit=create(ctx,before,after);at=null}
      unit.update(p,at)
    }
    return {update,stop}
  })
  return {input,output,update(p,at){for(const pedal of pedals)pedal.update(p,at)},
    stop(){for(const pedal of pedals)pedal.stop()}}
}
