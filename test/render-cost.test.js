import test from 'node:test'
import assert from 'node:assert/strict'
import { Float32BufferAttribute, Group, Mesh, Vector3 } from 'three'
import { roadRange } from '../src/road-range.js'
import { conifers } from '../src/conifers.js'

test('road and discontinuous rails wrap the start line in one draw per material', () => {
  const group = new Group()
  const road = new Mesh(),
    rail = new Mesh()
  group.add(road, rail)
  const indices = Array.from({ length: 20 }, (_, i) => [i, i, i])
  road.geometry.setIndex(indices.flat())
  rail.geometry.setIndex(indices.filter((_, i) => i !== 19 && i !== 2).flat())
  rail.geometry.userData.offsets = Array.from({ length: 21 }, (_, i) => 3 * (i - (i > 2) - (i > 19)))
  const read = ({ geometry }) => {
    const { start, count } = geometry.drawRange
    return Array.from(geometry.index.array.slice(start, start + count)).filter((_, i) => i % 3 === 0)
  }
  const draw = roadRange(group, { count: 20, step: 100 })
  draw(0, 200)
  assert.deepEqual(read(road), [18, 19, 0, 1])
  assert.deepEqual(read(rail), [18, 0, 1])
  draw(2100, 300)
  assert.deepEqual(read(rail), [18, 0, 1, 3])
  draw(500, 300)
  assert.deepEqual(read(road), [2, 3, 4, 5, 6, 7])
  assert.deepEqual(read(rail), [3, 4, 5, 6, 7])
})

test('trees switch detail individually and retain transforms and tints across reflection passes', (t) => {
  const document = globalThis.document
  t.after(() => {
    globalThis.document = document
  })
  const ctx = new Proxy({}, { get: () => () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const forest = conifers(),
    part = new Group(),
    parent = new Group()
  for (const x of [0, 50, 100]) {
    parent.position.x = x
    forest.plant(parent, () => 0.3, 12)
  }
  forest.flush(part)
  const [far, near] = part.children
  const read = () =>
    part.children
      .flatMap((m) =>
        Array.from({ length: m.count }, (_, i) => [
          m.instanceMatrix.array[i * 16 + 12],
          m.instanceColor.getX(i),
        ]),
      )
      .sort(([a], [b]) => a - b)
  const initial = read()
  forest.update(new Vector3(), 0)
  assert.equal(near.count, 2)
  assert.equal(far.count, 1)
  assert.deepEqual(read(), initial)
  forest.update(new Vector3(), 0, true)
  assert.equal(near.count, 1)
  forest.update(new Vector3(), 0, false)
  assert.equal(near.count, 2)
  const full = near.geometry
  forest.capture(true)
  assert.equal(near.geometry, far.geometry)
  forest.capture(false)
  assert.equal(near.geometry, full)
  forest.update(new Vector3(140, 0, 0), 0)
  assert.equal(near.count, 1)
  assert.equal(far.count, 2)
  assert.deepEqual(read(), initial)
  forest.dispose()
})

test('smoke and debris skip draws and buffer uploads while the pool is empty', async (t) => {
  const { effects } = await import('../src/effects.js')
  const { Race } = await import('../src/race.js')
  const { Track } = await import('../src/track.js')
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => delete globalThis.document)
  const scene = new Group(),
    race = new Race(new Track(0)),
    tick = effects(scene)
  const [particles] = scene.children
  const attr = particles.geometry.attributes.position
  const dry = { wet: 0, snow: 0, ice: 0, night: false }
  tick(0.016, race, dry)
  assert.equal(particles.visible, false)
  assert.equal(attr.version, 0)
  race.player.hit = 0.7
  tick(0.016, race, dry)
  assert.equal(particles.visible, true)
  assert.equal(attr.version, 1)
  tick(1.5, race, dry)
  assert.equal(particles.visible, false)
  assert.equal(attr.version, 1)
})

test('batch left and right rails without closing openings or mixing shadow settings', () => {
  const group = new Group()
  const left = new Mesh(),
    right = new Mesh(),
    wall = new Mesh()
  group.add(left, right, wall)
  for (const mesh of [left, right, wall]) {
    mesh.material = left.material
    mesh.geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3))
    const offset = [0],
      idx = []
    for (let i = 0; i < 4; i++) {
      if ((mesh === right ? 0 : 3) !== i) idx.push(i, i, i)
      offset.push(idx.length)
    }
    mesh.geometry.setIndex(idx)
    mesh.geometry.userData.offsets = offset
  }
  wall.castShadow = true
  const draw = roadRange(group, { step: 100, count: 4 })
  draw(0, 100)
  assert.deepEqual(group.children, [left, wall])
  const { start, count } = left.geometry.drawRange
  assert.deepEqual(Array.from(left.geometry.index.array.slice(start, start + count)), [7, 7, 7, 0, 0, 0])
})

test('short views and mirror captures include both halves of a visible loop across the grid seam', () => {
  const group = new Group()
  const road = new Mesh()
  group.add(road)
  road.geometry.setIndex(Array.from({ length: 200 }, (_, i) => [i, i, i]).flat())
  const draw = roadRange(group, { step: 10, count: 200, loop: { start: 250, end: 485 } })
  for (const s of [0, 1980, 620, 740]) {
    draw(s, 275)
    const { start, count } = road.geometry.drawRange
    const visible = new Set(road.geometry.index.array.slice(start, start + count))
    for (let i = 25; i <= 48; i++) assert.ok(visible.has(i), 'sample ' + i + ' at ' + s)
  }
})
