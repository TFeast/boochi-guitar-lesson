// Guardrail for the camera registry and the published data files. A view whose
// framing collapses to NaN, or a lesson row pointing at a renamed shot, is the
// kind of mistake that only shows up as a black canvas.
import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { Vector3 } from 'three'
import { VIEWS, viewById, DEFAULT_MAIN, DEFAULT_INSET } from '../src/app/views.js'
import { makeOrbit, dragView, orbitFrame } from '../src/lesson/orbit.js'
import { lessons, drills, sections, focus, beat, bar, total, bpm } from '../src/lesson/lesson.js'

const problems = []
const fail = message => problems.push(message)
const finite = v => Number.isFinite(v?.x) && Number.isFinite(v?.y) && Number.isFinite(v?.z)
const point = (x, y, z) => new Vector3(x, y, z)
const front = v => v.clone()

const ids = VIEWS.map(v => v.id)
if (new Set(ids).size !== ids.length) fail('重复的视角 id：' + ids.join(', '))
for (const v of VIEWS) {
  if (!v.label) fail(v.id + ' 缺少名称')
  if (typeof v.frame !== 'function') fail(v.id + ' 缺少 frame()')
  for (const hand of [.328, .5, .69]) {
    const f = v.frame({ point, front, hand, V: (x, y, z) => new Vector3(x, y, z) })
    if (!finite(f.target) || !finite(f.dir) || !finite(f.up)) fail(v.id + ' 在 hand=' + hand + ' 时相机坐标为 NaN')
    if (!(f.dir.lengthSq() > 1e-6) || !(f.up.lengthSq() > 1e-6)) fail(v.id + ' 在 hand=' + hand + ' 时方向向量为零')
    if (Math.abs(f.dir.clone().normalize().dot(f.up.clone().normalize())) > .999) fail(v.id + ' 在 hand=' + hand + ' 时视线与上方向共线')
    if (!(f.span > .01 && f.span < 12)) fail(v.id + ' 在 hand=' + hand + ' 时取景尺寸异常：' + f.span)
    if (!(f.fov >= 10 && f.fov <= 90)) fail(v.id + ' 焦距异常：' + f.fov)
  }
}

// A point at the pivot should travel with the cursor at any zoom, even
// when a tilted preset has been orbited around to its opposite side.
const orbit = makeOrbit()
for (const view of VIEWS) {
  const base = view.frame({ point, front, hand: .5 })
  for (const rect of [{ w: 960, h: 680 }, { w: 270, h: 157 }]) {
    const spin = orbit.of(view.id)
    const before = orbitFrame(base, spin, .94)
    dragView(spin, 40, -25, rect, false)
    const rotated = orbitFrame(base, spin, .94)
    const right = before.up.clone().cross(before.dir)
    if (rotated.dir.dot(before.up) >= 0 || rotated.dir.dot(right) >= 0) fail(view.id + ' 拖动方向错误')
    for (const zoom of [.32, 1, 3.4]) {
      spin.zoom = zoom
      spin.yaw += 1.5
      const start = orbitFrame(base, spin, .94)
      dragView(spin, 64, -38, rect, true)
      const end = orbitFrame(base, spin, .94)
      const delta = start.target.sub(end.target).multiplyScalar(rect.w / end.span)
      const dx = delta.dot(end.up.clone().cross(end.dir)), dy = -delta.dot(end.up)
      if (Math.hypot(dx-64, dy+38, delta.dot(end.dir)) > 1e-6 || !start.dir.equals(end.dir))
        fail(view.id + ' 平移与鼠标不同步')
    }
    orbit.reset(view.id)
    if (orbit.of(view.id).pan.lengthSq() || orbit.of(view.id).zoom !== 1) fail(view.id + ' 未复位')
  }
}

// viewById() falls back quietly, so a stale row must be caught here instead.
for (const [name, rows] of [['lessons', lessons], ['drills', drills]]) {
  for (const [i, row] of rows.entries()) {
    for (const cell of name === 'lessons' ? [row[1], row[2]] : []) {
      if (!ids.includes(cell)) fail(name + '[' + i + '] 指向不存在的视角 ' + cell)
    }
    if (!Number.isFinite(row[0])) fail(name + '[' + i + '] 起始时间不是数字')
  }
}
for (let i = 1; i < lessons.length; i++) {
  if (lessons[i][0] <= lessons[i - 1][0]) fail('lessons 第 ' + i + ' 行时间没有递增：' + lessons[i][0])
}
if (!ids.includes(DEFAULT_MAIN) || !ids.includes(DEFAULT_INSET)) fail('默认视角不在注册表里')
for (const [start, end, label] of [...drills, focus]) {
  if (!(start >= 0 && end <= total && end > start)) fail('慢练段落 ' + label + ' 超出曲长')
}
for (let i = 1; i < sections.length; i++) {
  if (sections[i][0] <= sections[i - 1][0]) fail('sections 第 ' + i + ' 段没有递增')
}
if (Math.abs(beat * bpm - 60) > 1e-9 || Math.abs(bar - beat * 4) > 1e-12) fail('拍长与小节长度不一致')

const files = {
  'public/assets/bocchi.bin': 2_000_000,
  'public/data/tab.json': 1000,
  'public/data/score.json': 10_000
}
for (const [path, minimum] of Object.entries(files)) {
  const abs = resolve(process.cwd(), path)
  if (!existsSync(abs)) { fail('缺少 ' + path + '，先运行 npm run bake 或重新导出谱面'); continue }
  if (statSync(abs).size < minimum) fail(path + ' 小得不正常')
}

const tabPath = resolve(process.cwd(), 'public/data/tab.json')
if (existsSync(tabPath)) {
  const events = JSON.parse(readFileSync(tabPath, 'utf8'))
  const strings = new Set()
  for (const n of events) for (const s of n.stops) strings.add(s.s)
  if (events.length < 500) fail('tab.json 只有 ' + events.length + ' 个音')
  if (strings.size !== 6) fail('tab.json 覆盖 ' + strings.size + ' 根弦，应为 6 根')
  console.log('谱面：' + events.length + ' 个音符 · ' + strings.size + ' 根弦')
}

console.log('视角：' + ids.join(' / '))
console.log('台词：' + lessons.length + ' 句 · 段落：' + sections.length + ' · 慢练：' + drills.length + ' · 总长 ' + total + ' 秒')
if (problems.length) {
  for (const p of problems) console.error('✗ ' + p)
  process.exit(1)
}
console.log('✓ 视角表与谱面数据一致')
