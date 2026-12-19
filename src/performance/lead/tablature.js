import { elbow } from './picking.js'
import { nextIndex, sectionAt } from '../score.js'
import { bridge,nut,scale,stopY,stringX,fretFingers,fingerOffsets,clamp } from './fingering.js'
export { bridge,nut,stringX,stopY,clamp } from './fingering.js'

export const stringZ=y=>.014-.006*(y-bridge)/scale
// A scratch touches the string without pressing it down to the fret.
const fretPressure=n=>n.muted?.22:1
export const pressedZ=(n,y)=>!n.fret?stringZ(y):stringZ(y)+
  (.00673-stringZ(n.y))*fretPressure(n)*clamp((y-bridge)/(n.y-bridge))
export const mix=(a,b,w)=>a+(b-a)*w
export function ease(a,b,x){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
const sign=n=>n.direction==='down'?1:-1
const radius=n=>.00164+.00223*n.velocity/127
const stroke=(n,elapsed)=>sign(n)*radius(n)*Math.sin(Math.PI*.5*clamp(elapsed/.025))

// Contact is at t=0, not at either end of the gesture. In a run of
// repeated notes the two strokes share a turnaround. Give the bass side
// of dyad shapes more room, but cap speed when the next attack is close.
function rebound(n,side){
  const reach=n.muted?.0053:n.partner&&side<0?.0136:.0076
  return reach*(.74+.26*n.velocity/127)
}
function pickPath(a,b,age,dt){
  const pre=age<0,last=a===b,until=dt-age
  if(a.rake&&a.rake===b.rake&&!last&&!pre)return {flight:age/dt,offset:0}
  const out=sign(a),into=-sign(b)
  const same=!last&&a.string===b.string&&out===into
  const gap=last?Infinity:dt
  // Preserve the measured short tremolo and bend pickups in the outro.
  if(a.bar>=168&&a.song!==2&&b.song!==2){
    const margin=Math.abs(a.string-b.string)>1?Math.min(.027,.22*dt):Math.min(.012,.185*dt)
    const flight=last?0:ease(margin,dt-margin,age)
    if(same&&dt<.2){
      const u=age/dt,s=Math.sin(Math.PI*u)
      const arc=s*(1+.6*clamp((dt-.08)/.08)*(1-s))
      return {flight,offset:out*1.13*mix(radius(a),radius(b),ease(0,1,u))*arc}
    }
    const offset=pre?-stroke(a,-age):mix(stroke(a,age),-stroke(b,until),flight)
    return {flight,offset}
  }
  if(same&&dt<.215){
    const u=age/dt,flight=ease(0,1,u)
    const amplitude=Math.min(.064*dt,mix(rebound(a,out),rebound(b,into),flight))
    return {flight,offset:out*amplitude*Math.sin(Math.PI*u)}
  }

  // Plant the pick just beyond the played string. On a sustained note
  // wait there until the next preparation, never drift across the strings
  // for the duration of the rest. Follow adjacent upstrokes in one direction.
  const through=out===-into&&a.string-b.string===out
  const reach=(n,side,elapsed)=>{
    const r=through?.0041:Math.min(rebound(n,side),.0068,gap*.057)
    return side*r*Math.sin(Math.PI*.5*clamp(elapsed/(r*8.4)))
  }
  // Carry the six-string harmonic rake past the high E. Let the
  // forearm settle, then clear the ringing strings on the way back
  // to the low pair. The normal stroke arc still solves y about the elbow.
  if(a.feedback==='chime'&&a.string===1&&!last&&dt>.9){
    const follow=.032*Math.sin(Math.PI*.5*clamp(age/.178))
    const settle=1-.18*ease(.2,dt-.68,age)
    const flight=ease(dt-.68,dt-.067,age)
    return {flight,offset:mix(follow*settle,reach(b,into,until),flight)}
  }
  // Spend the whole short turnaround reaching the two wound strings.
  // Holding at both ends here would force a second burst of acceleration.
  const margin=(a.underBend||b.underBend)&&dt<.08?0:Math.min(.036,.212*dt)
  const flight=last?0:ease(Math.max(margin,dt-.165),dt-margin,age)
  const offset=pre?reach(a,-out,-age):last?reach(a,out,age):
    mix(reach(a,out,age),reach(b,into,until),flight)
  return {flight,offset}
}

function assign(track){
  const notes=track.map((n,index)=>{
    const openSlide=n.glide&&!n.fret
    const digit=openSlide?1:fretFingers.indexOf(n.finger)
    const y=openSlide?stopY(1):n.fret?stopY(n.fret)+(n.setback??0):nut
    const note={...n,index,digit,y,x:stringX(n.string,y),center:digit<0?stopY(5):y-fingerOffsets[digit]}
    if(n.partner){
      const {string,fret,finger}=n.partner,low=stopY(fret||1),other=openSlide?0:fretFingers.indexOf(finger)
      note.lower={string,fret,y:low,x:stringX(string,low),digit:other,bend:0}
      note.center=(note.center+low-fingerOffsets[other])*.5
    }
    return note
  })
  // Resting distance from the playing string to the middle knuckle (m).
  // Follow the phrase across strings without pumping the wrist on every
  // attack. A held arpeggio keeps the same hand across all three stops.
  const extension=[.055,.063,.055,.043]
  const home=n=>n.gripY||!n.fret?.055:n.lower?n.x+.043:n.x+extension[n.digit]-(n.bend?.005:0)
  notes.forEach((n,i)=>{
    const x=home(n)
    const follow=k=>{
      const m=notes[i+k]
      return m&&!n.gripY?(home(m)-x)*ease(.23,.06,Math.abs(n.time-m.time)):0
    }
    n.palmX=x+.22*(follow(-1)+follow(1))
  })
  // Let fingers reach a little beyond home instead of shaking the entire
  // wrist between neighbouring fret positions.
  const centers=notes.map(n=>n.center)
  for(let pass=0;pass<4;pass++){
    const next=centers.map((v,i)=>{
      const delta=((centers[i-1]??v)+(centers[i+1]??v))*.5-v
      return clamp(v+.6*delta,notes[i].center-.007,notes[i].center+.007)
    })
    centers.splice(0,centers.length,...next)
  }
  notes.forEach((n,i)=>{
    n.center=n.gripY??(n.lower?n.center:centers[i])
    const a=notes[i-1],b=notes[i+1]
    const keep=b&&!n.muted&&!b.muted&&n.fret===b.fret&&n.string===b.string&&n.digit===b.digit
      &&b.time-n.time-n.duration<.036
    if(keep)n.anchor=true
    const move=b&&n.digit===b.digit&&!keep
    n.on=n.time-(a?Math.min(a.digit===n.digit?.043:.069,(n.time-a.time)*.57):.104)
    // Set both fretting pads before a fast multi-string rake.
    if(a&&n.gripY&&n.gripY===a.gripY&&n.time-a.time<.03&&a.digit!==n.digit){n.on=a.on;n.prepare=a}
    n.off=n.gripY?n.time+n.duration+.012:keep?b.time+.001:Math.min(n.time+n.duration+.012,b?b.time-(move?.035:.004):Infinity)
    n.lift=keep?b.time:n.off-(b?Math.min(n.bend?.021:.04,(n.off-n.time)*.62):.13)
    if(n.lower)Object.assign(n.lower,{center:n.center,partner:true,time:n.time,duration:n.duration,on:n.on,lift:n.lift,off:n.off})
  })
  // Ring the first-position D4/G2 grip through the open B and e.
  // Relax both fingers together before travelling to ninth position.
  const firstPosition=notes.filter(n=>n.gripY===.651)
  if(firstPosition.length){
    const last=firstPosition.at(-1),end=last.through??last.time
    for(const n of firstPosition)if(n.fret){
      n.on=firstPosition[0].on
      n.lift=end+.012
      n.off=end+.066
    }
  }
  // For a pull-off the lower finger arrives with the first note, not
  // when it begins to sound. A hammer leaves its anchor down briefly.
  for(let i=1;i<notes.length;i++){
    const n=notes[i]
    let a=notes[i-1]
    // A rake can strike a second string before the first pull-off.
    if(n.link&&n.gripY&&a.string!==n.string){
      for(let j=i-2;j>=0&&notes[j].gripY===n.gripY;j--){
        if(notes[j].string===n.string){a=notes[j];break}
      }
    }
    if(n.link==='p'){
      n.prepare=a.prepare??a
      a.lift=n.time-.028
      a.off=n.time
    }
    if(n.link==='h'){
      a.anchor=true
      a.lift=n.time
      a.off=n.time+.037
      n.on=n.time-.032
    }
    if(n.link&&a.string!==n.string)throw Error('Legato changed strings at '+n.time)
  }
  // Keep the lower finger planted through a quick hammer-on / return.
  // The higher fret determines the sounding length until it releases.
  for(const [i,n] of notes.entries()){
    const a=notes[i-1],b=notes[i+1]
    if(!a||!b||a.digit!==0||b.digit!==0||a.fret!==b.fret||n.fret<=a.fret||
      n.string!==a.string||n.string!==b.string||!n.digit||b.time-a.time>.44||
      [a,n,b].some(p=>p.gripY||p.lower||p.bend||Math.abs(p.center-a.center)>.006))continue
    a.anchor=true
    a.lift=b.time
    a.off=b.time+.001
  }
  // A single neck accent over a group of repeated strokes.
  for(let i=0;i<notes.length;){
    const first=notes[i]
    let j=i+1
    while(first.lower&&notes[j]?.lower&&notes[j].midi===first.midi&&
      notes[j].time-notes[j-1].time<.24)j++
    if(j-i>=4){
      const start=first.time,end=notes[j-1].time+notes[j-1].duration
      for(let k=i;k<j;k++)notes[k].rock={start,end}
    }
    i=j
  }
  return notes
}

function transition(a,b,t){
  if(a===b)return 0
  if(a.unison||a.shake)return ease(a.time+a.duration,b.time,t)
  if(a.glide)return ease(a.time+a.duration-.048,b.time,t)
  // During the spoken break move out of the previous song's high frets.
  // Settle in fifth position before looking down at the open strings.
  if(a.song!==2&&b.song===2)return ease(b.time-7.4,b.time-5.97,t)
  const gap=b.time-a.time,travel=Math.abs(b.center-a.center)
  if(a.octaveSlide){
    const [start,end]=a.octaveSlide
    return ease(Math.max(a.through??a.time,a.time+gap*start),a.time+gap*end,t)
  }
  const duration=Math.min(.31,b.slideSeconds??(.058+travel*1.82),gap*.96)
  return ease(Math.max(a.through??a.time,b.time-duration),b.time,t)
}
function stream(notes,t){
  const j=nextIndex(notes,t)
  const a=notes[Math.max(0,j-1)],b=notes[Math.min(notes.length-1,j)]
  return {a,b,u:transition(a,b,t)}
}

// Some bends begin after a held attack. Share the start and arrival
// times between the visible pad and the pitch automation.
function bendAt(n,age){
  if(n.bendPath)return glidePitch(n.bendPath,age)
  const start=n.bendStart??0
  const u=age/n.duration
  const pressure=n.bendRelease?1-ease(n.bendRelease,1,u):1
  return n.bend*clamp((u-start)/((n.bendRamp??.76)-start))*pressure
}

// Both strings follow one moving grip. Interpolate frequency like the
// audio playback-rate ramps so the hand speeds up towards the nut.
function glidePitch(points,age){
  for(let i=1;i<points.length;i++){
    const [end,to]=points[i]
    if(end<age)continue
    const [start,from]=points[i-1]
    return 12*Math.log2(mix(2**(from/12),2**(to/12),clamp((age-start)/(end-start))))
  }
  return points.at(-1)[1]
}

// A repeated pitch keeps the fretting finger down. For a change of position
// the next finger approaches while the old one is still supporting its note.
// Bend timing follows the pitch ramp in sound.js and the MIDI writer.
function touch(lane,i,t,center,string,dyad){
  const home=center+fingerOffsets[i]
  const poised=.014+.002*i+.31*(stringX(string,center)-.014)
  const j=nextIndex(lane,t)
  const before=lane[j-1],after=lane[j]
  const prev=before?1-ease(before.lift,before.off,t):0
  const cue=after?.prepare??after
  const next=cue?ease(cue.on,cue.time-.006,t):0
  const note=prev>=next?before:after
  // Lift as a shift starts, before the previous stop can pull a finger
  // sideways. Leave the ringing arpeggios on their own release envelope.
  const carry=note&&!note.gripY&&!note.partner&&!note.prepare&&!note.anchor&&note.link!=='h'?1-ease(.001,.013,Math.abs(center-note.center)):1
  const pressure=Math.max(prev,next)*carry
  if(!note||!pressure)return {y:home,x:poised,pressure:0,offset:0}
  // A held chord may still be ringing when the same finger has to
  // change frets. Carry it across the overlap without a one-frame jump.
  if(before?.gripY&&after?.gripY&&before.gripY!==after.gripY&&
    after.on<before.off&&t>=after.on&&t<after.time-.006){
    const u=ease(after.on,after.time-.006,t)
    return {note,pressure,offset:0,x:mix(before.x,after.x,u),y:mix(before.y,after.y,u)}
  }
  const offset=bendAt(note,t-note.time)*.0037*pressure
  const shape=ease(0,.86,pressure)
  // During a held arpeggio the pick moves on but this pad stays at
  // the end of its slide. Follow the same rate ramps as the string.
  if(note.openGrip&&note.slideTo){
    const y=stopY(note.fret+glidePitch(note.glide,t-note.time))
    const x=stringX(note.string,y)
    return {note:{...note,x,y},pressure,offset:0,x:mix(poised,x,shape),y:mix(home,y,shape)}
  }
  const span=note.gripY?.022:.011
  if(note.partner)return {note,pressure,offset,x:mix(poised,note.x,shape),
    y:mix(home,center+note.y-note.center,shape*dyad)}
  return {note,pressure,offset,x:mix(poised,note.x,shape)-offset,
    y:home+clamp(note.y-home,-span,span)*shape}
}

// Settle the pitch first. A bent note relaxes slightly under the finger
// and returns to its scored peak. A plain sustain rocks up from rest.
function sustain(n,age,span){
  const start=n.bend?n.duration*(n.bendRamp??.76):.105
  const time=age-start
  if(n.gripY||!n.fret||time<=0||age>=span||span-start<.29)return 0
  const depth=ease(0,.16,time)*ease(span-.025,span-.14,age)
    *mix(.55,1,ease(.29,.72,span-start))*ease(3.6,1.6,time)
  const cycles=(4.65+.16*n.digit)*time+.055*Math.sin(5*time)
  return depth*(.5-.5*Math.cos(2*Math.PI*cycles))*(n.bend?-.72:1)*(n.vibrato??1)
}

// Follow the same planted finger between attacks. A slide changes string
// length, while vibrato displaces the wire transversely. Generate this only
// once per measured attack (also for a seek), never per displayed frame.
export function inflectLead({a,b},hit){
  const bends=(a.unison??a.shake??a.squeeze)?.[hit.string]
  const path=bends&&a.glide?[...bends,...a.glide.slice(1)]:bends??a.glide
  if(path){
    if(![a,a.lower].some(n=>n&&n.string===hit.string&&n.fret===hit.fret))return
    hit.pitchCurve=path.filter(([dt])=>a.time+dt>hit.time).map(([dt,pitch])=>[a.time+dt-hit.time,pitch])
    if(a.glide&&!a.fret)hit.openSlide=true
    return
  }
  const lower=a.lower?.string===hit.string
  const from=lower?a.lower:a,to=lower?b.lower:b
  if(!hit.fret||a.muted||a.gripY||from.string!==hit.string||from.fret!==hit.fret)return
  if(a.bendPath){
    // The tip moves with the same ramps as the measured wire. No
    // extra pick when a bent note is let down and pushed up again.
    hit.pitchCurve=a.bendPath.slice(1)
    hit.bend=0
    return
  }
  const slide=a!==b&&(b.link==='/'||a.octaveSlide)&&to?.string===hit.string
  // A double-stop can share the contour only when both fingers slide by
  // the same interval. An inversion or a held lower voice must stay put.
  if(a.lower&&(!slide||a.lower.string!==b.lower?.string||
      b.lower.fret-a.lower.fret!==b.fret-a.fret))return
  const span=Math.min(a.duration,a===b?a.duration:b.time-a.time)
  const ramp=a.duration*(a.bendRamp??.76)
  if(!slide&&!a.bendStart&&!a.bendRelease&&span-(a.bend?ramp:.105)<.29)return
  // Each pick crossing starts a separate voice. Both fingers reach the
  // destination together even when one string was picked a little later.
  if(slide&&!a.octaveSlide)hit.duration=b.time-hit.time
  const ticks=Math.ceil(hit.duration*90),curve=[]
  for(let i=1;i<=ticks;i++){
    const dt=i*hit.duration/ticks
    const shift=bendAt(a,dt)
    const pressure=slide?0:1-ease(a.lift,a.off,a.time+dt)
    let pitch=shift+.00155/.0037*sustain(a,dt,span)*ease(.86,1,pressure)
    if(slide){
      const y=mix(from.y,to.y,transition(a,b,hit.time+dt))
      // The finger rests just behind the fret wire. Use its travel for
      // the contour but land on the wire's exact interval at the end.
      const span=Math.log((from.y-bridge)/(to.y-bridge))
      if(span)pitch+=(to.fret-from.fret)*Math.log((from.y-bridge)/(y-bridge))/span
    }
    curve.push([dt,pitch])
  }
  hit.pitchCurve=curve
  hit.bend=0 // already included in the movement of the wire
}

// The same function handles a live frame, an exact attack, a seek in either
// direction and an offline render. No solver state is carried between frames.
export function planLead(track,span2){
  // An open-string pick under a sustained treble bend belongs to the
  // picking hand only. Keep the pressed pad and its bend clock intact.
  const notes=assign(track.filter(n=>!n.underBend&&(!n.rake||n.time===n.rake.time)).map(n=>n.rake??n))
  const openPicks=track.filter(n=>!n.fret&&(n.underBend||n.openWire===n.string||n.openGrip))
  const sustainOpen=openPicks.reduce((max,n)=>Math.max(max,n.duration),0)
  const bends=notes.filter(n=>n.bend>=1||n.unison)
  // The fretting hand stays planted while the pick travels across
  // a multi-string grip. Probe each actual string on the pick timeline.
  const strokes=track.filter(n=>!n.link).map(n=>({...n,y:n.fret?stopY(n.fret)+(n.setback??0):nut}))
  const lanes=fretFingers.map((_,i)=>notes.flatMap(n=>n.glide&&!n.fret?[]:
    n.digit===i?[n]:n.lower?.digit===i?[n.lower]:[]))
  for(const lane of lanes)for(let i=1;i<lane.length;i++){
    const a=lane[i-1],b=lane[i]
    // A grip much later on the same finger must not shorten this note.
    if(a.gripY&&b.gripY&&a.gripY!==b.gripY&&a.off>a.time+.10&&b.on<a.off+.15){
      a.lift-=.044
      a.off-=.022
    }
    // Separate string attacks in the pickup reuse the same held stop.
    // Its release envelope extends slightly past the next pick crossing.
    const tied=a.brushed&&b.brushed&&Math.abs(a.time+a.duration-b.time)<.001
    if(a.gripY&&a.gripY===b.gripY&&a.string===b.string&&a.fret===b.fret&&(tied||Math.abs(a.off-b.time)<.001)){
      a.lift=b.time
      a.off=b.time+.001
    }
  }
  function sample(t){
    const {a,b,u}=stream(notes,t)
    const section=sectionAt(t)
    const age=t-a.time,until=b.time-t
    const dt=a===b?1:b.time-a.time
    const active=age>=0&&age<a.duration?a:null
    const shift=a.glide?glidePitch(a.glide,age):0
    const movingCenter=n=>stopY(Math.max(1,n.fret+shift))-fingerOffsets[n.digit]
    const grip=!a.glide||a.openGrip?a.center:a.lower?(movingCenter(a)+movingCenter(a.lower))*.5:movingCenter(a)
    // Unload the arm after the last slide while the guitar comes down.
    const center=a.glide&&a===b?mix(grip,stopY(5),ease(.08,.50,age-a.duration)):
      mix(grip,b.center,u)
    // One left-hand position across an arpeggio. Only the picking arm
    // follows each individual string while the chord is held.
    const string=mix(a.gripY||!a.fret?2:a.string,b.gripY||!b.fret?2:b.string,u)
    // Leave more arch over strings that must continue to ring.
    const flat=mix(a.gripY||!a.fret?.38:1,b.gripY||!b.fret?.38:1,u)
    const guard=ease(.46,1,flat)*Math.max(
      ease(-.18,-.04,age)*ease(a.duration+.15,a.duration,age),
      a===b?0:ease(.18,.04,until))
    const palmX=mix(a.palmX,b.palmX,u)
    const dyad=mix(a.lower?1:0,b.lower?1:0,u)
    const brush=mix(a.brushed?1:0,b.brushed?1:0,u)
    // Arch the knuckles for a ringing open string next to a stopped one.
    const openD=mix(a.openWire===4||a.archForOpen?1:0,b.openWire===4||b.archForOpen?1:0,u)
    const openE=mix(a.openWire===1?1:0,b.openWire===1?1:0,u)
    const pressing=lanes.map((lane,i)=>touch(lane,i,t,center,string,dyad))
    // Skim the index pad across the quarter-string nodes with the pick.
    // The pad touches the free wire, never pushes it down to the fret.
    if(a.feedback==='chime'||b.feedback==='chime'){
      const from=a.feedback==='chime',to=b.feedback==='chime'
      const pressure=from?(to?1:ease(.080,.012,age)):ease(.102,.012,until)
      if(pressure){
        const y=bridge+.75*scale
        const lane=from&&to?mix(a.string,b.string,ease(.004,dt-.004,age)):from?a.string:b.string
        const p=pressing[0]
        pressing[0]={note:from?a:b,x:mix(p.x,stringX(lane,y),pressure),
          y:mix(p.y,y,pressure),pressure,offset:0,relief:stringZ(y)-.0067}
      }
    }
    const sliding=a.glide&&!a.openGrip&&age>=0&&age<a.duration
    if(sliding){
      const land=a.fret?1:ease(a.glide[0][0],a.glide[1][0],age)
      const lift=(a.shake||!a.lower) ? .010 : .056
      const pressure=land*(1-ease(a.duration-lift,a.duration,age))
      for(const stop of a.lower?[a,a.lower]:[a]){
        const y=stopY(Math.max(1,stop.fret+shift))+(a.fret?0:stop.digit?-.003:.003)
        const x=stringX(stop.string,y)
        const p=pressing[stop.digit]
        pressing[stop.digit]={note:{...stop,x,y},x:mix(p.x,x,pressure),
          y:mix(p.y,y,pressure),pressure,offset:0}
      }
    }
    // Move the whole dyad grip together. Ease pressure across the
    // intervening frets without opening and rebuilding the hand.
    if(a.lower&&b.lower&&a.digit===b.digit&&a.lower.digit===b.lower.digit&&a!==b&&dt<.42){
      const slide=a.string===b.string
      const pressure=a.octaveSlide||a.fret===b.fret&&a.lower.fret===b.lower.fret?1:1-(slide?.35:1)*Math.sin(Math.PI*u)**2
      for(const [from,to] of [[a,b],[a.lower,b.lower]]){
        const x=mix(from.x,to.x,u),y=mix(from.y,to.y,u)
        const note=u===0?from:{...(u<.5?from:to),x,y}
        pressing[from.digit]={note,x,y,pressure,offset:0}
      }
    }
    if(b.link==='/'&&a!==b&&!b.lower&&age>=0){
      const x=mix(a.x,b.x,u),y=mix(a.y,b.y,u)
      pressing[a.digit]={note:{...a,x,y},x,y,pressure:1,offset:0}
    }
    // Roll a planted fingertip across neighbouring strings at one
    // fret. Separate the pressure from the sideways motion of the wrist.
    if(a!==b&&a.digit===0&&b.digit===0&&a.fret===b.fret&&
      !a.gripY&&!b.gripY&&!a.lower&&!b.lower&&Math.abs(a.string-b.string)===1&&dt<.25){
      const offset=.0037*bendAt(a,age)*(1-u)
      const x=mix(a.x,b.x,u)-offset
      pressing[0]={note:u<.5?a:b,x,y:a.y,pressure:1-.15*Math.sin(Math.PI*u)**2,offset}
    }
    // Track the two pads independently. On a shake the wrist releases
    // both bends before the fingers slide together down the neck.
    const paths=a.unison??a.shake??a.squeeze
    const release=a.squeeze?a.duration:paths?Math.min(dt-.002,a.duration+.036):0
    if(paths&&age>=0&&age<release&&(!a.glide||age<a.glide[0][0])){
      const hold=a.squeeze?1:1-ease(a.duration,release,age)
      for(const stop of [a,a.lower]){
        const p=pressing[stop.digit]
        const offset=.0037*glidePitch(paths[stop.string],age)*hold
        pressing[stop.digit]={note:stop,x:mix(p.x,stop.x,hold)-offset,
          y:mix(p.y,stop.y,hold),pressure:Math.max(hold,p.pressure),offset}
      }
    }
    const bend=a.unison?pressing[a.lower.digit].offset:pressing[a.digit]?.offset??0
    if(bend>0){
      // The two nearer fingers follow the ring finger into a whole-tone bend.
      const assist=ease(0,.004,bend)
      const pushed=a.unison?a.lower:a
      for(const [i,p] of pressing.entries())if(i<pushed.digit&&!p.note){
        p.x=mix(p.x,pushed.x-bend*(i===1?.91:.65),assist)
        p.pressure=(i===1?.88:.69)*assist
      }
    }
    const span=Math.min(a.duration,a===b?a.duration:dt)
    const pad=pressing[a.digit]
    const roll=!paths&&!sliding&&pad?.note===a?sustain(a,age,span)*ease(.86,1,pad.pressure):0
    if(roll){
      // Keep the wire and the active pad together. The supporting
      // fingers on a bend travel with the hand without another attack.
      const travel=.00155*roll
      pad.x-=travel
      pad.offset+=travel
      for(const p of pressing)if(!p.note)p.x-=travel*p.pressure
    }
    const stops=[]
    for(const p of pressing)if(p.note){
      if(p.note.feedback==='chime')continue
      const s=p.note.string,last=stops[s]
      if(p.note.muted){
        const pressure=fretPressure(p.note)
        p.relief=(stringZ(p.y)-.00673)*(1-pressure)*p.pressure
        stops[s]={...p,pressure:pressure*p.pressure}
        continue
      }
      if(!last||last.pressure<p.pressure||last.pressure===p.pressure&&p.y<last.y)stops[s]=p
    }
    // Intersect the forearm's arc with the moving string. The elbow is
    // planted on the rim. Y follows the arc instead of bending the wrist.
    const {a:stroke,b:next}=stream(strokes,t)
    const since=t-stroke.time,toNext=next.time-t,pre=since<0
    const {flight,offset}=pickPath(stroke,next,since,stroke===next?1:next.time-stroke.time)
    const sweeping=stroke.rake&&stroke.rake===next.rake&&stroke!==next&&since>=0
    const clearance=sweeping?0:pre?ease(0,.034,-since):ease(0,.028,stroke===next?since:Math.min(since,toNext))
    const skip=(stroke.underBend||next.underBend)&&Math.abs(stroke.string-next.string)>1
    const liftPick=skip?.0064*Math.sin(Math.PI*flight):0
    const rest=pre?ease(.052,.16,-since):ease(.054,.16,since)*(stroke===next?1:ease(.05,.16,toNext))
    let y=.235,x,z
    for(let j=0;j<6;j++){
      x=mix(stringX(stroke.string,y),stringX(next.string,y),flight)+offset
      z=mix(pressedZ(stroke,y),pressedZ(next,y),flight)+(.0035+.006*rest)*clearance+liftPick
      y=elbow.y+Math.sqrt(span2-(x-elbow.x)**2-(z-elbow.z)**2)
    }
    // Let the head and instrument respond over the whole gesture, never snap
    // back in the few milliseconds that it takes a string to straighten.
    const lift=bends.reduce((out,n,i)=>{
      const dt=t-n.time
      return Math.max(out,ease(-.086,.12,dt)*ease(.381,.14,dt)*[.74,.45,.98,.63][i%4])
    },0)
    // A single slower neck lift per phrase, independent of wrist vibrato.
    const rock=a.rock
    const neck=rock ? .46*ease(rock.start,rock.start+.32,t)*ease(rock.end,rock.end-.31,t):
      a.gripY?0:ease(.44,.9,span)*ease(0,.29,age)*ease(span,span-.25,age)
      *(.74+.26*Math.cos(5*(age-.29)))*ease(3.3,1.2,age)
    const accent=age<0?0:(a.velocity/127)*Math.exp(-age/.106)

    let ringing
    if(openPicks.length&&t>=openPicks[0].time&&t<openPicks.at(-1).time+sustainOpen){
      for(let i=nextIndex(openPicks,t)-1;i>=0&&openPicks[i].time+sustainOpen>t;i--){
        const hit=openPicks[i]
        if(t<hit.time+hit.duration)(ringing??=[])[hit.string]??=hit
      }
    }
    return {t,section,a,b,active,center,string,flat,palmX,guard,pressing,rest,accent,dyad,brush,openD,openE,ringing,
      bend,lift,roll,neck,stops,pick:{x,y,z}}
  }
  // A quick position change can lift the pad before the string finishes
  // ringing. End pressure automation at that lift. Solve once per attack,
  // against the same fret plan the visible fingers and the monitor use.
  for(const n of notes)if(n.pressurePath){
    const held=age=>{
      const p=sample(n.time+age).stops[n.string]
      return p?.note===n&&p.pressure>=.999999&&Math.abs(p.y-n.y)<.00001&&Math.abs(p.x+p.offset-n.x)<1e-9
    }
    const path=n.pressurePath
    let end=Math.min(n.duration,path.at(-1)[0])
    if(!held(end)){
      let lo=0
      while(end-lo>.0005){
        const mid=(lo+end)/2
        if(held(mid))lo=mid
        else end=mid
      }
      end=lo
    }
    if(end>.001)n.bendPath=[...path.filter(([dt])=>dt<end),[end,glidePitch(path,end)]]
  }
  return {notes,sample}
}
