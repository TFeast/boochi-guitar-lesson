import {gain,tone,set} from './effects.js'

// Use the same Stage cabinet voicing throughout both songs. Changing
// playhead position or handing over the instrument cannot change its EQ.
export function rhythmVoice(ctx){
  const shelf=tone(ctx,'lowshelf',320)
  const body=tone(ctx,'peaking',885,.83)
  const notch=tone(ctx,'peaking',1460,1.95)
  const edge=tone(ctx,'peaking',2200,2.6)
  const level=gain(ctx)
  const post=[shelf,body,notch,edge,level]
  function update(p,at){
    const stage=p.amp==='stage'&&p.cab==='stage'&&p.pedal==='auto'
    const values=stage?[-.5,4,-2.5,4,.85]:[0,0,0,0,1]
    post.forEach((node,i)=>set(node.gain,values[i],at))
  }
  return {post,update}
}
