import * as T from 'three'
import { VIEWS } from '../app/views.js'

const V = (...p) => new T.Vector3(...p)

// Per-view orbit written by the pointer controller. Rotations happen inside the
// preset's own basis, so a tilted shot such as `side` still drags naturally.
export function makeOrbit() {
  const reset = () => ({ yaw: 0, pitch: 0, zoom: 1, pan: V() })
  const map = new Map(VIEWS.map(v => [v.id, reset()]))
  return {
    of: id => map.get(id) ?? reset(),
    reset: id => { map.set(id, reset()) },
    resetAll() { for (const id of map.keys()) map.set(id, reset()) }
  }
}

// Pitch around the camera's own horizontal axis, including after a half turn.
const rotation = spin => new T.Quaternion().setFromEuler(new T.Euler(spin.pitch, spin.yaw, 0, 'YXZ'))

export function dragView(spin, dx, dy, rect, pan) {
  if (pan) {
    // Store the shifted pivot in unzoomed preset widths. The projection span
    // is horizontal, so both screen axes use the panel width.
    const delta = V(-dx, dy, 0).applyQuaternion(rotation(spin))
    spin.pan.addScaledVector(delta, spin.zoom / rect.w)
  } else {
    spin.yaw -= dx / rect.w * Math.PI * .5
    spin.pitch = T.MathUtils.clamp(spin.pitch - dy / rect.h * Math.PI * .4, -1.15, 1.15)
  }
}

export function orbitFrame(base, spin, scale) {
  const back = base.dir.clone().normalize()
  const up = base.up.clone().projectOnPlane(back).normalize()
  const right = V().crossVectors(up, back)
  const basis = new T.Matrix4().makeBasis(right, up, back)
  const span = base.span * scale
  const target = base.target.clone()
  if (spin.pan) target.addScaledVector(spin.pan.clone().applyMatrix4(basis), span)
  const q = new T.Quaternion().setFromRotationMatrix(basis).multiply(rotation(spin))
  return { target, dir: V(0, 0, 1).applyQuaternion(q), up: V(0, 1, 0).applyQuaternion(q), span: span * spin.zoom }
}
