// 指尖命中弦之后，处理有厚度的指腹、掌缘和前臂。只保留每帧的蒙皮后
// 位移，不改坐标、骨长或已调好的肘腕。CPU 取点、着装体表与显示共享位移。
import {Matrix4,Vector3,BufferAttribute,DynamicDrawUsage} from 'three'
import {palmarRails} from './hand-rails.mjs'
import {clamp,step,mix} from './math.mjs'
const {abs,max,min,hypot}=Math

function cushion(d,r){
 return d<=-r?0:(d+r)**2/(d+2*r)
}
function board(key){
 const bass=key==='bass',scale=bass?.864:.62865,bridge=bass?.055:key==='black'?.136:.165
 const nut=bridge+scale,heel=bridge+scale*2**(-(bass?20:22)/12)-.007
 return {bass,custom:key==='black',heel,nut,base:bass?.0315:.028,end:bass?.0206:.0215}
}

// 指板、琴枕正面为平面，掌缘沿侧壁，虎口与拇指贴在 D 形琴颈背面。
function neck(x,y,z,zone,shape,delta){
 const {heel,nut,base,end}=shape
 if(zone===3&&y>nut-.012&&y<nut+.059&&z<-.007&&z>-.048&&abs(x)<.043){
   const rear=.017+(shape.bass?.04:.186)*max(0,y-nut)+.001
   delta.z-=cushion(z+rear,.002)*step(nut-.012,nut+.003,y)*step(nut+.059,nut+.042,y)
   z+=delta.z
 }
 if(y<heel-.012||y>nut+.02||z>.017||z<-.048||abs(x)>.044)return
 const t=clamp((nut-y)/(nut-heel))
 const w=mix(end,base,t)+.0012
 const depth=.017+.004*t+.007*max(0,8*t-6)
 const amount=step(heel-.012,heel-.004,y)*step(nut+.020,nut+.008,y)
 const side=abs(x)-w,top=z-(.0069+.0033*step(nut-.009,nut-.001,y))
 let dx=0,dz=0
 if(z>=0||zone>=4){
   const gap=max(side-top,.0067-z)
   // 指根与掌缘连续；越过指板边缘后，指腹只沿琴面法线压实。
   const sideFit=zone>=5?0:zone===4?step(.004,.009,x)*step(.008,.004,z):1
   dx=Math.sign(x)*cushion(-side,.002)*step(-.005,0,gap)*sideFit
   dz=cushion(-top,.0016)*(zone>=4?step(.009,.001,side):step(.005,0,gap))
 }else{
   const r=hypot(x/w,z/depth)
   const k=cushion(1-r,.092)/max(.0001,r)
   dx=x*k;dz=z*k
 }
 delta.x+=dx*amount;delta.z+=dz*amount
}

// 单缺角的高把位。掌缘在琴身与琴颈之间，从背面绕过圆滑的缺口。
// 指腹在面板前方，掌根沿缺角向琴头、向外让位，不能横穿琴肩。
function cutaway(x,y,z,zone,weight,delta){
 if(x<-.056||x>.16||y>.461||z<-.077||z>.023)return
 const finger=zone>=4
 if(finger)delta.z+=weight*cushion(.0088-z,.003)*max(step(.063,.041,x),step(-.012,.001,z))
 const at=step(-.064,-.046,z)*step(.014,.004,z)
 const rim=.031+.012*step(.448,.402,y)+.014*step(.419,.377,y)
 const top=.383+.012*step(.061,.099,x)
 const slide=at*(finger?step(.019,.037,x):step(.006,.021,x))
 delta.x+=slide*step(.46,.44,y)*cushion(rim-x,.005)
 delta.y+=slide*step(.149,.117,x)*cushion(top-y,.009)
 if(!finger&&x<.028)delta.z-=weight*step(.028,.019,x)*step(.454,.440,y)*step(.006,-.008,z)*cushion(z+.048,.006)
}
function picking(x,y,z,shape,weight,delta){
 if(z<-.075||z>.024||y<-.026||y>.42||x<-.195||x>.15)return
 // P 型拾音器前后错列，拇指与拨弦指分别让开两块磁极和螺钉。
 const fret=shape.bass&&y>.292?step(.047,.034,abs(x))*step(.292,.318,y):0
 if(weight<=0&&fret<=0)return
 let height=.0039
 if(shape.bass){
   for(let s=-1;s<=1;s+=2){
     const pickup=step(.038,.029,abs(x-.021*s))*step(.026,.017,abs(y-.212+s*.015))
     height=max(height,.0039+.0079*pickup)
   }
   height=max(height,.008*fret)
 }
 delta.z=cushion(height-z,.0035)*max(weight,fret)*step(-.075,-.042,z)
}

function prepare(mesh,params){
 const g=mesh.geometry,{skinIndex:J,skinWeight:W,position:P}=g.attributes
 const kind=mesh.skeleton.bones.map(({name})=>{
   const zone=/^(forearm(_roll)?|elbow_roll|upper_arm)[RL]$/.test(name)?1:
     /^hand[RL]$/.test(name)?2:/^thumb_/.test(name)?3:/^(pinky|ring|index|middle)_/.test(name)?(name.includes('_01')?4:5):0
   return name.endsWith('L')?zone:-zone
 })
 const offsets=new BufferAttribute(new Float32Array(P.count*3),3).setUsage(DynamicDrawUsage)
 const data=offsets.array,points=[],tags=[],coverage=[]
 const {bones,boneInverses}=mesh.skeleton
 const at=name=>new Vector3().setFromMatrixPosition(boneInverses[bones.findIndex(b=>b.name===name)].clone().invert())
 // The solid upper cutaway can intercept an entire MCP, not just its skin.
 // Move the surrounding soft tissue together first, then apply the usual
 // surface contact to the remaining penetration. The fret targets stay put.
 const knuckles=['index','middle','ring','pinky'].map(digit=>{
   const name=digit+'_01L',root=at(name),length=root.distanceTo(at(digit+'_02L'))
   const axis=at(digit+'_02L').sub(root).normalize()
   return {digit,axis,id:bones.findIndex(b=>b.name===name),root,length,radius:.32*length}
 })
 // Evaluate the support mask on the digit centreline, not on each side
 // of a ring independently; a spatial gradient across the ring squeezes it.
 const distal=bones.map(b=>/^(index|middle|ring|pinky)_03/.test(b.name))
 const byJoint=bones.map(b=>knuckles.find(k=>b.name.startsWith(k.digit+'_')&&b.name.endsWith('L')))
 const centerline=new Vector3(),radial=new Vector3()
 const support=[],lifts=new Float32Array(knuckles.length),probe=new Vector3()
 const wrist=at('handR'),axis=at('middle_01R').sub(wrist).normalize(),tmp=new Vector3()
 for(let i=0;i<P.count;i++){
   const tag=kind[J.getX(i)]
   if(!tag)continue
   points.push(i);tags.push(tag)
   const along=tag===-2?tmp.fromBufferAttribute(P,i).sub(wrist).dot(axis):0
   // Use bind-space distances: the same patch crosses digit/palm seams, and
   // does not suddenly catch a curled fingertip when it moves near the MCP.
   const base=tmp.fromBufferAttribute(P,i)
   centerline.copy(base)
   let pin=0
   if(tag>=2&&tag!==3)for(let k=0;k<4;k++){
     const id=J.getComponent(i,k),joint=byJoint[id],w=W.getComponent(i,k)
     if(distal[id])pin+=w
     if(!w||!joint)continue
     radial.copy(base).sub(joint.root)
     radial.addScaledVector(joint.axis,-radial.dot(joint.axis))
     centerline.addScaledVector(radial,-w)
   }
   for(const {root,length} of knuckles)support.push(tag>=2&&tag!==3?
     (1-min(1,pin))*step(2.40*length,1.15*length,centerline.distanceTo(root)):0)
   coverage.push(tag===-1?1:tag===-2?step(.041,.003,along):0)
 }
 const weights=Float32Array.from(support)
 const rails=palmarRails(mesh)
 const attached=new WeakSet()
 function attach(m){
   if(attached.has(m))return
   attached.add(m)
   m.geometry.setAttribute('gripOffset',offsets)
   if(rails)m.geometry.setAttribute('gripSurfaceNormal',rails.normals)
   const mat=m.material,before=mat.onBeforeCompile,cache=mat.customProgramCacheKey()
   mat.onBeforeCompile=shader=>{
     before.call(mat,shader)
     shader.uniforms.inConcert=params.inConcert
     shader.vertexShader='attribute vec3 gripOffset;\nuniform float inConcert;\n'+
        shader.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\n if (inConcert > .5 && inConcert < 1.5) transformed += gripOffset;')
     if(rails)shader.vertexShader='attribute vec3 gripSurfaceNormal;\n'+shader.vertexShader.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n if (inConcert > .5 && inConcert < 1.5 && dot(gripSurfaceNormal,gripSurfaceNormal)>.5) objectNormal=gripSurfaceNormal;')
   }
   mat.customProgramCacheKey=()=>cache+(rails?'-grip-rails':'-grip')
   mat.needsUpdate=true
   const base=m.applyBoneTransform
   m.applyBoneTransform=function(i,p){
     base.call(this,i,p)
     if(params.inConcert.value===1){
       p.x+=data[3*i];p.y+=data[3*i+1];p.z+=data[3*i+2]
     }
     return p
   }
 }
 attach(mesh)
 const delta={x:0,y:0,z:0},arm={x:0,y:0,z:0}
 return (matrices,from,shape,limit)=>{
   for(const m of mesh.children)if(m.name==='体表 · 衣内')attach(m)
   const A=P.array,B=J.array,C=W.array,T=from.elements
   let lift=false
   if(shape.custom)for(let j=0;j<knuckles.length;j++){
     const {root,id,radius:r}=knuckles[j]
     const {x,y,z}=probe.copy(root).applyMatrix4(matrices[id])
     lifts[j]=0
     if(y>.461+r||z>.024+r||z<-.016||x<.004||x>.16)continue
     delta.x=delta.y=delta.z=0
     const sampleZ=z-r
     cutaway(x,y-r,sampleZ,4,limit(x,y-r,sampleZ),delta)
     const hit=max(delta.x,delta.y,delta.z)
     lifts[j]=max(0,.012+1.25*r-z)*step(0,.004,hit)*step(-.016,-.003,z)
     lift||=lifts[j]>0
   }
   for(let k=0;k<points.length;k++){
     const i=points[k],j=3*i,tag=tags[k]
     const u=A[j],v=A[j+1],w=A[j+2]
     let x=0,y=0,z=0
     for(let a=4*i;a<4*i+4;a++){
       const r=C[a]
       if(!r)continue
       const e=matrices[B[a]].elements
       x+=(u*e[0]+v*e[4]+w*e[8]+e[12])*r
       y+=(u*e[1]+v*e[5]+w*e[9]+e[13])*r
       z+=(u*e[2]+v*e[6]+w*e[10]+e[14])*r
     }
     const originalZ=z
     delta.x=delta.y=delta.z=0
     if(tag>0){
       // A common normal offset preserves the MCP volume around a deep
       // cutaway; do not push the free fingertip or alter any IK endpoint.
       let supportZ=0
       if(lift&&tag>=2&&tag!==3)for(let j=0;j<4;j++)supportZ=max(supportZ,weights[4*k+j]*lifts[j])
       z+=supportZ
       if(tag===1&&z>-.081&&y<shape.nut+.026)limit(x,y,z,delta)
       if(tag!==1&&shape.custom&&y<.461)cutaway(x,y,z,tag,limit(x,y,z),delta)
       neck(x+delta.x,y+delta.y,z+delta.z,tag,shape,delta)
       delta.z+=supportZ
     }else if(z<.066&&z>-.12&&y<.55){
       // 拨弦臂与袖里同向绕过琴缘。若只有袖里让位，会把布直接推入前臂。
       const r=coverage[k]
       if(r<1)picking(x,y,z,shape,limit(x,y,z),delta)
       if(r){
         arm.x=arm.z=0
         limit(x,y,z,arm,1)
         delta.x=arm.x*r
         delta.z=mix(delta.z,arm.z,r)
       }
     }
     if(rails?.needs[i])rails.set(i,x+delta.x,y+delta.y,originalZ+delta.z)
     data[j]=T[0]*delta.x+T[4]*delta.y+T[8]*delta.z
     data[j+1]=T[1]*delta.x+T[5]*delta.y+T[9]*delta.z
     data[j+2]=T[2]*delta.x+T[6]*delta.y+T[10]*delta.z
   }
   if(rails)rails.smooth(T,data,shape,limit,neck,cutaway)
   if(points.length){
     offsets.clearUpdateRanges()
     offsets.addUpdateRange(3*points[0],3*(points.at(-1)+1-points[0]))
     offsets.needsUpdate=true
   }
 }
}

export function handContact(group,params){
 const skin=group.getObjectByName('Skin')
 if(!skin?.userData.continuousBody)return ()=>{}
 const {bones,boneInverses}=skin.skeleton,matrices=bones.map(()=>new Matrix4())
 const update=[skin,group.getObjectByName('Nails')].filter(Boolean).map(m=>prepare(m,params))
 const inv=new Matrix4()
 return (gear,from,limit)=>{
   const shape=board(gear.userData.instrument)
   inv.copy(gear.matrixWorld).invert()
   for(let i=0;i<bones.length;i++)matrices[i].multiplyMatrices(inv,bones[i].matrixWorld).multiply(boneInverses[i])
   for(const move of update)move(matrices,from,shape,limit)
 }
}
