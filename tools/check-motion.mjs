// Exercise the same model, chart and pose solver as the player, without WebGL.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../src/native/binary.js'
import { makeScene } from '../src/model/scene.mjs'
import { createLeadPlayer } from '../src/model/motion/lead-player.mjs'
import { fingertip } from '../src/model/motion/kinematics.mjs'
import { liveArrangement } from '../src/performance/ano/set.js'
import { fretWire, stringX } from '../src/performance/lead/fingering.js'
import { viewById } from '../src/app/views.js'
import { checkHarness } from './check-harness.mjs'
import { watchSleeves } from './check-sleeves.mjs'
import { watchElbow } from './check-elbow.mjs'

const packed=gunzipSync(readFileSync(new URL('../public/assets/bocchi.bin',import.meta.url)))
const fig=makeScene(T,unpack(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength)))
const actor=fig.userData.actor, skin=fig.getObjectByName('Skin')
const checkSleeves=watchSleeves(fig)
const checkElbow=watchElbow(fig)
const player=createLeadPlayer(fig,liveArrangement(),new T.Group())
const sample=t=>player.sample(t,new T.Vector3(-.695,1.398,.673))
const rails=actor.rig.handRails.filter(h=>h.tag==='L')
assert.equal(rails.length,4)
const ids=rails.flatMap(({map}) => Array.from(map).filter((i,j)=>i>=0&&j%23===0))
let first,actualNote=false,maxError=0,hitCount=0
for(const t of [9,0,14.98,22.938,61.341,120,153.22,158.15,175,219.22,228.9,9]){
  const f=sample(t)
  const {gripOffset,gripSurfaceNormal}=skin.geometry.attributes
  assert.ok(gripOffset&&gripSurfaceNormal&&fig.getObjectByName('刀褶裙 · 连续回折与内摆'))
  const world=new T.Vector3()
  const pts=ids.map(i=>{
    const base=skin.geometry.attributes.position
    const p=skin.applyBoneTransform(i,world.fromBufferAttribute(base,i)).toArray()
    assert.ok(p.every(Number.isFinite), 'nonfinite hand vertex at '+t)
    return p
  })
  assert.ok(ids.some(i=>Math.hypot(gripOffset.getX(i),gripOffset.getY(i),gripOffset.getZ(i))>.0001))
  assert.ok(ids.some(i=>gripSurfaceNormal.getX(i)**2+gripSurfaceNormal.getY(i)**2+gripSurfaceNormal.getZ(i)**2>.8))
  if(t===9){if(first)assert.deepEqual(pts,first,'pose depends on seek history');else first=pts}
  for(const c of f.contacts){
    const tip=fingertip(actor.rig,c.side,c.digit)
    const err=tip.distanceTo(c.target)
    maxError=Math.max(maxError,err);hitCount++
    assert.ok(err<.0015,`tip missed target: ${c.side} ${c.digit} at ${t}`)
    if(t===153.22&&c.side==='L'&&c.digit==='index'){
      // The tab calls for the first (high E) string at fret 14. Check the
      // actual model fingertip relative to the actual guitar, not a cached target.
      const P=f.instrument.worldToLocal(tip.clone()),n=f.pressing[0].note
      assert.equal(n.string,1);assert.equal(n.fret,14)
      assert.ok(P.y>fretWire(14)&&P.y<fretWire(13),'wrong fret')
      assert.ok(Math.abs(P.x-stringX(1,P.y))<(stringX(1,P.y)-stringX(2,P.y))/2,'wrong string')
      actualNote=true
    }
  }
}
assert.ok(actualNote)

// An absolute horizontal span used to crop the head and feet out of camera 7.
// Project real animated extremities in both portrait and landscape panels.
for(const t of [0,153.22,205]){
  sample(t)
  const points=[]
  fig.traverse(m=>{
    if(!m.isSkinnedMesh || !['hair','shoes'].includes(m.userData.part))return
    const a=m.geometry.index
    for(let j=0;j<a.count;j+=101)
      points.push(m.getVertexPosition(a.getX(j),new T.Vector3()).applyMatrix4(m.matrixWorld))
  })
  assert.ok(points.length>100)
  for(const aspect of [.6,1.72,2.4]){
    const frame=viewById('angle').frame({aspect,height:actor.d.h,pelvis:actor.rig.names.pelvis.getWorldPosition(new T.Vector3())})
    const cam=new T.PerspectiveCamera(frame.fov,aspect,.011,15)
    const distance=frame.span/aspect/(2*Math.tan(frame.fov*Math.PI/360))
    cam.up.copy(frame.up);cam.position.copy(frame.target).addScaledVector(frame.dir.clone().normalize(),distance)
    cam.lookAt(frame.target);cam.updateMatrixWorld()
    for(const p of points){const q=p.clone().project(cam);assert.ok(Math.abs(q.x)<1 && Math.abs(q.y)<1,'camera 7 cropped hair or shoes')}
  }
}
checkSleeves(sample)
checkElbow(sample)
for(const t of [9,20,31,157.5,160,162.5,221])checkHarness(fig,sample(t))
console.log(`✓ v4: 12 seeks, ${hitCount} targeted fingertips, max error ${(maxError*1e3).toFixed(4)} mm; high E / fret 14 and repeat-seek geometry verified`)
