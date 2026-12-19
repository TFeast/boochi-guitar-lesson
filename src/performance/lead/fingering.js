// Concert-pitch tuning from the treble E to the bass E. The black single
// cut uses metres, Y from the tail to the nut and X towards the treble E.
export const tuning=[64,59,55,50,45,40]
export const bridge=.136,scale=.62865,nut=bridge+scale
export const fretWire=n=>bridge+scale*2**(-n/12)
export const stopY=f=>fretWire(f)+Math.min(.0057,.29*(fretWire(f-1)-fretWire(f)))
// The finger stops just behind the wire, but a fret reads as the space between
// two wires: that is where the model inlays its dots, so labels use the same spot.
export const fretCenter=f=>(fretWire(f)+fretWire(f-1))/2
export const dotZ=.00558
export const inlayFrets=[3,5,7,9,12,15,17,19,21]
export const stringX=(string,y)=>(3.5-string)*(.0104-.0034*(y-bridge)/scale)
export const fretFingers=['index','middle','ring','little']
export const fingerOffsets=[.031,.0105,-.0095,-.0295]
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))

// The fingerings follow a published tablature lesson for the shorter live
// arrangement. Use its shapes on this clock, with a separate second
// verse, instrumental and bridge, and transpose the return by one fret.
// e B G D A E run treble to bass. Suffix = finger (1..4), + = second
// stop, p/h = pull-off/hammer-on, / = slide. Open strings have no finger.
const strings='eBGDAE'
const riff=[
  'B104 pB93 pB71 G93 D71 hD93 G61',
  'D71 hD93 D61+A72 D61+A72 D61+A72 D61+A72',
  'B104 pB93 pB71 G93 G41 G41 /G61',
  'D73+A51 /D93+A71 D93+A71 /D113+A91 /D93+A71',
  'B104 pB93 pB71 G93 D71 hD93 G61',
  'D71 hD93 D61 D61+A72 D61+A72 D61+A72'
]
// The repeated verse answer is played around the ninth position. The
// scratch strokes keep the hand in place while removing fret pressure.
const answer='B102 B102 B91 B102 pB91 G113 G91 hG113'
const lines={
  9:'B123 /B143 G111 G144 B121',
  10:'B121 B121 /B141 B174 B174 B141 B141 B141',
  11:'e141 e141 B174 B174 G163 B141 B141 B141 B141',
  12:'B141 D163 G131 D142 D142 D163 D163 D163',
  13:'B174',
  17:'D43 B0 G21',18:'e0 B0 G21 B0',
  19:'G21 B102 G91 hG113 D91 hD113',
  20:'D71 hD93 D93+A71 D93+A71 D93+A71',
  21:answer,22:'D91 D113 B154 B143 B143 B154 B121 B154',
  23:answer,24:'D91 D113 B154 e121 e121 B143 B154 e143',
  25:answer,26:'D91 D91 G113 B102 B144',
  27:'G113 G113 G91 G91',28:'D93 D93 D61 D61',
  70:'B91 B123 /B143 B174 G111 G132 G143 B121 B143 B154',
  71:'e121 e143 e174 e121 e164 e121 e194',
  73:'e141 B174 B101',77:'e141 B174 B101',78:'B143',80:'B143 B121 B174',
  81:answer,82:'D91 B143 B143 B143',
  83:answer,84:'B154 B154 e174 e163 e163 e163 e174 B141',
  85:answer,86:'D91 D91 D91 G113 B102 B144',
  105:'B131 e193',
  // Full-length solo. Roll the index between the B and e strings at
  // fret 14 rather than jumping five frets between C# and F#.
  124:'B141 e141 e141 B141 e141 e141 B141 e141',
  125:'e141 B141 e141 e141 e141 B141 e141 e141',
  126:'e141 B141 e141 B141 e141 e141 B141 e141',
  127:'e141 B141 e143 e143 e143 e164',
  128:'B124 B124 B91 B124 G113 G113 B112 B91 G91',
  129:'B143 B91 B124 G91 B143 B121 G91',
  130:'B143 B91 B102 B143 B154 B154 G111 G111 B132',
  131:'B91 B124 e121 B153 e121 e121 e132',
  168:riff[0],169:riff[1],170:riff[0],171:riff[3],
  // The recorded solo ends with a different tremolo and held note.
  172:'B151 G173 B151 B184 pB151 G173 B184 pB151',
  173:'G173 B184 pB151 B151 B184 pB151 B184 B184',
  174:Array(7).fill('e151').concat(Array(9).fill('e184')).join(' '),
  175:Array(7).fill('e203').join(' '),
  176:'e151 e151 B184 B184 G173 B151 B151',
  177:'D173 D151 D151 G151 G151'
}
for(const start of [3,64])riff.forEach((row,i)=>{lines[start+i]=row})
lines[87]=lines[27]
lines[88]=lines[28]

// Lesson bars 41–58. The two notes are on adjacent strings. The shape
// changes for E/G# and the descending answer, including the inversion.
const hook=[
  'D73+A51','D61+A72 D93','D113+A91','D113+A91 D143+A121',
  'D113+A91','D63+A41','D113+A91 D93+A71 A93+E71','A93+E71 A123+E101 E93',
  'D73+A51','D61+A72 D93','D113+A91','D113+A91 D143+A121',
  'D113+A91','D113+A91','D93+A71 D73+A51','D63+A41 D93+A71',
  'D71+A93','D91+A113 B174'
]
function voice(token,transpose){
  const [,s,fret,digit]=/^([eBGDAE])(\d+)([1-4])$/.exec(token)??[]
  if(!s)throw Error('Invalid guitar position '+token)
  return {string:strings.indexOf(s)+1,fret:Number(fret)+transpose,finger:fretFingers[digit-1]}
}
function position(bar,i){
  const start=[46,106,150].find(b=>bar>=b&&bar<b+18)
  if(!start)return lines[bar]?.split(' ')[i]
  const row=hook[bar-start].split(' ')
  if(row.length===1)return row[0]
  if(row.length===3)return row[i]
  return row[i<(bar-start===17?3:4)?0:1]
}

export function fingerLead(track){
  let last,index
  for(const n of track){
    if(last!==n.bar){last=n.bar;index=0}
    const token=position(n.bar,index++)
    // The ringing three-string grips already have explicit fingering.
    if(n.gripY)continue
    if(!token)throw Error('Missing lead tab at bar '+n.bar+' note '+index)
    const offset=n.bar>=150&&n.bar<172?1:0
    const link=token.match(/^[ph/]/)?.[0]
    const [high,low]=token.slice(link?1:0).split('+')
    const stop=high.endsWith('0')?{string:strings.indexOf(high[0])+1,fret:0,finger:null}:voice(high,offset)
    Object.assign(n,stop)
    if(n.bar===17||n.bar===18||n.bar===19&&index===1)n.gripY=.651
    if(low)n.partner=voice(low,offset)
    if(link)n.link=link
    // Keep the P5 timing and its upper reference pitch separate from
    // the actual string fundamental of the played voicing.
    const fundamental=tuning[n.string-1]+n.fret
    if((n.midi-fundamental)%12&&!n.muted&&
      (!n.partner||(n.midi-tuning[n.partner.string-1]-n.partner.fret)%12)){
      throw Error('Lead tab disagrees with pitch at bar '+n.bar+' note '+index)
    }
    n.playedMidi=fundamental
  }
}

// A two-string stroke has one left-hand shape and two distinct pick
// crossings. Keep the damped string silent and recover both tails on seek.
// A slide on an already ringing grip has no new pick crossings.
export function crossings(n){
  if(!n.partner||n.link)return [n]
  const {partner,...upper}=n
  const {string,fret,finger,upperGain=1,lowerGain=1}=partner
  const midi=tuning[string-1]+fret
  const lower={...upper,string,fret,finger,midi}
  if(n.playedMidi!=null)lower.playedMidi=midi
  const up=n.direction==='up'
  const [first,last]=up?[upper,lower]:[lower,upper]
  const delay=(.0059+.0017*(1-n.velocity/127))*Math.abs(n.string-string)
  const rake={...n,through:n.time+delay}
  return [{...first,rake,velocity:Math.round(n.velocity*.824*(up?upperGain:lowerGain))},
    {...last,rake,time:rake.through,duration:n.duration-delay,
      velocity:Math.round(n.velocity*.746*(up?lowerGain:upperGain))}]
}

// Live synthesis and MIDI export
// use the actual strings, including the lower voice of each two-note grip.
export function soundingNotes(n){
  if(n.role!=='lead')return [n]
  const velocity=Math.round(n.velocity*(n.partner?.77:n.link?.82:1))
  const main={...n,midi:n.playedMidi??n.midi,velocity}
  if(!n.partner)return [main]
  const {string,fret,upperGain=1,lowerGain=1}=n.partner
  return [{...main,velocity:Math.round(velocity*upperGain)},
    {...main,string,fret,midi:tuning[string-1]+fret,velocity:Math.round(velocity*lowerGain)}]
}
