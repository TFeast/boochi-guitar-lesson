import {bassFingers,step} from './score.js'
import {openString} from './bass-line.js'

// Fingering cues for the supplied P3 bass stem. The first two bars are the
// count. Times are on the concert clock, including the stem player's offset.
// A number alone fills the bar in eighths. In a row, '-' sustains a note
// and 0 damps the string. Missing bars are silent. Never mix this with P3.
const tie='-'
const riff=[30,30,30,28,tie,28,28,33]
const answer=[tie,33,33,40,tie,40,40,tie]
const octave=[40,28,28,0,40,28,28,0]
const chorus=[28,28,28,28,33,33,37,33]
const low=[30,tie,tie,30,tie,30,30,tie]
const ending=[31,31,31,29,tie,29,29,34]
const reply=[34,34,34,29,tie,29,29,tie]
const rows=[
  [3,riff,answer,riff,answer,riff,answer,38,40],
  [13,38,38,38,38,30,30,30,[28,28,28,28,28,28,31,0],38,38,38,38,30,30,30,28],
  [29,[38,tie,tie,tie,tie,tie,tie,tie]],
  [36,[42,42,40,40,35,35,37,tie],38,40,42,[45,45,33,33,33,33,33,33],38,38,40,37],
  [46,38,28,30,33,38,37,low,chorus,38,40,
    [37,37,37,41,tie,41,41,42],[tie,42,30,30,30,30,30,tie],38,40,30,
    [37,42,42,42,42,42,42,42],38,octave],
  [64,riff,answer,riff,answer,riff,answer,riff,answer],
  [73,38,38,38,[38,38,45,45,44,44,40,40],42,42,30,[28,28,28,28,28,28,28,0],
    38,38,38,[38,38,38,38,38,38,40,41],42,42,30,[28,28,28,28,28,47,40,40]],
  [89,[38,tie,tie,tie,tie,tie,tie,tie]],
  [93,[38,tie,tie,42,tie,tie,45,tie],[49,tie,48,tie,47,tie,46,tie],
    [45,tie,tie,tie,44,tie,tie,tie],[42,tie,40,tie,35,tie,37,tie],
    38,40,42,[33,33,33,33,33,33,37,37],38,38,40,37],
  [106,38,28,30,33,38,37,low,chorus,38,28,
    [37,37,37,41,tie,41,41,42],[tie,42,30,30,30,30,32,tie],38,40,30,
    [30,30,30,30,32,32,33,33],38,octave],
  [124,riff,answer,riff,answer,riff,answer,38,40],
  // The exposed upper-register phrase follows nearly ten seconds of rest.
  [140,[50,tie,tie,54,tie,tie,57,tie],[55,tie,tie,tie,tie,tie,tie,tie],
    [52,tie,tie,47,tie,tie,52,tie],[49,tie,45,45,tie,tie,49,tie],
    [50,tie,tie,tie,tie,tie,45,tie],[38,tie,tie,tie,45,tie,tie,tie],
    [40,tie,tie,tie,tie,tie,tie,tie],[tie,tie,45,tie,47,tie,40,tie]],
  [150,39,29,31,34,39,38,[31,tie,tie,31,tie,31,31,tie],
    [29,29,29,32,34,34,38,34],39,[41,41,45,45,46,46,48,48],
    [38,38,38,42,tie,42,42,43],[tie,43,31,31,33,33,34,34],39,41,43,43,39,
    [41,41,29,0,41,41,40,0]],
  [168,ending,reply,ending,reply,ending,reply,ending,reply],
  [177,[0,0,0,0,0,0,0,39]]
]

// Mark the release, including the short tail after the last beat of a
// phrase. A glissando is one stroke with a continuous left-hand path.
const releases=new Map([
  [10,12.53],[29,36.27],[44,54.76],[71,88.41],[89,110.79],
  [104,129.35],[131,162.94],[141,175.261],[147,182.87],[175,217.72],[177,226.29]
])
const slides=new Map([
  // E2 falls towards C♯2 on the final eighth before the low F♯.
  // Keep the three E attacks on A7 to leave room below the hand.
  // The same figure before D (bars 8 and 129) holds its E instead.
  [4*8+6,{string:3,start:4.847,end:4.945,fret:3,join:true}],
  [6*8+6,{string:3,start:7.365,end:7.431,fret:4,join:true}],
  [29*8,{string:4,start:35.535,end:36.164,fret:2}],
  // The second partial rises from 94 to 110 Hz, then 105 to 110 Hz
  // on the repeat. Both arrive at A on the same wire, without a pluck.
  [57*8+6,{string:4,start:70.733,end:70.849,fret:5,join:true}],
  [65*8+6,{string:3,start:80.711,end:80.794,fret:4,join:true}],
  [67*8+6,{string:3,start:83.201,end:83.284,fret:4,join:true}],
  [69*8+6,{string:3,start:85.686,end:85.769,fret:4,join:true}],
  // F♯2 descends to B1 on the A string. Cross to the low E at
  // the same fret for F♯1. The two eighth-note runs end alike.
  [78*8+7,{string:3,start:96.871,end:96.971,fret:2,join:true}],
  [86*8+7,{string:3,start:106.820,end:106.920,fret:2,join:true}],
  [89*8,{string:4,start:110.298,end:110.724,fret:5}],
  // G♯2 falls into the next F♯2 on the same string before it is picked.
  [95*8+4,{string:2,start:117.984,end:118.080,fret:4}],
  [117*8+6,{string:4,start:145.340,end:145.389,fret:5,join:true}],
  [125*8+6,{string:3,start:155.316,end:155.412,fret:4,join:true}],
  [127*8+6,{string:3,start:157.815,end:157.898,fret:4,join:true}],
  // One pick on G3, a short shift to G♯3 and a much later release
  // towards E3. The sustained pitch only starts after the first shift.
  [141*8,{string:1,start:174.170,hold:{start:174.207,end:175.164,fret:13},
    end:175.237,fret:9,join:true}],
  // Hold A2 until the last eighth, then slide to the picked E2.
  [145*8+4,{string:2,start:180.190,end:180.290,fret:2,join:true}],
  [150*8+7,{string:3,start:186.405,end:186.505,fret:1,join:true}]
])
// Lighter stopped strokes. The two runs into F♯ have a short muffled
// scrape below the range of the E string after the initial F attack.
const chokes=new Map([
  [56,{6:.117}],[63,{2:.058,6:.045}],
  [116,{6:.110}],[123,{2:.051,6:.037}],
  [143,{2:.056}],[167,{2:.025,6:.038}]
])
// These pickups keep their full attack, then stop ahead of the rest.
const stops=new Map([[20*8+6,.069],[80*8+6,.075]])

// Choose one string for a run of repeated notes. Minimise large changes
// of both position and string across the phrase, including the *exit*
// fret of a slide. An open string frees the hand to travel.
export function bassTab(notes,strings){
  let choices=[]
  for(const note of notes){
    const {midi,slide}=note
    const wire=slide?.string??strings?.get(note)
    const next=[]
    for(let string=1;string<=4;string++){
      const fret=midi-openString(string,note.dropD)
      if(fret<0||fret>14||wire&&string!==wire)continue
      const effort=.09*Math.abs(fret-3)+Math.max(0,fret-6)*.33
      let cost=choices.length?Infinity:effort,previous
      for(const prior of choices){
        const gap=note.time-prior.note.time
        const shift=Math.abs(string-prior.string)
        const position=prior.note.slide?.fret??prior.fret
        const reach=fret&&position?Math.abs(fret-position):0
        const move=shift*.47+shift**2*.39+reach*.26+Math.max(0,reach-2)**2*.38
        const total=prior.cost+effort+move*Math.min(1,.19/gap)
          +(prior.note.midi===midi&&shift&&gap<.6?6:0)
        if(total<cost){cost=total;previous=prior}
      }
      next.push({cost,note,string,fret,previous})
    }
    if(!next.length)throw Error('outside the four-string bass range at bar '+note.bar)
    choices=next
  }
  for(let p=choices.reduce((a,b)=>a.cost<b.cost?a:b);p;p=p.previous){
    p.note.string=p.string
    p.note.fret=p.fret
  }
}

export function recordedBass(){
  const notes=[]
  for(const [first,...phrase] of rows){
    let digit=0
    for(const [j,row] of phrase.entries()){
      const bar=first+j
      const slots=Array.isArray(row)?row:Array(8).fill(row)
      if(slots.length!==8)throw Error('bad bass slot count at bar '+bar)
      for(const [slot,midi] of slots.entries()){
        if(midi===tie){
          notes.at(-1).duration+=2*step
          continue
        }
        if(!midi)continue
        const time=(16*(bar-1)+slot*2)*step+.008
        const id=bar*8+slot,damp=chokes.get(bar)?.[slot]
        const velocity=damp?25:slot%2?87:slot%4?102:113
        notes.push({role:'bass',recorded:true,blueBass:true,bar,time,duration:damp??stops.get(id)??2*step-.009,midi,velocity,
          finger:bassFingers[digit++%4],slide:slides.get(id)})
      }
      if(releases.has(bar)){
        const tail=notes.at(-1)
        tail.duration=releases.get(bar)-tail.time
      }
    }
  }
  // Keep the open D at the start of bar 76. It gives the fretting
  // hand time to set up the higher position. Keep each run on the
  // wire that has room for its full slide on the last eighth.
  const strings=new Map()
  for(const [i,n] of notes.entries()){
    if(n.bar===76&&n.midi===38)strings.set(n,2)
    if(!n.slide?.join)continue
    for(let j=i;j>0&&notes[j-1].midi===n.midi&&notes[j].time-notes[j-1].time<.19;j--)
      strings.set(notes[j-1],n.slide.string)
  }
  bassTab(notes,strings)
  return notes
}
