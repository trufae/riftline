import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { climate, windshield } from '../src/weather.js'
import { courses } from '../src/track.js'
import { suggestedTires, tireGrip, tires } from '../src/setup.js'

test('rain presets change road grip, streak count and wiper speed together', () => {
  let grip = tires[0].dry, streaks = 0, sweep = 0
  for (const mode of ['Light Rain', 'Rain', 'Heavy Rain']) {
    const weather = climate(mode, 0)
    assert.equal(weather.label, mode)
    assert.equal(weather.rain, weather.wet)
    for (const id of courses.keys()) assert.deepEqual(climate(mode, 70, id), weather)
    const traction = tireGrip(tires[0], weather.wet, 0, 0)
    assert.ok(traction < grip)
    grip = traction
    const eye = new Group()
    const update = windshield(eye)
    update(0.2, 1, weather.rain, 20, true)
    const lines = eye.children.find((part) => part.isLineSegments)
    const glass = eye.children.find((part) => part.material?.uniforms?.sweep)
    assert.ok(lines.visible && lines.geometry.drawRange.count > streaks)
    assert.ok(glass.visible && glass.material.uniforms.sweep.value > sweep)
    streaks = lines.geometry.drawRange.count
    sweep = glass.material.uniforms.sweep.value
    update(0.2, 2, weather.rain, 20, false)
    assert.ok(!lines.visible && glass.visible)
  }
  assert.equal(grip, tires[0].wet)
})

test('Cloudy keeps dry-road grip and the selected time of day on every circuit', () => {
  for (const id of courses.keys()) {
    for (const period of ['Morning', 'Day', 'Afternoon', 'Night']) {
      const clear = climate('Clear', 0, id, period)
      const cloudy = climate('Cloudy', 60, id, period)
      assert.ok(cloudy.clouds > clear.clouds)
      assert.equal(cloudy.label, 'Cloudy')
      assert.equal(cloudy.period, period)
      assert.equal(cloudy.night, period === 'Night')
      assert.equal(suggestedTires(cloudy).name, 'Road')
      for (const key of ['rain', 'wet', 'snow', 'ice', 'mist']) assert.equal(cloudy[key], 0)
    }
  }
})

test('dynamic cloud cover builds before rain or snow and clears again', () => {
  for (const id of courses.keys()) {
    const start = climate('Dynamic', 0, id)
    const early = climate('Dynamic', 12, id)
    const heavy = climate('Dynamic', 50, id)
    assert.ok(early.clouds > start.clouds)
    assert.ok(heavy.clouds > early.clouds)
    assert.ok(heavy.rain || heavy.snow)
    assert.ok(climate('Dynamic', 120, id).clouds < start.clouds)
  }
})
