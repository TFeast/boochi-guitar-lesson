import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Equipment is built in metres, resting on y=0. Cabinet fronts look along +Z.
const pi = Math.PI
const sides = [-1, 1]
const materials = new Map()

function material(name, color, roughness = .54, metalness = 0, extra = {}) {
  if (!materials.has(name)) {
    materials.set(name, new T.MeshStandardMaterial({
      name: 'Audio / ' + name, color, roughness, metalness, ...extra
    }))
  }
  return materials.get(name)
}

const rubber = material('Rubber', 0x16161b, .8)
const black = material('Powder coat', 0x25252b, .46, .36)
const voidBlack = material('Port', 0x08080a, .95)
const grey = material('Gunmetal', 0x494950, .36, .62)
const steel = material('Brushed nickel', 0xb4b4b5, .32, .76)
const ivory = material('Ivory', 0xfff5d9, .43)
const ruby = material('Lamp / red', 0xaa2414, .23, .2, { emissive: 0xff1b0a, emissiveIntensity: 1.7 })
const green = material('Lamp / green', 0x85eca2, .32, .1, { emissive: 0x26ff9c, emissiveIntensity: 1.4 })

function mount(parent, item, x, y, z) {
  parent.add(item)
  item.position.set(x, y, z)
  return item
}
function group(name) {
  const g = new T.Group()
  g.name = name
  return g
}
function box(g, m, x, y, z, w, h, d, r = 0) {
  const geo = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
  return mount(g, new T.Mesh(geo, m), x, y, z)
}
// Cylinder with its axis along the local cabinet normal.
function disc(g, m, x, y, z, r, d, n = 12, base = r) {
  const geo = new T.CylinderGeometry(r, base, d, n)
  const obj = mount(g, new T.Mesh(geo, m), x, y, z)
  obj.rotation.x = pi / 2
  return obj
}
function plane(g, m, x, y, z, w, h) {
  return mount(g, new T.Mesh(new T.PlaneGeometry(w, h), m), x, y, z)
}
function trim(g, m, x, y, z, w, h, t, d = t) {
  for (const s of sides) {
    box(g, m, x, y + s * (h - t) / 2, z, w, t, d)
    box(g, m, x + s * (w - t) / 2, y, z, t, h - 2 * t, d)
  }
}

function artwork(name, w, h, draw, options = {}) {
  if (materials.has(name)) return materials.get(name)
  if (typeof document === 'undefined') return material(name, 0x353434)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const map = new T.CanvasTexture(c)
  map.name = name
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return material(name, 0xffffff, .62, 0, { map, ...options })
}

function text(c, value, x, y, font, color, maxWidth) {
  c.fillStyle = color
  c.font = font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(value, x, y, maxWidth)
}
function jack(g, x, y, z) {
  disc(g, steel, x, y, z + .0018, .0066, .0036, 6)
  disc(g, grey, x, y, z + .004, .005, .0015)
  disc(g, voidBlack, x, y, z + .0049, .0035, .0008)
}

// One shared label atlas keeps the miniatures readable even at pedal level.
const effects = [
  ['DRIVE', 0xeaa845], ['DELAY', 0xe9eadf], ['PHASER', 0xdc7757],
  ['CHORUS', 0x68a5df], ['TUNER', 0x92a2aa], ['REVERB', 0x8c709f],
  ['BOOST', 0x58b682], ['FUZZ', 0xa5383e], ['COMP', 0xe8bf9a]
]

function stomp(g, id, x, y, on, live) {
  const [name, color] = effects[id]
  const unit = mount(g, group(name), x, y, 0)
  const housing = material('Effect / ' + name, color, .33, .32)
  box(unit, rubber, 0, 0, .004, .064, .105, .008, .002)
  box(unit, housing, 0, 0, .021, .065, .107, .03, .004)
  const atlas = artwork('Effect labels', 768, 192, c => {
    effects.forEach(([title], i) => {
      const X = 128 + (i % 3) * 256
      const Y = 32 + Math.floor(i / 3) * 64
      c.fillStyle = '#242026'
      c.fillRect(X - 128, Y - 32, 256, 64)
      text(c, title, X, Y, 'bold italic 46px Arial', '#ece5cf', 213)
    })
  })
  const decal = plane(unit, atlas, 0, .006, .0362, .053, .013)
  const uv = decal.geometry.attributes.uv
  for (let i = 0; i < uv.count; ++i) {
    uv.setXY(i, (uv.getX(i) + id % 3) / 3, (uv.getY(i) + 2 - Math.floor(id / 3)) / 3)
  }
  // The room uses static miniatures. In concert the footswitch and its
  // lamp stay outside the batch of housings, sockets and knobs.
  const control = live ? mount(live.root, group(name), x, y, 0) : unit
  const ledY = live && (name==='DRIVE'||name==='BOOST') ? .0176 : -.006
  if (live) disc(unit, steel, 0, ledY, .0365, .0047, .001)
  const lamp = disc(control, on ? ruby : rubber, 0, ledY, live ? .038 : .0365, live ? .0036 : .0025, .002)
  if (id === 4) {
    box(unit, black, 0, .031, .037, .053, .028, .003, .001)
    for (let i = -5; i <= 5; i++) {
      box(unit, !i ? green : grey, i * .004, .029 + i * i * .00018, .039, .002, .007, .001)
    }
  } else {
    for (let i = -1; i <= 1; ++i) {
      const knob = mount(unit, group('Dial'), i * .019, .031, .036)
      knob.rotation.z = i * .8 - Math.sin(id)
      disc(knob, black, 0, 0, .005, .006, .01, 14, .007)
      box(knob, ivory, 0, .003, .0102, .001, .005, .0008)
    }
  }
  const cap = live ? mount(control, group(name+' / footswitch'), 0, 0, 0) : unit
  const rocker = id % 2 === 0
  if (rocker) {
    box(cap, housing, 0, -.027, .04, .06, .035, .015, .003).rotation.x = -.12
    box(cap, rubber, 0, -.028, .047, .053, .028, .005, .002).rotation.x = -.12
    for (let j = 0; j < 4; ++j)
      box(cap, black, 0, -.038 + j * .005, .051 - j * .0006, .048, .002, .001)
  } else {
    disc(unit, steel, 0, -.028, .039, .01, .006, 6)
    disc(cap, black, 0, -.028, .044, .006, .007)
    disc(cap, steel, 0, -.028, .049, .008, .004, 18)
  }
  if (live) {
    const travel = rocker ? .0048 : .004
    const tip = new T.Vector3(0, rocker ? -.038 : -.028, rocker ? .0515 : .051)
    lamp.name = name+' / indicator'
    const lit = name==='DELAY'||name==='CHORUS' ? green : ruby
    live.switches.set(name,{cap,tip,lamp,travel,update(enabled,pressure){
      cap.position.z = -travel*pressure
      lamp.material = enabled ? lit : rubber
    }})
  }
  for (const s of sides) {
    const port = mount(unit, group('Patch jack'), s * .032, .008, .022)
    port.rotation.y = s * pi / 2
    jack(port, 0, 0, 0)
  }
}
function patch(board, points) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  board.add(new T.Mesh(new T.TubeGeometry(curve, 20, .0027, 6), rubber))
}

export function createPedals(variant = 0, live = null) {
  const g = group('Pedalboard / ' + variant)
  const board = mount(g, group('Sloped rack'), 0, .035, 0)
  // Label baseline faces the player at -Z. Height rises towards the audience.
  board.rotation.set(-pi / 2 + .07, pi, 0, 'YXZ')
  if (live) {
    live.root = group('Live switches')
    live.root.position.copy(board.position)
    live.root.quaternion.copy(board.quaternion)
    live.switches = new Map()
  }
  box(board, rubber, 0, 0, -.011, .489, .277, .022, .004)
  trim(board, grey, 0, 0, 0, .492, .28, .005, .013)
  for (const s of sides) {
    const h = .014 + s * .008
    for (const j of sides)
      box(g, rubber, j * .212, h / 2, s * .114, .039, h, .034, .003)
    const port = mount(g, group('Outboard jack'), .244 * s, .045, 0)
    port.rotation.y = s * pi / 2
    box(port, black, 0, -.003, -.011, .052, .032, .023, .003)
    jack(port, 0, 0, 0)
    patch(board, [[s*.218, .005, .013], [s*.208, .01, .026], [s*.215, .065, .028], [s*.197, .071, .022]])
    box(board, grey, 0, s * .068, .002, .395, .084, .004, .001)
  }
  // The four patches used on stage sit on the row nearest the player.
  const order = live ? [5,4,7,6,3,1,0] :
    [[5, 1, 3, 6, 0, 7, 4], [3, 2, 5, 8, 6, 0, 4], [1, 5, 8, 7, 2, 3, 4]][Math.abs(Math.trunc(variant)) % 3]
  for (let row = 0; row < 2; ++row) {
    const y = row ? -.064 : .063
    const count = 3 + row
    for (let j = 0; j < count; ++j) {
      const x = (j - 1.5) * .106
      stomp(board, order[j + row * 3], x, y, !live && (row + j + variant) % 3 === 0, live)
      patch(board, [[x, y + .051, .018], [x, y+.059, .017], [x + .032, y+.061, .008], [x+.05, y+.05, .002]])
      if (j < count - 1) patch(board, [
        [x+.036, y+.008, .022], [x+.046, y+.008, .022], [x+.043, y-.022, .012],
        [x+.053, y-.033, .011], [x+.063, y-.019, .013], [x+.06, y+.008, .022], [x+.07, y+.008, .022]
      ])
    }
  }
  box(board, black, .16, .069, .017, .093, .074, .033, .004)
  for (let i = 0; i < 8; i++) {
    box(board, voidBlack, .133 + i * .008, .079, .034, .004, .029, .002)
    disc(board, i < 6 ? green : rubber, .133 + i * .008, .05, .034, .0015, .001, 8)
  }
  patch(board, [[.09,.071,.022],[.107,.071,.022],[.102,.004,.013],[.113,-.056,.022],[.124,-.056,.022]])
  patch(board, [[-.196,-.056,.022],[-.22,-.056,.022],[-.212,-.02,.013],[-.218,.005,.013]])
  patch(board, [[.196,-.056,.022],[.22,-.056,.022],[.212,-.02,.013],[.218,.005,.013]])
  return g
}
