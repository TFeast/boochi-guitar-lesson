import {bassTab} from '../bass-recording.js'
import {bar,step} from './clock.js'

// Eighth-note transcription, concert pitch. 0 cuts the string, a dash
// carries the previous note. The first two answering licks are different.
const riff=[38,48,50,33,43,45,48,50]
const answer=[43,53,55,48,50,43,45,48]
// The bass uses D1 A1 D2 G2 here. Low D has a very prominent third
// partial at 110 Hz, but it is the fourth open string, not a high A.
const d=[26,26,38,26,36,38,45,38]
const response=[26,38,26,36,26,38,36,33]
const run=[26,36,38,26,36,38,26,41]
const bb=[34,34,41,41,40,40,41,41]
const push=[38,'-',38,33,'-',33,34,'-']
const last=[50,38,48,38,50,38,48,38]
const tail=[26,26,26,38,38,36,34,34]
const chorus=[d,response,bb,bb,[26,26,38,26,36,38,26,26],response,bb]
const verseD=[26,26,38,38,38,36,36,38]
const verse=[
  verseD,[38,33,33,36,38,31,33,33],
  verseD,[38,41,40,43,45,41,38,36],
  [34,34,43,46,46,45,28,46],[46,33,41,46,28,46,41,38],
  [43,43,38,41,41,38,41,43],[33,36,38,41,43,46,43,45]
]
const phrases=[
  riff,[38,48,50,33,43,45,50,53],riff,answer,
  riff,[38,48,50,33,43,45,55,53],riff,[43,53,55,48,50,43,46,48],
  [],[],
  ...verse,
  ...verse.slice(0,3),[41,43,45,48,50,53,50,46],
  [34,34,43,46,28,45,43,46],verse[5],verse[6],[36,43,48,43,45,48,45,40],
  [34,'-','-',38,46,'-','-',43],[34,'-',34,34,'-',34,34,36],
  [26,'-','-',26,38,'-','-',38],[26,'-',31,26,36,39,28,34],
  [31,31,31,31,31,31,31,31],[33,33,33,33,33,45,33,33],
  [34,34,34,34,34,34,34,34],[],
  ...chorus,[48,48,45,45,43,45,45,45],
  run,run,bb,[34,34,41,41,40,40,36,36],
  run,run,bb,[36,36,36,38,43,48,48,48],
  tail,[34,36,36,36,28,0,0,0],tail,[34,33,33,28,43,51,46,46],
  [26,26,26,38,38,38,34,34],[34,36,36,36,28,40,36,39],tail,[34,33,33,33,36,39,46,46],
  push,[34,36,36,36,40,40,36,33],push,[34,33,33,33,33,39,39,39],
  last,[38,38,48,38,53,55,48,50],last,[50,38,48,26,26,28,28,28]
]

// Muted interjections are still played. A smaller stroke and an early
// release keep them distinct from the surrounding ringing eighths.
const muted=new Map([
  [10,[4,6]],[11,[0,2,4]],[12,[4,6]],[13,[0,2]],[14,[4]],[16,[1]],
  [18,[4,6]],[19,[2,4]],[20,[4,6]],[22,[6]],[23,[4]],[24,[4]],[25,[0]],
  [50,[2]],[51,[0]],[52,[2]],[53,[0]],[54,[2]],[55,[0,4]],[56,[2]],[57,[0]]
])
// Time from the attack to the damping finger. Leave the pickup's own
// decay audible. The short D at the start of bar 20 is a full stroke.
const stops=new Map([[14*8+4,.094],[19*8,.066],[55*8+4,.107]])

// Slide timing is relative to the stroke. The existing fretting solver
// moves the pressed finger, the contact sensor then reads its pitch.
const slides=new Map([
  [13*8+4,[2,5,.022,.071]],
  [25*8+1,[2,10,.05,.127]],
  [26*8,  [3,3,.331,.392]],
  [26*8+3,[3,8,.012,.094]],
  [26*8+4,[2,7,.346,.379]],
  [26*8+7,[2,3,.018,.066]],
  [53*8+4,[2,13,.018,.134]],
  // The last attack is E1. Ease down the low string towards E♭1
  // under the sustained guitar before damping the bass.
  [65*8+7,[4,1,.055,.335]]
])

export function bassPart(){
  const notes=[]
  let index=0
  phrases.forEach((row,n)=>{
    row.forEach((midi,i)=>{
      if(midi==='-'){notes.at(-1).duration+=2*step;return}
      if(!midi)return
      const time=bar(n,2*i)+.004
      const ghost=muted.get(n)?.includes(i)
      const velocity=ghost?25:(i%2?91:i%4?103:114)+(n>=34?4:0)-(n>=10&&n<26?8:0)
      const ringing=n===65&&i===7?.41:step*(i%2?1.74:1.88)
      const duration=stops.get(n*8+i)??(ghost?(n<17?.039:n<26?.056:.070):ringing)
      const move=slides.get(n*8+i)
      const slide=move&&{string:move[0],fret:move[1],start:time+move[2],end:time+move[3]}
      notes.push({role:'bass',song:2,recorded:true,dropD:true,bar:n+1,time,duration,midi,velocity,slide,
        finger:index++%2?'middle':'index'})
    })
  })
  // Minimise shifts for the phrase, then let the shared fretting solver
  // choose a reachable digit for each stop.
  bassTab(notes)
  return notes
}
