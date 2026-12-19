import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makeScene } from '../model/scene.mjs'
import { loadFigure } from '../model/load.mjs'
import { createLeadPlayer } from '../model/motion/lead-player.mjs'
import { liveArrangement } from '../performance/ano/set.js'
import { fretCenter, dotZ, inlayFrets } from '../performance/lead/fingering.js'
import { planLead } from '../performance/lead/tablature.js'
import { VIEWS, viewById } from '../app/views.js'

const V = (...p) => new T.Vector3(...p)
export const DURATION = 229
// The lead channel was measured 16 ms behind the kit; keep the same offset so
// the strum matches the hand and the audio graph.
export const LEAD_DELAY = -.016
const LEAD_SCALE = .06385430027751843

function backdrop() {
  // Practical lighting painted into the back wall, so the hands keep the
  // high-frequency detail that a busy background would steal.
  const sheet = document.createElement('canvas'); sheet.width = 2400; sheet.height = 1200
  const c = sheet.getContext('2d')
  let seed = 19137
  const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const glow = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color); g.addColorStop(1, '#00000000')
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  c.fillStyle = '#1c1d30'; c.fillRect(0, 0, 2400, 1200)
  for (let x = 0; x < 2400; x += 65) {
    c.fillStyle = ['#1b1929', '#19172a', '#1a1b2d'][Math.floor(rnd() * 3)]
    c.fillRect(x, 0, 61, 1200); c.fillStyle = '#36344a'; c.fillRect(x, 0, 2, 1200)
  }
  for (const x of [240, 550, 825, 1550, 1830, 2070]) {
    const hot = x < 1200
    c.fillStyle = hot ? '#ffb593' : '#b4caff'; c.fillRect(x, 160, 6, 810)
    for (const y of [210, 450, 750, 900]) glow(x, y, 330, hot ? '#ee5093a0' : '#456cff99')
    c.fillStyle = '#171523'; c.fillRect(x - 15, 82, 44, 68)
    glow(x, 130, 110, '#ffc55686')
  }
  c.fillStyle = '#0f0e17'; c.fillRect(0, 835, 2400, 365)
  for (const x of [740, 1640]) {
    c.fillStyle = '#0a0a13'; c.fillRect(x - 171, 627, 342, 417)
    c.strokeStyle = '#716076'; c.lineWidth = 6; c.strokeRect(x - 162, 637, 324, 100)
    c.fillStyle = '#b08754'; c.fillRect(x - 157, 695, 314, 29)
    for (let i = 0; i < 11; i++) {
      c.fillStyle = '#161826'; c.beginPath(); c.arc(x - 134 + i * 25, 708, 7, 0, 7); c.fill()
    }
    for (let i = 0; i < 60; i++) { c.fillStyle = '#14141f'; c.fillRect(x - 154, 760 + 4 * i, 308, 2) }
  }
  glow(850, 450, 525, '#c4347675'); glow(1480, 197, 480, '#5b6ce780')
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 50; i++) {
    const x = 2400 * rnd(), y = 90 + rnd() * 720
    if (Math.abs(x - 1200) < 270) continue
    c.fillStyle = rnd() > .46 ? '#ffc48b5e' : '#ce638955'; c.beginPath(); c.arc(x, y, 5 + rnd() * 13, 0, 7); c.fill()
  }
  const blur = document.createElement('canvas'); blur.width = 2400; blur.height = 1200
  const d = blur.getContext('2d'); d.filter = 'blur(7px)'; d.drawImage(sheet, 0, 0)
  const map = new T.CanvasTexture(blur); map.colorSpace = T.SRGBColorSpace
  const wall = new T.Mesh(new T.PlaneGeometry(9.6, 4.8), new T.MeshBasicMaterial({ map, toneMapped: false }))
  wall.position.set(0, 1.17, -1.66)
  return wall
}

// The lesson's right column: sub-screen on top, coaching panel docked under it.
// Rects are CSS top-origin so the overlay and the DOM can use them unchanged;
// only the viewport call flips them. A pass never draws the gutter between the
// two panels, so the frame is cleared before every pass pair.
export function frameRects(width, height, { inset = null, rail = .34 } = {}) {
  if (!inset) return { rail: 0, inset: null, main: { x: 0, y: 0, w: width, h: height } }
  const w = Math.round(Math.min(width * .46, Math.max(200, width * rail)))
  const h = Math.round(Math.min(height * .66, Math.max(120, w / 1.72)))
  return {
    rail: w,
    main: { x: 0, y: 0, w: width - w, h: height },
    inset: { x: width - w, y: 0, w, h }
  }
}

// Per-view orbit written by the pointer controller. Rotations happen inside the
// preset's own basis, so a tilted shot such as `side` still drags naturally.
export function makeOrbit() {
  const reset = () => ({ yaw: 0, pitch: 0, zoom: 1 })
  const map = new Map(VIEWS.map(v => [v.id, reset()]))
  return {
    of: id => map.get(id) ?? reset(),
    reset: id => { map.set(id, reset()) },
    resetAll() { for (const id of map.keys()) map.set(id, reset()) }
  }
}

export async function createStage({ canvas, modelUrl = 'assets/bocchi.bin', quality = 1 } = {}) {
  const arrangement = liveArrangement()
  const figure = makeScene(T, await loadFigure(modelUrl))
  const chart = planLead(arrangement.leadPart, LEAD_SCALE)
  const group = new T.Group(), scene = new T.Scene()
  const rig = createLeadPlayer(figure, arrangement, group)
  const aim = V(-.695, 1.398, .673)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const pmrem = new T.PMREMGenerator(renderer), room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, .04).texture; room.dispose(); pmrem.dispose()
  scene.environmentIntensity = .35
  scene.background = new T.Color(0x1a162c)
  renderer.setClearColor(0x1a162c, 1)
  scene.add(backdrop())
  scene.add(group)
  group.traverse(o => {
    if (o.isMesh) {
      o.castShadow = o.userData.part !== 'face' || o.geometry.index?.count > 22000
      o.receiveShadow = o.userData.part !== 'face'
    }
  })
  scene.add(new T.HemisphereLight(0xfff3fc, 0xbfaac6, 1.01))
  const key = []
  for (const [tint, intensity, x, y, z] of [[0xfff3e5, 1.74, -2, 4, 3.5], [0xff70b5, 2.15, -3, 2, -3], [0x9baaff, 2.68, 3, 2.3, -4]]) {
    const l = new T.DirectionalLight(tint, intensity)
    l.position.set(x, y, z); l.target.position.set(.04, 1.13, .19)
    if (z > 0) {
      l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.normalBias = .0012; l.shadow.bias = -.00012
      Object.assign(l.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: .2, far: 9 }); l.shadow.intensity = .5
    }
    scene.add(l, l.target); if (z > 0) key.push(l)
  }
  const orbit = makeOrbit()
  let width = 1280, height = 720, pose, clock = 0

  // Frame the moving hand, but smooth the framing rather than the fingering:
  // a slide must stay crisp while the shot drifts a little ahead of it.
  const ys = Array.from({ length: DURATION * 40 + 48 }, (_, i) =>
    chart.sample(Math.min(DURATION - .01, Math.max(0, (i - 24) / 40))).center)
  function handAt(t) {
    let y = 0, w = 0
    const at = t * 40 + 25.5
    for (let j = Math.floor(at) - 10; j <= Math.floor(at) + 11; j++) {
      const weight = Math.exp(-.5 * ((j - at) / 4.5) ** 2)
      y += weight * ys[j]; w += weight
    }
    return T.MathUtils.clamp(y / w, .328, .69)
  }

  function poseAt(t) {
    const next = Math.min(DURATION - .01, Math.max(0, t))
    if (pose && clock === next) return pose // orbiting while paused needs only a camera update
    clock = next
    pose = rig.sample(clock, aim)
    renderer.shadowMap.needsUpdate = true
    return pose
  }

  const camera = new T.PerspectiveCamera(29, 1, .011, 15)
  function renderView(id, rect, { free = null } = {}) {
    const view = viewById(id)
    const ratio = rect.w / rect.h
    const f = pose, hand = handAt(clock)
    const point = (x, y, z) => V(x, y, z).multiplyScalar(f.scale).applyQuaternion(f.rotation).add(f.origin)
    const front = v => v.applyQuaternion(f.rotation)
    const framing = { point, front, hand, V, aspect: ratio }
    if (view.fullFigure) {
      const { rig, d } = figure.userData.actor
      framing.height = d.h
      framing.pelvis = rig.names.pelvis.getWorldPosition(V())
    }
    const base = view.frame(framing)
    const spin = free ?? orbit.of(view.id)
    let dir = base.dir.clone().normalize()
    let up = base.up.clone().normalize()
    up.addScaledVector(dir, -up.dot(dir))
    if (up.lengthSq() < 1e-6) up.set(0, 1, 0).addScaledVector(dir, -dir.y)
    up.normalize()
    const right = new T.Vector3().crossVectors(up, dir).normalize()
    const q = new T.Quaternion().setFromAxisAngle(up, spin.yaw)
      .premultiply(new T.Quaternion().setFromAxisAngle(right, spin.pitch))
    dir.applyQuaternion(q); up.applyQuaternion(q)
    const span = base.span * spin.zoom * (view.world ? 1 : f.scale)
    camera.up.copy(up); camera.aspect = ratio; camera.fov = base.fov
    const dist = span / ratio / (2 * Math.tan(camera.fov * Math.PI / 360))
    camera.position.copy(base.target).add(dir.setLength(dist))
    camera.lookAt(base.target); camera.updateProjectionMatrix()
    // Rects are CSS pixels: the renderer multiplies them by its own pixel ratio.
    const gy = height - rect.y - rect.h
    renderer.setScissorTest(true)
    renderer.setViewport(rect.x, gy, rect.w, rect.h)
    renderer.setScissor(rect.x, gy, rect.w, rect.h)
    renderer.render(scene, camera)
    return { marks: view.marks ? fretMarks(point, camera, rect) : [], camera, target: base.target, rect }
  }

  // Badges hang off the bass edge of the board, at the inlay dot: the middle of
  // the fret space rather than where the finger stops, so a top-down shot puts
  // the number on the dot instead of short of it.
  function fretMarks(point, cam, rect) {
    const marks = []
    for (const fret of inlayFrets) {
      const p = point(-.036, fretCenter(fret), dotZ).project(cam)
      if (Math.abs(p.x) < .93 && p.y < .86 && p.z < 1)
        marks.push([fret, rect.x + rect.w * (p.x + 1) * .5, rect.y + rect.h * (1 - p.y) * .5])
    }
    return marks
  }

  // Rects are top-origin, matching the overlay canvas and the DOM panels.
  function render({ main, inset = null, t, rail = .34, free = null } = {}) {
    poseAt(t)
    const rects = frameRects(width, height, { inset, rail })
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    const views = {}
    // The inset last so it sits on top of the full-size main pass.
    views[main] = renderView(main, rects.main, { free })
    if (inset) views[inset] = renderView(inset, rects.inset)
    renderer.setScissorTest(false)
    return { views, rects }
  }

  function resize(cssWidth, cssHeight, dprCap = 2) {
    width = Math.max(320, Math.round(cssWidth)); height = Math.max(240, Math.round(cssHeight))
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap)
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    renderer.domElement.style.width = cssWidth + 'px'
    renderer.domElement.style.height = cssHeight + 'px'
    for (const l of key) l.shadow.mapSize.set(Math.round(2048 * quality), Math.round(2048 * quality))
  }

  return {
    render, resize, orbit,
    get size() { return { width, height } }
  }
}
