// The figure and the calibration skeleton share shoulder, elbow and wrist
// centres, but neither finger pivots nor skin weights. The playing hands keep
// their own bind space so the solved joints can drive them directly.
import {Bone,BufferAttribute,BufferGeometry,DetachedBindMode,DoubleSide,Group,Matrix4,
  MeshStandardMaterial,Skeleton,SkinnedMesh,Vector3,DynamicDrawUsage} from 'three'
import {unzlibSync} from 'three/addons/libs/fflate.module.js'
import {knucklePose} from './knuckles.js'
import data from './live-hands.json' with {type:'json'}

function unpack(text,Type){
  const s=atob(text),bytes=new Uint8Array(s.length)
  for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i)
  const result=unzlibSync(bytes)
  return new Type(result.buffer,result.byteOffset,result.byteLength/Type.BYTES_PER_ELEMENT)
}

function skinMesh(geometry,skeleton,material){
  const mesh=new SkinnedMesh(geometry,material)
  mesh.frustumCulled=false
  mesh.bindMode=DetachedBindMode
  mesh.bind(skeleton,new Matrix4())
  return mesh
}

function liveSurface(b,material){
  // The calibration table omits the auxiliary rotations.
  // Restore the same five intermediate samples per joint.
  const table={...b},helpers=[],joints=new Set(),bones=[],inverses=[]
  for(const [name,inverse] of data.bones){
    const key=name.replace(/(?:Arc\d+|Pad)$/,'')
    if(key!==name){
      const source=b[key],bone=source.bone.clone(false)
      bone.name=name
      source.bone.parent.add(bone)
      helpers.push(bone)
      joints.add(source)
      table[name]={name,bone}
    }
    bones.push(table[name].bone)
    inverses.push(new Matrix4().fromArray(inverse))
  }
  const pose=knucklePose(table)
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(unpack(data.position,Float32Array),3))
  g.setAttribute('normal',new BufferAttribute(unpack(data.normal,Int16Array),3,true))
  g.setAttribute('color',new BufferAttribute(unpack(data.color,Uint8Array),3,true))
  g.setAttribute('skinIndex',new BufferAttribute(unpack(data.joints,Uint8Array),4))
  g.setAttribute('skinWeight',new BufferAttribute(unpack(data.weights,Uint16Array),4,true))
  g.setIndex(new BufferAttribute(unpack(data.index,Uint16Array),1))
  const mesh=skinMesh(g,new Skeleton(bones,inverses),material)
  mesh.name='Live · 双手与指甲'
  mesh.userData.glassGrip=true
  return {mesh,update(){
    for(const joint of joints)pose(joint)
    b.Root.bone.updateMatrixWorld(true)
  },dispose(){for(const bone of helpers)bone.removeFromParent()}}
}

function boundary(edges){
  const next=new Map(edges.values()),loop=[]
  let i=next.keys().next().value
  while(next.has(i)){
    loop.push(i)
    const last=i
    i=next.get(last)
    next.delete(last)
  }
  if(i!==loop[0]||loop.length!==edges.size||loop.length<3)throw Error('Invalid wrist boundary')
  return loop
}

// Cut between two complete forearm rows, behind the wrist weights.
// Derive both loops from the triangles, independently of vertex order.
function figureCut(skin){
  const {bones,boneInverses}=skin.skeleton,g=skin.geometry
  const {position:p,skinIndex:j}=g.attributes,side=new Uint8Array(p.count)
  const at=name=>new Vector3().setFromMatrixPosition(boneInverses[bones.findIndex(b=>b.name===name)].clone().invert())
  const wrist=new Vector3()
  for(const [k,{id}] of data.sides.entries()){
    const w=at('hand'+id),dir=w.clone().sub(at('forearm'+id)).normalize()
    const matches=bones.map(b=>b.name.endsWith(id)&&/^(hand|forearm|thumb|index|middle|ring|pinky)/.test(b.name))
    for(let i=0;i<p.count;i++)if(matches[j.getX(i)]&&wrist.fromBufferAttribute(p,i).sub(w).dot(dir)>-.032)side[i]=k+1
  }
  const index=g.index,full=g.userData.fullCount,tri=index.array
  const count=full??tri.length,keep=[],edges=[new Map(),new Map()]
  for(let k=0;k<count;k+=3){
    const tag=side[tri[k]]||side[tri[k+1]]||side[tri[k+2]]
    if(!tag){keep.push(tri[k],tri[k+1],tri[k+2]);continue}
    const edge=edges[tag-1]
    for(let f=0;f<3;f++){
      const a=tri[k+f],b=tri[k+(f+1)%3]
      if(side[a]||side[b])continue
      if(!edge.delete(b*p.count+a))edge.set(a*p.count+b,[a,b])
    }
  }
  const loops=edges.map(boundary),trimmed=new BufferAttribute(tri.constructor.from(keep),1)
  const saved={...g.drawRange}
  // A distant LOD uses a different ring. Keep the full cut for this panel.
  delete g.userData.fullCount
  g.setIndex(trimmed)
  g.setDrawRange(0,trimmed.count)
  return {loops,restore(){
    g.setIndex(index)
    if(full!=null)g.userData.fullCount=full
    g.setDrawRange(saved.start,saved.count)
  }}
}

function pointReader(mesh){
  const p=mesh.geometry.attributes.position
  return (i,v)=>mesh.applyBoneTransform(i,v.fromBufferAttribute(p,i))
}

// The two forearms share an axis but distribute roll differently. Stitch
// the actual deformed rings each frame, matching their closest phase so
// a wrist turn cannot wind the strip around the arm.
function wristStrip(skin,outer,readArm,live,inner,material){
  const readHand=pointReader(live),a=outer.length,b=inner.length,n=a+b
  const points=Array.from({length:n},()=>new Vector3())
  const g=new BufferGeometry(),position=new BufferAttribute(new Float32Array(3*n),3)
  const color=new BufferAttribute(new Float32Array(3*n),3)
  const indices=new BufferAttribute(new Uint32Array(3*n),1)
  const weights=new BufferAttribute(new Float32Array(4*n),4)
  const v=new Vector3()
  for(let i=0;i<n;i++){
    if(i<a)v.fromBufferAttribute(skin.geometry.attributes.color,outer[i])
    else v.fromBufferAttribute(live.geometry.attributes.color,inner[i-a])
    color.setXYZ(i,v.x,v.y,v.z)
    weights.setX(i,1)
  }
  g.setAttribute('position',position.setUsage(DynamicDrawUsage))
  g.setAttribute('color',color)
  g.setAttribute('skinIndex',new BufferAttribute(new Uint8Array(4*n),4))
  g.setAttribute('skinWeight',weights)
  g.setIndex(indices.setUsage(DynamicDrawUsage))
  const mesh=skinMesh(g,new Skeleton([new Bone()]),material)
  mesh.name='Live · 腕口'
  const from=new Vector3(),to=new Vector3(),ray=new Vector3(),tmp=new Vector3()
  function triangle(face,x,y,z){
    indices.array[3*face]=x
    indices.array[3*face+1]=y
    indices.array[3*face+2]=z
  }
  function update(){
    from.setScalar(0);to.setScalar(0)
    for(let i=0;i<a;i++)from.add(readArm(outer[i],points[i]))
    for(let i=0;i<b;i++)to.add(readHand(inner[i],points[a+i]))
    from.divideScalar(a);to.divideScalar(b)
    for(let i=0;i<n;i++)points[i].toArray(position.array,i*3)
    ray.subVectors(points[0],from).normalize()
    let offset=0,best=-Infinity
    for(let i=0;i<b;i++){
      const dot=ray.dot(tmp.subVectors(points[a+i],to).normalize())
      if(dot>best){offset=i;best=dot}
    }
    // Nearest-edge greed can walk all the way around a tilted ring
    // before leaving the first vertex of the other one.
    for(let i=0,j=0;i+j<n;){
      const l=i%a,r=a+(offset+j)%b,ln=(i+1)%a,rn=a+(offset+j+1)%b
      if((i+.5)*b<(j+.5)*a){
        triangle(i+j,l,ln,r)
        i++
      }else{
        triangle(i+j,l,rn,r)
        j++
      }
    }
    position.needsUpdate=indices.needsUpdate=true
    g.computeVertexNormals()
  }
  return {mesh,update}
}

export function liveHands(figure,parent,b,readArm){
  const skin=figure.getObjectByName('Skin'),nails=figure.getObjectByName('Nails')
  const cut=figureCut(skin),visible=nails.visible
  nails.visible=false
  const group=new Group()
  group.name='主音吉他 · Live 双手'
  const material=new MeshStandardMaterial({name:'Live 肤色',vertexColors:true,roughness:.58,side:DoubleSide})
  const live=liveSurface(b,material)
  group.add(live.mesh)
  const strips=data.sides.map(({loop},i)=>wristStrip(skin,cut.loops[i],readArm??pointReader(skin),live.mesh,loop,material))
  for(const strip of strips)group.add(strip.mesh)
  parent.add(group)
  return {group,mesh:live.mesh,rig:b,update(){
    live.update()
    for(const strip of strips)strip.update()
  },restore(){
    cut.restore()
    nails.visible=visible
    live.dispose()
    group.removeFromParent()
    for(const mesh of group.children){mesh.geometry.dispose();mesh.skeleton.dispose()}
    live.mesh.material.dispose()
  }}
}
