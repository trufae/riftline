import test from 'node:test'
import assert from 'node:assert/strict'
import { BackSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { alpineRange } from '../src/alpine.js'

test('the 360° ridge masks the low Alpine sun and leaves the sky above it visible', () => {
  const range = new Mesh(alpineRange(), new MeshBasicMaterial({ side: BackSide }))
  const origin = new Vector3()
  const blocked = (x, y, z) => new Raycaster(origin, new Vector3(x, y, z).normalize()).intersectObject(range)
  assert.ok(blocked(78, 35, 29).length)
  assert.ok(blocked(81, 23, -53).length)
  assert.equal(blocked(78, 70, 29).length, 0)
  for (let i = 0; i < 720; i++) {
    const angle = ((i + 0.5) / 360) * Math.PI
    const [hit] = blocked(Math.cos(angle), 0, Math.sin(angle))
    assert.ok(hit && hit.distance < 805)
    assert.ok(Math.abs(hit.uv.y - 0.5) < 0.003)
  }
  // The range and sky shrink together inside the mirror and cube cameras.
  for (const scale of [0.41, 0.36]) {
    range.scale.setScalar(scale)
    range.updateMatrixWorld()
    assert.ok(blocked(78, 35, 29)[0].distance < 340)
  }
})
