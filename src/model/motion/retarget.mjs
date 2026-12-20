// 每个演出先在自己的标定骨架上求出整帧，再向穿戴者传递各段方向。
// 关节与衣片在演员坐标系中，指板接触点在乐器坐标系中。
import {Quaternion,MathUtils} from 'three'
import {v,clamp,digits} from './math.mjs'
import {world,aim,align,orient,solveLimb,fingertip} from './kinematics.mjs'
import {limb,sleeve} from './arm-roll.mjs'

const names=['Index','Middle','Ring','Little','Thumb']
const axis=(a,b)=>b.clone().sub(a).normalize()
const dist=(a,b)=>b.clone().sub(a)
export function bandArm(b,id,root,frame){
 const map=p=>{
   if(root)p.add(root.position)
   return frame?frame.toBody(p):p
 }
 const pt=name=>map(world(b[name+id].bone).pos)
 const fingers=names.map(name=>{
   const end=b[name+'03'+id]
   const {q,pos}=world(end.bone)
   return [pt(name+'01'),pt(name+'02'),pt(name+'03'),map(v(0,end.length,0).applyQuaternion(q).add(pos))]
 })
 return {shoulder:pt('UpperArm'),elbow:pt('Forearm'),wrist:pt('Hand'),fingers}
}
function stance(rig,d,feet){
 const n=rig.names
 let lower=0
 for(const {id,goal} of feet){
   const rel=dist(world(n['thigh'+id]).pos,goal)
   const span=n['calf'+id].position.length()+n['foot'+id].position.length()-.0001
   lower=Math.min(lower,rel.y+Math.sqrt(Math.max(0,span**2-rel.x**2-rel.z**2)))
 }
 n.pelvis.position.y+=lower
 for(const {id,goal,q} of feet)solveLimb(rig,'leg',id,goal,v(id==='L'?.27:-.27,0,1),q)
}
const body={Hips:'pelvis',Spine:'spine_01',Chest:'spine_02',UpperChest:'chest',Neck:'neck',Head:'head',ClavicleL:'clavicleL',ClavicleR:'clavicleR'}
export function leadBody(rig,d,b,f){
 const n=rig.names,k=d.chibi?.41:d.k
 for(const [joint,key] of Object.entries(body)){
   const j=b[joint]
   aim(n[key],j.q.clone().multiply(j.inverse))
 }
 n.pelvis.position.addScaledVector(dist(b.Hips.head,b.Hips.p),k)
 const feet=f.pedal.targets.map(({id,goal})=>{
   const ref=b['Foot'+id],dst=rig.points['foot'+id]
   const target=dst.clone().addScaledVector(dist(ref.head,goal),k)
   return {id,goal:target,q:ref.q.clone().multiply(ref.inverse)}
 })
 stance(rig,d,feet)
}
// 三节指骨须朝琴面外侧屈曲。只靠末端迭代时，短掌在近把位
// 有两组都能到达的解，其中一组会让远端指节反折到指板里。
// 在同一弯曲面内协同弯曲两个指间关节，保留原来的接触点和各节骨长。
function pressArc(p,links,source,goal,fit,weight){
 const [a,b,c]=links,start=p[0],d=goal.distanceTo(start)
 const span=axis(start,goal)
 const lift=v(0,0,1).applyQuaternion(fit.rotation).projectOnPlane(span)
 const curve=dist(source[0],source[1]).add(dist(source[3],source[2])).projectOnPlane(span)
 lift.addScaledVector(curve,.26/Math.max(.008,curve.length()))
 let bend=.67
 if(weight<1){
   // 松弦时连同屈角比例和弯曲面一起过渡，避免按压力过零时末节跳动。
   const ray=axis(start,p[3]),first=axis(start,p[1]),middle=axis(p[1],p[2])
   const flex=first.angleTo(middle)
   if(flex>1e-5){
     bend=MathUtils.lerp(middle.angleTo(axis(p[2],p[3]))/flex,bend,weight)
     const hover=first.projectOnPlane(ray).normalize().applyQuaternion(orient(ray,span))
     lift.normalize().lerp(hover,1-weight)
   }
 }
 if(lift.lengthSq()<1e-6||d<1e-5)return false
 lift.normalize()
 const {cos,sin}=Math
 function distance(t){
   return a*a+b*b+c*c+2*(a*b*cos(t)+b*c*cos(t*bend)+a*c*cos(t*(1+bend)))
 }
 let low=0,high=2.09
 if(distance(high)>d*d)return false
 for(let n=0;n<19;n++){
   const mid=(low+high)/2
   if(distance(mid)<d*d)high=mid
   else low=mid
 }
 const t=(low+high)/2,k=t*(1+bend)
 const angle=Math.atan2(b*sin(t)+c*sin(k),a+b*cos(t)+c*cos(k))
 p[1].copy(start).addScaledVector(span,a*cos(angle)).addScaledVector(lift,a*sin(angle))
 p[2].copy(goal).addScaledVector(span,-c*cos(angle-k)).addScaledVector(lift,-c*sin(angle-k))
 p[3].copy(goal)
 return true
}

// 复用舞台指节折角。仅当指长或指根间距与标定手不同，才迭代修正到接触点。
function digit(rig,id,index,source,goal,tuck,wide,fit,pressure){
 const digit=digits[index]
 const bones=[1,2,3].map(j=>rig.names[digit+'_0'+j+id])
 const links=[bones[1].position,bones[2].position,v(...bones[2].userData.tip)]
 const lengths=links.map(u=>u.length())
 const start=world(bones[0]).pos
 const p=[start.clone()]
 for(let j=0;j<3;j++){
   const direction=axis(source[j],source[j+1])
   // 参考手型的指蹼较短，连续掌面有更长的虎口和掌指过渡带。
   // 握片的三根闲指保留原弯曲面，放松第一节，给指蹼留出折叠空间。
   if(tuck&&index>0&&index<4){
     const base=world(bones[0].parent).q
     const rest=links[j].clone().applyQuaternion(base).normalize()
     if(wide)direction.copy(rest).lerp(axis(source[0],source[1]),.5+.13*j).normalize()
     else direction.lerp(rest,j===0?.33:.008).normalize()
   }
   p.push(p[j].clone().addScaledVector(direction,lengths[j]))
 }
 if(goal){
   const total=lengths[0]+lengths[1]+lengths[2]
   // 臂长匹配不代表指长相同。主音手的小指中节更长，末端迭代会
   // 把多出的长度折向琴桥，再把指尖反折回来。两处指节共用弯曲面。
   const leadPinky=fit?.native&&fit.pick&&id==='L'&&digit==='pinky'
   const arc=leadPinky||(fit&&!fit.native&&id==='L'&&index<4)
   // 只在悬空到落弦之间混合。进入按实区间后完全锁定原谱的指尖。
   const weight=leadPinky?MathUtils.smoothstep(pressure,0,.75):1
   if(weight<1)goal=p[3].clone().lerp(goal,weight)
   if(start.distanceTo(goal)>=total){
     const dir=axis(start,goal)
     for(let j=0;j<3;j++)p[j+1].copy(p[j]).addScaledVector(dir,lengths[j])
   }else if(!(arc&&pressArc(p,lengths,source,goal,fit,weight))){
     for(let r=0;r<10&&p[3].distanceToSquared(goal)>1e-14;r++){
       p[3].copy(goal)
       for(let j=2;j>=0;j--)p[j].sub(p[j+1]).setLength(lengths[j]).add(p[j+1])
       p[0].copy(start)
       for(let j=0;j<3;j++)p[j+1].sub(p[j]).setLength(lengths[j]).add(p[j])
     }
     // 指节接近伸直时迭代收敛很慢。保留求得的弯曲面，解析闭合末两节。
     if(p[3].distanceToSquared(goal)>1e-14){
       const [a,b,c]=lengths,d=goal.distanceTo(start)
       const r=clamp(p[1].distanceTo(goal),Math.abs(b-c)+1e-9,b+c)
       if(d>1e-8&&Math.abs(p[1].distanceTo(goal)-r)>1e-10){
         const dir=axis(start,goal),x=clamp((a*a+d*d-r*r)/(2*d),-a,a)
         const off=dist(start,p[1]).projectOnPlane(dir).normalize()
         p[1].copy(start).addScaledVector(dir,x).addScaledVector(off,Math.sqrt(Math.max(0,a*a-x*x)))
       }
       const span=p[1].distanceTo(goal),dir=axis(p[1],goal)
       const x=clamp((b*b+span*span-c*c)/(2*span),-b,b)
       const off=dist(p[1],p[2]).projectOnPlane(dir).normalize()
       p[2].copy(p[1]).addScaledVector(dir,x).addScaledVector(off,Math.sqrt(Math.max(0,b*b-x*x)))
       p[3].copy(goal)
     }
   }
 }
 for(let j=0;j<3;j++){
   const parent=world(bones[j].parent).q
   const q=orient(links[j].clone().applyQuaternion(parent),dist(p[j],p[j+1]))
   aim(bones[j],q.multiply(parent))
 }
 if(!goal)return
 const actual=fingertip(rig,id,digit)
 return {side:id,digit,actual,target:goal,error:actual.distanceTo(goal)}
}
export function arm(rig,id,src,goal,pressed,fit){
 const n=rig.names,upper=n['upper_arm'+id],fore=n['forearm'+id],hand=n['hand'+id]
 const pole=dist(src.shoulder,src.elbow)
 if(fit?.wide&&id==='L')pole.normalize().lerp(v(0,0,-1).applyQuaternion(fit.rotation),.52)
 const root=i=>n[digits[i]+'_01'+id].position
 const q=align(root(1),dist(root(3),root(0)),dist(src.wrist,src.fingers[1][0]),dist(src.fingers[3][0],src.fingers[0][0]))
 const goals=src.fingers.map((f,j)=>pressed[j]?f[3].clone():null)
 const tuck=id==='R'&&fit?.pick
 if(tuck){
   const pad=axis(goals[0],goals[4])
   const extra=fit.wide?.011:.0012
   goals[0].addScaledVector(pad,-extra)
   goals[4].addScaledVector(pad,extra)
 }
 // 肘腕优先。指长不同时，利用手掌绕腕部的小角度转动补偿指端，
 // 只有借用另一副骨架的按弦手才允许随接触指再靠近琴颈。
 const reaches=goals.map((p,j)=>{
   if(!p)return 0
   const digit=digits[j]
   return n[digit+'_02'+id].position.length()+n[digit+'_03'+id].position.length()+v(...n[digit+'_03'+id].userData.tip).length()
 })
 const home=q.clone(),canMove=!fit?.native&&id==='L'
 const shoulder=world(upper).pos,span=fore.position.length()+hand.position.length()-.00035
 for(let it=0;it<13;it++){
   let solved=true
   for(const [j,p] of goals.entries()){
     if(!p)continue
     const base=root(j).clone().applyQuaternion(q),to=dist(goal,p)
     const distance=base.distanceTo(to),miss=distance-reaches[j]
     if(miss<1e-7)continue
     solved=false
     const toward=orient(base,to).multiply(q)
     const axisAngle=base.angleTo(to)
     const cos=clamp((base.lengthSq()+to.lengthSq()-reaches[j]**2)/(2*base.length()*to.length()),-1,1)
     const amount=Math.max(0,axisAngle-Math.acos(cos))
     q.rotateTowards(toward,amount*(canMove?.43:1))
     const limit=id==='L'?.23:.17
     const diff=home.angleTo(q)
     if(diff>limit)q.slerp(home,1-limit/diff)
     if(canMove){
       // 厚掌在预备或松弦时也要够到目标，不能等到按压力升高才追腕点。
       const weight=j===4?.46:Math.max(fit?.wide?.45:0,Math.sqrt(pressed[j]))
       goal.addScaledVector(dist(base,to),weight*miss/distance)
       if(goal.distanceTo(shoulder)>span)goal.sub(shoulder).setLength(span).add(shoulder)
     }
   }
   if(solved)break
 }
 let lower=limb(upper,fore,hand,goal,pole,0,fit?.wide?.15:src.roll??.77)
 // 通用解会给伸直的手臂留 0.25 mm 的余量。原标定骨长相同时，连
 // 近乎伸直的远把位也要落在原始肘腕上，保留求得的轴向扭转。
 if(fit?.native&&world(fore).pos.distanceToSquared(src.elbow)>1e-16){
   const q1=world(upper).q
   aim(upper,q1.premultiply(orient(fore.position.clone().applyQuaternion(q1),pole)))
   lower.premultiply(orient(hand.position.clone().applyQuaternion(lower),dist(src.elbow,src.wrist)))
   aim(fore,lower)
 }
 hand.quaternion.copy(lower.invert().multiply(q))
 sleeve(upper,fore,hand,id==='L'?1:-1,1,n['elbow_roll'+id],n['forearm_roll'+id],false)
 // 仅移动辅助肘环，支点、腕骨和琴保持原位。屈肘时把内弯处的
 // 皮肤沿两段骨轴的角平分线向里补出，对应舞台演出的肘窝修正。
 const bend=n['elbow_roll'+id]
 const pivot=world(fore),before=axis(shoulder,pivot.pos),after=axis(pivot.pos,world(hand).pos)
 const fold=1-Math.sqrt(Math.max(0,(1+before.dot(after))*.5))
 const inside=after.sub(before).normalize().applyQuaternion(world(upper).q.invert())
 bend.position.addScaledVector(inside,(fit?.wide?.018:.026)*fold)
 const contacts=[]
 for(const [j,chain] of src.fingers.entries()){
   const hit=digit(rig,id,j,chain,goals[j],tuck,fit?.wide,fit,pressed[j])
   if(goals[j])contacts.push({...hit,amount:pressed[j]})
 }
 return contacts
}

export function hang(rig,d,arms,origin,rotation,pick){
 const {names:n}=rig,{R,L}=arms
 const base=id=>world(n['upper_arm'+id]).pos
 const a=n.forearmR.position.length(),b=n.handR.position.length()
 const upper=axis(R.shoulder,R.elbow)
 const thick=clamp(((d.armWidth??1)-1)/.12,0,1)
 const elbow=base('R').addScaledVector(upper,a)
 const span=R.wrist.distanceTo(R.elbow)
 const native=Math.abs(b-span)<1e-7&&Math.abs(a-R.shoulder.distanceTo(R.elbow))<1e-7&&
   base('L').distanceTo(L.shoulder)<1e-6&&base('R').distanceTo(R.shoulder)<1e-6
 const size=1+thick*(d.hand.size*d.k/1.018-1)
 const scale=native?1:clamp((b+.082*size)/(span+.082),.83,1.4)
 const shift=v()
 if(thick&&pick)shift.set(0,0,-.006*thick).applyQuaternion(rotation)
 const offset=p=>dist(R.elbow,p).multiplyScalar(scale).add(shift)
 const left=base('L').addScaledVector(axis(L.shoulder,L.elbow),n.forearmL.position.length())
   .addScaledVector(axis(L.elbow,L.wrist),n.handL.position.length())
 // 以原曲的右肘支点挂琴。肩宽与臂长不同时，先让琴颈向原左腕方向
 // 转动，再由左臂吸收剩余距离。拨弦手和弦共用整块旋转，不另造肘点。
 const turn=new Quaternion()
 // 厚掌的腕根离弦更远。仅移动握颈腕点，指端仍保留在琴上的原目标。
 const fret=offset(L.wrist)
 if(pick&&!native){
   // 横向滑把时原型的虎口沿琴颈转动。短一些的掌骨若直取原点，
   // 在琴枕附近会让掌心陷进琴颈，在高把位会让掌指关节低于弦面。
   const neck=dist(origin,L.wrist).applyQuaternion(rotation.clone().invert())
   const side=Math.max(0,.051-neck.x)
   const short=1-MathUtils.smoothstep(d.k*d.hand.size,.86,1.05)
   const roll=MathUtils.smoothstep(neck.x,.05,.081)*MathUtils.smoothstep(neck.y,.431,.49)
   const shift=v(side,0,.028*short*roll)
   fret.add(shift.applyQuaternion(rotation).multiplyScalar(scale))
 }
 if(!native){
   const delta=orient(fret,dist(elbow,left))
   turn.rotateTowards(delta,.19)
   // 远把位要在左臂尚未伸直前回收琴颈。围绕右肘旋转至左肩可达球，
   // 这样换把过程中拨弦支点和琴上的接触位置都不会沿琴面滑动。
   const toShoulder=dist(elbow,base('L'))
   const toWrist=fret.clone().applyQuaternion(turn)
   const reach=n.forearmL.position.length()+n.handL.position.length()-.008
   if(toWrist.distanceTo(toShoulder)>reach){
     const cos=clamp((toWrist.lengthSq()+toShoulder.lengthSq()-reach**2)/(2*toWrist.length()*toShoulder.length()),-1,1)
     const amount=toWrist.angleTo(toShoulder)-Math.acos(cos)
     turn.premultiply(new Quaternion().rotateTowards(orient(toWrist,toShoulder),Math.max(0,amount)))
   }
 }
 const point=p=>offset(p).applyQuaternion(turn).add(elbow)
 const wrist=elbow.clone().addScaledVector(axis(R.elbow,R.wrist).applyQuaternion(turn),b)
 const gearQ=turn.clone().multiply(rotation)
 // 手型向量也在琴的局部空间里旋转，世界坐标只变换一次。
 const hand=src=>({...src,wrist:point(src.wrist),fingers:src.fingers.map(chain=>chain.map(point))})
 return {scale,fretWrist:fret.applyQuaternion(turn).add(elbow),origin:point(origin),rotation:gearQ,wrist,native,pick,wide:false,

   arms:{R:{...hand(R),shoulder:base('R'),elbow},L:hand(L)}}
}
