import { Vector3, PerspectiveCamera } from 'three'
import { VIEWS } from '../src/app/views.js'
import { stopY, fretCenter, dotZ, inlayFrets } from '../src/performance/lead/fingering.js'

const point = (x, y, z) => new Vector3(x, y, z)
const front = v => v.clone()
const cam = new PerspectiveCamera()
const RATIO = Number(process.argv[2] || 1.9)
const PX_H = Number(process.argv[3] || 720)
const PX_W = Math.round(PX_H * RATIO)
const frets = inlayFrets

function frameView(v, hand) {
  const f = v.frame({ point, front, hand, V: (x, y, z) => new Vector3(x, y, z) })
  let dir = f.dir.clone().normalize()
  let up = f.up.clone().normalize()
  up.addScaledVector(dir, -up.dot(dir)).normalize()
  const right = new Vector3().crossVectors(up, dir).normalize()
  const span = f.span
  cam.up.copy(up); cam.aspect = RATIO; cam.fov = f.fov
  const dist = span / RATIO / (2 * Math.tan(cam.fov * Math.PI / 360))
  cam.position.copy(f.target).add(dir.setLength(dist))
  cam.lookAt(f.target); cam.updateMatrixWorld(true); cam.updateProjectionMatrix()
  // Same anchors the badges draw with, plus the old finger-stop anchor so the
  // shift is readable in pixels at this panel size.
  const probes = [
    ...frets.map(n => ['f' + n, new Vector3(-.036, fretCenter(n), dotZ)]),
    ...frets.map(n => ['old' + n, new Vector3(-.036, stopY(n), .012)]),
    ['nut', new Vector3(0, .76465, .012)],
    ['bridge', new Vector3(0, .136, .012)],
    ['hiE', new Vector3(.036, fretCenter(7), .012)],
    ['loE', new Vector3(-.036, fretCenter(7), .012)]
  ]
  const out = {}
  for (const [name, p] of probes) {
    const q = p.clone().project(cam)
    out[name] = [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, Math.round(q.z * 1000) / 1000]
  }
  // The badge move, in panel pixels, from the finger-stop anchor to the inlay dot.
  out.px = frets.map(n => {
    const a = new Vector3(-.036, fretCenter(n), dotZ).project(cam)
    const b = new Vector3(-.036, stopY(n), .012).project(cam)
    return [n, Math.round((a.x - b.x) * PX_W / 2), Math.round((a.y - b.y) * PX_H / 2)]
  })
  return out
}

for (const v of VIEWS) {
  console.log('\n== ' + v.id + ' (' + v.label + ') aspect ' + RATIO)
  for (const hand of [.67, .45]) {
    const r = frameView(v, hand)
    const inx = frets.filter(n => Math.abs(r['f' + n][0]) < 1).length
    const iny = frets.filter(n => r['f' + n][1] > -1 && r['f' + n][1] < .86).length
    console.log(' hand ' + hand + '  frets on x:' + inx + '/9 y:' + iny + '/9  ' +
      frets.map(n => n + ':' + r['f' + n].slice(0, 2).join(',')).join(' '))
    console.log('        nut ' + r.nut + ' bridge ' + r.bridge + ' strings ' + r.hiE[0] + ' / ' + r.loE[0])
    console.log('        dot minus stop, px: ' + r.px.map(([n, dx, dy]) => n + ':' + dx + ',' + dy).join(' '))
  }
}
