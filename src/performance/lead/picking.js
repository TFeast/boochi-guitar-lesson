import { Matrix4, Quaternion, Vector3 } from 'three'

const v=(...a)=>new Vector3(...a)
// Directions are fixed in guitar space. Rest the inside of the elbow on
// the lower bout. The upper arm carries the instrument through body sway.
export const elbow=v(-.184,.081,.02525)
const upper=v(.097,-.125,.138).normalize()
const axis=(theta,pitch)=>v(Math.cos(theta)*Math.cos(pitch),Math.sin(theta)*Math.cos(pitch),Math.sin(pitch))
// The wrist and middle knuckle lie on the forearm axis. A single roll
// around that axis presents the thumb to the audience.
const yaw=.585,fore=axis(yaw,.106)
const radial=axis(yaw+Math.PI/2,0).applyAxisAngle(fore,-.133)
const back=fore.clone().cross(radial)

// Hand coordinates in mm: towards the knuckles, towards the thumb,
// out of the back of the hand. The bent index supports the blade from
// below. The pad of the thumb bears on its opposite face.
function palm(x,y,z){
  return fore.clone().multiplyScalar(x).addScaledVector(radial,y)
    .addScaledVector(back,z).multiplyScalar(.001)
}
const thumb=palm(78.9,27.45,-25.3),index=palm(81.7,17.33,-31.45)
const top=thumb.clone().sub(index).normalize()
// The rounded index pad is 5.08 mm deep across the contact normal.
export const pickThickness=.00082
const pinch=index.clone().addScaledVector(top,.00508+pickThickness/2)
const blade=back.clone().addScaledVector(top,-back.dot(top)).normalize()
export const lever=pinch.clone().addScaledVector(blade,-.01455)
export const pickFrame=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(
  blade.clone().cross(top),blade,top))

const fingers=[
  ['Thumb',thumb,top,.0056,.58],
  ['Index',index,palm(.96,-.03,.2),.00482,.67],
  // Match the tucked fingers of the rhythm player (kita/cage.js), with
  // pad offsets and joint angles fitted to this hand's phalanx lengths.
  // Each fingertip comes back behind the middle joint, toward the palm.
  ['Middle',palm(69.5,1.8,-28.4),palm(1,.05,.05),.00490,.77],
  ['Ring',palm(67.8,-11.9,-26.9),palm(1,.105,.05),.00463,.76],
  ['Little',palm(62.1,-24.45,-24.3),palm(1,.153,.05),.00415,.76]
]

// One moving rigid frame from the elbow all the way to the pick. The
// hinge sweep and a small lift between strings happen in the forearm.
// The wrist angle and the grip stay constant throughout the performance.
export function pickingArm(rig){
  const {b,finger}=rig
  const length=b.HandR.original.length()
  const reach=fore.clone().multiplyScalar(length).add(lever)
  const span2=reach.lengthSq()
  reach.normalize()
  const orient=rig.brace(upper,fore,rig.hands.R(fore,radial))
  function play(rotation,pick,shoulder=rotation){
    const aim=v(pick.x,pick.y,pick.z).sub(elbow)
    const turn=new Quaternion().setFromUnitVectors(reach,aim.normalize())
    const sweep=rotation.clone().multiply(turn)
    orient(shoulder,sweep)
    const base=b.ForearmR.p,wrist=b.HandR.p.clone()
    const origin=base.clone().sub(elbow.clone().applyQuaternion(rotation))
    const at=offset=>offset.clone().applyQuaternion(sweep).add(wrist)
    const tip=at(lever)
    const right=fingers.map(([name,pad,pole,r,ratio])=>
      finger('R',name,at(pad),pole.clone().applyQuaternion(sweep),r,ratio))
    const errorR=v(pick.x,pick.y,pick.z).applyQuaternion(rotation).add(origin).distanceTo(tip)
    return {origin,tip,turn,wrist,right,errorR}
  }
  return {span2,play}
}
