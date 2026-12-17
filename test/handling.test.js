import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from '../src/fleet.js'
import { Car, Race, STEP, idle } from '../src/race.js'
import { Track } from '../src/track.js'

const track = new Track(1)
function straight(model, speed) {
  const car = new Car(track, 0, model)
  car.place(track, 0, 0)
  car.vz = -speed
  car.gear = 3
  return car
}

test('braking distances reflect the road surface across the fleet', () => {
  const brake = { ...idle(), brake: 1, stop: 1 }
  for (const model of fleet) {
    const stop = (wet, snow, dirt) => {
      const car = straight(model, 100 / 3.6)
      car.dirt = dirt
      for (let i = 0; i < 1200 && !car.stopped; i++) car.drive(STEP, brake, wet, true, snow)
      assert.ok(car.stopped && !car.reverse)
      return -car.z
    }
    const dry = stop(0, 0, 0),
      wet = stop(1, 0, 0)
    assert.ok(dry > 20 && dry < 35)
    assert.ok(wet > dry * 1.15 && stop(0.6, 1, 0) > wet * 1.25)
    assert.ok(stop(0, 0, 1) > dry * 1.1)
  }
})

test('wheelbase, rack and tire radius set steering and gearing', () => {
  for (const model of fleet) {
    const car = straight(model, 30)
    assert.equal(car.wheelbase, model.chassis.axles[1] - model.chassis.axles[0])
    for (let i = 0; i < 120; i++) {
      car.vz = -30
      car.drive(STEP, idle(), 0, false)
    }
    const rpm = (30 * model.ratios[3] * model.final * 30) / (Math.PI * model.chassis.radius)
    assert.ok(Math.abs(car.rpm - rpm) < 1)
    const turn = { ...idle(), steer: 0.32, gas: 1 }
    for (let i = 0; i < 120; i++) car.drive(STEP, turn, 1, true)
    assert.ok(car.steerAngle > 0 && car.h > 0.2 && car.h < 0.6)
    assert.ok(Math.abs(Math.atan2(car.vx, -car.vz) - car.h) < 0.18)
  }
})

test('a heavier car changes speed less on impact and the pair conserves momentum', () => {
  const race = new Race(track, true, 6)
  const [heavy, light] = race.cars
  race.cars.length = 2
  race.time = 0
  heavy.place(track, 0, 0)
  light.place(track, 4.3, 0)
  heavy.vz = -14
  // Establish the two velocities before contact, including the first tick of rolling resistance.
  const reference = new Race(track, true, 6)
  reference.cars.length = 2
  reference.time = 0
  reference.player.place(track, 0, 0)
  reference.player.vz = -14
  reference.cars[1].place(track, 20, 0)
  reference.tick(STEP, idle(), 0)
  race.tick(STEP, idle(), 0)
  const loss = heavy.vz - reference.player.vz
  const gain = reference.cars[1].vz - light.vz
  assert.ok(gain > loss && loss > 1)
  assert.ok(Math.abs(heavy.mass * loss - light.mass * gain) < 1)
})
