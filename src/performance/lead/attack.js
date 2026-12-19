// A thumb grazing the vibrating string suppresses odd partials just
// after the pick. Sum the DI with a half-period delay, then gradually
// restore the full string. Bends and tuning apply to the entire result.
export function pinchPickup(ctx,note,ratio,speed){
  const {sample,midi}=note,rate=sample.sampleRate
  const source=sample.getChannelData(0)
  const out=ctx.createBuffer(1,sample.length,rate),data=out.getChannelData(0)
  const lag=rate/(880*2**((midi-69)/12))
  const k=Math.floor(lag),fraction=lag-k
  const stop=Math.min(source.length,Math.ceil(.407*rate*ratio/speed))
  data.set(source.subarray(stop),stop)
  for(let i=0;i<stop;i++){
    const t=i*speed/(rate*ratio)
    const x=Math.max(0,(t-.118)/.289)
    const mix=1-x*x*(3-2*x)
    const delayed=i>k?source[i-k]+fraction*(source[i-k-1]-source[i-k]):0
    const even=(source[i]+delayed)*.5
    data[i]=source[i]*(1-.63*mix)+even*mix*5*Math.min(1,t/.032)
  }
  return out
}

// A light arpeggio near the bridge has less body than a solo pick.
// Let the pick transient fall away before the next string joins: the
// normal solo sustain compensation drives the held A and B into each
// other in the shared amp. Shape only the DI, preserving the slide,
// per-string tuning, full note duration and the player's pedal settings.
export function openGripPickup(ctx,sample,e,ratio,speed){
  const rate=sample.sampleRate,src=sample.getChannelData(0)
  const out=ctx.createBuffer(1,src.length,rate),data=out.getChannelData(0)
  const balance=[0,.38,.95,.58,.80][e.string]
  const alpha=1-Math.exp(-2*Math.PI*700/rate)
  const decay=Math.exp(-speed/(rate*ratio*.17))
  let low=0,attack=.38
  for(let i=0;i<src.length;i++){
    low+=alpha*(src[i]-low)
    data[i]=(src[i]-low)*(.15+attack)
    attack*=decay
  }
  return {sustain:out,pitch:ratio,volume:balance*e.velocity/127,length:e.duration,tail:.094}
}

// Articulation of the first bar. Times are milliseconds from each contact,
// pitch is in cents relative to the *measured* fret, level is preamp input.
// No song audio, absolute pitches or delayed note triggers are stored here.
const shapes=[
  // The two strings of the rake settle, then ring together on the downbeat.
  [[0,-55,.1],[22,-4,.12],[76,-3,.1],[105,19,.56],[201,26,.63],[251,22,.4]],
  [[0,-28,.09],[18,-3,.12],[69,-3,.13],[110,19,.54],[236,11,.35],[376,10,.18],[505,9,.1],[698,8,.06]],
  // Two pull-offs. The third finger then returns to the B string.
  [[0,22,.28],[34,12,.56],[125,6,.5],[144,6,.34]],
  [[0,36,.2],[41,16,.44],[106,10,.49],[145,5,.38]],
  [[0,26,.32],[41,4,.69],[128,4,.54],[158,-10,.27],[178,-56,.12],[225,-121,.13]],
  // Lower-string answer, hammer-on and shift to the G string.
  [[0,12,.28],[39,6,.42],[109,0,.75],[162,-2,.53]],
  [[0,-44,.05],[18,5,.13],[83,8,.16],[111,3,.14],[131,-66,.08]],
  [[0,-26,.24],[38,19,.48],[83,10,.61],[138,20,.75],[201,-9,.53],[273,8,.42]]
]

// Shape one dry DI note. A pull-off or hammer starts on a vibrating string,
// past the pick transient. Separate envelopes retain the two strings' beating
// through the *same* nonlinear amp. Rate changes stretch gestures, not pitch.
export function openingPickup(ctx,sample,e,ratio,speed){
  const shape=shapes[e.openingStroke]
  const rate=sample.sampleRate,src=sample.getChannelData(0)
  const tail=(e.openingStroke===4?.13:e.link?.045:.072)/speed
  const out=ctx.createBuffer(1,Math.ceil((e.duration/speed+tail+.005)*rate),rate)
  const data=out.getChannelData(0)
  let pos=e.link?Math.round(rate*(e.link==='h'?.104:.082)):0,k=1
  for(let i=0;i<data.length&&pos<src.length-1;i++){
    const t=1000*i*speed/rate
    while(k+1<shape.length&&t>shape[k][0])k++
    const [a,lo,g0]=shape[k-1],[b,hi,g1]=shape[k]
    const u=Math.min(1,(t-a)/(b-a)),level=g0+u*(g1-g0)
    const j=Math.floor(pos)
    data[i]=(src[j]+(src[j+1]-src[j])*(pos-j))*level*Math.min(1,t/(e.link?5:1))
    pos+=ratio*2**((lo+(hi-lo)*u)/1200)
  }
  return {sustain:out,pitch:1,volume:e.velocity/127,length:e.duration,tail}
}
