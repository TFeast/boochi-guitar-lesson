import {duration as changeover} from '../score.js'

// One continuous house clock. The first song keeps its own 193 BPM score.
// Keep the pause between the MC and the first rake. The inner voice
// overlaps the end of the MC and carries across two guitar attacks.
export {changeover}
export const call=changeover+.30
export const cue=seconds=>call+seconds
export const rakeIn=16.548
export const reveal=cue(161/30),thought=cue(6.56),attack=cue(rakeIn)
export const release=cue(1370/30),returned=cue(46.43)
export const bpm=190,beat=60/bpm,step=beat/4
export const bar=(n,slot=0)=>cue(47.261)+(16*n+slot)*step
export const count=bar(-1),join=bar(0),sing=cue(59.4)
export const finish=bar(65,14)
export const end=Math.ceil(cue(137))
export const secondSections=[
  [changeover,'mc','hosts · introduction'],
  [reveal,'inner','inner monologue'],
  [attack,'solo','improvised solo'],
  [cue(33.58),'climb','solo · high positions'],
  [release,'cue','lead and hats cue'],
  [join,'riff','band · together'],
  [bar(10),'verse','band · verse'],
  [bar(26),'lift','band · pre-chorus'],
  [bar(34),'hook','band · chorus'],
  [bar(50),'out','band · outro'],
  [bar(62),'end','band · finale']
].map(([start,kind,name],i,a)=>({start,kind,name,end:a[i+1]?.[0]??end,song:2}))

export function fade(start,stop,t){
  const x=Math.min(1,Math.max(0,(t-start)/(stop-start)))
  return x*x*(3-2*x)
}
export const hold=(t,a,b,c,d)=>fade(a,b,t)*(1-fade(c,d,t))
export const glanceAtSinger=t=>hold(t,cue(18.43),cue(19.54),cue(19.96),cue(21.42))
