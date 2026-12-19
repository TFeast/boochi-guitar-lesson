// Four-string bass pickup. Each row belongs to one Growlybass DI
// sample, indexed by its sounding MIDI root. No bar or time lookup.
// Trim, five partials, two high shelves, sustain and attack in dB, then
// cents to compensate the attack tuning of that particular dry sample.
const coils={
  28:[ .3, 9.8,-.4, 1.8,-1.1,-5.8, -3.3,-1.4,-1.8, 1.8,-11],
  30:[-1.8,3.2, .7, 1.2, .15, -.6,   -6,-7.7,  .3, -.9, 25],
  33:[-3.1,-4.8,3.2,-.8,  .8, 3.8,-10.7,-1.7,   3, -.3, 21],
  36:[-3.6,-3.5,1.8,7.2,-5.2,   6, -8.7,-4.2, 5.4,  -1, 30],
  39:[   0, -2,-2.4,-.6,   6, 4.4, -9.8, 1.6, 2.6, -.9, 12],
  42:[ -.4,6.4,5.8,-7.3,-4.2,  .8, -5.6, -10, 1.7, -.8,  9],
  45:[  .7,  8,-3.6,-5.1, .6,-1.1,-11.1,-8.4, 1.8,-1.2,  1],
  48:[-6.2,12.4,.4, 3.3,-6.7, 2.4,-13.5,-5.6, 1.8,  -1,  0]
}
// A ringing open E has a strong fourth partial. The open A has much
// less fundamental and a strong second. Don't apply either to a stopped
// note of the same pitch on a different string.
const ringing={
  28:[ .6,  11,-1.9,1.1,1.7,-5.4, -2.5, -.9, -2,  2,-12],
  33:[-3.2,-7.6,2.2, .9,3.1, 3.4,-10.8,-4.2,3.5,-.6, 22]
}
// The second song has a rounder pickup sound and the low string is
// tuned down. The same DI zone supplies D1 and E1, but the ringing open
// D needs much more of the 110 Hz partial. G2 also crosses the register
// where the fundamental takes over from the second partial.
const drop={
  26:[-3.7, 5.2,-.2, 6.7,-3.7,-8.6,-5.3, 2.9,-1.2,  2,  3],
  28:[-4.5, 8.4,4.8, 8.3,-3.8,-14.3,-1.5,5.9,-5.4,3.3,-28],
  30:[ -.1, .7, 2.9,-3.1,-7.9, -.5,-5.1,-5.9,-.6,  .8, 36],
  33:[-2.3,-.9, 4.5,-2.1, 1.4, 2.3,-8.4,  .7,-.2,  .5, 23],
  36:[-5.3,-2.5,5.5, 7.6,-4.3,  .9,-7.4,  .4,2.8, -.6, 32],
  39:[-2.6,-.5, 2.5,  .8, 3.6,-3.4,-7.8, 2.8,-.8,  .3, 12],
  42:[-3.3, 5.1,8.3,-4.5,-6.1, -.5,-6.7,-4.2, .9, -.2, 14],
  43:[  -4,10.4,5.7,-14.8,-5.5,-3.4,1.3,  -3,  1, -.6, 13],
  45:[-1.3,12.6,-8.4,-9.8,-2.1,9.4,-11.5, -1, .8,-1.7, 20],
  48:[-4.1,12.8,-5.8,-13.5,-4.1,8.1,2.7,   .2,-2.9,1.5,  0]
}
// Shift the release point within the DI attack (ms, cents), never the
// scheduled contact. A seek or replay must give the same articulation.
const finger={index:[0,-2],middle:[1.3,2],ring:[2.8,3],pinky:[3.6,-1]}
const cache=new WeakMap()

// Peaking EQ or a high shelf (q=0). Filter the mono DI once, before it
// reaches the nonlinear amp, using the decoded sample's own rate.
function section(data,rate,hz,q,db){
  const w=2*Math.PI*hz/rate,c=Math.cos(w),s=Math.sin(w),a=10**(db/40)
  const k=q?s/(2*q):s*Math.sqrt(2*a),v=a+1,g=a-1
  const [b0,b1,b2,a0,a1,a2]=q?
    [1+k*a,-2*c,1-k*a,1+k/a,-2*c,1-k/a]:
    [a*(v+g*c+k),-2*a*(g+v*c),a*(v+g*c-k),v-g*c+k,2*(g-v*c),v-g*c-k]
  let previous=0,last=0
  for(let i=0;i<data.length;i++){
    const x=data[i],y=(x*b0+previous)/a0
    previous=x*b1-y*a1+last
    last=x*b2-y*a2
    data[i]=y
  }
}
function colour({sample,midi},profile){
  const rate=sample.sampleRate,data=sample.getChannelData(0).slice()
  const hz=440*2**((midi-69)/12)
  const [trim,root,second,third,fourth,fifth,body,fret,sustain,attack]=profile
  section(data,rate,hz,2.25,root)
  section(data,rate,hz*2,3.1,second)
  section(data,rate,hz*3,3.8,third)
  section(data,rate,hz*4,4.6,fourth)
  section(data,rate,hz*5.45,3,fifth)
  section(data,rate,460,0,body)
  section(data,rate,1530,0,fret)
  const end=10**((trim+sustain)/20)
  for(let i=0;i<data.length;i++){
    const t=i/rate
    data[i]*=t>.65?end:10**((trim+sustain*(1-Math.exp(-t/.08))+attack*Math.exp(-t/.015))/20)
  }
  return {data,variants:new Map()}
}

// A held note can exceed the DI file. Align the phase of two windows
// in its stable tail before crossfading. No pick attack is repeated.
function hold(ctx,source,midi,pitch,seconds,speed){
  const rate=source.sampleRate,raw=source.getChannelData(0)
  const size=Math.ceil((seconds+.12)*rate*pitch/speed)
  const end=Math.round(2.9*rate),cross=Math.round(.11*rate)
  const cycle=Math.round(rate/(440*2**((midi-69)/12)))
  const centre=Math.round(.85*rate)
  let loop=centre,best=-Infinity
  for(let lag=centre-cycle;lag<=centre+cycle;lag++){
    let corr=0,energy=0
    for(let i=end;i<end+cross;i+=8){
      corr+=raw[i]*raw[i-lag]
      energy+=raw[i-lag]**2
    }
    const score=corr/Math.sqrt(energy+1e-16)
    if(score>best){best=score;loop=lag}
  }
  // A sixth-cycle pair damps the third partial while the quarter-cycle
  // pair keeps the second present. Neither shifts the fundamental.
  const body=raw.slice(0,end+cross),sixth=Math.round(cycle/6),quarter=Math.round(cycle/4)
  for(let i=0;i<body.length;i++){
    const t=i/rate,k=Math.min(1,Math.max(0,(t-1.25)*.87))/3
    if(k)body[i]+=k*(raw[i-sixth]+raw[i+sixth]-raw[i]-.82*(raw[i-quarter]+raw[i+quarter]))
    body[i]*=10**((1.8*(1-Math.exp(-t/.16))+4.3*t)/20)
  }
  // The compensated body now decays on the score clock, including
  // half-speed playback and a seek into the final ringing chord.
  const result=ctx.createBuffer(1,size,rate),out=result.getChannelData(0)
  const decay=10**(-1.66*speed/(20*rate*pitch))
  let level=1
  for(let i=0;i<size;i++){
    const j=(i-end)%loop,k=j/cross
    const x=i<end?body[i]:k>=1?body[end-loop+j]:body[end-loop+j]*k+body[end+j]*(1-k)
    out[i]=x*level
    level*=decay
  }
  return result
}

export function bassPickup(ctx,note,e,pitch,speed=1){
  const {sample,midi}=note
  const held=!e.fret&&e.duration>.21&&ringing[midi]
  const profile=e.dropD?drop[e.midi===26||e.midi===43?e.midi:midi]:held||coils[midi]
  const rate=sample.sampleRate,[ms,cents]=finger[e.finger]??finger.index
  let bank=cache.get(sample)
  if(!bank)cache.set(sample,bank=new Map())
  let pool=bank.get(profile)
  if(!pool)bank.set(profile,pool=colour(note,profile))
  let sustain=pool.variants.get(ms)
  if(!sustain){
    const data=pool.data.subarray(Math.round(rate*ms/1000))
    sustain=ctx.createBuffer(1,data.length,rate)
    const pcm=sustain.getChannelData(0)
    pcm.set(data)
    const fade=Math.round(rate*.0015)
    for(let i=0;i<fade;i++)pcm[i]*=i/fade
    pool.variants.set(ms,sustain)
  }
  // The sensor stops sustain as the finger lifts. Decay from that point,
  // allowing the residual vibration to bridge a short shift. The sampler
  // reaches about -90 dB at the end of this exponential tail.
  const tail=Math.min(e.dropD?.64:.42,.11+(e.bassRelease??0)*10)/speed
  pitch*=2**((profile[10]+cents)/1200)
  if(e.duration>2&&sustain.duration>3.1)sustain=hold(ctx,sustain,midi,pitch,e.duration,speed)
  return {sustain,pitch,volume:(e.dropD?1:1.32)*e.velocity/127,length:e.duration,tail}
}
