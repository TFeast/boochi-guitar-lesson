import {tuning,crossings} from './fingering.js'
import {feedbackNotes} from './feedback.js'
import {beat} from '../score.js'

// Milliseconds from the nominal beat for each pick in the repeated
// arpeggios and refrains. Measured on the right guitar in P5 after the
// .094 s stem offset. Zero retains the score where the attack is masked.
// The breaks, solo and outro already use fractional, performed positions.
const offsets={
  29:[21,11,11,4],
  30:[4,7,5,16],
  31:[10,6,5,0],
  32:[3,0,6,5],
  33:[16,6,14,8],
  34:[5,11,6,4],
  35:[19,7,0,0],
  36:[6,15,28,6],
  37:[12,8,11,0],
  38:[0,0,0,-4],
  39:[-9,-11,-7,4],
  40:[11,12,10,10],
  41:[5,28,5,8],
  42:[0,3,3,0],
  43:[-6,4,0,8],
  44:[0,-17,0,11],
  46:[0,0,6,17,0,10,0,16],
  47:[3,23,28,0,25,18,4,24],
  48:[0,19,32,13,0,30,8,0],
  49:[0,14,0,17,9,17,8,22],
  50:[-17,5,6,12,9,8,3,11],
  51:[0,-3,0,0,0,6,3,0],
  52:[-9,-8,30],
  53:[0,-19,0],
  54:[9,0,7,0,0,0,0,10],
  55:[0,33,0,12,16,5,0,32],
  56:[-8,26,11,12,0,8,31,7],
  57:[0,9,21,10,19,6,5,0],
  58:[-11,7,0,-7,7,-7,-6,-6],
  59:[16,0,4,34,6,20,7,-9],
  60:[3,4,14,11,10,-8,4,0],
  61:[0,0,0,0,6,-4,8,3],
  62:[-4,0,0,0,11,0,0,-10],
  63:[-4,18,9,-4],
  89:[6,9,16,24],
  90:[8,15,19,18],
  91:[12,0,-4,-8],
  92:[3,-3,10,13],
  93:[11,26,12,8],
  94:[13,0,10,27],
  95:[23,20,16,18],
  96:[0,0,9,-3],
  97:[-9,0,-4,-5],
  98:[-7,0,-4,-8],
  99:[-7,-5,-4,-10],
  100:[0,-5,-3,0],
  101:[5,9,12,16],
  102:[9,3,0,3],
  103:[4,11,3,0],
  104:[-3,-11,5,0],
  106:[32,0,0,22,0,7,-4,16],
  107:[17,8,9,9,0,11,0,14],
  108:[-10,0,-6,12,-5,9,27,34],
  109:[0,16,3,16,0,4,0,11],
  110:[-4,14,0,6,-8,0,0,0],
  111:[0,3,0,3,-8,6,5,0],
  112:[-11,16,0],
  113:[0,0,-7],
  114:[0,0,5,15,31,5,-4,7],
  115:[30,6,0,25,-14,4,14,15],
  116:[-25,7,7,6,0,8,-7,-4],
  117:[0,0,13,18,-14,0,0,6],
  118:[0,3,12,0,0,6,0,6],
  119:[7,11,8,13,-4,5,0,0],
  120:[9,0,8,0,8,0,0,0],
  121:[3,0,3,27,25,0,10,0],
  122:[0,0,0,27,5,6,6,34],
  123:[0,31,0,-20],
  132:[0,29,-6,0],
  133:[5,8,16,19],
  134:[15,20,10,10],
  135:[9,13,9,0],
  136:[6,15,11,5],
  137:[12,13,11,3],
  138:[3,0,21,11],
  139:[16],
  140:[7,24,0,10],
  141:[9,18,5,0],
  142:[15,24,5,14],
  143:[8,9,0,18],
  144:[-5,13,-14,5],
  145:[26,0,4,28],
  146:[0,12,8,11],
  147:[0,18,-15,0],
  150:[0,0,28,4,11,0,-10,25],
  151:[18,11,0,0,0,12,-3,8],
  152:[3,17,0,3,0,8,-4,25],
  153:[5,23,6,24,0,26,-4,12],
  154:[-4,17,0,0,0,0,6,7],
  155:[0,6,9,6,9,0,8,0],
  156:[12,-15,-14],
  157:[0,-9,22],
  158:[0,32,0,0,0,8,0,10],
  159:[-12,4,0,-33,19,22,9,16],
  160:[30,0,7,21,0,9,25,10],
  161:[0,25,11,10,-11,26,6,0],
  162:[-31,14,3,0,33,0,0,0],
  163:[0,9,0,8,9,8,3,5],
  164:[-7,-6,0,-3,-16,-7,0,0],
  165:[-11,0,-5,9,23,20,-21,12],
  166:[0,0,8,0,-4,-8,4,3],
  167:[0,0,-10,-5],
}

// Only the concert follows the measured attacks of this particular take.
// Keep the rehearsal on its own beat clock.
export function recordedPart(track){
  let bar,index
  const take=track.map(n=>{
    if(bar!==n.bar){bar=n.bar;index=0}
    const delay=offsets[bar]?.[index++]??0
    return {...n,time:n.time+delay*.001}
  })
  // Move releases with the next attack, preserving deliberate gaps.
  // In a held shape only a new attack on that string or a change of
  // shape ends the note; the intervening strings must still ring.
  for(let i=0;i<track.length;i++){
    const n=track[i]
    if(!offsets[n.bar])continue
    let j=i+1
    if(n.gripY)while(track[j]?.gripY===n.gripY&&track[j].string!==n.string)j++
    if(j===track.length)continue
    const gap=track[j].time-n.time-n.duration
    take[i].duration=take[j].time-take[i].time-gap
  }
  return take
}

function stop(note,string,fret,finger){
  const midi=tuning[string-1]+fret
  return {...note,string,fret,finger,midi,playedMidi:midi}
}

// The same two-string pickup recurs in the first riff, the interlude
// and the transposed outro. P5 still has the G-string fundamental under
// the B-string pull-offs. The fourth attack returns to the B string.
function repeatedRiff(take){
  // P5 right, first answer in fifths. A3 is still steady at 6.49 s.
  // The next grip holds until 6.96 s, then F# / C# settles briefly
  // before the return. A distance-based slide sweeps through both holds.
  for(const [bar,arrival,top,returnAt] of [
    [6,6.548],[67,82.396,82.866,82.998],[171,211.762,212.233,212.358]
  ]){
    const i=take.findIndex(n=>n.bar===bar)
    if(i<0||take[i+4]?.bar!==bar)continue
    const [pick,land,again,up,back]=take.slice(i,i+5)
    pick.partner={...pick.partner,lowerGain:.28}
    pick.duration=arrival-pick.time
    Object.assign(land,{time:arrival,duration:again.time-arrival-.008,
      slideSeconds:.046,velocity:58,partner:{...land.partner,lowerGain:.43}})
    if(top){
      const end=back.time+back.duration
      again.duration=top-again.time
      Object.assign(up,{time:top,duration:returnAt-top})
      Object.assign(back,{time:returnAt,duration:end-returnAt})
    }
    up.slideSeconds=.054
    back.slideSeconds=.052
  }
  for(const bar of [5,7,64,66,68,168,170]){
    const start=take.findIndex(n=>n.bar===bar)
    if(start<0||take[start+4]?.bar!==bar)continue
    const [first,pull,low,reply,next]=take.slice(start,start+5)
    const shift=first.fret-10
    const gripY=shift?.501:.523
    const time=first.time+.012
    const ringing=stop({...first,gripY,time,duration:Math.min(.647,next.time-time-.056),
      direction:'up',velocity:79,setback:.005},3,9+shift,'middle')
    take.splice(start,4,{...first,gripY,direction:'up'},ringing,{...pull,gripY},{...low,gripY},
      stop({...reply,gripY,direction:'down',duration:Math.min(.197,reply.duration)},2,9+shift,'ring'))
  }
  // The short answers accent the D string. Keep the closing low note
  // and the lead-in to the climbing run at their original dynamics.
  for(const bar of [4,8,65,169]){
    const notes=take.filter(n=>n.bar===bar)
    for(const n of notes.slice(2,-1))if(n.partner)n.partner={...n.partner,lowerGain:.32}
  }
  // The first answer brushes the open A. Bar 8 has a full B hammer.
  // The return at 84.86 s stays on A until the hand lifts.
  for(const bar of [4,65,69,169]){
    const i=take.findIndex(n=>n.bar===bar)
    if(i<0||take[i+5]?.bar!==bar)continue
    const hammer=take[i+1]
    if(bar===4)take[i+1]=stop({...hammer,link:undefined,duration:.061,velocity:36},5,0,null)
    if(bar===65)Object.assign(hammer,{duration:.076,velocity:48})
    if(bar===169)take[i+1]=stop({...hammer,duration:.089,velocity:78},4,9,'middle')
    if(bar===69){
      take[i].duration=.233
      take.splice(i+1,1)
    }else{
      const {partner,...last}=take[i+5]
      take[i+5]=stop(last,3,bar===169?10:9,'ring')
    }
  }
  // The answering B (C after the key change) dies away, then the
  // same G string is picked again before sliding up a whole step.
  for(const [bar,delay,travel] of [[5,.143,.067],[66,.155,.081],[170,.098,.064]]){
    const i=take.findIndex(n=>n.bar===bar)
    if(i<0||take[i+7]?.bar!==bar)continue
    const shift=bar===170?1:0
    const [low,second,high]=take.slice(i+5,i+8)
    const time=second.time+delay
    const arrival=high.time+(bar===5?.119:bar===66?.167:.09)
    // After the short slide the hand lifts for the lower-string rake.
    // The second pass leaves a noticeably longer gap before the strum.
    const duration=bar===5?.157:bar===66?.076:.103
    if(bar===5){
      // Keep the B until the hand relaxes for the second pick. The
      // earlier pass left a 151 ms hole before the short upward slide.
      take[i+4].duration=low.time-take[i+4].time-.042
      low.duration=time-low.time-.042
    }
    take[i+5]=stop(low,3,4+shift,'index')
    take[i+6]=stop({...second,time,duration:arrival-time-.004,link:undefined},3,4+shift,'index')
    take[i+7]=stop({...high,time:arrival,duration,link:'/',slideSeconds:travel},3,6+shift,'index')
  }
}

// P5 right, last four bars before the vocal. The eighth-note grid in
// the lesson cuts across held notes here. Use one contact per attack.
// Times are on the show clock, paths are seconds/semitones from contact.
function introTail(take){
  const start=take.findIndex(n=>n.bar===9),end=take.findIndex(n=>n.bar===13)
  if(start<0||end<=start||take[end-1].bar!==12)return
  const note=(bar,time,off,string,fret,finger,velocity,direction,action)=>
    stop({role:'lead',bar,time,duration:off-time,velocity,direction,
      muted:false,bend:0,...action},string,fret,finger)
  const dip=span=>({glide:[[0,0],[.014,.19],[.076,.145],[span-.046,.13],[span-.012,-.33]]})
  take.splice(start,end-start+1,
    // F#–G–G#–A–A# up to B, hold there, then cross C just before C#.
    note(9,9.947,10.270,2,7,'ring',94,'up',{glide:[
      [0,0],[.013,.24],[.025,1],[.045,2],[.059,3],[.083,4],[.106,5],
      [.294,5],[.310,6],[.323,7]]}),
    note(9,10.277,10.575,2,14,'ring',109,'down',{glide:[
      [0,0],[.035,.09],[.259,.12],[.281,-.36],[.298,-1]]}),
    note(9,10.585,10.874,3,11,'index',109,'down'),
    note(9,10.882,11.013,3,14,'little',109,'down'),
    note(9,11.021,11.320,2,12,'index',94,'up'),
    // 1984/2480 Hz continue through 11.20. The next B is picked once
    // and slides to C# without a fresh attack at the destination.
    note(10,11.327,11.656,2,12,'index',98,'up',{glide:[
      [0,0],[.029,.19],[.092,0],[.111,1],[.125,1.04],[.145,2],[.246,2.09],[.329,2]]}),
    note(10,11.668,11.948,2,17,'little',101,'up'),
    // Three peaks in the C# are wrist vibrato, all partials move together.
    note(10,11.956,12.424,2,14,'index',100,'up',{vibrato:0,bend:.5,bendPath:[
      [0,0],[.034,.21],[.124,.11],[.166,.36],[.219,.07],[.279,.12],
      [.324,.50],[.379,.13],[.420,.19],[.462,.42]]}),
    note(11,12.432,12.684,1,14,'index',109,'down'),
    note(11,12.706,12.885,2,17,'little',109,'down'),
    note(11,12.893,12.973,2,17,'little',77,'up',{palm:true,lightPalm:true}),
    note(11,12.998,13.211,3,16,'ring',109,'down'),
    note(11,13.219,13.397,2,14,'index',94,'up',dip(.159)),
    note(11,13.455,13.513,2,14,'index',61,'up',{palm:true,lightPalm:true}),
    note(11,13.518,13.756,2,14,'index',109,'down',dip(.177)),
    // The F# partials die around 14.04. Holding the last negative
    // offset through the gap makes a separate flat-sounding tail.
    note(12,13.824,14.041,4,16,'ring',109,'down',{glide:[
      [0,0],[.018,.22],[.143,.15],[.168,-.21],[.188,-.44],[.217,-.29]]}),
    note(12,14.137,14.371,4,14,'middle',109,'down',{glide:[
      [0,0],[.037,.18],[.097,.16],[.148,.03],[.19,-.24],[.234,-.34]]}),
    note(12,14.402,14.445,4,16,'ring',54,'down',{link:'h'}),
    note(12,14.453,14.586,4,16,'ring',94,'up'),
    // A single release, through E and C# to B. The sliding fingertip
    // lifts before the next bar's rest. No new voice at the low end.
    note(12,14.592,15.101,4,16,'ring',94,'up',{glide:[
      [0,0],[.034,.26],[.151,.16],[.315,.12],[.331,0],[.352,-.78],
      [.388,-2],[.416,-2.91],[.437,-3.69],[.452,-4.38],
      [.484,-5.21],[.503,-6.14],[.509,-6.56]]}))
}

function verse(take){
  verseEntry(take)
  const answer=take.findIndex(n=>n.bar===22)
  if(answer>=0&&take[answer+3]?.bar===22)take[answer+3]=stop(take[answer+3],3,14,'ring')
  // Each answer starts on the wound D. A3 and C#4 have clear odd
  // partials, before the leap to A4. The pull-off decays into a gap,
  // without a separate picked F# between G# and the E–F# hammer.
  for(const bar of [21,23,25,81,83,85]){
    const i=take.findIndex(n=>n.bar===bar)
    if(i<0||take[i+7]?.bar!==bar)continue
    take[i]=stop(take[i],4,7,'index')
    take[i+1]=stop(take[i+1],4,7,'index')
    take[i+2]=stop(take[i+2],4,11,'little')
    take[i+4].duration=take[i+5].time-take[i+4].time+.044
    take.splice(i+5,1)
  }
  const tail=take.findLastIndex(n=>n.bar===24)
  if(tail>=0)take[tail]=stop(take[tail],3,11,'index')
  const pickup=take.findIndex(n=>n.bar===26)
  if(pickup>=0&&take[pickup+4]?.bar===26){
    take[pickup+2]=stop(take[pickup+2],5,9,'ring')
    take[pickup+3]=stop(take[pickup+3],4,7,'index')
    take[pickup+4]=stop(take[pickup+4],4,11,'little')
  }
  // The second pass actually sounds the low F# and slides B3 to C#4
  // on the D string before crossing to E4.
  const second=take.findIndex(n=>n.bar===86)
  if(second>=0&&take[second+6]?.bar===87)replaceRun(take,second+2,4,[
    [0,5,9,'ring',100,{direction:'down'}],
    [147,4,7,'index',104],
    [286,4,9,'ring',105,{direction:'down'}],
    [423,4,11,'ring',104,{link:'/',slideSeconds:.083}],
    [470,3,9,'index',104]
  ])
  // The F# cuts off before the following scratch in both verses.
  for(const bar of [25,85]){
    const last=take.findLast(n=>n.bar===bar)
    if(last?.link==='h')last.duration=.177
  }
}

// Slide E4 down to B3, then up from G#3 to the clean arpeggio. The
// recording has one continuous sweep each way, without another pick.
function verseSlides(take){
  for(const bar of [28,88]){
    const i=take.findIndex(n=>n.bar===bar)
    if(i<1||take[i+4]?.bar!==bar+1)continue
    take[i]=stop({...take[i],link:'/',slideSeconds:bar===28?.223:.161},3,4,'index')
    take[i+1]=stop(take[i+1],3,4,'index')
    const from=take[i+3],end=take[i+4].time-.016
    from.finger='ring'
    from.duration=end-from.time
    const last=stop({...from,time:end,link:'/',slideSeconds:.232,duration:.018},4,15,'ring')
    take.splice(i+4,0,last)
  }
}

// The supplied verse TAB has six picks, a tie across bar 19, then
// four hammer-ons. Count pulses from the downbeat of 17. In particular,
// a parenthesised fret and the landing of a slide never trigger the pick.
function verseEntry(take){
  const start=take.findIndex(n=>n.bar===17),end=take.findIndex(n=>n.bar===21)
  if(start<0||end<=start||take[end-1].bar!==20)return
  const at=pulse=>(64+pulse)*beat
  const note=(pulse,off,string,fret,finger,velocity,action)=>{
    const time=at(pulse)
    return stop({role:'lead',bar:17+Math.floor(pulse/4),time,duration:off-time,
      velocity,direction:'down',muted:false,bend:0,...action},string,fret,finger)
  }
  // A slash with no starting fret gives a short approach from below.
  const enter=(pulse,off,string,fret,finger,velocity,travel,action)=>{
    const n=note(pulse,off,string,fret-1,finger,velocity,action)
    return {...n,time:n.time-travel,duration:n.duration+travel,slideTo:fret,
      glide:[[0,0],[.009,.04],[travel*.56,.66],[travel,1]]}
  }
  const shape={gripY:.651,openGrip:true},shift=at(8)+.075
  const arrival=enter(9,at(10)-.008,2,10,'middle',103,.049)
  const hammer=(pulse,string,fret)=>[
    note(pulse,at(pulse+.5)-.004,string,fret,'index',106),
    note(pulse+.5,at(pulse+1)-.008,string,fret+2,'ring',94,{link:'h'})]
  take.splice(start,end-start,
    enter(1,at(4)-.020,4,4,'ring',100,.060,shape),
    note(2,at(5.5)-.022,2,0,null,94,shape),
    note(3,at(7)-.026,3,2,'index',83,shape),
    note(4,arrival.time-.014,1,0,null,78,shape),
    note(5.5,arrival.time-.025,2,0,null,91,shape),
    note(7,shift+.056,3,2,'index',81,{...shape,tieAt:at(8),through:shift}),
    arrival,...hammer(10,3,9),...hammer(11,4,9),
    ...hammer(12,4,7),...hammer(13,5,7),
    note(14,at(14.5)-.008,4,7,'index',101),
    note(14.5,at(15)-.008,3,9,'ring',109,{direction:'up'}))
}

function ringingStrings(take){
  // In the exposed bridge the top string dies as E5 takes over.
  // Keep the lower voice across the other two picks. The earlier
  // arpeggios at bars 29 and 89 let all three strings ring.
  for(const [i,n] of take.entries()){
    if(n.bar<132||n.bar>147||!n.gripY)continue
    const next=take[i+1]
    if(n.string===1&&next?.string===2)n.duration=next.time-n.time-.013
    if(n.string===2&&next?.string===3)n.duration=next.time-n.time+.085
    if(n.bar===147&&n.string===3)n.duration=184.12-n.time
  }
}

function interlude(take){
  // The 658 Hz partial continues underneath the sustained A4. Use
  // separate strings so the second attack does not cut off the first.
  const j=take.findIndex(n=>n.bar===73)
  if(j>=0&&take[j+2]?.bar===73){
    const gripY=.402
    Object.assign(take[j],{gripY,finger:'middle'})
    Object.assign(take[j+1],{gripY,duration:3.48})
    take[j+2]=stop({...take[j+2],gripY,duration:3.74},3,14,'index')
  }
  // The returning C# sounds above an A which is still ringing.
  const i=take.findIndex(n=>n.bar===78)
  if(i<1||take[i-1].bar!==77)return
  const high=take[i],low=take[i-1]
  high.gripY=.415
  const treble=take[i-2]
  if(treble?.bar===77&&treble.string===2)
    Object.assign(treble,{gripY:high.gripY,duration:high.time-treble.time-.083})
  take[i-1]=stop({...low,gripY:high.gripY,setback:.0045,
    duration:high.time+high.duration-low.time},3,14,'middle')
}

// On the three refrains the two lines reinforce the same pitch class.
// Skip the damped middle string for octaves. The slower descending
// answer moves to single wound strings, including B2 across the bar.
function refrain(take){
  const starts=[46,106,150]
  for(const [i,n] of take.entries()){
    const start=starts.find(b=>n.bar>=b&&n.bar<b+18)
    if(!start)continue
    const row=n.bar-start,shift=start===150?1:0
    const {partner,...note}=n
    // The last upstroke releases early for the jump to the bass side.
    // Let the little finger off before the wrist crosses the board.
    if(row===14&&take[i+1]?.bar!==n.bar)note.duration=.089
    if(row===7&&take[i+1]?.bar!==n.bar)note.duration=take[i+1].time-note.time-.04
    if(row===6||row===7){
      const [string,fret,finger]={
        78:[5,9,'ring'],76:[5,7,'index'],71:[6,7,'index'],
        69:[6,10,'little'],73:[6,9,'ring']
      }[n.midi-shift]
      take[i]=stop(note,string,fret+shift,finger)
      continue
    }
    if(row===17&&!partner){
      // A short E4/B4 fifth (F4/C5 on the last pass), then silence.
      take[i]=stop({...note,duration:Math.min(n.duration,start===150?.426:.351),
        partner:{string:3,fret:9+shift,finger:'index'}},2,12+shift,'little')
      continue
    }
    if(row===15&&n.midi-shift===73){
      // The low C# under G# keeps its fifth for the first half bar.
      const lower={string:6,fret:9+shift,finger:'index',upperGain:.4}
      take[i]=stop({...note,partner:lower},5,11+shift,'ring')
      continue
    }
    const root=row>=15?n.midi-24:n.midi-12
    const string=row<15?4:5
    const fret=root-tuning[string-1]
    const lower={string,fret,finger:'index'}
    take[i]=stop({...note,partner:lower},string-2,root+12-tuning[string-3],'little')
  }
  // The octave grips slide into the next strum, which is picked again.
  // Fractions of the interval between strokes. The large descending
  // shifts start just after the pick has cleared the lower string.
  const shifts={
    '-5':[.08,.76],'-3':[.25,.80],'-2':[.41,.87],'-1':[.39,.79],
    2:[.47,.94],3:[.62,.99]
  }
  for(const [i,n] of take.entries()){
    const start=starts.find(b=>n.bar>=b&&n.bar<b+15)
    if(!start||n.string!==2||n.partner?.string!==4)continue
    const next=take[i+1]
    if(next?.string!==2||next.partner?.string!==4||next.time-n.time>.213)continue
    const interval=next.fret-n.fret
    // The C# to E jump holds its first pitch, unlike the G# to B
    // slide. The last pass is a semitone higher and has two late shifts.
    if(interval===3&&[3,11].includes(n.bar-start)||interval===2&&n.bar===115)continue
    const shift=shifts[interval]
    if(!shift)continue
    if(interval===2&&n.bar===151)n.octaveSlide=[.68,1]
    else if(n.bar===158)n.octaveSlide=[.60,.97]
    else if(n.bar===161)n.octaveSlide=[.56,.99]
    else n.octaveSlide=shift
  }
}

// Millisecond onsets relative to the first scored pick, shared by both
// hands. A slide length specifies the travelling part of a held note.
function replaceRun(take,start,count,run){
  const {time:origin,bar}=take[start]
  const notes=run.map(([ms,string,fret,finger,velocity,action],i)=>{
    const time=origin+ms*.001
    const end=i+1<run.length?origin+run[i+1][0]*.001:take[start+count].time
    return stop({role:'lead',bar,time,duration:end-time-.005,
      velocity,muted:false,bend:0,direction:'up',...action},string,fret,finger)
  })
  take.splice(start,count,...notes)
}

// The right guitar climbs through G#3 A3 B3 / C#4 D4 E4 before moving
// to G11. The strongest even harmonics on the two wound strings can make
// the start sound an octave higher. Keep these extra stops on stage only.
function climb(take){
  const start=take.findIndex(n=>n.bar===70)
  if(start<0||take[start+10]?.bar!==71)return
  // Repeat D5 on B15 across the bar line, then pick E5 on e12.
  take[start+10]=stop(take[start+10],2,15,'little')
  take[start+11]=stop(take[start+11],1,12,'index')
  const top=take.findLast(n=>n.bar===71)
  if(top?.fret===19)Object.assign(top,{finger:'ring',bend:2,pinched:true,
    time:87.992,duration:.451,bendPath:[[0,0],[.061,-.035],[.154,-.08],[.245,-.055],
      [.315,.015],[.346,.16],[.371,.58],[.411,1.97],[.433,2.15],[.451,2]]})
  replaceRun(take,start,4,[
    // Onset in ms from the first pick, string, fret, finger, velocity.
    [10,5,11,'index',100,{direction:'up'}],
    [119,5,12,'middle',109,{direction:'down'}],
    [239,5,14,'middle',110,{link:'/',slideSeconds:.037}],
    [321,4,11,'index',109,{direction:'down'}],
    [446,4,12,'middle',113,{link:'h'}],
    [507,4,14,'middle',110,{link:'/',slideSeconds:.034}]
  ])
}

function soloPickup(take){
  // Climb from C#4 to C#5 in a single picked gesture on G.
  const i=take.findIndex(n=>n.bar===124)
  if(i<0||take[i+1]?.bar!==124)return
  replaceRun(take,i,1,[
    [17,3,6,'ring',107,{direction:'down'}],
    [233,3,18,'ring',110,{link:'/',slideSeconds:.175}]
  ])
  // Two brief pushes a little over half a semitone.
  const notes=take.filter(n=>n.bar===125)
  for(const j of [3,7])if(notes[j]?.fret===14){
    Object.assign(notes[j],{finger:'ring',bend:.63,bendStart:.06,bendRamp:.59,bendRelease:.66})
  }

  // Roll briefly onto B14, lift it and pick the same C# again.
  if(notes[1]?.string===2){
    notes[0].duration=154.313-notes[0].time
    take.splice(take.indexOf(notes[1]),0,{...notes[1],time:154.320,
      duration:.041,velocity:82,direction:'up'})
    notes[1].direction='down'
  }
  const replies=take.filter(n=>n.bar===126)
  for(const [k,t] of [[3,155.916],[6,156.391]]){
    const n=replies[k]
    if(n?.string!==2)continue
    replies[k-1].duration+=t-n.time
    n.duration-=t-n.time
    n.time=t
  }

  // The treble string falls from G#5 through D5 to A#4, then returns
  // to B4 before the next pick. Follow the fingertip both ways instead
  // of striking two Bs on a different wire.
  const j=take.findIndex(n=>n.bar===128)
  if(j<1||take[j-1].string!==1||take[j+7]?.bar!==128)return
  const from=take[j-1],turn=157.978,back=158.014
  from.duration=turn-from.time
  const slide=(time,duration,fret,slideSeconds)=>
    stop({...take[j],time,duration,link:'/',slideSeconds,velocity:88},1,fret,'little')
  const picked=stop(take[j+1],1,7,'little')
  // The A# begins while F# is still ringing. Place both fingertips in
  // the eleventh fret, a little apart, and release them together.
  const low=take[j+5],high=take[j+6],next=take[j+7]
  const gripY=.474,release=158.761
  Object.assign(low,{gripY,setback:-.002,duration:release-low.time,direction:'down'})
  Object.assign(high,{gripY,setback:.0035,time:158.598,duration:release-158.598,direction:'down'})
  // The fourths G#/C# and F#/B produce the low difference tones at
  // 139 and 123 Hz when both wires reach the same overdrive.
  const up=take[j+2],down=take[j+3]
  take[j+2]=stop({...up,partner:{string:2,fret:9,finger:'index'}},1,9,'middle')
  down.partner={string:3,fret:11,finger:'ring'}
  // The exposed F# softens and sags just before the next stroke.
  // Keep this on G11 rather than striking a separate lower fret.
  take[j+4].glide=[[0,0],[.034,-.08],[.055,-.24],[.073,-.73],[.09,-1.18]]
  // The short high B rings across the end of G# and dips before E.
  Object.assign(next,{time:158.77,duration:.15,finger:'little',gripY:.536})
  take.splice(j+8,0,stop({role:'lead',bar:128,time:158.905,duration:.064,
    direction:'up',velocity:86,bend:0,muted:false,
    glide:[[0,0],[.018,.31],[.033,.22],[.052,-.47],[.064,-.79]]},1,7,'index'))
  take.splice(j,2,slide(turn,back-turn,6,.134),slide(back,picked.time-back,7,.025),picked)
}

// P5, 159.3–161.7 s. The answer starts below the B string. F#3 has
// distinct odd partials at 935 and 1685 Hz. The D string slides down
// through B3 and straight back up into the first G# of the next bar.
function soloAnswer(take){
  const bar=take.findIndex(n=>n.bar===129)
  if(bar<0||take[bar+16]?.bar!==131)return
  // F# rises past G# and audibly falls back to 775 Hz.
  for(const n of take)if(n.bend&&n.bar===127){
    n.bend=2.55
    n.bendPath=[[0,0],[.05,.13],[.094,.74],[.126,1.72],[.154,2.50],
      [.182,2.55],[.210,2.49],[.238,1.35],[.265,.81],[.277,1.06]]
  }
  // Hold D, push up to F, release part way, then push back up on
  // the same wire without two more attacks.
  const i=take.findIndex(n=>n.bar===131&&n.bend)
  if(i>=0&&take[i+3]?.bar===131){
    const n=take[i]
    Object.assign(n,{duration:take[i+3].time-n.time-.006,bend:3,
      bendPath:[[0,0],[.204,.08],[.256,.73],[.31,2.33],[.358,3],[.395,2.72],
        [.452,.75],[.474,.79],[.515,3],[.562,2.36],[.607,2]]})
    take.splice(i+1,2)
    // Slide the F octave down through E and C on D/B. The treble e
    // is then free for the F# at the bridge entrance.
    const exit=take[i+1],entry=take[i+2]
    take[i+1]=stop({...exit,duration:162.932-exit.time,
      partner:{string:4,fret:15,finger:'index'},glide:[
        [0,0],[.040,.20],[.076,.23],[.095,.04],[.109,-.19],
        [.126,-.68],[.143,-1.96],[.160,-3.46],[.177,-4.88],[.185,-5.68]]},2,18,'little')
    entry.duration+=entry.time-162.933
    entry.time=162.933
  }
  for(const i of [bar,bar+4])take[i]=stop(take[i],4,11,'ring')
  // The fourth string stays near 280 Hz until 160.18, passes through
  // 260 Hz and lands on B before the E on the adjacent string.
  const land=160.246
  take[bar+4].duration=land-take[bar+4].time
  take[bar+5]=stop({...take[bar+5],time:land,duration:take[bar+6].time-land-.003,
    link:'/',slideSeconds:.067},4,9,'ring')
  take[bar+16]=stop({...take[bar+16],link:'/',slideSeconds:.151},4,18,'little')
  replaceRun(take,bar+7,9,[
    [0,5,9,'index',112,{direction:'down'}],
    [140,5,11,'ring',99],
    [225,5,12,'little',112,{direction:'down'}],
    [352,4,9,'index',110],
    [436,4,11,'ring',113,{link:'h'}],
    [509,4,12,'little',112,{direction:'down'}],
    [617,4,12,'little',105],
    [766,4,16,'little',113,{link:'/',slideSeconds:.087}],
    [939,4,16,'little',99,{direction:'down'}],
    [1090,4,9,'little',111,{link:'/',slideSeconds:.080}]
  ])
}

// The last high Bb is answered in fourths. The low E string takes over
// on the downbeat at 220.0 s. Its third partial rings past the other notes.
function outro(take){
  const last=take.at(-1)
  if(last?.bar!==177||last.duration<6)return
  const turn=take.findIndex(n=>n.bar===176)
  if(turn>=0&&take[turn+4]?.bar===176){
    const n=take[turn+3],time=n.time+.065
    take[turn+2].duration=time-take[turn+2].time
    take[turn+3]=stop({...n,time,duration:.036,link:'/',slideSeconds:.056},2,17,'little')
  }
  const end=last.time+last.duration
  last.duration=.093
  const chord={...last,direction:'down',velocity:116}
  take.push(
    stop({...chord,time:last.time+.093,duration:.130,partner:{string:4,fret:15,finger:'index'}},3,15,'middle'),
    stop({...chord,time:last.time+.223,duration:.128,partner:{string:4,fret:17,finger:'index'},
      link:'/',slideSeconds:.059},3,17,'middle'))
  const time=last.time+.365
  take.push(stop({...chord,time,duration:end-time,vibrato:0,feedback:'outro'},6,6,'index'))
}

// Short picked notes start slightly sharp and settle as the wire relaxes.
// Use the measured pressure range in the two solo runs and the quieter
// verse answers. Keep held grips, legato transitions and tuning tests alone.
function accents(take){
  for(const [i,n] of take.entries()){
    if(!n.fret||n.partner||n.gripY||n.link||n.muted||n.bend||n.glide||n.duration<.058||
      n.duration>.36||n.feedback!=null||take[i+1]?.link==='/')continue
    const b=n.bar
    const solo=b>=9&&b<=12||b>=124&&b<=131
    const reply=b>=21&&b<=28||b>=81&&b<=88
    if(n.string<=3&&!take[i+1]?.link&&(b>=4&&b<=8||b===19||b===20||
        b>=64&&b<=71||b===80||b===105||b>=168&&b<=176)){
      const amount=n.string===1?.075:.11
      n.pressurePath=[[0,0],[.012,amount*.72],[.063,amount],[.1,amount*.85]]
      continue
    }
    if(!solo&&!reply)continue
    const touch=(solo?.14:.11)*n.velocity/105
    const scale=Math.min(1,n.duration/.128)
    n.pressurePath=[[0,0],[.009*scale,1.6*touch],[.065*scale,touch],
      [.12*scale,.77*touch],[n.duration,.7*touch]]
  }
}

// P5 right channel, first bar of the opening riff. The pickup precedes the
// ensemble downbeat. The G string keeps ringing while the B string descends.
// Every row is a physical contact, including the two wires of the first rake.
// Keep the shorter lesson arrangement separate.
export function concertLead(track){
  const take=recordedPart(track)
  repeatedRiff(take)
  introTail(take)
  ringingStrings(take)
  verse(take)
  verseSlides(take)
  refrain(take)
  climb(take)
  interlude(take)
  soloPickup(take)
  soloAnswer(take)
  outro(take)
  accents(take)
  // P5 right: the high B pauses at C before a brief push to C#.
  // Keep the release on the same attack, including the final D in bar 175.
  for(const n of take){
    if(n.bar===105&&n.bend){
      n.bend=2
      n.duration=1.014
      n.bendPath=[[0,0],[.15,.25],[.34,.67],[.55,.82],[.71,1],
        [.81,1.12],[.87,1.45],[.93,2.13],[.951,2.09],[.99,1],[1.014,0]]
    }
    if(n.bar===175&&n.bend){
      n.bendPath=[[0,0],[.078,2],[.23,1.93],[.35,2.06],[.49,2.25],
        [.54,2.12],[.57,1.25],[n.duration,0]]
    }
    if(n.bar===168&&n.string===3&&n.fret===7)n.duration=.223
  }
  const start=take.findIndex(n=>n.bar===3)
  if(start<0||take[start+7]?.bar!==4)return take
  const origin=take[start].time
  const held={gripY:.523}
  const opening=[
    // contact ms, release ms, string, fret, finger, dynamics, articulation
    [-88,170,2,10,'little',106,{...held,direction:'up'}],
    [-71,636,3,9,'middle',92,{...held,direction:'up',setback:.005}],
    [173,317,2,9,'ring',104,{...held,link:'p'}],
    [321,466,2,7,'index',98,{...held,link:'p'}],
    [470,648,2,9,'ring',109,{...held,direction:'down'}],
    [774,937,4,7,'index',105,{direction:'down'}],
    [940,1071,4,9,'ring',112,{link:'h'}],
    [1085,Math.round((take[start+7].time-origin)*1000)-8,3,6,'index',106,{direction:'up'}]
  ].map(([at,end,string,fret,finger,velocity,technique],i)=>{
    const midi=tuning[string-1]+fret
    return {role:'lead',bar:3,time:origin+at/1000,duration:(end-at)/1000,
      string,fret,finger,velocity,midi,playedMidi:midi,muted:false,bend:0,
      openingStroke:i,...technique}
  })
  take.splice(start,7,...opening)
  return feedbackNotes().concat(take.flatMap(crossings))
}
