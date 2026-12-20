// Check the visible hand skin and the contact probes that still drive it.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {unpack} from '../src/native/binary.js'
import {makeScene} from '../src/model/scene.mjs'
import {createLeadPlayer} from '../src/model/motion/lead-player.mjs'
import {world,fingertip} from '../src/model/motion/kinematics.mjs'
import {liveArrangement} from '../src/performance/ano/set.js'
import {bandPads} from '../src/performance/lead/rig.js'

const data=gunzipSync(readFileSync(new URL('../public/assets/bocchi.bin',import.meta.url)))
const fig=makeScene(T,unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)))
const {rig}=fig.userData.actor
const arr=liveArrangement(),player=createLeadPlayer(fig,arr,new T.Group())
const view=new T.Vector3(-.695,1.398,.673)
const times=[12.65,12.7,31.4,31.45,31.5,31.54,31.6,31.7,60.85,65.23,161.183,194.25,12.7]
if(process.argv.includes('--all'))times.push(...arr.leadPart.filter(n=>n.time<229).map(n=>n.time))
const joints=[1,2,3].map(i=>rig.names['pinky_0'+i+'L'])
const {mesh,group}=player.hands
assert.equal(mesh.skeleton.bones.filter(b=>b.name.includes('Arc')).length,55)
assert.equal(fig.getObjectByName('Nails').visible,false)
assert(mesh.skeleton.bones.some(b=>b.name==='Index01LPad'))
const thumb=mesh.skeleton.bones.find(b=>b.name==='Thumb01L')
const point=new T.Vector3(),joint=new T.Vector3()
let replay
let held=0,partial=0,maxError=0,first
for(const t of times){
  const f=player.sample(t,view),pressure=f.pressing[3].pressure
  const base=thumb.getWorldPosition(point)
  const mcp=mesh.skeleton.bones.find(b=>b.name==='Thumb02L').getWorldPosition(joint)
  assert(mcp.sub(base).normalize().angleTo(new T.Vector3(0,1,0).applyQuaternion(f.thumb.rotation))<1e-5)
  for(const wrist of group.children.slice(1)){
    assert(wrist.geometry.attributes.position.array.every(Number.isFinite))
  }
  if(t===12.7){
    const positions=Array.from({length:128},(_,i)=>mesh.getVertexPosition(i*391,point).toArray())
    if(replay)assert.deepEqual(positions,replay)
    replay=positions
  }
  if(!pressure)continue
  const [a,b,c]=joints.map(j=>world(j).pos),tip=fingertip(rig,'L','pinky')
  const u=b.clone().sub(a),v=c.clone().sub(b),w=tip.clone().sub(c)
  assert(u.cross(v).angleTo(v.cross(w))<1e-4,'Pinky joints disagree at '+t)
  if(t===12.7){
    const now=[a,b,c,tip].flatMap(p=>p.toArray())
    if(first)assert.deepEqual(now,first,'Pinky depends on seek order')
    first=now
  }
  if(pressure<.75){partial++;continue}
  const ref=f.left[3]
  const error=tip.distanceTo(ref.pad.clone().addScaledVector(ref.dir,bandPads[3]))
  assert(error<1e-6,'Fingertip moved at '+t)
  maxError=Math.max(maxError,error)
  held++
}
assert(held&&partial)
console.log({samples:times.length,held,partial,maxErrorMM:maxError*1000})
