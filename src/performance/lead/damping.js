// A light fretting-hand touch stops the string at several points. Keep
// the recorded pick scrape, suppress periodic motion after the first few
// milliseconds. With the palm on the bridge a low, pitched note survives.
export function stoppedPickup(ctx,note,e,pitch,speed){
  const {sample,midi}=note,rate=sample.sampleRate
  const input=sample.getChannelData(0),palm=!e.muted
  const tail=e.lightPalm?.065:palm?.036:.018
  const frames=Math.min(input.length,Math.ceil(rate*pitch*(e.duration/speed+tail+.004)))
  const out=ctx.createBuffer(1,frames,rate),x=out.getChannelData(0)
  const period=Math.round(rate/(440*2**((midi-69)/12)))
  // Palm contact on the wound strings leaves an audible note behind the
  // pick. A dead stroke still has a broader, shorter scrape.
  const wound=palm&&e.string>=4
  // A light brush on a high string should leave its pitched decay
  // audible. A firm palm's 365 Hz rolloff removes most of E5 itself.
  const k=1-Math.exp(-2*Math.PI*(e.lightPalm?920:wound?780:palm?365:1650)/(rate*pitch))
  let low=0,body=0
  for(let i=0;i<frames;i++){
    const t=i*speed/(rate*pitch)
    const wire=palm?input[i]:input[i]-(i>=period?input[i-period]:0)
    low+=k*(wire-low)
    body+=k*(low-body)
    const pick=(wire-low)*Math.exp(-t/(wound?.023:palm?.006:e.brush?.036:.024))
    x[i]=e.lightPalm?(.8*body+.2*wire)*Math.exp(-t/.091)+.16*pick:
      wound?(body+.14*(wire-body))*Math.exp(-t/.123)+.36*pick:
      palm?.8*body*Math.exp(-t/.061)+.16*pick:pick+.08*low*Math.exp(-t/.005)
  }
  return {sustain:out,pitch,volume:e.velocity/127*(e.brush?.86:.62),length:e.duration,tail}
}

// Each climb is one pluck. As the fingertip passes a fret it damps the
// old length and excites the next stop, without restarting the pick.
// Integrate the same rate ramps used on stage, in source-buffer frames.
export function slidingPickup(ctx,sample,e,pitch,speed,extend){
  const rate=sample.sampleRate,tail=.049
  const stops=[]
  let frame=0,previous=0,ratio=pitch
  for(const [dt,shift] of e.pitchCurve){
    const next=pitch*2**(shift/12)
    const end=frame+(dt-previous)*rate*(ratio+next)*.5/speed
    if(next>ratio)stops.push({start:frame,end,rate:rate*next/speed})
    previous=dt;ratio=next;frame=end
  }
  const frames=Math.ceil(frame+((e.duration-previous)/speed+tail+.006)*rate*ratio)
  const out=ctx.createBuffer(1,frames,rate),x=out.getChannelData(0)
  const dry=extend(sample,frames/rate).getChannelData(0)
  const decay=Math.exp(-.91*speed/(rate*pitch))
  let pressure=1
  for(let i=0;i<frames;i++){
    x[i]=dry[i]*pressure
    pressure*=decay
  }
  for(const stop of stops){
    const at=Math.round(stop.end)
    const unload=Math.round(stop.start)
    const span=at-unload
    const level=.15*decay**at
    // The same DI string excites the fret. Use the first cycles after
    // the pick, with a short contact and a more slowly decaying ring.
    const post=Math.round(.024*rate)
    let low=0
    for(let i=unload;i<Math.min(frames,at+.36*stop.rate);i++){
      const t=(i-at)/stop.rate
      x[i]*=1-.56*(t<0?(i-unload)/span:Math.exp(-t/.023))
      if(t<0)continue
      const wire=dry[post+i-at]??0
      low+=.18*(wire-low)
      const tap=3*(wire-low)*Math.exp(-t/.012)
      x[i]+=level*Math.min(1,t/.003)*(tap+wire*Math.exp(-t/.111))
    }
  }
  return {sustain:out,pitch,volume:e.velocity/127,length:e.duration,tail}
}
