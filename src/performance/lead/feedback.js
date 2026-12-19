import {tuning} from './fingering.js'

// The count-in has rising natural harmonics on the right, before the
// first riff. These are playable positions for those partials, never
// replacement pitches. A missed string still makes no sound.
const cues=[
  // time, duration, string, fret, finger, grip
  [.398,.724,2,7,'index',.523],
  [.942,.731,4,8,'middle',.523],
  [1.623,.708,5,10,'little',.523],
  [1.698,.492,4,7,'index',.523],
  [2.221,.145,2,7,'index',.523]
]
export function feedbackNotes(){
  // The five touches swell well below the first full pick.
  const strength=[39,24,19,17,35]
  return cues.map(([time,duration,string,fret,finger,gripY],feedback)=>{
    const midi=tuning[string-1]+fret
    return {role:'lead',bar:time<1.244?1:2,time,duration,string,fret,finger,gripY,midi,playedMidi:midi,muted:false,bend:0,velocity:strength[feedback],feedback,direction:feedback===3?'down':'up'}
  })
}

export const feedbackTail=e=>e.feedback===3?.116:0

// A finite, damped partial driven by the first 48 ms of the DI sample.
// Pitch derives from the measured string and fret. No stored song PCM,
// independent generator, output-to-input connection or infinite decay.
// Rows are harmonic number, relative strength, [contact ms, cents, level].
const rise=[
  [[2,.8,[[0,3,0],[48,4,.014],[105,9,.39],[174,14,.78],[275,12,.95],[395,20,1],[439,16,1],[537,36,1],[580,27,1],[630,33,.7],[683,29,.21],[724,26,0]]],
   [10,.114,[[0,3,0],[88,5,.18],[183,14,.82],[275,12,.95],[395,20,1],[439,16,.8],[533,36,.19],[598,26,0]]]],
  [[2,.72,[[0,-6,0],[37,16,.09],[85,-11,.70],[136,-21,1],[187,-6,.63],[251,-13,.13],[310,-12,0]]],
   [5,.375,[[0,-3,0],[93,-5,.04],[133,-7,.23],[222,-8,.72],[285,-9,.91],[340,-12,.58],[420,-8,.83],[491,9,1.38],[599,1,1.23],[677,6,1.04],[731,8,0]]],
   [15,.4,[[0,-3,0],[140,-7,.03],[203,-7,.80],[275,-7,1],[385,-12,.66],[460,11,.46],[590,2,.44],[670,6,.39],[718,8,0]]]],
  [[8,.201,[[0,6,0],[55,5,.13],[120,5,.62],[240,4,.76],[390,6,.71],[512,8,.91],[609,12,1],[653,11,.28],[708,13,0]]]],
  [[4,.365,[[0,20,0],[44,19,.1],[111,17,.72],[171,16,.98],[286,15,.95],[370,14,1],[490,19,.81],[572,27,.24],[608,31,0]]]],
  [[2,.78,[[0,10,0],[19,16,.31],[65,13,1],[126,15,.28],[145,17,0]]]]
]
// Low E, fret 6. The amp sustains the third harmonic as the fundamental
// dies away. Extend only the resonances excited by the measured attack.
// Each envelope closes before the hand leaves the neck for the break.
const outro=[
  [1,.92,[[0,0,0],[64,8,.74],[286,0,1],[1580,1,.88],[2610,-1,.47],[3520,0,.16],[6000,0,0]]],
  [3,.86,[[0,0,0],[90,1,.42],[985,0,.54],[2200,-2,1],[3680,-2,1.14],[4850,-2,1.08],[5860,-2,.66],[6190,-2,.38],[6290,0,0]]],
  [4,.45,[[0,0,0],[77,8,.76],[454,0,1],[1340,0,.87],[2610,0,.42],[5520,0,.07],[6190,0,0]]],
  [6,.085,[[0,0,0],[208,0,.83],[1610,0,.04],[2350,0,.07],[2700,-31,1],[3290,-28,.68],[3680,0,0]]],
  [10,.045,[[0,0,0],[3980,0,0],[4390,13,1],[5680,14,1],[6030,2,0]]]
]
// Fifth-fret harmonics in the second song. The thin strings die away
// first. Keep the small tuning and sustain differences between wires.
function chimePartial(e){
  const [strength,cents]=[null,[.31,2],[.50,-1],[1.29,6],[.98,-5],[.93,4],[1.04,-9]][e.string]
  const end=e.duration*1000
  const thin=e.string<=3
  return [[4,strength,[
    [0,cents,0],[14,cents+2,1],[92,cents,thin?.78:.93],
    [Math.max(120,end*.31),cents,thin?.49:1],
    [end-61,cents,thin?.22:1],[end,cents,0]
  ]]]
}
export function feedbackPickup(ctx,sample,e,ratio,speed,detune=1){
  const input=sample.getChannelData(0),rate=sample.sampleRate,tail=.018
  const length=e.duration+feedbackTail(e)
  const out=ctx.createBuffer(1,Math.ceil((length/speed+tail+.005)*rate),rate)
  const pcm=out.getChannelData(0),f0=440*2**((e.midi-69)/12)*detune
  const final=e.feedback==='outro',chime=e.feedback==='chime'
  const r=Math.exp(-1/(rate*(final?8:2)))
  if(final||chime){
    // Retain the dry pick and decay into the sustained partials.
    const [duration,amount]=final?[.91,.72]:e.string===6?[.052,.019]:[.021,.005]
    const stop=Math.min(pcm.length,Math.ceil(rate*duration/speed))
    for(let i=0;i<stop;i++){
      const f=i*ratio,j=Math.floor(f)
      const dry=(input[j]??0)*(1-f+j)+(input[j+1]??0)*(f-j)
      pcm[i]=dry*(1-i/stop)**2*amount
    }
  }
  const ring=new Float32Array(pcm.length)
  const frames=rate/(1000*speed)
  const partials=chime?chimePartial(e):final?outro:rise[e.feedback]
  for(const [order,level,envelope] of partials){
    if(order*f0>rate*.42)continue
    const d=order*f0*2*Math.PI/rate
    let re=0,im=0,peak=0,i=0
    for(let k=1;k<envelope.length;k++){
      const [a,lo,g0]=envelope[k-1],[b,hi,g1]=envelope[k]
      const end=Math.min(pcm.length,Math.ceil(b*frames))
      const step=1/((b-a)*frames),delta=(g1-g0)*step
      let gain=g0+(i-a*frames)*delta
      // The long sustain has slowly varying intonation. Update its phase
      // increment in short blocks to avoid a burst of trig at contact.
      while(i<end){
        const stop=final||chime?Math.min(end,i+64):i+1
        const u=((i+stop-1)*.5-a*frames)*step
        const theta=d*2**((lo+(hi-lo)*u)/1200)
        const c=r*Math.cos(theta),s=r*Math.sin(theta)
        for(;i<stop;i++){
          const drive=i<rate*.048?(input[Math.floor(i*ratio)]??0)*(1-i/(rate*.048)):0
          const next=re*c-im*s+drive
          im=re*s+im*c;re=next
          ring[i]=re*gain
          gain+=delta
          peak=Math.max(peak,Math.abs(ring[i]))
        }
      }
    }
    const scale=(final?.018:.006)*level/Math.max(.5,peak)
    for(let j=0;j<i;j++)pcm[j]+=scale*ring[j]
  }
  return {sustain:out,pitch:1,volume:Math.min(1.15,e.velocity/(chime?107:58)),length,tail}
}
