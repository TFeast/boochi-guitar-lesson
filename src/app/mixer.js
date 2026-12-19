import { normalizeMix } from '../performance/mix/settings.js'

const CHANNELS = ['lead', 'rhythm', 'bass', 'drums']
// The desk's fifth bus is a spare in this repo: nothing is bundled that could be
// a voice. It becomes the local backing track's fader, and stays hidden until
// one is actually loaded.
const LOCAL = 'vocal'
const ALL = [...CHANNELS, LOCAL]
const LABELS = { lead: '主音吉他', rhythm: '节奏吉他', bass: '贝斯', drums: '架子鼓', [LOCAL]: '本地伴奏' }
const TINTS = { lead: '#ff9cc6', rhythm: '#77dbf7', bass: '#9daeff', drums: '#ffe47e', [LOCAL]: '#ff827d' }
const KEY = 'boochi-lesson:mix:v1'
const read = () => { try { return normalizeMix(JSON.parse(localStorage.getItem(KEY))) } catch { return normalizeMix() } }
// A page opened from disk may run in a browser that refuses storage writes,
// which must not cost the fader its response.
const save = state => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {} }
const dbLabel = v => v <= -60 ? '−∞ dB' : (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'
const panLabel = v => v === 0 ? '居中' : (v < 0 ? 'L' : 'R') + Math.abs(v)

// A trim panel rather than a studio console: the practice question is "how loud
// is the part I'm not playing", not EQ design.
export function createMixer(root, { apply, initialMeters }) {
  const state = read()
  const strips = new Map()
  root.innerHTML = ALL.map(id => `
    <div class="strip${id === LOCAL ? ' local' : ''}" data-id="${id}" data-local="${id === LOCAL}"${id === LOCAL ? ' hidden' : ''} style="--ch:${TINTS[id]}">
      <div class="head">
        <i aria-hidden="true"></i><b>${LABELS[id]}</b>
        <output data-role="db"></output>
        <div class="tools">
          <button data-role="mute" aria-pressed="false" title="静音">M</button>
          <button data-role="solo" aria-pressed="false" title="独听">S</button>
        </div>
      </div>
      <div class="db">
        <input type="range" data-role="level" min="-60" max="6" step=".1" aria-label="${LABELS[id]}音量">
        <button class="chip" data-role="unity" title="双击推子也可复位">0</button>
      </div>
      <div class="pan">
        <span data-role="panLabel"></span>
        <input type="range" data-role="pan" min="-100" max="100" step="1" aria-label="${LABELS[id]}声像">
      </div>
      <div class="meter"><i></i></div>
    </div>`).join('')

  for (const id of ALL) {
    const el = root.querySelector(`[data-id="${id}"]`)
    const on = (role, fn) => el.querySelector(`[data-role="${role}"]`).addEventListener(...fn)
    const strip = {
      el,
      db: el.querySelector('[data-role="db"]'),
      pan: el.querySelector('[data-role="panLabel"]'),
      meter: el.querySelector('.meter i'),
      level: el.querySelector('[data-role="level"]'),
      balance: el.querySelector('[data-role="pan"]')
    }
    strip.level.addEventListener('input', () => commit(id, { db: +strip.level.value }))
    strip.level.addEventListener('dblclick', () => commit(id, { db: 0 }))
    strip.level.addEventListener('keydown', e => { if (e.key === 'Enter') commit(id, { db: 0 }) })
    strip.balance.addEventListener('input', () => commit(id, { pan: +strip.balance.value }))
    on('mute', ['click', () => commit(id, { mute: !state[id].mute })])
    on('solo', ['click', () => commit(id, { solo: !state[id].solo })])
    el.querySelector('[data-role="unity"]').addEventListener('click', () => commit(id, { db: 0 }))
    strips.set(id, strip)
  }

  function commit(id, patch) {
    state[id] = { ...state[id], ...patch }
    save(state)
    paint()
    apply(structuredClone(state))
  }
  function paint() {
    const solo = ALL.some(id => state[id].solo)
    for (const id of ALL) {
      const p = state[id], s = strips.get(id)
      s.level.value = p.db
      s.balance.value = p.pan
      s.db.textContent = dbLabel(p.db)
      s.pan.textContent = panLabel(p.pan)
      s.el.querySelector('[data-role="mute"]').setAttribute('aria-pressed', String(p.mute))
      s.el.querySelector('[data-role="solo"]').setAttribute('aria-pressed', String(p.solo))
      s.el.classList.toggle('muted', p.mute || (solo && !p.solo))
      s.el.querySelector('[data-role="unity"]').toggleAttribute('hidden', Math.abs(p.db) < .05)
    }
  }
  function meters(values) {
    for (const [id, pair] of Object.entries(values ?? {})) {
      const bar = strips.get(id)?.meter
      if (!bar) continue
      const peak = Math.max(pair[0], pair[1])
      bar.style.width = Math.min(100, Math.round(peak * 145)) + '%'
    }
  }
  paint()
  apply(structuredClone(state))
  return {
    get mix() { return state },
    // Practice mode mutes the lead only: if the player brought their own
    // backing track, that is exactly what they want to hear.
    practice() { commit('lead', { mute: true }) },
    showLocal(on) {
      const strip = strips.get(LOCAL)
      strip.el.hidden = !on
      if (on) paint()
    },
    clearMutes() {
      for (const id of ALL) state[id] = { ...state[id], mute: false, solo: false }
      save(state); paint(); apply(structuredClone(state))
    },
    meters
  }
}
