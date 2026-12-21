import { createStage } from '../lesson/stage.js'
import { dragView } from '../lesson/orbit.js'
import { notation } from '../lesson/tab.js'
import { lessons, sections, beat, total, bpm } from '../lesson/lesson.js'
import { paper, overlay } from './paper.js'
import { VIEWS, viewById, DEFAULT_MAIN, DEFAULT_INSET } from './views.js'
import { createMixer } from './mixer.js'
import { createDeck } from './audio.js'
import { loadJson } from '../native/assets.js'

const $ = id => document.getElementById(id)
const scene = $('scene'), overlayCanvas = $('overlay'), sheet = $('tab')
const stageBox = $('stage')
const mobile = matchMedia('(max-width: 760px), (pointer: coarse) and (hover: none), (max-height: 500px) and (max-width: 1000px)')
const SPEEDS = [.25, .5, .75, 1, 1.25]
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const LAYOUT = 'boochi-lesson:layout:v1'
const readLayout = () => { try { return JSON.parse(localStorage.getItem(LAYOUT)) || {} } catch { return {} } }
const writeLayout = rail => { try { localStorage.setItem(LAYOUT, JSON.stringify({ rail })) } catch {} }

const [tabEvents, scoreEvents] = await Promise.all([
  loadJson('data/tab.json'),
  loadJson('data/score.json')
]).catch(e => { fail('谱面数据载入失败：' + e.message); throw e })

const stage = await createStage({ canvas: scene, modelUrl: 'assets/bocchi.bin' })
const score = notation(tabEvents)
const tabCtx = sheet.getContext('2d', { alpha: false })
const tabUi = paper(tabCtx)
const overlayCtx = overlayCanvas.getContext('2d')

const app = {
  main: DEFAULT_MAIN,
  inset: DEFAULT_INSET,
  insetOn: true,
  autoCut: false,
  rail: clamp(readLayout().rail ?? .34, .26, .46),
  t: 0,
  playing: false,
  speed: 1,
  shot: DEFAULT_MAIN,
  scrubbing: false
}

let deck = null, deckBusy = false
const mixer = createMixer($('strips'), { apply: m => deck?.setMix(m) })

const hint = $('viewMenu').querySelector('header p')
const mouseHint = hint.textContent
function syncLayout() {
  document.body.classList.toggle('mobile', mobile.matches)
  hint.textContent = mobile.matches ? '单指旋转，双指平移或缩放，双击复位。' : mouseHint
  if (mobile.matches) $('bar').before($('caption'))
  else stageBox.append($('caption'))
}
mobile.addEventListener('change', syncLayout)
syncLayout()
$('tips').addEventListener('click', () => {
  const open = $('caption').classList.toggle('expanded')
  $('tips').setAttribute('aria-expanded', String(open))
})
buildViewMenu()
buildSpeedChips()
bindRail()
bindTransport()
bindOrbit()
bindChrome()
$('length').textContent = clock(total)
$('seek').max = total
setSpeed(1)
resize()
new ResizeObserver(resize).observe(stageBox)
requestAnimationFrame(frame)
done()

/* ── frame loop ──────────────────────────────────────────────────── */
let lastStatus = '', lastClock = '', lastMeter = 0, lastDock = '', layout = null

function frame() {
  requestAnimationFrame(frame)
  if (deck?.running) app.t = clamp(deck.time(), 0, total)
  const shot = pickViews()
  app.shot = shot.main
  // Sharing one angle for both frames would draw the same camera twice.
  const insetId = !mobile.matches && app.insetOn && shot.inset !== shot.main ? shot.inset : null
  const { views, rects } = stage.render({ main: shot.main, inset: insetId, compact: mobile.matches, t: app.t, rail: app.rail })
  rects.insetId = insetId
  layout = rects
  dockRail(rects)
  const marks = [...views[shot.main].marks, ...(insetId ? views[insetId].marks : [])]
  overlay(overlayCtx, overlayCanvas.clientWidth, overlayCanvas.clientHeight, marks, insetId ? rects : null)
  drawSheet()
  paintStatus(shot, insetId)
  if (deck && performance.now() - lastMeter > 90) { lastMeter = performance.now(); mixer.meters(deck.meters()) }
  if (app.playing && deck && !deck.running && app.t >= total - .05) stop()
}

// The coaching panel is the lower half of the rail, so it only needs re-docking
// when the rail geometry changes, not on every frame.
function dockRail(rects) {
  const key = rects.inset ? rects.inset.w + 'x' + rects.inset.h : 'off'
  if (key === lastDock) return
  lastDock = key
  stageBox.classList.toggle('rail', !!rects.inset)
  stageBox.style.setProperty('--rail', (rects.inset?.w ?? 0) + 'px')
  stageBox.style.setProperty('--inset-h', (rects.inset?.h ?? 0) + 'px')
}

// The lesson table carries the shot the video cut to at each line; manual mode
// ignores it so a learner can sit on one angle for a whole phrase.
function pickViews() {
  if (!app.autoCut) return { main: app.main, inset: app.inset }
  const line = lessons.findLast(r => app.t >= r[0]) ?? lessons[0]
  return { main: viewById(line[1]).id, inset: viewById(line[2]).id }
}

function cssSize() {
  const r = stageBox.getBoundingClientRect()
  return { width: r.width, height: r.height }
}

// The sheet keeps its printed 1920×339 box and is letter-scaled into whatever
// height the layout gives it, so the engraving stays legible at any window size.
function drawSheet() {
  const w = sheet.clientWidth, h = sheet.clientHeight
  if (!w || !h) return
  const dpr = Math.min(devicePixelRatio || 1, 2)
  if (sheet.width !== Math.round(w * dpr) || sheet.height !== Math.round(h * dpr)) {
    sheet.width = Math.round(w * dpr); sheet.height = Math.round(h * dpr)
  }
  // Show fewer upcoming notes on narrow screens without squeezing their numbers.
  const span = mobile.matches ? Math.min(1920, 339 * w / h) : 1920
  tabCtx.setTransform(sheet.width / span, 0, 0, sheet.height / 339, 0, -741 * sheet.height / 339)
  score.draw(tabUi, app.t, false, [0, total], false, Math.max(200, span * 548 / 1920))
}

function paintStatus(shot, insetId) {
  const t = app.t
  const seconds = clock(t)
  if (seconds !== lastClock) {
    lastClock = seconds
    $('elapsed').textContent = seconds
  }
  if (!app.scrubbing) {
    $('seek').value = t
    $('seek').style.setProperty('--p', (t / total * 100).toFixed(2))
  }
  const j = Math.floor((t + .0001) / beat)
  $('beats').querySelectorAll('i').forEach((el, i) => el.classList.toggle('now', i === j % 4 && t <= 221))
  const section = sections.findLast(r => r[0] <= t)?.[1] ?? '预备'
  const barNumber = Math.min(177, 1 + Math.floor(j / 4))
  const line = lessons.findLast(r => t >= r[0]) ?? lessons[0]
  const key = [section, barNumber, shot.main, insetId ?? '-', line[0]].join('|')
  if (key === lastStatus) return
  lastStatus = key
  if (app.autoCut) syncViews()
  $('sectionName').textContent = section
  $('barNumber').textContent = '第 ' + String(barNumber).padStart(3, '0') + ' 小节'
  $('captionKicker').textContent = '练习要点'
  $('captionTitle').textContent = line[3]
  $('captionUpper').textContent = line[4]
  $('captionLower').textContent = line[5]
  $('insetFlag').hidden = !insetId
  if (insetId) $('insetFlag').textContent = viewById(insetId).label
  $('mainFlag').textContent = viewById(shot.main).label
}

/* ── views ───────────────────────────────────────────────────────── */
function buildViewMenu() {
  const chip = (id, group) => {
    const v = viewById(id)
    const b = document.createElement('button')
    b.className = 'chip'; b.type = 'button'; b.textContent = v.label
    b.title = v.hint ?? ''
    b.dataset.view = id
    b.setAttribute('role', 'radio')
    b.addEventListener('click', () => {
      if (app.autoCut) {
        Object.assign(app, pickViews())
        app.autoCut = false
        $('autoCut').setAttribute('aria-pressed', 'false')
      }
      app[group] = id
      if (mobile.matches && !$('viewMenu').hidden) $('viewsButton').click()
      syncViews()
    })
    return b
  }
  $('mainViews').replaceChildren(...VIEWS.map(v => chip(v.id, 'main')))
  $('insetViews').replaceChildren(...VIEWS.map(v => chip(v.id, 'inset')))
  $('insetOn').checked = app.insetOn
  $('insetOn').addEventListener('change', e => { app.insetOn = e.target.checked; syncViews() })
  $('resetOrbit').addEventListener('click', () => stage.orbit.resetAll())
  syncViews()
}

function syncViews() {
  const selected = pickViews()
  for (const [group, box] of [['main', $('mainViews')], ['inset', $('insetViews')]]) {
    for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.view === selected[group]))
  }
  $('insetViews').setAttribute('aria-disabled', String(!app.insetOn))
  $('railSize').disabled = !app.insetOn
  $('mainFlag').textContent = viewById(app.autoCut ? app.shot : app.main).label
  $('insetFlag').textContent = viewById(app.inset).label
}

/* ── rail ────────────────────────────────────────────────────────── */
function bindRail() {
  const slider = $('railSize'), readout = $('railValue')
  slider.value = Math.round(app.rail * 100)
  const show = () => { readout.textContent = Math.round(app.rail * 100) + '%' }
  show()
  slider.addEventListener('input', e => {
    app.rail = clamp(+e.target.value / 100, .26, .46)
    show()
    writeLayout(app.rail)
  })
}

/* ── orbit ───────────────────────────────────────────────────────── */
// The rail is a second camera in the same canvas, so a drag has to be credited
// to whichever panel the pointer started in, and scaled by that panel's own
// size: a quarter turn of the sub-screen should feel like a quarter turn of the
// main one, not like a fifth of it.
function panelUnder(e) {
  const main = layout?.main ?? { x: 0, y: 0, w: innerWidth, h: innerHeight }
  const box = layout?.inset
  if (!box) return { id: app.shot, rect: main }
  const rect = scene.getBoundingClientRect()
  const x = e.clientX - rect.left, y = e.clientY - rect.top
  const inside = x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
  return inside ? { id: layout.insetId, rect: box } : { id: app.shot, rect: main }
}

function bindTouch() {
  let previous, panel, tap
  function sample(touches) {
    const [a, b = a] = touches
    return {
      x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    }
  }
  function rebase(e) {
    const points = e.targetTouches
    if (!points.length) { previous = panel = null; return }
    panel ??= panelUnder(points[0])
    previous = sample(points)
    if (points.length !== 1 || e.type !== 'touchstart') { tap = null; return }
    if (tap && tap.id === panel.id && e.timeStamp - tap.time < 310 &&
        Math.hypot(previous.x - tap.x, previous.y - tap.y) < 24) {
      stage.orbit.reset(panel.id)
      tap = null
    } else tap = { ...previous, id: panel.id, time: e.timeStamp }
  }
  for (const type of ['touchstart', 'touchend', 'touchcancel']) scene.addEventListener(type, rebase)
  scene.addEventListener('touchmove', e => {
    if (!previous || !e.targetTouches.length) return
    tap = null
    const next = sample(e.targetTouches)
    const spin = stage.orbit.of(panel.id)
    if (previous.distance > 5 && next.distance > 5)
      spin.zoom = clamp(spin.zoom * previous.distance / next.distance, .32, 3.4)
    dragView(spin, next.x - previous.x, next.y - previous.y, panel.rect, e.targetTouches.length > 1)
    previous = next
  })
}

function bindOrbit() {
  bindTouch()
  let drag = null
  scene.addEventListener('contextmenu', e => e.preventDefault())
  scene.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || drag || (e.button !== 0 && e.button !== 2)) return
    if (e.button === 2) e.preventDefault()
    scene.setPointerCapture(e.pointerId)
    scene.classList.add('dragging')
    const { id, rect } = panelUnder(e)
    drag = { id, rect, pointer: e.pointerId, pan: e.button === 2, x: e.clientX, y: e.clientY }
  })
  scene.addEventListener('pointermove', e => {
    if (drag?.pointer !== e.pointerId) return
    if (!(e.buttons & (drag.pan ? 2 : 1))) return release()
    dragView(stage.orbit.of(drag.id), e.clientX - drag.x, e.clientY - drag.y, drag.rect, drag.pan)
    drag.x = e.clientX
    drag.y = e.clientY
  })
  function release(e) {
    if (!drag || (e?.pointerId != null && e.pointerId !== drag.pointer)) return
    const { pointer } = drag
    drag = null
    scene.classList.remove('dragging')
    if (scene.hasPointerCapture(pointer)) scene.releasePointerCapture(pointer)
  }
  scene.addEventListener('pointerup', release)
  scene.addEventListener('pointercancel', release)
  scene.addEventListener('lostpointercapture', release)
  window.addEventListener('blur', release)
  scene.addEventListener('wheel', e => {
    e.preventDefault()
    const spin = stage.orbit.of(panelUnder(e).id)
    spin.zoom = clamp(spin.zoom * Math.exp(clamp(e.deltaY, -120, 120) * .0016), .32, 3.4)
  }, { passive: false })
  scene.addEventListener('dblclick', e => stage.orbit.reset(panelUnder(e).id))
}

/* ── transport ───────────────────────────────────────────────────── */
function buildSpeedChips() {
  for (let i = 4; i <= 30; i++) $('mobileSpeed').add(new Option(i / 20 + '×', i / 20))
  $('mobileSpeed').onchange = e => setSpeed(+e.target.value)
  $('speedChips').replaceChildren(...SPEEDS.map(v => {
    const b = document.createElement('button')
    b.type = 'button'; b.textContent = v + '×'; b.dataset.speed = v
    b.addEventListener('click', () => setSpeed(v))
    return b
  }))
  $('speedFine').addEventListener('input', e => setSpeed(+e.target.value))
}

// Slowing down restarts the look-ahead scheduler at the current position, so the
// fader moves the whole band together instead of stretching one voice.
function setSpeed(value) {
  app.speed = clamp(value, .2, 1.5)
  $('speedValue').textContent = app.speed.toFixed(2) + '×'
  $('speedFine').value = app.speed
  $('mobileSpeed').value = $('speedFine').value
  $('tempo').textContent = (bpm * app.speed).toFixed(1) + ' BPM'
  for (const b of $('speedChips').children) b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.speed - app.speed) < .001))
  deck?.setSpeed(app.speed)
}

function bindTransport() {
  $('play').addEventListener('click', () => app.playing ? stop() : play())
  const seekBar = $('seek')
  seekBar.addEventListener('pointerdown', () => { app.scrubbing = true })
  addEventListener('pointerup', () => { app.scrubbing = false })
  seekBar.addEventListener('input', e => seek(+e.target.value))
  $('prev').addEventListener('click', () => jump(-1))
  $('next').addEventListener('click', () => jump(1))
}

// The AudioContext can only be built after a gesture, and decoding 54 CC0
// samples takes a moment, so the band is loaded on the first play instead.
async function ensureDeck() {
  if (deck) return deck
  if (deckBusy) return null
  deckBusy = true
  $('play').disabled = true
  $('loaderNote').textContent = '正在装载 CC0 采样与放大器'
  $('loader').classList.remove('done')
  try {
    deck = await createDeck({ score: scoreEvents })
    deck.setSpeed(app.speed)
    deck.setVolume(.8)
    deck.setMix(mixer.mix)
  } catch (e) {
    fail('音频装载失败：' + e.message)
  } finally {
    deckBusy = false
    $('play').disabled = false
    done()
  }
  return deck
}

async function play() {
  const d = await ensureDeck()
  if (!d) return
  await d.resume()
  app.playing = true
  $('play').setAttribute('aria-pressed', 'true')
  $('play').setAttribute('aria-label', '暂停')
  if (app.t >= total - .05) seek(0)
  d.play(app.t)
}

function stop() {
  app.playing = false
  $('play').setAttribute('aria-pressed', 'false')
  $('play').setAttribute('aria-label', '播放')
  deck?.pause()
}

function seek(t) {
  app.t = clamp(t, 0, total)
  deck?.seek(app.t)
}

function jump(dir) {
  const marks = lessons.map(l => l[0]).concat(total)
  const next = dir > 0
    ? marks.find(m => m > app.t + .35) ?? total
    : [...marks].reverse().find(m => m < app.t - .6) ?? 0
  seek(next)
}

/* ── chrome ──────────────────────────────────────────────────────── */
function bindChrome() {
  const menu = $('viewMenu'), button = $('viewsButton')
  const openMenu = on => { menu.hidden = !on; button.setAttribute('aria-expanded', String(on)) }
  button.addEventListener('click', e => { e.stopPropagation(); openMenu(menu.hidden) })
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) openMenu(false) })
  $('autoCut').addEventListener('click', e => {
    app.autoCut = !app.autoCut
    e.currentTarget.setAttribute('aria-pressed', String(app.autoCut))
    syncViews()
  })
  const drawer = $('mixer'), mixButton = $('mixerButton')
  const setDrawer = on => {
    mixButton.setAttribute('aria-expanded', String(on))
    if (on) { drawer.hidden = false; requestAnimationFrame(() => drawer.classList.remove('opening')) }
    else { drawer.classList.add('opening'); setTimeout(() => { drawer.hidden = true }, 260) }
  }
  drawer.classList.add('opening')
  mixButton.addEventListener('click', () => setDrawer(drawer.hidden))
  $('mixerClose').addEventListener('click', () => setDrawer(false))
  $('clearMutes').addEventListener('click', () => mixer.clearMutes())
  const drop = $('practice')
  drop.addEventListener('click', () => {
    mixer.practice()
    drop.setAttribute('aria-pressed', 'true')
    setTimeout(() => drop.setAttribute('aria-pressed', 'false'), 900)
  })
  $('localAudio').addEventListener('change', async e => {
    const file = e.target.files?.[0]
    if (!file) return
    const d = await ensureDeck()
    if (!d) return
    const box = e.target.closest('.file')
    box.querySelector('span').textContent = '正在解码 ' + file.name.slice(0, 24)
    try {
      await d.attachLocal(file)
      box.classList.add('loaded')
      box.querySelector('span').textContent = file.name.slice(0, 30)
      mixer.showLocal(true)
      d.setMix(mixer.mix)
    } catch {
      box.classList.remove('loaded')
      box.querySelector('span').textContent = '这个文件无法解码，换一个试试'
    }
  })
  let bare = false
  const setBare = () => { bare = !bare; document.body.classList.toggle('bare', bare); $('back').hidden = !bare }
  $('hideChrome').addEventListener('click', setBare)
  $('back').addEventListener('click', setBare)
  addEventListener('keydown', e => {
    if (e.target.matches('input,select,textarea') || e.metaKey || e.ctrlKey) return
    // Arrow keys nudge by fifth so a learner can settle between the presets;
    // the chips jump to the speeds the video was practised at.
    const step = dir => setSpeed(app.speed * (dir > 0 ? 1.2 : 1 / 1.2))
    const keys = {
      ' ': () => app.playing ? stop() : play(),
      ArrowRight: () => jump(1),
      ArrowLeft: () => jump(-1),
      ArrowUp: () => step(1),
      ArrowDown: () => step(-1),
      v: () => button.click(),
      x: () => setDrawer(drawer.hidden),
      h: setBare,
      r: () => stage.orbit.resetAll(),
      c: () => $('autoCut').click()
    }
    const fn = keys[e.key] ?? (/^[1-8]$/.test(e.key) ? () => { app.main = VIEWS[+e.key - 1].id; syncViews() } : null)
    if (fn) { e.preventDefault(); fn() }
  })
}

function resize() {
  const { width, height } = cssSize()
  stage.resize(width, height)
  const dpr = Math.min(devicePixelRatio || 1, 2)
  overlayCanvas.width = Math.round(width * dpr); overlayCanvas.height = Math.round(height * dpr)
  overlayCanvas.style.width = width + 'px'; overlayCanvas.style.height = height + 'px'
  overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function done() { $('loader').classList.add('done') }
function fail(message) {
  const box = $('loader')
  if (!box) return
  box.classList.add('error'); box.classList.remove('done')
  box.querySelector('b').textContent = '无法开始'
  box.querySelector('span').textContent = message
}
addEventListener('error', e => fail(e.message))
