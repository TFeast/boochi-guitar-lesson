import {bassFingers,nextIndex,sectionAt} from './score.js'
import {bassMotion} from './bass-motion.js'

// Instrument coordinates in metres. The fourth string is the thick low E
// at negative X. Increasing Y goes towards the nut, away from the bridge.
export const bridge=.055,scale=.864,nut=bridge+scale
export const tuning=[null,43,38,33,28]
// Only the lowest string is retuned for the second song. This is also
// the sensor's reference when the performing hand misses a stop.
export const openString=(string,dropD)=>dropD&&string===4?26:tuning[string]
export const wireY=fret=>bridge+scale*2**(-fret/12)
export const stringX=(string,y)=>(2.5-string)*(.019-.0085*(y-bridge)/scale)
export const stringZ=y=>.014-.006*(y-bridge)/scale
export const radius=string=>.00128-(4-string)*.00023
export const pluck=.218
export const pluckY=(j,k)=>pluck+[.021,.003,-.015,-.031][j]*k
export const stopY=fret=>wireY(fret-.161)
// Interpolate from the bridge to the fret crown and back to the nut.
// The short span behind the fret is held against it by the fingertip.
export function pressedZ(string,y,press){
  if(!press||!press.fret||press.string!==string)return stringZ(y)
  const crown=.00657+radius(string),stop=wireY(press.fret)
  const held=y<stop?lerp(.014,crown,(y-bridge)/(stop-bridge)):
    lerp(crown,.008,clamp((y-press.y)/(nut-press.y)))
  return lerp(stringZ(y),held,press.amount)
}
export const pitchName=midi=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]+(Math.floor(midi/12)-1)
const clamp=x=>Math.min(1,Math.max(0,x))
const lerp=(a,b,t)=>a+(b-a)*t
const smooth=(x,a,b)=>{
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
const distances=[.028,.009,-.01,-.028]

// Work backwards from the whole phrase. Reaching a given fret with the
// index or little finger changes the wrist position by more than 6 cm.
// Penalise fast shifts, crossed digits, and changing finger on repeated
// notes. Open strings leave time to move the fretting hand silently.
function assign(notes,k){
  const rows=[]
  for(const [index,note] of notes.entries()){
    const {midi,string,fret,finger}=note
    if(openString(string,note.dropD)+(note.tuningOffset??0)+fret!==midi||!bassFingers.includes(finger))
      throw Error('unusable bass fingering at bar '+note.bar)
    if(!fret)continue
    const y=stopY(fret)
    const row=distances.map((offset,digit)=>{
      const anchor=y-k*offset
      const exit=note.slide?stopY(note.slide.fret)-k*offset:anchor
      const over=Math.max(0,anchor-.861,exit-.861)
      const effort=[0,.16,.41,.62][digit]+over*350+
        Math.max(0,.637-anchor)*66+(string===4&&digit===3?.88:0)+
        (note.slide&&note.string===4?[0,1.3,3,6][digit]:0)
      let cost=Infinity,previous
      if(!rows.length)cost=effort
      else for(const prev of rows.at(-1)){
        const gap=note.time-prev.note.time
        const same=fret===prev.note.fret&&string===prev.note.string
        // Carry the slide onto the neighbouring wire. Changing fingers
        // within the repeated eighths on either side shortens a held F♯.
        const glide=prev.note.slide
        const landing=glide?.join&&(glide.fret===fret||
          glide.path&&glide.end>=note.time-.001&&string===prev.note.string&&Math.abs(glide.fret-fret)<=1)
        if(digit!==prev.digit&&(landing||note.blueBass&&same&&gap<.19))continue
        const travel=Math.abs(prev.exit-anchor)/Math.max(.14,gap)
        const crossed=(note.fret-prev.note.fret)*(digit-prev.digit)<0
        const penalty=travel*2.8+travel*travel*3.9+(crossed?.67:0)
          +(same&&digit!==prev.digit?5:0)
        const value=prev.cost+effort+penalty*(1-smooth(gap,.45,1.6))
        if(value<cost){cost=value;previous=prev}
      }
      return {index,note,digit,anchor,exit,cost,previous}
    })
    rows.push(row)
  }
  let path=rows.at(-1)?.reduce((a,b)=>a.cost<b.cost?a:b)
  const stops=notes.map(event=>({event,digit:-1}))
  while(path){
    const {index,digit,anchor}=path
    Object.assign(stops[index],{digit,anchor,exit:path.exit})
    path=path.previous
  }
  let last
  for(let i=0;i<stops.length;){
    if(stops[i].digit>=0){last=stops[i++];continue}
    const start=i
    while(i<stops.length&&stops[i].digit<0)i++
    const next=stops[i]
    // A fretting slide into an open note leaves the hand at its exit.
    // Use the open note's duration to travel instead of snapping back
    // to the original fret before the pick reaches the free string.
    const landed=last?.event.blueBass&&last.event.slide?.join
    for(let j=start;j<i;j++){
      stops[j].anchor=landed?lerp(last.exit,next?.anchor??last.exit,(j-start)/(i-start)):
        last&&next?lerp(last.anchor,next.anchor,(j-start+1)/(i-start+1)):
        (last??next)?.anchor??.744
    }
  }
  return stops
}

function fretHand(notes,k){
  const stops=assign(notes,k)
  const list=stops.map(({event,digit,anchor})=>{
    const {time,string,fret}=event
    const x=stringX(string,anchor)
    // A fretted note depresses only its own string onto the crown of
    // the fret. The other fingertips stay above the fingerboard.
    const fingers=distances.map((offset,i)=>{
      // When the middle finger reaches D or G the index has to travel
      // with it. Keep the two middle joints apart during the crossing.
      const fan=i===0&&digit===1?smooth(x,-.001,.016):0
      const hover=[-.013,-.011,-.007,-.002][i]+.35*x+.0085*fan*k
      // Stay close enough to mute or re-fret, while leaving the open
      // string free to vibrate even on a smaller player's bass.
      const height=stringZ(anchor)+radius(4)+[.004,.0055,.007,.009][i]*k
      const y=anchor+(offset+.004*fan)*k
      return {hover,height,y,x:i===digit?stringX(string,y):hover}
    })
    const {slide}=event
    const shift=slide?stopY(slide.fret)-stopY(fret):0
    const hold=slide?.hold?stopY(slide.hold.fret)-stopY(fret):0
    return {time,end:time+event.duration,string,digit,fret,anchor,fingers,slide,shift,hold}
  })
  function sample(t){
    const j=nextIndex(list,t)
    const a=list[Math.max(0,j-1)],b=list[Math.min(j,list.length-1)]
    const pause=j===0||j===list.length||b.time-a.end>.28
    // A slide moves the whole hand along the neck with one pad down.
    // Use its exit position to prepare the next note, even on a seek.
    const slide=a.slide
    // A held intermediate stop belongs to the original pluck. Resolve
    // both legs from the same clock, including a seek into the plateau.
    function curveOffset(path){
      const j=nextIndex(path,t),p=path[Math.max(0,j-1)],q=path[j]??p
      const amount=q===p?0:Math.max(0,Math.min(1,(t-p.time)/(q.time-p.time)))
      return Math.min(nut,stopY(lerp(p.fret,q.fret,amount)))-stopY(a.fret)
    }
    const slip=!slide?0:slide.path?curveOffset(slide.path):slide.hold?
      a.hold*smooth(t,slide.start,slide.hold.start)+(a.shift-a.hold)*smooth(t,slide.hold.end,slide.end):
      a.shift*smooth(t,slide.start,slide.end)
    const distance=Math.abs(a.anchor+a.shift-b.anchor)
    // A local change only needs a short lift at the end of the note.
    // Reserve more time for a string crossing or a long position shift.
    const liftTime=a.digit!==b.digit&&b.digit>=0?.066:.052
    // The release begins 6 ms before travel. Keep the pad down until
    // the slide arrives, then let it cross to the neighbouring wire.
    const gap=a.slide?.join?Math.min(b.time-a.slide.end-.006,b.fret?.44:.032):.44
    const available=a.slide?.path?Math.max(.029,gap):gap
    const travel=Math.min(available,liftTime+distance*.55+.009*Math.abs(a.string-b.string),
      (b.time-a.time)*.86)
    // During a rest use the available time to set up the next position.
    // Travel with the pads raised and wait there before pressing. The
    // existing pressure timing still owns the actual release and attack.
    const free=b.time-a.end
    const prepare=Math.min(.78,.39+1.44*distance,free-.41)
    const u=a===b?0:free>.75?smooth(t,b.time-.17-prepare,b.time-.17):
      smooth(t,b.time-travel,b.time-.009)
    const onward=slide?.path&&slide.end>=b.time-.001&&Math.abs(slide.fret-b.fret)<=1
    const same=a.string===b.string&&(onward||(slide?.fret??a.fret)===b.fret)&&a.digit===b.digit
    const approach=smooth(t,b.time-.142,b.time-.022)
    const leave=1-smooth(t,a.end-.016,a.end+.126)
    const from=!j?0:pause?leave:1,to=j===list.length?0:pause?approach:1
    const pressure=(i)=>{
      if(same&&!pause)return +(i===a.digit)
      const release=a===b?1:1-smooth(t,Math.max(a.time+.014,b.time-travel-.006),b.time-travel*.54)
      const press=a===b?1:smooth(t,b.time-Math.min(travel*.54,.084),b.time-.006)
      return Math.max(i===a.digit?from*release:0,i===b.digit?to*press:0)
    }
    const anchor=lerp(a.anchor+slip,b.anchor,u)
    const goals=a.fingers.map((f,i)=>{
      const next=b.fingers[i],p=pressure(i)
      // For a string crossing on one finger only clear the neighbouring
      // wire. Retracting to the full rest shape causes a flick on return.
      const crossing=i===a.digit&&i===b.digit&&!pause&&!same
      const height=crossing?.015+.0025*smooth(distance,.03,.12):lerp(f.height,next.height,u)
      const start=slip&&i===a.digit?stringX(a.string,f.y+slip):f.x
      const x=lerp(start,next.x,u),z=.00657+2*lerp(radius(a.string),radius(b.string),u)
      return {x,y:lerp(f.y+slip,next.y,u),z:lerp(height,z,p),pressure:p}
    })
    const held=u<.5?a:b
    let press=null
    if(held.digit>=0){
      const y=onward?goals[held.digit].y:held.fingers[held.digit].y+(held===a?slip:0)
      const fret=held===a&&slip ? .161-12*Math.log2((y-bridge)/scale) : held.fret
      press={fret,string:held.string,y,amount:goals[held.digit].pressure}
    }
    const cross=lerp(stringX(a.string,a.anchor+slip),stringX(b.string,b.anchor),u)
    return {anchor,goals,press,cross}
  }
  return {stops,list,sample}
}

// Keys in seconds relative to release. A short approach, a displacement
// towards the heavier string, a rest stroke and a slower return. Each
// finger has its own clock, including repeats at a bar line.
const stroke=[
  [-.121,.008,.015,0],[-.059,.005,.006,0],[-.021,.002,.0017,.4],
  [0,0,0,1],[.033,-.008,.0042,.29],[.066,-.010,.011,0],[.134,.008,.015,0]
]
function pluckingFinger(track,t){
  if(!track.length)return {dx:.008,dz:.015,hit:0,note:null}
  const i=nextIndex(track,t)
  const a=track[Math.max(0,i-1)],b=track[Math.min(i,track.length-1)]
  const note=t-a.time<=b.time-t?a:b
  let dt=t-note.time
  // When the score asks for the same finger twice in quick succession,
  // compress both releases equally. The midpoint is a common rest pose.
  if(a!==b)dt*=Math.max(1,.268/(b.time-a.time))
  const j=Math.max(1,stroke.findIndex(v=>dt<=v[0]))
  if(dt<=stroke[0][0]||dt>=stroke.at(-1)[0])return {dx:.008,dz:.015,hit:0,note}
  const start=stroke[j-1],end=stroke[j],s=smooth(dt,start[0],end[0])
  const amp=.64+.41*note.velocity/127
  const dx=lerp(start[1],end[1],s)
  return {dx:dx<0?dx*amp:dx,dz:lerp(start[2],end[2],s),
    hit:lerp(start[3],end[3],s)*amp,note}
}
export function bassLine(notes,k){
  if(!notes.length)throw Error('the timeline has no bass part')
  const fretting=fretHand(notes,k)
  const motion=bassMotion(fretting.stops)
  const tracks=bassFingers.map(id=>notes.filter(note=>note.finger===id))
  const sample=t=>{
    const i=nextIndex(notes,t)
    const a=notes[Math.max(0,i-1)],b=notes[Math.min(i,notes.length-1)]
    const current=i&&t<=a.time+a.duration?a:null
    const section=a.section??sectionAt(t)
    const left=fretting.sample(t)
    const rest=b.time-a.time-a.duration
    const flow=rest>.75?smooth(t,b.time-.48,b.time-.13):
      smooth(t,b.time-Math.min(.138,(b.time-a.time)*.88),b.time-.021)
    const string=lerp(a.string,b.string,flow)
    // Transfer the thumb once per crossing, even when a stroke skips a string.
    const pickup=lerp(+(a.string===4),+(b.string===4),flow)
    const restString=4-lerp(+(a.string===1),+(b.string===1),flow)
    const strokes=tracks.map((track,j)=>{
      const m=pluckingFinger(track,t),y=pluckY(j,k)
      // Keep the shorter digits gently curled during recovery. All four
      // strokes still terminate at the actual surface of the chosen string.
      const dx=m.dx>0?m.dx*[1,1,.81,.28][j]:m.dx
      const dz=j===3?.62*m.dz:m.dz
      const z=pressedZ(Math.round(string),y,left.press)+radius(string)+dz
      return {...m,dx,dz,x:stringX(string,y)+dx,y,z}
    })
    return {time:t,index:i-1,event:current,section,left,strokes,string,pickup,restString,
      ...motion(t),activity:Math.max(...strokes.map(s=>s.hit))}
  }
  return {sample,stops:fretting.stops,anchorAt:t=>fretting.sample(t).anchor}
}
