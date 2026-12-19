import { Quaternion } from 'three'
import { v as V, clamp } from './math.mjs'
import { world } from './kinematics.mjs'
const q=()=>new Quaternion()
const unit=(a,b)=>q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())
export function limb(upper,lower,end,target,pole,soft=0,armRoll=.77){
  const base=world(upper),start=base.pos
  const a=lower.position.length(),b=end.position.length()
  const delta=target.clone().sub(start)
  // Ease into full extension during the lift. The closed-form elbow
  // angle would otherwise change very rapidly beside the reach limit.
  const limit=a+b-.00025,length=delta.length()
  const d=soft>1e-5&&length>limit-soft
    ?limit-soft*Math.exp((limit-length)/soft-1)
    :clamp(length,Math.abs(a-b)+.005,limit)
  const forward=delta.normalize()
  const bend=pole.clone().addScaledVector(forward,-pole.dot(forward)).normalize()
  const along=(d*d+a*a-b*b)/(2*d)
  const first=forward.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)))
  const second=forward.multiplyScalar(d).sub(first)
  // Read the parent directly. Cancelling the previous frame's orientation
  // with a quaternion conjugate would compound tiny norm errors every frame.
  const parent=world(upper.parent).q
  const u=unit(lower.position,first)
  if(upper.name.startsWith('upper_arm')){
    const s=upper.name.endsWith('L')?1:-1
    const ax=first.clone().normalize()
    const out=V(-s*lower.position.y,s*lower.position.x,0).normalize().applyQuaternion(u)
    const hinge=ax.clone().cross(second).multiplyScalar(-s/b)
    const turn=ax.dot(out.cross(hinge))
    u.premultiply(q().setFromAxisAngle(ax,armRoll*turn))
  }
  upper.quaternion.copy(parent.invert().multiply(u)).normalize()
  // Carry the upper arm's transverse frame around the elbow. Deriving
  // each half from the bind pose independently twists the forearm when
  // the hand comes back towards the collar.
  const fore=upper.name.startsWith('upper_arm')
    ?unit(end.position.clone().applyQuaternion(u),second).multiply(u)
    :unit(end.position,second)
  lower.quaternion.copy(u.invert().multiply(fore)).normalize()
  return fore
}

// Split axial roll over helper bones without changing either hand target.
export function sleeve(upper,lower,hand,s,amount,mid,roll){
  const along=hand.position.clone().normalize(), twist=hand.quaternion
  const projected=twist.x*along.x+twist.y*along.y+twist.z*along.z
  const angle=2*Math.atan2(projected,twist.w)
  const turn=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-2.72,2.72)
  const share=.259+.175*amount
  const a=q().setFromAxisAngle(lower.position.clone().normalize(),turn*share*.084)
  const b=q().setFromAxisAngle(along,turn*share)
  upper.quaternion.multiply(a)
  lower.quaternion.premultiply(a.invert()).multiply(b)
  hand.quaternion.premultiply(b.invert())
  mid.quaternion.identity().slerp(lower.quaternion,.5)
  roll.quaternion.setFromAxisAngle(along,turn*(.379-.113*amount))
}
