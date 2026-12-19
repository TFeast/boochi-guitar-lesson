// Validate a packed figure and recompress it into public/assets/bocchi.bin.
// The player reads that one file and needs nothing else.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { FORMAT } from '../src/model/scene.mjs'
import { unpack } from '../src/native/binary.js'

async function main() {
  const args = process.argv.slice(2)
  const [input, output='public/assets/bocchi.bin'] = args
  if (!input || args.length>2)
    throw Error('Usage: npm run bake -- <v4-model.bin-or-base64> [output.bin]')
  let gz = await readFile(input)
  if (gz[0]!==31 || gz[1]!==139) gz=Buffer.from(gz.toString('utf8').trim(),'base64')
  const raw=gunzipSync(gz)
  const data=unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
  if (data.format!==FORMAT || !data.meshes?.length || !data.bones?.length || !data.handRails?.length)
    throw Error('Not a '+FORMAT+' payload; re-export the figure in the current packed format.')
  const target=resolve(output)
  await mkdir(dirname(target),{recursive:true})
  await writeFile(target,gzipSync(raw,{level:9}))
  console.log(`Baked ${data.meshes.length} meshes, ${data.bones.length} bones, ${data.handRails.length} finger rails; ${((await stat(target)).size/1048576).toFixed(2)} MiB.`)
}
main().catch(err => { console.error(err.message); process.exitCode=1 })
