import {gain,tone,chain,set,db} from './effects.js'

// Two mono close-mic paths from one closed 4x12. The output of each is
// centred before the guitar's own stage pan. The different off-axis and
// proximity filters represent a moving-coil mic and a ribbon mic.
export function twinMics(ctx,input,sum){
  const cab=tone(ctx,'peaking',108,.96,3.2)
  const source=gain(ctx,db(1.5))
  // Common cone response, before placement of either microphone. Keep
  // the low-mid body of the wound strings. Soften the two resonances
  // that otherwise dominate a held note through both gain stages.
  chain(input,cab,tone(ctx,'lowshelf',425,.7,5.1),tone(ctx,'peaking',430,1.5,1.3),
    tone(ctx,'peaking',720,2,-3.4),tone(ctx,'peaking',1430,2,-4.1),
    tone(ctx,'peaking',2260,2.2,1.6),tone(ctx,'highshelf',2730,.7,-1.8),
    tone(ctx,'lowpass',5250),source)
  const microphones=[57,160].map(id=>{
    const dynamic=id===57
    const angle=tone(ctx,'highshelf',dynamic?2850:2150),body=tone(ctx,'lowshelf',315)
    const peak=tone(ctx,'peaking',dynamic?3450:1820,1.45),level=gain(ctx)
    const travel=ctx.createDelay(.01)
    chain(source,body,peak,angle,travel,level,sum)
    return (p,at)=>{
      const position=p['pos'+id],distance=p['dist'+id],volume=p['level'+id]
      set(angle.gain,(dynamic?2.2:-2.4)-position*.7-distance*.35,at)
      set(body.gain,(dynamic?-1.5:1.5)-distance*.55,at)
      set(peak.gain,(dynamic?3.1:.7)-position*.17,at)
      set(travel.delayTime,distance*.00009,at)
      set(level.gain,p.cab==='brit412'&&volume>-48?.48*db(volume-distance*.45):0,at)
    }
  })
  return (p,at)=>{for(const update of microphones)update(p,at)}
}
