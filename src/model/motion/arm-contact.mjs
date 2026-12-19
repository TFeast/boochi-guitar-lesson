// 手臂向内收时，身片需向胸廓让位，袖筒则包住同一段手臂。
// 截面取自当前穿戴者，演出只改蒙皮后的衣片，肩肘腕和原始网格始终不动。
import {Vector2,Vector3,Vector4} from 'three'
import {step,mix,clamp} from './math.mjs'
import {world} from './kinematics.mjs'
const {abs,max,sqrt}=Math
export function yieldTo(x,margin){
 return x< -margin?0:x>margin?x:(x+margin)**2/(4*margin)
}

export function armFrame(ctx,layers){
 const {rig,d}=ctx,n=rig.names
 const {toChest,fromChest}=layers.uniforms
 // Six rest-space sleeve radii are baked with the figure. No body generator is needed.
 const radii=d.contactArmRadii
 if(radii?.length!==6)throw Error('Missing v4 arm contact calibration')
 const profile=new Vector4(...radii.slice(0,4).map(x=>x+.0035))
 const shape=new Vector4(radii[4]+.008*d.k,radii[5]+.008*d.k,0,0)
 const sides=['L','R'].map(id=>({id,upper:new Vector3(),wrist:new Vector3(),elbow:new Vector3(),axis:new Vector3()}))
 const [L,R]=sides
 const retractPick={value:.48},pressure=new Vector2(1,1)
 const uniforms={armPressure:{value:pressure},retractPick,foreShape:{value:profile},foreLength:{value:d.fore},upperShape:{value:shape},
    upperLeft:{value:L.upper},upperRight:{value:R.upper},retractLeft:{value:L.axis},retractRight:{value:R.axis},
    wristLeft:{value:L.wrist},wristRight:{value:R.wrist}}
 const radial=new Vector3(),link=new Vector3(),normal=new Vector3()
 function allow(p,start,end,upper,soft,weight){
   if(!weight)return
   link.subVectors(end,start)
   radial.subVectors(p,start)
   const h=radial.dot(link)/max(.000001,link.lengthSq())
   if(h<(upper?.13:-.54)||h>1.55)return
   const t=clamp(h)
   radial.addScaledVector(link,-t)
   const r=radial.length(),size=upper?mix(shape.x,shape.y,step(.55,1,t)):profile.z+.006
   if(r>size*2.6)return
   const gate=weight*(upper?step(.13,.34,t):1)
   if(soft>0){
     normal.copy(start).addScaledVector(link,t).applyMatrix4(toChest.value)
     normal.x=normal.z=0
     normal.applyMatrix4(fromChest.value).sub(start).addScaledVector(link,-t).normalize()
     if(t<1){
       link.normalize()
       normal.addScaledVector(link,-link.dot(normal)*step(1,.91,t)*step(-.08,.06,t)).normalize()
     }
     const inside=radial.dot(normal),side=sqrt(max(0,r*r-inside*inside))
     const press=size*1.09-.195*side*side/size-inside
     const influence=step(1.64,1.04,side/size)*step(2.6,1.47,r/size)
     p.addScaledVector(normal,soft*gate*influence*yieldTo(press,.008))
     if(!upper)return
     radial.subVectors(p,start)
     link.subVectors(end,start)
     radial.addScaledVector(link,-clamp(radial.dot(link)/max(.000001,link.lengthSq())))
     const radius=radial.length()
     if(radius<size+.004)p.addScaledVector(radial,gate*yieldTo(size-radius,.004)/max(.001,radius))
     return
   }
   const diff=size-r
   if(diff<=-.004)return
   const b=diff+.004
   p.addScaledVector(radial,gate*step(1.32,1,h)*b*b/max(.004,diff+.008)/max(.007,r))
 }
 return {
   uniforms,
   update(){
     for(const {id,upper,elbow,wrist,axis} of sides){
       upper.copy(world(n['upper_arm'+id]).pos)
       elbow.copy(world(n['forearm'+id]).pos)
       wrist.copy(world(n['hand'+id]).pos)
       axis.subVectors(elbow,wrist).normalize()
       // 贴身短袖的袖山已同身片缝合。肘点收进胸廓范围时才需要额外避让。
       pressure[id==='L'?'x':'y']=step(.167,.116,abs(link.copy(elbow).applyMatrix4(toChest.value).x))
     }
   },
   move(v,arm,amount){
     const strength=abs(arm),pick=arm>0
     if(shape.x){
       const soft=step(.32,.04,strength)
       for(const {id,upper,wrist,elbow}of sides){
         const weight=id==='L'?pressure.x:pressure.y
         if(soft)allow(v,wrist,elbow,false,soft,weight)
         allow(v,upper,elbow,true,soft,weight)
       }
     }
     if(strength<=.18&&!amount)return
     const {axis,wrist}=pick?R:L,retreat=amount*(pick?retractPick.value:1)
     v.addScaledVector(axis,retreat)
     // 袖口退向肘部后，接触的是更粗的前臂。袖里、折边与袖山用同一截面。
     radial.subVectors(v,wrist)
     const along=axis.dot(radial),t=along/d.fore
     radial.addScaledVector(axis,-along)
     const r=radial.length()
     let radius=mix(profile.x,profile.y,step(0,.22,t))
     radius=mix(radius,profile.z,step(.22,.68,t))
     radius=mix(radius,profile.w,step(.82,1,t))
     const gate=step(.12,.41,strength)*step(-.46,-.11,t)*step(1.23,.95,t)
     const dist=radius-r
     const extra=max(0,dist+.005)**2/max(.005,dist+.010)
     const ease=.22*retreat*step(.061,.029,r)
     v.addScaledVector(radial,max(ease,extra*gate)/max(.003,r))
   }
 }
}

export const armUniforms=`
uniform vec2 armPressure;
uniform vec3 retractLeft;
uniform vec3 retractRight;
uniform float foreLength;
uniform float retractPick;
uniform vec4 foreShape;
// xy 上臂截面，z 过肘短袖的上臂长，w 短身体型。
uniform vec4 upperShape;
uniform vec3 upperLeft;
uniform vec3 upperRight;
uniform vec3 wristLeft;
uniform vec3 wristRight;

vec3 allowArm(vec3 p,vec3 a,vec3 b,bool upper,float soft,float weight){
  if(weight==0.)return p;
  vec3 segment=b-a,q=p-a;
  float h=dot(q,segment)/max(.000001,dot(segment,segment));
  if(h<(upper?.13:-.54)||h>1.55)return p;
  float t=clamp(h,0.,1.);
  q-=segment*t;
  float r=length(q);
  float radius=upper ? mix(upperShape.x,upperShape.y,smoothstep(.55,1.,t)) : foreShape.z+.006;
  if(r>2.6*radius)return p;
  float gate=upperShape.z>0.?(upper?smoothstep(.51,.78,t):1.-smoothstep(1.,1.43,h)):
    (upper?smoothstep(.13,.34,t):1.);
  gate*=weight;
  if(soft>0.){
    vec3 center=a+segment*t;
    float y=(toChest*vec4(center,1.)).y;
    vec3 dir=(fromChest*vec4(0.,y,0.,1.)).xyz-center;
    if(t<1.){
      vec3 unit=normalize(segment);
      dir-=unit*dot(dir,unit)*(1.-smoothstep(.91,1.,t))*smoothstep(-.08,.06,t);
    }
    dir/=max(.000001,length(dir));
    float inward=dot(q,dir);
    float side=sqrt(max(0.,r*r-inward*inward));
    float press=radius*1.09-.195*side*side/radius-inward;
    float influence=(1.-smoothstep(1.04,1.64,side/radius))*(1.-smoothstep(1.47,2.6,r/radius));
    float room=press<-.008?0.:press>.008?press:(press+.008)*(press+.008)/.032;
    p+=dir*(soft*gate*influence*room);
    if(!upper)return p;
    q=p-a;
    q-=segment*clamp(dot(q,segment)/max(.000001,dot(segment,segment)),0.,1.);
    float size=length(q),gap=radius-size;
    float extra=gap<-.004?0.:gap>.004?gap:(gap+.004)*(gap+.004)/.016;
    return p+q*(gate*extra/max(.001,size));
  }
  float dr=radius-r;
  if(dr<=-.004)return p;
  float c=dr+.004;
  return p+q*(gate*(1.-smoothstep(1.,1.32,h))*c*c/max(.004,dr+.008)/max(.007,r));
}
`
export const armSolve=`
bool pickSide=sleeveContact.x>0.;
float strength=abs(sleeveContact.x);
vec3 elbowL=wristLeft+foreLength*retractLeft;
vec3 elbowR=wristRight+foreLength*retractRight;
if(upperShape.x>0.){
  vec2 amount=armPressure;
  float soft=1.-smoothstep(.04,.32,strength);
  if(soft>0.)transformed=allowArm(transformed,wristLeft,elbowL,false,soft,amount.x);
  transformed=allowArm(transformed,upperLeft,elbowL,true,soft,amount.x);
  if(soft>0.)transformed=allowArm(transformed,wristRight,elbowR,false,soft,amount.y);
  transformed=allowArm(transformed,upperRight,elbowR,true,soft,amount.y);
}
if (strength>.18||sleeveContact.y>0.) {
  vec3 axis=pickSide?retractRight:retractLeft;
  float retreat=sleeveContact.y*(pickSide?retractPick:1.);
  transformed+=axis*retreat;
  vec3 radial=transformed-(pickSide?wristRight:wristLeft);
  float along=dot(axis,radial);
  radial-=axis*along;
  float r=length(radial),t=along/foreLength;
  float radius=mix(foreShape.x,foreShape.y,smoothstep(0.,.22,t));
  radius=mix(radius,foreShape.z,smoothstep(.22,.68,t));
  radius=mix(radius,foreShape.w,smoothstep(.82,1.,t));
  float gate=smoothstep(.12,.41,strength)*smoothstep(-.46,-.11,t)*(1.-smoothstep(.95,1.23,t));
  float dist=radius-r;
  float extra=pow(max(0.,dist+.005),2.)/max(.005,dist+.010);
  float ease=.22*retreat*(1.-smoothstep(.029,.061,r));
  transformed+=radial*(max(ease,extra*gate)/max(.003,r));
}
`
