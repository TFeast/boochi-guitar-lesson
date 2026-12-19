import { beat,duration,nextIndex } from './score.js'
import { soundingNotes } from './lead/fingering.js'
import { openingPickup,openGripPickup,pinchPickup } from './lead/attack.js'
import { feedbackPickup } from './lead/feedback.js'
import { brushedPickup } from './lead/brush.js'
import { stoppedPickup,slidingPickup } from './lead/damping.js'
import { bassPickup } from './bass-voice.js'
import { guitarAmp,drive } from './guitar/circuit.js'
import { gain,tone,chain,db } from './guitar/effects.js'
import { detune,pans as concertPans } from './guitar/settings.js'
import { place } from './guitar/placement.js'

import {instruments} from './synthesis.js'
const rate=32000
const makeBuffer=channels=>new OfflineAudioContext(channels,Math.round(duration*rate),rate)
const {min,max,pow}=Math
const drumLevels={kick:1.03,snare:1.06,hat:.384,pedal:.285,open:.427,ride:.427,crashL:.63,crashR:.56,tom1:.874,tom2:.896,floor:.91}
const pans={kick:0,snare:.086,hat:.37,pedal:.37,open:.37,ride:-.49,crashL:.56,crashR:-.58,tom1:.25,tom2:-.19,floor:-.42}
const layers={
  kick:[64,106,'kickLight','kickSoft','kick'],
  snare:[62,100,'ghost','snareSoft','snare'],
  hat:[58,80,'hatLight','hatSoft','hat'],
  open:[61,111,'openLight','open','openHard'],
  pedal:[72,105,'pedalLight','pedal','pedalHard'],
  ride:[80,103,'rideLight','ride','rideHard'],
  tom1:[63,107,'tom1Light','tom1Soft','tom1'],
  tom2:[63,105,'tom2Light','tom2Soft','tom2'],
  floor:[63,102,'floorLight','floorSoft','floor'],
  crashL:[68,98,'crashLLight','crashLSoft','crashL'],
  crashR:[68,98,'crashRLight','crashRSoft','crashR']
}
export function drumVoice({velocity:v,part,zone}){
  if(zone==='bell')return v<96?'bell':'bellHard'
  if(zone==='rim')return v<91?'rimSoft':'rim'
  const [soft,loud,...sounds]=layers[part]
  return sounds[v<soft?0:v<loud?1:2]
}
// The live sampler has no backing-track player. Every voice owns its attack,
// velocity layer and decay. In particular, a close foot stroke chokes only
// an already ringing open hi-hat, never a crash, ride or drum head.
export async function loadSamples(ctx=new OfflineAudioContext(1,1,44100),kit){
  const bank=kit?await kit(ctx):instruments(ctx,layers)
  const {guitarSamples}=await import('./guitar-samples.js')
  await guitarSamples(ctx,bank)
  return bank
}

function sampler(ctx){
  const active=new Set()
  function voice(buffer,input,time,pitch,value,seconds,tail,bend=0,offset=0,elapsed=0,bendRamp=.76){
    const source=ctx.createBufferSource(),env=gain(ctx,value)
    source.buffer=buffer
    source.playbackRate.value=pitch
    const end=time+seconds
    if(bend){
      const ramp=(seconds+elapsed)*bendRamp
      source.detune.setValueAtTime(100*bend*min(1,elapsed/ramp),time)
      if(elapsed<ramp)source.detune.linearRampToValueAtTime(100*bend,time+ramp-elapsed)
    }
    source.connect(env).connect(input)
    env.gain.setValueAtTime(offset?0:value,time)
    if(offset)env.gain.linearRampToValueAtTime(value,min(end,time+.006))
    env.gain.setValueAtTime(value,end)
    env.gain.exponentialRampToValueAtTime(.00002,end+tail)
    const job={source,env,time,end:end+tail+.004}
    active.add(job)
    source.onended=()=>{
      active.delete(job)
      source.disconnect();env.disconnect()
    }
    source.start(time,offset)
    source.stop(end+tail+.004)
    return job
  }
  function cut(job,time,release){
    if(!job||!active.has(job))return
    const {source,env}=job
    if(time<=job.time){
      source.stop(time)
    }else{
      env.gain.cancelScheduledValues(time)
      env.gain.setTargetAtTime(0,time,release*.22)
      source.stop(time+release)
    }
  }
  function release(when){
    for(const job of active)if(job.end>when)cut(job,when,.016)
  }
  return {voice,cut,stop:()=>release(ctx.currentTime),release}
}

// Group by the physical part so every velocity layer, rim and bell follows
// its fader. Keep the existing pan of each individual tom and cymbal.
const drumGroups={kick:'kick',snare:'snare',hat:'hat',pedal:'hat',open:'hat',
  tom1:'toms',tom2:'toms',floor:'toms',ride:'cymbals',crashL:'cymbals',crashR:'cymbals'}
function drumGain(parts,part){
  const value=parts?.[drumGroups[part]]
  if(!Number.isFinite(value))return 1
  return value<=-60?0:db(min(value,6))
}

export function liveDrums(ctx,bank,sum,parts){
  const buses={},routes=[]
  for(const [part,pan] of Object.entries(pans)){
    const bus=tone(ctx,'highpass',36)
    buses[part]=bus
    for(let side=0;side<2;side++){
      const balance=Math.sqrt(1+pan*(side===0?-1:1))
      const level=balance*drumGain(parts,part)
      const route=gain(ctx,level)
      routes.push({part,balance,route,level})
      bus.connect(route)
      route.connect(sum,0,side)
    }
  }
  function updateParts(parts){
    for(const lane of routes){
      const level=lane.balance*drumGain(parts,lane.part)
      if(level===lane.level)continue
      lane.route.gain.setTargetAtTime(level,ctx.currentTime,.008)
      lane.level=level
    }
  }
  const {voice,cut,stop}=sampler(ctx)
  let hat
  function strike(hit,time){
    if(!hit)return
    const {part}=hit
    if(part==='pedal'||part==='hat'||part==='open')cut(hat,time,.034)
    const key=drumVoice(hit)
    const sample=bank[key],{pitch,level:volume}=stroke(bank,hit)
    const job=voice(sample,buses[part],time,pitch,volume,sample.duration/pitch-.057,.052)
    if(part==='open')hat=job
    return key
  }
  return {strike,updateParts,stop(){stop();hat=null}}
}

export function liveRack(ctx,bank,settings){
  const mix=consoleMix(ctx,ctx.destination,settings)
  const sum=ctx.createChannelMerger(5)
  sum.connect(mix.input)
  const kit=liveDrums(ctx,bank,sum)
  const strings={}
  for(const [i,part] of ['bass','rhythm','lead'].entries()){
    strings[part]=amp(ctx,bank,part,i+2,sum)
  }
  const player=stringPlayer(ctx,strings)
  function stop(){
    kit.stop()
    player.stop()
  }
  function start(...args){
    strings.lead.start(...args)
    strings.rhythm.start(...args)
  }
  return {strike:kit.strike,pick:player.pick,stop,start,update:mix.update,dispose(){stop();mix.disconnect()}}
}

// One rhythm amp and one set of strings throughout the handoff.
// Stereo placement measured against the first song's isolated guitar pair.
export {concertPans}
export function concertStrings(ctx,bank,buses,tones,voicing){
  const voices={}
  let anchor
  for(const [role,pan] of Object.entries(concertPans)){
    const out=ctx.createStereoPanner(),profile=tones?.[role]
    out.pan.value=profile?profile.pan/100:pan
    out.connect(buses[role]??buses.guitars)
    const instrument=amp(ctx,bank,role,0,out,profile,voicing)
    const player=stringPlayer(ctx,{[role]:instrument})
    voices[role]={...player,out,instrument,profile}
  }
  return {pick:(e,...args)=>voices[e.role].pick(e,...args),
    release(when){for(const voice of Object.values(voices))voice.release(when)},
    start(time,cursor,speed,pedals){
      anchor={time,cursor,speed}
      for(const [role,{out,profile,instrument}] of Object.entries(voices)){
        place(out.pan,role,profile,time,cursor,speed)
        instrument.start?.(time,cursor,speed,pedals)
      }
    },
    damp:voices.rhythm.stop,
    reduction:role=>voices[role]?.instrument.reduction?.()??0,
    update(tones){
      for(const role of ['lead','rhythm']){
        const voice=voices[role],p=tones?.[role]
        if(!p||p===voice.profile)continue
        if(p.pan!==voice.profile?.pan||p.panMode!==voice.profile?.panMode){
          const now=ctx.currentTime
          const cursor=anchor?anchor.cursor+(now-anchor.time)*anchor.speed:0
          place(voice.out.pan,role,p,now,cursor,anchor?.speed??1)
        }
        voice.instrument.update(p)
        voice.profile=p
      }
    },
    stop(){
      anchor=null
      for(const {out,instrument,stop} of Object.values(voices)){
        out.pan.cancelScheduledValues(ctx.currentTime)
        stop();instrument.stop?.()
      }
    }
  }
}

function stringPlayer(ctx,strings){
  const {voice,stop,cut,release}=sampler(ctx)
  function pick(e,time,speed,elapsed=0){
    let job
    for(const note of soundingNotes(e))job=playString(note,time,speed,elapsed)
    return job
  }
  function playString(e,time,speed,elapsed){
    const {notes,bus:normal,tuning,pickup,route}=strings[e.role]
    const bus=route?.(e)??normal
    const {sustain,pitch,volume,length,tail}=pluck(ctx,notes,e,speed,tuning,pickup)
    const span=length/speed
    if(elapsed>=length+(e.bassRelease??0))return
    // A final note can last longer than its sample. Match the
    // rendered mix, including when seeking into or slowing that note.
    let buffer=sustain
    const ceiling=e.pitchCurve?pitch*2**(e.pitchCurve.reduce((peak,p)=>max(peak,p[1]),0)/12):pitch
    if(!e.muted&&ceiling*(span+tail)>sustain.duration){
      const pcm=ringOut(sustain,ceiling*(span+tail)).getChannelData(0)
      buffer=ctx.createBuffer(1,pcm.length,sustain.sampleRate)
      buffer.copyToChannel(pcm,0)
    }
    const cursor=elapsed/speed
    let offset=cursor*pitch
    if(elapsed>=length){
      // A fretted bass can still be vibrating after the measured lift.
      // At slow speed this can already be in the extended sample.
      // Resume its decay, fading in without another plucking transient.
      const age=cursor-span,edge=min(age+.006,tail-.0001)
      if(age>=edge)return
      const level=volume*(.00002/volume)**(edge/tail)
      return voice(buffer,bus,time,pitch,level,edge-age,tail-edge,0,offset)
    }
    if(e.bend&&cursor){
      // Integrate the pitch ratio over the already played part of a bend.
      // Seeking to a raised note must not start a second bend from zero.
      const ramp=span*(e.bendRamp??.76),k=Math.LN2*e.bend/12
      offset=pitch*(ramp*Math.expm1(k*min(1,cursor/ramp))/k+max(0,cursor-ramp)*Math.exp(k))
    }
    if(e.pitchCurve){
      // Integrate the same linear playback-rate ramps when seeking into a slide.
      let last=0,ratio=pitch
      offset=0
      const ramps=[]
      for(const [dt,semitones] of e.pitchCurve){
        const until=dt/speed,next=pitch*2**(semitones/12)
        if(!until&&!cursor)ramps.push([time,next])
        if(last<cursor&&until>last){
          const length=min(until,cursor)-last
          offset+=length*(ratio+.5*(next-ratio)*length/(until-last))
          if(until>=cursor)ramps.push([time,ratio+(next-ratio)*length/(until-last)])
        }
        if(until>cursor)ramps.push([time+until-cursor,next])
        last=until;ratio=next
      }
      if(cursor>=last){offset+=ratio*(cursor-last);ramps.push([time,ratio])}
      const job=voice(buffer,bus,time,pitch,volume,span-cursor,tail,0,offset)
      const rate=job.source.playbackRate
      rate.setValueAtTime(pitch,time)
      for(const [at,value] of ramps)rate.linearRampToValueAtTime(value,at)
      return job
    }
    if(offset<buffer.duration)return voice(buffer,bus,time,pitch,volume,span-cursor,tail,e.bend,offset,cursor,e.bendRamp)
  }
  return {pick,stop,cut,release}
}

function stroke(bank,hit){
  if(bank.stroke)return bank.stroke(hit)
  const {part,time,velocity}=hit
  const base={tom1:1.195,tom2:1.092,snare:1.083}[part]??1
  return {pitch:base*(1+.008*Math.sin(time*173.91)),level:drumLevels[part]*pow(velocity/127,.74)}
}

// Mixing thousands of scheduled Web Audio nodes into an offline context
// forces it to visit all future gain envelopes every 128 samples. Scatter
// only the audible ranges into five buffers, then process the amps once.
function voice(target,sample,time,pitch,level,len,release,bend=0,pan=0,bendRamp=.76,curve=null,exponential=false){
  const data=sample.getChannelData(0),start=Math.round(time*rate)
  const frames=Math.round(len*rate),fade=Math.round(release*rate)
  const l=level*Math.sqrt(1-pan),r=level*Math.sqrt(1+pan)
  const [left,right]=target
  const limit=Math.min(frames+fade,left.length-start)
  const logRelease=exponential?Math.log(.00002/level):0
  const steps=frames*bendRamp
  const bendRate=bend?2**(bend/(12*steps)):1
  let phase=0,k=0,base=pitch
  for(let n=0;n<limit&&phase<data.length-1;n++){
    const j=phase|0,t=phase-j
    const f=n<frames?1:1-(n-frames)/fade
    const v=(data[j]+(data[j+1]-data[j])*t)*(exponential&&n>=frames?Math.exp(logRelease*(1-f)):f*f)
    left[start+n]+=v*l
    if(right)right[start+n]+=v*r
    if(bend&&n<steps)pitch*=bendRate
    if(curve){
      while(k<curve.length&&curve[k][0]*rate<n)k++
      const [a,lo]=curve[k-1]??[0,0],[b,hi]=curve[k]??[a,lo]
      const u=b>a?(n/rate-a)/(b-a):0
      pitch=base*(2**(lo/12)*(1-u)+2**(hi/12)*u)
    }
    phase+=pitch
  }
}
function stem(ctx,filter,merger,index){
  const src=ctx.createBufferSource()
  src.buffer=ctx.createBuffer(1,ctx.length,ctx.sampleRate)
  const data=src.buffer.getChannelData(0)
  src.connect(filter)
  filter.connect(merger,0,index)
  return {src,data}
}
export function renderDrums(ctx,bank,notes,merger,parts){
  const nodes=[0,1].map(i=>stem(ctx,tone(ctx,'highpass',36),merger,i))
  const pair=nodes.map(x=>x.data)
  const shut=notes.filter(e=>e.part==='hat'||e.part==='pedal'||e.part==='open')
  for(const event of notes){
    const {part,time}=event
    const sample=bank[drumVoice(event)]
    const {pitch,level}=stroke(bank,event)
    const choke=part==='open'?(shut[nextIndex(shut,time)]?.time??Infinity)-time:Infinity
    const sustain=min(sample.duration/pitch-.054,choke)
    voice(pair,sample,time,pitch,level*drumGain(parts,part),sustain,.048,0,pans[part])
  }
  for(const {src} of nodes)src.start()
}
// Sustain the last chord with a crossfaded, decaying extension of its
// own recorded tail. Restarting the pick attack would create a false note.
function ringOut(sample,length){
  const rate=sample.sampleRate,dry=sample.getChannelData(0)
  const size=Math.ceil(length*rate)
  if(dry.length>=size)return sample
  const out=new Float32Array(size)
  const end=Math.floor(.74*dry.length)
  const loop=Math.floor(.378*dry.length),cross=Math.floor(.17*dry.length)
  out.set(dry.subarray(0,end))
  for(let i=end;i<size;i++){
    const n=(i-end)%loop
    const k=Math.min(1,n/cross)
    const wet=k*dry[end-loop+n]+(1-k)*(dry[end+n]||0)
    out[i]=wet*Math.exp(-1.52*(i-end)/rate)
  }
  return {getChannelData:()=>out,duration:length}
}
function amp(ctx,bank,role,index,merger,profile,voicing){
  const bass=role==='bass',lead=role==='lead'
  const notes=Object.keys(bank).filter(n=>n.startsWith(bass?'b':'g')&&/^.[0-9]+$/.test(n))
    .map(n=>({sample:bank[n],mute:bank['mute'+n],midi:Number(n.slice(1))-(bass?12:0)})).sort((a,b)=>a.midi-b.midi)
  const out=gain(ctx,bass?.602:lead?.201:.185)
  out.connect(merger,0,index)
  if(!bass){
    const rig=guitarAmp(ctx,role,out,profile)
    rig.notes=notes
    rig.pickup=voicing?.pickup
    if(voicing?.route)rig.route=voicing.route(ctx,role,out)
    return rig
  }
  if(voicing?.bassAmp)return {notes,bus:voicing.bassAmp(ctx,out)}
  const bus=chain(tone(ctx,'highpass',32),tone(ctx,'lowshelf',138,.7,4.2),
    tone(ctx,'peaking',102,.95,2),drive(ctx,2.5),tone(ctx,'highshelf',475,.7,-18),tone(ctx,'peaking',735,1.55,-4),
    tone(ctx,'lowpass',3100),out)
  return {notes,bus}
}
function pluck(ctx,notes,e,speed=1,tuning,pickup){
  const bass=e.role==='bass',lead=e.role==='lead'
  // The wound D-string hammer has a stronger fundamental in the lower
  // DI sample. The fret and the user's tuning still set the sounding pitch.
  const hammer=lead&&e.openingStroke===6&&e.string===4&&e.link==='h'
  // A4 lies halfway between the two treble anchors. The lower sample's
  // second partial outlasts its fundamental, making long A4s sound like A5.
  // The shorter G-string slides need the stronger fundamental of
  // the lower DI. Keep the octave slide on its brighter upper register.
  const gSlide=lead&&e.link==='/'&&e.string===3
  // Fast alternate picking catches the other edge of the plectrum.
  // Use the neighbouring lower DI for the return on the high strings.
  // Both attacks are transposed to the actual vibrating length below.
  const alternate=e.fastReturn&&e.string<=2&&e.midi>=70&&e.midi<=79
  // The D-string slide in the open shape needs the brighter DI attack.
  const anchor=lead&&e.openGrip&&e.string===4?60:
    alternate?(e.midi<75?66:72):hammer||gSlide&&e.fret<=7?54:gSlide&&e.fret===18?66:
    lead&&e.midi===69&&e.duration>2?72:0
  const note=(anchor&&notes.find(n=>n.midi===anchor))||
    notes.reduce((a,b)=>Math.abs(e.midi-a.midi)<=Math.abs(e.midi-b.midi)?a:b)
  const ratio=detune(tuning,e.string)
  const pitch=pow(2,(e.midi-note.midi)/12)*ratio
  if(bass&&(e.blueBass||e.dropD))return bassPickup(ctx,note,e,pitch,speed)
  if(lead&&e.feedback!=null)return feedbackPickup(ctx,note.sample,e,pitch,speed,ratio)
  if(lead&&e.openingStroke!=null)return openingPickup(ctx,note.sample,e,pitch,speed)
  if(pickup&&e.festival)return pickup(ctx,note,e,pitch,speed)
  if((lead||!bass&&e.festival)&&(e.palm||e.muted))return stoppedPickup(ctx,note,e,pitch,speed)
  if(pickup)return pickup(ctx,note,e,pitch,speed)
  if(lead&&e.openSlide)return slidingPickup(ctx,note.sample,e,pitch,speed,ringOut)
  if(lead&&e.openGrip)return openGripPickup(ctx,note.sample,e,pitch,speed)
  const volume=e.velocity/127*(e.muted?.64:1)
  const tail=e.muted?.018:bass?.042:e.duration>2?.38:lead?.094:.057
  if(lead&&e.pinched){
    return {sustain:pinchPickup(ctx,note,pitch,speed),pitch,volume,length:e.duration,tail}
  }
  if(lead&&e.brushed&&!e.muted){
    return {sustain:brushedPickup(ctx,note.sample,pitch),pitch,volume,length:e.duration,tail}
  }
  if(lead&&e.legatoOffset){
    // A change of stop on a ringing string has no new pick attack.
    // Use the body of this note with a short overlap from the old stop.
    const rate=note.sample.sampleRate
    const data=note.sample.getChannelData(0).subarray(Math.round(e.legatoOffset*rate))
    const sustain=ctx.createBuffer(1,data.length,rate)
    const pcm=sustain.getChannelData(0)
    pcm.set(data)
    const fade=Math.round(rate*(e.link==='/'?.013:.004))
    for(let i=0;i<fade;i++)pcm[i]*=i/fade
    return {sustain,pitch,volume,length:e.duration,tail}
  }
  return {sustain:e.muted&&note.mute?note.mute:note.sample,pitch,volume,length:e.duration,tail}
}
export function renderStrings(ctx,bank,score,role,index,merger,profile){
  const {notes,bus,start}=amp(ctx,bank,role,index,merger,profile)
  start?.(0,0,1,score.pedals)
  const src=ctx.createBufferSource()
  src.buffer=ctx.createBuffer(1,ctx.length,ctx.sampleRate)
  const samples=[src.buffer.getChannelData(0)]
  for(const e of score.tracks[role].flatMap(soundingNotes)){
    const {sustain,pitch,volume,length,tail}=pluck(ctx,notes,e,1,profile)
    const sample=!e.muted&&pitch*(length+tail)>sustain.duration?ringOut(sustain,pitch*(length+tail)):sustain
    // Match the stage envelope on both guitar channels. A longer
    // release here would drive two pitches through the amp on a slide.
    const live=!!profile||e.openingStroke!=null||e.feedback!=null||!!e.blueBass||!!e.dropD
    voice(samples,sample,e.time,pitch,volume,length,tail,e.bend,0,e.bendRamp,e.pitchCurve,live)
  }
  src.connect(bus)
  src.start()
}

// Optional WAV export only. Its input contains physically measured hits.
export async function renderBand(arrangement,settings=levels){
  const ctx=makeBuffer(5)
  const bank=await loadSamples(ctx)
  const merger=ctx.createChannelMerger(5)
  merger.connect(ctx.destination)
  renderDrums(ctx,bank,arrangement.score.tracks.drums,merger)
  for(const [i,p] of ['bass','rhythm','lead'].entries()){
    if(settings[p])renderStrings(ctx,bank,arrangement.score,p,i+2,merger)
  }
  return ctx.startRendering()
}

export const levels={drums:1,bass:0,rhythm:0,lead:0}
export function consoleMix(ctx,destination,settings){
  const controls={},splitter=ctx.createChannelSplitter(5)
  const mix=ctx.createChannelMerger(2)
  const dry=gain(ctx,.94),main=gain(ctx,settings.volume)
  const limit=ctx.createDynamicsCompressor()
  limit.threshold.value=-12;limit.ratio.value=5;limit.knee.value=10
  limit.attack.value=.003;limit.release.value=.136
  const comp=gain(ctx,.862)
  chain(mix,dry,limit,comp,main,destination)
  // Short stage reflections. The delay is downstream of the dry attack.
  for(const [time,level] of [[.031,.112],[.059,.077],[.096,.055],[.164,.041],[.259,.031]]){
    const delay=ctx.createDelay(.35)
    delay.delayTime.value=time
    chain(mix,delay,gain(ctx,level),tone(ctx,'lowpass',4100),dry)
  }
  const lanes=[['drums',1,0],['drums',0,1],['bass',1,1],['rhythm',1.13,.48],['lead',.55,1.09]]
  for(const [i,[role,l,r]] of lanes.entries()){
    const fader=gain(ctx,settings[role])
    splitter.connect(fader,i,0)
    ;(controls[role]??=[]).push(fader)
    for(const [side,pan] of [l,r].entries()){
      if(!pan)continue
      const transfer=gain(ctx,pan)
      fader.connect(transfer)
      transfer.connect(mix,0,side)
    }
  }
  function update(){
    main.gain.setTargetAtTime(settings.volume,ctx.currentTime,.008)
    for(const [role,nodes] of Object.entries(controls)){
      for(const node of nodes)node.gain.setTargetAtTime(settings[role],ctx.currentTime,.008)
    }
  }
  return {input:splitter,update,disconnect:()=>main.disconnect()}
}

export async function mixdown(buffer,settings){
  const ctx=makeBuffer(2)
  const mix=consoleMix(ctx,ctx.destination,settings)
  const source=ctx.createBufferSource()
  source.buffer=buffer
  source.connect(mix.input)
  source.start()
  return ctx.startRendering()
}

// PCM16 interleaved, suitable for importing into an editor alongside the
// multitrack MIDI. The exported recording contains the local mix only.
export function waveFile(buffer){
  const frames=buffer.length,rate=buffer.sampleRate
  const raw=new ArrayBuffer(44+frames*4)
  const view=new DataView(raw)
  const ascii=(i,s)=>[...s].forEach((c,j)=>view.setUint8(i+j,c.charCodeAt(0)))
  const int=(i,n)=>view.setUint32(i,n,true),short=(i,n)=>view.setUint16(i,n,true)
  ascii(0,'RIFF');int(4,raw.byteLength-8);ascii(8,'WAVEfmt ');int(16,16)
  short(20,1);short(22,2);int(24,rate);int(28,4*rate);short(32,4);short(34,16)
  ascii(36,'data');int(40,frames*4)
  for(let c=0;c<2;c++){
    const channel=buffer.getChannelData(c)
    for(let i=0;i<frames;i++){
      view.setInt16(44+i*4+c*2,Math.round(max(-1,min(1,channel[i]))*32767),true)
    }
  }
  return new Blob([raw],{type:'audio/wav'})
}
