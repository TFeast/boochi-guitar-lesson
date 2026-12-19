// Generate the instrument resonances locally. One buffer per tuning anchor,
// never a song or a phrase. The live and offline mixers excite the same modes.
export function instruments(ctx,layers){
  const bank={},rate=ctx.sampleRate
  let seed=341
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)/2147483648)
  function sound(name,seconds){
    const b=bank[name]=ctx.createBuffer(1,Math.ceil(seconds*rate),rate)
    return b.getChannelData(0)
  }
  function mode(out,hz,amplitude,decay){
    if(hz>rate*.45)return
    const w=2*Math.PI*hz/rate,c=Math.cos(w),s=Math.sin(w)
    const r=Math.exp(-1/(rate*decay)),a=r*c,b=r*s
    let x=amplitude,y=0
    const end=Math.min(out.length,Math.ceil(7*rate*decay))
    for(let i=0;i<end;i++){
      out[i]+=y
      const next=x*a-y*b
      y=y*a+x*b;x=next
    }
  }
  function snap(out,level,decay,highpass){
    const r=Math.exp(-1/(rate*decay))
    let low=0
    for(let i=0;i<out.length&&level>.00001;i++){
      const n=noise()
      low+=highpass*(n-low)
      out[i]+=level*(n-low)
      level*=r
    }
  }
  // Keep the established drum noise sequence independent of the string samples.
  const skipped=11*Math.ceil(.006*rate*Math.log(.037/.00001))+
    17*Math.ceil(.006*rate*Math.log(.054/.00001))
  for(let i=0;i<skipped;i++)noise()
  function drum(part,key,intensity){
    const kick=part==='kick',snare=part==='snare',tom=part.startsWith('tom')||part==='floor'
    const bell=part==='bell',rim=part==='rim'
    const tail={kick:.58,snare:.5,hat:.16,open:.95,pedal:.19,bell:1.7,rim:.23,ride:2.1,crashL:2.53,crashR:2.8}[part]??.91
    const out=sound(key,tail),force=.72+.28*intensity
    if(kick){
      let phase=0
      for(let i=0;i<out.length;i++){
        const t=i/rate
        phase+=2*Math.PI*(49+112*force*Math.exp(-t*47))/rate
        out[i]=.83*Math.sin(phase)*Math.exp(-t*10)
      }
      snap(out,.34*force,.008,.14)
    }else if(snare||tom||rim){
      const f={snare:177,tom1:146,tom2:117,floor:86,rim:475}[part]
      for(const [i,k] of [1,1.59,2.14,2.65,3.32,4.57].entries())
        mode(out,f*k,.56*force/(1+i),tail/(6+3*i))
      snap(out,(snare?.76:rim?.39:.19)*force,snare?.069:.024,.11)
    }else{
      const pitch={hat:580,open:580,pedal:576,ride:312,bell:555,crashL:259,crashR:231}[part]
      for(let h=1;h<=29;h++){
        const f=pitch*(h+.36*noise())
        mode(out,f,(bell?.063:.024)*force*Math.min(1,f/1800),tail/(5+.2*h+noise()))
      }
      snap(out,(bell?.16:.49)*force,tail/7,.72)
    }
    snap(out,.23*force,.003,.2)
  }
  for(const [part,keys] of Object.entries(layers))
    keys.slice(2).forEach((key,i)=>drum(part,key,i/2))
  for(const part of ['bell','rim']){
    drum(part,part,part==='bell'?0:1)
    drum(part,part==='bell'?'bellHard':'rimSoft',part==='bell'?1:0)
  }
  return bank
}
