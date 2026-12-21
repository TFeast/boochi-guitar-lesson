// Fit the four baked short-sleeve strips to the arms, then solve both
// armholes and the adjacent shirt as one surface in model-space metres.
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { bindShirtJoin } from './sleeve-join.mjs'

const N = 52
const { abs, cos, exp, hypot, max, min, PI, sin } = Math
const vector = () => new Vector3()
const mix = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const phase = Array.from({length: N}, (_, i) => [sin(2*PI*i/N), cos(2*PI*i/N)])
const identity = new Matrix4()

// A single weighted skin matrix is shared by all vertices with identical weights.
export function skinning(actor) {
  const matrices = new Map(), weights = new Map(), local = new Matrix4()
  function bone(i) {
    if (!matrices.has(i)) matrices.set(i, new Matrix4())
    return matrices.get(i)
  }
  function weight(geometry, i) {
    const {skinIndex: J, skinWeight: W} = geometry.attributes, pairs = []
    for (let j = 0; j < 4; j++) {
      const w = W.getComponent(i,j)
      if (w) pairs.push([J.getComponent(i,j), w])
    }
    const key = pairs.join()
    if (!weights.has(key)) weights.set(key, {
      links: pairs.map(([j,w]) => [bone(j),w]), forward: new Matrix4(), inverse: new Matrix4()
    })
    return weights.get(key)
  }
  function update() {
    local.copy(actor.group.matrixWorld).invert()
    for (const [i,m] of matrices) m.multiplyMatrices(local,actor.skeleton.bones[i].matrixWorld).multiply(actor.skeleton.boneInverses[i])
    for (const set of weights.values()) {
      const e = set.forward.elements
      e.fill(0)
      for (const [m,w] of set.links) for (let k = 0; k < 16; k++) e[k] += w*m.elements[k]
      e[15] = 1
      set.valid = abs(set.forward.determinant()) > 1e-6
      if (set.valid) set.inverse.copy(set.forward).invert()
    }
  }
  return {bone: name => bone(actor.rig.ids[name]), weight, update}
}

function strip(mesh, skin, rowMapping) {
  const g = mesh.geometry, P = g.attributes.position, normals = g.attributes.normal
  const rest = P.array.slice(), restN = normals.array.slice(), count = P.count
  const rows = count/N
  if (!Number.isInteger(rows) || rows < 2) throw Error('Invalid sleeve topology: ' + mesh.name)
  const sections = Array.from({length: rows}, (_,j) => rowMapping(j/(rows-1)))
  const weight = Array.from({length: count}, (_,i) => skin.weight(g,i))
  const shape = new BufferGeometry(), posed = new BufferAttribute(new Float32Array(3*count), 3)
  shape.setIndex(g.userData.controlIndex ?? g.index); shape.setAttribute('position', posed)
  function commit(isCap) {
    shape.computeVertexNormals()
    const S = shape.attributes.normal, p = vector()
    for (let i = 0; i < count; i++) {
      if (!weight[i].valid) continue
      if (!(isCap && i < N)) {
        p.fromBufferAttribute(posed,i).applyMatrix4(weight[i].inverse)
        P.setXYZ(i,p.x,p.y,p.z)
      }
      if (isCap && i < N && phase[i][0] > -.58) p.fromArray(restN,3*i)
      else p.fromBufferAttribute(S,i).transformDirection(weight[i].inverse)
      normals.setXYZ(i,p.x,p.y,p.z)
    }
    P.needsUpdate = normals.needsUpdate = true
  }
  function reset() {
    P.array.set(rest); normals.array.set(restN)
    P.needsUpdate = normals.needsUpdate = true
  }
  return {rest, pos: posed, sections, commit, reset,
    point: (i,out) => out.fromArray(rest,3*i).applyMatrix4(weight[i].forward)}
}

// Keep a bent elbow's sleeve edge travelling on the rounded arm axis rather
// than collapsing towards the chord of a large elbow rotation.
function cuffFrame(S, E, wrist, station, upper, k) {
  const u = E.clone().sub(S).normalize(), v = wrist.clone().sub(E).normalize()
  const a = S.distanceTo(E), b = wrist.distanceTo(E), angle = u.angleTo(v)
  const tangent = min(.06*k*Math.tan(min(2.65,angle)/2), min(a,b)*.72)
  const h = station.t*(a+b)-a, t = clamp(.5+.5*h/max(.00001,tangent)), phi = angle*t
  const bin = vector().crossVectors(u,v).normalize(), inwards = vector().crossVectors(bin,u)
  const direction = u.clone().applyAxisAngle(bin,phi)
  const Q = new Quaternion().setFromRotationMatrix(upper)
  const original = vector().crossVectors(vector().fromArray(station.w),vector().fromArray(station.z)).normalize()
  const q = new Quaternion().setFromUnitVectors(original.applyQuaternion(Q), direction).multiply(Q)
  const pos = E.clone()
  if (h <= -tangent) pos.addScaledVector(u,h)
  else if (h >= tangent) pos.addScaledVector(v,h)
  else {
    const radius = tangent/Math.tan(max(.0001,angle)/2)
    pos.addScaledVector(u,-tangent+radius*sin(phi)).addScaledVector(inwards,radius*(1-cos(phi)))
  }
  return {pos, q, blend: .08*smooth(.23,.61,angle)*smooth(tangent+.038*k,tangent,h)*smooth(-tangent-.039*k,-tangent,h)}
}

// The arm supports the upper edge. Carry the mean sleeve width into
// the arm's cross section and let the excess hang below it. Projecting
// onto just the first harmonic removes the baked ripples without rotating
// the stitch line around the arm.
function drapeCuff(rim, shoulder, axis, up, outward, front, k) {
  const x = vector(), z = vector(), center = vector()
  for (let i = 0; i < N; i++) {
    const [sn,cs] = phase[i]
    x.addScaledVector(rim[i],2*sn/N)
    z.addScaledVector(rim[i],2*cs/N)
    center.addScaledVector(rim[i],1/N)
  }
  x.projectOnPlane(axis)
  z.projectOnPlane(axis)
  const radius = (x.length()+z.length())*.5
  outward.copy(x).normalize()
  front.copy(z).addScaledVector(outward,-outward.dot(z)).normalize()
  const reach = center.sub(shoulder).dot(axis)
  center.copy(shoulder).addScaledVector(axis,reach)
    .addScaledVector(up.projectOnPlane(axis),-.005*k)
  for (let i = 0; i < N; i++) {
    const [sn,cs] = phase[i]
    rim[i].copy(center).addScaledVector(outward,radius*sn).addScaledVector(front,radius*cs)
  }
}

function side(actor,skin,s) {
  const suffix = s > 0 ? 'L' : 'R'
  const panel = name => {
    const mesh = actor.group.getObjectByName(name+'.'+suffix)
    if (!mesh) throw Error('Missing sleeve panel: '+name+'.'+suffix)
    return mesh
  }
  const {rig,d} = actor, k = d.k, station = d.sleeves[suffix]
  const upper = skin.bone('upper_arm'+suffix), fore = skin.bone('forearm'+suffix)
  const chest = skin.bone('chest'), clavicle = skin.bone('clavicle'+suffix)
  const cap = strip(panel('肩袖'),skin,t => [t,0])
  const panels = [
    cap, strip(panel('短袖 · 回折'),skin,t => [1-.15*t*t,-.004*smooth(0,.52,t)]),
    strip(panel('短袖 · 缝线'),skin,t => [.911+.027*t,.00144]),
    strip(panel('短袖 · 罗纹'),skin,t => [.937+.061*t,.00085+.0005*sin(PI*t)])
  ]
  const rimOffset = cap.pos.count-N
  const inlet = phase.map(vector), rim = phase.map(vector), relief = new Float64Array(N)
  const p = vector(), edge = vector(), invChest = new Matrix4()
  const {points} = rig
  const joint = (name,m) => points[name].clone().applyMatrix4(m)
  const reset = () => panels.forEach(p=>p.reset())
  let dirty = false
  return (rest) => {
    if (rest || [upper,fore,chest,clavicle].every(m=>m.elements.every((v,i)=>abs(v-identity.elements[i])<1e-10))) {
      if (dirty) reset()
      dirty = false
      return
    }
    dirty = true
    invChest.copy(chest).invert()
    const S = joint('upper_arm'+suffix,upper), E = joint('forearm'+suffix,fore)
    const W = joint('hand'+suffix,fore)
    const cuff = cuffFrame(S,E,W,station,upper,k), center = vector().fromArray(station.center)
    const outward = vector().fromArray(station.w).applyQuaternion(cuff.q).multiplyScalar(s).transformDirection(invChest)
    const front = vector().fromArray(station.z).applyQuaternion(cuff.q).transformDirection(invChest)
    const axis = E.clone().sub(S).normalize().transformDirection(invChest)
    const shoulder = S.applyMatrix4(invChest), collar = joint('clavicle'+suffix,clavicle).applyMatrix4(invChest)
    const neck = points.neck
    const grade = ((collar.y-shoulder.y)*.18+(neck.y-collar.y)*.09)/max(.035*k,s*(shoulder.x-collar.x))
    for (let i = 0; i < N; i++) {
      cap.point(i,inlet[i]).applyMatrix4(invChest)
      cap.point(rimOffset+i,rim[i])
      if (cuff.blend) rim[i].lerp(p.fromArray(cap.rest,3*(rimOffset+i)).sub(center).applyQuaternion(cuff.q).add(cuff.pos),cuff.blend)
      rim[i].applyMatrix4(invChest)
    }
    const picking = s < 0
    if (picking) drapeCuff(rim, shoulder, axis, vector().set(0,1,0).transformDirection(invChest), outward, front, k)
    const radius = .5*rim[N/4].distanceTo(rim[3*N/4])
    const handle = clamp(.76*radius,.026*k,.045*k), outer = clamp(1.17*radius,.047*k,.067*k)
    const shortage = s*(inlet[3*N/4].x-rim[3*N/4].x)+.010*k
    const shift = picking ? 0 : s*min(.003*k,.5*(shortage+hypot(shortage,.003*k)))
    const rise = .005*k*smooth(.20,.60,abs(axis.z))
    const lift = smooth(-.74,-.31,axis.y), across = smooth(.64,.08,s*axis.x), gain = smooth(.14,.58,axis.z)*k
    for (let i = 0; i < N; i++) {
      const span = .22*max(0,s*(rim[i].x-inlet[i].x))
      relief[i] = s*smooth(.18,-.76,phase[i][0])*rise*span/hypot(1e-9,rise,span)
    }
    for (const panel of panels) {
      for (let row = 0; row < panel.sections.length; row++) {
        const [t,offset] = panel.sections[row], b = 1-t
        // This arm rests on the guitar. Keep a little shoulder fullness,
        // then let the cloth settle along the upper arm under tension.
        const amp = 4*t*b, gainRow = gain*amp**1.42*(picking ? .32 : 1)
        const hem = picking ? smooth(.62,.91,t) : 0
        for (let i = 0; i < N; i++) {
          const [sn,cs] = phase[i], q = .5+.5*sn, a = inlet[i]
          edge.copy(rim[i]).addScaledVector(outward,offset*k*sn).addScaledVector(front,offset*k*cs)
          edge.x += shift
          const dx = s*(edge.x-a.x), first = min(max(0,dx)*.48,mix(.012*k,handle,q))
          const span = min(a.distanceTo(edge)*.405,mix(.013*k,outer,q))
          const last = min(max(dx-first,0)*.81,span*abs(axis.x))
          const fall = min(.31*abs(edge.y-a.y),.815*first,mix(.005*k,first*(.22+clamp(grade,-.065,.16)),q*q))
          // A cubic relocation in the torso frame, shared by the seam, turned
          // hem, stitching and rib. The narrow folds are only a surface detail.
          const h1 = 3*t*b*b, h2 = 3*t*t*b, w0 = b*b*b+h1, w1 = t*t*t+h2
          const tuck = exp(-(((sn+.76-.31*t)/.15)**2)-((t-.52)/.37)**2)
          const ripple = (.0014*sin(14*PI*i/N+3.3*t)-.0019*tuck)*sin(PI*t)*k*smooth(0,.06*k,dx)
            * (picking ? smooth(.89,.45,t)*smooth(.88,-.36,sn) : 1)
          p.set(a.x*w0+edge.x*w1+s*(h1*first-h2*last+sn*ripple)+relief[i]*amp*amp+s*gainRow*.026*smooth(-.15,.94,sn)*across,
            a.y*w0+edge.y*w1-h1*fall-h2*axis.y*span+gainRow*(.008*smooth(0,1,sn)+.026*lift*smooth(-.25,.93,cs)),
            a.z*w0+edge.z*w1+h1*.003*k*cs-h2*axis.z*span+cs*ripple+gainRow*.009*cs)
          // The inside seam is shorter than the outside one. Give the
          // stitched band a common physical width around the entire rim.
          if (hem) p.addScaledVector(axis,hem*(edge.dot(axis)-p.dot(axis)-b*.105*k))
          p.applyMatrix4(chest)
          panel.pos.setXYZ(row*N+i,p.x,p.y,p.z)
        }
      }
      panel.commit(panel===cap)
    }
  }
}

export function bindSleeves(actor,skin=skinning(actor)) {
  const arms = [side(actor,skin,1),side(actor,skin,-1)]
  const shirt = bindShirtJoin(actor,skin,N)
  const axis = vector()
  return (rest = false) => {
    // Rebuild from the baked shirt every time, including backward seeks.
    shirt.reset(rest)
    if (!rest) {
      // A helper shares forearm twist, not the wrist joint's swing.
      for (const tag of ['L','R']) {
        const roll = actor.rig.names['forearm_roll'+tag], q = roll.quaternion
        axis.copy(actor.rig.names['hand'+tag].position).normalize()
        const dot = q.x*axis.x+q.y*axis.y+q.z*axis.z
        q.set(axis.x*dot,axis.y*dot,axis.z*dot,q.w).normalize()
        roll.updateMatrixWorld(true)
      }
      skin.update()
    }
    for (const arm of arms) arm(rest)
    if (!rest) shirt.fit()
  }
}
