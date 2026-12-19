import {Bone,Quaternion,Skeleton,Vector3,MathUtils} from 'three'

// Both picking arms use the same costume. Keep the bony point of the
// elbow at the hinge, but give the inside of the bend room to compress.
export function elbowSkin(arm,mesh,bones,{support=0,refit=false,innerFill=0}={}){
  const {UpperArmR:upper,ForearmR:fore}=bones
  const axis=fore.head.clone().sub(upper.head).normalize()
  const pivot=fore.bone.getWorldPosition(new Vector3())
  function atPivot(name){
    const joint=new Bone()
    joint.name=name
    arm.add(joint)
    joint.position.copy(pivot)
    joint.updateMatrixWorld(true)
    joint.matrixAutoUpdate=false
    return joint
  }
  const helper=atPivot('elbow bend helper'),pad=atPivot('elbow contact pad')
  const {bones:list,boneInverses}=mesh.skeleton
  const a=list.indexOf(upper.bone),b=list.indexOf(fore.bone),mid=list.length
  // The rhythm arm has new bind lengths. The lead keeps the original
  // inverse matrices so the hand and every fingertip stay exactly in place.
  const inverses=refit?[]:[...boneInverses,helper.matrixWorld.clone().invert(),pad.matrixWorld.clone().invert()]
  const skeleton=new Skeleton([...list,helper,pad],inverses)
  const {skinIndex,skinWeight,position,color}=mesh.geometry.attributes
  const delta=new Vector3(),across=new Vector3(0,0,1).cross(axis).normalize()
  const crook=axis.clone().cross(across)
  for(let i=0;i<position.count;i++){
    delta.fromBufferAttribute(position,i).sub(pivot)
    const along=delta.dot(axis)
    // Replace the whole old blend band, including its diagonal edges.
    // Outside the local transition smoothstep gives a rigid shaft.
    if(Math.abs(along)>(innerFill?.110:.084))continue
    const depth=delta.z-along*axis.z,side=delta.dot(across)
    const inside=MathUtils.smoothstep(depth,-.013,.031)
    // The longer rhythm arm plays in a deeper bend. Shape the inside of
    // its cloned mesh before skinning, fading to zero at the instrument
    // contact patch. Spread just these vertices to avoid folding the rim.
    const fill=innerFill?MathUtils.smoothstep(depth,.006,.032)*(1-MathUtils.smoothstep(side,.010,.026)):0
    if(fill>0){
      const taper=Math.max(0,1-(along/.096)**2)
      delta.addScaledVector(crook,innerFill*fill*taper*taper).add(pivot)
      position.setXYZ(i,delta.x,delta.y,delta.z)
    }
    const span=.052+.018*inside+.034*fill
    const t=MathUtils.smoothstep(along-.003*inside,-span,span)
    skinIndex.setXYZW(i,a,mid,b,mid+1)
    skinWeight.setXYZW(i,(1-t)**2,0,t*t,0)
    // Only the skin facing the instrument bears weight on its rim.
    // Quantize last so the four packed 16-bit weights still sum to one.
    const remaining=1-skinWeight.getX(i)-skinWeight.getZ(i)
    skinWeight.setW(i,remaining*MathUtils.smoothstep(side,0,.020))
    skinWeight.setY(i,remaining-skinWeight.getW(i))
    // Local occlusion from the forearm in the bent playing pose.
    if(!innerFill&&color&&depth>-.004){
      const fold=along+.002+.27*side
      const shade=MathUtils.smoothstep(depth,-.004,.022)*
        (.12*Math.exp(-((fold/.019)**2))+.17*Math.exp(-((fold/.0062)**2)))
      color.setXYZ(i,color.getX(i)*(1-.76*shade),color.getY(i)*(1-shade),color.getZ(i)*(1-shade))
    }
  }
  const u=new Quaternion(),f=new Quaternion(),q=new Quaternion()
  const before=new Vector3(),after=new Vector3(),inward=new Vector3(),face=new Vector3()
  function update(guitarRotation){
    u.copy(upper.q).multiply(upper.inverse)
    f.copy(fore.q).multiply(fore.inverse)
    q.copy(u).slerp(f,.5)
    before.copy(axis).applyQuaternion(u)
    after.copy(axis).applyQuaternion(f)
    inward.subVectors(after,before).normalize()
    const cosine=Math.sqrt(Math.max(0,(1+before.dot(after))*.5))
    const stretch=1.6*(1-cosine)
    const m=helper.matrix.makeRotationFromQuaternion(q),e=m.elements
    for(let k=0;k<12;k+=4){
      const factor=stretch*(inward.x*e[k]+inward.y*e[k+1]+inward.z*e[k+2])
      e[k]+=factor*inward.x;e[k+1]+=factor*inward.y;e[k+2]+=factor*inward.z
    }
    delta.copy(fore.p).addScaledVector(inward,.018*(1-cosine))
    m.setPosition(delta)
    face.set(0,0,1).applyQuaternion(guitarRotation)
    pad.matrix.copy(m).setPosition(delta.addScaledVector(face,-support))
    helper.matrixWorldNeedsUpdate=pad.matrixWorldNeedsUpdate=true
  }
  return {skeleton,update}
}
