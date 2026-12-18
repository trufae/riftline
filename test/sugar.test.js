import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { finishConfetti, party } from '../src/sugar.js'

test('finish confetti fires once, respects particle settings and rearms for a retry', () => {
  const rig = new Group()
  const animate = finishConfetti(rig)
  const [effect] = rig.children
  assert.equal(effect.visible, false)
  animate(0.5, true, true)
  assert.ok(effect.visible)
  const burst = effect.geometry.instanceCount
  animate(3, true, false)
  assert.equal(effect.visible, false)
  animate(0.1, true, true)
  assert.ok(effect.visible && effect.geometry.instanceCount > 0 && effect.geometry.instanceCount < burst)
  animate(0.1, false, true)
  assert.equal(effect.visible, false)
  animate(0.5, true, true)
  assert.equal(effect.geometry.instanceCount, burst)
  assert.equal(effect.material.uniforms.time.value, 0.5)
  assert.equal(rig.children.length, 1)
})

test('confetti and bursts share one draw, stay anchored during a burst and respect particle settings', () => {
  const root = new Group()
  const animate = party(root, { surface: (s) => new Vector3(0, 0, -s) })
  const center = new Vector3()
  assert.equal(root.children.length, 1)
  const [effect] = root.children
  const {
    geometry,
    material: { uniforms },
  } = effect
  animate(1, center, 0, true)
  const rain = geometry.instanceCount
  assert.ok(rain > 0)
  animate(2.4, center, 10, true)
  assert.ok(geometry.instanceCount > rain)
  const origin = uniforms.origin.value.clone()
  center.z = -31
  animate(3, center, 31, true)
  assert.deepEqual(uniforms.origin.value, origin)
  assert.deepEqual(uniforms.center.value, center)
  animate(5, center, 60, true)
  assert.equal(geometry.instanceCount, rain)
  animate(10.2, center, 161, true)
  assert.notDeepEqual(uniforms.origin.value, origin)
  animate(11, center, 193, false)
  assert.equal(effect.visible, false)
})
