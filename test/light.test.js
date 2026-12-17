import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Vector3 } from 'three'
import { shadowCache } from '../src/light.js'

test('scenery shadows follow the driver in stable steps and refresh on scene changes', () => {
  const sun = new DirectionalLight()
  const capture = shadowCache(sun)
  const center = new Vector3(3, 0, 3)
  const dir = new Vector3(2, 1, 0).normalize()
  const car = {}
  assert.ok(capture(center, dir, car))
  assert.ok(!capture(center, dir, car))
  const parked = sun.shadow.camera.right
  assert.ok(capture(center, dir, {}))
  assert.ok(capture(center, dir, null))
  assert.ok(sun.shadow.camera.right > parked)
  const target = sun.target.position.clone()
  center.z += 8
  assert.ok(!capture(center, dir, null))
  assert.deepEqual(sun.target.position, target)
  center.z += 8
  assert.ok(capture(center, dir, null))
  const texel = (2 * sun.shadow.camera.right) / sun.shadow.mapSize.x
  const steps = (sun.target.position.z - target.z) / texel
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6)
  assert.ok(capture(center, dir, null, true))
  dir.x *= -1
  assert.ok(capture(center, dir, null))
  assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(dir) < 1e-6)
})
