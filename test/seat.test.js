import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3, Quaternion } from 'three'
import { Tracking } from '../src/controls.js'
import { TouchPlane } from '../src/touch.js'
import { calibrateFeet } from '../src/foot-camera.js'
import { LowerBody } from '../src/body.js'

test('finger crosses the button between frames and must withdraw to rearm', () => {
  const touch = new TouchPlane(),
    matrix = new Matrix4()
  const read = (x, z) =>
    touch.sample([{ raw: { tips: [new Vector3(x, 0, z)] } }], matrix, (x) =>
      Math.abs(x) < 0.01 ? 'key' : null,
    ).press
  assert.ok(!read(-0.045, 0.043))
  assert.equal(read(0.045, -0.037).hit, 'key')
  assert.ok(!read(0, 0.01))
  assert.ok(!read(0, -0.01))
  assert.ok(!read(0, 0.05))
  assert.equal(read(0, -0.01).hit, 'key')
})

test('height settings keep a seated reference without accumulating offsets', (t) => {
  const original = globalThis.XRRigidTransform
  globalThis.XRRigidTransform = class {
    constructor(position) {
      this.position = position
    }
  }
  t.after(() => {
    if (original) globalThis.XRRigidTransform = original
    else delete globalThis.XRRigidTransform
  })
  const ref = { getOffsetReferenceSpace: (t) => t.position }
  const tracking = new Tracking({ getReferenceSpace: () => ref, setReferenceSpace() {} })
  const user = new Vector3(0.3, 1.3, -0.6)
  const frame = {
    session: { inputSources: [] },
    getViewerPose(space) {
      return {
        transform: {
          position: space === ref ? user : user.clone().sub(space),
          orientation: new Quaternion(),
        },
      }
    },
  }
  tracking.begin()
  tracking.setHeight(-4)
  tracking.read(frame, 0.01, true)
  user.y -= 0.15
  tracking.center(false)
  tracking.read(frame, 0.01, true)
  assert.ok(Math.abs(tracking.pose.position.y + 0.04) < 1e-6)
  tracking.setHeight(2)
  tracking.setHeight(4)
  tracking.read(frame, 0.01, true)
  assert.ok(Math.abs(tracking.pose.position.y - 0.04) < 1e-6)
})

test('a toe can rotate without the ankle or the other foot moving', () => {
  const body = new LowerBody()
  let up = 0
  const frame = {
    body: { get: (key) => key },
    getPose(key) {
      const y = key.endsWith('leg') ? -0.46 : key === 'right-foot-ball' ? -0.79 + up : -0.79
      return { transform: { position: new Vector3(0, y, key.endsWith('ball') ? -0.77 : -0.6) } }
    },
  }
  body.read(frame, {})
  up = 0.075
  body.read(frame, {})
  assert.equal(body.legs[0].pitch, 0)
  assert.ok(body.legs[1].pitch > 0.3)
  assert.equal(body.legs[1].ankle.length(), 0)
  body.read({}, {})
  assert.deepEqual(body.legs, [null, null])
})

test('foot camera learns independent pedal strokes, including a mirrored image', () => {
  const rest = new Uint8Array(64).fill(100)
  const gas = rest.slice(),
    brake = rest.slice()
  gas.fill(177, 4, 19)
  brake.fill(25, 48, 61)
  const model = calibrateFeet(rest, gas, brake)
  assert.equal(model.gas.read(gas), 1)
  assert.equal(model.brake.read(gas), 0)
  assert.equal(model.gas.read(brake), 0)
  assert.equal(model.brake.read(brake), 1)
  assert.equal(model.brake.read(rest), 0)
  assert.equal(calibrateFeet(rest, gas, gas), null)
})
