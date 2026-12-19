import { Euler, Matrix4, Quaternion, Vector3, MathUtils } from 'three'
import { clamp } from './tablature.js'
import { fingerPose,frettingHand } from '../../character/hand-constraints.js'
import { knucklePose } from './knuckles.js'

export const v=(...p)=>new Vector3(...p)
export const bandPads=Object.freeze([.00482,.00490,.00463,.00415,.0056])
export const rot=(x,y,z,order='XYZ')=>new Quaternion().setFromEuler(new Euler(x,y,z,order))
const basis=(x,y,z)=>new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
const perp=(p,d)=>p.clone().addScaledVector(d,-p.dot(d)).normalize()
const distance=(a,b)=>a.clone().sub(b)
const frame=(x,y)=>{
  const z=x.clone().cross(y).normalize()
  return basis(y.clone().cross(z),y,z)
}
const swing=(j,dir,delta=new Quaternion())=>{
  const q=delta.clone().multiply(j.bind)
  return new Quaternion().setFromUnitVectors(v(0,1,0).applyQuaternion(q),dir).multiply(q)
}

// Work in the generated costume's local space. Keep parent-space rotations
// on the joints and a small world-space cache for the IK.
export function bodyRig(skin){
  skin.updateMatrixWorld(true)
  const joints={},morphs=[]
  skin.traverse(o=>{
    if(o.morphTargetDictionary)morphs.push(o)
    if(!o.isBone)return
    const name=o.name.replaceAll('.','')
    const head=o.getWorldPosition(v())
    const j=joints[name]={name,bone:o,parent:joints[o.parent.name.replaceAll('.','')],
      rest:o.quaternion.clone(),bind:o.getWorldQuaternion(new Quaternion()),
      original:o.position.clone(),q:new Quaternion(),p:head.clone(),head,
      length:head.distanceTo(v(...o.userData.tail))}
    j.inverse=j.bind.clone().invert()
  })
  const b=joints
  const place=j=>{
    j.p.copy(j.bone.position)
    if(j.parent)j.p.applyQuaternion(j.parent.q).add(j.parent.p)
    return j.p
  }
  function orient(j,q){
    j.q.copy(q)
    if(j.parent)j.bone.quaternion.copy(j.parent.q).invert().multiply(j.q)
    else j.bone.quaternion.copy(q)
  }
  function local(name,x=0,y=0,z=0){
    const j=b[name]
    place(j)
    j.bone.quaternion.copy(j.rest).multiply(rot(x,y,z))
    j.q.copy(j.bone.quaternion)
    if(j.parent)j.q.premultiply(j.parent.q)
    return j
  }
  // Follow the weight on the strap by rotating the clavicles at their
  // sternum ends. Never translate the sockets or scale the arm links.
  function shoulders(s,w){
    const joint=b['Clavicle'+s]
    const axis=b['UpperArm'+s].original.clone().applyQuaternion(joint.q).normalize()
    const forward=(s==='R'?v(-.069,-.046,.034):v(.062,-.061,.002)).normalize()
    const swing=new Quaternion().setFromUnitVectors(axis,forward)
    orient(joint,joint.q.clone().slerp(swing.multiply(joint.q),w))
  }
  function expression(values){
    for(const mesh of morphs)for(const [name,i] of Object.entries(mesh.morphTargetDictionary))
      mesh.morphTargetInfluences[i]=values[name]??0
  }
  // Exact two-link solution. The elbow hinge defines the upper-arm roll.
  // Share forearm pronation between elbow and wrist to avoid a sleeve flip.
  function reach(upper,lower,end,goal,pole,rotation,leg=false){
    const p=place(upper)
    const a=lower.original.length(),c=end.original.length()
    const axis=distance(goal,p)
    const d=clamp(axis.length(),Math.abs(a-c)+1e-6,a+c-1e-6)
    axis.normalize()
    const along=(a*a+d*d-c*c)/(2*d)
    const elbow=axis.clone().multiplyScalar(along)
      .addScaledVector(perp(pole,axis),Math.sqrt(Math.max(0,a*a-along*along)))
    const low=axis.multiplyScalar(d).sub(elbow).normalize()
    elbow.normalize()
    if(leg){
      orient(upper,swing(upper,elbow))
      place(lower)
      orient(lower,swing(lower,low))
    }else{
      const hinge=elbow.clone().cross(low).normalize()
      const roll=frame(hinge,elbow)
      orient(upper,swing(upper,elbow,upper.parent.q.clone().multiply(upper.parent.inverse)).slerp(roll,.61))
      place(lower)
      orient(lower,frame(hinge,low).slerp(swing(lower,low,rotation.clone().multiply(end.inverse)),.58))
    }
    place(end)
    orient(end,rotation)
    return end.p.distanceTo(goal)
  }
  const arm=(s,...args)=>reach(b['UpperArm'+s],b['Forearm'+s],b['Hand'+s],...args)
  // The braced arm has one stationary support on the body of the guitar.
  // Build the bend and the hand-to-forearm rotation once, in guitar space.
  function brace(upper,fore,palm){
    const arm=b.UpperArmR,lower=b.ForearmR,wrist=b.HandR
    const hinge=upper.clone().cross(fore).normalize()
    const rest=frame(hinge,upper)
    const aligned=swing(lower,fore,palm.clone().multiply(wrist.inverse))
    const roll=frame(hinge,fore).slerp(aligned,.58)
    return (rotation,sweep)=>{
      place(arm)
      const dir=upper.clone().applyQuaternion(rotation)
      const parent=arm.parent.q.clone().multiply(arm.parent.inverse)
      orient(arm,swing(arm,dir,parent).slerp(rotation.clone().multiply(rest),.61))
      place(lower)
      orient(lower,sweep.clone().multiply(roll))
      place(wrist)
      orient(wrist,sweep.clone().multiply(palm))
    }
  }
  function legs(s,side,target,yaw,pitch=0,sit=0){
    const foot=b['Foot'+s]
    const q=rot(pitch,yaw,0,'YXZ').multiply(foot.bind)
    const err=reach(b['Thigh'+s],b['Shin'+s],foot,target,v(side*(.27-.24*sit),0,1),q,true)
    local('Toe'+s)
    return err
  }
  // The skirt panels are parented to the thighs. In a deep crouch the
  // rear pleats hang from the pelvis, while the front falls over the lap.
  function drape(s,side,w){
    for(const [panel,follow] of [['Front',1],['Side',.69],['Back',0]]){
      const j=b['Skirt'+panel+s]
      j.bone.position.copy(j.original)
      if(!w)continue
      const hip=b.Hips,thigh=b['Thigh'+s]
      const delta=hip.q.clone().multiply(hip.inverse)
      const pivot=j.head.clone().sub(hip.head).applyQuaternion(delta).add(hip.p)
      const rise=thigh.q.clone().multiply(thigh.inverse)
      const q=delta.slerp(rise,follow)
      const front=panel==='Front',back=panel==='Back'
      const crease=rot(front?-.09:back?.12:.25,0,side*(front?.06:.03))
      q.multiply(crease).multiply(j.bind)
      pivot.add(v(side*(front?.024:back?0:.029),front?.132:back?.04:.062,front?.014:back?-.025:.031))
      j.bone.position.lerp(pivot.sub(thigh.p).applyQuaternion(thigh.q.clone().invert()),w)
      place(j)
      orient(j,j.q.clone().slerp(q,w))
    }
  }
  const hands={}
  for(const s of ['L','R']){
    const wrist=b['Hand'+s]
    const index=b['Index01'+s],little=b['Little01'+s]
    const forward=distance(b['Middle01'+s].head,wrist.head).normalize()
    const across=perp(distance(index.head,little.head),forward)
    const inv=basis(forward,across,forward.clone().cross(across)).invert()
    hands[s]=(dir,width)=>{
      const y=dir.clone().normalize(),x=perp(width,y)
      return basis(y,x,y.clone().cross(x)).multiply(inv).multiply(wrist.bind)
    }
  }
  const knuckles=knucklePose(b)
  function placeDigit([a,m,e],pose,request){
    const {rotation,alpha,ip}=pose
    orient(a,rotation)
    place(m);orient(m,a.q.clone().multiply(rot(alpha,0,0)))
    place(e);orient(e,m.q.clone().multiply(rot(ip,0,0)))
    if(a.parent===b.HandL){knuckles(a);knuckles(m);knuckles(e)}
    const dir=v(0,1,0).applyQuaternion(e.q)
    const pad=e.p.clone().addScaledVector(dir,e.length-(request.pad??0))
    return {...pose,pad,dir,target:pose.target??request.goal}
  }
  const chain=(name,s)=>[b[name+'01'+s],b[name+'02'+s],b[name+'03'+s]]
  const lengths=([a,m,e])=>[m.original.length(),e.original.length(),e.length]
  function finger(s,name,goal,bend,pad,ratio=.72){
    if(s==='L')return fretting().set(left.findIndex(([j])=>j===b[name+'01L']),{goal,bend,pad,ratio})
    const joints=chain(name,s)
    const request={goal,bend,pad,ratio}
    return placeDigit(joints,fingerPose(lengths(joints),place(joints[0]),request),request)
  }
  const left=['Index','Middle','Ring','Little','Thumb'].map(name=>chain(name,'L'))
  // Read these after the costume fitter has set its final link lengths.
  function handDimensions(q){
    return left.map(([root,m,e],i)=>({
      offset:root.original.clone().applyQuaternion(q),pad:bandPads[i],
      reach:m.original.length()+e.original.length()+e.length-bandPads[i]
    }))
  }
  // A borrowed instrument can supply its transform in actor space.
  // Solve contacts in neck coordinates and return the posed pads in
  // actor coordinates, just like the other rig methods.
  function fretting({release=0,origin,rotation,opposition,blend=1}={}){
    const inverse=rotation?.clone().invert()
    const wrist=inverse?inverse.clone().multiply(b.HandL.q):b.HandL.q
    const toNeck=p=>{
      const q=p.clone()
      if(origin)q.sub(origin)
      return inverse?q.applyQuaternion(inverse):q
    }
    const digits=left.map(joints=>{
      for(const j of joints){
        j.bone.position.copy(j.original)
        j.bone.scale.setScalar(1)
      }
      return {base:toNeck(place(joints[0])),lengths:lengths(joints)}
    })
    const forward=distance(digits[1].base,toNeck(b.HandL.p)).normalize()
    const lateral=perp(distance(digits[0].base,digits[3].base),forward)
    const axes={forward,lateral,palm:forward.clone().cross(lateral),release,
      neutral:v(.17,-.46,.87).lerp(v(-.50,-.30,.81),release).normalize().applyQuaternion(wrist),
      rest:wrist.clone().multiply(b.Thumb01L.rest)}
    if(opposition)axes.neutral.copy(opposition).normalize()
    return frettingHand(digits,axes,(i,pose,request)=>{
      if(origin||rotation){
        pose.target=(pose.target??request.goal).clone()
        if(rotation){
          pose.rotation.premultiply(rotation)
          pose.target.applyQuaternion(rotation)
        }
        if(origin)pose.target.add(origin)
      }
      if(blend<1){
        // Ease away from the previous grip in joint space. The two poses
        // may be far apart in the world, but the finger lengths stay fixed.
        const [base,mid,tip]=left[i]
        const from=b.HandL.q.clone().multiply(base.bone.quaternion)
        pose.rotation=from.slerp(pose.rotation,blend)
        pose.alpha=MathUtils.lerp(mid.bone.rotation.x,pose.alpha,blend)
        pose.ip=MathUtils.lerp(tip.bone.rotation.x,pose.ip,blend)
      }
      return placeDigit(left[i],pose,request)
    })
  }
  return {b,local,place,shoulders,expression,arm,brace,legs,drape,hands,finger,fretting,handDimensions}
}
