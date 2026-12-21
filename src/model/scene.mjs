// The shipped model is a baked figure: geometry, joint helpers and deformation
// rails use the same vertex indices, and no external toolchain is loaded.
export const FORMAT = 'boochi-guitar-lesson/figure-v4'

function restoreAttribute(T, a) {
  const attribute = new T.BufferAttribute(a.array, a.size, a.normalized)
  attribute.name = a.name || ''
  return attribute
}
function restoreGeometry(T, m) {
  const g = new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(m.index, 1))
  // Sleeve deformation uses the original pattern, independent of rendering LOD.
  if (m.control) g.userData.controlIndex = new T.BufferAttribute(m.control, 1)
  for (const [name, a] of Object.entries(m.attributes)) g.setAttribute(name, restoreAttribute(T, a))
  g.morphTargetsRelative = m.relative
  for (const [name, values] of Object.entries(m.shapes))
    g.morphAttributes[name] = values.map(a => restoreAttribute(T, a))
  return g
}

// The material on hidden skin is biased in depth only, so sleeve openings and
// overlapping garments keep the same silhouettes as the fully dressed figure.
function restoreCoveredSkin(T, skin, indices) {
  if (!indices) return
  const g = new T.BufferGeometry()
  for (const [name, a] of Object.entries(skin.geometry.attributes)) g.setAttribute(name, a)
  g.setIndex(new T.BufferAttribute(indices, 1))
  const mat = skin.material.clone()
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 underCloth = projectionMatrix * vec4(mvPosition.xyz - vec3(0., 0., .052), 1.);
      gl_Position.z = underCloth.z * gl_Position.w / underCloth.w;
    `)
  }
  const child = new T.SkinnedMesh(g, mat)
  child.name = '体表 · 衣内'
  child.userData.part = 'body'
  child.bind(skin.skeleton, skin.bindMatrix)
  child.frustumCulled = false
  skin.add(child)
}
function rollCurve(samples) {
  return t => {
    const pos = Math.max(0, Math.min(samples.length - 1, t * 100 + 40))
    const i = Math.min(Math.floor(pos), samples.length - 2), u = pos - i
    return samples[i].map((v, j) => v + u * (samples[i + 1][j] - v))
  }
}

export function makeScene(T, data) {
  if (data.format !== FORMAT) throw Error('Expected a baked v4 lesson model; re-run npm run bake')
  const group = new T.Group()
  group.name = 'Parametric Figure'
  const bones = [], inverses = [], ids = {}, points = {}, names = {}
  for (const b of data.bones) {
    const bone = new T.Bone()
    bone.name = b.name
    bone.position.fromArray(b.position)
    bone.quaternion.fromArray(b.rotation)
    bone.scale.fromArray(b.scale)
    bone.userData = { ...b.meta }
    ids[b.name] = bones.length
    points[b.name] = new T.Vector3().fromArray(b.point)
    names[b.name] = bone
    ;(b.parent < 0 ? group : bones[b.parent]).add(bone)
    bones.push(bone)
    inverses.push(new T.Matrix4().fromArray(b.inverse))
  }
  const skeleton = new T.Skeleton(bones, inverses)
  const palette = data.materials.map(({ color, emissive, ...params }) =>
    new T.MeshStandardMaterial({ ...params, color: new T.Color().fromArray(color),
      emissive: new T.Color().fromArray(emissive) }))
  for (const m of data.meshes) {
    const mesh = new T.SkinnedMesh(restoreGeometry(T, m), palette[m.material])
    mesh.name = m.name
    mesh.userData = { ...m.meta }
    mesh.visible = m.visible
    mesh.renderOrder = m.order
    mesh.frustumCulled = false
    mesh.bind(skeleton, new T.Matrix4().fromArray(m.bind))
    if (m.influences) mesh.morphTargetInfluences = [...m.influences]
    if (mesh.geometry.hasAttribute('neckMix')) {
      const mat = mesh.material
      mat.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute float neckMix; varying float vNeckMix;\n' +
          shader.vertexShader.replace(/void main\(\)\s*\{/, s => s + '\n vNeckMix=neckMix;')
        shader.fragmentShader = 'varying float vNeckMix;\n' + shader.fragmentShader.replace(
          '#include <colorspace_fragment>',
          'gl_FragColor.rgb=mix(gl_FragColor.rgb,diffuseColor.rgb,vNeckMix);\n#include <colorspace_fragment>')
      }
    }
    group.add(mesh)
    restoreCoveredSkin(T, mesh, m.covered)
  }
  const d = { ...data.dimensions, sole: { center: data.sole.center, roll: rollCurve(data.sole.samples) } }
  const hands = {}
  for (const [id, h] of Object.entries(data.hands)) {
    const vec = a => new T.Vector3().fromArray(a)
    const lateral = vec(h.lateral), dir = vec(h.dir), palm = vec(h.palm)
    const scale = d.k * d.hand.size
    hands[id] = { lateral, dir, palm, ends: h.ends.map(vec),
      grip: (x,y,z) => points['hand'+id].clone()
        .addScaledVector(lateral, scale*x).addScaledVector(dir, scale*y).addScaledVector(palm, scale*z) }
  }
  const rig = { bones, names, ids, points, hands, handRails: data.handRails }
  group.getObjectByName('Skin').userData.handRails = rig.handRails
  // Non-enumerable: this is a live rig with a back-reference to the group,
  // not JSON metadata to be exported by Object3D.toJSON().
  Object.defineProperty(group.userData, 'actor', { value: {
    group, skeleton, rig, d, p: data.parameters, continuous: true
  } })
  group.updateMatrixWorld(true)
  return group
}
