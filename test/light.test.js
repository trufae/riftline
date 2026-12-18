import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, MeshStandardMaterial, ShaderLib, Vector3 } from 'three'
import { bodyPaint, reflective } from '../src/reflection.js'
import { shadowCache, skyTurn } from '../src/light.js'

test('the sunrise and sunset glow rotate onto the solar bearing on both sides of the seam', () => {
  for (const [x, z] of [[81, -53], [-81, -62], [-43, 18], [78, 29], [-1, 0]]) {
    const direction = new Vector3(x, 35, z).normalize()
    const rotation = skyTurn(direction) * 2 * Math.PI
    const bearing = 0.1 * 2 * Math.PI - rotation
    const sky = new Vector3(Math.cos(bearing), 0, Math.sin(bearing))
    assert.ok(sky.distanceTo(direction.setY(0).normalize()) < 1e-6)
  }
})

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

test('road and paint share the filtered sun shadow and fade before the shadow camera edge', () => {
  for (const [material, source] of [
    [bodyPaint(0xff4422), ShaderLib.physical],
    [reflective(new MeshStandardMaterial(), 0.62, 'road'), ShaderLib.standard],
  ]) {
    const shader = { ...source, uniforms: {} }
    material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader, /rlShade=\(1\.-shadow\).*smoothstep/)
    assert.match(shader.fragmentShader, /outgoingLight \*= mix\(.*rlShade\*rlSun/)
    assert.equal(shader.fragmentShader.match(/getShadow\(/g).length, 1)
  }
})
