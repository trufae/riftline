import test from 'node:test'
import assert from 'node:assert/strict'
import { climate } from '../src/weather.js'
import { courses } from '../src/track.js'
import { suggestedTires } from '../src/setup.js'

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
