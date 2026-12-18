import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { cockpit } from '../src/cockpit.js'
import { Tracking } from '../src/controls.js'
import { Race, idle } from '../src/race.js'
import { Track } from '../src/track.js'
import { climate } from '../src/weather.js'

test('the chase camera follows a loop and returns to the calibrated seat without moving the head', (t) => {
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
  camera.position.set(0.06, 0.02, -0.07)
  camera.rotation.y = 0.12
  const head = camera.position.clone(), rotation = camera.quaternion.clone()
  const seat = tracking.seat.position.clone()
  tracking.mount(cabin.setChase(true, chassis), camera)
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
  tracking.mount(cabin.setChase(false, chassis), camera)
  assert.ok(!cabin.chase.visible && cabin.eye.visible)
  assert.equal(cabin.air.parent, cabin.eye)
  assert.equal(tracking.seat.parent, cabin.eye)
  assert.deepEqual(tracking.seat.position, seat)
  assert.deepEqual(camera.position, head)
  assert.ok(camera.quaternion.equals(rotation))
})
