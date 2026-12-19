// A length-prefixed JSON manifest followed by aligned typed-array sections.
// Geometry owns its views into the inflated buffer; no base64 copies per mesh.
const views = { Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array, Int32Array, Float32Array }

export function unpack(buffer) {
  if (buffer.byteLength < 4) throw Error('Truncated model header')
  const size = new DataView(buffer).getUint32(0, true)
  const start = Math.ceil((size + 4) / 4) * 4
  if (start > buffer.byteLength) throw Error('Truncated model manifest')
  const text = new TextDecoder().decode(new Uint8Array(buffer, 4, size))
  return JSON.parse(text, (_, value) => {
    if (!value || !Array.isArray(value.$)) return value
    const [name, offset, length] = value.$
    const View = Object.hasOwn(views, name) && views[name]
    if (!View || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 0 || offset % View.BYTES_PER_ELEMENT ||
        start + offset + length * View.BYTES_PER_ELEMENT > buffer.byteLength)
      throw Error('Invalid model section: ' + name)
    return new View(buffer, start + offset, length)
  })
}
