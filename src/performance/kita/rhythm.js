import {step} from '../score.js'
import {tuning} from '../lead/fingering.js'

// Eighth-note cues for the exposed passages of the P5 mix. The first
// guitar is more audible on the left, but P5 still contains both guitars.
// Keep unmarked bars and their chord spellings from the score.
// D/U sweep the chord, d/u play the low/high pair, m is a palm mute,
// l/h pick the bottom/top string. A dash holds; a dot cuts the sound.
const takes=new Map()
function phrase(start,...bars){
  for(const [i,bar] of bars.entries())takes.set(start+i,bar)
}
// The opening figure repeats underneath the solo and after the key change.
// The accents land on the off-beats of the two bars. The chord change
// into the next bar is anticipated on the last eighth.
const riff='DudD-UdU',answer='-UdD-Ud-'
for(const bar of [3,5,7,64,66,68,70,124,126,128,168,170,172,174])phrase(bar,riff,answer)
for(const bar of [9,130])phrase(bar,'DuDuDuDu','DuDuDuDu')
phrase(11,'DuDuDu.U','.UDu.UD-')
// The last downstroke carries across the bar line. In the left channel
// the C# partials descend through C, B and Bb to open A. The simultaneous
// slide on the right starts on F# and follows a different contour.
const introSlide=[[.341,0],[.374,-1],[.412,-1],[.437,-2],[.454,-2],
  [.475,-3],[.484,-3],[.509,-4]]
phrase(20,'----Du.-','D-mmmmmm','mmDmmUmm','D-mmmmmm','mmDmmUmm','D-mmmmmm','mmDmmUmm','D-mmmmmm','D-------')
// Two separated chords close each chorus. The drop in the left guitar
// on beats 2 and 4 is a cut-off, not another pick attack. The pickup on
// the opposite channel before the solo belongs to the other player.
const stops='D-..D-..'
for(const bar of [63,123,167])phrase(bar,stops)
phrase(73,...Array(7).fill('mmmmmmmm'),'mmmmDu.-')
phrase(81,'D-D-D-mU','.U-u.Udu','D-D-D-mU','.U-u.Udu','D-D-D-mU','.U-u.Udu','D-D-D-mU','.UD-D---')

// The alternating held chords and broken chords return in the second
// pre-chorus. Keep the grip seated when only a subset of strings sounds.
for(const start of [29,89]){
  phrase(start,'D--u--D-','d-d-u-U-','D--u--D-','d-d-u-U-',
    'D--u--D-','d-d-u-U-','D--u--D-','D-u----.',
    'D--u--D-','d-d-u-U-','D--u--D-','d-d-u-U-',
    'D--u--D-','D--u--D-','D--u--D-','DudUduD-')
}

// The quieter bridge opens into two widely spaced Gs, one octave apart.
// Hold the final Eb while it rings out over the end of the band.
phrase(132,...Array(6).fill('D--u----'),'D--u--D-','l---h---',...Array(8).fill('D--u--D-'))
phrase(176,'DuDuDu.U','.U.Ddu.D')

// Three sounding strings per full sweep. Keep the bass player's moving
// root out of the upper voices. Rows are [string, fret, optional finger]
// on the DC, with fingers numbered 0 (index) to 3 (little finger).
// In the choruses C# and F# ring above D while the other guitar plays
// A. After the modulation, both upper notes rise with the root. The
// last two D chords of each chorus go back to plain fifths.
// Put the middle finger on G. Reaching over it with the ring finger
// makes the two fingers cross during the change from A.
const dMaj7=[[5,5],[3,6,1],[2,7]]
const eMajor=[[6,0],[4,6],[2,0]]
const fSharpMinor=[[6,2],[5,4],[3,2]]
const cSharp7=[[5,4],[4,6],[2,0]]
const cSharpMajor=[[5,4],[4,6],[2,6]]
const cSharpMinor7=[[5,4],[2,0],[1,0]]
const em7=[[6,0],[5,5],[3,0]],a7=[[5,0],[4,2],[3,0]]
const suspendedE=[[6,0],[4,0],[3,2]]
const fSharpSuspended=[[6,2],[4,2],[3,4]]
// Release the A3 barre so it clears the open high E on the
// return stroke. Cross the damped B and return to D4.
const dWithOpenE=[[5,5],[3,7],[1,0]]
const voicings=new Map()
function gripAt(shape,...bars){
  for(const bar of bars)voicings.set(bar,shape)
}
gripAt(dMaj7,46,50,54,106,110,114,150,154,158)
// The second E in the bridge (137) has the low B (124 Hz) and E
// (165 Hz) exposed. Leave the original open power chord there.
gripAt(eMajor,28,47,55,59,88,107,115,119,133,141)
gripAt(fSharpMinor,48,52,57,60,61,108,112,117,120,121)
gripAt(cSharp7,44,51,104,111)
gripAt(cSharpMajor,155)
gripAt(cSharpMinor7,134,142)
gripAt(suspendedE,146)
gripAt(fSharpSuspended,36,96)

function voiceStroke(bar,slot){
  if(bar===132&&slot===6)return dWithOpenE
  // G3 continues through Em7 to A7 in the first two choruses.
  // The raised final chorus uses a different grip here.
  if(bar===53||bar===113)return slot<8?em7:a7
  // Keep C# and G# under the open B, then fret the E# over the bass
  // change. The left guitar doesn't follow it into an E# power chord.
  if(bar===56||bar===116)return slot<6?cSharp7:slot<12?cSharpMajor:null
  if(bar===160&&slot>=6&&slot<12)return cSharpMajor
  return voicings.get(bar)
}

function playVoicings(notes){
  for(let i=0;i<notes.length;){
    const first=notes[i],{time,bar}=first
    let next=i+1
    while(next<notes.length&&notes[next].time-time<.018)next++
    const shape=voiceStroke(bar,Math.round(time/step)-(bar-1)*16)
    if(shape){
      const chord=shape.map(([string,f,fingerIndex])=>{
        const fret=f+(bar>=150?1:0)
        return {string,fret,midi:tuning[string-1]+fret,fingerIndex}
      })
      const count=next-i,up=first.direction==='up'
      const start=up&&!first.muted?chord.length-count:0
      const release=time+first.duration
      const from=chord[start+(up?count-1:0)].string
      // A muted intervening string still takes time to cross. Keep both
      // directions on the same grip and stop the strings together.
      for(let j=0;j<count;j++){
        const stop=chord[start+(up?count-j-1:j)]
        const at=time+.05*step*Math.abs(from-stop.string)
        notes[i+j]={...notes[i+j],...stop,chord,time:at,duration:release-at}
      }
    }
    i=next
  }
  return notes
}

function phraseNotes(bar,pattern,source){
  const start=(bar-1)*16
  const intro=bar>=3&&bar<=8
  // In the two continuous verse chugs the damped strings last about
  // 129 ms. Keep the isolated muted accents elsewhere short (82 ms).
  const muteLength=(bar>=21&&bar<=27||bar>=73&&bar<=79)?1.66:1.06
  const result=[]
  for(let i=0;i<pattern.length;i++){
    const mode=pattern[i]
    if(mode==='-'||mode==='.')continue
    const slot=2*i
    let cue=slot
    if(pattern===riff)cue=i<3?0:i<7?3:6
    if(pattern===answer)cue=i<3?0:8
    if(bar===177)cue=i===7?6:i<3?0:4
    const group=source.findLast(s=>s.slot<=cue)
    const muted=mode==='m',up=mode==='u'||mode==='U'||mode==='h'||(muted&&i%2!==0)
    const velocity=bar===132&&i===3?108:mode==='D'?106:mode==='U'?97:muted?78:88
    // A rings above F# and C# each time the riff returns, then Bb above
    // G and D after the key change. Use the minor grip from bar 31 and
    // damp the D string. A low two-string stroke keeps the root and fifth.
    const minor=pattern===riff&&i<3
    const [root,fifth,top]=group.notes
    const chord=minor?[root,fifth,{...top,string:3,fret:root.fret,midi:root.midi+15}]:group.notes
    const strings=mode==='l'?[0]:mode==='h'?[2]:mode==='u'?[2,1]:
      mode==='d'||muted?[0,1]:[0,1,2]
    if(up&&strings[0]===0)strings.reverse()
    let next=i+1
    // The upbeat anticipates the next chord. Its initial dash belongs to
    // this stroke, including across the bar line. A dot still cuts it off.
    const following=takes.get(bar+1)
    while((next<pattern.length?pattern[next]:following?.[next-pattern.length])==='-')next++
    // The three breaks here are a sixteenth long. Leave the preceding
    // chord ringing through the first half of the eighth-note rest.
    const clipped=bar===11&&(i===5||i===7)||bar===12&&i===3
    const hold=clipped?2.91:pattern===stops?4.36:bar===177&&i===7?224.55/step-start-slot:
      (bar===20||bar===80)&&i===5?3:muted?muteLength:2*(next-i)-.1
    const fingers=chord.map(p=>p.string)
    // The high extension on the B string skips a muted G string.
    if(chord[2].fret-chord[0].fret>4)fingers[2]--
    for(const s of strings){
      // The wider minor shape already takes longer to cross. Give the
      // following E and A sweeps about 4.2 ms per string.
      const sweep=(intro&&!minor?.054:.05)*Math.abs(fingers[s]-fingers[strings[0]])
      const note={...chord[s],bar,muted,chord,direction:up?'up':'down',
        velocity:velocity-s*6+Math.round(group.emphasis*.5),
        time:(start+slot+sweep)*step,duration:(hold-sweep)*step}
      if(bar===12&&i===6){
        // Damp both F# strings as the fifth-string finger starts moving.
        if(note.string===5){
          note.pitchCurve=introSlide
          note.duration=.535
        }else note.duration=introSlide[0][0]+(.05-sweep)*step
      }
      result.push(note)
    }
  }
  return result
}

export function recordedRhythm(notes){
  const bars=new Map()
  for(const n of notes){
    if(!bars.has(n.bar))bars.set(n.bar,[])
    bars.get(n.bar).push(n)
  }
  const result=[]
  for(const [bar,events] of bars){
    const start=(bar-1)*16
    // No fresh D chord at the vocal entry. The slide from bar 12 ends
    // here and the right guitar re-enters alone before the bar 20 pickup.
    if(bar>=13&&bar<20)continue
    if(!takes.has(bar)){result.push(...events);continue}
    const ref=bar>=89&&bar<=95?bar-60:bar
    const source=[]
    for(const n of bars.get(ref)){
      const slot=Math.round(n.time/step)-(ref-1)*16
      if(source.at(-1)?.slot!==slot)source.push({slot,notes:[],emphasis:n.velocity-91})
      source.at(-1).notes.push(n)
    }
    for(const g of source){
      g.notes.sort((a,b)=>a.midi-b.midi)
      // Keep the octave finger down through palm mutes. Where the source
      // notates a dyad, the unstroked octave only affects the fingering.
      const root=g.notes[0]
      if(g.notes.length===2)g.notes.push({...root,midi:root.midi+12,string:root.string-2,fret:root.fret+2})
    }
    result.push(...phraseNotes(bar,takes.get(bar),source))
  }
  return playVoicings(result)
}
