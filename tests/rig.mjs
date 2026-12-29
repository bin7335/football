import { rig } from '../src/rig.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Vector3 } from 'three'
import fs from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

// Use the shipped geometry and skeleton without loading browser-only textures.
const b = fs.readFileSync('src/athlete2.glb')
const size = b.readUInt32LE(12),
  g = JSON.parse(b.toString('utf8', 20, 20 + size))
g.materials = g.materials.map(() => ({}))
g.buffers[0].uri = 'data:application/octet-stream;base64,' + b.subarray(28 + size).toString('base64')
globalThis.ProgressEvent ??= class {}
const { scene } = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(JSON.stringify(g), '')
const play = rig(scene)
const skins = []
scene.traverse((m) => {
  if (m.isSkinnedMesh) skins.push(m)
})
const pos = (b) => b.getWorldPosition(new Vector3())
const ids = [29, 37, 27, 5, 6, 2, 3, 4, 36, 32, 38, 10, 39, 28]
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)))
// Read the standalone 2D pose function without booting the DOM or the WebGL bundle.
const html = fs.readFileSync('index.html', 'utf8')
const landmarks = html.slice(html.indexOf('// Body landmarks'), html.indexOf('const paths=new Map();'))
const fallback = runInNewContext(landmarks + '\nathlete')
for (const id of ids) {
  for (const right of [true, false]) {
    let first
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000
      const hold = [2, 3, 36].includes(id)
      const entry = hold ? ease((t * 8) / 1.55) * ease((8 - t * 8) / 1.55) : 1
      const { limbs } = fallback(id, hold ? ((8 * t) / 5) % 1 : t % 1, entry, right)
      const lengths = limbs.flatMap(({ base, k, a, s, e, w }) =>
        [[base, k], [k, a], [s, e], [e, w]].map(([u, v]) => Math.hypot(...u.map((x, j) => x - v[j]))),
      )
      first ??= lengths
      assert(lengths.every((x, j) => Math.abs(x - first[j]) < 0.001), '2D segment length changed ' + id)
    }
  }
}
console.log('14 offline 2D motion loops: stable limb lengths')
// Confirm that the named leg and the opposite arm extend together.
for (const right of [true, false]) {
  const leg = right ? 'R_' : 'L_'
  const arm = right ? 'L_' : 'R_'
  const { bone } = play(5, 0.5, right)
  assert(pos(bone[leg + 'Foot']).y > 0.36 && pos(bone[arm + 'Hand']).y > 0.4, 'bird dog reach')
  assert(pos(bone[arm + 'Calf']).y < 0.09 && pos(bone[leg + 'Hand']).y < 0.06, 'bird dog support')
  play(6, 0.5, right)
  assert(pos(bone[leg + 'Foot']).z > pos(bone[arm + 'Foot']).z + 0.2, 'dead bug leg')
  assert(pos(bone[arm + 'Hand']).z < pos(bone[leg + 'Hand']).z - 0.3, 'dead bug opposite arm')
}
for (const id of ids) {
  let lo = Infinity,
    hi = -Infinity,
    drift = 0
  for (const right of [true, false]) {
    const first = {},
      lengths = {}
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000,
        hold = [2, 3, 36].includes(id)
      const entry = hold ? ease((t * 8) / 1.55) * ease((8 - t * 8) / 1.55) : 1
      const { bone } = play(id, hold ? (8 * t) / 5 : t, right, entry)
      for (const k of ['L_', 'R_'])
        for (const [a, b] of [
          ['Thigh', 'Calf'],
          ['Calf', 'Foot'],
          ['UpperArm', 'Forearm'],
          ['Forearm', 'Hand'],
        ]) {
          const p = pos(bone[k + a]),
            d = p.distanceTo(pos(bone[k + b]))
          if (i === 0) {
            first[k + a] = p
            lengths[k + a] = d
          }
          drift = Math.max(drift, Math.abs(d - lengths[k + a]))
          assert(Math.abs(d - lengths[k + a]) < 1e-5, 'segment length changed ' + id)
          if (i === 1000) assert(p.distanceTo(first[k + a]) < 1e-5, 'loop seam ' + id)
        }
      if (i % 50 === 0) {
        let low = Infinity,
          types = {}
        for (const skin of skins)
          for (let n = 0; n < skin.geometry.attributes.position.count; n++) {
            const p = skin.getVertexPosition(n, new Vector3()).applyMatrix4(skin.matrixWorld)
            low = Math.min(low, p.y)
            if (process.env.DETAIL) {
              const key = skin.geometry.attributes.skinIndex.getX(n)
              const name = skin.skeleton.bones[key].name.replace('Bip01_', '')
              types[name] = Math.min(types[name] ?? Infinity, Math.round(p.y * 1000))
            }
          }
        if (
          process.env.DETAIL &&
          right &&
          [0, 250, 500].includes(i) &&
          process.env.DETAIL.split(',').includes(String(id))
        ) {
          console.log(
            id,
            i,
            Object.fromEntries(
              Object.entries(types).filter(([n, h]) => !n.includes('Finger') && h < 220),
            ),
          )
        }
        lo = Math.min(lo, low)
        hi = Math.max(hi, low)
      }
    }
  }
  console.log(
    id,
    'length drift (mm)',
    (drift * 1000).toFixed(4),
    'floor range (mm)',
    Math.round(lo * 1000),
    Math.round(hi * 1000),
  )
  assert(lo > -0.01 && hi < 0.01, 'ground contact ' + id)
}
