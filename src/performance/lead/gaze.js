import { attack,end as showEnd,glanceAtSinger } from '../ano/clock.js'
import { beat,duration } from '../score.js'
import { clamp,ease,mix } from './tablature.js'
import { v } from './rig.js'

const hold=(t,start,end,ramp)=>ease(start,start+ramp,t)*ease(end,end-ramp,t)
// Score bars where a repeated figure or change of articulation warrants
// checking the picking hand. The remaining figures favour the frets.
const pickingChecks=[
  [5,7],[21,23],[37,38.5],[48,50],[70,72],[81,83],
  [97,98.5],[108,110],[135,137],[152,154],[174,175.6]
].map(([a,b])=>[(a-1)*beat*4,(b-1)*beat*4])

// Read the phrase rather than following every fret at picking speed.
// Each change starts a little before the left hand moves. Overlapping
// ramps average fast passages and give identical poses after a seek.
function fretAt(notes,i,t){
  let first=i
  while(first>0&&notes[first].time>t-.38)first--
  let y=notes[first].center
  for(let j=first+1;j<notes.length&&notes[j].time<t+.56;j++){
    const n=notes[j]
    y+=(n.center-notes[j-1].center)*ease(n.time-.56,n.time+.38,t)
  }
  return y
}

export function leadGaze(notes,board){
  // Look over during the introduction, the count-in and actual gaps in
  // the lead part. Let a sustained note settle first. Reserve time to
  // find the next fret, and don't turn away while reaching for a switch.
  const breaks=[[-7.6,-4.4,.81],[-1.36,notes[0].time-.27,.82]]
  for(const [i,n] of notes.entries()){
    if(n.song!==2&&notes[i+1]?.song===2){
      breaks.push([n.time+n.duration-.44,attack-5.42,1.12])
      continue
    }
    const endTime=n.song===2?showEnd:duration
    const next=notes[i+1]?.time??endTime
    // The short top harmonic ends before the other five wires do.
    // Stay on the guitar until the deliberate cue to the singer.
    if(n.bend||n.feedback==='chime'||next-n.time<1.45)continue
    const last=i===notes.length-1
    const start=n.time+(last?n.duration-.44:Math.min(n.duration+.05,.66))
    const end=last?endTime+.9:Math.min(next-.22,start+3.65)
    if(end-start<.98||board.events.some(e=>e.time>start-.55&&e.time<end+.8))continue
    breaks.push([start,end,Math.min(.79,.42*(end-start))])
  }
  const glance=t=>breaks.reduce((w,[start,end,ramp])=>Math.max(w,hold(t,start,end,ramp)),0)

  // The two quick switches before the key change share a single look down.
  const pedals=[]
  for(const e of board.events){
    const last=pedals.at(-1),x=board.switches.get(e.effect).rest.x
    if(last&&e.time-last.time<1.46){
      last.until=e.time
      last.to=x
    }else pedals.push({time:e.time,until:e.time,x,to:x})
  }
  return function gaze(f,point,chest,singer,visitor,watch=0){
    const {t}=f
    const relax=Math.max(glance(t),glanceAtSinger(t))
    const eyes=Math.max(glance(t+.13),glanceAtSinger(t+.13))
    // Look along the speaking length of the strings. Drift closer to the
    // picking hand on repeated figures, and lead the shift into the solo.
    const fret=fretAt(notes,f.a.index,t)
    const check=pickingChecks.reduce((w,[a,b])=>Math.max(w,hold(t,a,b,.68)),0)
    const target=point(0,mix(mix(fret-.038,.266,.09+.78*check),.208,watch),.013)
    const angles=p=>{
      const d=p.clone().sub(chest.p).applyQuaternion(chest.q.clone().invert()).sub(v(0,.22,.026))
      return [Math.atan2(d.x,d.z),Math.atan2(-d.y,Math.hypot(d.x,d.z))]
    }
    const [across,down]=angles(target)
    const [turn,level]=singer?angles(singer):[0,.035]
    let yaw=mix(.51*across,clamp(.77*turn,-.79,.79),relax)
    let pitch=mix(clamp(.41*down,.29,.43),clamp(level,-.19,.12),relax)
    let x=mix(clamp(.83*across,-.85,.85),clamp((turn-yaw)*2.75,-.94,.94),eyes)
    let y=mix(clamp(.91*down,.76,.96),clamp((level-pitch)*2.9,-.55,.45),eyes)
    for(const e of pedals){
      if(t<e.time-.85||t>e.until+.46)continue
      const side=e.time===e.until?e.x:mix(e.x,e.to,ease(e.time+.13,e.until-.29,t))
      const foot=hold(t,e.time-.72,e.until+.46,.36)
      const eye=hold(t+.1,e.time-.72,e.until+.46,.36)
      yaw=mix(yaw,side*.82,foot)
      pitch=mix(pitch,.446,foot)
      x=mix(x,side*1.5,eye)
      y=mix(y,.98,eye)
    }
    if(visitor?.head){
      const [turn,level]=angles(visitor.target)
      yaw=mix(yaw,clamp(.81*turn,-.76,.76),visitor.head)
      pitch=mix(pitch,clamp(.84*level,-.35,.32),visitor.head)
    }
    return {pitch,yaw,x,y,relax}
  }
}
