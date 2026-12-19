import * as T from 'three'
import {world} from './kinematics.mjs'
export function leadHarness(rig,d,mount){
 const chest=rig.points.chest,k=d.k
 const span=T.MathUtils.clamp(.75*d.span/k,.068,.084)
 const scale=d.k
 const outer=d.outerCollar
 const shoulder=[
   [span+.004,-.057,.112],[span+.003,-.008,.079],
   [span,.025,.047],[span,.036,.002],
   [span-.006,.018,-.049],[span-.021,-.041,-.080],
   [-.065,-.120,-.094],[-.149,-.205,-.059]
 ]
 let floor
 return (points,wire)=>{
   const upper=world(rig.names.chest),factor=1/mount.scale.x
   const arm=world(rig.names.upper_armL).pos
   arm.sub(upper.pos).applyQuaternion(upper.q.clone().invert()).add(chest)
   const lift=T.MathUtils.clamp((arm.y-d.shoulder)/k,-.012,.025)
   const front=T.MathUtils.clamp(arm.z/k,0,.063)
   const at=(p,x,y,z)=>p.set(x*scale,d.shoulder+y*scale,z*scale).sub(chest)
      .applyQuaternion(upper.q).add(upper.pos).multiplyScalar(factor)
   for(const [i,[x,y,z]] of shoulder.entries()){
     const top=i<5
     const extra=top&&outer
     at(points[2+i],x+(extra?.01:0),y+(top?.53*lift:0)+(extra?.009:0),
       z+(top&&i<=2?.44*front+(outer?.017:0):0)-(extra&&i===4?.012:0))
   }
   points[1].lerpVectors(points[0],points[2],.54)
   // 踏板在地面坐标系里，琴线末端不会跟着乐器缩放。
   floor??=wire.slice(8).map(p=>p.clone())
   for(let i=0;i<floor.length;i++)wire[8+i].copy(floor[i]).multiplyScalar(factor)
 }
}
