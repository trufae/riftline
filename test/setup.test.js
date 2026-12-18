import test from 'node:test'
import assert from 'node:assert/strict'
import { Car, Race, idle, STEP, cornerAdvice } from '../src/race.js'
import { fleet } from '../src/fleet.js'
import { Track } from '../src/track.js'
import { tires, tireGrip, suspensions, suggestedTires } from '../src/setup.js'
import { carSetup } from '../src/tuning.js'
import { climate } from '../src/weather.js'

const track = new Track(1)
const gas = { ...idle(), gas: 1 }
const brake = { ...idle(), brake: 1, stop: 1 }

function straight(model, tire, speed = 0) {
  const car = new Car(track, 0, model)
  car.tires = tire
  car.place(track, 0, 0)
  car.speed = speed
  car.vz = -speed
  return car
}

test('the right tire shortens the stop on each surface for every car', () => {
  for (const model of fleet) {
    for (const [mode, winner] of [
      ['Clear', 'Road'],
      ['Rain', 'Wet'],
      ['Snow', 'Winter'],
      ['Ice', 'Studded'],
    ]) {
      const { wet, snow, ice } = climate(mode, 0)
      assert.equal(suggestedTires({ wet, snow, ice }).name, winner)
      const stops = tires.map((tire) => {
        const c = straight(model, tire, 100 / 3.6)
        for (let i = 0; i < 1800 && !c.stopped; i++) c.drive(STEP, brake, wet, true, snow, ice)
        assert.ok(c.stopped && !c.reverse)
        return -c.z
      })
      const best = Math.min(...stops)
      assert.equal(tires[stops.indexOf(best)].name, winner, model.name + ' on ' + mode)
      if (snow || ice) assert.ok(best < 0.7 * stops[0])
    }
  }
})

test('winter tread costs acceleration and sustained speed on dry straights', () => {
  for (const model of fleet) {
    const cars = tires.map((tire) => straight(model, tire))
    for (let i = 1; i <= 40 / STEP; i++) {
      for (const c of cars) c.drive(STEP, gas, 0, true)
      if (i === 8 / STEP || i === 40 / STEP) {
        const [road, , winter, studded] = cars
        assert.ok(road.speed > winter.speed && winter.speed > studded.speed, model.name)
      }
    }
  }
})

test('dynamic snow changes grip smoothly and the corner guide follows the tires', () => {
  for (const t of tires) {
    assert.ok(Math.abs(tireGrip(t, 0.3, 0.5, 0) - (t.dry + t.snow) / 2) < 1e-6)
  }
  const car = straight(fleet[1], tires[0])
  car.place(track, 140, 0)
  car.speed = 42
  const road = cornerAdvice(car, track, 0, 0, 1)
  car.tires = tires[3]
  assert.ok(cornerAdvice(car, track, 0, 0, 1).speed > road.speed)
})

test('soft springs roll more on pavement and keep traction on rough surfaces', () => {
  function run(preset, dirt) {
    const c = straight(fleet[1], tires[0], 32)
    c.suspension = preset
    c.dirt = dirt
    const input = { ...gas, gas: 0.25, steer: 0.82 }
    for (let i = 0; i < 120; i++) {
      c.s += c.speed * STEP
      c.drive(STEP, input, 0, true)
    }
    return c
  }
  const [soft, balanced, firm] = suspensions.map((p) => run(p, 0))
  assert.ok(soft.ride.roll.x > balanced.ride.roll.x && balanced.ride.roll.x > firm.ride.roll.x)
  assert.ok(firm.ay > soft.ay && firm.h > soft.h)
  const gravel = suspensions.map((p) => run(p, 1))
  assert.ok(gravel[0].ay > gravel[2].ay)
  assert.notEqual(gravel[0].ride.front, gravel[0].ride.rear)
})

test('wheels extend in flight, compress once on landing and settle after recovery', () => {
  const landings = suspensions.map((preset) => {
    const race = new Race(new Track(3), true, 1, 'Expert', true)
    const car = race.player
    car.suspension = preset
    car.tires = tires[2]
    race.time = 0
    let extension = 0,
      compression = 0,
      rebound = 0,
      grip = 1,
      after = 0
    for (let i = 0; i < 1500; i++) {
      race.tick(STEP, gas, 0)
      const ride = car.ride
      if (car.airborne) {
        const y = ride.wheelOffset(0.8, -1.2, car)
        assert.ok(y >= -car.elevation)
        extension = Math.max(extension, -y)
      }
      if (car.landing || after) {
        compression = Math.max(compression, -ride.heave.x)
        rebound = Math.max(rebound, ride.heave.x)
        grip = Math.min(grip, ride.load)
        if (++after === 100) break
      }
    }
    assert.equal(after, 100)
    assert.ok(Math.abs(car.ride.heave.x) < 0.003)
    race.recover()
    assert.equal(car.ride.heave.v, 0)
    assert.equal(car.suspension, preset)
    assert.equal(car.tires, tires[2])
    return { extension, compression, rebound, grip }
  })
  for (const key of ['extension', 'compression', 'rebound', 'grip']) {
    assert.ok(landings[0][key] > landings[1][key] && landings[1][key] > landings[2][key], key)
  }
})

test('garage and pit choices persist per car and a corrupt setup falls back to stock', (t) => {
  const elements = new Map(),
    storage = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const element = () => ({
    children: [],
    append(child) {
      this.children.push(child)
    },
    setAttribute(k, v) {
      this[k] = v
    },
  })
  globalThis.document = {
    createElement: element,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element())
      return elements.get(id)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
  })
  t.after(() => {
    delete globalThis.document
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const race = new Race(track)
  const setup = carSetup((selected) => Object.assign(race.player, selected))
  setup.load(fleet[0])
  elements.get('tires').children[2].onclick()
  setup.choose('suspension', suspensions[0])
  assert.equal(race.player.tires, tires[2])
  assert.equal(race.player.suspension, suspensions[0])
  assert.equal(race.cars[1].tires, tires[0])
  setup.load(fleet[1])
  assert.deepEqual(setup.selected, { tires: tires[0], suspension: suspensions[1] })
  setup.load(fleet[0])
  assert.deepEqual(setup.selected, { tires: tires[2], suspension: suspensions[0] })
  storage.set([...storage.keys()][0], '{')
  setup.load(fleet[0])
  assert.deepEqual(setup.selected, { tires: tires[0], suspension: suspensions[1] })
})
