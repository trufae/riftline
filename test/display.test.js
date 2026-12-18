import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector4 } from 'three'
import { StereoBuffer } from '../src/stereo.js'
import { closestRate, VideoSettings, pixelSize } from '../src/display.js'

function setup() {
  const values = new Map(),
    scales = [],
    detail = [],
    rates = []
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, v) => values.set(key, v),
  }
  const cameras = [0, 1].map((i) => ({ viewport: new Vector4(i * 2064, 0, 2064, 2208) }))
  const xr = {
    getReferenceSpace: () => ({}),
    setFramebufferScaleFactor: (scale) => scales.push(scale),
    setFoveation: (value) => detail.push(value),
    getCamera: () => ({ cameras }),
  }
  const session = {
    frameRate: 90,
    supportedFrameRates: new Float32Array([120, 90, 72, 80]),
    updateTargetFrameRate: async (rate) => rates.push(rate),
  }
  return { scales, detail, rates, session, video: new VideoSettings(xr, storage), xr, storage }
}

test('headset requests 90 Hz by default, changes refresh, detail and resolution live', async () => {
  const { video, scales, detail, rates, session, storage, xr } = setup()
  video.prepare()
  await video.start(session)
  assert.deepEqual(scales, [1])
  assert.deepEqual(rates, [90])
  assert.ok(detail[0] < 0.65)
  await video.choose('refresh', 120)
  video.choose('resolution', 1280)
  video.choose('detail', 'Full')
  assert.deepEqual(scales, [1])
  assert.equal(detail.at(-1), 0)
  assert.equal(rates.at(-1), 120)
  const frame = { getViewerPose: () => ({ views: [{}, {}] }) }
  video.updateViews(frame)
  assert.equal(video.bufferSize.width, 1280)
  assert.match(video.stats, /1280 × 1369 per eye/)
  video.stop()
  const restarted = new VideoSettings(xr, storage)
  restarted.prepare()
  await restarted.start(session)
  restarted.updateViews(frame)
  assert.equal(scales.at(-1), 1)
  assert.equal(restarted.bufferSize.width, 1280)
  restarted.choose('resolution', 'Native')
  restarted.updateViews(frame)
  assert.equal(restarted.bufferSize, null)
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
  assert.deepEqual(video.selected, { resolution: 'Native', refresh: 90, detail: 'Balanced' })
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
  assert.doesNotMatch(video.stats, /per eye/)
})

test('pixel presets preserve aspect ratio and fit one or both views inside hardware limits', () => {
  assert.deepEqual(pixelSize(1024, 1920, 1080), { width: 1024, height: 576 })
  assert.deepEqual(pixelSize(1920, 900, 1600), { width: 1920, height: 3413 })
  assert.deepEqual(pixelSize(2304, 1920, 2160, 4096, 2), { width: 2048, height: 2304 })
  const { storage, xr } = setup()
  storage.setItem('rl-resolution', '130')
  assert.equal(new VideoSettings(xr, storage).selected.resolution, 'Native')
})

test('request scale once for both eyes, resolve ignored requests and return to direct drawing', async () => {
  const { video, session, xr } = setup()
  const scales = []
  const views = [0, 1].map(() => ({ requestViewportScale: (v) => scales.push(v) }))
  const frame = { getViewerPose: () => ({ views }) }
  await video.start(session)
  video.updateViews(frame)
  assert.equal(video.bufferSize, null)
  video.choose('resolution', 1024)
  video.updateViews(frame)
  assert.deepEqual(scales, [1024 / 2064, 1024 / 2064])
  assert.equal(video.bufferSize, null)
  video.updateViews(frame)
  assert.equal(video.bufferSize.width, 1024)
  for (const eye of xr.getCamera().cameras) eye.viewport.set(0, 0, 1024, 1096)
  video.updateViews(frame)
  assert.equal(video.bufferSize, null)
  assert.equal(scales.length, 2)
  video.choose('resolution', 2304)
  video.updateViews(frame)
  assert.deepEqual(scales.slice(-2), [1, 1])
  video.updateViews(frame)
  assert.equal(video.bufferSize.width, 2304)
  video.stop()
  assert.equal(video.native, null)
  assert.equal(video.bufferSize, null)
})

test('a runtime that rejects viewport scaling can still change size within the session', () => {
  const { video } = setup()
  video.choose('resolution', 1536)
  video.updateViews({
    getViewerPose: () => ({
      views: [
        {
          requestViewportScale() {
            throw Error()
          },
        },
      ],
    }),
  })
  assert.equal(video.bufferSize.width, 1536)
})

test('stereo resolve restores viewports, target and XR state even after a failed draw', () => {
  const { xr } = setup()
  const stereo = new StereoBuffer()
  const eyes = xr.getCamera().cameras
  const ports = () => eyes.map((e) => e.viewport.toArray())
  const original = ports()
  xr.enabled = true
  let target = 'compositor',
    blits = 0
  const renderer = {
    xr,
    getRenderTarget: () => target,
    setRenderTarget: (t) => (target = t),
    render() {
      assert.equal(target, 'compositor')
      assert.equal(xr.enabled, false)
      assert.deepEqual(ports(), original)
      blits++
    },
  }
  const size = { width: 1024, height: 1096 }
  stereo.render(renderer, size, () => {
    assert.deepEqual(ports(), [
      [0, 0, 1024, 1096],
      [1024, 0, 1024, 1096],
    ])
    assert.equal(target.width, 2048)
    assert.equal(target.height, 1096)
  })
  assert.equal(blits, 1)
  assert.equal(xr.enabled, true)
  assert.throws(
    () =>
      stereo.render(renderer, size, () => {
        throw Error('draw')
      }),
    /draw/,
  )
  assert.equal(blits, 1)
  assert.equal(target, 'compositor')
  assert.deepEqual(ports(), original)
  stereo.dispose()
})
