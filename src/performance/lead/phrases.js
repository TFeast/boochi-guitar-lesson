import { tuning } from './fingering.js'
import { leadBreaks } from './breaks.js'

// Timings against the supplied P5 stereo guitar stem, on the stage clock
// (including the two count-in bars). The right guitar is more exposed here.
// Follow the upper guide pitch. An entry is a timed event, independent
// of whether its pitch has changed. Units are sixteenths, including pickups.
function phrase(bar,step,transpose=0){
  const notes=[]
  function pick(slot,pitch,length,velocity,extra={}){
    notes.push({role:'lead',bar,time:(16*(bar-1)+slot)*step,duration:length*step,
      midi:pitch+transpose,velocity,direction:notes.length%2?'up':'down',bend:0,...extra})
  }
  return {pick,notes}
}

// In the clean passages the upper three strings ring together. The pick
// moves one string per beat in a three-note cycle across the bar lines.
// Preserve the fretting shape until the harmony actually changes.
function arpeggios(start,step){
  const notes=[],bridge=start===132
  const grip=bar=>{
    if(!bridge)return [.418,80,73,[1,5,9,14,15].includes(bar)?68:69,'little','ring']
    const high=bar===6||bar===7||bar>=11
    const low=bar>=11&&bar<14?73:bar===2||bar>=5&&bar<=7||bar===10||bar>=14?71:69
    if(low===73)return [.367,80,76,low,'index','middle']
    return [high?.393:.402,high?80:78,76,low,'middle','little']
  }
  for(let i=0;i<16;i++){
    const {pick,notes:row}=phrase(start+i,step)
    const [gripY,hi,mid,lo,top,second]=grip(i)
    const low=bridge?(lo===69?'index':'ring'):(lo===68?'index':'middle')
    const n=bridge&&i===7?1:4
    for(let j=0;j<n;j++){
      const k=((bridge?i%8:i)*4+j)%3
      const midi=[hi,mid,lo][k]
      const string=k+1
      pick(j*4,midi,3.94,[98,90,87][k]+(j===0?4:0),{
        gripY,string,fret:midi-tuning[k],finger:[top,second,low][k],
        // At G14/B14, stagger adjacent pads within the same fret so
        // both notes ring without the middle and ring fingers crossing.
        setback:!bridge&&k===2&&lo===69?.0045:0,
        direction:k===2?'down':'up'
      })
    }
    notes.push(...row)
  }
  let end=(start-1+16)*16*step
  const release=new Map()
  for(let i=notes.length-1;i>=0;i--){
    const n=notes[i],next=notes[i+1]
    if(next&&next.gripY!==n.gripY){release.clear();end=next.time}
    n.duration=(release.get(n.string)??end)-n.time-.012
    release.set(n.string,n.time)
  }
  if(bridge){
    // E5 continues across the two empty bars. Only the decay remains
    // when the solo boost is released and the player readies DRIVE.
    notes.at(-1).duration=32.7*step
  }else if(start===89){
    // P5 breaks the silence here the second time round. One short C and
    // a single high bend, without re-picking the changing harmonics.
    const pickup=phrase(105,step)
    pickup.pick(0,72,1.62,111)
    pickup.pick(2.18,83,12.69,119,{bend:1,bendRamp:.68})
    notes.push(...pickup.notes)
  }
  return notes
}

// The first two refrains sit one semitone below the final one. The guitar
// repeats each note over the chord, often for a whole measure. A held grip
// is not a rest for the picking arm.
function refrain(start,step){
  const notes=[]
  const last=start===150
  for(let i=0;i<18;i++){
    const {pick,notes:row}=phrase(start+i,step,last?0:-1)
    function eighths(low,high=low){
      const accents=[110,90,102,94,107,92,100,96]
      for(const [j,v] of accents.entries())pick(j*2,j<4?low:high,1.91,v+(last?4:0))
    }
    switch(i){
      case 0:case 8:eighths(70);break
      case 1:case 9:eighths(69,72);break
      case 2:case 4:case 10:case 12:case 13:eighths(74);break
      case 3:case 11:eighths(74,77);break
      case 5:eighths(69);break
      case 6:
        pick(0,79,5.72,112);pick(6,77,5.55,104);pick(12,72,3.88,102)
        break
      case 7:
        pick(0,72,3.45,93);pick(3.5,70,4.36,107);pick(8,74,6.85,111)
        break
      case 14:eighths(72,70);break
      case 15:eighths(74,77);break
      case 16:eighths(79);break
      case 17:
        pick(0,81,1.85,113);pick(2,81,1.83,98);pick(4,81,.59,109)
        // Abrupt stop, then the exposed pickup before the riff.
        pick(last?7.65:8,77,start===106?4.24:5.84,118,{direction:'down'})
        break
    }
    notes.push(...row)
  }
  return notes
}

// The exposed solo starts with a pickup across the bar line. The first
// four bars alternate C# and repeated F# attacks. Count the bend once,
// even when its harmonics make several peaks on P5. In the lower answer
// both guitars overlap. Follow the upper voice.
function solo(step){
  const bars=[
    [[-2.10,73],[2.68,78],[4.02,78],[6.32,73],[8.08,78],[10.07,78],[12.36,73],[13.95,78]],
    [[0,78],[2.29,73],[4,78],[5.9,78],[7.92,78],[9.91,73],[12,78],[13.73,78]],
    [[.05,78],[1.91,73],[4.04,78],[5.73,73],[8.16,78],[9.76,78],[11.72,73],[14.1,78]],
    [[0,78],[2.03,73],[4.08,78],[5.81,78],[7.98,78,{bend:2}],[11.65,80]],
    // Alternate the two attacks on the B string, only 77 ms apart.
    [[0,71],[1.54,71],[2.66,68],[4.74,71],[6.3,66],[7.61,66],[9.99,70],[10.98,68],[14.1,64]],
    [[1.92,73],[4.08,68],[6.25,71],[7.58,64],[9.96,73],[13.03,71],[14.24,64]],
    [[0,73],[1.81,68],[2.9,69],[4.54,73],[6.56,74],[7.95,74],[9.3,66],[12.09,66],[14,72]],
    [[0,68],[2.41,71],[3.83,76],[6.11,74,{bend:2}],[10.52,76],[12.53,76],[14.01,77]]
  ]
  const notes=[]
  for(const [i,bar] of bars.entries()){
    const row=phrase(124+i,step)
    for(const [j,[slot,midi,extra]] of bar.entries()){
      const end=bar[j+1]?.[0]??16+(bars[i+1]?.[0][0]??0)
      row.pick(slot,midi,end-slot-.09,extra?.bend?121:j%2?99:112,extra)
    }
    notes.push(...row.notes)
  }
  return notes
}

function ending(step){
  const notes=[]
  function measure(bar,write){
    const row=phrase(bar,step)
    write(row.pick)
    notes.push(...row.notes)
  }
  // Syncopated call and answer. Short gates leave air before the upbeats.
  for(const bar of [168,170]){
    measure(bar,p=>{
      p(0,70,1.88,114);p(2,69,1.88,94);p(4,67,1.91,102);p(6,65,2.42,95)
      p(9.9,70,1.93,110);p(12,72,1.74,97);p(13.9,74,1.98,115)
    })
  }
  measure(169,p=>{
    p(1.92,70,1.89,106);p(4,72,1.74,95);p(5.92,69,4.13,116)
    p(10.3,69,1.56,97);p(12,69,1.9,108);p(14,65,1.91,97)
  })
  measure(171,p=>{
    p(1.9,70,1.85,109);p(4,72,1.94,97);p(6,65,3.89,113)
    p(10,67,1.9,101);p(12,65,3.35,107)
  })
  // The C-to-D bends in the pickup each start with a single pick. Do not
  // retrigger at the pitch peak. The following F/D answers get shorter.
  measure(172,p=>{
    p(0,74,1.36,98);p(1.62,72,4.34,116,{bend:2})
    // Both D-to-C pickups continue up onto the G string for the bend.
    p(6.13,74,1.63,101,{direction:'up'});p(7.94,77,1.08,112,{direction:'down'})
    p(9.13,74,.89,96,{direction:'up'})
    p(10.11,72,3.55,114,{bend:2});p(13.86,77,1.14,107);p(15.07,74,.95,95)
  })
  measure(173,p=>{
    p(.13,72,3.66,115,{bend:2,direction:'up'});p(4,77,.98,111);p(5.09,74,.89,98)
    p(6.08,74,1.63,102);p(7.92,77,1.91,110);p(10.05,74,1.86,102)
    p(12.06,77,2.09,112);p(14.35,77,1.52,103)
  })
  // Tremolo climbs G5 -> Bb5 -> C6. The second group pushes slightly
  // ahead of the grid. Keep the measured spacing through the bar line.
  measure(174,p=>{
    const slots=[0,1.9,2.93,3.82,4.82,5.9,7,7.78,8.93,9.76,10.64,11.56,12.47,13.43,14.39,15.31]
    const accents=[118,102,93,107,96,105,95,119,96,107,101,111,96,108,97,110]
    slots.forEach((slot,j)=>p(slot,j<7?79:82,(slots[j+1]??16.1)-slot-.07,accents[j]))
  })
  measure(175,p=>{
    const slots=[.1,1.12,2,2.89,4.08,4.95]
    slots.forEach((slot,j)=>p(slot,84,(slots[j+1]??6.02)-slot-.07,
      [116,95,107,100,111,97][j],{finger:'ring'}))
    // Push at the 20th fret to high D, then let it sing. The pitch reaches
    // the target in about one sixteenth, well before the end of the note.
    p(6.02,84,7.65,124,{bend:2,bendRamp:.13})
  })
  measure(176,p=>{
    p(0,79,2.5,116);p(3.11,79,.56,77,{muted:true});p(4,77,2.05,115,{direction:'up'})
    p(6.17,77,1.62,101,{direction:'down'});p(7.96,72,1.84,112,{direction:'up'});p(10,74,1.66,106,{direction:'down'})
    p(13.88,74,1.92,116,{direction:'up'})
  })
  measure(177,p=>{
    p(1.96,67,1.95,116);p(6,65,1.85,112);p(8,65,1.02,94)
    // Continue the downstroke from G to B, then return for the held note.
    p(9.2,70,.76,96,{direction:'down'});p(10.06,70,85.7,121,{direction:'up'})
  })
  return notes
}

export function leadPhrases(step){
  const takes=[...leadBreaks(step),...arpeggios(29,step),...refrain(46,step),...arpeggios(89,step),...refrain(106,step),
    ...solo(step),...arpeggios(132,step),...refrain(150,step),...ending(step)]
  return takes.sort((a,b)=>a.time-b.time)
}
