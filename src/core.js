import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const pi=Math.PI, tau=2*pi, V=(...v)=>new T.Vector3(...v)
export const signs=[-1,1]
export function random(seed){
  let state=seed|0
  return ()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
}
export function place(parent,child,x=0,y=0,z=0,angle=0) {
  child.position.set(x,y,z)
  child.rotation.y=angle
  parent.add(child)
  return child
}
export function group(p,name,...args){
  const g=new T.Group()
  g.name=name
  return place(p,g,...args)
}
export function mat(color,roughness=.55,metalness=.1,extra={}){
  return new T.MeshStandardMaterial({color,roughness,metalness,...extra})
}
export function basic(color,intensity=1,map=null){
  return new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity),map})
}
export const black=mat(0x111019,.67), iron=mat(0x35323a,.38,.62), steel=mat(0xaaa6a4,.3,.79), red=mat(0xb32926,.39,.45), rubber=mat(0x101016,.68,0), brass=mat(0xc38b48,.3,.65)
export function mesh(p,geo,m,x=0,y=0,z=0){
  const obj=place(p,new T.Mesh(geo,m),x,y,z)
  obj.receiveShadow=obj.castShadow=!m.transparent&&!m.isMeshBasicMaterial&&!m.isShaderMaterial
  return obj
}
const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry()
export function box(p,m,w,h,d,x,y,z,r=0){
  if(r)return mesh(p,new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z)
  const b=mesh(p,cube,m,x,y,z)
  b.scale.set(w,h,d)
  return b
}
export function card(p,m,w,h,x,y,z,rx=0,ry=0){
  const q=mesh(p,plane,m,x,y,z)
  q.scale.set(w,h,1)
  q.rotation.set(rx,ry,0)
  q.castShadow=false
  return q
}
const up=V(0,1,0),pipes=new Map()
export function rod(p,m,a,b,r,t=r,n=12){
  const dir=V(...b).sub(V(...a)),pos=V(...a).addScaledVector(dir,.5)
  if(!pipes.has(n))pipes.set(n,new T.CylinderGeometry(1,1,1,n))
  const tube=mesh(p,r===t?pipes.get(n):new T.CylinderGeometry(t/r,1,1,n),m,...pos)
  tube.scale.set(r,dir.length(),r)
  tube.quaternion.setFromUnitVectors(up,dir.normalize())
  return tube
}
export function wire(p,m,points,r=.006,n=0,rad=6,loop=false){
  const path=new T.CatmullRomCurve3(points.map(x=>V(...x)),loop)
  return mesh(p,new T.TubeGeometry(path,n||points.length*5,r,rad,loop),m)
}
export function paint(w,h,draw,repeat=false,linear=false){
  const c=typeof document==='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  const t=new T.CanvasTexture(c)
  if(!linear)t.colorSpace=T.SRGBColorSpace
  if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=8
  return t
}
export function sign(p,text,w,h,x,y,z,bg='#101115',fg='#ffefcd',lit=0,font='900 152px Arial'){
  const map=paint(Math.round(192*w/h),192,(c,W)=>{
    c.fillStyle=bg;c.fillRect(0,0,W,192)
    c.font=font;c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg
    c.fillText(text,W/2,105,W*.92)
  })
  return card(p,lit?basic(0xffffff,lit,map):mat(0xffffff,.62,0,{map}),w,h,x,y,z)
}
export function gradient(stops){
  return paint(128,128,c=>{
    let g=c.createRadialGradient(64,64,0,64,64,64)
    for(let [f,v] of stops) g.addColorStop(f,'rgba(255,255,255,'+v+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
}
let contact
export function occlusion(p,x,z,w,d,angle=0,y=.002){
  contact??=new T.MeshBasicMaterial({map:gradient([[0,1],[.4,.9],[.72,.39],[1,0]]),color:0x090613,transparent:true,opacity:.86,depthWrite:false})
  const q=card(p,contact,w,d,x,y,z,-pi/2)
  q.rotation.z=angle
  q.renderOrder=1
  q.name='Contact'
  return q
}
// Bake the static hierarchy in subassembly-local space. Keep separate nodes for
// instruments and fixtures, but collapse hundreds of screws into one draw call.
export function batch(root){
  root.updateWorldMatrix(true,true)
  const inv=root.matrixWorld.clone().invert(), sets=new Map()
  root.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||o.material.isShaderMaterial||Array.isArray(o.material))return
    const m=o.material
    const key=[m.id,!!o.castShadow,!!o.receiveShadow,o.renderOrder].join('/')
    if(!sets.has(key))sets.set(key,[])
    sets.get(key).push(o)
  })
  for(const items of sets.values()){
    const first=items[0]
    if(items.length<2)continue
    const indexed=items.some(o=>o.geometry.index)
    const attrs=Object.entries(first.geometry.attributes)
    if(!first.geometry.attributes.position||items.some(({geometry:{attributes}})=>
      Object.keys(attributes).length!==attrs.length||attrs.some(([name,a])=>{
        const b=attributes[name]
        return !b||a.itemSize!==b.itemSize||a.normalized!==b.normalized||
          a.array.constructor!==b.array.constructor||a.gpuType!==b.gpuType
      })
    ))continue
    const merged=mergeGeometries(items.map(o=>{
      const copy=o.geometry.clone()
      // A non-indexed rounded part should not expand every tube in its batch.
      if(indexed&&!copy.index){
        const n=copy.attributes.position.count
        const index=n>65535?new Uint32Array(n):new Uint16Array(n)
        for(let i=0;i<n;i++)index[i]=i
        copy.setIndex(new T.BufferAttribute(index,1))
      }
      return copy.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
    }))
    if(!merged)continue
    const out=mesh(root,merged,first.material)
    out.name=first.material.name||first.name||root.name+' • '+items.length
    out.renderOrder=first.renderOrder
    out.castShadow=first.castShadow
    out.receiveShadow=first.receiveShadow
    items.forEach(o=>o.removeFromParent())
  }
  function prune(n){
    for(const c of [...n.children]){
      if(!c.isGroup)continue
      prune(c)
      if(!c.children.length)c.removeFromParent()
    }
  }
  prune(root)
  return root
}
export function release(root){
  const assets=new Set()
  root.traverse(o=>{
    if(o.geometry)assets.add(o.geometry)
    if(o.shadow)o.shadow.dispose()
    if(o.material)for(const m of [o.material].flat()){
      assets.add(m)
      for(const t of Object.values(m))if(t?.isTexture)assets.add(t)
    }
  })
  assets.forEach(asset=>asset.dispose())
  root.removeFromParent()
}

