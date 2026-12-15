import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera, Vector2, Vector3 } from 'three'
import { aimMirror } from '../src/mirrors.js'

test('mirror reflects a moving eye across tilted glass and clips at its surface', () => {
  const glass = new Object3D()
  glass.position.set(1, 2, -3)
  glass.rotation.set(0.1, -0.44, 0.23)
  const camera = new PerspectiveCamera(45, 1, 0.1, 400)
  const capture = new Vector3(),
    span = new Vector2()
  for (const x of [-0.12, 0, 0.16]) {
    const head = glass.localToWorld(new Vector3(x, 0.07, 0.82))
    assert.ok(aimMirror(camera, glass, head, capture, span, 0.26, 0.074, 0.36))
    const reflected = glass.worldToLocal(camera.position.clone())
    assert.ok(reflected.distanceTo(new Vector3(x, 0.07, -0.82)) < 1e-6)
    const center = glass.position.clone().project(camera)
    assert.ok(center.distanceTo(new Vector3(0, 0, -1)) < 1e-6)
    const distant = glass.localToWorld(new Vector3(0, 0, 10)).project(camera)
    assert.ok(Math.abs(distant.x * span.x + (x * 10) / 10.82) < 1e-6)
  }
})
