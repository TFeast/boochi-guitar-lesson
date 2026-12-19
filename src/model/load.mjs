import { unpack } from '../native/binary.js'
import { loadBytes } from '../native/assets.js'

export async function loadFigure(url) {
  const bytes = await loadBytes(url)
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return unpack(await new Response(stream).arrayBuffer())
}
