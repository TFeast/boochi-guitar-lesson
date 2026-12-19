// Pose-space fairing of the flexor side of a fretting hand. The palm rim is
// welded to the finger, so treating a knuckle as an isolated sphere leaves
// a notch even if its cross-section keeps 100% of its area. Follow the sewn
// longitudinal rail continuously from the palm to the pad, after skinning.
import {BufferAttribute,DynamicDrawUsage} from 'three'
const {sqrt,cos,PI,min,max}=Math
const hypot=(x,y,z)=>sqrt(x*x+y*y+z*z)
const blend=(a,b,u)=>a+(b-a)*u
// The longitudinal strips are sampled from the generated finger path:
// t=.432 and .756 are the bends on the PIP and DIP, not decorative ridges.
const stations=[8,28,44,53],pads=[.00058,.00077,.00042]
function ease(u){u=max(0,min(1,u));return u*u*(3-2*u)}
export function palmarRails(mesh){
 const maps=mesh.userData.handRails?.filter(d=>d.tag==='L')
 if(!maps?.length)return
 const n=mesh.geometry.attributes.position.count
 const normals=new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage)
 const normal=normals.array,active=[],by=new Map(mesh.skeleton.bones.map(b=>[b.name,b]))
 let lo=n,hi=0
 for(const {map} of maps)for(const i of map)if(i>=0){lo=min(lo,i);hi=max(hi,i)}
 const span=hi-lo+1,raw=new Float32Array(3*span),final=new Float32Array(3*span)
 const needs=new Uint8Array(n)
 for(const {tag,digit,map:global} of maps){
  // Attribute ids belong to the whole body; the two CPU scratch buffers
  // contain only this hand. Only gather a rail and its normal stencil.
  const map=Int32Array.from(global,i=>i<0?-1:i-lo)
  const bones=[1,2,3].map(i=>by.get(digit+'_0'+i+tag))
  const rails=[]
  for(let c=0;c<32;c++){
   const cs=cos(2*PI*c/32),weight=max(0,min(1,(cs+.35)/.95))
   if(!weight)continue
   const palm=map[c]>=0,ks=(palm?[-13,21,36,52]:[2,21,36,52]).map(j=>j+16)
   const ids=Array.from({length:73},(_,j)=>map[32*j+c])
   rails.push({weight,c,ks,ids,palm})
   for(let j=ks[0]-3;j<=ks[3]+3;j++){
    const i=ids[j];if(i>=0)needs[lo+i]=1
    for(const n of [(c+31)%32,(c+1)%32]){
     const i=map[32*j+n];if(i>=0)needs[lo+i]=1
    }
   }
  }
  const size=min(1.35,max(.55,bones[1].position.length()/.03))
  for(let h=0;h<3;h++){
   const mid=(stations[h]+stations[h+1])>>1
   for(let c=0;c<32;c++)needs[lo+map[32*(16+mid)+c]]=1
  }
  for(let row=37;row<=51;row++)for(let c=0;c<32;c++)needs[lo+map[32*(16+row)+c]]=1
  active.push({map,bones,rails,size,flex:0})

 }
 // Average proposals at vertices shared by adjacent stitched finger roots.
 const counts=new Uint8Array(span),used=[]
 for(const {rails} of active)for(const {ks,ids,palm} of rails)for(let h=0;h<3;h++)
  for(let j=ks[h]+1;j<ks[h+1];j++){
   if(!palm&&j-16<21)continue
   const i=ids[j];if(!counts[i]++)used.push(i)
  }
 for(const {rails} of active)for(const {ids} of rails)for(let row=9;row<53;row++){
  const i=ids[16+row];if(!counts[i]){counts[i]=1;used.push(i)}
 }
 const centers=new Float64Array(9),segments=new Float64Array(27)
 function evalSide(h,row,k){
  const a=stations[h],b=stations[h+1],u=(row-a)/(b-a),off=9*h+k
  return segments[off]+u*segments[off+3]+4*u*(1-u)*segments[off+6]
 }
 const areaBefore=new Float64Array(52),fill=new Float64Array(52)
 const center={x:0,y:0,z:0}
 function area(map,row){
  const off=32*(16+row),base=3*map[off],x=final[base],y=final[base+1],z=final[base+2]
  let a=0,b=0,c=0
  for(let i=1;i<31;i++){
   const u=3*map[off+i],v=3*map[off+i+1]
   const X=final[u]-x,Y=final[u+1]-y,Z=final[u+2]-z
   const U=final[v]-x,V=final[v+1]-y,W=final[v+2]-z
   a+=Y*W-Z*V;b+=Z*U-X*W;c+=X*V-Y*U
  }
  return .5*hypot(a,b,c)
 }
 const dist=new Float64Array(73),tang=new Float64Array(12)
 const q0={x:0,y:0,z:0},q1={x:0,y:0,z:0}
 // Both points use the same collision envelope. Subtract the pressure
 // already present at the original point; do not double project a contact.
 function probe(x,y,z,zone,shape,limit,neck,cutaway,d){
  d.x=d.y=d.z=0
  if(shape.custom&&y<.461)cutaway(x,y,z,zone,limit(x,y,z),d)
  neck(x+d.x,y+d.y,z+d.z,zone,shape,d)
 }
 function set(i,x,y,z){i=3*(i-lo);raw[i]=final[i]=x;raw[i+1]=final[i+1]=y;raw[i+2]=final[i+2]=z}
 function smooth(T,data,shape,limit,neck,cutaway){
  for(const finger of active){
   const {bones,rails}=finger
   // Keep neutral/rest and very lightly flexed fingers true to their sculpt.
   const angle=max(...bones.map(b=>2*Math.acos(min(1,Math.abs(b.quaternion.w)))))
   let flex=min(1,max(0,(angle-.12)/.6));flex=flex*flex*(3-2*flex)
   finger.flex=flex
   for(const {weight,c,ks,ids,palm} of rails){
    const start=ks[0],end=ks[3]
    const gain=flex*weight
    dist[start]=0
    for(let j=start+1;j<=end;j++){
     const a=ids[j-1]*3,b=ids[j]*3
     dist[j]=dist[j-1]+hypot(raw[b]-raw[a],raw[b+1]-raw[a+1],raw[b+2]-raw[a+2])
    }
    if(dist[end]<1e-6)continue
    for(let h=0;h<4;h++){
     const j=ks[h],i0=ids[h?ks[h-1]:j-3]*3,i1=ids[j]*3,i2=ids[h<3?ks[h+1]:j+3]*3
     let x=raw[i1]-raw[i0],y=raw[i1+1]-raw[i0+1],z=raw[i1+2]-raw[i0+2],l=hypot(x,y,z)||1
     x/=l;y/=l;z/=l
     let X=raw[i2]-raw[i1],Y=raw[i2+1]-raw[i1+1],Z=raw[i2+2]-raw[i1+2];l=hypot(X,Y,Z)||1
     X/=l;Y/=l;Z/=l
     if(!h){X=x;Y=y;Z=z}else if(h<3){X+=x;Y+=y;Z+=z;l=hypot(X,Y,Z)||1;X/=l;Y/=l;Z/=l}
     tang[3*h]=X;tang[3*h+1]=Y;tang[3*h+2]=Z
    }
    for(let h=0;h<3;h++){
     const ja=ks[h],jb=ks[h+1],a=ids[ja]*3,b=ids[jb]*3,L=dist[jb]-dist[ja]
     if(L<1e-7)continue
     for(let j=ja+1;j<jb;j++){
      const along=j-16
      if(!palm&&along<21)continue
      const u=(dist[j]-dist[ja])/L,v=1-u,hh=u*u*(3-2*u),h0=L*u*v*v,h1=-L*u*u*v
      const i=ids[j],k=3*i,x=raw[k],y=raw[k+1],z=raw[k+2]
      let dx=gain*(blend(raw[a],raw[b],hh)+h0*tang[3*h]+h1*tang[3*h+3]-x)
      let dy=gain*(blend(raw[a+1],raw[b+1],hh)+h0*tang[3*h+1]+h1*tang[3*h+4]-y)
      let dz=gain*(blend(raw[a+2],raw[b+2],hh)+h0*tang[3*h+2]+h1*tang[3*h+5]-z)
      if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)>1e-7){
       const zone=along<5?2:along<28?4:5
       probe(x,y,z,zone,shape,limit,neck,cutaway,q0)
       probe(x+dx,y+dy,z+dz,zone,shape,limit,neck,cutaway,q1)
       dx+=q1.x-q0.x;dy+=q1.y-q0.y;dz+=q1.z-q0.z
      }
      const inv=1/counts[i];final[k]+=dx*inv;final[k+1]+=dy*inv;final[k+2]+=dz*inv
     }
    }
   }
  }
  // Sculpt the padded segments independently. Between joints each rail
  // is a chord with ONE broad quadratic offset along its radial direction;
  // no extra shoulder bump and no depression stamped alongside it. Bevel
  // the two intersecting segment curves only in a narrow hinge window.
  for(const {map,rails,flex,size} of active){
   if(!flex)continue
   for(let row=37;row<=51;row++)areaBefore[row]=area(map,row)
   centers.fill(0)
   for(let h=0;h<3;h++){
    const mid=(stations[h]+stations[h+1])>>1
    for(let c=0;c<32;c++){
     const i=3*map[32*(16+mid)+c]
     for(let k=0;k<3;k++)centers[3*h+k]+=final[i+k]/32
    }
   }
   for(const {ids,c} of rails){
    for(let h=0;h<3;h++){
     const a=stations[h],b=stations[h+1],m=(a+b)>>1,off=9*h
     const i=3*ids[16+a],j=3*ids[16+b],mid=3*ids[16+m]
     const X=final[j]-final[i],Y=final[j+1]-final[i+1],Z=final[j+2]-final[i+2]
     const l=hypot(X,Y,Z)||1,x=X/l,y=Y/l,z=Z/l
     const A=final[mid]-centers[3*h],B=final[mid+1]-centers[3*h+1],C=final[mid+2]-centers[3*h+2]
     const dot=A*x+B*y+C*z,U=A-dot*x,V=B-dot*y,W=C-dot*z
     const r=pads[h]*size/(hypot(U,V,W)||1)
     segments[off]=final[i];segments[off+1]=final[i+1];segments[off+2]=final[i+2]
     segments[off+3]=X;segments[off+4]=Y;segments[off+5]=Z
     segments[off+6]=U*r;segments[off+7]=V*r;segments[off+8]=W*r
    }
    // Let the original welded saddle lead into the proximal pad. At the
    // other end the nail and untouched last contact rows are the authority.
    const angular=ease((cos(2*PI*c/32)+.35)/.87)
    for(let row=9;row<53;row++){
     const j=3*ids[16+row],x=final[j],y=final[j+1],z=final[j+2]
     const weight=flex*angular*ease((row-8)/9)*ease((53-row)/4),h=row<28?0:row<44?1:2
     const b=Math.abs(row-28)<=2?28:Math.abs(row-44)<=2?44:0
     let X,Y,Z
     if(b){
      // Hermite blend between the two pad surfaces, matching tangents at
      // the real segment joins. The palmar fold comes from the hinge, not
      // an extra wave sculpted into either phalanx.
      const p=b===28?0:1,w=2.3,u=(row-b+w)/(2*w),v=1-u
      
      for(let k=0;k<3;k++){
       const target=v*v*evalSide(p,b-w,k)+2*u*v*evalSide(p,b,k)+u*u*evalSide(p+1,b+w,k)
       if(k===0)X=target
       else if(k===1)Y=target
       else Z=target
      }
     }else{X=evalSide(h,row,0);Y=evalSide(h,row,1);Z=evalSide(h,row,2)}
     const dx=weight*(X-x),dy=weight*(Y-y),dz=weight*(Z-z)
     if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)<1e-7)continue
     const zone=row<28?4:5
     probe(x,y,z,zone,shape,limit,neck,cutaway,q0)
     probe(x+dx,y+dy,z+dz,zone,shape,limit,neck,cutaway,q1)
     final[j]+=dx+q1.x-q0.x;final[j+1]+=dy+q1.y-q0.y;final[j+2]+=dz+q1.z-q0.z
    }
   }
   // Preserve the successful contact-safe section area in deeply bent
   // distal joints. A tiny smooth support across the whole pad is less
   // visible than a row-by-row cap and does not add an extra shoulder.
   for(let row=37;row<=51;row++){
    const prev=areaBefore[row],now=area(map,row)
    fill[row]=max(0,min(.23,.97*prev/max(1e-8,now)-1))
   }
   for(let row=38;row<=50;row++){
    const off=(16+row)*32,boost=(fill[row-1]+2*fill[row]+fill[row+1])*.25
      *ease((row-37)/3)*ease((51-row)/3)
    if(boost<=1e-5)continue
    center.x=center.y=center.z=0
    for(let c=0;c<32;c++){
     const j=3*map[off+c];center.x+=final[j]/32;center.y+=final[j+1]/32;center.z+=final[j+2]/32
    }
    for(const {c} of rails){
     const j=3*map[off+c],x=final[j],y=final[j+1],z=final[j+2]
     const scale=boost*ease((cos(2*PI*c/32)+.35)/.87)
     const dx=(x-center.x)*scale,dy=(y-center.y)*scale,dz=(z-center.z)*scale,zone=5
     probe(x,y,z,zone,shape,limit,neck,cutaway,q0)
     probe(x+dx,y+dy,z+dz,zone,shape,limit,neck,cutaway,q1)
     final[j]+=dx+q1.x-q0.x;final[j+1]+=dy+q1.y-q0.y;final[j+2]+=dz+q1.z-q0.z
    }
   }
  }
  for(const i of used){
   const k=3*i,j=3*(i+lo),dx=final[k]-raw[k],dy=final[k+1]-raw[k+1],dz=final[k+2]-raw[k+2]
   data[j]+=T[0]*dx+T[4]*dy+T[8]*dz
   data[j+1]+=T[1]*dx+T[5]*dy+T[9]*dz
   data[j+2]+=T[2]*dx+T[6]*dy+T[10]*dz
  }
  for(const {map,rails} of active){
   // The original shader rotated rest normals, not the normals of its
   // displaced pads. Take finite differences of the *final* physical skin.
   for(const {c,ids,ks,palm} of rails)for(let j=ks[0]+1;j<ks[3];j++){
    if(!palm&&j<25)continue
    const i=(lo+ids[j])*3,pm=ids[j-1]*3,pp=ids[j+1]*3
    const cm=map[32*j+(c+31)%32]*3,cp=map[32*j+(c+1)%32]*3
    if(cm<0||cp<0)continue
    const X=final[pp]-final[pm],Y=final[pp+1]-final[pm+1],Z=final[pp+2]-final[pm+2]
    const U=final[cp]-final[cm],V=final[cp+1]-final[cm+1],W=final[cp+2]-final[cm+2]
    const x=Y*W-Z*V,y=Z*U-X*W,z=X*V-Y*U,L=hypot(x,y,z)
    if(L>1e-12){normal[i]=(T[0]*x+T[4]*y+T[8]*z)/L;normal[i+1]=(T[1]*x+T[5]*y+T[9]*z)/L;normal[i+2]=(T[2]*x+T[6]*y+T[10]*z)/L}
   }
  }
  normals.clearUpdateRanges();normals.addUpdateRange(3*lo,3*(hi-lo+1));normals.needsUpdate=true
 }
 return {normals,needs,set,smooth}
}
