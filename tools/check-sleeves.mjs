// The baked short sleeve consists of a cap and three turned/stitch/rib trims.
// Numbers below are the maximum change in bind-space position (mm) measured
// from the reference performance. A skinned static mesh would read zero.
import assert from 'node:assert/strict'

const panels = ['R','L'].flatMap(side =>
  ['肩袖','短袖 · 回折','短袖 · 缝线','短袖 · 罗纹'].map(name => name + '.' + side))
const frames = [
  [9,     [40.799,10.306,5.809,3.887,15.932,4.204,1.988,1.186]],
  [83.12, [40.975,10.498,5.933,3.975,16.725,4.408,2.093,1.245]],
  [221,   [44.575,10.819,6.039,4.022,23.783,5.564,2.701,1.613]]
]

function distance(a,b) {
  let max = 0
  for (let j = 0; j < a.length; j += 3)
    max = Math.max(max, Math.hypot(a[j]-b[j],a[j+1]-b[j+1],a[j+2]-b[j+2]))
  return max
}

// Call before playback; run the returned check with the same sample() used
// by the lesson. Everything it measures comes from the shipped model.
export function watchSleeves(group) {
  const tracks = panels.map(name => {
    const {position,normal} = group.getObjectByName(name).geometry.attributes
    return {name,position,normal,rest: position.array.slice()}
  })
  return sample => {
    let firstPose
    for (const [time,gold] of [...frames,frames[0]]) {
      sample(time)
      tracks.forEach(({name,position,normal,rest},i) => {
        const raw = position.array, peak = 1000*distance(raw,rest)
        assert.ok(Math.abs(peak-gold[i]) < .06, name+' at '+time+'s: '+peak+' mm')
        assert.ok(normal.array.every(Number.isFinite),name+' has nonfinite normals')
        if (name.startsWith('肩袖.')) assert.deepEqual(raw.subarray(0,3*52),rest.subarray(0,3*52),
          name+' must remain welded to the shirt at its inlet')
        if (time === frames[0][0] && firstPose) {
          assert.ok(distance(raw,firstPose[i][0])<2e-6,name+' changed on seek')
          assert.ok(distance(normal.array,firstPose[i][1])<1e-4,name+' normals changed on seek')
        }
      })
      if (!firstPose) firstPose = tracks.map(({position,normal})=>[position.array.slice(),normal.array.slice()])
    }
  }
}
