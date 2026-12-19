// Validate the shipped artefact: the player must be able to rebuild the rig,
// skin weights, morph channels and finger guides from public/assets alone.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { unpack } from '../src/native/binary.js'
import { makeScene, FORMAT } from '../src/model/scene.mjs'

const gz=await readFile(new URL('../public/assets/bocchi.bin',import.meta.url))
const raw=gunzipSync(gz)
const data=unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
assert.equal(data.format,FORMAT)
const group=makeScene(T,data), {rig,skeleton,d}=group.userData.actor
const meshes=group.children.filter(m=>m.isSkinnedMesh)
assert.equal(meshes.length,162)
assert.equal(skeleton.bones.length,117)
assert.equal(rig.handRails.length,8)
assert.equal(new Set(rig.handRails.map(r=>r.tag+r.digit)).size,8)
for(const id of ['L','R']){
  for(const key of ['index_01_half','middle_02_half','ring_03_half','pinky_03_half'])
    assert.ok(rig.names[key+id]?.isBone,key+id)
  assert.ok(d.sleeves[id].center.every(Number.isFinite) && d.sleeves[id].t>0)
}
const skin=group.getObjectByName('Skin'),limit=skin.geometry.attributes.position.count
for(const rail of rig.handRails)
  assert.ok(rail.map instanceof Int32Array && rail.map.every(i=>i>=-1 && i<limit))
assert.equal(skin.userData.handRails,rig.handRails)
const covered=skin.getObjectByName('体表 · 衣内')
assert.ok(covered?.isSkinnedMesh && covered.geometry.attributes.position===skin.geometry.attributes.position)
assert.ok(d.contactArmRadii.length===6 && d.contactArmRadii.every(r=>r>0 && r<.15))
const expressions = new Set()
for(const mesh of [...meshes,covered]){
  const g=mesh.geometry, {position,normal,skinIndex:J,skinWeight:W}=g.attributes
  assert.equal(mesh.skeleton,skeleton)
  assert.ok(g.index.count%3===0 && g.index.array.every(i=>i>=0 && i<position.count),mesh.name)
  assert.equal(position.count,normal.count)
  assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
  assert.ok(J.array.every(i=>i>=0 && i<rig.bones.length))
  for(let i=0;i<W.count;i++)
    assert.ok(Math.abs(1-W.getX(i)-W.getY(i)-W.getZ(i)-W.getW(i))<1e-4,mesh.name+' weights')
  for(const [name,channels] of Object.entries(g.morphAttributes)){
    for(const a of channels){
      assert.equal(a.count,position.count,mesh.name+' morph '+name)
      expressions.add(a.name)
    }
  }
}
assert.equal(expressions.size,11)
console.log(`v4: ${meshes.length} meshes, ${rig.bones.length} bones, ${expressions.size} morph names, ${rig.handRails.length} rails.`)
