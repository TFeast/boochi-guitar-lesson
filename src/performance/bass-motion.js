import {beat,nextIndex,sectionAt} from './score.js'
import {secondSections,bar as liveBar,beat as liveBeat} from './ano/clock.js'

// All cues are in score time. The same pose must come back on a seek,
// with no accumulated spring velocity or frame-rate dependent damping.
function ease(t,start,end){
  const u=Math.max(0,Math.min(1,(t-start)/(end-start)))
  return u*u*u*(10+u*(6*u-15))
}
function hold(t,start,end,into,out){
  return ease(t,start-into,start)*(1-ease(t,end,end+out))
}

// Close changes of position share a single glance down the neck. The
// player can leave her eyes there while the fingers move between frets.
function extend(spans,start,end,join){
  const last=spans.at(-1)
  if(last&&start-last.end<join)last.end=Math.max(last.end,end)
  else spans.push({time:start,end})
}
function weight(spans,t,into,out){
  const next=nextIndex(spans,t+into)
  if(!next)return 0
  const {time,end}=spans[next-1]
  return hold(t,time,end,into,out)
}

export function bassMotion(stops){
  const phrases=[],positions=[],accents=[]
  const sectionFor=n=>n.section??(n.song===2?secondSections.findLast(s=>s.start<=n.time):sectionAt(n.time))
  for(const [i,{event:n,anchor}] of stops.entries()){
    const prev=stops[i-1],time=n.time,end=time+n.duration
    const gap=prev?time-prev.event.time-prev.event.duration:Infinity
    const entry=gap>.75,section=sectionFor(n)
    const change=!prev||sectionFor(prev.event)!==section
    extend(phrases,time,end,1.6)
    if(entry||n.slide||n.fret>10||Math.abs(anchor-prev.anchor)>.075){
      extend(positions,time-.14,n.slide?.end??time+.27,1.65)
    }

    // Settle on the first attack after silence and on selected changes
    // of bass note. Repeated eighths belong to the plucking fingers.
    const bar=4*(n.period??(n.song===2?liveBeat:beat))
    const down=n.festival?n.beat===1:Math.abs(time-(n.song===2?liveBar(n.bar-1):(n.bar-1)*bar))<.055
    const strong=down&&n.velocity>=108&&n.midi!==prev?.event.midi
    const elapsed=time-(accents.at(-1)?.time??-Infinity)
    if(!entry&&!change&&(!strong||elapsed<2*bar-.02))continue
    const loud=['hook','out','riff','solo'].includes(section.kind)
    const strength=(entry?1:change?.84:.55)*(loud?1:.73)
    accents.push({time,strength,release:loud?.54:.73})
  }
  const first=phrases[0].time,last=stops.at(-1).event
  return t=>{
    const resolve=ease(t,last.time+.54,last.time+2.45)
    const playing=weight(phrases,t,.71,.84)
    const watch=(.26*playing+.59*weight(positions,t,.69,.93))*(1-resolve)
    const gaze=(.26*playing+.59*weight(positions,t+.23,.62,.79))*(1-resolve)
    // A small cue on the count. Longer turns use the actual stage marks.
    const look=.63*hold(t,first-1.92,first-1.54,.56,.78)
    // The knees take the weight just ahead of the attack. The head
    // follows slightly later and returns more slowly than it went down.
    const cue=accents[nextIndex(accents,t+.32)-1]
    let dip=0,nod=0
    if(cue){
      const {time,strength,release}=cue
      dip=strength*hold(t,time+.01,time+.01,.33,release+.14)
      nod=strength*hold(t,time+.09,time+.09,.29,release)
    }
    const lift=.19+.12*playing*(1-resolve)+.18*dip
    return {playing,lift,nod,watch,gaze,look,resolve}
  }
}
