// A light brush gives the wire a softer attack than a hard pick. Dampen
// high partials on the DI side of the amp, retaining a little pick edge.
// No desk setting changes as the player moves between the two strokes.
const cache=new WeakMap()
export function brushedPickup(ctx,sample,pitch){
  let voices=cache.get(sample)
  if(!voices)cache.set(sample,voices=new Map())
  if(voices.has(pitch))return voices.get(pitch)
  const rate=sample.sampleRate,input=sample.getChannelData(0)
  const sustain=ctx.createBuffer(1,input.length,rate)
  const pcm=sustain.getChannelData(0)
  // Account for transposition, including the tuning of the touched wire.
  const k=1-Math.exp(-2*Math.PI*760/(rate*pitch))
  let first=0,second=0,third=0
  for(let i=0;i<input.length;i++){
    first+=(input[i]-first)*k
    second+=(first-second)*k
    third+=(second-third)*k
    pcm[i]=third+.075*(input[i]-third)
  }
  // A shared anchor can serve more than one string. Bound the cache
  // when a listener changes fine tuning during a repeating preview.
  if(voices.size>=4)voices.delete(voices.keys().next().value)
  voices.set(pitch,sustain)
  return sustain
}
