import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { vehicle } from '../src/cars.js'
import { fleet } from '../src/fleet.js'

test('all brakes sit inside the spokes and steer and travel with the hub without spinning', (t) => {
  const ctx = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => delete globalThis.document)
  for (const [id, model] of fleet.entries())
    for (const hero of [true, false]) {
      const car = vehicle(new Group(), id, hero)
      const wheels = car.root.children.filter((o) => o.userData.spin)
      assert.equal(wheels.length, 4)
      for (const w of wheels) {
        const { caliper, spin } = w.userData
        const scale = model.chassis.radius / 0.343
        const bounds = new Box3().setFromObject(caliper, true)
        const reach = Math.max(...[bounds.min.x, bounds.max.x].map((x) => Math.abs(x - w.position.x)))
        assert.ok(reach < 0.105 * scale, model.name + ' caliper reaches into spokes')
        if (hero) {
          const rotor = spin.children.find((o) => o.material.name === 'Rotor')
          const center = new Box3().setFromObject(rotor, true).getCenter(new Vector3())
          assert.ok(Math.abs(center.y - w.position.y) < 1e-5 && Math.abs(center.z - w.position.z) < 1e-5)
          assert.ok(Math.abs(Math.abs(center.x - w.position.x) - 0.0465 * scale) < 1e-5)
        }
      }
      const zero = { x: 0 }
      const ride = { pitch: zero, roll: zero, heave: zero, wheelOffset: () => 0.06 }
      car.update(
        { ride, steerAngle: 0.31, speed: 18, frontSpin: 0, rearSpin: 0, hand: 0, dents: [] },
        0.03,
        { wet: 0 },
        { pose() {} },
      )
      for (const w of wheels) {
        const { caliper, spin } = w.userData
        assert.equal(w.position.y, model.chassis.radius + 0.06)
        assert.equal(w.rotation.y, w.position.z < 0 ? -0.31 : 0)
        assert.equal(caliper.parent, w)
        assert.equal(caliper.rotation.x, 0)
        assert.ok(spin.rotation.x < -1)
      }
    }
})
