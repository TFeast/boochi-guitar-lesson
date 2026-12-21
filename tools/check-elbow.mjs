import assert from 'node:assert/strict'
import { Vector3 } from 'three'

// Capture the rest buffers before playback, then measure the rendered
// surfaces after both skinning and contact with the instrument.
export function watchElbow(fig) {
  const left=watchArm(fig,'L'),right=watchArm(fig,'R')
  return sample=>{left(sample);right(sample)}
}

function watchArm(fig,id) {
  const {d,rig} = fig.userData.actor
  const skin = fig.getObjectByName('Skin')
  const {position,normal} = skin.geometry.attributes
  const [lo,hi] = d.bodyRanges['arm'+id]
  const cols = 80, rows = (hi-lo)/cols
  // Map the original 70-ring measurements to the same arm stations at each LOD.
  const ring = n => Math.round((n+1)*rows/70)-1
  const pivot = lo+ring(40)*cols
  const arm = attr => attr.array.subarray(3*lo,3*hi)
  const rest = [position,normal].map(attr => arm(attr).slice())
  const joint = name => rig.names[name].getWorldPosition(new Vector3())
  return sample => {
    let first
    const times=id==='L'?[29,28.9,29.35,29.62,29.96,31,176.57,202,20,29]:
      [29,0,12.7,20,31,65,153,176.57,205,220,29]
    for (const t of times) {
      const {instrument}=sample(t)
      const straight=id==='L' && t===20
      const toGuitar=instrument.matrixWorld.clone().invert()
      for (const [k,attr] of [position,normal].entries()) {
        const current = arm(attr)
        if (straight) assert.deepEqual(current,rest[k],'straight arm did not recover')
        // The taper now covers the proximal forearm. Keep the wrist and
        // wristband rings (the first 100–142 mm from the pivot) untouched.
        assert.deepEqual(current.subarray(0,3*ring(13)*cols),rest[k].subarray(0,3*ring(13)*cols),'wrist changed')
        assert.deepEqual(current.subarray(3*ring(57)*cols),rest[k].subarray(3*ring(57)*cols),'upper arm changed')
      }
      if (straight) continue
      for (const attr of [position,normal])
        assert.ok(attr.updateRanges.some(r=>r.start<=pivot*3 && r.start+r.count>pivot*3),id+' elbow missing GPU update')
      const e = joint('forearm'+id)
      const u = e.clone().sub(joint('upper_arm'+id)).normalize()
      const v = joint('hand'+id).sub(e).normalize()
      const inner = v.clone().sub(u).normalize(), hinge = u.cross(v).normalize()
      // Measure each posed cross-section against the elbow-to-wrist axis.
      // A rounded crease alone used to leave a 5.1 mm bow at 29 seconds.
      const p = new Vector3(), center = new Vector3()
      for (let r=ring(13);r<=ring(33);r++) {
        center.set(0,0,0)
        for (let j=0;j<cols;j++) {
          center.add(skin.getVertexPosition(lo+r*cols+j,p).applyMatrix4(skin.matrixWorld))
          if(id==='R'){
            p.applyMatrix4(toGuitar)
            if(p.x>=-.162 && p.x<-.08 && p.y>.05 && p.y<.20)
              assert.ok(p.z>0,'picking arm penetrated guitar at '+t)
          }
        }
        const offset=center.divideScalar(cols).sub(e).cross(v).length()
        assert.ok(offset<.0018,'bowed forearm at '+t+' ring '+r)
      }
      const depth = [], width = []
      let worst = 0
      for (let j=0;j<cols;j++) {
        let last,prev
        for (let r=-Math.round(9*rows/70);r<=Math.round(9*rows/70);r++) {
          const i = pivot+j+r*cols
          const p = skin.getVertexPosition(i,new Vector3()).applyMatrix4(skin.matrixWorld).sub(e)
          if (!r) { depth.push(p.dot(inner)); width.push(p.dot(hinge)) }
          const delta = last && p.clone().sub(last)
          if (prev) worst=Math.max(worst,prev.angleTo(delta))
          assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<.001)
          prev=delta
          last=p
        }
      }
      assert.ok(worst*rows/70<(id==='R'?13:12)*Math.PI/180,'sharp '+id+' elbow fold at '+t)
      if (t===29) {
        const pit=Math.max(...depth),tip=-Math.min(...depth),span=Math.max(...width)-Math.min(...width)
        assert.ok(pit>.031 && pit<.036 && tip>.028 && tip<.032,'collapsed or overfilled elbow')
        const target=id==='L'?.0528:.0521
        assert.ok(Math.abs(span-target)<.0005,'elbow width changed')
        const state=[position,normal].map(attr=>arm(attr).slice())
        if (first) assert.deepEqual(state,first,'elbow depends on seek history')
        first=state
      }
    }
    console.log('✓ '+id+' arm: shaft alignment, fold, thickness, extension and repeat seek')
  }
}
