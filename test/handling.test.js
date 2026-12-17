import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from '../src/fleet.js'
import { Car, Race, STEP, idle, cornerAdvice, slipstream } from '../src/race.js'
import { Track } from '../src/track.js'

const track = new Track(1)
function straight(model, speed) {
  const car = new Car(track, 0, model)
  car.place(track, 0, 0)
  car.vz = -speed
  car.gear = 3
  return car
}

test('every car launches hard and pulls through top gear without a tow or turbo pad', () => {
  // Seconds to 100 and 200 km/h, then minimum km/h after 40 seconds on level tarmac.
  const targets = {
    vector: [2.1, 5.5, 330],
    bison: [3.3, 6.9, 390],
    vela: [1.9, 5.4, 380],
    neunelf: [2.15, 5.5, 365],
    mustangGT: [3.1, 6.3, 385],
    maranello: [2.55, 5.7, 380],
    fastback: [3.6, 7.5, 335],
  }
  const input = { ...idle(), gas: 1 }
  for (const model of fleet) {
    const car = new Car(track, 0, model)
    car.place(track, 0, 0)
    const [launch, sprint, top] = targets[model.chassis.body]
    let steps = 0
    for (const [seconds, speed] of [
      [launch, 100],
      [sprint, 200],
      [40, top],
    ]) {
      while (steps < Math.round(seconds / STEP)) {
        car.drive(STEP, input, 0, true)
        steps++
      }
      assert.ok(car.speed * 3.6 >= speed, model.name + ' should reach ' + speed + ' km/h in ' + seconds + 's')
    }
    assert.equal(car.gear, model.ratios.length - 1)
  }
})

test('slipstream reduces drag behind a fast rival, only inside its wake', () => {
  const c = straight(fleet[0], 45),
    leader = straight(fleet[1], 45)
  leader.place(track, 10, 0)
  leader.speed = c.speed = 45
  const field = [c, leader]
  c.draft = slipstream(c, field)
  assert.ok(c.draft > 0.6 && !slipstream(leader, field))
  const solo = straight(fleet[0], 45)
  c.drive(STEP, idle(), 0, true)
  solo.drive(STEP, idle(), 0, true)
  assert.ok(c.speed > solo.speed && c.speed < 45)
  leader.x += 3
  assert.equal(slipstream(c, field), 0)
  leader.x -= 3
  leader.airborne = true
  assert.equal(slipstream(c, field), 0)
  leader.airborne = false
  leader.speed = 5
  assert.equal(slipstream(c, field), 0)
})

test('the guide calls for earlier braking and a lower entry speed on wet tarmac', () => {
  const car = straight(fleet[1], 42)
  car.place(track, 140, 0)
  car.speed = 42
  const dry = cornerAdvice(car, track, 0, 0)
  const wet = cornerAdvice(car, track, 1, 0)
  assert.equal(dry.direction, 'RIGHT')
  assert.ok(!dry.brake && wet.brake && wet.speed < dry.speed)
  assert.ok(cornerAdvice(car, track, 0.6, 1).speed < wet.speed)
  car.h += Math.PI
  assert.equal(cornerAdvice(car, track, 1, 0), null)
  car.h -= Math.PI
  car.speed = 15
  assert.equal(cornerAdvice(car, track, 0, 0), null)
})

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

test('handbrake slides respond to throttle, countersteer and lift in both directions', () => {
  function slide(model, side, gas, counter) {
    const car = straight(model, 24)
    car.h = 0
    car.gear = 2
    for (let i = 0; i < 145; i++) {
      const entry = i < 40
      car.drive(
        STEP,
        {
          ...idle(),
          steer: side * (entry ? 0.42 : -counter),
          gas: entry ? 0.6 : gas,
          hand: Number(entry && i > 10),
        },
        0,
        true,
      )
    }
    const lateral = car.vx * Math.cos(car.h) + car.vz * Math.sin(car.h)
    return { angle: -side * Math.atan2(lateral, car.speed), car }
  }
  for (const model of fleet) {
    const { angle, car } = slide(model, 1, 1, 0.18)
    assert.ok(angle > 0.15 && angle < 0.62, model.name)
    assert.ok(car.rearSlip > 0.3 && car.drift > 0.75)
    assert.ok(Math.abs(slide(model, -1, 1, 0.18).angle - angle) < 1e-6)
    assert.ok(slide(model, 1, 1, 0.6).angle < angle)
    assert.ok(Math.abs(slide(model, 1, 0, 0).angle) < 0.08)
    car.place(track, 0, 0)
    assert.equal(car.drift + car.skid + car.rearSpin, 0)
  }
})

test('gravity pulls a car pointing across the track back down the grade and bank', () => {
  const across = (bank) => {
    const car = straight(fleet[0], 0)
    car.h = Math.PI / 2
    car.vx = 10
    Object.assign(car.road, { h: 0, grade: 0.1, bank })
    car.drive(STEP, idle(), 0, true)
    return car
  }
  const uphill = across(0.1)
  assert.ok(uphill.ay > 0 && uphill.ax < across(0).ax)
})

test('the air brake after a turbo run does not amplify a small steering correction', () => {
  for (const model of fleet) {
    const c = straight(model, 118)
    c.h = 0
    c.turboBrake = true
    const correction = { ...idle(), steer: 0.04, gas: 1 }
    const brake = { ...idle(), brake: 0.9 }
    for (let i = 0; i < 10; i++) c.drive(STEP, correction, 0, true)
    const start = c.x
    for (let i = 0; i < 112; i++) c.drive(STEP, i < 30 ? brake : idle(), 0, true)
    assert.ok(c.speed < 95 && c.speed > 80, model.name)
    assert.ok(Math.abs(c.x - start) < 0.4 && Math.abs(c.h) < 0.01, model.name)
  }
})

test('rear drive spins the driven axle and loses contact in the air', () => {
  const car = straight(fleet[1], 0)
  car.gear = 1
  const gas = { ...idle(), gas: 1 }
  for (let i = 0; i < 35; i++) car.drive(STEP, gas, 0, true)
  assert.ok(car.rearSpin > 0.25 && car.rearSlip > 0.2)
  assert.equal(car.frontSlip, 0)
  assert.equal(car.drift, 0)
  car.airborne = true
  car.drive(STEP, { ...gas, hand: 1, steer: 1 }, 0, true)
  assert.equal(car.skid + car.drift + car.rearSpin, 0)
})

test('Sport eases power approaching a bend and leaves the steering to the driver', () => {
  const approach = (difficulty) => {
    const race = new Race(track, true, 1, difficulty, true)
    race.time = 0
    const car = race.player
    car.place(track, 85, 0)
    car.vz = -43
    car.gear = 4
    const input = { ...idle(), gas: 1 }
    for (let i = 0; i < 270; i++) race.tick(STEP, input, 0)
    assert.equal(car.steer, 0)
    assert.equal(input.gas, 1)
    return car.speed
  }
  const sport = approach('Sport')
  assert.ok(approach('Rookie') < sport && sport < approach('Expert') - 7)
})

test('high-speed steering keeps small corrections precise and limits excess lock', () => {
  for (const model of fleet) {
    const turn = (speed, steer) => {
      const car = straight(model, speed)
      car.h = 0
      car.steer = steer
      car.drive(STEP, { ...idle(), steer }, 0, true)
      return car.steerAngle
    }
    assert.ok(turn(4, 1) > 0.55)
    assert.ok(turn(50, 1) < 0.1)
    assert.ok(turn(50, 0.2) > 1.9 * turn(50, 0.1))
  }
})

test('a loaded car changes its path promptly under power, in both directions', () => {
  for (const model of fleet) {
    for (const side of [-1, 1]) {
      const arc = (steer, gas) => {
        const car = straight(model, 25) // 90 km/h
        car.h = 0
        car.road.bank = car.road.grade = 0
        const input = { ...idle(), steer: side * steer, gas }
        // Check the direction of travel, since a sliding car can yaw without turning.
        const heading = () => side * Math.atan2(car.vx, -car.vz)
        for (let i = 0; i < 30; i++) car.drive(STEP, input, 0, true)
        assert.ok(heading() > 0.045, model.name)
        for (let i = 0; i < 60; i++) car.drive(STEP, input, 0, true)
        assert.ok(Math.abs(car.h - side * heading()) < 0.1, model.name)
        return heading()
      }
      const small = arc(0.25, 1)
      const bend = arc(0.4, 1)
      assert.ok(small > 0.21 && bend > small && arc(1, 1) > bend, model.name)
      assert.ok(bend > 0.85 * arc(0.4, 0.1), model.name)
    }
  }
})
