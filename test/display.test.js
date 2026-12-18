import test from 'node:test'
import assert from 'node:assert/strict'
import { closestRate, VideoSettings } from '../src/display.js'

function setup() {
  const values = new Map(),
    scales = [],
    detail = [],
    rates = []
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, v) => values.set(key, v),
  }
  const xr = {
    setFramebufferScaleFactor: (scale) => scales.push(scale),
    setFoveation: (value) => detail.push(value),
    getCamera: () => ({ cameras: [{ viewport: { z: 2064, w: 2208 } }] }),
  }
  const session = {
    frameRate: 90,
    supportedFrameRates: new Float32Array([120, 90, 72, 80]),
    updateTargetFrameRate: async (rate) => rates.push(rate),
  }
  return { scales, detail, rates, session, video: new VideoSettings(xr, storage), xr, storage }
}

test('headset requests 90 Hz by default, changes refresh and edge detail live and defers resolution', async () => {
  const { video, scales, detail, rates, session, storage, xr } = setup()
  video.prepare()
  await video.start(session)
  assert.deepEqual(scales, [1])
  assert.deepEqual(rates, [90])
  assert.ok(detail[0] < 0.65)
  await video.choose('refresh', 120)
  video.choose('resolution', 130)
  video.choose('detail', 'Full')
  assert.deepEqual(scales, [1])
  assert.equal(detail.at(-1), 0)
  assert.equal(rates.at(-1), 120)
  assert.equal(video.activeScale, 100)
  video.stop()
  const restarted = new VideoSettings(xr, storage)
  restarted.prepare()
  await restarted.start(session)
  assert.equal(scales.at(-1), 1.3)
  assert.equal(rates.at(-1), 120)
  assert.equal(detail.at(-1), 0)
})

test('fallback honors supported rates and a runtime rejection leaves the headset session usable', async () => {
  const { video, session, rates } = setup()
  assert.equal(closestRate([120, 72, 80], 90), 80)
  assert.equal(closestRate([96, 72], 90), 96)
  assert.equal(closestRate(null, 90), 90)
  session.supportedFrameRates = [72, 80]
  await video.start(session)
  assert.equal(rates.at(-1), 80)
  assert.match(video.rateStatus, /80 Hz/)
  assert.equal(video.selected.refresh, 90)
  session.updateTargetFrameRate = async () => {
    throw new Error('Rejected')
  }
  await video.choose('refresh', 72)
  assert.match(video.rateStatus, /unavailable/)
  video.stop()
  await video.start({})
  assert.match(video.rateStatus, /Headset/)
  assert.equal(video.due(0), true)
})

test('invalid saved or requested settings cannot create a zero-size buffer or skip frames', () => {
  const { storage, xr } = setup()
  storage.setItem('rl-resolution', '0')
  storage.setItem('rl-refresh', 'invalid')
  const video = new VideoSettings(xr, storage)
  video.choose('resolution', -1)
  video.choose('refresh', 0)
  assert.deepEqual(video.selected, { resolution: 100, refresh: 90, detail: 'Balanced' })
  for (const [hz, expected] of [
    [60, 60],
    [120, 90],
    [144, 90],
  ]) {
    video.stop()
    let count = 0
    for (let i = 0; i < hz; i++) count += Number(video.due((i * 1000) / hz))
    assert.equal(count, expected)
  }
})

test('FPS meter reports measured cadence separately from refresh and backs off auxiliary renders', async () => {
  const { video, session } = setup()
  await video.start(session)
  for (let i = 0; i <= 120; i++) {
    const now = (i * 1000) / 60
    assert.ok(video.due(now))
    video.sample(now, true)
  }
  assert.ok(video.busy)
  assert.match(video.stats, /2064 × 2208 per eye.*90 Hz.*60 fps/)
  for (let i = 1; i <= 90; i++) video.sample(2000 + (i * 1000) / 90, false)
  assert.equal(video.fps, 90)
  assert.equal(video.drivingFPS, 60)
  assert.equal(video.busy, false)
  video.stop()
  assert.equal(video.drivingFPS, 0)
})
