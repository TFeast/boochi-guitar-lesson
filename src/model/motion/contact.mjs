// 用正式演出琴体和指板生成可复用的接触深度图，单位为米。
// 四个通道分别存侧缘让位量、琴面范围、背面限位和颈身范围。袖口和里料共用这张图，
// 在蒙皮后、投影前处理。CPU 取点与 WebGL 使用同一张图和双线性采样。
import {DataTexture,LinearFilter,Matrix4,Vector3,Float32BufferAttribute} from 'three'
import {handContact} from './hand-contact.mjs'
const layerUniforms='uniform mat4 toChest,fromChest;\n'
import {instrumentOutline} from '../../guitars.js'
import {step,mix,clamp} from './math.mjs'
import {armFrame,armUniforms,armSolve,yieldTo} from './arm-contact.mjs'

const {abs,max,min,sqrt,floor}=Math
const maps=new Map(),cols=157,rows=352
// The short picking sleeve ends above the elbow. Outside the Custom's
// binding it needn't wrap around to the face like a wrist or long sleeve.
const pickingEdge = Math.min(...instrumentOutline(false,true).getPoints(32).map(p=>p.x))*.001-.0062
const edgeFade = .006
function collider(type,broad,lower=false){
 const key=lower?type+'-lower':broad?type+'-wide':type
 if(maps.has(key))return maps.get(key)
 const bass=type==='bass',black=type==='black'
 const points=instrumentOutline(bass,black).getPoints(16)
 const edges=points.slice(1).map((b,i)=>{
   const a=points[i],dx=b.x-a.x,dy=b.y-a.y
   return {x:a.x,y:a.y,dx,dy,scale:1/(dx*dx+dy*dy||1)}
 })
 const scale=bass?.864:.62865,bridge=bass?.055:black?.136:.165
 const nut=bridge+scale,heel=bridge+scale*2**(-(bass?20:22)/12)-.007
 const rimAllowance=broad?.029:type==='blue'?.021:.016
 const data=new Uint8Array(cols*rows*4)
 const edgeX=new Float32Array(rows).fill(1)
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
   const X=(j-78)*3,Y=(i-14)*3,x=abs(X*.001),y=Y*.001
   let dd=Infinity,inside=false
   if(y<.56)for(const e of edges){
     const u=X-e.x,v=Y-e.y,t=clamp((u*e.dx+v*e.dy)*e.scale)
     dd=min(dd,(u-t*e.dx)**2+(v-t*e.dy)**2)
     if((v>0)!==(v>e.dy)&&u<e.dx*v/e.dy)inside=!inside
   }
   const edge=((inside?-1:1)*sqrt(dd)-6)*.001
   const w=mix(bass?.0315:.028,bass?.0206:.0215,clamp((y-heel)/(nut-heel)))
   const neck=step(heel-.033,heel,y)*step(nut+.026,nut,y)*step(w+.045,w+.007,x)
   const body=step(.059,.019,edge)
   // 靠近上琴肩时把退让区放宽，避免袖口的相邻两排顶点在琴角处折回。
   const upper=step(.302,.411,y)
   const rear=mix(body,step(.083,.026,edge),upper)
   const depth=max((.026+.016*step(heel+.13,heel,y))*neck,.052*mix(body,step(.114,.052,edge),upper))
   const index=4*(i*cols+j)
   if(lower){
     // 褶裙不用袖口的绕琴肩宽带。实体后盖在 -45 mm（贝斯背板更厚）；
     // 6 mm 倒角已计入 edge；褶裙回折内层的长边可跨约 3 cm，
     // 给线性三角面留边界，超出过渡带不产生位移。
     const rim=step(.040,.020,edge),shaft=step(heel-.006,heel,y)*step(nut+.004,nut,y)*step(w+.008,w+.001,x)
     data[index+2]=Math.round(255*max(rim>0?(bass?.051:.050):0,shaft>0?.037:0)/.064)
     data[index+3]=Math.round(255*max(rim,shaft))
     continue
   }
   if(edge<rimAllowance)edgeX[i]=min(edgeX[i],X*.001)
   data[index+1]=Math.round(255*body)
   data[index+2]=Math.round(255*depth/.064)
   data[index+3]=Math.round(255*max(neck,rear))
 }
 // 过琴侧面时需要绕过整段弧线，前后相邻的横截面也参与估计。
 for(let i=0;i<rows;i++){
   let rim=1
   for(let r=max(0,i-5);r<=min(rows-1,i+5);r++)rim=min(rim,edgeX[r])
   for(let j=0;j<cols;j++){
     const x=(j-78)*.003
     const move=yieldTo(x-rim,.034)*(broad?step(-.003,-.044,x):step(-.026,-.071,x))
     data[4*(i*cols+j)]=Math.round(255*clamp(move/.192))
   }
 }
 maps.set(key,data)
 return data
}
// 受压后的布层也要保持前后次序。硬截断会让里外两面完全重合。
function compress(d){
 return max(0,d+.015)**2/max(.015,d+.03)
}
function sample(data,x,y,arm,z,p,wrap,broad){
 // 厚袖内侧越过旋钮时需整片移到琴面前，袖山则沿侧缘绕行。
 const inner=broad?step(-.095,-.034,x)*step(-.139,-.089,z)*step(.78,.96,arm):0
 const pick=step(.05,.66,arm)*max(inner,step(-.12,-.055,z-.055*step(-.087,-.156,x)))
 const u=x/.003+78,v=y/.003+14,j=floor(u),i=floor(v)
 if(i<0||j<0||i>=rows-1||j>=cols-1)return 0
 const k=4*(i*cols+j),m=k+4*cols
 const at=q=>mix(mix(data[k+q],data[k+4+q],u-j),mix(data[m+q],data[m+4+q],u-j),v-i)/255
 if(!p)return at(1)
 const front=broad?.022+.006*step(.112,.07,abs(x)):.010+.012*step(.095,.056,abs(x))
 const dz=mix(-compress(.064*at(2)+z)*at(3),compress(front-z)*at(1),pick)
 const dx=.192*at(0)*step(.00,.22,pick)*step(1,wrap,pick)
 p.x=-dx;p.z=dz
}
const declarations=layerUniforms+armUniforms+`
uniform mat4 toInstrument;
uniform mat4 fromInstrument;
uniform sampler2D instrumentLimits;
uniform float inConcert;
uniform float edgeWrap;
uniform bool wideEdge;
uniform bool upperCuff;
attribute vec4 sleeveContact;
`
const solve=wrapArm=>`
if (inConcert > 0.5) {
  ${wrapArm?armSolve:''}
  vec3 q = (toInstrument * vec4(transformed, 1.0)).xyz;
  if (inConcert < 1.5 && q.z >= -0.136 && q.x >= -.234 && q.x < .234 && q.y >= -.042 && q.y < 1.011) {
    vec2 uvLimits = (q.xy / 0.003 + vec2(78.5,14.5)) / vec2(${cols}.0,${rows}.0);
    vec4 limit = texture2D(instrumentLimits, uvLimits);
    bool broad = wideEdge;
    float inner = broad ? smoothstep(-.095,-.034,q.x)*smoothstep(-.139,-.089,q.z)*smoothstep(.78,.96,sleeveContact.x) : 0.;
    float pick = upperCuff ? 0. : smoothstep(.05,.66,sleeveContact.x) * max(inner,smoothstep(-.12,-.055,q.z-.055*(1.-smoothstep(-.156,-.087,q.x))));
    float front = broad ? .022+.006*(1.-smoothstep(.07,.112,abs(q.x))) : .010+.012*(1.-smoothstep(.056,.095,abs(q.x)));
    vec2 delta = vec2(.064*limit.b+q.z, front-q.z);
    vec2 h = max(vec2(0.0), delta+.015);
    vec2 push = h*h/max(vec2(.015),delta+.03);
    float dz = mix(-push.x*limit.a,push.y*limit.g,pick);
    float dx = .192*limit.r*smoothstep(.0,.22,pick)*(1.0-smoothstep(edgeWrap,1.0,pick));
    float edge = sleeveContact.z;
    float weight = edge < 0. ? smoothstep(edge-${edgeFade},edge,q.x) : 1.;
    transformed += weight * (fromInstrument[2].xyz * dz - fromInstrument[0].xyz * dx);
  }
}
`

// 刀褶、运动裤、大腿共用同一后盖接触场。否则琴背只压下裙裤，肤色面
// 会留在原地、反穿到外侧。只改蒙皮后的接触点；没有琴、静止和坐姿均不动。
function lowerContact(ctx,group,params){
 const skin=group.getObjectByName('Skin'),ranges=ctx.d.bodyRanges
 const skirt=group.getObjectByName('刀褶裙 · 连续回折与内摆')
 if(!skin||!ranges||!skirt)return null
 const items=new Map([[skirt,0]])
 for(const m of group.children)if(/^(运动裤 · |[左右]裤[腿线] · )/.test(m.name))items.set(m,.003)
 const {hip,knee,k}=ctx.d,P=skin.geometry.attributes.position,weights=new Float32Array(P.count)
 for(const [first,last] of [ranges.legL,ranges.legR])for(let i=first;i<last;i++){
   const y=P.getY(i)
   weights[i]=step(knee-.025*k,knee+.045*k,y)*step(hip+.018*k,hip-.035*k,y)
 }
 const attr=new Float32BufferAttribute(weights,1),bound=new WeakSet(),q=new Vector3(),axis=new Vector3()
 const limits={value:null}
 let last
 function attach(m,body,gap){
   if(!m||bound.has(m))return
   bound.add(m)
   if(body)m.geometry.setAttribute('thighPad',attr)
   const mat=m.material,before=mat.onBeforeCompile,cache=mat.customProgramCacheKey()
   mat.onBeforeCompile=function(shader,...args){
     before.call(this,shader,...args)
     Object.assign(shader.uniforms,{padTo:params.toInstrument,padFrom:params.fromInstrument,
       padInConcert:params.inConcert,padLimits:limits})
     const weight=body?'thighPad':'1.'
     shader.vertexShader=(body?'attribute float thighPad;\n':'')+
       'uniform mat4 padTo,padFrom;\nuniform float padInConcert;\nuniform sampler2D padLimits;\n'+
       shader.vertexShader.replace('#include <skinning_vertex>', `
       #include <skinning_vertex>
       if(padInConcert>.5 && padInConcert<1.5 && ${weight}>0.){
         vec3 q=(padTo*vec4(transformed,1.)).xyz;
         if(q.z>=-.136 && q.x>=-.234 && q.x<.234 && q.y>=-.042 && q.y<1.011){
           vec4 lim=texture2D(padLimits,(q.xy/.003+vec2(78.5,14.5))/vec2(${cols}.0,${rows}.0));
           float d=.064*lim.b+q.z+${gap.toFixed(4)};
           float h=max(0.,d+.003);
           transformed-=padFrom[2].xyz*${weight}*lim.a*h*h/max(.003,d+.006);
         }
       }`)
   }
   mat.customProgramCacheKey=()=>cache+'-woven-contact-'+gap;mat.needsUpdate=true
   const base=m.applyBoneTransform
   m.applyBoneTransform=function(i,p){
     base.call(this,i,p)
     const w=body?weights[i]:1
     if(!w||params.inConcert.value!==1)return p
     q.copy(p).applyMatrix4(params.toInstrument.value)
     if(q.z<-.136)return p
     const u=q.x/.003+78,v=q.y/.003+14,x=floor(u),y=floor(v)
     if(x<0||x>=cols-1||y<0||y>=rows-1)return p
     const data=limits.value.image.data,j=4*(y*cols+x),l=j+4*cols
     const at=b=>mix(mix(data[j+b],data[j+4+b],u-x),mix(data[l+b],data[l+4+b],u-x),v-y)/255
     const d=.064*at(2)+q.z+gap
     return p.addScaledVector(axis.setFromMatrixColumn(params.fromInstrument.value,2),
       -w*at(3)*max(0,d+.003)**2/max(.003,d+.006))
   }
 }
 return {items,dispose(){limits.value?.dispose()},dress(key){
   if(key!==last){
     const data=collider(key,false,true)
     const map=limits.value??=new DataTexture(data,cols,rows)
     map.image.data=data;map.magFilter=map.minFilter=LinearFilter;map.needsUpdate=true;last=key
   }
   for(const [m,gap] of items)attach(m,false,gap)
   attach(skin,true,.004);attach(skin.getObjectByName('体表 · 衣内'),true,.004)
 }}
}
function bindGarment(mesh,ctx,parameters,layers,arms){
 const g=mesh.geometry,{position:P,skinIndex:J,skinWeight:W}=g.attributes
 if(!P||!J||!W)return
 const data=new Float32Array(P.count*4)
 const sleeves=mesh.skeleton.bones.map(b=>/^(upper_arm|forearm|elbow_roll|forearm_roll|hand)[LR]$/.test(b.name)?(b.name.endsWith('R')?1:-1):0)
 const tied=mesh.name==='腕绳'||mesh.name.includes('腕带')
 const edge=/^(肩袖|短袖 · 回折|短袖 · 缝线|短袖 · 罗纹)\.R$/.test(mesh.name)?pickingEdge:0
 for(let i=0;i<P.count;i++){
   let arm=0
   for(let r=0;r<4;r++)arm+=W.getComponent(i,r)*sleeves[J.getComponent(i,r)]
   data[4*i]=arm
   data[4*i+2]=edge
   if(tied)data[4*i+1]=.021*ctx.d.k
 }
 g.setAttribute('sleeveContact',new Float32BufferAttribute(data,4))
 const mat=mesh.material
 const upperCuff=false,wrapArm=true
 const before=mat.onBeforeCompile,cache=mat.customProgramCacheKey()
 mat.onBeforeCompile=(shader,renderer)=>{
   before.call(mat,shader,renderer)
   Object.assign(shader.uniforms,parameters,layers.uniforms,arms.uniforms,{upperCuff:{value:upperCuff}})
   shader.vertexShader=declarations+shader.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\n'+solve(wrapArm))
 }
 mat.customProgramCacheKey=()=>cache+(wrapArm?'-instrument':'-instrument-knit')
 mat.needsUpdate=true
 const base=mesh.applyBoneTransform
 const {toInstrument:{value:to},fromInstrument:{value:from}}=parameters
 const point=new Vector3(),delta=new Vector3()
 mesh.applyBoneTransform=function(i,v){
   base.call(this,i,v)
   if(!parameters.inConcert.value)return v
   if(wrapArm)arms.move(v,data[4*i],data[4*i+1])
   if(parameters.inConcert.value!==1)return v
   point.copy(v).applyMatrix4(to)
   if(point.z<-.136)return v
   sample(parameters.instrumentLimits.value.image.data,point.x,point.y,upperCuff?0:data[4*i],point.z,delta.set(0,0,0),parameters.edgeWrap.value,parameters.wideEdge.value)
   const weight=edge?step(edge-edgeFade,edge,point.x):1
   if(delta.x)v.addScaledVector(point.setFromMatrixColumn(from,0),weight*delta.x)
   if(delta.z)v.addScaledVector(point.setFromMatrixColumn(from,2),weight*delta.z)
   return v
 }
}

export function bindContact(ctx,group){
 const to=new Matrix4(),from=new Matrix4()
 const params={toInstrument:{value:to},fromInstrument:{value:from},inConcert:{value:0},
   edgeWrap:{value:.79},wideEdge:{value:false},instrumentLimits:{value:null}}
 // Single-layer T-shirt: only the transforms to and from the chest are needed.
 const frame=new Matrix4().makeScale(1/ctx.d.k,1/ctx.d.k,1/ctx.d.k).multiply(
   new Matrix4().makeTranslation(ctx.rig.points.chest.x,ctx.rig.points.chest.y-ctx.d.shoulder,ctx.rig.points.chest.z))
 const toChest=new Matrix4(),fromChest=new Matrix4()
 const chestInverse=new Matrix4()
 const layers={uniforms:{toChest:{value:toChest},fromChest:{value:fromChest}},update(){
   toChest.copy(frame).multiply(chestInverse.copy(ctx.rig.names.chest.matrixWorld).invert()).multiply(group.matrixWorld)
   fromChest.copy(toChest).invert()
 }}
 const arms=armFrame(ctx,layers)
 const lower=lowerContact(ctx,group,params)
 let type,hands
 const limit=(x,y,z,delta,arm=0)=>{
   const coverage=sample(params.instrumentLimits.value.image.data,x,y,arm,z,delta,params.edgeWrap.value,params.wideEdge.value)
   // The bare picking arm rests on the cap (z=0), outside the pickups.
   // Fade out past the binding instead of wrapping the elbow like cloth.
   if(arm===1 && x<-.080 && y>0 && y<.28){
     const blend=step(-.080,-.112,x)*step(0,.05,y)*step(.28,.20,y)
     const d=.001-z
     const cap=step(pickingEdge-.036,pickingEdge,x)*max(0,d+.005)**2/max(.005,d+.010)
     delta.x*=1-blend
     delta.z=mix(delta.z,cap,blend)
   }
   return coverage
 }
 return {
   reset(){params.inConcert.value=0},
   dispose(){params.instrumentLimits.value?.dispose();lower?.dispose()},
   dress({instrument:g,role}){
     if(role!=='lead'||!ctx.continuous)return
     const key=g?.userData.instrument
     if(!type){
       for(const m of group.children)if(m.isSkinnedMesh&&m.userData.part==='outfit'&&!lower?.items.has(m))bindGarment(m,ctx,params,layers,arms)
       type='voice'
     }
     layers.update(group);arms.update(key)
     // 话筒和架子鼓也需要袖口让位。只有弦乐器会使用琴面的深度图与手指偏移。
     if(key!=='black')throw Error('Expected the lesson guitar')

     if(type!==key){
       const broad=false
       params.wideEdge.value=broad
       // 粗前臂提前绕过黑琴侧缘，避免从琴侧转向琴面时挤出锐折。
       params.edgeWrap.value=.79
       const data=collider(key,broad)
       if(!params.instrumentLimits.value){
         const map=params.instrumentLimits.value=new DataTexture(data,cols,rows)
         map.magFilter=map.minFilter=LinearFilter
       }
       const texture=params.instrumentLimits.value
       texture.image.data=data;texture.needsUpdate=true
       type=key
     }
     params.inConcert.value=1
     to.copy(g.matrixWorld).invert().multiply(group.matrixWorld)
     from.copy(to).invert()
     lower?.dress(key)
     hands??=handContact(group,params)
     hands(g,from,limit)
   }
 }
}
