import b40 from './samples/b40.mp3?url'
import b42 from './samples/b42.mp3?url'
import b45 from './samples/b45.mp3?url'
import b48 from './samples/b48.mp3?url'
import b51 from './samples/b51.mp3?url'
import b54 from './samples/b54.mp3?url'
import b57 from './samples/b57.mp3?url'
import b60 from './samples/b60.mp3?url'
import g42 from './samples/g42.mp3?url'
import g45 from './samples/g45.mp3?url'
import g48 from './samples/g48.mp3?url'
import g54 from './samples/g54.mp3?url'
import g60 from './samples/g60.mp3?url'
import g66 from './samples/g66.mp3?url'
import g72 from './samples/g72.mp3?url'
import g78 from './samples/g78.mp3?url'
import g84 from './samples/g84.mp3?url'

// Emilyguitar single picks. Keep the attack and compensate for sustain loss
// before the preamp, so that long bends continue to drive the gain stages.
const picks={b40,b42,b45,b48,b51,b54,b57,b60,g42,g45,g48,g54,g60,g66,g72,g78,g84}
export async function guitarSamples(ctx,bank){
  await Promise.all(Object.entries(picks).map(async ([key,url])=>{
    const sample=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    const x=sample.getChannelData(0),rate=sample.sampleRate
    // Growlybass files are labeled one octave above sounding pitch.
    // Preserve the finger transient, with a gentler release compensation.
    if(key.startsWith('b')){
      for(let i=0;i<x.length;i++)x[i]*=.8+.54*(1-Math.exp(-i/(rate*.12)))
      bank[key]=sample
      return
    }
    const mute=ctx.createBuffer(1,Math.ceil(.32*rate),rate)
    const m=mute.getChannelData(0)
    let low=0
    for(let i=0;i<x.length;i++){
      const t=i/rate
      x[i]*=.82+.88*(1-Math.exp(-t/.14))+.72*(1-Math.exp(-t/.65))
      if(i<m.length){
        low+=(x[i]-low)*(1-Math.exp(-2*Math.PI*1300/rate))
        m[i]=(low+.7*(x[i]-low)*Math.exp(-t/.014))*Math.exp(-t/.046)
      }
    }
    bank[key]=sample
    bank['mute'+key]=mute
  }))
}
