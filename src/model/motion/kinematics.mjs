import {Quaternion} from 'three'
import {v,clamp} from './math.mjs'
const Q=()=>new Quaternion()
const vec=a=>a.isVector3?a.clone():v(...a)
export const orient=(a,b)=>Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())

// 只在角色自身坐标系中做正运动学。场景层的缩放、旋转和位移不进入求解器。
export function world(b){
  let pos=b.position.clone(),q=b.quaternion.clone()
  for(let p=b.parent;p?.isBone;p=p.parent){
    pos.applyQuaternion(p.quaternion).add(p.position)
    q.premultiply(p.quaternion)
  }
  return {pos,q}
}
export function aim(b,q){
  b.quaternion.copy(b.parent?.isBone?world(b.parent).q.invert().multiply(q):q)
}
export function align(axis,normal,to,up){
  const t=to.clone().normalize(),q=orient(axis,t)
  const n=normal.clone().applyQuaternion(q).projectOnPlane(t).normalize()
  const m=up.clone().projectOnPlane(t).normalize()
  return q.premultiply(Q().setFromAxisAngle(t,Math.atan2(t.dot(n.clone().cross(m)),n.dot(m))))
}

// pole 是从肩或髋出发的弯曲方向。超过可达域时保持骨长并返回残差。
export function solveLimb(rig,kind,id,goal,pole,tipRotation){
  if(!['arm','leg'].includes(kind)||!['L','R'].includes(id))throw RangeError('需要 arm / leg 与 L / R')
  const arm=kind==='arm',n=rig.names
  const [a,b,c]=(arm?['upper_arm','forearm','hand']:['thigh','calf','foot']).map(x=>n[x+id])
  const origin=world(a).pos,target=vec(goal),t=target.clone().sub(origin)
  const l=b.position.length(),r=c.position.length(),u=clamp(t.length(),Math.abs(l-r)+1e-7,l+r-1e-7)
  if(t.lengthSq()<1e-15)t.set(0,-1,0)
  t.normalize()
  const x=(l*l+u*u-r*r)/(2*u),y=Math.sqrt(Math.max(0,l*l-x*x))
  const bend=vec(pole).projectOnPlane(t)
  if(bend.lengthSq()<1e-10)bend.copy(Math.abs(t.x)<.9?v(1,0,0):v(0,0,1)).projectOnPlane(t)
  const upper=t.clone().multiplyScalar(x).addScaledVector(bend.normalize(),y)
  const lower=t.clone().multiplyScalar(u).sub(upper)
  const q1=orient(b.position,upper)
  // 前臂随上臂旋转，再屈肘。最后将手部轴向扭转的一部分分配给前臂。
  const q2=orient(c.position.clone().applyQuaternion(q1),lower).multiply(q1)
  const end=tipRotation??q2
  aim(a,q1);aim(b,q2);aim(c,end)
  aim(n[(arm?'elbow_roll':'knee_fold')+id],q1.clone().slerp(q2,.5))
  if(arm)aim(n['forearm_roll'+id],q2.clone().slerp(end,.49))
  const actual=world(c).pos
  return {target,actual,error:actual.distanceTo(target)}
}
export function fingertip(rig,id,digit='index'){
  const b=rig.names[digit+'_03'+id]
  if(!b?.userData.tip)throw RangeError('指尖名称无效')
  const {pos,q}=world(b)
  return pos.add(v(...b.userData.tip).applyQuaternion(q))
}
