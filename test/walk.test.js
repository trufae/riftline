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
