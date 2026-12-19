import {MathUtils,Matrix4,Quaternion,Vector3} from 'three'

// The solver has no actor or instrument axes. All goals, including the
// opposed thumb, use the same coordinates as the wrist. Segment lengths
// are measured once in the bind pose. Only rotations leave the solver.
const rad=Math.PI/180
export const handLimits=Object.freeze({
  splay:20*rad,curl:2.13,opposition:29*rad,web:88*rad,thumbMcp:.65,thumbIp:.14
})
const {clamp}=MathUtils
const v=(...args)=>new Vector3(...args)
const yAxis=v(0,1,0)
// Available palm travel along a unit axis before the pad loses contact.
export function reachAlong(d,r,axis){
  const s=d.dot(axis)
  return Math.sqrt(Math.max(0,s*s+r*r-d.lengthSq()))-s
}
const transverse=(p,d)=>{
  const b=p.clone().addScaledVector(d,-p.dot(d))
  if(b.lengthSq()<1e-16)b.copy(Math.abs(d.y)<.9?yAxis:v(1,0,0)).projectOnPlane(d)
  return b.normalize()
}
// +Y along each link, +X on the hinge, positive flexion towards +Z.
function frame(axis,first){
  const z=transverse(axis,first).cross(first)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(first.clone().cross(z),first,z))
}

function curl(a,b,c,r,ratio){
  if(r>=a+b+c)return 0
  let lo=0,hi=handLimits.curl
  for(let i=0;i<16;i++){
    const q=(lo+hi)*.5,t=q*(1+ratio)
    const w=a+b*Math.cos(q)+c*Math.cos(t),h=b*Math.sin(q)+c*Math.sin(t)
    if(w*w+h*h>r*r)lo=q
    else hi=q
  }
  return (hi+lo)*.5
}

// Roll the bend plane around the line to the pad. The first link can
// change its sideways component without moving the pad or twisting a
// child hinge. Project only when no such plane reaches the contact.
function limitSplay(first,d,axis,width,angle){
  const max=Math.sin(handLimits.splay),side=first.dot(width)
  if(Math.abs(side)<=max)return
  const w=width.dot(d),sin=Math.sin(angle),cos=Math.cos(angle)
  const u=width.clone().addScaledVector(d,-w),span=u.length()
  if(span*sin>1e-8){
    u.divideScalar(span)
    const along=clamp((Math.sign(side)*max-w*cos)/(span*sin),-1,1)
    const other=d.clone().cross(u)
    const turn=Math.sign(other.dot(first))||1
    const lift=u.multiplyScalar(along).addScaledVector(other,turn*Math.sqrt(1-along*along))
    first.copy(d).multiplyScalar(cos).addScaledVector(lift,sin)
    axis.crossVectors(lift,d).normalize()
  }
  if(Math.abs(first.dot(width))>max){
    const sign=Math.sign(first.dot(width))
    first.copy(transverse(first,width)).multiplyScalar(Math.cos(handLimits.splay)).addScaledVector(width,sign*max)
  }
}

export function fingerPose([a,b,end],base,{goal,bend,pad=0,ratio=.72},axes){
  const c=end-pad,d=goal.clone().sub(base),r=d.length()
  if(r<1e-9)d.copy(axes?.forward??yAxis)
  else d.divideScalar(r)
  const lift=transverse(bend,d),axis=lift.clone().cross(d)
  const alpha=curl(a,b,c,r,ratio),ip=alpha*ratio,total=alpha+ip
  const angle=Math.atan2(b*Math.sin(alpha)+c*Math.sin(total),a+b*Math.cos(alpha)+c*Math.cos(total))
  const first=d.clone().multiplyScalar(Math.cos(angle)).addScaledVector(lift,Math.sin(angle))
  const flex=axes?first.dot(axes.palm):0
  if(axes){
    limitSplay(first,d,axis,axes.lateral,angle)
    if(first.dot(axes.palm)<0){
      first.addScaledVector(axes.palm,-first.dot(axes.palm))
      if(first.lengthSq()<1e-12)first.copy(axes.forward)
      first.normalize()
      const fan=first.dot(axes.lateral)
      if(Math.abs(fan)>Math.sin(handLimits.splay))
        first.copy(axes.forward).multiplyScalar(Math.cos(handLimits.splay))
          .addScaledVector(axes.lateral,Math.sign(fan)*Math.sin(handLimits.splay))
    }
  }
  return {rotation:frame(axis,first),alpha,ip,flex}
}

// The thumb has a metacarpal inside the palm and two external links.
// Limit opposition in palm space and check the web against the *posed*
// index. A release can supply a folded pose as the wrist clears the heel.
function thumbPose([a,b,end],base,{goal,bend,pad=0,ratio=.21,curl:tipCurl,fold},axes,index){
  const tip=end-pad,d=goal.clone().sub(base),r=d.length()
  const {neutral,rest,release=0}=axes
  if(r<1e-9)d.copy(neutral)
  else d.divideScalar(r)
  const ip=clamp(tipCurl??curl(a,b,tip,r,ratio)*ratio,0,handLimits.thumbIp)
  const along=b+tip*Math.cos(ip),across=tip*Math.sin(ip)
  const span=Math.hypot(along,across),offset=Math.atan2(across,along)
  const angle=Math.acos(clamp((r*r-a*a-span*span)/(2*a*span),-1,1))
  const alpha=clamp(angle-offset,0,handLimits.thumbMcp)*(1-release)+.11*release
  const opposition=Math.atan2(span*Math.sin(alpha+offset),a+span*Math.cos(alpha+offset))
  const limit=handLimits.opposition
  const outside=d.angleTo(neutral)-limit-opposition
  if(outside>0)d.applyAxisAngle(transverse(neutral,d).cross(d),-outside)
  const lift=transverse(bend,d),axis=lift.clone().cross(d).normalize()
  const x=neutral.dot(lift),y=neutral.dot(axis)
  const bound=Math.cos(limit)-neutral.dot(d)*Math.cos(opposition)
  if(x*Math.sin(opposition)<bound){
    const arc=Math.acos(clamp(bound/Math.max(1e-9,Math.hypot(x,y)*Math.sin(opposition)),-1,1))
    const angle=Math.atan2(y,x)
    lift.applyAxisAngle(d,clamp(angle,-arc,arc)-angle)
    axis.crossVectors(lift,d).normalize()
  }
  const shaft=d.multiplyScalar(Math.cos(opposition)).addScaledVector(lift,Math.sin(opposition))
  const excess=shaft.angleTo(neutral)-limit
  if(excess>0)shaft.applyAxisAngle(shaft.clone().cross(neutral).normalize(),excess)
  const rotation=frame(axis,shaft)
  if(release){
    const open=fold.clone().normalize()
    const extra=open.angleTo(neutral)-limit
    if(extra>0)open.applyAxisAngle(open.clone().cross(neutral).normalize(),extra)
    const swing=new Quaternion().setFromUnitVectors(yAxis.clone().applyQuaternion(rest),open)
    rotation.slerp(swing.multiply(rest),release)
  }
  const extents=v(0,a+along*Math.cos(alpha)-across*Math.sin(alpha),along*Math.sin(alpha)+across*Math.cos(alpha))
  const proximal=v(0,Math.cos(alpha),Math.sin(alpha))
  let adjusted=outside>0||release>0
  for(const local of [extents,proximal]){
    const ray=local.clone().normalize().applyQuaternion(rotation)
    const spread=ray.angleTo(index)-handLimits.web
    if(spread>0){
      rotation.premultiply(new Quaternion().setFromAxisAngle(ray.cross(index).normalize(),spread))
      adjusted=true
    }
  }
  const target=adjusted?base.clone().add(extents.applyQuaternion(rotation)):goal
  return {rotation,alpha,ip,release,target}
}

// All five roots and requests use one coordinate frame. A request can
// fit a support to the measured reach before IK. Publish the chosen goal
// on the frame's request for the string and contact probes.
export function frettingHand(digits,axes,apply){
  const index=axes.forward.clone()
  function set(i,request){
    const {base,lengths}=digits[i]
    if(request.fit)request.goal=request.fit(digits[i])
    if(!request.bend)request={...request,bend:axes.lateral.clone().cross(request.goal.clone().sub(base))}
    const pose=i===4?thumbPose(lengths,base,request,axes,index):fingerPose(lengths,base,request,axes)
    if(!i)index.copy(yAxis).applyQuaternion(pose.rotation)
    return apply(i,pose,request)
  }
  return {set,solve:targets=>targets.map((request,i)=>set(i,request))}
}
