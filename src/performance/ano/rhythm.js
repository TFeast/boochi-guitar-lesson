import {open} from '../kita/chart.js'
import {bar,step} from './clock.js'

// Power chords on adjacent strings. Keep all three fingers in the shape
// when the pick only catches the low pair or comes back across the top.
const shapes={
  D:[5,5],E:[5,7],F:[5,8],G:[6,3],A:[6,5],Bb:[6,6],C:[6,8],Eb:[5,6],EbOnSix:[6,11]
}
// The verse and chorus share D–A–C. Over Bb, the verse answers on
// A–D while the chorus keeps F under A. C major closes the chorus.
const voicings={
  D7no3:[[5,5],[4,7],[3,5]],
  Bbmaj7no5:[[6,6],[4,7],[3,7]],
  Bbmaj7no3:[[6,6],[5,8],[4,7]],
  Cmajor:[[6,8],[5,10],[3,9]]
}
// The left guitar's final Eb3 falls through D3, C3, A2 and G2 to the
// open low E. Only the low wire continues after the initial power chord.
const slideOut=[[.228,0],[.296,-1],[.368,-3],[.472,-6],[.535,-8],[.602,-11]]
function grip(key){
  if(voicings[key])return voicings[key].map(([string,fret])=>({string,fret,midi:open[string]+fret}))
  const [root,f]=shapes[key]
  return [0,1,2].map(i=>{
    const string=root-i,fret=f+(i?2:0)
    return {string,fret,midi:open[string]+fret}
  })
}

// Down/up, low/high pair, muted pair, tie, cut. The band lays out for
// the open guitar answer; the verse uses clipped offbeat responses.
export function rhythmPart(){
  const events=[]
  function play(n,chords,pattern){
    if(pattern.length!==8)throw Error('Guitar figure '+n)
    for(let i=0;i<8;i++){
      const stroke=pattern[i]
      if(stroke==='-'||stroke==='.')continue
      const chord=grip(typeof chords==='string'?chords:chords[i])
      const muted=stroke==='m',up='Uu'.includes(stroke)||muted&&!!(i%2)
      const sweep=stroke==='u'?[2,1]:muted||stroke==='d'?[0,1]:[0,1,2]
      if(up&&sweep[0]===0)sweep.reverse()
      let next=i+1
      while(pattern[next]==='-')next++
      const closing=n===65&&i===7
      const span=closing?slideOut[0][0]:step*(muted?1.11:(next-i)*2-.14)
      const velocity=muted?71:stroke==='D'?112:stroke==='U'?98:87
      for(const k of sweep){
        const delay=Math.abs(chord[k].string-chord[sweep[0]].string)*.0041
        const event={role:'rhythm',song:2,bar:n+1,...chord[k],chord,muted,
          time:bar(n,2*i)+delay,duration:span-delay,velocity:velocity-5*k,
          direction:up?'up':'down'}
        if(closing&&k===0){
          event.pitchCurve=slideOut
          event.duration=.67
        }
        events.push(event)
      }
    }
  }
  const run=(a,b,c)=>[a,a,a,b,b,b,c,c]
  for(let n=0;n<8;n++){
    play(n,n===3||n===7?'G':'D',n===7?'DudUduD.':'DmdUmuD-')
  }
  for(const start of [10,18]){
    for(const [i,chord] of ['D7no3','D7no3','D7no3','D7no3','Bbmaj7no5','Bbmaj7no5','G','C'].entries()){
      // The third offbeat rings through beat four on the answering
      // bars. Only the calls cut this upstroke short.
      play(start+i,chord,i===7?'D-udDuD-':i%2?'mumd.u-u':start+i===24?'D-.u.u-u':'D-.u.u.u')
    }
  }
  play(26,'Bb','D--uD---');play(27,'Bb','D--uD--u')
  play(28,'D','D--uD---');play(29,'D','D--uD-ud')
  play(30,'G','DudUDuDu');play(31,'A','DudUDuDu')
  play(32,'Bb','DuDuDuDu')
  for(const start of [34,42]){
    for(const [i,chord] of ['D7no3','D7no3','Bbmaj7no3','Bbmaj7no3','D7no3','D7no3','Bbmaj7no3','Cmajor'].entries()){
      play(start+i,chord,i===7?'D-uDuDUd':i%2?'DuDuDudU':'D-uDuDuD')
    }
  }
  for(let n=50;n<58;n+=2){
    play(n,run('D','D','Bb'),'DmdUmudU')
    // First and third answers cut after the muted A. Leave the sustained
    // lead note exposed. The other two answer with a ringing Eb instead.
    if(n===50||n===54)play(n+1,['Bb','C','C','C','A'],'DUdUm...')
    else play(n+1,['Bb','C','C','C','C','Eb','Eb'],'DudUmuD-')
  }
  for(let n=58;n<62;n+=2){
    play(n,run('D','A','Bb'),'D-uD-uD-')
    play(n+1,n===58?run('Bb','C','A'):run('Bb','A','Eb'),'D-uD-uD-')
  }
  // The eighth-note strums repeat the D / A / Bb figure. The answers
  // now change on the second and sixth eighth. Take the last Eb shape
  // on string six so the slide remains playable down to E2.
  play(62,run('D','A','Bb'),'DudUDudU')
  play(63,['Bb','C','C','C','C','E','E','E'],'DudUDudU')
  play(64,run('D','A','Bb'),'DudUDudU')
  play(65,['Bb','A','A','A','A','EbOnSix','EbOnSix','EbOnSix'],'DuDuDuDD')
  return events
}
