import * as T from 'three'
import { batch,release } from '../../core.js'
import { createGuitar } from '../../guitars.js'
import { v } from './rig.js'
import { tuning } from './fingering.js'
import { boardZ } from '../../stage-access.js'
import { pickFrame,pickThickness } from './picking.js'
import { bridge,nut,stringX,stringZ,stopY,clamp } from './tablature.js'
import { stringMotion,surfaceNormals } from '../instrument-motion.js'

const ring=Math.PI*2
const finish=(color,roughness=.5,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
function mesh(parent,name,geometry,material){
  const m=new T.Mesh(geometry,material)
  m.name=name
  parent.add(m)
  return m
}
function tubes(count,rows,sides){
  const g=new T.BufferGeometry()
  const attr=()=>new T.BufferAttribute(new Float32Array(rows*sides*count*3),3)
  g.setAttribute('position',attr().setUsage(T.DynamicDrawUsage))
  g.setAttribute('normal',attr().setUsage(T.DynamicDrawUsage))
  const idx=[]
  for(let i=0;i<count;i++)for(let j=1;j<rows;j++)for(let k=0;k<sides;k++){
    const a=(i*rows+j-1)*sides+k,b=(i*rows+j-1)*sides+(k+1)%sides
    idx.push(a,a+sides,b,b,a+sides,b+sides)
  }
  g.setIndex(idx)
  return g
}

function strings(parent){
  const ys=Array.from(new Set([bridge,nut,...Array.from({length:63},(_,j)=>bridge+(nut-bridge)*(j+1)/64),
    ...Array.from({length:22},(_,i)=>stopY(i+1))])).sort((a,b)=>a-b)
  const sides=7
  const g=tubes(6,ys.length,sides),{position:p,normal}=g.attributes
  const motion=stringMotion(p,6)
  const wire=finish(0xffead0,.32,.67)
  wire.emissive.setHex(0x423232)
  const m=mesh(parent,'sixth string speaking length',g,wire)
  m.frustumCulled=false
  const ringPoints=Array.from({length:sides},(_,j)=>[Math.cos(j*ring/sides),Math.sin(j*ring/sides)])
  for(let i=0;i<p.count;i++){
    const [x,z]=ringPoints[i%sides]
    normal.setXYZ(i,x,0,z)
  }
  function update(f){
    const n=f.a
    // A bend moves the neighbouring wire with the outside of the pad.
    // Let the next string take up the remaining slack. Both ends stay fixed.
    const bent=f.pressing.find(p=>p.offset>0)
    for(let s=1;s<=6;s++){
      const radius=.00062-(6-s)*.000075
      const stop=f.stops[s],touch=f.touches?.[s]
      const free=!stop&&!touch&&f.ringing?.[s]
      const yStop=free?nut:stop?.note.y??bent?.note.y??touch?.y??n.y
      // A resting pad deflects the idle string only partway to the fret.
      const pressure=stop?.pressure??(touch?touch.depth/(stringZ(yStop)-.00673):0)
      let bend=stop?.offset??0
      if(bent&&!stop&&!free&&s>bent.note.string){
        const gap=stringX(1,yStop)-stringX(2,yStop)
        const beyond=s-bent.note.string-1
        bend=Math.max(0,bent.offset-(gap-.007)-beyond*(gap-.005))
      }
      // A held string in the opening rake survives the pull-offs next to it.
      const held=free||stop?.note
      const ringing=f.state?f.ringing[s]:free||held?.openingStroke!=null&&held!==n&&f.t>=held.time&&f.t<held.time+held.duration
      const second=n.through&&(n.direction==='down'?s===n.string:s===n.lower?.string)
      const elapsed=f.t-(second?n.through:n.time)
      const a=!n.muted&&elapsed>=0&&f.t<n.time+n.duration?.00109*(n.velocity/127)*Math.exp(-9.7*elapsed):0
      const vibrating=s===n.string||s===n.lower?.string||ringing
      const source=f.state?ringing:held
      const fret=ringing?(stop?.note.fret??source.fret):s===n.string?n.fret:n.lower?.fret
      const age=ringing?f.t-source.time:elapsed
      const amplitude=ringing?.00109*(source.velocity/127)*Math.exp(-9.7*age):a
      const phase=vibrating?ring*440*2**((tuning[s-1]+fret-69)/12)*age:0
      const wave=amplitude*Math.sin(phase),partial=amplitude*.28*Math.sin(phase*2.009)
      if(!motion.change(s,yStop,pressure,bend,wave,partial))continue
      const depth=.00673-stringZ(yStop)
      for(let i=0;i<ys.length;i++){
        const y=ys[i]
        const w=(y-bridge)/(yStop-bridge)
        const z0=stringZ(y)
        const shape=yStop===nut?w:Math.min(w,(nut-y)/(nut-yStop))
        const angle=Math.PI*clamp(w)
        const displacement=vibrating?wave*Math.sin(angle)+partial*Math.sin(2*angle):0
        const x=stringX(s,y)-bend*shape+displacement
        const z=z0+depth*shape*pressure+.27*displacement
        const start=((s-1)*ys.length+i)*sides
        for(let j=0;j<sides;j++){
          p.setXYZ(start+j,x+radius*ringPoints[j][0],y,z+radius*ringPoints[j][1])
        }
      }
    }
    motion.finish()
  }
  return {update,mesh:m,ys}
}

function plectrum(parent){
  const outline=new T.Shape()
  outline.moveTo(0,0)
  outline.bezierCurveTo(-.002,.0002,-.010,.014,-.010,.018)
  outline.bezierCurveTo(-.010,.024,.010,.024,.010,.018)
  outline.bezierCurveTo(.010,.014,.002,.0002,0,0)
  const g=new T.ExtrudeGeometry(outline,{depth:pickThickness,bevelThickness:.00012,bevelSize:.00011,
    bevelSegments:2,curveSegments:12}).translate(0,0,-pickThickness/2)
  const pick=mesh(parent,'plectrum',g,finish(0xffb638,.42,.09))
  pick.quaternion.copy(pickFrame)
  return pick
}

// Ribbon topology is constant. The shoulder, both strap locks and the jack
// are live anchors, so this also works when jumping directly to the ending.
function harness(root,bones,route){
  const rows=73,sides=8
  const g=tubes(1,rows,sides)
  const updateNormals=surfaceNormals(g)
  const {position,normal}=g.attributes
  const canvas=[[-.021,0],[-.020,.00165],[.020,.00165],[.021,0],[.020,-.00165],
    [.018,-.00165],[-.018,-.00165],[-.020,-.00165]]
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
  for(let i=0;i<position.count;i++){
    const seam=i%sides
    const c=new T.Color([1,2,5,6].includes(seam)?0x302d34:0x14141d)
    colors.setXYZ(i,c.r,c.g,c.b)
  }
  g.setAttribute('color',colors)
  const mat=finish(0xffffff,.83)
  mat.vertexColors=true;mat.side=T.DoubleSide
  const strap=mesh(root,'strap binding',g,mat)
  strap.frustumCulled=false
  const buckleShape=new T.Shape()
  buckleShape.moveTo(-.024,-.014)
  for(const [x,y] of [[-.024,.014],[.024,.014],[.024,-.014]])buckleShape.lineTo(x,y)
  buckleShape.closePath()
  for(const sign of [1,-1]){
    const slot=new T.Path()
    slot.moveTo(-.0213,sign*.0012)
    slot.lineTo(.0213,sign*.0012);slot.lineTo(.0213,sign*.011);slot.lineTo(-.0213,sign*.011)
    slot.closePath()
    buckleShape.holes.push(slot)
  }
  const buckle=mesh(root,'strap slider',new T.ExtrudeGeometry(buckleShape,{depth:.002,bevelSegments:2,
    bevelSize:.00035,bevelThickness:.00035}).translate(0,0,-.001),finish(0xc0b1a4,.43,.76))
  const endpoint=v(-.248,.042,boardZ)
  const axis=new T.Matrix4()
  const jacket=finish(0x181720,.55)
  const cable=tubes(1,63,sides),cord=mesh(root,'instrument cable',cable,jacket)
  cord.frustumCulled=false
  const cross=Array.from({length:sides},(_,j)=>[Math.cos(ring*j/sides),Math.sin(ring*j/sides)])
  const anchors=Array.from({length:12},()=>v()),path=new T.CatmullRomCurve3(anchors)
  const shoulderOffsets=[v(-.012,-.039,.118),v(-.008,.008,.092),
    v(-.005,.052,.057),v(-.004,.068,.004),v(-.009,.039,-.046),v(-.028,-.053,-.084)]
  // Only the first four anchors move with the jack. The rest lie on the floor or hang above it.
  const wire=[v(),v(),v(),v(),v(-.223,.623,.346),v(-.304,.471,.359),
    v(-.37,.26,.265),v(-.414,.052,.215),v(-.437,.004,.337),
    v(-.373,.003,.436),v(-.311,.017,.406),v(-.282,.042,boardZ),endpoint]
  const line=new T.CatmullRomCurve3(wire)
  const pos=v(),direction=v(),w=v(),a=v(),n=v(),before=v()
  // Match Curve.getTangent's finite difference with reusable sample targets.
  function sample(curve,u){
    curve.getPoint(u,pos)
    curve.getPoint(Math.max(0,u-.0001),before)
    curve.getPoint(Math.min(1,u+.0001),direction).sub(before).normalize()
  }
  function update(f){
    const guitar=(out,x,y,z)=>out.set(x,y,z).applyQuaternion(f.rotation).add(f.origin)
    const shoulder=bones.UpperArmL.p,waist=bones.Hips.p
    guitar(anchors[0],-.048,.44,-.022)
    anchors[1].copy(anchors[0]).lerp(w.set(-.01,-.046,.131).add(shoulder),.57)
    for(let j=0;j<shoulderOffsets.length;j++)anchors[j+2].copy(shoulderOffsets[j]).add(shoulder)
    // Run close to the shirt under the long hair before turning out
    // towards the rear strap button.
    anchors[8].copy(waist).add(w.set(-.08,.177,-.078))
    anchors[9].copy(waist).add(w.set(-.185,.091,-.046))
    guitar(anchors[10],-.047,-.017,-.081)
    guitar(anchors[11],0,-.003,-.022)
    guitar(wire[0],.128,.065,-.023)
    guitar(wire[1],.156,.052,-.023)
    guitar(wire[2],.163,.048,.009)
    guitar(wire[3],.184,.004,.078)
    const shoulderFrame=route?.(anchors,wire,f,shoulder)
    const lockAxis=v(0,1,0).applyQuaternion(f.rotation)
    const backStart=rows*(shoulderFrame ? .58 : .54)
    for(let i=0;i<rows;i++){
      const u=i/(rows-1)
      sample(path,u)
      w.set(1,0,0)
      if(shoulderFrame)w.applyQuaternion(shoulderFrame)
      if(i>backStart)w.copy(a)
      a.copy(w).addScaledVector(direction,-w.dot(direction)).normalize()
      if(shoulderFrame){
        // Roll with the slope of the shoulder and parallel-transport down the back.
        if(i<=backStart)a.applyAxisAngle(direction,.55*T.MathUtils.smoothstep(u,.19,.33))
        // Flatten the leather along the end faces at the two strap pins.
        if(i<14||i>rows-10){
          const pin=i<14?1-T.MathUtils.smoothstep(i,2,14):T.MathUtils.smoothstep(i,rows-10,rows-2)
          w.crossVectors(direction,lockAxis).normalize().multiplyScalar(i<14?1:-1)
          a.lerp(w,pin).normalize()
        }
      }
      n.crossVectors(a,direction)
      if(i===(shoulderFrame ? 17 : 8)){
        buckle.position.copy(pos).addScaledVector(n,shoulderFrame ? .003 : .0023)
        buckle.quaternion.setFromRotationMatrix(axis.makeBasis(a,direction,n))
      }
      const width=Math.min(1,.49+Math.min(u,1-u)*7)
      for(let j=0;j<sides;j++){
        const [x,z]=canvas[j]
        const k=i*sides+j
        w.copy(pos).addScaledVector(a,x*width).addScaledVector(n,z)
        position.setXYZ(k,w.x,w.y,w.z)
      }
    }
    // The rigid slider holds the webbing flat for the height of its slots.
    if(shoulderFrame){
      direction.setFromMatrixColumn(axis,1)
      n.setFromMatrixColumn(axis,2)
      for(let i=13;i<=22;i++)for(let j=0;j<sides;j++){
        const k=i*sides+j
        w.fromBufferAttribute(position,k).sub(buckle.position)
        const fall=1-T.MathUtils.smoothstep(Math.abs(w.dot(direction)),.015,.029)
        w.addScaledVector(n,fall*(canvas[j][1]-.003-w.dot(n))).add(buckle.position)
        position.setXYZ(k,w.x,w.y,w.z)
      }
    }
    position.needsUpdate=true
    updateNormals()
    // A straight plug, a hanging loop and a slack section on the stage floor.
    const attr=cable.attributes
    a.set(1,0,0)
    for(let i=0;i<=62;i++){
      const u=i/62
      sample(line,u)
      a.addScaledVector(direction,-a.dot(direction)).normalize()
      n.crossVectors(a,direction)
      for(let j=0;j<sides;j++){
        const [x,z]=cross[j]
        const k=i*sides+j
        w.copy(a).multiplyScalar(x).addScaledVector(n,z)
        attr.normal.setXYZ(k,w.x,w.y,w.z)
        w.multiplyScalar(i<10?.006:.0043).add(pos)
        attr.position.setXYZ(k,w.x,Math.max(.001,w.y),w.z)
      }
    }
    attr.position.needsUpdate=attr.normal.needsUpdate=true
  }
  return {strap,cord,update}
}
export function blackCustom(root,bones,route){
  const stand=createGuitar('black',true)
  const guitar=stand.children.find(o=>o.userData.instrument==='black')
  guitar.removeFromParent()
  release(stand)
  guitar.position.set(0,0,0);guitar.quaternion.identity()
  const collar=mesh(guitar,'angled jack collar',new T.CylinderGeometry(.008,.008,.019,18),finish(0xd0b689,.37,.69))
  collar.position.set(.143,.058,-.023)
  collar.rotation.z=-2.01
  // Keep the B-string key independent of the static hardware batch.
  const key=route&&guitar.getObjectByName('Treble B tuner')
  if(key){
    guitar.updateMatrixWorld(true)
    const pivot=new T.Group()
    pivot.name='B machine head'
    pivot.position.copy(key.position);pivot.position.z=-.019
    key.position.set(0,0,.019)
    key.parent.add(pivot)
    pivot.add(key)
    guitar.attach(pivot)
    pivot.removeFromParent()
    root.add(batch(guitar))
    guitar.add(pivot)
  }else root.add(batch(guitar))
  const wires=strings(guitar),pick=plectrum(guitar)
  const rest=pick.quaternion.clone()
  const strap=harness(root,bones,route)
  function update(f){
    guitar.position.copy(f.origin)
    guitar.quaternion.copy(f.rotation)
    const p=f.pick
    pick.position.set(p.x,p.y,p.z)
    pick.quaternion.copy(f.turn).multiply(rest)
    wires.update(f)
    strap.update(f)
  }
  return {guitar,wires,pick,strap,update}
}
