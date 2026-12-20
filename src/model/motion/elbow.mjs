// The v4 arm is a sequence of transverse 80-vertex rings. LBS shortens
// the inside of the elbow and rounds off its tip as the bones converge.
// Use the two bone axes for the shafts and round just their intersection.
// Only the skin moves. The wrist, cuff, IK and Live hand stay fixed.
import { Matrix3, Vector3 } from 'three'
import { step } from './math.mjs'

const cols = 80
const vec = () => new Vector3()
export function bindElbows(actor,skin) {
  const left=bindElbow(actor,skin,'L'), right=bindElbow(actor,skin,'R')
  return () => { left(); right() }
}

function bindElbow(actor,skin,id) {
  const {group,d,rig:{points}} = actor
  const g = group.getObjectByName('Skin').geometry
  const {position:P,normal:N} = g.attributes
  const [lo,hi] = d.bodyRanges['arm'+id]
  const upper = skin.bone('upper_arm'+id), lower = skin.bone('forearm'+id)
  const root = points['forearm'+id], along = points['hand'+id].clone().sub(points['upper_arm'+id]).normalize()
  const radius = d.contactArmRadii[5]
  const rows = []
  if ((hi-lo)%cols) throw Error('Invalid arm topology: '+id)
  for (let i=lo; i<hi; i+=cols) {
    const rest = Array.from({length:cols},(_,j)=>vec().fromBufferAttribute(P,i+j))
    const center = rest.reduce((sum,p)=>sum.add(p),vec()).divideScalar(cols)
    const h = center.clone().sub(root).dot(along)
    if (h < -2.4*radius || h > 3.85*radius) continue
    const normals = Array.from({length:cols},(_,j)=>vec().fromBufferAttribute(N,i+j))
    // h is positive towards the wrist. End the taper before the wristband.
    const gain = h>0 ? 1-step(2.38,3.60,h/radius) : 1-step(1.12,2.12,-h/radius)
    const slim = .092*step(0,2.1,h/radius)
    const directions = rest.map(p=>p.clone().sub(center).normalize())
    rows.push({i,rest,directions,slim,normals,posed:rest.map(vec),link:skin.weight(g,i),gain})
  }
  if (rows.length<3) throw Error('Missing elbow rings: '+id)
  const e=vec(),u=vec(),v=vec(),inside=vec(),tangent=vec(),radial=vec(),across=vec(),temp=vec()
  const matrix=new Matrix3(),axis=vec()
  let active=false
  return () => {
    e.copy(root).applyMatrix4(lower)
    u.copy(points['upper_arm'+id]).applyMatrix4(upper).sub(e).normalize().negate()
    v.copy(points['hand'+id]).applyMatrix4(lower).sub(e).normalize()
    const half=.5*u.angleTo(v),flex=step(.14,.48,half)
    if(!flex&&!active)return
    active=flex>0
    inside.subVectors(v,u).normalize()
    tangent.addVectors(u,v).normalize()

    axis.crossVectors(u,v).normalize()
    const sin=Math.sin(half),cos=Math.cos(half)
    for (const {rest,directions,slim,posed,link,gain} of rows) {
      const amount=gain*flex
      // Pull the inside direction into bind space to follow forearm roll.
      matrix.setFromMatrix4(link.forward).transpose()
      radial.copy(inside).applyMatrix3(matrix).projectOnPlane(along).normalize()
      for (let j=0;j<cols;j++) {
        const p=posed[j].copy(rest[j]).applyMatrix4(link.forward)
        if (!amount) continue
        const side=directions[j].dot(radial)
        const face=step(-1,1,side)
        const x0=temp.subVectors(p,e).dot(tangent), y0=temp.dot(inside)
        // In the bend plane the two bone axes are y = tan(half)*abs(x).
        // Gather the outer rings around the tip and replace abs(x) with
        // a tangent-matched parabola only inside the joint.
        const x=x0*(1-.34*(1-face)*(1-step(0,1.48,Math.abs(x0)/radius)))
        const span=radius*(.81-.39*face)
        const distance=Math.abs(x)
        const arc=distance<span ? .5*(span+x*x/span) : distance

        // Separate the v4 inner and outer tapers from the pivot radius.
        // Measure depth perpendicular to each bone, then solve for y.
        const outer=1.145*radius-.039*arc-.019*x-.022*x*step(1.8,3.45,x/radius)
        const inner=.866*radius+.13*arc-.05*x-.121*x*step(.2,2.60,x/radius)
        const depth=side*(outer+(inner-outer)*face)
        const y=(depth+sin*arc)/cos
        p.addScaledVector(axis,-temp.dot(axis)*slim*amount)
          .addScaledVector(inside,(y-y0)*amount)
          .addScaledVector(tangent,(x-x0)*amount)
      }
    }
    // Measure normals on the posed surface, then undo the skin transform
    // so the standard vertex shader applies it once at draw time.
    for (let row=1;row<rows.length-1;row++) {
      const {i,rest,posed,link,normals,gain}=rows[row]
      for(let j=0;j<cols;j++) {
        const p=rest[j],n=normals[j]
        if(!active||!gain||!link.valid){
          P.setXYZ(i+j,p.x,p.y,p.z)
          N.setXYZ(i+j,n.x,n.y,n.z)
          continue
        }
        temp.copy(posed[j]).applyMatrix4(link.inverse)
        P.setXYZ(i+j,temp.x,temp.y,temp.z)
        across.subVectors(posed[(j+1)%cols],posed[(j+cols-1)%cols])
        temp.subVectors(rows[row+1].posed[j],rows[row-1].posed[j]).cross(across).transformDirection(link.inverse)
        if(temp.dot(n)<0)temp.negate()
        temp.lerp(n,1-flex*step(0,.32,gain)).normalize()
        N.setXYZ(i+j,temp.x,temp.y,temp.z)
      }
    }
    for(const attr of [P,N]){
      // Both arms share one buffer. Keep pending uploads from the other
      // arm, including a release back to rest before the next render.
      const start=3*rows[1].i, count=3*(rows.length-2)*cols
      if(!attr.updateRanges.some(r=>r.start===start && r.count===count))
        attr.addUpdateRange(start,count)
      attr.needsUpdate=true
    }
  }
}
