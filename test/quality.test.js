import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three'
import { textureDetail } from '../src/quality.js'
import { FrameMeter } from '../src/frame-meter.js'

test('simple textures keep paint and alpha, restore the current season and share material updates', () => {
  const root = new Group()
  const dirt = new Texture(),
    snow = new Texture(),
    normal = new Texture(),
    rough = new Texture()
  const soil = new MeshStandardMaterial({ map: dirt, bumpMap: dirt })
  const road = new MeshStandardMaterial({ map: dirt, normalMap: normal, roughnessMap: rough })
  const leaves = new MeshStandardMaterial({ map: dirt, alphaTest: 0.5 })
  for (const mat of [soil, road, road, leaves]) root.add(new Mesh(undefined, mat))
  const apply = textureDetail(root, soil)
  apply(true)
  assert.equal(road.map, dirt)
  assert.equal(soil.bumpMap, null)
  assert.equal(road.roughnessMap, null)
  assert.equal(road.normalMap, null)
  assert.equal(leaves.alphaTest, 0.5)
  assert.equal(leaves.map, dirt)
  const version = road.version
  apply(true)
  assert.equal(road.version, version)
  soil.map = snow
  apply(false)
  assert.equal(soil.bumpMap, snow)
  assert.equal(road.normalMap, normal)
  assert.equal(road.roughnessMap, rough)
  assert.equal(road.version, version + 1)
})

test('the frame meter counts multiple passes together, never waits and ignores invalid GPU samples', () => {
  let available = false,
    disjoint = false,
    reads = 0,
    active = false
  const gl = {
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    createQuery: () => ({}),
    beginQuery() {
      active = true
    },
    endQuery() {
      active = false
    },
    getQueryParameter(q, key) {
      if (key === 3) return available
      reads++
      return 5300000
    },
    getParameter() {
      return disjoint
    },
    deleteQuery() {},
  }
  const info = {
    render: {},
    reset() {
      this.render = { triangles: 0, calls: 0 }
    },
  }
  const meter = new FrameMeter({ info, getContext: () => gl })
  const tick = () => {
    meter.begin(true)
    for (const n of [100, 300]) {
      info.render.calls += n
      info.render.triangles += n * 800
    }
    meter.end()
    assert.equal(active, false)
  }
  tick()
  tick()
  assert.equal(reads, 0)
  available = true
  tick()
  assert.match(meter.report(), /GPU 5.3 ms.*400 draws.*320k triangles/)
  disjoint = true
  tick()
  tick()
  assert.equal(reads, 1)
  assert.doesNotMatch(meter.report(), /GPU/)
  const cpuOnly = new FrameMeter({ info, getContext: () => ({ getExtension: () => null }) })
  cpuOnly.begin(true)
  cpuOnly.end()
  assert.match(cpuOnly.report(), /CPU/)
})
