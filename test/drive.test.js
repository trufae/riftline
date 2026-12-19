import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Gestures, WHEEL, STICK, RADIUS } from '../src/controls.js'
import { Track, dirtAt } from '../src/track.js'
import { fleet } from '../src/fleet.js'
import { Race, LAPS, STEP, idle } from '../src/race.js'

test('wheel, one-handed shifts, lift brake and tracking loss', () => {
  const gestures = new Gestures()
  const left = { p: WHEEL.clone().add(new Vector3(-RADIUS, 0, 0)), closed: true }
  const right = { p: WHEEL.clone().add(new Vector3(RADIUS, 0, 0)), closed: true }
  const poll = () => gestures.update(1 / 72, [left, right])
  const settle = () => {
    for (let i = 0; i < 20; i++) poll()
    return poll()
  }
  assert.equal(poll().gas, 0)
  left.p.z -= 0.105
  right.p.z -= 0.105
  assert.ok(settle().gas > 0.98)
  left.p.y += 0.08
  right.p.y -= 0.08
  assert.ok(settle().steer > 0.15)
  right.closed = false
  poll()
  right.p.copy(STICK)
  right.closed = true
  poll()
  right.p.z -= 0.065
  assert.equal(poll().shift, 1)
  assert.equal(poll().shift, 0)
  right.p.copy(STICK)
  poll()
  right.p.z += 0.064
  assert.equal(poll().shift, -1)
  right.closed = false
  poll()
  right.p.y = 0.03
  assert.equal(poll().hand, 1)
  left.p.z = WHEEL.z + 0.1
  left.p.y = WHEEL.y
  assert.ok(settle().brake > 0.95)
  for (let i = 0; i < 20; i++) gestures.update(1 / 72, [null, null])
  assert.equal(gestures.hands[0].target, '')
})
test('continuous circuit seams, drivetrain and barrier response', () => {
  for (let id = 0; id < 3; id++) {
    const t = new Track(id)
    assert.ok(t.length > 2000)
    assert.ok(Math.abs(t.project(0, 0, t.length - 0.3).s - t.length) < 0.01)
    const race = new Race(t, false),
      car = race.player
    race.time = 0
    for (let i = 0; i < 160; i++) race.tick(STEP, { ...idle(), gas: 1 }, 0)
    assert.ok(car.speed > 7)
    assert.ok(car.shift(1))
    car.place(t, 4, t.width - 0.85)
    car.vx = 14
    race.tick(STEP, idle(), 0)
    assert.ok(car.hit > 0 && car.damage > 0 && car.vx < 10)
  }
})

test('live reach stays neutral when leaning, right hand brakes independently', () => {
  const g = new Gestures()
  const hands = [-1, 1].map((side) => ({ closed: true, p: new Vector3(side * RADIUS, WHEEL.y, WHEEL.z) }))
  const read = (z) => g.update(1 / 72, hands, z, true)
  read(0)
  hands.forEach((h) => (h.p.z -= 0.12))
  assert.equal(read(-0.12).gas, 0)
  hands[0].p.z -= 0.05
  hands[1].p.z += 0.055
  assert.equal(read(-0.12).brake, 1)
})

test('service bays allow a strike and produce one destruction event', () => {
  for (const id of [0, 1, 2, 3, 4, 5]) {
    const t = new Track(id),
      race = new Race(t),
      b = t.bays[0]
    const c = race.player
    c.place(t, b.s, b.offset - b.side * b.half)
    c.vx = 14 * b.side
    race.time = 0
    race.tick(STEP, idle(), 0)
    race.tick(STEP, idle(), 0)
    assert.ok(b.broken && c.damage > 0)
    assert.equal(race.hits.length, 1)
  }
})

test('ramp takeoff, turbo, inversion, landing and loop exit on all three stunt tracks', () => {
  for (const id of [3, 4, 5]) {
    const t = new Track(id),
      race = new Race(t),
      c = race.player
    race.cars = [c]
    race.time = 0
    const input = { ...idle(), gas: 1 }
    let jumps = 0,
      peak = 0,
      firstJump = 0,
      inverted = false
    for (let i = 0; i < 120 * 20 && c.s < t.loop.end + 263; i++) {
      const flying = c.airborne
      race.tick(STEP, input, 0)
      if (!flying && c.airborne) {
        jumps++
        if (jumps === 1) firstJump = c.speed
      }
      if (c.boost > 0) peak = Math.max(peak, c.speed)
      if (flying && !c.airborne) assert.ok(c.s < t.pads[jumps * 2 - 1].s)
      if (Math.abs(c.loopPitch - Math.PI) < 0.03) {
        const p = t.surface(c.s)
        inverted = new Vector3(0, 1, 0).applyQuaternion(p.q).y < -0.99 && p.y > 55
      }
    }
    assert.ok(firstJump > 76 && peak > 110 && peak < 121)
    assert.ok(inverted && !c.airborne && c.s > t.loop.end + 251)
    assert.equal(jumps, 2)
  }
})

test('the car follows the road past the line and a late pass cannot change the result', () => {
  const track = new Track(2)
  const race = new Race(track)
  const line = track.length * LAPS
  const [car, rival] = race.cars
  race.time = 150
  car.place(track, line - 0.1, -track.width + 1.25)
  rival.place(track, line - 5, 2)
  car.lap = rival.lap = LAPS
  car.split = 80
  car.vz = -65
  rival.vz = -80
  race.tick(STEP, idle(), 0)
  const crossing = car.finished
  assert.ok(crossing > 150 && crossing < 150 + STEP)
  assert.equal(race.rank, 1)
  assert.equal(race.flagReady, false)

  const held = { ...idle(), hand: 1, brake: 1, steer: -1 }
  for (let i = 0; i < 120 && !race.flagReady; i++) {
    race.tick(STEP, held, 0)
    assert.equal(car.hit, 0)
  }
  assert.ok(race.flagReady && car.s >= line + 40 && car.s < line + 41)
  assert.ok(rival.s > car.s)
  assert.equal(race.rank, 1)
  assert.equal(race.time, crossing)
  assert.equal(race.lastLap, crossing - 80)
  const parked = car.s
  race.tick(STEP, held, 0)
  assert.equal(car.s, parked)
})

test('a slow finish still triggers the flag after two seconds', () => {
  const track = new Track(0)
  const race = new Race(track)
  const car = race.player
  race.time = 180
  car.place(track, track.length * LAPS - 0.01, 0)
  car.lap = LAPS
  car.vz = -3
  race.tick(STEP, idle(), 0)
  assert.ok(car.finished && !race.flagReady)
  for (let i = 0; i < 2 / STEP; i++) race.tick(STEP, idle(), 0)
  assert.ok(car.s < track.length * LAPS + 40)
  assert.ok(race.flagReady)
})

test('difficulty changes actual racing and collision penalties', () => {
  const results = ['Rookie', 'Sport', 'Expert'].map((level) => {
    const race = new Race(new Track(0), true, 0, level)
    race.time = 0
    for (let i = 0; i < 120 * 6; i++) race.tick(STEP, idle(), 0)
    race.player.impact(13, 1)
    return { damage: race.player.damage, lead: race.cars[5].s }
  })
  assert.ok(results[0].damage < results[1].damage && results[1].damage < results[2].damage)
  assert.ok(results[0].lead < results[2].lead)
})

test('rivals run different paces and the fastest driver can pass from the middle of the grid', () => {
  const race = new Race(new Track(1), true, 1, 'Sport')
  race.time = 0
  for (let i = 0; i < 120 * 75; i++) race.tick(STEP, idle(), 0)
  const field = race.cars.slice(1)
  assert.ok(field.every((c) => c.s > race.track.length * 0.75 && c.damage < 0.35))
  const distances = field.map((c) => c.s)
  assert.ok(Math.max(...distances) - Math.min(...distances) > 130)
  assert.ok(race.cars[3].s > race.cars[5].s)
})

test('wheel and stick brake before backing up, ordinary brakes stay in first', () => {
  for (const automatic of [true, false]) {
    const race = new Race(new Track(0), automatic)
    const car = race.player
    const drive = (cmd, n) => {
      for (let i = 0; i < n; i++) car.drive(STEP, { ...idle(), ...cmd }, 0, automatic)
    }
    drive({ brake: 1, stop: 1 }, 100)
    assert.equal(car.gear, 1)
    drive({ gas: 1 }, 70)
    const g = new Gestures()
    const hand = { p: WHEEL.clone().add(new Vector3(-RADIUS, 0, 0)), closed: true }
    const pull = () => g.update(1 / 72, [hand, null], 0, automatic)
    pull()
    hand.p.z += 0.06
    for (let i = 0; i < 10; i++) pull()
    drive(pull(), 40)
    assert.ok(!car.reverse)
    drive(pull(), 170)
    assert.ok(car.reverse && car.speed < -1 && car.rpm > 0)
    drive({ gas: 1 }, 180)
    assert.ok(!car.reverse && car.speed > 1)
    car.place(race.track, 0, 0)
    const stick = { p: STICK.clone(), closed: true }
    const read = () => g.update(1 / 72, [null, stick], 0, automatic)
    read()
    stick.p.z += 0.064
    drive(read(), 1)
    drive(read(), 120)
    assert.ok(car.reverse && car.speed < -1)
  }
})

test('stick throttle ignores wheel depth and keeps manual shifts separate', () => {
  for (const automatic of [true, false]) {
    const gestures = new Gestures()
    const left = { p: WHEEL.clone().add(new Vector3(-RADIUS, 0, 0)), closed: true }
    const right = { p: STICK.clone(), closed: true }
    const sample = () => gestures.update(1 / 72, [left, right], 0.03, automatic, true)
    sample()
    left.p.z -= 0.1
    assert.equal(sample().gas, 0)
    left.p.z += 0.2
    assert.equal(sample().brake, 0)
    right.p.z -= 0.061
    const full = sample()
    assert.equal(full.gas, 1)
    assert.equal(full.shift, 0)
    right.p.z += 0.122
    const braking = sample()
    assert.equal(braking.gas, 0)
    assert.equal(braking.pull, 1)
    assert.equal(braking.shift, 0)
    right.closed = false
    assert.equal(sample().pull, 0)
  }
})

test('gravel transitions repeat each lap and stay clear of the loop', () => {
  for (const id of [0, 4]) {
    const t = new Track(id)
    assert.equal(dirtAt(t, 0), 0)
    for (const [a, b] of t.gravel) {
      assert.ok(b < t.length)
      assert.ok(a > (t.loop?.end ?? 0))
      assert.ok(Math.abs(dirtAt(t, a + 6) - 0.5) < 1e-8)
      assert.equal(dirtAt(t, (a + b) / 2 + t.length), 1)
      assert.ok(dirtAt(t, b) < 1e-8)
    }
  }
})

test('every player selection gets five distinct rival bodies', () => {
  const track = new Track(0)
  for (const [index, model] of fleet.entries()) {
    const race = new Race(track, true, index)
    assert.equal(race.player.model, model)
    assert.equal(new Set(race.cars.map((c) => c.model.chassis.body)).size, 6)
  }
})
