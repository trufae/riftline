import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { cockpit, finishFov } from '../src/cockpit.js'
import { Tracking } from '../src/controls.js'
import { Race, idle } from '../src/race.js'
import { Track } from '../src/track.js'
import { climate } from '../src/weather.js'

function scene(t) {
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => o[k] ?? (() => {}) })
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx }),
    createElementNS: () => ({ addEventListener() {} }),
  }
  t.after(() => delete globalThis.document)
  const rig = new Group(), cabin = cockpit(rig)
  const track = new Track(3), race = new Race(track)
  const car = race.player, chassis = car.model.chassis
  const camera = new PerspectiveCamera(90, 1)
  const tracking = new Tracking({})
  tracking.mount(cabin.eye, camera)
  return { rig, cabin, track, race, car, chassis, camera, tracking }
}

test('the chase camera follows a loop and returns to the calibrated seat without moving the head', (t) => {
  const { rig, cabin, track, race, car, chassis, camera, tracking } = scene(t)
  camera.position.set(0.06, 0.02, -0.07)
  camera.rotation.y = 0.12
  const head = camera.position.clone(), rotation = camera.quaternion.clone()
  const seat = tracking.seat.position.clone()
  tracking.mount(cabin.setView(cabin.chase, chassis), camera)
  assert.ok(cabin.chase.visible && !cabin.eye.visible)
  assert.equal(cabin.air.parent, cabin.chase)
  for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
    const { start, end } = track.loop
    car.place(track, start + (end - start) * fraction, 0)
    cabin.update(1 / 60, race, climate('Clear', 0), idle(), null, 'race', 0, {}, null, null, tracking.pose)
    rig.updateMatrixWorld()
    const offset = rig.worldToLocal(camera.getWorldPosition(new Vector3()))
    assert.ok(offset.y > 2 && offset.z > chassis.halfLength + 3)
    const center = rig.localToWorld(new Vector3(0, 0.7, 0)).project(camera)
    assert.ok(Math.abs(center.x) < 0.3 && center.y > -0.6 && center.y < 0)
  }
  tracking.mount(cabin.setView(cabin.eye, chassis), camera)
  assert.ok(!cabin.chase.visible && cabin.eye.visible)
  assert.equal(cabin.air.parent, cabin.eye)
  assert.equal(tracking.seat.parent, cabin.eye)
  assert.deepEqual(tracking.seat.position, seat)
  assert.deepEqual(camera.position, head)
  assert.ok(camera.quaternion.equals(rotation))
})

test('the finish orbit keeps the car in frame at the centre and near a rail', (t) => {
  const { rig, cabin, track, race, car, chassis, camera, tracking } = scene(t)
  car.finished = race.time = 120
  const advance = (dt, motion, g = null) =>
    cabin.update(dt, race, climate('Clear', 0), idle(), g, 'finish', 0,
      { motion }, null, null, g ? tracking.pose : camera)
  cabin.setView(cabin.finish, chassis).add(camera)
  assert.ok(!cabin.eye.visible && !cabin.chase.visible)
  for (const aspect of [16 / 9, 390 / 844]) {
    camera.aspect = aspect
    camera.fov = finishFov(aspect)
    camera.updateProjectionMatrix()
    for (const lane of [0, track.width - 1]) {
      car.place(track, 2 * track.length, lane)
      const positions = []
      for (let i = 0; i <= 48; i++) {
        advance(i ? (2 * Math.PI) / (48 * 0.39) : 0, true)
        rig.updateMatrixWorld()
        positions.push(cabin.finish.position.clone())
        assert.ok(cabin.finish.position.y > 4)
        for (const x of [-1, 1]) for (const z of [-2.4, 2.4]) {
          const point = rig.localToWorld(new Vector3(x, 0.4, z)).project(camera)
          assert.ok(Math.abs(point.x) < 1 && point.y > -0.65 && point.y < 1)
        }
      }
      assert.ok(positions[0].distanceTo(positions[24]) > 2)
      assert.ok(positions[0].distanceTo(positions[48]) < 1e-6)
      advance(2, false)
      assert.deepEqual(cabin.finish.position, positions[48])
    }
  }
  tracking.mount(cabin.finish, camera)
  camera.position.set(0.1, 0.02, 0.2)
  const head = camera.position.clone()
  advance(1, true, tracking.gestures)
  assert.deepEqual(camera.position, head)
  assert.equal(tracking.seat.parent, cabin.finish)
  tracking.mount(cabin.setView(cabin.eye, chassis), camera)
  assert.ok(!cabin.finish.visible && cabin.eye.visible)
})
