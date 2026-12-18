import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three'
import { Race, STEP, idle } from '../src/race.js'
import { Track, strike } from '../src/track.js'
import { bodyDamage, windowUV } from '../src/damage.js'

test('bumper taps still give feedback and only hard impacts crumple the car', () => {
  const c = new Race(new Track(0)).player
  for (let i = 0; i < 30; i++) c.impact(4, 0, -2)
  assert.ok(c.hit > 0)
  assert.equal(c.damage, 0)
  assert.deepEqual(c.dents, [])
  c.impact(12, 0, -2)
  const shallow = c.dents[0].depth
  assert.ok(shallow > 0 && shallow < 0.05)
  assert.ok(c.damage > 0 && c.damage < 0.02)
  c.impact(12, 0, -2)
  assert.ok(c.dents[0].depth > shallow && c.dents[0].depth < 2 * shallow)
  c.impact(32, 0, -2)
  assert.ok(c.dents[0].depth > 0.4 && c.dents[0].depth < 0.6)
  assert.ok(c.damage > 0.1 && c.damage < 0.2)
})

test('rear-ending a rival dents opposite ends, recovery keeps the damage and a new grid clears it', () => {
  const track = new Track(1)
  const race = new Race(track)
  const [a, b] = race.cars
  race.cars = [a, b]
  race.time = 0
  a.place(track, 22, 0)
  b.place(track, 26.6, 0)
  a.vz = -36
  race.tick(STEP, idle(), 0)
  assert.deepEqual(
    a.dents.map((d) => d.panel),
    ['front'],
  )
  assert.deepEqual(
    b.dents.map((d) => d.panel),
    ['rear'],
  )
  assert.ok(a.impactZ < -1.9 && b.impactZ > 1.9)
  const first = a.dents
  race.recover()
  assert.equal(a.dents, first)
  assert.deepEqual(new Race(track).player.dents, [])
})

test('roadside contacts follow the car heading even on oblique approaches and inside a prop', () => {
  const track = new Track(1)
  const c = new Race(track).player
  const b = track.bays[0]
  c.road = { s: b.s - b.length - 1.8, offset: b.offset - b.half - 1, h: 0.6 }
  c.h = c.road.h + Math.atan2(1, 1.8)
  c.vx = 30 * Math.sin(c.h)
  c.vz = -30 * Math.cos(c.h)
  strike(c, track, [])
  assert.deepEqual(
    c.dents.map((d) => d.panel),
    ['front'],
  )
  assert.ok(Math.abs(c.impactX) < 1e-6)
  b.broken = false
  c.road.s = b.s
  c.road.offset = b.offset
  c.vx *= -1
  c.vz *= -1
  strike(c, track, [])
  assert.deepEqual(
    c.dents.map((d) => d.panel),
    ['front', 'rear'],
  )
})

test('corner damage spreads to an adjacent door, deepens locally and stays bounded', () => {
  const c = new Race(new Track(0)).player
  c.impact(1.5, 0.9, 0)
  assert.deepEqual(c.dents, [])
  c.impact(12, 0.91, -2)
  assert.deepEqual(
    c.dents.map((d) => d.panel),
    ['front', 'right'],
  )
  const first = c.dents
  c.impact(23, 0.9, -1.99)
  assert.equal(c.dents.length, 2)
  assert.ok(c.dents[0].depth > first[0].depth)
  c.impact(15, -0.5, -2)
  assert.equal(c.dents.length, 3)
  for (let i = 0; i < 500; i++) c.impact(18, -1, 2 * Math.sin(i))
  assert.ok(c.dents.length <= 10 && c.dents.every((d) => d.depth <= 1))
})

test('paint buckles only near the contact and all four glass textures use separate strips', (t) => {
  let chips = 0
  const ctx = new Proxy({ fillRect: () => chips++ }, { get: (o, k) => o[k] ?? (() => {}) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => delete globalThis.document)
  const body = new Group(),
    paint = new MeshStandardMaterial(),
    glass = new MeshStandardMaterial()
  const geo = new BoxGeometry(2, 1, 4, 10, 4, 12).translate(0, 0.62, 0)
  body.add(new Mesh(geo, paint))
  for (const [i, panel] of ['front', 'rear', 'left', 'right'].entries()) {
    const pane = windowUV(new Mesh(new PlaneGeometry(), glass), panel, (u, v) => [u, v])
    const uv = pane.geometry.attributes.uv
    assert.equal(uv.getY(0), 1 - i / 8)
    assert.equal(uv.getY(2), 1 - (i + 1) / 8)
    body.add(pane)
  }
  const damage = bodyDamage(body, { halfWidth: 1, halfLength: 2 }, paint, glass, true)
  const p = geo.attributes.position,
    original = p.array.slice()
  const dents = [{ panel: 'left', at: 0, depth: 0.7 }]
  damage.update([{ ...dents[0], depth: 0.15 }])
  assert.equal(chips, 0)
  damage.update(dents)
  assert.ok(chips > 0)
  assert.equal(damage.cracks.visible, true)
  assert.ok(p.array.some((v, i) => original[i] === -1 && i % 3 === 0 && v > -0.95))
  for (let i = 0; i < p.count; i++) if (original[3 * i] === 1) assert.equal(p.getX(i), 1)
  const version = p.version
  damage.update(dents)
  assert.equal(p.version, version)
  damage.update([])
  assert.deepEqual(p.array, original)
  assert.equal(damage.cracks.visible, false)
})
