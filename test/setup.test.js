import test from 'node:test'
import assert from 'node:assert/strict'
import { Car, idle, STEP, cornerAdvice } from '../src/race.js'
import { fleet } from '../src/fleet.js'
import { Track } from '../src/track.js'
import { tires, tireGrip } from '../src/setup.js'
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
