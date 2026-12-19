import {beat,duration} from './score.js'
import {count,join} from './ano/clock.js'
import bell from './samples/bell.mp3?url'
import bellHard from './samples/bellHard.mp3?url'
import crashL from './samples/crashL.mp3?url'
import crashLLight from './samples/crashLLight.mp3?url'
import crashLSoft from './samples/crashLSoft.mp3?url'
import crashR from './samples/crashR.mp3?url'
import crashRLight from './samples/crashRLight.mp3?url'
import crashRSoft from './samples/crashRSoft.mp3?url'
import floor from './samples/floor.mp3?url'
import floorLight from './samples/floorLight.mp3?url'
import floorSoft from './samples/floorSoft.mp3?url'
import ghost from './samples/ghost.mp3?url'
import hat from './samples/hat.mp3?url'
import hatLight from './samples/hatLight.mp3?url'
import hatSoft from './samples/hatSoft.mp3?url'
import kick from './samples/kick.mp3?url'
import kickLight from './samples/kickLight.mp3?url'
import kickSoft from './samples/kickSoft.mp3?url'
import open from './samples/open.mp3?url'
import openHard from './samples/openHard.mp3?url'
import openLight from './samples/openLight.mp3?url'
import pedal from './samples/pedal.mp3?url'
import pedalHard from './samples/pedalHard.mp3?url'
import pedalLight from './samples/pedalLight.mp3?url'
import ride from './samples/ride.mp3?url'
import rideHard from './samples/rideHard.mp3?url'
import rideLight from './samples/rideLight.mp3?url'
import rim from './samples/rim.mp3?url'
import rimSoft from './samples/rimSoft.mp3?url'
import snare from './samples/snare.mp3?url'
import snareSoft from './samples/snareSoft.mp3?url'
import tom1 from './samples/tom1.mp3?url'
import tom1Light from './samples/tom1Light.mp3?url'
import tom1Soft from './samples/tom1Soft.mp3?url'
import tom2 from './samples/tom2.mp3?url'
import tom2Light from './samples/tom2Light.mp3?url'
import tom2Soft from './samples/tom2Soft.mp3?url'

const strikes={
  bell,bellHard,crashL,crashLLight,crashLSoft,crashR,
  crashRLight,crashRSoft,floor,floorLight,floorSoft,ghost,
  hat,hatLight,hatSoft,kick,kickLight,kickSoft,
  open,openHard,openLight,pedal,pedalHard,pedalLight,
  ride,rideHard,rideLight,rim,rimSoft,snare,
  snareSoft,tom1,tom1Light,tom1Soft,tom2,tom2Light,
  tom2Soft
}
// Damp narrow metallic resonances on the mono close mic before panning.
function bellEQ(y,rate,hz,q,db){
  const a=10**(db/40),w=2*Math.PI*hz/rate,k=Math.sin(w)/(2*q)
  const den=1+k/a,b0=(1+k*a)/den,b1=-2*Math.cos(w)/den,b2=(1-k*a)/den,a2=(1-k/a)/den
  let p=0,r=0
  for(let i=0;i<y.length;i++){
    const x=y[i],v=b0*x+p
    p=b1*(x-v)+r
    r=b2*x-a2*v
    y[i]=v
  }
}

// Coupled head and shell modes of one strike. The short pitch fall is
// fastest at the start, when the membrane tension is greatest.
function mode(y,rate,hz,weight,decay,sweep){
  const fall=Math.exp(-1/(rate*.012)),loss=Math.exp(-1/(rate*decay))
  let phase=0
  for(let i=0;i<y.length&&weight>.00001;i++){
    phase+=2*Math.PI*(hz+sweep)/rate
    y[i]+=weight*Math.sin(phase)
    weight*=loss
    sweep*=fall
  }
}

// A single mic take per velocity layer, from the local Big Rusty kit.
// Concert tuning and head response are applied once at bank construction.
// Every strike, including a ghost hit, still comes from a contact probe.
function prepare(ctx,key,source){
  const rate=source.sampleRate,pcm=source.getChannelData(0)
  const part=key.replace(/(Hard|Soft|Light)$/,'')
  const tune={snare:1.2,tom1:1.63,tom2:1.36,floor:1.34}[part]??1
  const out=ctx.createBuffer(1,Math.ceil(pcm.length/tune),rate)
  const y=out.getChannelData(0)
  const level={kick:1.07,snare:.91,tom1:.9,tom2:.92,floor:.84,open:.72,ride:.46,hat:.34,crashL:.62,crashR:.53}[part]??.68
  for(let i=0;i<y.length;i++){
    const pos=i*tune,j=Math.floor(pos),f=pos-j
    y[i]=level*(pcm[j]*(1-f)+(pcm[j+1]??0)*f)
  }
  const force=key.endsWith('Light')?.52:key.endsWith('Soft')?.85:1
  if(part==='kick'){
    bellEQ(y,rate,55,.5,-9)
    bellEQ(y,rate,3420,1.12,9)
    mode(y,rate,52,.39*force,.069,18)
    mode(y,rate,107,.47*force,.051,32)
    mode(y,rate,141,.12*force,.035,32)
  }else if(part==='snare'){
    bellEQ(y,rate,415,.8,-4.6)
    bellEQ(y,rate,3380,.89,2.3)
    mode(y,rate,173,.5*force,.048,18)
    mode(y,rate,229,.12*force,.032,23)
    mode(y,rate,332,.20*force,.043,22)
  }else if(part==='tom1'){
    mode(y,rate,83,.15*force,.08,8)
    mode(y,rate,162,.39*force,.084,12)
    bellEQ(y,rate,1780,.75,3)
  }else if(part==='open'){
    bellEQ(y,rate,655,5,-14)
    bellEQ(y,rate,2350,4,-9)
    bellEQ(y,rate,5150,1.3,-4)
    bellEQ(y,rate,9130,1.4,4)
  }else if(part==='hat'||part==='ride'||part==='crashL'||part==='crashR'){
    bellEQ(y,rate,580,.57,-8)
  }
  return out
}
export async function drumBank(ctx){
  const bank={}
  await Promise.all(Object.entries(strikes).map(async([key,url])=>{
    const src=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    bank[key]=prepare(ctx,key,src)
  }))
  bank.stroke=({time,part,velocity})=>{
    const second=time>=duration
    const countIn=part==='open'&&(time<8*beat||time>=count&&time<join)
    const tuning=second?({snare:1.115,kick:1.08,tom1:.87,floor:1.055}[part]??1):1
    return {
      pitch:tuning*(1+.007*Math.sin(time*173.91)),
      level:(countIn?2.14:1)*(velocity/127)**.74
    }
  }
  return bank
}
