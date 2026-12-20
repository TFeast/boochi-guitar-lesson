// The baked short sleeve consists of a cap and three turned/stitch/rib trims.
// Numbers below are the maximum change in bind-space position (mm) measured
// from the reference performance. A skinned static mesh would read zero.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'

const panels = ['R','L'].flatMap(side =>
  ['肩袖','短袖 · 回折','短袖 · 缝线','短袖 · 罗纹'].map(name => name + '.' + side))
const frames = [
  [9,     [27.508,10.796,7.154,5.520,18.199,4.236,2.042,1.204]],
  [83.12, [27.688,10.888,7.222,5.579,18.824,4.446,2.153,1.270]],
  [221,   [28.892,10.740,7.089,5.457,24.292,5.605,2.762,1.646]]
]

const N = 52
const read = (mesh,i,attr) => new Vector3().fromBufferAttribute(mesh.geometry.attributes[attr],i)
const placed = (mesh,i) => mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld)

// The inlet can now move with the shirt. Match each twin before playback
// and check the actual rendered boundary after skinning and guitar contact.
function watchShirt(group) {
  const body = new Map(), pairs = []
  for (const m of group.children.filter(m=>/^身片 · (前幅|后幅|肩线|腰身)$/.test(m.name))) {
    for (let i=0; i<m.geometry.attributes.position.count; i++) {
      const key = read(m,i,'position').toArray().join()
      if (!body.has(key)) body.set(key,[])
      body.get(key).push([m,i])
    }
  }
  for (const side of ['R','L']) {
    const cap = group.getObjectByName('肩袖.'+side)
    for (let i=0; i<N; i++) {
      const twins = body.get(read(cap,i,'position').toArray().join())
      assert.ok(twins?.length,cap.name+' has an open seam at '+i)
      for (const [m,j] of twins) pairs.push([cap,i,m,j])
    }
  }
  return time => {
    for (const [cap,i,m,j] of pairs) {
      const label = cap.name+' at '+time+'s, column '+i
      assert.ok(placed(cap,i).distanceTo(placed(m,j))<1e-6,label+' split')
      for (const a of ['normal','color'])
        assert.ok(read(cap,i,a).distanceTo(read(m,j,a))<1e-5,label+' discontinuous '+a)
    }
    const {upper_armR,forearmR} = group.userData.actor.rig.names
    const origin = upper_armR.getWorldPosition(new Vector3())
    const axis = forearmR.getWorldPosition(new Vector3()).sub(origin).normalize()
    const up = new Vector3(0,1,0).projectOnPlane(axis).normalize()
    for (const name of panels.slice(0,4)) {
      const m = group.getObjectByName(name), count = m.geometry.attributes.position.count
      const points = Array.from({length:count},(_,i)=>placed(m,i).sub(origin))
      if (name==='肩袖.R') {
        const height = p=>p.dot(up)
        const rise = Math.max(...points.map(height))-Math.max(...points.slice(-N).map(height))
        assert.ok(rise<.006,'puffed sleeve at '+time+'s')
      }
      // Check each row of the visible band separately, including the wrap.
      const start = name==='肩袖.R' ? count-N : 0
      for (let j=start; j<count; j+=N) {
        const ring = points.slice(j,j+N)
        const along = ring.map(p=>p.dot(axis))
        if (name!=='短袖 · 回折.R')
          assert.ok(Math.max(...along)-Math.min(...along)<.001,name+' wavy edge at '+time+'s')
        ring.forEach((p,i)=>{
          const bend = ring[(i+1)%N].clone().add(ring[(i+N-1)%N]).addScaledVector(p,-2)
          assert.ok(bend.length()<.0015,name+' folded back at '+time+'s')
        })
      }
    }
  }
}

function distance(a,b) {
  let max = 0
  for (let j = 0; j < a.length; j += 3)
    max = Math.max(max, Math.hypot(a[j]-b[j],a[j+1]-b[j+1],a[j+2]-b[j+2]))
  return max
}

// Call before playback; run the returned check with the same sample() used
// by the lesson. Everything it measures comes from the shipped model.
export function watchSleeves(group) {
  const checkShirt = watchShirt(group)
  const tracks = panels.map(name => {
    const {position,normal} = group.getObjectByName(name).geometry.attributes
    return {name,position,normal,rest: position.array.slice()}
  })
  return sample => {
    let firstPose
    for (const [time,gold] of [...frames,[31],[160],[176.57],frames[0]]) {
      sample(time)
      checkShirt(time)
      tracks.forEach(({name,position,normal,rest},i) => {
        const raw = position.array, peak = 1000*distance(raw,rest)
        if (gold) assert.ok(Math.abs(peak-gold[i]) < .06, name+' at '+time+'s: '+peak+' mm')
        assert.ok(normal.array.every(Number.isFinite),name+' has nonfinite normals')
        if (time === frames[0][0] && firstPose) {
          assert.ok(distance(raw,firstPose[i][0])<2e-6,name+' changed on seek')
          assert.ok(distance(normal.array,firstPose[i][1])<1e-4,name+' normals changed on seek')
        }
      })
      if (!firstPose) firstPose = tracks.map(({position,normal})=>[position.array.slice(),normal.array.slice()])
    }
  }
}
