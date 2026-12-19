// Two guitar patches feed the mix: the lead and the rhythm voice. The desk
// itself never ships, so these tables only validate stored values. Slot B is
// independent of A, and storage stays flat and versioned.
export const roles=['lead','rhythm']
export const pans={lead:.88,rhythm:-.89,bass:0}
export const eqHz=[65,125,250,500,1000,2000,4000,8000,16000]
const off={off:'off',on:'on'}
export const choices={
  panMode:{stage:'follow the stage',manual:'fixed'},
  amp:{stage:'stage head',freeman:'vintage lead 100',clean:'clean',brit:'british crunch',modern:'high gain'},
  pedal:{auto:'follow the stage',on:'always on',off:'bypassed'},
  boost:{auto:'follow the stage',on:'always on',off:'off'},
  stomp:{od:'overdrive',sd1:'hard overdrive',dist:'distortion',fuzz:'fuzz'},
  pickup:{stage:'as built',bridge:'bridge / bright',both:'middle / balanced',neck:'neck / warm'},
  cab:{stage:'original cabinet',brit412:'4x12 closed back',open:'1x12 open back',twin:'2x12 combo',stack:'4x12 sealed',direct:'direct / no cab'},
  mic:{dynamic:'dynamic',ribbon:'ribbon',condenser:'condenser'},
  ambience:{room:'room',plate:'plate',hall:'hall'},
  compressor:{basic:'standard',opto:'opto'},
  voice:off,fat:off,c45:off,sat:off,trails:off
}
const knob=(name,value=5)=>[name,0,10,.1,value,'']
const db=(name,low=-12,high=12)=>[name,low,high,.1,0,'dB']
const mix=name=>[name,0,60,1,0,'%']
// Label, minimum, maximum, resolution, initial value, unit.
export const controls={
  gain:knob('gain'),bass:knob('bass'),mid:knob('mid'),treble:knob('treble'),
  presence:knob('presence'),resonance:knob('resonance'),ampMaster:knob('head master',3.7),
  master:db('master',-48,9),pan:['pan',-100,100,1,88,''],
  volume:knob('guitar volume',10),tone:knob('guitar tone',10),
  drive:knob('drive'),color:knob('colour'),level:db('output'),sdLevel:knob('pedal level',5.6),
  gate:['noise gate',-80,-18,1,-80,'dB'],squeeze:knob('squash',0),
  attack:['attack',1,70,1,14,'ms'],release:['release',30,600,5,175,'ms'],
  threshold:['threshold',-60,0,.1,-40,'dB'],ratio:['ratio',1,20,.1,4,':1'],
  makeup:['makeup',-12,24,.1,8,'dB'],compMix:['comp mix',0,100,.1,60.5,'%'],
  rate:['rate',.1,8,.1,1.2,'Hz'],depth:knob('depth'),chorus:mix('chorus'),
  delayTime:['time',40,1000,1,311,'ms'],feedback:['feedback',0,78,1,32,'%'],delay:mix('delay'),
  decay:['decay',.3,5,.1,1.8,'s'],damping:knob('damping'),reverb:['reverb',0,100,.1,0,'%'],
  preDelay:['pre-delay',0,200,1,10,'ms'],verbHP:['verb high pass',20,1200,1,80,'Hz'],verbLP:['verb low pass',1000,16000,10,6000,'Hz'],
  lowCut:['low cut',35,260,1,130,'Hz'],highCut:['high cut',1800,12000,10,4270,'Hz'],
  axis:['off axis',0,90,1,0,'°'],distance:['distance',2,50,1,2,'cm'],
  eqHP:['high pass',0,800,1,0,'Hz'],eqLP:['low pass',0,18000,10,0,'Hz'],eqOutput:db('eq output'),
  pos57:knob('position',4),dist57:knob('distance',0),level57:db('level',-48,6),
  pos160:knob('position',4),dist160:knob('distance',0),level160:db('level',-48,6),
  a4:['reference A4',415,466,.1,440,'Hz']
}
for(const hz of eqHz)controls['eq'+hz]=db((hz>=1000?hz/1000+'k':hz)+' Hz')
for(let i=1;i<=6;i++){
  controls['semi'+i]=[i+' string semitones',-12,12,1,0,'']
  controls['cent'+i]=[i+' string cents',-50,50,1,0,'¢']
}
export function normal(key,raw,role){
  if(Object.hasOwn(choices,key)){
    const list=choices[key]
    return typeof raw==='string'&&Object.hasOwn(list,raw)?raw:Object.keys(list)[0]
  }
  const [,min,max,step,initial]=controls[key]
  if(!Number.isFinite(raw)){
    if(role==='rhythm'&&key==='pan')return -89
    if(role==='rhythm'&&key==='lowCut')return 108
    return initial
  }
  return Math.round(Math.min(max,Math.max(min,Math.round(raw/step)*step))*10)/10
}
const keys=Object.keys({...choices,...controls})
export function patch(role,data={}){
  const p=Object.fromEntries(keys.map(k=>[k,normal(k,data?.[k],role)]))
  if(!data?.panMode&&p.pan!==pans[role]*100)p.panMode='manual'
  return p
}
export const detune=(p,string)=>p?(p.a4/440)*2**(((p['semi'+string]??0)+(p['cent'+string]??0)/100)/12):1
// The lead voice of the performance: opto compression into a hard-overdrive
// stage, a vintage lead head, and the closed 4x12 with its room tail.
export const blueLead={
  compressor:'opto',threshold:-40,ratio:4,attack:15,release:400,makeup:8,compMix:60.5,
  pedal:'auto',stomp:'sd1',drive:3.8,color:7.5,sdLevel:5.6,boost:'auto',
  amp:'freeman',gain:3.6,bass:2,mid:8,treble:8.2,presence:6.8,ampMaster:3.7,
  voice:'off',fat:'off',c45:'off',sat:'off',
  cab:'brit412',pos57:4,dist57:0,level57:0,pos160:4,dist160:0,level160:0,
  eq4000:-1.6,eq8000:-1.5,eqHP:0,eqLP:0,eqOutput:0,
  ambience:'room',reverb:13.9,decay:1,preDelay:10,verbHP:80,verbLP:6000,trails:'on'
}
export const storageKey=role=>'boochi-lesson:guitar:v1:'+role
export function readChannel(role){
  let data
  try{data=JSON.parse(localStorage.getItem(storageKey(role)))}catch{}
  const channel={slot:data?.slot==='B'?'B':'A',A:patch(role,data?.A),B:patch(role,data?.B)}
  if(role==='lead'&&!data)channel.A=patch(role,blueLead)
  return channel
}
export const selected=ch=>ch[ch.slot]
export function readTones(){
  return Object.fromEntries(roles.map(role=>[role,selected(readChannel(role))]))
}
