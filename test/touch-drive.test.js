import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { Gestures, Tracking, WHEEL, RADIUS, TILT, wheelAngle } from '../src/controls.js'
import { Race, STEP } from '../src/race.js'
import { Track, wrap } from '../src/track.js'

function setup(hz = 72) {
  const sources = ['left', 'right'].map((handedness) => ({
    handedness,
    gripSpace: handedness,
    gamepad: {
      mapping: 'xr-standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 6 }, () => ({ value: 0, pressed: false })),
    },
  }))
  const tracking = new Tracking({})
  tracking.base = {}
  const frame = {
    session: { inputSources: [...sources].reverse() },
    getViewerPose: () => ({ transform: { position: new Vector3(), orientation: new Quaternion() } }),
    getPose: () => null,
  }
  const read = (phase, speed) => tracking.read(frame, 1 / hz, true, phase, speed)
  const [left, right] = sources.map((s) => s.gamepad)
  return { frame, read, left, right, tracking }
}

test('Touch drives from the lap without grip poses and filters stick drift', () => {
  const { read, left, right, tracking, frame } = setup()
  left.axes = [-1, 0, 0.08, -1]
  assert.equal(read().steer, 0)
  assert.ok(tracking.gestures.controller)
  left.axes[2] = 1
  right.buttons[0].value = 0.55
  for (let i = 0; i < 50; i++) read()
  const cmd = read()
  assert.ok(Math.abs(wheelAngle(cmd.steer) - Math.PI) < 1e-5)
  assert.ok(cmd.gas > 0.5 && cmd.gas < 0.56)
  assert.equal(cmd.brake, 0)
  left.axes[2] = -1
  for (let i = 0; i < 50; i++) read('race', 60)
  const single = read('race', 60).steer
  assert.ok(single < -0.85 && single > -1)
  left.buttons[0].value = 0.7
  assert.ok(read().brake > 0.6 && !read().gas)
  left.buttons[0].value = 0
  frame.session.inputSources.pop()
  assert.ok(!read().gas && read().stop > 0 && !read().pull)
  frame.session.inputSources.length = 0
  assert.ok(read().stop && !tracking.gestures.controller)
})

test('either thumbstick steers and matching sticks reach full wheel travel at speed', () => {
  const { read, left, right } = setup()
  const steer = (a, b) => {
    left.axes = [1, 0, a, -1]
    right.axes = [b, 1]
    for (let i = 0; i < 72; i++) read('race', 38)
    return read('race', 38).steer
  }
  for (const sign of [-1, 1]) {
    const single = steer(sign, 0.08)
    assert.ok(sign * single > 0.85 && sign * single < 1)
    assert.ok(Math.abs(steer(0.08, sign) - single) < 1e-6)
    assert.ok(sign * steer(sign, sign * 0.6) > sign * single)
    assert.ok(Math.abs(wheelAngle(steer(sign, sign)) - sign * 2 * Math.PI) < 1e-5)
    assert.ok(Math.abs(steer(sign, -sign)) < 1e-6)
  }
  assert.ok(Math.abs(steer(0.09, 0.09)) < 1e-6)
  assert.ok(steer(0.45, 0.45) > 1.8 * steer(0.45, 0))
  assert.ok(Math.abs(steer(0, 0)) < 1e-6)
})

test('both horizontal axes add through the whole second stick in Seat Fit, reverse and forward', () => {
  const { read, left, right, frame } = setup(90)
  for (const [phase, speed] of [
    ['ready', 0],
    ['race', 0],
    ['race', -9],
    ['race', 42],
  ]) {
    const angle = (a, b) => {
      left.axes[2] = a
      right.axes[2] = b
      for (let i = 0; i < 90; i++) read(phase, speed)
      return (wheelAngle(read(phase, speed).steer) * 180) / Math.PI
    }
    for (const sign of [-1, 1]) {
      // 0.55 raw is half travel beyond the independent 0.1 dead zone.
      assert.ok(Math.abs(angle(sign * 0.55, sign * 0.55) - sign * 180) < 0.001)
      for (const x of [0, 0.25, 0.5, 0.75, 1]) {
        const second = x ? sign * (0.1 + 0.9 * x) : 0
        const expected = sign * 180 * (1 + x)
        assert.ok(Math.abs(angle(sign, second) - expected) < 0.001)
        frame.session.inputSources.reverse()
        assert.ok(Math.abs(angle(second, sign) - expected) < 0.001)
      }
      assert.ok(Math.abs(angle(sign, -sign * 0.55) - angle(0, sign * 0.55)) < 0.001)
    }
  }
})

test('a turned physical rim cannot reverse or override summed thumbsticks', () => {
  const { read, frame, left, right, tracking } = setup()
  let angle = 0
  frame.getPose = (side) => ({ transform: { position: rim(side, angle), orientation: new Quaternion() } })
  const settle = (a, b) => {
    left.axes[2] = a
    right.axes[2] = b
    for (let i = 0; i < 72; i++) read()
    return read().steer
  }
  read()
  for (const sign of [-1, 1]) {
    angle = -sign * 0.75
    assert.ok(sign * settle(0, 0) < -0.5)
    const first = sign * settle(sign * 0.28, 0)
    assert.ok(first > 0)
    assert.ok(sign * settle(sign * 0.28, sign * 0.28) > first)
    assert.ok(Math.abs(settle(sign, -sign)) < 1e-6)
    assert.equal(tracking.gestures.steeringRim, false)
    assert.ok(sign * settle(sign, sign) > 0.999)
    assert.ok(sign * settle(0, 0) < -0.5)
    assert.equal(tracking.gestures.steeringRim, true)
  }
})

test('Sport can follow the Alpine bends on one stick with the accelerator held', () => {
  const { read, right } = setup(60)
  const track = new Track(0)
  const race = new Race(track, true, 1, 'Sport', true)
  const car = race.player
  right.buttons[0].value = 1
  race.time = 0
  let command
  for (let i = 0; i < 120 * 45 && car.s < 1100; i++) {
    // Aim a short way up the road with coarse thumb movements at 10 Hz.
    // No brake input, ideal racing line or knowledge of the steering rack.
    if (i % 12 === 0) {
      const aim = track.at(car.s + 8 + 0.52 * car.speed)
      const turn = wrap(Math.atan2(aim.x - car.x, car.z - aim.z) - car.h)
      const stick = Math.round((turn - 0.08 * car.yaw) * 34) / 25
      right.axes[2] = 0.9 * stick + Math.sign(stick) * 0.1
    }
    if (i % 2 === 0) command = read('race', car.speed)
    race.tick(STEP, command, 0)
    assert.equal(car.hit, 0, 'barrier contact at ' + Math.round(car.s) + ' m')
  }
  assert.ok(car.s >= 1100)
})

test('adding the second stick at deep lock tightens the actual path on Sport', () => {
  const track = new Track(1)
  function turn(both, level) {
    const { read, left, right } = setup(120)
    const race = new Race(track, true, 1, level, true)
    const c = race.player
    c.place(track, 0, 0)
    c.h = 0
    c.vz = -25
    c.gear = 3
    race.time = 0
    left.axes[2] = 1
    right.axes[2] = Number(both)
    right.buttons[0].value = 1
    let heading
    for (let i = 0; i < 105; i++) {
      race.tick(STEP, read('race', c.speed), 0)
      if (i === 80) heading = Math.atan2(c.vx, -c.vz)
    }
    assert.equal(c.hit, 0)
    const angle = Math.atan2(c.vx, -c.vz)
    assert.ok(Math.abs(c.h - angle) < 0.15)
    return { radius: (c.speed * 24 * STEP) / (angle - heading), brake: c.brake }
  }
  const single = turn(false, 'Sport')
  const both = turn(true, 'Sport')
  assert.ok(both.radius > 0 && both.radius < single.radius * 0.95)
  assert.ok(both.brake > 0 && both.brake <= 0.1)
  assert.equal(turn(true, 'Expert').brake, 0)
})

test('Touch menu presses do not leak into gas, handbrake, shifts or repeated actions', () => {
  const { read, left, right, tracking } = setup()
  const action = () => tracking.gestures.action
  right.buttons[4].pressed = true
  read('garage')
  assert.equal(action(), 'resume')
  read('ready')
  assert.equal(action(), '')
  right.buttons[4].pressed = false
  read('ready')
  right.buttons[4].pressed = true
  right.buttons[0].value = 1
  right.buttons[1].pressed = true
  read('ready')
  assert.equal(action(), 'resume')
  const cmd = read()
  assert.equal(cmd.hand + cmd.gas + cmd.shift, 0)
  right.buttons[4].pressed = right.buttons[1].pressed = false
  right.buttons[0].value = 0
  read()
  right.buttons[4].pressed = right.buttons[1].pressed = true
  right.buttons[0].value = 1
  assert.equal(read().shift, 1)
  assert.equal(read().shift, 0)
  assert.equal(read().hand, 1)
  assert.equal(read().gas, 1)
  right.buttons[1].pressed = false
  left.buttons[1].pressed = true
  assert.equal(read().shift, -1)
  for (const [pad, i, key] of [
    [left, 4, 'center'],
    [left, 5, 'reset'],
    [right, 5, 'menu'],
    [left, 3, 'view'],
    [right, 3, 'cycleLights'],
  ]) {
    pad.buttons[i].pressed = true
    read()
    assert.equal(action(), key)
    read()
    assert.equal(action(), '')
  }
})

test('a left stick click changes view once while steering and never carries over from the pit', () => {
  const { read, left, right, tracking } = setup()
  left.axes[2] = 0.7
  right.buttons[0].value = 1
  left.buttons[3].pressed = true
  read('pause')
  assert.equal(tracking.gestures.action, '')
  read('race')
  assert.equal(tracking.gestures.action, '')
  left.buttons[3].pressed = false
  right.buttons[0].value = 0
  read('race')
  right.buttons[0].value = 1
  left.buttons[3].pressed = true
  const cmd = read('race')
  assert.equal(tracking.gestures.action, 'view')
  assert.ok(cmd.steer > 0 && cmd.gas === 1 && !cmd.hand && !cmd.shift)
  read('race')
  assert.equal(tracking.gestures.action, '')
})

function rim(side, angle) {
  const r = side === 'left' ? -RADIUS : RADIUS
  const p = new Vector3(r * Math.cos(angle), -r * Math.sin(angle), 0)
  return p.applyAxisAngle(new Vector3(1, 0, 0), TILT).add(WHEEL)
}

test('hands, Touch and the cockpit use a full turn each way without wrapping or saturating early', () => {
  for (const sign of [-1, 1]) {
    const hands = new Gestures(),
      touch = new Gestures()
    const turn = (step) => {
      const angle = (sign * step * Math.PI) / 24
      const samples = ['left', 'right'].map((side) => ({ p: rim(side, angle), closed: true, gripPose: true }))
      const steer = touch.controllerRim(1 / 72, samples, true)
      for (let i = 0; i < 24; i++) hands.update(1 / 72, samples, 0, false, true)
      assert.ok(Math.abs(hands.command.steer - steer) < 1e-5)
      assert.ok(Math.abs(wheelAngle(steer) - angle) < 1e-5)
      return sign * steer
    }
    let prev = turn(0)
    for (let i = 1; i <= 48; i++) {
      const steer = turn(i)
      assert.ok(steer > prev)
      prev = steer
    }
    assert.ok(prev > 0.99999)
    for (let i = 47; i >= 0; i--) {
      const steer = turn(i)
      assert.ok(steer < prev)
      prev = steer
    }
    assert.ok(Math.abs(prev) < 1e-5)
  }
})

test('one controller can hold the wheel while the other moves to a fresh grip', () => {
  const g = new Gestures()
  const hold = (left, right) =>
    g.controllerRim(
      1 / 72,
      [
        { p: rim('left', left), gripPose: true },
        { p: right === null ? new Vector3() : rim('right', right), gripPose: true },
      ],
      true,
    )
  hold(0, 0)
  const first = hold(1.2, 1.2)
  assert.equal(hold(1.2, null), first)
  assert.equal(hold(1.2, -0.5), first)
  assert.ok(hold(1.9, 0.2) > first)
  assert.ok(Math.abs(g.angle - 1.9) < 1e-5)
})

test('Touch follows both controllers at the rim and keeps the triggers and grips independent', () => {
  const { frame, read, left, right, tracking } = setup()
  let angle = 0,
    depth = 0,
    missing = false
  frame.getPose = (side) => {
    if (missing && side === 'right') return null
    const p = rim(side, angle)
    p.z += depth
    return { transform: { position: p, orientation: new Quaternion() } }
  }
  const settle = (phase) => {
    for (let i = 0; i < 24; i++) read(phase)
    return read(phase)
  }
  assert.equal(read('ready').steer, 0)
  assert.ok(tracking.gestures.rim)
  angle = 0.71
  depth = -0.05
  const rightTurn = settle()
  assert.ok(rightTurn.steer > 0.5 && rightTurn.steer < 0.53)
  assert.equal(rightTurn.gas + rightTurn.brake + rightTurn.hand, 0)
  right.axes[2] = 0.45
  assert.ok(settle().steer > rightTurn.steer + 0.1)
  right.axes[2] = 0
  assert.ok(Math.abs(settle().steer - rightTurn.steer) < 0.001)
  right.buttons[0].value = 1
  right.buttons[1].pressed = true
  assert.equal(read().shift, 1)
  assert.equal(read().gas, 1)
  missing = true
  assert.ok(read().steer > 0.5)
  assert.ok(settle().steer < 0.01 && !tracking.gestures.rim)
  missing = false
  angle = -0.71
  assert.ok(Math.abs(settle().steer + rightTurn.steer) < 0.001)
  left.axes[2] = 1
  assert.ok(Math.abs(wheelAngle(settle().steer) - Math.PI) < 0.01)
  assert.equal(tracking.gestures.steeringRim, false)
  left.axes[2] = 0
  assert.ok(settle().steer < -0.5 && tracking.gestures.steeringRim)
  depth = 0.3
  assert.ok(settle().steer < 0.01 && !tracking.gestures.rim)
  depth = 0
  for (const phase of ['pause', 'garage']) {
    assert.ok(Math.abs(settle(phase).steer) < 0.001)
    assert.ok(!tracking.gestures.rim)
  }
  assert.equal(read('race').gas, 0)
})

test('Touch triggers brake, reverse and return to first without grabbing the rim', () => {
  const { frame, read, left, right, tracking } = setup()
  frame.getPose = (side) => ({
    transform: {
      position: WHEEL.clone().add(new Vector3(side === 'left' ? -RADIUS : RADIUS, 0, 0)),
      orientation: new Quaternion(),
    },
  })
  const car = new Race(new Track(0)).player
  const drive = (steps) => {
    for (let i = 0; i < steps; i++) car.drive(STEP, read(), 0, true)
  }
  left.buttons[0].value = 1
  left.buttons[0].pressed = true
  drive(40)
  assert.ok(!car.reverse)
  drive(120)
  assert.ok(car.reverse && car.speed < -1)
  left.buttons[0].value = 0
  right.buttons[0].value = 1
  drive(180)
  assert.ok(!car.reverse && car.speed > 1)
  assert.ok(tracking.gestures.hands.every((h) => !h.target))
  tracking.touchDrive = false
  read()
  assert.equal(tracking.gestures.hands[0].target, 'wheel')
})
