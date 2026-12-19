import { loadSamples, liveDrums, concertStrings } from '../performance/sound.js'
import { drumBank } from '../performance/drum-bank.js'
import { createMix } from '../performance/mix/audio.js'
import { normalizeMix, tracks as CHANNELS } from '../performance/mix/settings.js'
import { readTones } from '../performance/guitar/settings.js'
import { guardedOutput } from '../performance/guitar/effects.js'
import { nextIndex } from '../performance/score.js'

// Four synthesised channels, plus the desk's spare bus that carries whatever
// audio the player loads from their own machine. Nothing copyrighted is bundled;
// every note is built from CC0 single picks.
const LOOK_AHEAD = .32

export async function createDeck({ score }) {
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const bank = await loadSamples(ctx, drumBank)
  const main = ctx.createGain()
  main.gain.value = .93
  guardedOutput(ctx, main)
  let mix = normalizeMix()
  const desk = createMix(ctx, main, mix, false)
  const buses = {}
  for (const role of CHANNELS) {
    const bus = ctx.createGain()
    bus.connect(desk.inputs[role])
    buses[role] = bus
  }
  const stereo = ctx.createChannelMerger(2)
  stereo.connect(buses.drums)
  const kit = liveDrums(ctx, bank, stereo, mix.drums)
  const strings = concertStrings(ctx, bank, buses, readTones())
  const events = [
    ...score.tracks.drums.map(e => ({ ...e, role: 'drums' })),
    ...score.tracks.lead, ...score.tracks.rhythm, ...score.tracks.bass
  ].sort((a, b) => a.time - b.time)

  let startAt = 0, cursor = 0, speed = 1, index = 0, timer = 0, running = false, volume = .8
  let local = { buffer: null, source: null }
  const time = () => running ? cursor + (ctx.currentTime - startAt) * speed : cursor

  // A string held across a seek has to finish ringing, so re-arm every voice
  // that was already sounding when the transport lands on the new cursor.
  function resumeHeld(from) {
    for (let j = nextIndex(events, from - 1e-6) - 1; j >= 0; j--) {
      const e = events[j]
      if (e.role === 'drums' || from >= e.time + e.duration + (e.bassRelease ?? 0)) continue
      if (from >= e.time) strings.pick(e, ctx.currentTime, speed, from - e.time)
    }
  }
  function scan() {
    if (!running) return
    const now = ctx.currentTime, end = now + LOOK_AHEAD
    while (index < events.length) {
      const e = events[index]
      const when = startAt + (e.time - cursor) / speed
      if (when > end) break
      index++
      if (when < now - .065) continue
      const at = Math.max(now, when)
      if (e.role === 'drums') kit.strike(e, at)
      else strings.pick(e, at, speed)
    }
    if (index >= events.length) { clearInterval(timer); timer = 0 }
  }
  function halt() {
    running = false
    clearInterval(timer); timer = 0
    strings.damp()
    kit.stop()
    stopLocal()
  }
  function begin(t) {
    halt()
    cursor = t
    startAt = ctx.currentTime + .042
    index = nextIndex(events, t - 1e-6)
    strings.start(startAt, t, speed, score.pedals)
    resumeHeld(t)
    playLocal()
    running = true
    timer = setInterval(scan, 36)
    scan()
  }
  function playLocal() {
    if (!local.buffer) return
    const source = ctx.createBufferSource()
    source.buffer = local.buffer
    source.playbackRate.value = speed
    source.connect(buses.vocal)
    source.start(startAt, cursor)
    local.source = source
  }
  function stopLocal() {
    try { local.source?.stop() } catch { /* already ended */ }
    local.source?.disconnect()
    local.source = null
  }

  return {
    ctx, buses, duration: score.duration,
    time,
    get running() { return running },
    get speed() { return speed },
    async resume() { if (ctx.state !== 'running') await ctx.resume() },
    play(t = cursor) { begin(Math.max(0, Math.min(t, score.duration))) },
    pause() { if (running) { const t = time(); halt(); cursor = t } },
    seek(t) { const was = running; t = Math.max(0, Math.min(t, score.duration)); if (was) begin(t); else cursor = t },
    // Resuming from the new cursor keeps every schedule ramp and playbackRate in
    // agreement with the visual timeline, which is what a speed change means.
    setSpeed(value) { const was = running, t = time(); speed = value; if (was) begin(t) },
    setVolume(v) { volume = v; main.gain.setTargetAtTime(.93 * v, ctx.currentTime, .008) },
    getVolume: () => volume,
    setMix(next) { mix = normalizeMix(next); desk.update(mix); kit.updateParts(mix.drums) },
    getMix: () => mix,
    meters: () => desk.meters(),
    async attachLocal(file) {
      local.buffer = await ctx.decodeAudioData(await file.arrayBuffer())
      if (running) { stopLocal(); playLocal() }
      return local.buffer
    },
    detachLocal() { stopLocal(); local.buffer = null },
    hasLocal: () => !!local.buffer,
    dispose() { halt(); desk.dispose(); main.disconnect() }
  }
}
