// Use one surface for the two sleeve caps and the adjacent shirt panels.
// Shared vertices are matched once at rest, so a folded armpit never
// welds itself shut. Only the local band is written back to the meshes.
import {BufferAttribute,BufferGeometry,Vector3} from 'three'
import {step} from './math.mjs'

const pieces=/^(身片 · (前幅|后幅|肩线|腰身)|肩袖\.[LR])$/
export function bindShirtJoin({d:{k},group},skin,cols){
 const vertices=new Map(),faces=[],seeds=[],attributes=[],rings=[]
 // The baked shirt has ten yoke rows and 108 columns at the waist.
 // Stop before the lower shirt, neck trim and folded cuffs.
 for(const mesh of group.children){
   if(!pieces.test(mesh.name))continue
   const g=mesh.geometry,{position:P,normal:N}=g.attributes,I=(g.userData.controlIndex ?? g.index).array
   const cap=mesh.name.startsWith('肩袖'),collar=mesh.name==='身片 · 肩线'
   const limit=Math.min(P.count,cap?cols*17:mesh.name==='身片 · 腰身'?108*15:P.count)
   const local=[]
   attributes.push([P,N])
   for(let i=0;i<limit;i++){
     const point=new Vector3().fromBufferAttribute(P,i)
     const key=point.toArray().join()
     let v=vertices.get(key)
     if(!v){
       v={point,entries:[],edges:new Map(),dist:Infinity,free:1}
       vertices.set(key,v)
     }
     v.entries.push({g,P,N,i})
     if(collar)v.free=step(2,8,Math.floor(i/(P.count/10)))
     if(cap){
       v.height=Math.sin(i*2*Math.PI/cols)
       v.free*=step(16,10,Math.floor(i/cols))
       if(i<cols){v.dist=0;seeds.push(v)}
     }
     local.push(v)
   }
   if(cap)rings[+(P.getX(0)<0)]=local.slice(0,cols)
   for(let i=0;i<I.length;i+=3){
     const a=local[I[i]],b=local[I[i+1]],c=local[I[i+2]]
     if(!a||!b||!c)continue
     faces.push([a,b,c])
     connect(a,b);connect(b,c);connect(c,a)
   }
 }
 function connect(a,b){
   if(a===b||a.edges.has(b))return
   const length=Math.max(.0006,a.point.distanceTo(b.point)/k)
   a.edges.set(b,length);b.edges.set(a,length)
 }
 // Fade by distance along the cloth, independent of panel tessellation.
 const width=.086,passes=36
 for(let i=0;i<seeds.length;i++){
   const a=seeds[i]
   for(const [b,d]of a.edges){
     const length=a.dist+d
     if(length>=width||length>=b.dist)continue
     b.dist=length
     seeds.push(b)
   }
 }
 const band=[],data=[],index=[]
 function id(v){
   if(v.id!==undefined)return v.id
   v.id=data.length
   const {P,N,i,g}=v.entries[0]
   const side=+(v.point.x<0),ring=rings[side]
   const pit=ring[3*cols/4].point.y,peak=ring[cols/4].point.y
   const height=v.height??(2*(v.point.y-pit)/(peak-pit)-1)
   data.push({P,i,link:skin.weight(g,i),strength:step(width,.016,v.dist),
     normal:new Vector3().fromBufferAttribute(N,i),free:v.free,entries:v.entries,
     side,inside:step(.22,-.72,height),amount:0})
   return v.id
 }
 for(const v of vertices.values())if(v.dist<width)band.push(v)
 for(const v of band)id(v)
 for(const [a,b,c]of faces)if(Math.min(a.dist,b.dist,c.dist)<width)index.push(id(a),id(b),id(c))
 // Weight short edges more to avoid dragging the dense shoulder grid
 // towards the coarser front and back panels.
 const list=[],weights=[],starts=[0]
 for(const v of band){
   let sum=0
   for(const [adj,d]of v.edges){
     list.push(id(adj))
     const w=1/(d+.0015)
     weights.push(w)
     sum+=w
   }
   for(let i=starts.at(-1);i<weights.length;i++)weights[i]/=sum
   starts.push(list.length)
 }
 const count=band.length,indices=new Uint32Array(list),factors=new Float32Array(weights)
 const temp=new BufferGeometry(),pos=new BufferAttribute(new Float32Array(data.length*3),3)
 temp.setAttribute('position',pos);temp.setIndex(index)
 // Let the inside of each armhole crease as the arm closes. The angle
 // between the two incident triangles measures local compression.
 const hinges=rings.map(ring=>{
   const edges=[]
   for(let j=cols/2+4;j<cols-4;j++){
     const a=ring[j],b=ring[j+1]
     const opposite=[...a.edges.keys()].filter(v=>b.edges.has(v))
     if(opposite.length===2)edges.push([a.id,b.id,opposite[0].id,opposite[1].id])
   }
   return edges
 })
 const p=new Vector3(),axis=new Vector3(),left=new Vector3(),right=new Vector3()
 function pinch(edges){
   let sharp=0
   for(const [a,b,c,d]of edges){
     p.fromBufferAttribute(pos,a)
     axis.fromBufferAttribute(pos,b).sub(p).normalize()
     left.fromBufferAttribute(pos,c).sub(p).projectOnPlane(axis).normalize()
     right.fromBufferAttribute(pos,d).sub(p).projectOnPlane(axis).normalize()
     sharp=Math.max(sharp,left.dot(right))
   }
   return step(.47,.77,sharp)
 }
 const copy=new Float32Array(count*3),vector=new Vector3(),base=new Vector3()
 const raw=[]
 for(let i=0;i<count;i++)for(const {P,N,i:j}of data[i].entries){
   raw.push({P,N,j,x:P.getX(j),y:P.getY(j),z:P.getZ(j),u:N.getX(j),v:N.getY(j),w:N.getZ(j)})
 }
 function reset(rest){
   for(const a of raw){
     a.P.setXYZ(a.j,a.x,a.y,a.z)
     a.N.setXYZ(a.j,a.u,a.v,a.w)
   }
   if(rest)for(const [P,N]of attributes)P.needsUpdate=N.needsUpdate=true
 }
 function relax(field,steps,shape){
   for(let pass=0;pass<steps;pass++){
     for(let i=0;i<count;i++){
       let x=0,y=0,z=0
       for(let j=starts[i];j<starts[i+1];j++){
         const a=indices[j]*3,w=factors[j]
         x+=field[a]*w;y+=field[a+1]*w;z+=field[a+2]*w
       }
       const v=data[i],t=shape?v.amount:v.strength*.7,a=i*3
       copy[a]=field[a]+(x-field[a])*t
       copy[a+1]=field[a+1]+(y-field[a+1])*t
       copy[a+2]=field[a+2]+(z-field[a+2])*t
     }
     field.set(copy)
   }
 }
 function fit(){
   for(let j=0;j<data.length;j++){
     const {P,i,link}=data[j]
     vector.fromBufferAttribute(P,i)
     vector.applyMatrix4(link.forward)
     vector.toArray(pos.array,3*j)
   }
   const stress=hinges.map(pinch)
   for(let j=0;j<count;j++){
     const v=data[j]
     v.amount=.83*v.free*v.strength*(1-stress[v.side]*v.inside)
   }
   relax(pos.array,passes,true)
   temp.computeVertexNormals()
   const normal=temp.attributes.normal.array
   relax(normal,10,false)
   for(let j=0;j<count;j++){
     const {link,strength,entries,normal:origin}=data[j]
     if(!link.valid)continue
     vector.fromArray(pos.array,j*3)
     base.fromArray(normal,j*3).normalize()
     vector.applyMatrix4(link.inverse);base.transformDirection(link.inverse)
     const ref=entries[0]
     base.lerp(originVector.fromBufferAttribute(ref.N,ref.i),1-strength).normalize()
     if(base.lengthSq()<.5)base.copy(origin)
     for(const {P,N,i}of entries){
       P.setXYZ(i,vector.x,vector.y,vector.z)
       N.setXYZ(i,base.x,base.y,base.z)
     }
   }
   for(const [P,N]of attributes)P.needsUpdate=N.needsUpdate=true
 }
 const originVector=new Vector3()
 return {reset,fit}
}
