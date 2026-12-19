import {toneAt} from '../lead/tones.js'
import {eqHz,patch} from './settings.js'
import {rhythmVoice} from './rhythm-voice.js'
import {twinMics} from './speaker.js'
import {db,set,gain,tone,chain,dynamics,effects} from './effects.js'

export function drive(ctx,amount){
  const node=ctx.createWaveShaper()
  node.curve=Float32Array.from({length:4097},(_,i)=>Math.tanh(amount*(i/2048-1)))
  node.oversample='2x'
  return node
}
// Bias the two preamp stages in opposite directions. Remove the DC
// between stages so strong low strings do not pin the following stage.
function triode(ctx,amount,bias){
  const node=ctx.createWaveShaper()
  const zero=Math.tanh(bias)
  node.curve=Float32Array.from({length:8193},(_,i)=>
    (Math.tanh((i/4096-1)*amount+bias)-zero)/(1+Math.abs(zero)))
  node.oversample='4x'
  return node
}
function speaker(ctx,lead){
  // Short mono cabinet reflections. The direct tap has no predelay.
  const ir=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.013),ctx.sampleRate)
  const a=ir.getChannelData(0)
  a[0]=1
  for(const [ms,g] of [[.31,-.18],[.64,.15],[1.12,-.12],[1.74,.095],[2.69,-.073],[4.7,.052],[7.3,-.034],[11,.021]])
    a[Math.round(ms*(lead?1:1.14)*ctx.sampleRate/1000)]=g
  const cab=ctx.createConvolver()
  cab.normalize=false
  cab.buffer=ir
  return cab
}
// Only the lead has scripted footswitch cues. Re-arm those cues relative to
// the transport clock when the user releases an override mid-performance.
function pedalBoard(ctx,input,output,lead){
  let start=0,cursor=0,rate=1,events=[],driveMode,boostMode,cleanTrim
  function schedule(now,when,from,instant){
    const {enabled}=toneAt(events,from)
    const controls=[input.gain,output.gain]
    const levels=()=>{
      const cut=driveMode==='auto'&&!enabled.DRIVE
      const boost=boostMode==='auto'?enabled.BOOST:boostMode==='on'
      const lift=cut?1.65*db(cleanTrim&&boost?cleanTrim-1:cleanTrim):1
      return [cut?.009:1,lift*(boost?1.24:1)]
    }
    let current=levels()
    for(const [i,param] of controls.entries()){
      param.cancelScheduledValues(now)
      if(instant)param.setValueAtTime(current[i],when)
      else set(param,current[i],when)
    }
    for(const {time,effect,on} of events){
      if(time<=from)continue
      enabled[effect]=on
      const at=when+(time-from)/rate,next=levels()
      for(const [i,param] of controls.entries()){
        if(next[i]===current[i])continue
        // The clean level compensates for the lower input. Never apply
        // it to the saturated tail still inside the amp. On the return
        // trip remove that compensation before bringing drive back up.
        if(effect==='DRIVE'){
          const rising=next[i]>current[i]
          const begin=rising?at+.004:Math.max(when,at-.008)
          const end=rising?at+.021:at+.001
          param.setValueAtTime(current[i],begin)
          param.exponentialRampToValueAtTime(next[i],end)
        }else{
          param.setValueAtTime(current[i],Math.max(when,at-.004))
          param.linearRampToValueAtTime(next[i],at+.004)
        }
      }
      current=next
    }
  }
  return {
    start(when,from,speed,cues=[]){
      start=when;cursor=from;rate=speed;events=lead?cues:[]
      schedule(ctx.currentTime,when,from,true)
    },
    update({pedal,boost,amp,stomp},at){
      // Compensate the SD1's insertion loss during the automatic clean
      // passages only. Manual bypass and constant drive keep their levels.
      const trim=lead&&amp==='freeman'&&stomp==='sd1'?10:0
      if(driveMode===pedal&&boostMode===boost&&cleanTrim===trim)return
      cleanTrim=trim
      driveMode=pedal;boostMode=boost
      const now=ctx.currentTime,t=Math.max(now,start)
      schedule(now,t,cursor+(t-start)*rate,at==null||t>now)
    }
  }
}

// The reference controls retain the original rack at unity. Bypass goes
// around the stompbox only. A clean amp also bypasses both biased triodes.
export function guitarAmp(ctx,role,out,initial){
  const lead=role==='lead'
  const rhythm=lead?null:rhythmVoice(ctx)
  const input=gain(ctx),output=gain(ctx),pedals=pedalBoard(ctx,input,output,lead)
  const pickup=tone(ctx,'highshelf',2050),body=tone(ctx,'peaking',470,.77),roll=tone(ctx,'highshelf',1180)
  const volume=gain(ctx),dyn=dynamics(ctx),fx=effects(ctx)
  const bus=chain(volume,pickup,body,roll,dyn.input)
  const boost=gain(ctx),saturation=gain(ctx),pedalLevel=gain(ctx),bypass=gain(ctx)
  const toneControl=tone(ctx,'highshelf',1350),trim=tone(ctx,'highpass',lead?122:104)
  const overdrive=drive(ctx,lead?15:11)
  const pre=gain(ctx),warm=gain(ctx),clean=gain(ctx),cut=tone(ctx,'highpass',lead?130:108)
  chain(dyn.output,trim,tone(ctx,'lowshelf',360,.7,-4),tone(ctx,'peaking',920,.72,5.5),input,
    saturation,overdrive,toneControl,pedalLevel,pre)
  chain(dyn.output,bypass,pre)
  chain(pre,tone(ctx,'highpass',95),tone(ctx,'lowpass',4800),triode(ctx,lead?3.9:3.3,.31),
    tone(ctx,'highpass',68),tone(ctx,'peaking',1450,.85,2.2),triode(ctx,lead?2.9:2.45,-.22),warm,cut)
  chain(pre,clean,cut)
  const lows=tone(ctx,'lowshelf',248),mids=tone(ctx,'peaking',790,.85),highs=tone(ctx,'highshelf',2270)
  const presence=tone(ctx,'peaking',3610,1.15),resonance=tone(ctx,'peaking',123,1.06)
  chain(cut,output,lows,mids,highs,presence,resonance,boost)
  const direct=gain(ctx),cabLevel=gain(ctx),sum=gain(ctx)
  const near=gain(ctx),dual=twinMics(ctx,near,sum)
  const bottom=tone(ctx,'lowshelf',238),cone=tone(ctx,'peaking',2120,1.24),top=tone(ctx,'highshelf',3250)
  const air=tone(ctx,'lowpass',4270),proximity=tone(ctx,'lowshelf',360),axis=tone(ctx,'highshelf',2540)
  chain(boost,tone(ctx,'peaking',255,.94,-3.4),tone(ctx,'peaking',lead?1750:2050,.92,3.6),
    tone(ctx,'peaking',2650,1.5,2.1),speaker(ctx,lead),near,
    tone(ctx,'peaking',5350,1.65,-5.5),tone(ctx,'peaking',1160,1.4,-1.8),
    bottom,cone,top,proximity,axis,tone(ctx,'lowpass',5000),tone(ctx,'lowpass',5480),cabLevel,sum)
  chain(boost,direct,sum)
  const bands=eqHz.map(hz=>tone(ctx,'peaking',Math.min(hz,ctx.sampleRate*.497),1.37))
  const hpf=tone(ctx,'highpass',0),lpf=tone(ctx,'lowpass',ctx.sampleRate*.5),eqOutput=gain(ctx)
  const master=gain(ctx)
  chain(sum,air,...(rhythm?.post??[]),hpf,...bands,lpf,eqOutput,fx.input)
  chain(fx.output,master,out)
  function shape(kind){
    const amount=lead?15:11
    overdrive.curve=Float32Array.from({length:4097},(_,i)=>{
      const x=(i/2048-1)*amount
      if(kind==='dist')return Math.max(-1,Math.min(1,x*2.8))
      if(kind==='fuzz')return Math.tanh(9*x)*(x<0?.62:1)
      if(kind==='sd1')return x<0?.76*Math.tanh(x*1.45):Math.tanh(x*.93)
      return Math.tanh(x)
    })
  }
  let current,stopped=false
  function update(p,at=ctx.currentTime){
    if(p===current)return
    const v=(node,value)=>set(node.gain,value,at)
    const [bright,weight]={stage:[0,0],bridge:[4.5,-2],both:[1,1],neck:[-5,3]}[p.pickup]
    v(volume,(p.volume/10)**1.65);v(pickup,bright);v(body,weight);v(roll,(p.tone-10)*2.3)
    dyn.update(p,at)
    rhythm?.update?.(p,at)
    pedals.update(p,at)
    if(p.stomp!==(current?.stomp??'od'))shape(p.stomp)
    const bypassed=p.pedal==='off'
    const sd=p.stomp==='sd1',hot=p.amp==='freeman'
    v(bypass,bypassed?1:0);v(saturation,db((p.drive-5)*(sd?4:5.2)))
    v(toneControl,(sd?1.5:2.4)*(p.color-5))
    v(pedalLevel,bypassed?0:sd?(p.sdLevel/5)**1.5:db(p.level))
    const [modelGain,middle,sparkle]={stage:[0,0,0],freeman:[6,0,-1],brit:[-9,2,-1],modern:[7,-2,1.7],clean:[0,0,0]}[p.amp]
    v(pre,db((p.gain-5)*(p.amp==='clean'?2.8:4.6)+modelGain+(hot&&p.sat==='on'?5.7:0)))
    v(warm,p.amp==='clean'?0:1)
    v(clean,p.amp==='clean'?(bypassed?3.2:.65):0)
    v(lows,(p.bass-5)*(hot?1.4:2.4)+(hot&&p.fat==='on'?4:0))
    v(mids,(p.mid-5)*(hot?1.12:2.4)+middle+(hot&&p.voice==='on'?3:0))
    v(highs,(p.treble-5)*(hot?1.24:2.4)+sparkle+(hot&&p.c45==='on'?2.6:0))
    v(presence,(p.presence-5)*(hot?1.16:1.8));v(resonance,hot?0:(p.resonance-5)*2)
    v(boost,hot?(p.ampMaster/5)**1.4:1)
    const [base,peak,edge]={stage:[0,0,0],brit412:[0,0,0],open:[-4,-1,3.4],twin:[1.3,2.7,-.5],stack:[4.5,1.9,-3],direct:[0,0,0]}[p.cab]
    const [tilt,nearField]={dynamic:[0,0],ribbon:[-4.8,2.4],condenser:[3.7,-2.2]}[p.mic]
    v(direct,p.cab==='direct'?1:0);v(cabLevel,p.cab==='direct'||p.cab==='brit412'?0:1)
    dual(p,at)
    v(bottom,base);v(cone,peak);v(top,edge)
    v(axis,tilt-p.axis*.12);v(proximity,nearField-5*Math.log10(p.distance/2))
    set(cut.frequency,p.lowCut,at);set(air.frequency,p.highCut,at)
    eqHz.forEach((hz,i)=>v(bands[i],p['eq'+hz]))
    set(hpf.frequency,p.eqHP,at)
    set(lpf.frequency,Math.min(p.eqLP||Infinity,ctx.sampleRate*.5),at)
    v(eqOutput,db(p.eqOutput))
    if(!stopped)fx.update(p,at)
    v(master,p.master===-48?0:db(p.master))
    current=p
  }
  update(initial??patch(role),null)
  return {bus,update,reduction:dyn.reduction,
    get tuning(){return current},
    start(...args){
      if(stopped){fx.update(current,null);stopped=false}
      pedals.start(...args)
    },
    stop(){fx.stop();stopped=true}
  }
}
