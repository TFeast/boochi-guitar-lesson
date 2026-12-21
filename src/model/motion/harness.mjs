import * as T from 'three'
import {world} from './kinematics.mjs'
export function leadHarness(rig,d,mount){
 const chest=rig.points.chest,k=d.k
 const span=T.MathUtils.clamp(.88*d.span/k,.076,.089)
 const scale=d.k
 const outer=d.outerCollar
 const shoulder=[
   [span+.023,-.026,.101],[span+.007,-.004,.076],
   [span,.035,.049],[span,.053,.002],
   [span-.004,.035,-.046],[span-.020,-.029,-.072],
   [-.065,-.120,-.094],[-.149,-.205,-.059]
 ]
 let floor
 return (points,wire,f)=>{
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
   points[1].set(-.099,.433,-.031).applyQuaternion(f.rotation).add(f.origin)
   // 踏板在地面坐标系里，琴线末端不会跟着乐器缩放。
   floor??=wire.slice(8).map(p=>p.clone())
   for(let i=0;i<floor.length;i++)wire[8+i].copy(floor[i]).multiplyScalar(factor)
   return upper.q
 }
}

// The shoulder locks fall in front of the webbing, the inner locks behind.
// Sample the two edges of each live strap section in the chest frame. A
// soft envelope extends across the spaces between sections and fades at
// their ends, leaving the original hair swing outside the contact area.
export function bindStrapHair(actor,skin,strap){
 const {group,d}=actor, chest=skin.bone('chest')
 const local=new T.Matrix4(),toChest=new T.Matrix4(),p=new T.Vector3()
 const strip=strap.geometry.attributes.position
 // Eight vertices per section. Subdivide only the longer spans on the back.
 const samples=[]
 for(let row=12;row<=58;row+=row<47?1:.5){
   samples.push({row,a:new T.Vector3(),edge:new T.Vector3(),inv:0})
 }
 const over=samples.filter(r=>r.row<=33),under=samples.filter(r=>r.row>=32)
 const locks=[]
 for(const m of group.children){
   const front=m.name.startsWith('左肩前发')
   if(!front&&!/^(左颈后内发|[左右]衬发 )/.test(m.name))continue
   const g=m.geometry,P=g.attributes.position,rest=P.array.slice(),vertices=[]
   for(let i=0;i<P.count;i++){
     const y=P.getY(i)-d.shoulder
     if(y> .19*d.k||y<-.32*d.k)continue
     vertices.push({i,link:skin.weight(g,i)})
   }
   locks.push({s:front?1:-1,rows:front?over:under,P,rest,vertices})
 }
 return ()=>{
   local.copy(chest).invert()
   toChest.copy(group.matrixWorld).invert().premultiply(local).multiply(strap.matrixWorld)
   for(const r of samples){
     const i=Math.floor(r.row)*8
     r.a.fromBufferAttribute(strip,i)
     r.edge.fromBufferAttribute(strip,i+3)
     if(!Number.isInteger(r.row)){
       r.a.lerp(p.fromBufferAttribute(strip,i+8),.5)
       r.edge.lerp(p.fromBufferAttribute(strip,i+11),.5)
     }
     r.a.applyMatrix4(toChest)
     r.edge.applyMatrix4(toChest).sub(r.a)
     r.inv=1/Math.max(1e-7,r.edge.x**2+r.edge.y**2)
   }
   for(const {s,rows,P,rest,vertices} of locks){
     P.array.set(rest)
     for(const {i,link} of vertices){
       if(!link.valid)continue
       p.fromArray(rest,3*i).applyMatrix4(link.forward).applyMatrix4(local)
       let move=-Infinity
       for(let j=0;j<rows.length;j++){
         const {a,edge,inv}=rows[j]
         const x=p.x-a.x,y=p.y-a.y
         if(Math.abs(y)>.09||Math.abs(x)>.09)continue
         const t=T.MathUtils.clamp((x*edge.x+y*edge.y)*inv,0,1)
         const dist=(x-t*edge.x)**2+(y-t*edge.y)**2
         move=Math.max(move,s*(a.z+t*edge.z-p.z)+.012-dist/.045)
       }
       if(move<=-.005)continue
       p.z+=s*(move>=.005?move:(move+.005)**2/.02)
       p.applyMatrix4(chest).applyMatrix4(link.inverse)
       P.setXYZ(i,p.x,p.y,p.z)
     }
     P.needsUpdate=true
   }
 }
}
