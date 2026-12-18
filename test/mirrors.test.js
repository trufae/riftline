import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera, Quaternion, Texture, Vector2, Vector3 } from 'three'
import { aimMirror, mirrors } from '../src/mirrors.js'
import { Tracking } from '../src/controls.js'
import { torso } from '../src/driver.js'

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

test('all mirrors see the moving head and neck while both driving eyes stay clear', () => {
  const suit = new Object3D(), pose = new Object3D()
  const face = new Texture()
  const move = torso(suit, face)
  const views = mirrors(new Object3D())
  const eye = new PerspectiveCamera()
  eye.layers.enable(1)
  eye.layers.enable(2)
  const cameras = new Set()
  const renderer = {
    xr: {}, getRenderTarget() {}, setRenderTarget() {},
    render(scene, camera) {
      cameras.add(camera)
      const reflected = []
      suit.traverse((part) => {
        if (part.isMesh && camera.layers.test(part.layers) && !eye.layers.test(part.layers))
          reflected.push(part)
      })
      assert.equal(reflected.length, 4)
      assert.ok(reflected.some((part) => part.material.map === face))
      assert.ok(reflected.some((part) => part.material.transparent))
      const helmet = reflected.find((part) => part.parent !== suit).parent
      assert.ok(helmet.position.equals(pose.position))
      assert.ok(helmet.quaternion.equals(pose.quaternion))
    },
  }
  for (const x of [0, -0.68, 1.38]) {
    pose.position.set(0.06 * x, -0.04, 0)
    pose.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), new Vector3(x, 0, -0.53).normalize())
    move(null, pose, { ay: 0 }, 0, -0.4, 0)
    views.reflect(renderer, null, new Object3D(), true, pose)
  }
  assert.equal(cameras.size, 3)
})

test('the center mirror points down the rear road for each calibrated seat, without following a lean', () => {
  const eye = new Object3D(), pose = new Object3D(), deck = new Object3D()
  const views = mirrors(eye, [deck])
  views.reset()
  const glass = views.mirror.children.find((o) => o.material.isShaderMaterial)
  const renderer = { xr: {}, getRenderTarget() {}, setRenderTarget() {}, render() {} }
  for (const height of [-0.16, -0.04, 0, 0.14]) {
    pose.position.y = height
    views.reflect(renderer, null, eye, true, pose, height)
    const center = glass.getWorldPosition(new Vector3())
    const normal = glass.getWorldDirection(new Vector3())
    const rear = center.sub(pose.position).normalize().reflect(normal)
    assert.ok(Math.abs(rear.x) < 1e-6 && rear.z > 0.99 && rear.y < -0.02 && rear.y > -0.08)
    assert.ok(deck.visible)
    pose.position.y += 0.08
    views.reflect(renderer, null, eye, true, pose, height)
    assert.ok(normal.distanceTo(glass.getWorldDirection(new Vector3())) < 1e-6)
  }
})

test('a Touch grip on glass adjusts from the lap and consumes only that shift', (t) => {
  const storage = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const views = mirrors(new Object3D())
  const tracking = new Tracking({})
  tracking.base = {}
  tracking.mirrors = (samples, g) => views.grab(samples, g, true, () => true)
  const sources = ['left', 'right'].map((handedness) => ({
    handedness,
    gamepad: { axes: [0, 0], buttons: [{}, {}, {}, {}] },
  }))
  const position = new Vector3(0.21, -0.41, -0.12)
  const orientation = new Quaternion()
  sources[1].targetRaySpace = { transform: { position, orientation } }
  const frame = {
    session: { inputSources: sources },
    getViewerPose: () => ({ transform: { position: new Vector3(), orientation: new Quaternion() } }),
    getPose: (space) => space,
  }
  const read = (phase) => tracking.read(frame, 1 / 72, false, phase)
  const left = sources[0].gamepad.buttons[1], right = sources[1].gamepad.buttons[1]
  const home = views.mirror.quaternion.clone()
  for (const phase of ['ready', 'pause', 'race']) {
    const direction = views.mirror.position.clone().sub(position).normalize()
    orientation.setFromUnitVectors(new Vector3(0, 0, -1), direction)
    right.pressed = true
    assert.equal(read(phase).shift, 0)
    assert.equal(tracking.gestures.hands[1].target, 'mirror')
    orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.12))
    left.pressed = true
    assert.equal(read(phase).shift, phase === 'race' ? -1 : 0)
    assert.ok(views.mirror.quaternion.angleTo(home) > 0.03)
    left.pressed = right.pressed = false
    assert.equal(read(phase).shift, 0)
    assert.ok(mirrors(new Object3D()).mirror.quaternion.angleTo(views.mirror.quaternion) < 1e-6)
    views.reset()
    assert.ok(views.mirror.quaternion.angleTo(home) < 1e-6)
  }
  orientation.identity()
  right.pressed = true
  assert.equal(read('race').shift, 1)
  assert.equal(read('race').shift, 0)
})

test('trigger drags each mirror from the lap and cannot press a pedal or steal an ongoing pull', () => {
  const eye = new Object3D()
  const views = mirrors(eye)
  const faces = []
  eye.traverse((part) => {
    if (part.material?.uniforms?.highlight) faces.push(part)
  })
  assert.equal(faces.length, 3)
  const tracking = new Tracking({})
  tracking.base = {}
  let blocked = false, enabled = true
  tracking.mirrors = (samples, g) => views.grab(samples, g, enabled, () => blocked)
  const sources = ['left', 'right'].map((handedness) => ({
    handedness,
    gamepad: { axes: [0, 0], buttons: [{ value: 0 }, {}, {}, {}] },
    targetRaySpace: {
      transform: {
        position: new Vector3(handedness === 'left' ? -0.19 : 0.21, -0.41, -0.12),
        orientation: new Quaternion(),
      },
    },
  }))
  const frame = {
    session: { inputSources: sources },
    getViewerPose: () => ({ transform: { position: new Vector3(), orientation: new Quaternion() } }),
    getPose: (space) => space,
  }
  const read = (phase = 'race') => tracking.read(frame, 1 / 72, false, phase)
  const forward = new Vector3(0, 0, -1)
  for (const [j, face] of faces.entries()) {
    const i = j === 1 ? 0 : 1
    const { position, orientation } = sources[i].targetRaySpace.transform
    const button = sources[i].gamepad.buttons[0]
    const home = faces.map((o) => o.parent.quaternion.clone())
    const aim = () => orientation.setFromUnitVectors(forward, face.getWorldPosition(new Vector3()).sub(position).normalize())
    aim()
    read()
    assert.ok(face.material.uniforms.highlight.value > 0)
    button.value = 0.12
    let cmd = read()
    assert.equal(cmd.gas + cmd.brake + cmd.pull, 0)
    button.pressed = true
    button.value = 1
    orientation.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.32))
    cmd = read()
    assert.equal(cmd.gas + cmd.brake + cmd.pull, 0)
    assert.equal(tracking.gestures.hands[i].target, 'mirror')
    assert.equal(face.material.uniforms.highlight.value, 1)
    faces.forEach((f, k) => assert.equal(home[k].angleTo(f.parent.quaternion) > 0.04, j === k))
    enabled = false
    cmd = read()
    assert.equal(tracking.gestures.hands[i].target, '')
    assert.equal(cmd.gas + cmd.brake + cmd.pull, 0)
    button.value = 0
    button.pressed = false
    enabled = true
    orientation.identity()
    read()
    views.reset()
    button.value = 1
    read()
    aim()
    cmd = read()
    assert.equal(i ? cmd.gas : cmd.pull, 1)
    assert.equal(tracking.gestures.hands[i].target, '')
    button.value = 0
    read()
    blocked = true
    button.pressed = true
    read('ready')
    assert.equal(tracking.gestures.hands[i].target, '')
    assert.ok(tracking.gestures.hands[i].raw.mirrorGripOnly)
    blocked = false
    button.pressed = false
    read('ready')
    tracking.touchDrive = false
    button.pressed = true
    read('pause')
    orientation.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.17))
    read('pause')
    assert.ok(home[j].angleTo(face.parent.quaternion) > 0.03)
    button.pressed = false
    read('pause')
    tracking.touchDrive = true
    orientation.identity()
    views.reset()
  }
})

test('helmet follows a tracked turn, recoils into the harness and settles without moving the eye pose', () => {
  const suit = new Object3D(), pose = new Object3D()
  const move = torso(suit)
  const car = { ax: 0, ay: 0, impactX: 0.9, impactZ: -2, hit: 1, landing: 0 }
  const update = () => move(null, pose, car, 0, -0.4, 0, 1 / 72)
  pose.position.set(0.06, -0.04, 0)
  pose.rotation.y = 0.38
  const head = suit.children.find((part) => part.isGroup && part.layers.isEnabled(3))
  const original = pose.clone()
  for (let i = 0; i < 6; i++) update()
  assert.ok(head.position.x > pose.position.x && head.position.z < -0.02)
  assert.ok(head.quaternion.angleTo(pose.quaternion) > 0.05)
  assert.ok(pose.position.equals(original.position) && pose.quaternion.equals(original.quaternion))
  car.hit = 0
  pose.rotation.y = -0.73
  for (let i = 0; i < 100; i++) update()
  assert.ok(head.position.distanceTo(pose.position) < 0.001)
  assert.ok(head.quaternion.angleTo(pose.quaternion) < 0.001)
  car.landing = 1
  update()
  assert.ok(head.position.y < pose.position.y)
})
