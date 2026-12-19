import { fingerLead } from './lead/fingering.js'
import { leadPhrases } from './lead/phrases.js'
import { toneCues } from './lead/tones.js'

// Rehearsal arrangement. Absolute sixteenth-note positions are shared by the
// renderer, the audio scheduler, the MIDI writer and future band members.
// The first two measures are a count-in. The release is kept on the clock.
export const bpm=193,beat=60/bpm,step=beat/4,duration=229
export const bassFingers=['index','middle','ring','pinky']
export const parts={drums:'drums',bass:'bass',rhythm:'rhythm guitar',lead:'lead guitar',voice:'vocal cue'}
export const kitNotes={kick:36,snare:38,hat:42,pedal:44,open:46,floor:41,tom2:47,tom1:50,crashL:49,crashR:57,ride:51}
export const sectionList=[
  [1,'count','count-in'],[3,'riff','intro'],[13,'verse','verse I'],[29,'lift','pre-chorus I'],
  [46,'hook','chorus I'],[64,'riff','interlude'],[73,'verse','verse II'],[89,'lift','pre-chorus II'],
  [106,'hook','chorus II'],[124,'solo','guitar solo'],[132,'bridge','bridge'],
  [150,'hook','raised chorus'],[168,'out','outro'],[176,'end','ending']
].map(([bar,kind,name],i,a)=>({bar,kind,name,start:(bar-1)*16*step,end:a[i+1]?(a[i+1][0]-1)*16*step:duration}))

// First event strictly after the clock. This is also used when scrubbing
// backwards. State never depends on the direction or rate of playback.
export function nextIndex(track,t){
  let l=0,r=track.length
  while(l<r){
    const m=(l+r)>>>1
    if(track[m].time<=t)l=m+1
    else r=m
  }
  return l
}
export function sectionAt(t){
  return sectionList.findLast(s=>s.start<=t)??sectionList[0]
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}

function percussion(add,bar,kind,i){
  const hit=(part,limb,slot,velocity)=>add('drums',slot,1,kitNotes[part],velocity,{part,limb})
  const kick=(...slots)=>slots.forEach(n=>hit('kick','RF',n,n%4?98:118))
  const foot=n=>hit('pedal','LF',n,77)
  if([45,72,105,148,149].includes(bar)){
    if(bar===72){hit('crashL','L',0,110);kick(0)}
    if(bar===149){hit('snare','R',12,82);hit('snare','L',14,105)}
    return
  }
  if(kind==='end'){
    if(bar===176){
      hit('crashL','L',0,126);hit('crashR','R',0,119);kick(0,6,10)
      hit('snare','L',6,112);hit('floor','R',10,119)
    }else if(bar===177){
      kick(0,4,6);hit('crashR','R',0,117);hit('snare','L',4,116)
      hit('crashL','L',6,127);hit('crashR','R',6,125)
    }
    return
  }
  const second=bar>=73,final=bar>=150
  const riff=['riff','solo','out'].includes(kind),verse=kind==='verse',hook=kind==='hook'
  // Pull the kit back under the exposed guitar, then re-enter on the toms.
  if(kind==='lift'&&!second&&i<7){
    if(i%2)foot(12)
    return
  }
  const half=kind==='bridge'&&i<8||kind==='lift'&&i<8
  const fill=[12,28,36,44,63,71,88,96,104,123,131,139,147,167,175].includes(bar)
  const shortFill=!fill&&(i%8===7||[10,53,61,113,121,157,165].includes(bar))
  const cut=fill?(bar%2?8:4):shortFill?12:16
  const pattern=riff?[[0,3,6,10],[0,6,8,14],[0,3,6,10,14],[0,6,8,11]]
    :hook?[[0,6,8,10],[0,3,8,14],[0,6,10,14],[0,2,8,10]]
    :verse?[[0,6,8],[0,3,10],[0,6,8,11],[0,8,10,14]]
    :half?[[0,6,12],[0,3,12],[0,6,10],[0,4,14]]
    :[[0,6,10],[0,6,8,14],[0,2,6,10],[0,8,10,14]]
  kick(...pattern[i%4].filter(n=>n<cut))
  // Open-handed on the left, swap the backbeat to the left hand for ride.
  const ride=(hook&&i<8||kind==='solo'||(kind==='bridge'&&i>=8))&&!half
  const drive=ride?'R':'L',back=ride?'L':'R'
  const crash=i%4===0&&!half||[37,97,140,150].includes(bar)
  const spacing=half||ride&&!final||riff&&!final||verse&&!second&&i<8?4:2
  for(let n=0;n<cut;n+=spacing){
    const cym=n===0&&crash?'crash'+drive:ride?'ride':half&&i>3?'floor'
      :(n===14&&i%2===1||n===12&&spacing===4&&i%2===1||hook&&n%4===0||riff&&n===8)?'open':'hat'
    const hand=cym==='floor'?'R':drive
    hit(cym,hand,n,cym.startsWith('crash')?122:cym==='floor'?87+2*n:n%4?68:ride?98:verse?86:99)
    if(cym==='open'&&n+2<cut)foot(n+1.6)
  }
  if(ride)for(let n=0;n<cut;n+=4)foot(n)
  if(half){
    if(cut>8)hit('snare',i>3?'L':back,8,113)
  }else{
    for(const n of [4,12])if(n<cut)hit('snare',back,n,verse?109:121)
    if(verse&&i%4===2)hit('snare',back,9,47)
  }
  if(cut===16)return
  // Alternate single strokes from the rack to the floor. Leave one
  // sixteenth free before a crash on the same hand at the next downbeat.
  const rolls=[
    ['snare','snare','snare','snare','tom1','tom2','tom1','tom2','snare','floor','snare',null],
    ['snare','snare','tom1','tom2','tom1','tom2','snare',null],
    ['snare','snare','tom1',null],
    ['tom1','tom2','snare',null]
  ]
  const line=rolls[cut===4?0:cut===8?1:2+(bar%2)]
  line.forEach((p,j)=>{
    if(p)hit(p,j%2?'R':'L',j+cut,85+j*2+(j%4===0?18:0))
  })
  kick(cut,14)
}

// Each chord has a root in bass register. Local passing chords and
// anticipations belong to this instrumental rehearsal version.
function harmony(bar,kind,i){
  if(kind==='count'||[45,72,105,148,149].includes(bar))return []
  if(kind==='verse')return [[0,[26,26,26,26,30,30,30,28][i%8]]]
  if(kind==='lift')return [[0,[26,25,30,33,26,25,30,30,26,28,30,33,26,26,28,25][i]]]
  if(kind==='hook'){
    if(i===7)return [[0,28],[8,33]]
    if(i===10)return [[0,25],[6,29],[10,30]]
    return [[0,[26,28,30,33,26,25,30,28,26,28,25,30,26,28,30,30,26,28][i]]]
  }
  if(kind==='bridge')return [[0,[26,28,25,30,26,28,33,31,26,28,25,30,26,26,28,28][i]]]
  if(kind==='end')return i===0?[[0,30]]:i===1?[[0,30],[4,28],[6,26]]:[]
  if(bar>=9&&bar<=12)return [[0,[26,28,30,30][bar-9]]]
  if(bar===130||bar===131)return [[0,bar===130?26:28]]
  return i%2?[[0,33],[8,28]]:[[0,30],[3,28],[6,33]]
}

const openStrings={bass:[28,33,38,43],rhythm:[40,45,50,55,59,64]}
function stringNote(role,note,preferred){
  const strings=openStrings[role]
  let bestCost=Infinity,best
  strings.forEach((open,i)=>{
    const fret=note-open,dist=Math.abs(preferred-fret)
    if(fret>=0&&fret<=22&&dist<bestCost){bestCost=dist;best={string:strings.length-i,fret}}
  })
  return best
}

function band(add,bar,kind,i,rng){
  const trans=bar>=150?1:0
  const chords=harmony(bar,kind,i)
  if(!chords.length)return
  const hook=kind==='hook',verse=kind==='verse',out=kind==='end'
  const spare=kind==='lift'&&bar<36
  const riff=kind==='riff'||kind==='solo'||kind==='out'
  const loud=hook||riff||out
  const rootAt=n=>chords.findLast(([slot])=>slot<=n)[1]
  const stopping=[44,71,104,147,176].includes(bar)
  const strums=spare?[0,6,10]:out?(bar===176?[0,6,10]:[0,4,6])
    :riff?(i%2?[0,4,6,8,12,14]:[0,3,6,10,12,14])
    :verse?(i<8&&bar<73?[0,6,10,14]:[0,2,4,6,8,12,14])
    :i%4===3?[0,3,6,8,10,12,14]:[0,2,4,6,8,10,12,14]
  const notes=[...new Set([...strums,...chords.map(c=>c[0])])].sort((a,b)=>a-b)
  const finish=out&&bar===177
  notes.forEach((n,j)=>{
    const root=rootAt(n),end=notes[j+1]??(finish?76:16)
    const damp=!out&&!spare&&((verse||kind==='lift')&&n%8!==0||riff&&n>=10||hook&&n%8===2)
    const strength=(n%4===0?102:n%4===2?78:97)+(loud?10:-7)
    const direction=n%4===0||n===3?'down':'up'
    // Fifth voicings, on adjacent strings, with a short pick rake.
    const low=root+12+trans+(root<28?12:0)
    const string=low>=45?5:6
    const tones=spare?[0,7,root===30?15:16]:damp?[0,7]:[0,7,12]
    tones.forEach((interval,k)=>{
      const lag=(direction==='down'?k:tones.length-1-k)*.050
      const midi=low+interval,s=string-k
      add('rhythm',n+lag,(end-n)*(damp?.54:.96)-lag,midi,strength-k*7,
        {string:s,fret:midi-openStrings.rhythm[6-s],direction,muted:damp})
    })
  })
  if(!spare){
    const bassSlots=out?notes:riff&&i%2===0?[0,3,6,8,10,12,14]:[0,2,4,6,8,10,12,14]
    bassSlots.forEach((n,j)=>{
      const root=rootAt(n),end=bassSlots[j+1]??(finish?70:16)
      const fill=!out&&n>=10&&i%4===3
      const interval=fill?[7,12,7][(n-10)/2]:!out&&n===6&&i%2?7:0
      const midi=root+trans+interval+(root<28?12:0)
      add('bass',n,(end-n)*(stopping?.75:.97),midi,n%4?92:115,
          {...stringNote('bass',midi,5),finger:bassFingers[j%4]})
    })
  }
  // Preserve the seeded dynamics of the other musicians when replacing
  // the old generated lead cells with the independently transcribed part.
  const draws=out?notes.length:kind==='solo'?10:riff?7:hook?(i%4===3?7:4):
    verse?(i%2?4:3):kind==='bridge'?5:6
  for(let j=0;j<draws;j++)rng()
  if(!riff&&!out){
    for(const [start,length] of i%4===3?[[0,10]]:i%2?[[0,6],[7,7]]:[[0,15]]){
      add('voice',start,length,60,0,{cue:'phrase',energy:hook?.89:verse?.56:.73})
    }
  }
}
export function arrange(){
  const rng=random(193)
  const tracks=Object.fromEntries(Object.keys(parts).map(p=>[p,[]]))
  // Bar 1 is the visual preparation. Bar 2 matches the four recorded
  // open hats, one per beat. The entire band enters on bar 3.
  const countIn=[78,86,80,108].map((velocity,i)=>({
    role:'drums',bar:2,time:(i+4)*beat,duration:step,
    midi:kitNotes.open,velocity,part:'open',limb:'L'
  }))
  tracks.drums.push(...countIn)
  // Preserve the velocity sequence of the band after the old eight cues.
  for(let i=0;i<8;i++)rng()
  for(let bar=3;bar<=177;bar++){
    const first=(bar-1)*16
    const section=sectionAt((first+.01)*step)
    const add=(role,n,len,midi,v,extra)=>{
      const time=(first+n)*step
      const velocity=v===0?0:clamp(Math.round(v+8*rng()-4),1,127)
      tracks[role].push({role,bar,time,duration:Math.max(.016,len*step),midi,velocity,...extra})
    }
    percussion(add,bar,section.kind,bar-section.bar)
    band(add,bar,section.kind,bar-section.bar,rng)
  }
  tracks.lead=leadPhrases(step)
  const all=Object.values(tracks).flat().sort((a,b)=>a.time-b.time)
  for(const list of Object.values(tracks))list.sort((a,b)=>a.time-b.time)
  fingerLead(tracks.lead)
  const by=key=>tracks.drums.reduce((a,k)=>{(a[k[key]]??=[]).push(k);return a},{})
  const limbs=by('limb'),hits=by('part')
  const score={bpm,duration,sections:sectionList,pedals:toneCues(step),tracks}
  return {score,all,limbs,hits,countIn}
}
