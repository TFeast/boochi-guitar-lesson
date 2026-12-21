import {beat,bar} from './lesson.js'
const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x))
const peach='#f64a79',purple='#5636b6',ink='#241f35',paper='#fffaf3'
const margin=130,y=809,dy=38.8
const finger={index:'食',middle:'中',ring:'无',little:'小'}
const sY=s=>y+(s-1)*dy
export function notation(events){
 const groups=[]
 for(const n of events){
  const p=groups.at(-1)
  if(p&&n.t-p.t<.022&&n.stops.every(q=>p.stops.every(k=>k.s!==q.s))){
   p.stops.push(...n.stops);p.together=n.dir;p.end=Math.max(p.end,n.end)
  }else groups.push({...n,stops:n.stops.slice()})
 }
 // Space out the very fastest grace notes. Integrate a local, smoothly
 // varying scale so the cursor still arrives at every measured attack.
 const rate=535,scale=new Float64Array(232001).fill(rate)
 for(let i=1;i<groups.length;i++){
  const a=groups[i-1].t,b=groups[i].t,needed=49/(b-a)
  if(needed<=rate)continue
  for(let j=Math.floor(a*1000)-179;j<=b*1000+179;j++){
   const distance=Math.max(0,a-j/1000,j/1000-b)
   const amount=(1+Math.cos(Math.PI*clamp(distance/.18)))*.5
   scale[j]=Math.max(scale[j],rate+(needed-rate)*amount)
  }
 }
 const X=new Float64Array(scale.length)
 for(let i=1;i<X.length;i++)X[i]=X[i-1]+scale[i-1]*.001
 function position(t){
  if(t<=0)return t*rate
  if(t>=232)return X.at(-1)+(t-232)*rate
  const j=Math.floor(t*1000)
  return X[j]+(t-j/1000)*scale[j]
 }
 const prevWire={},wire=[]
 for(const [i,n] of groups.entries()){
  n.x=position(n.t)
  if(i&&n.x-groups[i-1].x<48.8)throw Error('Crowded tab '+n.t)
  n.stops.sort((a,b)=>a.s-b.s)
  n.fingering=n.stops.map(s=>finger[s.finger]||'空').join('')
  n.excursion=n.glide&&Math.abs(n.glide)>1.6
  for(const stop of n.stops){
   const {s,f,t,end}=stop
   const prev=prevWire[s]
   const curve=n.link&&t===n.t&&prev&&t-prev.t<.85?n.link:null
   if(curve||prev?.oct&&t-prev.t<.35&&prev.f!==f){
    wire.push({x:prev.x,to:n.x,s,fromF:prev.f,f,curve:curve||'/'})
   }
   const endX=position(end)
   if(end-t>.235&&endX-n.x>66&&!n.muted)wire.push({x:n.x+19,to:endX-8,s,t,end})
   prevWire[s]={...stop,x:n.x,oct:n.oct}
  }
 }
 const grid=Array.from({length:178*4},(_,j)=>({x:position(j*beat),k:j%4,n:1+Math.floor(j/4)}))
 const dir=n=>n.slideFrom!=null?'S':n.link==='p'?'P':n.link==='h'?'H':n.link==='/'?n.together?'S↑':'S':n.muted?'×':n.palm?'PM':n.pinch?'PH':n.bend?(Math.abs(n.t-11.956)<.01?'~':'B'):n.excursion?'S':n.dir==='down'?'↓':'↑'
 const visible=(x)=>x>margin-40&&x<1970
 const noteWidth=(f)=>f<10?30:46
 function draw(ui,t,slow=false,range=[0,229],intro=false,cursor=548){
  const {c,box,text,line}=ui
  const offset=cursor-position(t),from=position(range[0]),to=position(range[1])
  box(0,741,1920,339,paper)
  c.save();c.beginPath();c.rect(margin,741,1920-margin,339);c.clip()
  const begin=Math.max(margin,offset+from),end=Math.min(1920,offset+to)
  // Small bar number tabs at the lower edge, full height downbeats.
  for(const p of grid){
   const x=p.x+offset
   if(x>1924)break
   if(!visible(x)||p.x<from-1||p.x>to)continue
   if(p.k===0){
    box(x,792,1.8,229,'#c3bac4')
    box(x,789,10,4,'#aba3af');box(x-8,789,10,4,'#aba3af')
   }else{
    c.setLineDash([4,5]);line(x,792,x,1021,'#e1dbe0',1.75);c.setLineDash([])
   }
  }
  for(let k=1;k<=6;k++)line(margin,sY(k),1920,sY(k),'#786f81',1.65+.17*k)
  for(const w of wire){
   if(w.x>to||w.to<from||offset+w.to<margin||offset+w.x>1920)continue
   const x=w.x+offset,b=w.to+offset,h=sY(w.s)
   if(w.curve){
    if(w.x<from||w.to>to)continue
    const sign=w.f>w.fromF?1:-1
    if(w.curve==='/'){
     line(x+16,h+11*sign,b-16,h-11*sign,purple,3.4)
    }else{
     c.beginPath();c.moveTo(x+9,h-14)
     c.quadraticCurveTo((x+b)*.5,h-32,b-9,h-14)
     c.strokeStyle=purple;c.lineWidth=3.2;c.stroke()
    }
   }else{
    const active=t>=w.t&&t<w.end
    line(Math.max(x,begin),h,Math.min(b,end),h,active?peach:'#b4a5c5',active?5:3.8)
    if(b<end)line(b,h-5,b,h+5,active?peach:'#b4a5c5',2.4)
   }
  }
  // These two quarter rests bound the verse example in the lesson.
  if(t>16.9&&t<25.6)for(const pulse of [64,79]){
   const at=position(pulse*beat),x=at+offset
   if(at<from||at>=to||!visible(x))continue
   const now=t>=pulse*beat&&t<(pulse+1)*beat
   box(x-18,754,36,31,now?'#cb154c':'#ece6f5',6)
   text('休',x,770,22,now?paper:purple,'center',700)
  }
  // Transparent, fixed timing line. Never cover the digits.
  box(cursor-23,743,46,327,'#fe568612')
  line(cursor,787,cursor,1022,'#ed376e',3.5)
  c.fillStyle='#ed376e';c.beginPath();c.moveTo(cursor-12,741);c.lineTo(cursor+12,741);c.lineTo(cursor,754);c.fill()
  const look=slow?.0042:.00835
  for(let i=0;i<groups.length;i++){
   const n=groups[i],x=n.x+offset
   if(x>1970)break
   if(!visible(x)||n.x<from||n.x>=to)continue
   const on=n.t<=t+look,active=on&&t+look<Math.min(n.t+.28,groups[i+1]?.t??Infinity)
   const inkColor=active?'#cb154c':on?'#998f9c':ink
   const sym=dir(n)
   if(sym==='↓'||sym==='↑'){
    const y0=769,s=sym==='↑'?-1:1
    c.lineCap='round';c.lineJoin='round'
    const color=on?inkColor:'#493f58'
    line(x,y0-10*s,x,y0+10*s,color,3.7)
    line(x-7,y0+2*s,x,y0+10*s,color,3.7)
    line(x+7,y0+2*s,x,y0+10*s,color,3.7)
   }else{
    box(x-(sym.length>1?23:17),754,sym.length>1?46:34,31,active?'#db255e':on?'#beb3c1':purple,6)
    text(sym,x,770,sym.length>1?21:24,'#fff','center',800,true)
   }
   for(const stop of n.stops){
    const {f,s}=stop,h=sY(s)
    const struck=t+look>=(intro?n.t:stop.t)&&t+look<(n.tieAt?stop.end:Math.max(stop.t+.025,Math.min(stop.end,n.t+.32)))
    const w=noteWidth(f)
    if(n.slideFrom!=null)line(x-w/2-27,h+10,x-w/2-4,h-8,purple,3.8)
    if(n.tieAt){
     // One continuous string: no attack arrow or second left finger.
     const target=position(n.tieAt)+offset,col=struck?'#cb154c':purple
     c.beginPath();c.moveTo(x+13,h-13)
     c.quadraticCurveTo((x+target)*.5,h-39,target-21,h-13)
     c.strokeStyle=col;c.lineWidth=3.5;c.stroke()
     box(target-22,h-17,44,34,paper,6)
     text('('+f+')',target,h,27,col,'center',700,true)
    }
    box(x-w/2,h-17.8,w,35.6,struck?'#db2258':paper,7)
    text(String(f),x,h+1,30,struck?'#fff':t+look>=stop.t?'#807884':ink,'center',800,true)
   }
   const size=n.fingering.length>1?22:25
   if(active)box(x-(size*n.fingering.length+5)/2,1026,size*n.fingering.length+5,33,paper,5)
   text(n.fingering,x,1043,size,inkColor,'center',700)
  }
  const fade=c.createLinearGradient(1840,0,1920,0);fade.addColorStop(0,'#fffaf300');fade.addColorStop(1,paper)
  box(1840,742,80,335,fade)
  c.restore()
  box(0,741,margin,339,'#f8eee5')
  text('技法',65,769,23,'#695871','center',700)
  text('左指',65,1043,23,'#695871','center',700)
  for(let s=1;s<=6;s++){
   const ys=sY(s)
   text(s,40,ys,22,'#937d88','center',700,true)
   text(' eBGDAE'[s],84,ys,28,ink,'center',800,true)
  }
  box(margin-3,793,4,227,'#524459')
  if(!intro&&t>=15.5&&t<17.69){
   box(644,872,566,70,'#f1e9f7',14)
   text('主音休止   ·   第 17 小节再进入',927,907,29,purple,'center',700)
  }
 }
 return {draw,position,groups}
}
