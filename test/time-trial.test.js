import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, STEP, idle } from '../src/race.js'
import { TimeTrial } from '../src/time-trial.js'
import { Track } from '../src/track.js'

test('two timed runs record the faster lap and freeze the clock and ghost while coasting', () => {
  const track = new Track(1)
  track.length = 75
  const race = new Race(track, true, 1, 'Sport', true)
  assert.equal(race.cars.length, 1)
  assert.equal(race.rank, 1)
  const gas = { ...idle(), gas: 1 }
  const car = race.player
  const runTo = (s) => {
    for (let i = 0; i < 1800 && car.s < s; i++) race.tick(STEP, gas, 0)
    assert.ok(car.s >= s)
  }
  runTo(-2)
  assert.equal(car.lap, 0)
  assert.equal(race.trial.delta, null)
  runTo(76)
  assert.equal(car.lap, 2)
  const first = race.trial.trace
  assert.ok(first && race.trial.improved)
  assert.equal(race.lastLap, race.trial.best)
  runTo(120)
  assert.ok(race.trial.delta < 0)
  const ghost = race.trial.ghostAt(race.time - car.split)
  assert.ok(ghost.s > 0 && ghost.s < 45)
  runTo(150)
  assert.ok(car.finished && car.best > 0 && race.lastLap === car.best)
  assert.notEqual(first, race.trial.trace)
  assert.equal(race.trial.best, car.best)
  const { trace, delta } = race.trial
  runTo(165)
  assert.equal(race.time, car.finished)
  assert.equal(race.trial.trace, trace)
  assert.equal(race.trial.delta, delta)
  const next = new TimeTrial(track.length)
  next.load(JSON.parse(JSON.stringify(race.trial.trace)))
  assert.ok(Math.abs(next.best - car.best) < 0.001)
  assert.ok(next.ghostAt(0) && !next.ghostAt(next.best + 1))
})

test('ghost interpolates position and jump pose and keeps the first crossing of a gate', () => {
  const trial = new TimeTrial(12)
  const car = { road: { offset: 0, h: 0 }, h: 3.1, elevation: 0, jumpPitch: 0 }
  trial.begin(car)
  car.h = -3.1
  car.road.offset = 2
  car.elevation = 4
  car.jumpPitch = 0.2
  trial.sample(car, 4, 1, 1, 0.25)
  trial.sample(car, 3, -1, 1.25, 0.25)
  trial.sample(car, 4, 1, 1.5, 0.25)
  trial.sample(car, 8, 1, 2.5, 0.25)
  trial.finish(car, 3.5)
  const ghost = trial.ghostAt(0.5)
  assert.equal(ghost.s, 2)
  assert.equal(ghost.road.offset, 1)
  assert.ok(Math.abs(ghost.h - Math.PI) < 0.001)
  assert.equal(ghost.elevation, 2)
  assert.equal(ghost.jumpPitch, 0.1)
  const record = trial.trace
  trial.begin(car)
  trial.sample(car, 4, 1, 1.25, 0.25)
  assert.equal(trial.delta, 0.25)
  trial.sample(car, 8, 1, 3, 0.25)
  trial.finish(car, 4)
  assert.equal(trial.trace, record)
})

test('unusable or incomplete saved laps cannot become ghosts', () => {
  const trial = new TimeTrial(8)
  for (const trace of [null, {}, [1, 2], Array(15).fill(0), Array(15).fill('x')]) {
    trial.load(trace)
    assert.equal(trial.ghostAt(0), null)
  }
})

test('reversing over the timing line does not count a second lap', () => {
  const track = new Track(1)
  const race = new Race(track, true, 0, 'Sport', true)
  race.time = 1
  const c = race.player
  for (const speed of [10, -10, 10]) {
    c.place(track, -Math.sign(speed) * 0.01, 0)
    c.vz = -speed
    race.tick(STEP, idle(), 0)
    assert.equal(c.lap, 1)
    assert.equal(race.trial.trace, null)
  }
})
