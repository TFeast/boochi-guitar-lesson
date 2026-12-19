// Which of the vendored engine modules does the player actually reach?
// Anything listed as unused is dead weight in the published repository.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { dirname, resolve, relative } from 'node:path'

const root = resolve('src')
const seen = new Set()
const specifiers = /(?:^|[^.\w])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

function candidates(from, spec) {
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(from), spec)
  for (const suffix of ['', '.js', '.mjs', '/index.js', '/index.mjs']) {
    const p = base + suffix
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return base
}

function walk(entry) {
  const abs = resolve(entry)
  if (seen.has(abs)) return
  seen.add(abs)
  const text = readFileSync(abs, 'utf8')
  for (const match of text.matchAll(specifiers)) {
    const spec = (match[1] ?? match[2]).split('?')[0]
    if (!/\.(js|mjs)$/.test(spec)) continue
    const target = candidates(abs, spec)
    if (!target) continue
    if (!existsSync(target)) { console.log('MISSING ' + relative(root, abs) + ' -> ' + spec); continue }
    walk(target)
  }
}

function all(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = resolve(dir, entry.name)
    if (entry.isDirectory()) out.push(...all(p))
    else if (/\.(js|mjs)$/.test(entry.name)) out.push(p)
  }
  return out
}

for (const entry of process.argv.slice(2)) walk(entry)
const unused = all(root).filter(p => !seen.has(p))
console.log('reachable: ' + seen.size + ' modules')
console.log('unused:\n  ' + unused.map(p => relative(root, p)).sort().join('\n  '))
