import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, Quaternion } from 'three'
import { CircuitWalk, groundAt, outsideSeat } from '../src/walk.js'
import { courses, Track } from '../src/track.js'
import { Race } from '../src/race.js'

function setup(physical = false) {
  const track = new Track(0),
    race = new Race(track)
  const root = new Group(),
    seat = new Group(),
    eye = new Group()
  const car = race.player,
    lift = -0.07
  root.add(eye)
  eye.position.set(-0.345, 1.172, 0.22)
  eye.add(seat)
  seat.position.y = lift
  track.pose(car, root)
  const pose = { position: new Vector3(0, lift + (physical ? 0.48 : 0), 0), quaternion: new Quaternion() }
  const walk = new CircuitWalk()
  walk.begin(track, car, seat, pose, physical)
  const left = [0, 0, 0, 0],
    right = [0, 0]
  const sources = [left, right].map((axes, i) => ({ handedness: i ? 'right' : 'left', gamepad: { axes } }))
  const tick = (dt = 1 / 90, cars = []) => walk.update(dt, sources, pose, lift, cars)
  return { walk, seat, left, right, lift, pose, tick, race, vehicle: { root, chassis: car.model.chassis } }
}

test('physical walk keeps seated calibration and returns only once back at the seat', () => {
  const { walk, seat, pose, lift, tick } = setup(true)
  const start = seat.getWorldPosition(new Vector3())
  assert.equal(tick(), false)
  assert.ok(Math.abs(walk.position.y - start.y - 0.48) < 1e-6)
  pose.position.x = -2
  tick()
  assert.ok(Math.abs(Math.hypot(walk.position.x - start.x, walk.position.z - start.z) - 2) < 1e-6)
  pose.position.set(-0.49, lift, 0)
  assert.equal(outsideSeat(pose.position), false)
  assert.equal(tick(), false)
  pose.position.x = 0
  assert.equal(tick(), true)
  assert.equal(seat.position.y, lift)
})

test('turn snaps once per deflection about the eyes, and leaning still works', () => {
  const { walk, pose, right, tick } = setup()
  pose.position.x = 0.33
  tick()
  const before = walk.position.clone(),
    angle = walk.root.rotation.y
  right[0] = 1
  for (let i = 0; i < 60; i++) tick()
  assert.ok(Math.abs(angle - walk.root.rotation.y - Math.PI / 6) < 1e-6)
  assert.ok(walk.position.distanceTo(before) < 1e-6)
  right[0] = 0
  tick()
  right[0] = -1
  tick()
  assert.ok(Math.abs(walk.root.rotation.y - angle) < 1e-6)
  pose.position.y += 0.21
  tick()
  assert.ok(Math.abs(walk.position.y - before.y - 0.21) < 1e-6)
})

test('movement is head-relative, speed limited, and independent of headset cadence', () => {
  for (const hz of [72, 90, 120]) {
    const { walk, pose, left, tick, race } = setup()
    const before = walk.position.clone()
    left[2] = 0.11
    tick()
    assert.ok(walk.position.distanceTo(before) < 1e-6)
    pose.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), -walk.root.rotation.y)
    left[2] = 1
    left[3] = -1
    for (let i = 0; i < hz; i++) tick(1 / hz)
    const delta = walk.position.clone().sub(before)
    assert.ok(Math.abs(delta.x + delta.z) < 1e-6)
    assert.ok(Math.abs(Math.hypot(delta.x, delta.z) - 2.45) < 1e-5)
    assert.equal(race.time, -3)
  }
})

test('walk stops before the parked car and can back away', () => {
  const { walk, left, tick, vehicle } = setup()
  left[3] = -1
  for (let i = 0; i < 200; i++) tick(1 / 90, [vehicle])
  const p = vehicle.root.worldToLocal(walk.position.clone())
  assert.ok(Math.abs(p.x) > vehicle.chassis.halfWidth && Math.abs(p.x) < 1.5)
  left[3] = 1
  for (let i = 0; i < 90; i++) tick(1 / 90, [vehicle])
  assert.ok(Math.abs(vehicle.root.worldToLocal(walk.position.clone()).x) > 2.5)
})

test('walk follows all six rendered circuits including ramp heights and bypasses the vertical loop', () => {
  for (const i of courses.keys()) {
    const track = new Track(i)
    const check = (s, height = 0) => {
      const p = track.surface(s, 0)
      const ground = groundAt(track, p.x, p.z)
      assert.ok(Math.abs(ground.y - p.y - height) < 0.01, track.name)
      assert.ok(ground.distance < 0.01)
    }
    for (const s of [-34, 36, 730, track.length * 0.6]) check(s)
    if (track.loop) {
      for (const { base, lip, rise } of track.ramps) check((base + lip) / 2, rise / 4)
      const top = track.surface((track.loop.start + track.loop.end) / 2)
      assert.ok(groundAt(track, top.x, top.z).y < 1)
    }
  }
})

test('garage walk uses the current showroom pose without a race or a cockpit', () => {
  const stage = new Group()
  const seat = new Group()
  stage.add(seat)
  seat.position.y = -0.04
  const pose = { position: new Vector3(0.1, 0.3, -0.13), quaternion: new Quaternion() }
  pose.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.2)
  const walk = new CircuitWalk()
  for (const id of courses.keys()) {
    const track = new Track(id)
    const p = track.at(34, -1.47)
    const parked = new Vector3(p.x, p.y, p.z)
    stage.position.set(p.x - 4.1, p.y + 1.17, p.z + 3.45)
    stage.rotation.y = -p.h + 0.03
    const eye = stage.localToWorld(pose.position.clone())
    walk.beginGarage(track, seat, pose, parked, 'button')
    assert.ok(walk.position.distanceTo(eye) < 1e-6)
    const sight = new Vector3(0, 0, -1).applyQuaternion(pose.quaternion).applyQuaternion(walk.root.quaternion)
    const target = parked.clone().sub(eye).setY(0).normalize()
    assert.ok(sight.distanceTo(target) < 1e-6)
    walk.beginGarage(track, seat, pose, parked, 'stick')
    assert.ok(walk.position.distanceTo(eye) < 1e-6)
    assert.ok(Math.abs(walk.root.rotation.y - stage.rotation.y) < 1e-6)
    assert.equal(walk.update(1 / 90, [], pose, seat.position.y, []), false)
  }
})

test('garage walk ignores drift, requires releasing a held stick, and returns after a physical step', () => {
  const walk = new CircuitWalk()
  const axes = [0, 0, 0.12, -0.1]
  const right = [0, 0]
  const pads = [
    { handedness: 'left', gamepad: { axes } },
    { handedness: 'right', gamepad: { axes: right } },
  ]
  const stage = new Group()
  const seat = new Group()
  stage.add(seat)
  stage.position.set(-5.1, 1.17, -31)
  const pose = { position: new Vector3(), quaternion: new Quaternion() }
  const intent = () => walk.garageIntent(pads, pose.position)
  assert.equal(intent(), '')
  axes[3] = -1
  assert.equal(intent(), 'stick')
  const track = new Track(0)
  const car = new Vector3(-1, 0, -34)
  walk.beginGarage(track, seat, pose, car, intent())
  const start = walk.position.clone()
  for (let i = 0; i < 90; i++) walk.update(1 / 90, pads, pose, 0, [])
  assert.ok(walk.position.z < start.z - 2)
  walk.active = false
  assert.equal(intent(), '')
  axes[2] = axes[3] = 0
  assert.equal(intent(), '')
  right[0] = 1
  assert.equal(intent(), 'stick')
  right[0] = 0
  pose.position.x = 0.85
  assert.equal(intent(), 'step')
  walk.beginGarage(track, seat, pose, car, intent())
  pose.position.x = 0.6
  assert.equal(walk.update(1 / 90, pads, pose, 0, []), false)
  pose.position.x = 0.2
  assert.equal(walk.update(1 / 90, pads, pose, 0, []), true)
})
