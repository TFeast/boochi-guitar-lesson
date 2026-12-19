import {nextIndex,step} from '../score.js'
import {smooth} from './singing.js'

// Metres, in the Junior DC's own coordinate system. +x crosses the strings
// from the low E towards the high E. +y follows the neck towards the nut.
export const bridge=.165,scale=.62865,nut=bridge+scale
export const open=[0,64,59,55,50,45,40]
export const gauge=s=>(.62-(6-s)*.075)*.001
export const wireY=fret=>bridge+scale*Math.pow(2,-fret/12)
export const stringX=(s,y)=>(3.5-s)*(.0104-.0034*(y-bridge)/scale)
export const freeZ=y=>.014-.006*(y-bridge)/scale
export const pickY=.3
const mix=(a,b,k)=>a+(b-a)*k
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const pressZ=s=>.00659+gauge(s)

function shape(notes){
  const root=notes[0],last=notes.at(-1)
  let positions=notes.map(({string:s,fret:f,midi})=>({s,f,midi}))
  // Four extended voicings in the exposed pre-chorus span up to six
  // frets. Play the same high note on the next string instead of stretching
  // an extra 12-15 cm. The intervening string is damped by the index.
  if(last.fret-root.fret>4){
    const n=positions.at(-1)
    n.s--;n.f=n.midi-open[n.s]
  }
  const fretted=positions.filter(n=>n.f)
  const low=Math.min(...fretted.map(n=>n.f))
  const high=Math.max(...fretted.map(n=>n.f))
  const anchor=low===high?wireY(low)-.009:mix(wireY(low),wireY(high),.48)+.011
  const fingers=Array(4).fill(null)
  for(let i=0;i<fretted.length;i++){
    const n=fretted[i]
    const finger=notes[positions.indexOf(n)].fingerIndex??(low===high?i:!i?0:n.f===low?1:i+1)
    const same=fretted.filter(o=>o.f===n.f)
    const space=(same.length===2&&same[0]===n||fretted.length===2&&high!==low&&n.f===high)?.0146:.00355
    const y=wireY(n.f)+space
    fingers[finger]={...n,x:stringX(n.s,y),y,z:pressZ(n.s)+gauge(n.s),finger}
  }
  return {positions,anchor,fingers,key:positions.map(n=>n.s+'-'+n.f).join('/')}
}

export {recordedRhythm} from './rhythm.js'

export function compileGuitar(notes){
  const groups=[]
  for(const note of notes){
    if(!groups.length||note.time-groups.at(-1)[0].time>.018)groups.push([])
    groups.at(-1).push(note)
  }
  return groups.map((group,index)=>{
    const first=group[0],last=group.at(-1)
    const byPitch=group.slice().sort((a,b)=>a.midi-b.midi)
    const grip=shape(first.chord??byPitch)
    const slide=group.find(n=>n.pitchCurve)
    const strings=group.map(e=>grip.positions.find(p=>p.midi===e.midi).s)
    const angles=group.map((e,i)=>({time:e.time,s:strings[i],x:stringX(strings[i],pickY),note:e}))
    return {time:first.time,end:last.time,bar:first.bar,index,grip,angles,slide,from:angles[0].x,to:angles.at(-1).x,
      dir:first.direction==='down'?1:-1,muted:first.muted,force:Math.max(...group.map(e=>e.velocity))/127,
      release:Math.max(...group.map(e=>e.time+e.duration))}
  })
}

function strumming(t,stroke,previous,next){
  const {time,end,from,to,dir,muted,force,angles}=stroke
  const up=t<time
  const dt=up?time-t:t-end
  const step=up?-dir:dir
  const gap=up?time-(previous?.end??time-2):(next?.time??end+2)-end
  const reach=Math.min(gap*.42,.058)*(.64+.36*force)
  const travel=(muted?.0068:.0154)*(.62+.38*force)*clamp(gap/.11,.66,1)
  // Traverse each scheduled string at its actual rake time. Outside the
  // contact arc slow down towards the turnaround and clear the string plane.
  let x,z=freeZ(pickY)
  if(dt<=1e-9&&!up){
    const j=Math.min(angles.length-1,Math.max(1,nextIndex(angles,t)))
    const a=angles[j-1],b=angles[j]
    x=a?mix(a.x,b.x,clamp((t-a.time)/(b.time-a.time),0,1)):b.x
  }else{
    const u=clamp(dt/reach,0,1)
    x=(up?from:to)+step*travel*(1-(1-u)**3)
    z+=smooth(.0009,.011,dt)*(muted?.003:.0064)
  }
  return {x,z,roll:dir*.076+(.015-x)*2.39,attack:Math.min(1,Math.max(0,1-dt/.073))*force}
}
export function pickAt(t,before,after){
  if(before&&t<=before.end)return strumming(t,before)
  const gap=(after?.time??t+2)-(before?.end??t-2)
  const a=before?strumming(t,before,null,after):null
  const b=after?strumming(t,after,before):null
  const blend=(a,b,f)=>({
    x:mix(a.x,b.x,f),z:mix(a.z,b.z,f)+.005*4*f*(1-f),
    roll:mix(a.roll,b.roll,f),attack:mix(a.attack,b.attack,f)
  })
  if(gap>.26){
    // Finish on the far side of the last string. Lift straight off the
    // soundboard and stay there for the whole rest, including held chords.
    // Crossing back to a generic centre pose reads as a second strum.
    const rest={x:a?.x??b.x,z:freeZ(pickY)+.0132,roll:a?.roll??b.roll,attack:0}
    if(a&&t<before.end+.094)return blend(a,rest,smooth(before.end+.023,before.end+.094,t))
    if(b&&t>after.time-.107)return blend(rest,b,smooth(after.time-.107,after.time-.042,t))
    return rest
  }
  return blend(a,b,smooth(.24,.76,(t-before.end)/gap))
}

function freeFinger(grip,i){
  // Keep every free fingertip on its own side of the active ones, including
  // open chords and the shorter two-string palm-mute shape.
  let y=grip.anchor+[.027,.009,-.01,-.027][i]
  for(let k=0;k<4;k++){
    const p=grip.fingers[k]
    if(!p)continue
    if(k>i)y=Math.max(y,p.y+.013*(k-i))
    if(k<i)y=Math.min(y,p.y-.013*(i-k))
  }
  return {x:[-.004,-.01,-.002,.009][i],y,z:[.022,.034,.03,.023][i],s:0,f:0}
}
function fretting(t,previous,next){
  const a=(previous||next).grip,b=(next||previous).grip
  const gap=previous&&next?next.time-previous.end:1
  const distance=Math.abs(b.anchor-a.anchor)
  const duration=Math.min(gap*.889,.079+.64*distance)
  const c=!next||!previous||a.key===b.key?0:smooth(next.time-duration-.006,next.time-.006,t)
  // Release pressure to cut the sound. Keep the fingers on the strings
  // for muting, then seat the next shape on the pickup.
  const rest=previous&&gap>.26?smooth(previous.release,previous.release+.061,t)
    *(next?smooth(next.time-.015,next.time-.09,t):1):0
  const left=blendGrip(a,b,c,rest)
  if(previous?.slide)slideOut(left,previous.slide,t-previous.slide.time)
  return left
}

// Move the palm with the sliding string. The other pads leave the
// strings when the initial chord ends. Interpolate the rate, as Web Audio
// does, and lift off at the first fret for the final open note.
export function slideOut(left,note,elapsed){
  const curve=note.pitchCurve
  if(elapsed<curve[0][0])return
  const i=curve.findIndex(([time])=>time>elapsed)
  const [t0,p0]=curve[i<0?curve.length-1:i-1]
  const [t1,p1]=curve[i]??[t0,p0]
  const u=t1>t0?(elapsed-t0)/(t1-t0):0
  const fret=note.fret+12*Math.log2(mix(2**(p0/12),2**(p1/12),u))
  // The ring finger reaches fret one while the thumb stays on the neck.
  // Settle back during the rest, before preparing the next pickup.
  const reach=note.string===5
  const follow=reach?1-smooth(note.duration+.06,note.duration+.32,elapsed):1
  if(!follow)return
  const travel=(wireY(Math.max(1,fret))-wireY(note.fret))*follow
  const palm=reach?Math.min(travel,nut-.021-left.anchor):travel
  left.anchor+=palm
  for(const p of left.goals){
    const root=p.s===note.string
    p.y+=reach&&!root?Math.min(palm,nut-.005-p.y):travel
    if(!p.s)continue
    p.x=stringX(p.s,p.y)
    const lift=root?smooth(1,0,fret):smooth(curve[0][0],curve[0][0]+.034,elapsed)
    p.z+=.012*lift*follow
    p.amount*=1-lift
    if(root)p.f=Math.max(1,fret)
    if(p.amount>.001)left.press[p.s]={fret:p.f,x:p.x,y:p.y,amount:p.amount}
    else delete left.press[p.s]
  }
}

// The player follows the same scored contacts but changes grip on input.
export function blendGrip(a,b,c,rest=0){
  const anchor=mix(a.anchor,b.anchor,c)
  const goals=[]
  const press={}
  for(let i=0;i<4;i++){
    const p=a.fingers[i]||freeFinger(a,i),q=b.fingers[i]||freeFinger(b,i)
    const held=p.s===q.s&&p.f===q.f
    const arc=held?0:4*c*(1-c)
    const z=mix(p.z,q.z,c)+.013*arc+.0018*rest
    const x=mix(p.x,q.x,c),y=mix(p.y,q.y,c)
    const contact=held||c<.5?p:q
    const amount=contact.s?(1-rest)*smooth(.008,0,z-contact.z):0
    goals.push({x,y,z,s:contact.s,f:contact.f,amount})
    if(amount>.001)press[contact.s]={fret:contact.f,x,y,z,amount}
  }
  return {anchor,goals,press,rest}
}

export function guitarAt(track,t){
  if(track.sample)return track.sample(t)
  const j=nextIndex(track,t)
  const prev=track[j-1],next=track[j]
  const right=pickAt(t,prev,next),left=fretting(t,prev,next)
  right.damp=mix(+(prev?.muted||0),+(next?.muted||0),prev&&next?smooth(Math.max(prev.end,next.time-.083),next.time,t):0)
  return {time:t,prev,next,right,left}
}
export function stringHeight(s,y,press){
  const p=press[s]
  if(!p)return freeZ(y)
  const stop=wireY(p.fret)
  const h=y<=stop?mix(.014,pressZ(s),(y-bridge)/(stop-bridge)):
    y<=p.y?pressZ(s):mix(pressZ(s),.008,(y-p.y)/(nut-p.y))
  return mix(freeZ(y),h,p.amount)
}

