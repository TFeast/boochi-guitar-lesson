import {tuning,fretFingers,crossings} from '../lead/fingering.js'
import {bar,step} from './clock.js'
import {playBreak} from './solo.js'

// Compact rehearsal notation, high e first. Last digit = fretting finger.
// '+' is an octave or double stop. '-' sustains; '.' stops for one slot.
// This is the live cut, including the two-bar response before the vocal.
function position(token){
  const string=1+'eBGDAE'.indexOf(token[0])
  const fret=token.length===2?0:Number(token.slice(1,-1))
  const finger=fret?fretFingers[Number(token.at(-1))-1]:null
  if(!string||!Number.isInteger(fret)||fret<0||fret>22||fret&&!finger)throw Error('Invalid stop '+token)
  return {string,fret,finger,midi:tuning[string-1]+fret}
}
const intro=[
  'G73+A51 - G73+A51 xD73 G73+A51 - G73+A51 G73+A51',
  'G93+A71 - G93+A71 xD93 G93+A71 - G93+A71 G93+A71',
  'G103+A81 - G103+A81 xD103 G103+A81 - G103+A81 G103+A81',
  'G123+A101 - G123+A101 xD123 G123+A101 G123+A101 G123+A101 G123+A101',
  'D61 - D61 /D71 - D71 G51 -',
  'G51 hG73 - B62 - B62 B83 -',
  'B92 - B92 /B102 - B102 e81 -',
  'B83 D73 D73 G51 D73 A51 D73 B62',
  'A51 G51 G73 B104 A51 D61 hD72 B83',
  'B83 B62 A51 G72 G72 e84 pe73 -'
]
// The C on the G string hammers to D before each descending answer.
// The last pickup changes on each pass through the verse.
const call='A51 G51 hG73 e51 . e42 . e31'
const verse=[
  call,
  '. B62 . G73 - B62 . G51',
  call,
  '. B62 . G72 G72 e84 pe73 -',
  'D84 G51 hG73 e51 . e42 . e31',
  '. B62 xD73 G73 - B62 G73 -',
  'D51 - xD51 B104 . B83 . e153',
  'e91 e42 G41 e83 B81 e134 B123 G112'
]
// The same figure returns two bars later. Low G has odd partials at
// about 590, 990 and 2180 Hz, distinct from the intervening G on B8.
const climb='D51 B62 B83 D51 B83 B104 D51 B104'
const lift=[
  climb,
  'e83 D51 B83 B104 B83 B62 B83 B62',
  climb,
  'e83 D51 B83 B104 D51 B83 G51 -',
  'B83 - B83 B83 B83 - B83 B83',
  'B51 - B51 G51 G51 - G51 G51',
  'B62 B62 B62 B62 B62 B62 B62 B62',
  '. . . . . . . .'
]
// Keep C under F–E–F. The next two bars bring back the low G pedal.
// Its third harmonic near 590 Hz can otherwise be mistaken for high D.
const chorus=[
  'G91+D102 - G91+D102 G73 G91+D102 - B51 G73',
  'G102+D101 G91+D102 G102+D101 B62 - B62 e83 e104',
  'e83 e83 B62 B62 B83 B104 D51 G73',
  'D51 G51 D51 B62 D51 B51 B51 D51',
  'e84+G51 e84+G51 e84+G51 e84+G51 e84+G51 - e84+G51 e104+G71',
  'e104+G71 - e104+G71 e104+G71 e104+G71 - e104+G71 e104+G71',
  'e83 e83 B62 B62 B83 B104 D51 B62',
  'G41 B52 - G73 B52 G51 B52 G73'
]
// Four answers share G A G F on the B string. The last one turns
// toward Bb and Eb, the two notes of the final response.
const answer='B83 B104 B83 B62'
const closing=[
  'A51 G51 hG73 B104 B83 B62 e83 B62',
  answer+' B62 B51 - -',
  'B51 G51 hG73 B104 B83 B62 e83 B62',
  answer+' B103 - B103 -',
  'A51 G51 hG73 B104 B83 B62 e83 B62',
  answer+' B62 B51 - -',
  'B51 G51 hG73 B104 B83 B62 e83 B62',
  answer+' B114 B114 G83 G83',
  'B103 G73 e81 - e153 - - -',
  'e153 - - - - - B103 -',
  'B103 B81 e83 - e153 - - -',
  'e153 - - - e153 B83 B114 -',
  'G73 G73 G51 G51 e153 - - -',
  'e153 - - - - - B103 G73',
  'G73 G73 G51 G51 B83 - B83 B83',
  'B83 B83 B83 G73+A51 B114 B114 D133 D133+E111'
]
const rows=[...intro,...verse,...verse.slice(0,6),'D51 - B83 B104 xD73 B83 xB83 e83',
  'e83 B83 e83 B83 e83 B83 e83 -',...lift,...chorus,
  'G91+D102 - G91+D102 G91+D102 G91+D102 - B51 G73',...chorus.slice(1,4),
  'G51 G51 G73 G73 B51 B51 B62 B62','B83 B83 B103 B103 B114 B114 e81 e81',
  'e131+B163 - - e131+B163 - e131+B163 - A121',
  'e151+B183 - e151+B183 - e151+B183 - e151+B173 -',...closing]

// On the right of the live cut, a steady partial near 2106 Hz sounds
// alongside one climbing from 1885 Hz. The next grip moves up to G.
// Keep the index on high e and bend the B string with the ring finger.
// Both paths start at the beginning of the stroke, before the second pick.
function unison(bar,slot,n){
  const f=bar===49,first=slot===0
  if(!n.partner)return
  if(!f&&slot===6){
    n.duration=.178
    return
  }
  n.direction='down'
  n.time-=f?.028:.036
  n.duration=f&&first?.454:f&&slot===5?.251:.297
  n.velocity=105
  n.partner.lowerGain=f?(slot===3?.85:.72):.45
  const e=f&&first?[[.031,.14],[.14,.10],[.20,.14],[.256,.30],[.326,.36],[.39,.30]]:
    [[.035,.18],[.082,.32],[.121,.13],[.162,.27],[.203,.20]]
  const b=f&&first?[[.020,.09],[.082,.39],[.132,.78],[.183,1.36],[.241,1.69],[.302,2.17],[.351,2.25],[.412,1.43]]:
    f&&slot===3?[[.04,.04],[.094,.51],[.135,1.31],[.172,2.05],[.225,2.31],[.254,1.96]]:
    !f&&first?[[.052,.84],[.103,1.09],[.174,1.54],[.212,1.92],[.25,2.04]]:
    [[.021,.66],[.055,1.60],[.080,2.03],[.107,2.27],[.183,1.86],[.207,2.02]]
  n.unison={1:[[0,0],[.009,0],...e],2:[[0,0],...b]}
}

// The three high G responses rock up to about half a semitone, faster
// than the ordinary vibrato. Each row follows one picked note, with
// time from contact in seconds and finger travel in semitones.
const highG={
  59:[[.058,.03],[.133,.28],[.225,.07],[.303,.51],[.379,.02],[.453,.50],[.536,.09],[.588,.28]],
  60:[[.058,.09],[.125,.39],[.204,.08],[.258,.31],[.368,.05],[.421,.22],[.514,.04],[.57,.14],[.638,.03],[.694,.16],[.74,.11]],
  61:[[.062,.04],[.143,.38],[.232,.025],[.313,.54],[.395,.05],[.465,.56],[.567,.02]],
  62:[[.046,.50],[.128,.03],[.199,.59],[.285,.02],[.367,.35],[.444,.04],[.521,.15],[.583,.10]],
  63:[[.060,.07],[.151,.25],[.215,.08],[.301,.40],[.372,.04],[.502,.36],[.570,.07]],
  64:[[.044,.24],[.104,.04],[.163,.42],[.237,.03],[.304,.39],[.387,.04],[.48,.21],[.552,.03],[.615,.15],[.73,.08]]
}

// In all three answers the high C falls to B on the same wire.
// The oscillating partials around 2 and 2.5 kHz follow the fingertip
// until the next low pick. The second and third responses differ.
const highB={
  10:[[.025,.08],[.066,.57],[.104,.66],[.154,.07],[.193,.02],[.24,.96],[.258,.57],[.271,0]],
  14:[[.025,.13],[.074,.15],[.139,.29],[.201,.25],[.249,.04],[.268,0]],
  22:[[.026,.10],[.056,.34],[.104,.55],[.14,.12],[.18,.08],[.222,.85],[.261,.16],[.275,0]]
}

// The short fretted treble notes of the live band sit a little sharp.
// Leave the wound strings and the free-time intro alone. A pull, slide
// or sustained bend already has its own movement.
function pickedPressure(n,next){
  if(!n.bar||!n.fret||n.string>3||n.muted||n.partner||n.gripY||n.bend||
      n.link||next?.link||n.bendPath||n.duration<.12||n.duration>.34)return
  const amount=n.bar>=51&&n.bar<=58?.09:n.bar>=35&&n.bar<=46?.14:.17
  n.pressurePath=[[0,0],[.012,amount*.72],[.063,amount],[.1,amount*.85]]
}

// Keep the two fretted notes on the same grip. The open string is a
// separate measured pick crossing, between the two stops or beyond them.
function sweep(n,i,events){
  const strokes=crossings(n)
  if(!n.openWire)return strokes
  const [first,last]=strokes
  const spacing=(last.time-first.time)/Math.abs(last.string-first.string)
  // The pick leans on the first fretted string it crosses. D is in
  // the middle of the A/G stroke, high E is at the edge of D/B.
  const treble=n.openWire===1,up=n.direction==='up'
  // Crossings already tapers the trailing stop. Keep the full return
  // stroke audible and brush high E with the outer edge of the pick.
  if(up){
    first.velocity=Math.min(127,Math.round(first.velocity*1.15))
    last.velocity=Math.min(127,Math.round(last.velocity*1.15))
  }
  const touch=treble?(up?.95:.89):.96
  const open={...first,string:n.openWire,fret:0,finger:null,midi:tuning[n.openWire-1],
    velocity:Math.round(first.velocity*touch)}
  strokes.push(open)
  const direction=n.direction==='up'?1:-1
  strokes.sort((a,b)=>direction*(a.string-b.string))
  for(const hit of strokes){
    const offset=spacing*Math.abs(hit.string-strokes[0].string)
    hit.time=n.time+offset
    hit.duration=n.duration-offset
  }
  // Catch the open wire with the side of the moving finger on a shift.
  const next=events[i+1]
  const grip=first.rake
  grip.through=strokes.at(-1).time
  if(next?.fret!==n.fret||next.string!==n.string)open.duration=.023
  else{
    // The two stops go slightly sharp on a repeated grip. Keep the
    // upper finger more mobile. Let the open wire ring at concert pitch.
    const begin=grip.through-n.time
    const pulse=p=>[[0,0],[begin,0],[begin+.013,.89*p],[.046,p],[.060,.8*p],[n.duration,0]]
    const peak=(treble?.32:.26)*(.8+.22*n.velocity/127)
    grip.squeeze={[n.string]:pulse(peak),[n.partner.string]:pulse(.46*peak)}
  }
  return strokes
}

export function leadPart(){
  const events=[]
  function note(time,tab,duration,velocity,up,extra){
    const muted=tab.startsWith('x')
    const link='hp/'.includes(tab[0])?tab[0]:undefined
    const [upper,lower]=tab.slice(muted||link?1:0).split('+')
    const event={role:'lead',song:2,time,duration,velocity,direction:up?'up':'down',
      bend:0,muted,...position(upper),...extra}
    if(link)event.link=link
    if(link==='/'){
      const previous=events.at(-1)
      if(previous.string!==event.string||previous.finger!==event.finger)
        throw Error('Slide changed fingers or strings at '+time)
      previous.duration=time-previous.time
    }
    if(lower)event.partner=position(lower)
    events.push(event)
    return event
  }
  playBreak(note)
  rows.forEach((row,n)=>{
    const tabs=row.split(' ')
    if(tabs.length!==8)throw Error('Lead figure '+n)
    for(let i=0;i<8;i++){
      const token=tabs[i]
      if(token==='.'||token==='-')continue
      let next=i+1
      while(tabs[next]==='-')next++
      const up=!!(i%2)
      const velocity=token[0]==='x'?74:n<8||n>=50?up?103:114:up?91:102
      const last=n===65&&i===7
      const duration=last?.62:token[0]==='x'?.067:step*(2*(next-i)-.108)
      const stop=n===22&&i===0?'D94':token
      const strike=note(bar(n,2*i),stop,duration,velocity,up,{bar:n+1})
      if((n===47||n===48)&&i===7)strike.duration=.093
      if(n===48||n===49)unison(n+1,i,strike)
      if(highB[n+1]&&i>=3){
        // Keep the D on the G string ringing under the first part of C5.
        if(i<=5)strike.gripY=.556
        if(i===3&&n!==9){
          const early=n===13?.057:.019
          strike.time-=early
          strike.duration+=early
        }
        if(i===4)strike.duration+=.099
        if(i>=5){
          const late=n===21?.010:.019
          strike.time+=late
          if(i===5)strike.velocity=72
          else strike.duration-=late
        }
      }
      if(highB[n+1]&&i===6){
        const path=highB[n+1]
        strike.bendPath=[[0,0],...path]
        strike.bend=Math.max(...path.map(([,shift])=>shift))
        strike.vibrato=0
      }
      const shake=highG[n+1]
      if(shake&&strike.midi===79&&duration>.52){
        if(i===4){
          // Let the C finish while the hand crosses to the 15th fret.
          events.at(-2).duration+=.018
          strike.time+=.018
          strike.duration-=.018
        }
        strike.bendPath=[[0,0],...shake]
        strike.bend=Math.max(...shake.map(([,amount])=>amount))
        strike.vibrato=0
      }
      // The right guitar holds the Eb octave a little longer than the
      // rhythm guitar, then slides both stops down to F without picking.
      if(last)strike.glide=[[.294,0],[.534,-10]]
    }
  })
  for(const [i,n] of events.entries())pickedPressure(n,events[i+1])
  return events.flatMap(sweep)
}
