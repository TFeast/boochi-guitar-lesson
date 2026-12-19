import {cue,step,bar,join,rakeIn} from './clock.js'
import {bridge,scale,fingerOffsets,stopY} from '../lead/fingering.js'

// The first low D after the sliding fourths also marks the end of the
// pedal movement. Subsequent calls start two bars apart.
export const firstCall=21.445
// Clip seconds shared with the body phrasing. The last repetition is
// just behind the beat. Keep that offset when seeking into the solo.
export const calls=[firstCall,firstCall+32*step,firstCall+64*step+.013]
export const response=29.155,octaves=34.199,treble=octaves+94*step
export const highBend=43.134,restrike=44.676,releaseHigh=45.042

// Times here are observations in the supplied live clip. Only the notes
// go to the guitar. The link characters describe the LEFT hand, so hammers,
// pull-offs and slides cannot accidentally cause extra picking strokes.
export function playBreak(note){
  const strike=(seconds,tab,length,velocity,up=false,extra={})=>
    note(cue(seconds),tab,length,velocity,up,{bar:0,...extra})

  // The opening rake catches the fourth partial of all six strings.
  // The hand touches the quarter-string node without fretting a note.
  const chime={gripY:bridge+.75*scale-fingerOffsets[0],feedback:'chime'}
  for(const [at,name,end,velocity] of [
    [rakeIn,'E0',18.470,103],[16.587,'A0',18.470,118],
    [16.624,'D0',18.470,123],[16.660,'G0',18.375,111],
    [16.698,'B0',18.370,102],[16.742,'e0',16.982,83]
  ])strike(at,name,end-at,velocity,false,chime)
  // Two wound-string fourths move together. On the first pass E/A
  // reach 104/139 Hz. The repeat on A/D ends at 138/185 Hz. Each rake
  // starts open, then the same two pads travel through frets 1 to 4.
  strike(18.480,'A0+E0',1.023,122,false,{glide:[
    [.056,0],[.124,1],[.427,1],[.486,2],[.671,2],[.710,3],[.822,3],[.877,4]
  ]})
  // The last C# and F# decay through the pedal movement. The 277 Hz
  // partial stays put until the D, with no fresh A attack at 21.21.
  strike(19.529,'D0+A0',1.866,112,false,{glide:[
    [.105,0],[.166,1],[.413,1],[.453,2],[.691,2],[.737,3],[1.129,3],[1.171,4]
  ]})

  // Short, damped replies between the accented treble notes. An A on
  // the D string has a 220 Hz fundamental. The open A also has odd
  // partials at 330, 550, 770 and 990 Hz. Don't fret those an octave up.
  for(const [pass,start] of calls.entries()){
    const at=(i,tab,length,velocity,extra,offset=0)=>
      strike(start+2*i*step+offset,tab,length,velocity,!!(i%2),extra)
    const palm={palm:true}
    at(0,'A51',.142,121)
    at(1,'B83',.128,115,undefined,-.009)
    // A3 and D4 sound together in the damped downstroke (221/294 Hz).
    at(2,'G74+D73',pass===2?.121:.133,101,palm,-.012)
    at(3,'B62+G51',.134,121,undefined,-.016)
    at(4,'A0',.132,91,palm,-.011)
    // The return crosses open D before the muted fifth string. Its
    // 147/294 Hz ring continues underneath the first high B.
    at(5,'D0',pass===0?.236:.275,pass===0?52:64,{underBend:true,palm:true},-.026)
    at(5,'xA51',.089,102,{archForOpen:true},-.014)
    // Both notes start on B4. The third answer pulls it sharpest.
    at(6,'e73',.146,115,{bend:.12,bendRamp:.22,archForOpen:true},-.014)
    at(7,'e73',pass===2?.112:.134,111,{bend:[.27,.06,.40][pass],bendRamp:.22},-.013)
    at(8,'B51',pass===1?.077:.113,99,undefined,-.011)
    if(pass===1){
      at(9,'B51',.108,107,undefined,-.016)
      // Two strings, one sweep and a rocking wrist. The C moves
      // between 525 and 545 Hz, the F underneath moves much less.
      at(10,'e84+B61',.856,116,{shake:{
        1:[[0,0],[.009,0],[.060,.13],[.147,.13],[.213,.51],[.286,.08],
          [.352,.39],[.430,.05],[.503,.60],[.567,.06],[.654,.70],
          [.708,.33],[.763,.37],[.781,0]],
        2:[[0,0],[.048,.18],[.146,.21],[.222,.32],[.297,.11],
          [.427,.10],[.505,.17],[.584,.08],[.652,.26],[.737,.12],[.781,0]]
      },glide:[[.781,0],[.850,-3]]},-.011)
      at(15,'A0',.085,65,palm,.065)
      continue
    }
    // 164/246/329/494/577 Hz belong to the low E, not a picked B3.
    at(9,'E0',.139,89,palm,-.020)
    at(10,'A0',.134,88,palm,-.022)
    at(11,'G51',.142,119,undefined,-.021)
    at(12,'D73',.093,79,palm,-.014)
    at(13,'G73',.166,119,{glide:[[.124,0],[.160,-1]]},-.025)
    // First ending: the low F (~177/530/1060 Hz) overlaps B (~247/494)
    // until the next D. On the repeat the F alone rises into a release.
    if(!pass)at(14,'G42+D31',.292,108)
    else at(14,'A83',.238,115,{bend:.52,bendStart:.41,bendRamp:.86})
  }
  strike(29.008,'E0',.113,77,true,{palm:true})

  // C3/D3 alternate with a scratch, then short open-string responses.
  // The low E leaves 164/246/411 Hz. The A leaves 220/330/440/770.
  const replies=['xA53','E0','A0','E0','A31']
  for(let i=0;i<15;i++){
    const tab=['A31','A53',replies[Math.floor(i/3)]][i%3]
    const at=response+2*i*step
    const accent=i%3!==2
    const length=accent?(i%3?.136:.145):i===2?.051:.114
    const strength=accent?(i%2?101:116):i===14?91:79
    strike(at,tab,length,strength,!!(i%2),tab.length===2?{palm:true}:{})
    if(i===2)strike(at+step,'A31',step-.014,99)
  }
  // A short low E is answered by open A before the first high C.
  // The following pickups carry the open B, G and wound wires together.
  // Move the pick through them in order, lifting the G stop for each pass.
  const turn=['B0','G52','G74']
  const high=['E0','G52','G74',...turn,...turn,...turn,'B0','G103','G73','G51','G51']
  high.forEach((tab,j)=>{
    const i=30+2*j
    const t=response+i*step,up=!!(i&2)
    if(!j){
      strike(t-.033,'E0',.098,78,false)
      strike(t+.058,'A0',.095,81,true)
    }else if(tab==='B0'){
      const wires=[['A0',72],['D0',52],['G0',58],['B0',78]]
      if(up)wires.reverse()
      wires.forEach(([wire,v],k)=>strike(t+k*.006,wire,.133-k*.006,v,up,
        wire==='G0'?{}:{underBend:true}))
    }else if(tab==='G73'){
      strike(t-.014,'A0',.124,40,false,{underBend:true})
      strike(t-.007,'D0',.146,44,false,{underBend:true})
      strike(t,tab,2*step-.011,104,false,{archForOpen:true})
      strike(t+.007,'B0',.107,74,false,{underBend:true})
    }else strike(t,tab,2*step-.011,i%4?104:118,up)
  })

  // Open out into rapid alternating octave sweeps. Several consecutive
  // strokes share one fretting shape. Transpose the entire shape at once.
  const shapes=[
    [0,'G93+A71'],[14,'G103+A81'],[32,'G123+A101'],[46,'G143+A121'],
    // At 39.09 s the 1060/1590/2130 family drops to 1000/1500/2000.
    // Move both stops back a fret to B, keeping the top E free.
    [54,'B134+D101'],[62,'B124+D91'],[78,'B154+D121'],
    [94,'e133'],[110,'e154+G121']
  ]
  // The third partial alternates around 2095 and 2140–2175 Hz before
  // it reaches 2375 Hz. The upstrokes pull F5 sharp and release it.
  const pushes={97:.36,99:.59,101:.47,103:.34,105:.22}
  for(let i=0;i<113;i++){
    const tab=shapes.findLast(([from])=>i>=from)[1]
    // The shorter upstroke lands a little later as the hand climbs.
    // Keep the downbeats locked, with one shared time for pose and sound.
    const delay=i%4===0?0:.0019*(i%2)+.0014*Math.sin(i*1.2)
    // The open D stays at 147 Hz while the A/G octave climbs. Across
    // the D/B shapes the pick reaches the open top E instead.
    const touch=i<94?{openWire:i<54?4:1}:
      pushes[i]?{bend:pushes[i],bendRamp:.26,bendRelease:.76}:undefined
    if(i===94)strike(treble-.035,'A0',42.385-treble+.035,78,false,{underBend:true})
    // The low A and D return together under the repeated treble F.
    if(i===104){
      strike(42.386,'A0',43.086-42.386,78,false,{underBend:true})
      strike(42.394,'D0',43.086-42.394,56,false,{underBend:true})
    }
    strike(octaves+i*step+delay,tab,step-.004,(i%4===0?118:i%2===0?99:78)+Math.round(4*Math.sin(i*1.2)),!!(i%2),touch)
  }
  // The high partial runs from ~2380 to ~2650 Hz. The two lower
  // families (82/164/245 Hz and 110/220/551 Hz) stay put. Leave the
  // left hand on high e. The B wire is under the pushing fingers, so
  // play the low open E and A with the pick, each with its own release.
  const low=(at,tab,end,velocity,up=false)=>
    strike(at,tab,end-at,velocity,up,{underBend:true})
  low(43.094,'E0',43.560,82)
  low(43.101,'A0',44.608,116)
  // The high G rises in two stages, then relaxes into the next pick.
  strike(highBend,'e153',restrike-highBend,124,false,{bend:2.13,vibrato:0,bendPath:[
    [0,0],[.075,.36],[.133,.37],[.22,.53],[.415,.64],[.56,.77],[.707,1.03],
    [.84,1.25],[1,1.30],[1.18,1.70],[1.335,2.07],[1.444,2.13],[1.467,1.84]
  ]})
  low(43.564,'E0',44.483,68,true)
  low(44.487,'E0',45.346,112)
  strike(44.612,'A0',bar(-2,8)-cue(44.612),87,false,{underBend:true})
  // The A5 remains near 880 Hz as the open strings take over. Lift
  // before travelling to first position. No sounded octave glissando.
  strike(restrike,'e173',releaseHigh-restrike,101,true,{vibrato:0})

  // The guitar is still audible underneath the four open hats. Move from
  // the bend into x02200, keeping the low A ringing as the pick comes
  // back across B and e. Hand the last upbeat straight to the D octave.
  // Each string rings until picked again, independently of its neighbours.
  const gripY=stopY(2)-.02075
  const brushes=[
    ['A0 D21 G22 B0 e0',108],['e0 B0',67],['G22 B0',81],['B0',62],
    ['A0 D21 G22',93],['e0 B0',69],['G22 B0',83],['B0',71],
    ['A0 D21 G22 B0',98],['e0 B0',75],['G22 B0',98],['e0 B0',88]
  ]
  // Lean into the open A and B, just graze the top E on the return.
  const touch={A:1,D:.46,G:.37,B:1.30,e:.235}
  const sounding=new Map()
  for(const [i,[shape,accent]] of brushes.entries()){
    const up=!!(i%2)
    const time=bar(-2,8+2*i)
    for(const [j,tab] of shape.split(' ').entries()){
      const at=time+j*(up?.011:.009)
      const previous=sounding.get(tab[0])
      if(previous)previous.duration=at-previous.time
      const stop=tab.length>2?join-.154:join
      const velocity=Math.min(127,Math.round((accent-j*4)*touch[tab[0]]))
      // Stagger D and G within the second fret. Both pads fit without
      // closing the gap under the fingers over the ringing open B and e.
      const setback=tab[0]==='D'?.0095:tab[0]==='G'?-.002:0
      const hit=note(at,tab,stop-at,velocity,up,{bar:0,gripY,pickup:i,brushed:true,setback})
      sounding.set(tab[0],hit)
    }
  }
}
