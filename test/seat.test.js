import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3, Quaternion, Object3D, Raycaster } from 'three'
import { vrMenu } from '../src/vr-menu.js'
import { Tracking, seatHandle, SEAT_MIN, SEAT_MAX, WHEEL, STICK, LEVER } from '../src/controls.js'
import { mirrors } from '../src/mirrors.js'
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

test('left handle raises the driver live without feeding lift back into the next hand pose', () => {
  const tracking = new Tracking({})
  tracking.setHeight(-4)
  const g = tracking.gestures
  const p = seatHandle(0)
  function sample(closed) {
    const s = { p: p.clone().add(tracking.seat.position), closed, joints: [] }
    tracking.seatBar(s)
    return g.update(1 / 72, [s, null])
  }
  sample(false)
  assert.equal(g.hands[0].hover, 'seat')
  sample(true)
  p.y += 0.13
  assert.equal(sample(true).steer, 0)
  assert.equal(tracking.height, 9)
  for (let i = 0; i < 10; i++) sample(true)
  assert.equal(tracking.height, 9)
  tracking.seatBar(null)
  g.update(1 / 72, [null, null])
  assert.ok(g.seatGrab)
  p.y -= 0.03
  sample(true)
  assert.equal(tracking.height, 6)
  sample(false)
  assert.equal(g.height, 6)
  assert.equal(g.hands[0].target, '')
  p.copy(seatHandle(0))
  sample(true)
  p.y -= 0.45
  sample(true)
  assert.equal(tracking.height, -16)
  sample(false)
  p.copy(seatHandle(0))
  sample(true)
  p.y += 0.18
  sample(true)
  assert.equal(tracking.height, 2)
  tracking.seatBar(null)
  g.update(0.13, [null, null])
  assert.equal(g.seatGrab, null)
  sample(false)
  assert.equal(tracking.height, 2)
  tracking.center()
  assert.equal(tracking.gestures.height, 2)
})

function menuScene(t, mode, canvas = {}) {
  const ctx = new Proxy(canvas, { get: (o, k) => o[k] ?? (() => {}) })
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx }),
    getElementById: () => ({ textContent: '' }),
  }
  globalThis.Image = class {}
  t.after(() => {
    delete globalThis.document
    delete globalThis.Image
  })
  const tracking = new Tracking({})
  tracking.setHeight(-4)
  const g = tracking.gestures
  const panel = vrMenu({
    tracking,
    tracks: [],
    selection: () => 0,
    paintColors: [],
    bodyStatus: () => '',
    mode: () => 'VR',
    loading: () => '',
    supports: () => false,
    real: () => false,
  })
  const eye = new Object3D()
  panel.show(mode, eye)
  const screen = eye.children[0]
  const camera = new Object3D()
  tracking.mount(eye, camera)
  const pos = (y, z = 0, x = 319) =>
    new Vector3((x - 600) / 1200, (432 - y) / 1200, z).applyMatrix4(screen.matrix)
  const fingertip = (y, z, x) => {
    const origin = tracking.seat.position
    return origin.clone().lerp(pos(y, z, x), 0.57 / screen.position.distanceTo(origin))
  }
  const read = (sample) => {
    g.hands[1].raw = sample
    panel.update(g, 0.32)
  }
  const aim = (y, down, pinch = false, grip, x = 319) => {
    const position = tracking.seat.position.clone().add(new Vector3(0.24, -0.31, -0.14))
    read({
      p: grip ?? position,
      pinched: down && pinch,
      buttons: pinch ? undefined : [{ pressed: down }],
      ray: {
        position,
        orientation: new Quaternion().setFromUnitVectors(
          new Vector3(0, 0, -1),
          pos(y, 0, x).sub(position).normalize(),
        ),
      },
    })
  }
  return { tracking, panel, screen, camera, fingertip, read, aim }
}

test('garage menu sits farther out but still accepts a tap and a controller ray', (t) => {
  const { tracking, panel, screen, fingertip, read, aim } = menuScene(t, 'garage')
  tracking.setHeight(SEAT_MAX)
  read(null)
  assert.ok(screen.position.z < -0.75)
  assert.ok(screen.position.distanceTo(tracking.seat.position) < 1)
  for (const z of [0.09, -0.02]) {
    const p = fingertip(166, z, 600) // Driver tab
    assert.ok(p.distanceTo(tracking.seat.position) < 0.65)
    read({ p, tips: [p] })
  }
  assert.ok(panel.calibrating)
  aim(166, false, false, null, 148) // Race tab
  aim(166, true, false, null, 148)
  assert.ok(!panel.inSettings)
})

test('cockpit menus sit over the right seat and clear the controls and mirror glass', (t) => {
  const { tracking, panel, screen, read } = menuScene(t, 'ready')
  const cabin = screen.parent
  mirrors(cabin)
  const targets = [WHEEL, STICK, LEVER, new Vector3(0.418, -0.247, -0.542)]
  cabin.traverse((part) => {
    if (!part.material?.uniforms?.highlight) return
    const vertices = part.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++)
      targets.push(part.localToWorld(new Vector3().fromBufferAttribute(vertices, i)))
  })
  for (const mode of ['ready', 'pause', 'finish']) {
    panel.show(mode, cabin)
    for (const height of [SEAT_MIN, -4, SEAT_MAX]) {
      tracking.setHeight(height)
      read(null)
      screen.updateMatrixWorld()
      const offset = screen.position.clone().sub(tracking.seat.position)
      assert.ok(Math.abs(offset.x - 0.709) < 0.06 && Math.abs(offset.z) < 0.12)
      assert.ok(offset.length() < 0.8 && offset.y < 0)
      assert.ok(screen.getWorldDirection(new Vector3()).dot(offset.normalize()) < -0.99)
      // Include a head turn toward the passenger mirror.
      for (const origin of [new Vector3(), new Vector3(0.1, 0, 0.11)]) {
        origin.add(tracking.seat.position)
        for (const target of targets) {
          const direction = target.clone().sub(origin).normalize()
          const ray = new Raycaster(origin, direction, 0, origin.distanceTo(target))
          assert.equal(ray.intersectObject(screen, false).length, 0)
        }
      }
    }
  }
})

test('laser moves the dash with the pointer while touch and pinch raise the seat', (t) => {
  let knob
  const { tracking, panel, camera, fingertip, read, aim } = menuScene(t, 'ready', {
    roundRect(x, y, w, h) {
      if (x === 266 && w === 106) knob = y + h / 2
    },
  })
  const eyeHeight = () => camera.getWorldPosition(new Vector3()).y
  // The tracking origin stays still, so the apparent elevation of the
  // dashboard increases when the camera drops relative to the car.
  const dashAngle = () => Math.atan2(-0.3 - eyeHeight(), 0.6)
  aim(256, false)
  assert.ok(Math.abs(knob - 256) < 1)
  const start = eyeHeight()
  const angle = dashAngle()
  aim(256, true)
  assert.equal(eyeHeight(), start)
  aim(200, true)
  assert.ok(dashAngle() > angle)
  assert.ok(Math.abs(knob - 200) < 4)
  aim(114, true)
  assert.equal(eyeHeight(), -0.16)
  assert.equal(knob, 177)
  aim(404, true)
  assert.equal(tracking.height, 14)
  assert.equal(knob, 374)
  assert.ok(dashAngle() < angle)
  aim(404, false)
  assert.equal(tracking.height, 14)
  // A controller near the projected touch plane must still aim with its ray.
  aim(210, false, false, fingertip(340, 0.12))
  aim(210, true, false, fingertip(340, -0.02))
  assert.equal(tracking.height, -11)
  aim(210, false)
  aim(248, true, true)
  aim(114, true, true)
  assert.equal(eyeHeight(), 0.14)
  aim(404, true, true)
  assert.equal(eyeHeight(), -0.16)
  aim(404, false, true)
  assert.equal(tracking.height, -16)
  const poke = (y, z) => {
    const p = fingertip(y, z)
    assert.ok(p.distanceTo(tracking.seat.position) < 0.65)
    read({ p, tips: [p] })
  }
  poke(302, 0.15)
  poke(302, -0.02)
  poke(275, 0)
  assert.equal(eyeHeight(), -0.01)
  poke(275, 0.15)
  assert.equal(tracking.height, -1)
  // The Driver setting reverses only the laser. Switching it must not
  // change the seat itself. Check both endpoints on the shorter rail.
  const click = (x, y) => {
    aim(y, false, false, null, x)
    aim(y, true, false, null, x)
    aim(y, false, false, null, x)
  }
  click(790, 340)
  assert.ok(panel.inSettings)
  click(900, 285)
  assert.equal(tracking.height, -1)
  aim(260, true)
  assert.equal(tracking.height, 14)
  aim(413, true)
  assert.equal(tracking.height, -16)
})

test('recentring on return from a walk does not turn a held B press into a second menu command', () => {
  const tracking = new Tracking({})
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false }))
  const held = [null, { p: new Vector3(0.3, -0.5, 0), buttons }]
  const read = () => {
    tracking.gestures.update(1 / 90, held)
    return tracking.gestures.action
  }
  buttons[5].pressed = true
  assert.equal(read(), 'menu')
  tracking.center()
  assert.equal(read(), '')
  buttons[5].pressed = false
  read()
  buttons[5].pressed = true
  assert.equal(read(), 'menu')
})
