import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// Instrument drawings use millimetres. +Y points up the neck, +Z towards
// the strings. The origin of each body is the centre of its lower rim.
const mm = 0.001
const vec = (x,y,z) => new T.Vector3(x,y,z)

function outline(start, ...segments) {
  const s = new T.Shape()
  s.moveTo(...start)
  for (const a of segments) {
    if (a.length === 2) s.lineTo(...a)
    else s.bezierCurveTo(...a)
  }
  s.closePath()
  return s
}

function profile(bass, custom) {
  if (bass) return outline([0,6],
    [-104,6,-170,51,-163,151], [-160,213,-102,268,-113,328],
    [-124,409,-103,491,-70,498], [-34,504,-63,409,-21,394],
    [24,392], [72,339,62,431,98,427], [142,422,92,308,119,246],
    [158,155,184,102,137,48], [108,17,49,6,0,6])
  if (custom) return outline([0,6],
    [-94,6,-158,53,-156,135], [-155,214,-92,233,-101,286],
    [-104,309,-131,340,-110,381], [-93,413,-52,432,-9,433],
    [24,433], [33,405,34,361,72,365], [100,367,100,397,112,372],
    [135,322,83,307,107,254], [123,219,157,194,157,135],
    [157,49,94,6,0,6])
  return outline([0,6],
    [-95,6,-159,49,-157,136], [-154,208,-96,237,-102,284],
    [-106,323,-141,381,-111,406], [-83,429,-75,366,-50,358],
    [-32,352,-24,370,-21,378], [23,378], [41,345,59,353,69,362],
    [87,376,94,418,116,399], [143,375,97,309,106,269],
    [118,222,154,208,157,136], [161,49,94,6,0,6])
}

export {profile as instrumentOutline}

/** A freestanding 6-string single cut, double cut or 4-string bass. */
export function createGuitar(type='black',liveStrings=false) {
  const colours = {black:0x12121b, red:0xac1323, blue:0x288aad, bass:0xede4ca}
  if (!Object.hasOwn(colours,type)) throw new RangeError('Unknown instrument: ' + type)
  const custom = type === 'black', bass = type === 'bass'
  const steel = (name,color,roughness=.32,metalness=0) =>
    new T.MeshStandardMaterial({name,color,roughness,metalness})
  const finish = steel(type+' lacquer',colours[type],.21,type==='blue' ? .38 : .12)
  const wire = steel('Nickel',0xeddcca,.26,.78)
  const hw = custom ? steel('Gold plate',0xffc04e,.24,.72) : wire
  const maple = bass ? steel('Maple',0xe6a556,.41) : finish
  const rosewood = steel('Fingerboard',custom ? 0x211c22 : 0x44211a,.47)
  const pearl = steel('Shell inlays',0xf7edd3,.28,.18)
  const dark = steel('Bakelite',0x14141b,.33)
  const rubber = steel('Foam',0x121218,.8)
  const tube = steel('Powder coat',0x2a2b32,.46,.48)
  const result = new T.Group()
  result.name = 'Backline / ' + type
  const instrument = new T.Group()
  instrument.userData.instrument = type
  instrument.name = bass ? 'Split-coil bass' : custom ? 'Single cut custom' : 'Double cut junior'
  result.add(instrument)
  instrument.position.set(0,.089,.084)
  instrument.rotation.x = -.167

  let parent = instrument
  function put(geometry,material,x,y,z) {
    const m = new T.Mesh(geometry.scale(mm,mm,mm),material)
    m.position.set(x*mm,y*mm,z*mm)
    parent.add(m)
    return m
  }
  function solid(shape,z,d,r,material,depth=r,segments=3) {
    const g = new T.ExtrudeGeometry(shape,{
      curveSegments:10, depth:d, bevelEnabled:r>0,
      bevelThickness:depth, bevelSize:r, bevelSegments:segments
    })
    const smooth = toCreasedNormals(g,Math.PI/3)
    // Keep the large planar faces flat. Averaging bevel normals onto the
    // ends of long cap triangles causes stretched specular highlights.
    const {position,normal} = smooth.attributes
    for (let i=0; i<position.count; i++) {
      const height = position.getZ(i)
      if (Math.abs(height-d-(r?depth:0))<1e-4) normal.setXYZ(i,0,0,1)
      if (Math.abs(height+(r?depth:0))<1e-4) normal.setXYZ(i,0,0,-1)
    }
    return put(smooth,material,0,0,z)
  }
  const box = (x,y,z,w,h,d,material) => put(new T.BoxGeometry(w,h,d),material,x,y,z)
  function disc(x,y,z,r,d,mat,n=16) {
    const m = put(new T.CylinderGeometry(r,r,d,n),mat,x,y,z)
    m.rotation.x = Math.PI/2
    return m
  }
  function rod(a,b,r,material,n=10,rEnd=r) {
    const v = vec(...b).sub(vec(...a))
    const center = v.clone().multiplyScalar(.5).add(vec(...a))
    const m = put(new T.CylinderGeometry(rEnd,r,v.length(),n),material,...center.toArray())
    m.quaternion.setFromUnitVectors(vec(0,1,0),v.normalize())
    return m
  }
  function screw(x,y,z,r=1.6) {
    disc(x,y,z,r,1.1,wire,10)
    box(x,y,z+.55,r*1.48,.5,.12,dark).rotation.z = x+y
  }

  // Bound carved cap on the Custom. The other two have roundover edges.
  const body = profile(bass,custom)
  if (custom) {
    solid(body,-42,33.8,6,finish,3)
    solid(body,-8.4,3,6.2,pearl,.7)
    solid(body,-6,1,4,finish,5,5)
  } else solid(body,-39,33,6,finish,6,5)
  rod([0,1,-22],[0,-6,-22],3,hw,12,6)
  const strapX = bass ? -70 : custom ? -48 : 0
  const strapY = bass ? 502 : custom ? 433 : 365
  if (bass || custom) rod([strapX,strapY-12,-22],[strapX,strapY+9,-22],3,hw,12,6)
  else disc(0,strapY,-48,5,8,hw)

  const scale = bass ? 864 : 628.65
  const bridge = bass ? 55 : custom ? 136 : 165
  const nut = bridge+scale
  const frets = bass ? 20 : 22
  const fretY = i => bridge + scale * 2**(-i/12)
  const bottom = fretY(frets)-7
  const w0 = bass ? 31.5 : 28, w1 = bass ? 20.6 : 21.5
  const boardWidth = y => w1+(w0-w1)*(nut-y)/(nut-bottom)

  // Loft the round neck section between the heel and nut.
  const neck = new T.PlaneGeometry(1,1,20,8)
  for (let j=0;j<=8;j++) for (let i=0;i<=20;i++) {
    const a = Math.PI*i/20, y = T.MathUtils.lerp(nut,bottom,j/8)
    const thickness = 16 + 4*j/8 + Math.max(0,j-6)*7
    neck.attributes.position.setXYZ(j*21+i,-boardWidth(y)*Math.cos(a),y,-thickness*Math.sin(a))
  }
  neck.setIndex(Array.from(neck.index.array).reverse())
  neck.computeVertexNormals()
  put(neck,maple,0,0,0)
  if (bass) {
    box(0,360,-46,51,69,2,wire)
    for (const x of [-18,18]) for (const y of [335,385]) disc(x,y,-47.7,3,1.5,dark)
  }
  const taper = (a,b) => outline([-a,bottom],[a,bottom],[b,nut],[-b,nut])
  if (custom) solid(taper(w0,w1),0,5,.25,pearl)
  solid(taper(w0-(custom?1.2:0),w1-(custom?1.2:0)),custom?4.7:0,custom?.5:5.2,.35,rosewood)
  box(0,nut+2,3.5,w1*2,4,8,pearl)
  for (let i=1;i<=frets;i++) {
    const y = fretY(i), w = boardWidth(y)-.55
    rod([-w,y,5.55],[w,y,5.55],1.02,wire,8)
    if (![3,5,7,9,12,15,17,19,21].includes(i) && !(custom && i===1)) continue
    const span = fretY(i-1)-y, c = y+span*.5
    if (custom) box(0,c,5.58,2*w-13,Math.min(17,span-5),.24,pearl)
    else for (const x of i===12 ? [-11,11] : [0]) disc(x,c,5.58,3.1,.24,pearl)
  }

  // Raised headstock veneer and slotted cover. Post ends are transformed
  // back to neck coordinates so the strings follow the break angle.
  const head = new T.Group()
  head.name = 'Peghead'
  head.position.set(0,(nut+4)*mm,.003)
  head.rotation.x = bass ? -.04 : -.184
  instrument.add(head)
  parent = head
  const blade = bass ? outline([-20,-3],
    [-19,30,-36,16,-35,43],[-7,189],[-4,227,55,226,55,189],
    [55,164,32,168,29,147],[20,90,62,76,31,38],[23,28,20,15,20,-3])
    : outline([-21,-3],[-24,21,-35,12,-35,31],[-29,75,-31,111,-37,153],
      [-14,150,-11,166,0,156],[11,166,14,150,37,153],
      [31,111,29,75,35,31],[35,12,24,21,21,-3])
  solid(blade,-17,15,1,maple)
  if (!bass) {
    solid(blade,-1.4,.8,.8,custom?pearl:dark,.5)
    if (custom) {
      const face = solid(blade,-.2,.5,.15,dark)
      face.scale.set(.982,.99,1)
      for (const x of [-8,0,8]) {
        const y = 76, h = x===0 ? 24 : 14
        solid(outline([x,y+h],[x+3,y],[x,y-h],[x-3,y]),.52,.22,0,pearl)
      }
    }
    solid(outline([-9,4],[-5,34],[0,43],[5,34],[9,4]),.6,1,.6,custom?dark:pearl)
    screw(0,8,2.3)
    screw(0,34,2.3)
  }
  // Mother-of-pearl star inlay, no imported graphics.
  const star = Array.from({length:10},(_,i)=>{
    const r = i%2===0 ? 10 : 4, a = Math.PI*i/5
    return [(bass?23:0)+r*Math.sin(a),(bass?191:135)+r*Math.cos(a)]
  })
  solid(outline(...star),bass?-.95:.6,.2,0,bass?dark:pearl)
  const posts = []
  head.updateMatrix()
  const strings = bass ? 4 : 6
  for (let i=0;i<strings;i++) {
    const side = bass || i<3 ? -1 : 1, row = bass || i<3 ? i : 5-i
    const x = bass ? -16+row*8 : 21.5*side, y = bass ? 42+row*43 : 37+row*37
    disc(x,y,1,bass?9:6,2.2,hw,12)
    disc(x,y,6.5,bass?5.3:3,12,hw)
    disc(x,y,9,bass?5.6:3.3,3.5,wire)
    disc(x,y,-20,bass?11:8,7,hw)
    const reach = bass?37:25
    rod([x,y,-19],[x+side*reach,y,-19],2.5,hw)
    const key = x+side*(reach+5)
    if (bass) {
      for (const [dx,dy] of [[0,-7],[0,7],[-9,0]]) disc(key+dx,y+dy,-19,8,3,hw)
    } else {
      const button = solid(outline([-6,-8],[0,-6,3,-7,6,-9],[6,9],[0,6,-3,7,-6,8]),-21.5,5,1,custom?hw:pearl)
      button.position.set(key*mm,y*mm,0)
      if(custom&&i===4)button.name='Treble B tuner'
      button.rotation.z = side===-1 ? Math.PI : 0
    }
    posts.push(vec(x,y,9).multiplyScalar(mm).applyMatrix4(head.matrix).divideScalar(mm).toArray())
  }
  parent = instrument

  if (custom) {
    for (const y of [181,278]) {
      box(0,y,2,89,46,4,dark)
      box(0,y,6.4,71,37,7,hw)
      for (const side of [-1,1]) {
        for (const k of [-1,1]) screw(41*side,y+19*k,4.35)
        screw(39*side,y,4.4,2)
      }
      for (let i=0;i<6;i++) screw((i-2.5)*10,y+(y>200?10:-10),10.1,2.2)
    }
    const guard = outline([46,302],[98,316,82,265,64,238],[46,183],
      [46,206],[29,206],[29,254],[46,254])
    solid(guard,3.3,1.6,.65,dark)
    screw(68,284,5.5)
    disc(-76,355,1.5,17,3,pearl)
    disc(-76,355,4.5,8,4,hw,6)
    rod([-76,355,6],[-80,364,22],2.5,hw)
    rod([-79,362,18],[-82,369,29],4,pearl)
  } else if (bass) {
    const guard = outline([-33,324],[-33,383],[-78,381,-37,478,-74,482],
      [-102,469,-96,381,-102,303],[-111,239,-93,179,-51,174],
      [58,170],[74,110,68,45,107,67],[163,103,127,190,105,246],
      [78,316,118,370,93,389],[74,396,85,351,33,349],[33,324])
    solid(guard,.2,1,.8,dark,.2)
    solid(guard,1.3,1,.4,steel('Mint guard',0xc9d6c3),.4)
    for (const [x,y] of [[-72,468],[-89,361],[-93,265],[-64,189],[47,188],[101,219],[90,373],[107,84]])
      screw(x,y,2.9)
    for (const side of [-1,1]) {
      const y = 212-side*15
      box(21*side,y,6,54,28,8,dark)
      for (const i of [9,27]) for (const delta of [-3,3]) disc((i+delta)*side,y,10.3,2.5,.9,wire)
      for (const x of [-1,43]) screw(x*side,y,10.1)
    }
  } else {
    const guard = outline([-46,244],[-41,285,-33,313,-29,331],
      [26,331],[55,326,79,373,104,357],[123,345,73,319,66,260],
      [55,211,33,239,-46,244])
    solid(guard,.65,1,.6,dark)
    for (const [x,y] of [[-38,251],[-24,324],[98,353],[60,249]]) screw(x,y,2.3)
    solid(outline([-56,209],[-39,226],[39,226],[56,209],[39,192],[-39,192]),1,2,1,dark)
    box(0,209,6,85,34,8,dark)
    for (let i=0;i<6;i++) screw((i-2.5)*10,209,10.2,2)
    for (const side of [-1,1]) screw(48*side,209,3.8)
  }

  const controls = bass ? [[94,175],[104,139]] : custom ?
    [[80,154],[124,132],[69,101],[111,80]] : [[79,171],[96,121]]
  for (const [x,y] of controls) {
    disc(x,y,5,12,4,hw,24)
    disc(x,y,10,10,10,bass?wire:dark,24)
    disc(x,y,15,7.8,1,hw,24)
    box(x,y+6,15.6,1.2,6,.3,custom?pearl:dark)
  }
  if (!custom) {
    const x = bass?96:117, y = 91
    disc(x,y,4,9,4,wire,6)
    disc(x,y,6.3,4,1,dark)
  }

  const tail = bridge-(bass?23:custom?46:8)
  if (bass) box(0,bridge-7,2,83,40,4,wire)
  else for (const y of custom?[tail,bridge]:[bridge]) {
    box(0,y,7,88,y===bridge?13:16,9,hw)
    for (const side of [-1,1]) {
      disc(38*side,y,7,6,14,hw)
      box(38*side,y,14.1,9,1,.4,dark)
    }
  }
  for (let i=0;i<strings;i++) {
    const k = i-(strings-1)*.5
    const x = k*(bass?19:10.4), nx = k*(bass?10.5:7)
    const radius = bass ? 1.28-i*.23 : .62-i*.075
    if (bass) {
      rod([x-8,bridge,8],[x+8,bridge,8],5.5,wire)
      box(x,tail,6,14,4,9,wire)
    } else box(x,bridge,12,8,6,3,hw)
    rod([x,tail,10],[x,bridge,14],radius,wire,6)
    if(!liveStrings)rod([x,bridge,14],[nx,nut,8],radius,wire,6)
    rod([nx,nut,8],posts[i],radius,wire,6)
  }

  // Folding tripod and padded saddles. Locate each contact point using
  // the lower rim curve so body, cradle and neck fork share the same rake.
  parent = result
  instrument.updateMatrix()
  const world = (x,y,z) => vec(x,y,z).multiplyScalar(mm).applyMatrix4(instrument.matrix).divideScalar(mm).toArray()
  const hub = world(0,86,-91)
  for (const foot of [[-183,11,159],[183,11,159],[0,11,-218]]) {
    rod(hub,foot,8,tube)
    rod(vec(...foot).lerp(vec(...hub),.145).toArray(),foot,11,rubber)
    put(new T.SphereGeometry(11,10,6),rubber,...foot)
  }
  const fork = bass?703:607
  rod(hub,world(0,421,-91),12,tube)
  rod(world(0,415,-91),world(0,fork,-91),9,tube)
  rod(world(0,407,-91),world(0,441,-91),15,rubber)
  rod(hub,world(0,45,-66),9,tube)
  for (const s of [-1,1]) {
    const x = 86*s
    const pts = body.getPoints(80)
    const lower = pts.filter(p=>p.y<80).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]
    const contact = lower.y-6-10
    rod(world(0,45,-66),world(x,contact,-66),7,tube)
    rod(world(x,contact,-66),world(x,contact,13),10,rubber)
    rod(world(x,contact,13),world(x,contact+35,19),9,rubber)
    rod(world(0,fork,-91),world(34*s,fork,-42),7,tube)
    rod(world(34*s,fork,-42),world(34*s,fork,19),9,rubber)
    rod(world(34*s,fork,19),world(34*s,fork+12,19),9,rubber)
  }
  return result
}
