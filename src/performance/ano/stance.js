import {changeover,attack,cue,bar,beat,join,count,finish,fade,hold,secondSections} from './clock.js'
import {calls,octaves,highBend,restrike,releaseHigh} from './solo.js'

// Gesture envelopes live in score time. Each travelling foot takes a
// separate step while the weight is on the other leg. Offset only the
// home end of a pedal stride so the sole still lands on the exact switch.
function plant(target,start,end,back,home,x,z,yaw,t){
  const forward=fade(start,end,t),release=fade(back,home,t)
  const amount=forward-release
  if(!amount)return 0
  const lift=amount===1?0:Math.sin(Math.PI*amount)**2
  target.goal=target.goal.clone()
  const homeWeight=amount*(1-(target.stride??0))
  target.goal.x+=homeWeight*x
  target.goal.z+=homeWeight*z
  target.goal.y+=lift*.043
  target.yaw+=yaw*homeWeight
  target.pitch+=.085*lift*(release>0?1:-1)
  target.lift=Math.max(lift,target.lift)
  return amount
}

const feel={mc:.07,inner:.04,solo:.78,climb:1,cue:.87,riff:.9,verse:.54,lift:.71,hook:1,out:.95,end:.86}
const weight=(t,a,b,c,d)=>hold(t,cue(a),cue(b),cue(c),cue(d))
const rad=Math.PI/180
const [first,second,third]=calls

// Body accents above the planted stance. Millimetres towards the front
// foot, down and forwards, then degrees for the torso, neck and chin.
// The slower shoulder phrases leave the individual strokes to the arm.
//    clip seconds       side down fwd   fold  yaw roll  neck chin
const accents=[
  [15.66,                 0,   0,  0,     0,   0,  0,    0,   0],
  // Draw back, rake all six strings, then leave room for the low slides.
  [16.23,               -54,   3, -8,    -3,   9,  3,    5,   3],
  [16.69,                29,  28,  9,    11,  -9, -5,    6,   7],
  [17.57,               -48,   6,  0,     4,  -4, -1,    2,   3],
  [18.14,                36,   3, -4,     1,   4,  1,    3,   3],
  [18.68,                47,  28,  8,    13, -10, -5,    2,   8],
  [19.39,                 8,  10,  2,     7,  -2, -1,    1,   9],
  [19.69,                -9,  19,  3,    10,  -6, -3,    1,  10],
  // Brace on the rear leg for BOOST. Lead with the shoulder, let the
  // neck fall across the next three beats and recoil on the high pair.
  [20.86,               -24,  10,-13,     3,   1,  1,    4,   5],
  [first-.16,           -21,  13, -9,     6, -10,  0,    8,   8],
  [first+.09,             8,  27,  4,    14, -20, -3,    8,  13],
  [first+1.7*beat,       34,  37, 10,    19, -24, -6,    1,  15],
  [first+3.3*beat,       29,  31,  3,    15, -27, -4,  -10,  12],
  [first+4.6*beat,      -13,  16, -4,     9, -16, -1,   -6,   9],
  [first+6*beat,        -31,  21, -8,    13, -12, -4,   -4,   8],
  // The second answer hangs on the double stop, the third comes back
  // across the stage into the muted A-string figure.
  [second-.19,           -8,   4, -5,     3,  -5,  2,    4,   5],
  [second+.12,           25,  18,  4,    11, -12, -3,    0,   9],
  [second+2*beat,        39,  11,  3,     6,  -8, -1,   -3,   7],
  [second+3.6*beat,       6,   7,-12,     1,  -6,  0,   -1,  11],
  [second+5.3*beat,     -24,  14, -9,     5, -11, -3,   -6,  10],
  [third-.22,           -36,   5, -6,     4,  -7,  0,    3,   4],
  [third+.12,             7,  22,  3,    15, -13, -3,    0,  10],
  [third+2.1*beat,       47,  27,  7,    16, -19, -5,   -8,  11],
  [third+3.6*beat,       25,  11, -5,     6,  -4,  2,    1,   7],
  [third+5.5*beat,      -13,  18, -2,    12, -11, -2,   -3,   9],
  [28.92,               -32,   7, -8,     4,  -1,  0,    2,   4],
  [29.29,                16,  23,  9,    13, -13, -4,   -4,   8],
  [30.44,                44,  14,  3,     8,  -4, -1,   -1,   7],
  [31.57,               -24,   7, -6,     4,  -7,  1,    1,   5],
  [32.68,                15,  16,  1,     7,  -1, -1,   -1,   8],
  // Drive the octave sweeps down together, then ease the neck back
  // up under the spot. The last repeated upstrokes deepen the bow.
  [octaves-2*beat,       -9,   7, -4,     5,  -6,  0,   -4,   5],
  [octaves+.08,          28,  29, -6,    15,  -9, -5,  -23,  10],
  [octaves+3*beat,       48,  39,-12,    22,  -5, -7,  -30,  11],
  [octaves+5*beat,       11,  27, -9,    17,   2, -3,  -21,  10],
  [octaves+8*beat,      -29,  19, -6,    12,  -3,  0,  -14,   8],
  [octaves+11*beat,      -7,  27,  0,    15,  -2, -2,  -13,  13],
  [octaves+14*beat,      22,  21,  1,    12,   3, -1,  -12,  10],
  [octaves+19.5*beat,    52,  41,-16,    20,  -6, -4,  -17,   9],
  [octaves+21.5*beat,    26,  48,-22,    23,  -9, -5,  -20,  10],
  [41.37,                11,  41,-19,    19,  -5, -3,  -18,   9],
  [41.96,                47,  67,-31,    28, -12, -6,  -22,  12],
  // The high G rises in two pushes. Unwind through the hips, then
  // answer the re-pick and follow the slide into the open-string pickup.
  [highBend-.53,         31,  58,-26,    25, -11, -6,  -18,  12],
  [highBend,             -3,  38,-17,    17,  -7, -3,   -7,  11],
  [highBend+.84,        -54,  22, -9,     9,   5,  1,    4,  10],
  [highBend+1,          -53,  22, -8,     9,   6,  1,    4,  10],
  [highBend+1.41,       -14,  10,-11,     3,  11,  4,   11,   6],
  [restrike+.15,         34,  24,  0,    10,  -1,  0,    4,  10],
  [releaseHigh+.06,      44,  17,  0,     6,  -5, -1,    1,   7],
  [releaseHigh+.52,       0,   0,  0,     0,   0,  0,    0,   0]
].map(([s,...pose])=>({t:cue(s),pose}))

// Monotone Hermite tangents carry velocity through an accent while
// keeping every channel within the neighbouring poses, even on a seek.
for(const [i,p] of accents.entries()){
  const a=accents[i-1],b=accents[i+1]
  p.slope=p.pose.map((value,j)=>{
    if(!a||!b)return 0
    const l=(value-a.pose[j])/(p.t-a.t),r=(b.pose[j]-value)/(b.t-p.t)
    return l*r>0?2*l*r/(l+r):0
  })
}
function phrase(t){
  if(t<=accents[0].t||t>=accents.at(-1).t)return accents[0].pose
  const i=accents.findIndex(p=>p.t>=t),a=accents[i-1],b=accents[i]
  const d=b.t-a.t,u=(t-a.t)/d
  return a.pose.map((v,j)=>v+(b.pose[j]-v)*u*u*(3-2*u)
    +d*u*(1-u)*((1-u)*a.slope[j]-u*b.slope[j]))
}

export function stance(t,pedal){
  const section=secondSections.findLast(s=>s.start<=t)
  const prev=secondSections[secondSections.indexOf(section)-1]
  const u=fade(section.start,section.start+.36,t)
  const energy=u*feel[section.kind]+(1-u)*(prev?feel[prev.kind]:0)
  const phase=(t-join)*Math.PI/beat
  const settle=1-fade(changeover,changeover+.88,t)+fade(finish+.34,finish+3.7,t)
  const breath=hold(t,bar(32,13),bar(33,1),bar(33,13),bar(34,1))
  const strength=energy*(1-settle)*(1-.83*breath)
  const solo=hold(t,attack-.65,attack+.09,count-.7,count+.57)
  // Roll the fretboard up towards the eyes as the head comes down.
  // Bring the braced elbow in; don't rotate the wrist away from the pick.
  const read=weight(t,9.47,12.84,45.14,46.52)
  const left=pedal.targets.find(p=>p.id==='L')
  const right=pedal.targets.find(p=>p.id==='R')
  // The front foot goes straight to BOOST and back into the lunge.
  const out=plant(left,attack-.43,attack+.04,cue(45.76),cue(46.23),.101,.169,.17,t)
  const back=plant(right,cue(17.9),cue(18.42),cue(44.65),cue(45.21),-.085,-.087,-.12,t)

  const [side,sink,push,bow,turn,roll,neck]=phrase(t)
  const chin=phrase(t-.064)[7]
  // The head follows the shoulders, the free ends trail the head.
  const drag=rad*(bow-phrase(t-.15)[3])*.58
  const watch=weight(t,16.12,16.56,17.13,17.78)
    +weight(t,20.88,21.33,22.68,23.82)+.56*weight(t,23.91,24.75,25.81,26.74)
    +.86*weight(t,33.12,34.31,38.06,39.83)+.72*weight(t,40.92,41.57,42.78,44.81)
  // Small shoulder pulses between accents. Group sixteenths into pairs
  // of beats so that tremolo speed never becomes whole-body speed.
  const pulse=.021*weight(t,22.68,23.23,33.17,33.84)*Math.cos((t-cue(first))*Math.PI/beat-.43)
    +.026*weight(t,octaves,35.3,40.84,41.61)*Math.cos((t-cue(octaves))*Math.PI/beat-.43)
  const pickup=weight(t,45.08,45.36,47.25,47.97)
  // Follow the final upstroke into the band's downbeat. Maintain a low
  // shoulder line over the octave riff, lifting as the vocal approaches.
  const response=hold(t,join-beat,join+.056,bar(8),bar(10))
  const lean=response*(.115+.036*Math.cos(phase-.45)+.024*Math.cos(.5*phase-.38))
  const sway=.001*side+.023*out-.039*pickup-.025*response*Math.cos(.25*phase)
  const lower=.028*out+.016*back+.001*sink+.156*lean
  const fold=.057*out+rad*bow+pulse+pickup*(.074+.028*Math.cos(phase*2-.52))+lean
  const yaw=rad*turn-.116*out,bank=rad*roll
  const tilt=1.9*solo+neck+2.4*weight(t,57,57.78,59.24,59.92)
  const head=rad*chin+.58*pulse
    +.054*pickup*Math.cos(phase*2-.8)+.053*response*Math.cos(phase-.82)
  return {phase,strength,solo,settle,sway,lower,fold,yaw,bank,tilt,head,drag,read,watch,
    forward:.024*out+.001*push,section}
}
