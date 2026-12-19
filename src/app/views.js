import { Vector3 } from 'three'

const V = (x, y, z) => new Vector3(x, y, z)

// Every camera is a framing rule evaluated against the fretting-hand frame at
// time t, so the shot keeps following the hand through a slide. `dir` runs from
// the subject to the eye, expressed in the pose's own basis: +Y is up the neck
// toward the nut, +Z leaves the fretboard face, +X is the treble side.
export const VIEWS = [
  {
    id: 'neck', label: '左手 · 指板正面', hint: '看品位与指法', marks: true,
    frame: ({ point, front, hand }) => ({
      target: point(.014, hand, .024),
      dir: front(V(-.115, .053, 1)),
      up: front(V(-1, .155, 0)),
      span: .316, fov: 29
    })
  },
  {
    id: 'side', label: '左手 · 斜上方', hint: '看手腕与拇指', marks: true,
    frame: ({ point, front, hand }) => ({
      target: point(.013, hand, .026),
      dir: front(V(-.66, 1.26, 1)),
      up: front(V(-1, .28, 0)),
      span: .236, fov: 29
    })
  },
  {
    // The lesson's own "left hand, from the side": same framing rule as `neck`
    // but further back and swung round, so the wrist stays in shot.
    id: 'high', label: '左手 · 侧视', hint: '看换把时的手腕', marks: true,
    frame: ({ point, front, hand }) => ({
      target: point(.014, hand, .024),
      dir: front(V(-.39, -.21, 1)),
      up: front(V(-1, .155, 0)),
      span: .422, fov: 29
    })
  },
  {
    // Looks down the neck from above the hand, the way a student sees their own
    // fretboard. The headstock sits at the top of the frame and the fret wires
    // read as rungs instead of a diagonal.
    id: 'over', label: '吉他俯视', hint: '沿琴颈往下看', marks: true,
    frame: ({ point, front, hand }) => ({
      target: point(-.018, hand + .014, .010),
      dir: front(V(-.10, .72, .69)),
      up: front(V(-.05, .70, -.72)),
      span: .40, fov: 32
    })
  },
  {
    id: 'pick', label: '右手拨弦', hint: '看拨片入弦深度',
    frame: ({ point, front }) => ({
      target: point(-.002, .219, .027),
      dir: front(V(-.202, .31, 1)),
      up: V(0, 1, 0),
      span: .319, fov: 29
    })
  },
  {
    id: 'duo', label: '双手同框', hint: '看两手如何对齐',
    frame: ({ point }) => ({
      target: point(.002, .398, .024),
      dir: V(.105, .133, 1),
      up: V(0, 1, 0),
      span: .974, fov: 29
    })
  },
  {
    id: 'angle', label: '侧面全身', hint: '看整体姿态', world: true, fullFigure: true,
    frame: ({ aspect = 1.9, height = 1.56, pelvis = V(0,.82,0) }) => ({
      // span is horizontal. Preserve a head-to-shoes vertical field of view
      // in both the main canvas and the usually wider split-screen preview.
      target: V(pelvis.x + .045, height * .5, pelvis.z + .04),
      dir: V(-.38, .33, 1),
      up: V(0, 1, 0),
      span: Math.max(1.14, height * 1.18 * aspect), fov: 29
    })
  },
  {
    // World-space framing: the performer's torso, not the moving hand.
    id: 'waist', label: '正面中景', hint: '开场与收尾', world: true,
    frame: () => ({
      target: V(.055, 1.113, .064),
      dir: V(.055, .039, 1),
      up: V(0, 1, 0),
      span: 1.838, fov: 26
    })
  }
]

export const viewById = id => VIEWS.find(v => v.id === id) || VIEWS[0]
export const DEFAULT_MAIN = 'neck'
export const DEFAULT_INSET = 'pick'
