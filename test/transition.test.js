import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { CockpitFade, seatViewsReady } from '../src/transition.js'

test('a fresh display starts covered and discards an interrupted flag or seat change', () => {
  const fade = new CockpitFade(new Scene())
  fade.start('finish')
  fade.step(0.03, true)
  fade.reveal()
  assert.ok(fade.blocking && !fade.flag)
  for (let i = 0; i < 50; i++) {
    assert.ok(!fade.step(0.03, false))
    assert.equal(fade.opacity, 1)
  }
  for (let i = 0; i < 50; i++) assert.ok(!fade.step(0.03, true))
  assert.ok(!fade.active && !fade.blocking)
  assert.equal(fade.opacity, 0)
})

test('garage, circuit and walk changes hold full cover until ready, then reveal only once', () => {
  const fade = new CockpitFade(new Scene())
  const { sweep, reveal } = fade.cover.material.uniforms
  for (const kind of ['garage', 'circuit', 'walk']) {
    fade.start(kind)
    assert.equal(fade.blocking, kind !== 'circuit')
    for (let i = 0; i < 30; i++) assert.ok(!fade.step(1 / 60, true, false))
    assert.equal(fade.opacity, 1)
    fade.render({ render() {} })
    assert.equal(sweep.value, kind === 'circuit')
    assert.ok(!reveal.value)
    assert.ok(fade.step(2, true, true))
    assert.equal(fade.opacity, 1)
    fade.render({ render() {} }, null, null, false)
    assert.ok(reveal.value && !sweep.value)
    for (let i = 0; i < 45; i++) {
      const previous = fade.opacity
      assert.ok(!fade.step(1 / 60, true))
      assert.ok(fade.opacity <= previous)
    }
    assert.ok(!fade.active)
  }
})

test('the flag covers the camera cut once, reveals without recentering and clears before retry', () => {
  const fade = new CockpitFade(new Scene())
  const { flag, reveal } = fade.cover.material.uniforms
  const renderer = { render() {} }
  fade.start('finish')
  let cuts = 0, covered = false
  for (let i = 0; i < 80; i++) {
    if (fade.step(1 / 60, false)) {
      assert.ok(covered && fade.flag)
      assert.equal(fade.opacity, 1)
      cuts++
    }
    fade.render(renderer)
    if (fade.active) {
      assert.ok(flag.value)
      assert.equal(reveal.value, cuts === 1)
    }
    covered = fade.opacity === 1
  }
  assert.equal(cuts, 1)
  assert.ok(!fade.active)
  fade.start()
  fade.step(0.03, true)
  fade.render(renderer)
  assert.ok(!flag.value && !reveal.value)
})

test('cockpit entry submits black before moving the camera and waits for stable seat views', () => {
  const fade = new CockpitFade(new Scene())
  fade.start()
  for (let i = 0; i < 16; i++) {
    const previous = fade.opacity
    assert.equal(fade.step(1 / 60, true), false)
    assert.ok(fade.opacity >= previous)
  }
  assert.equal(fade.opacity, 1)
  assert.ok(fade.step(1 / 60, true))
  fade.start() // repeated press while the grid loads
  for (let i = 0; i < 30; i++) assert.ok(!fade.step(1 / 60, false))
  fade.step(2, true) // a long shader compilation must not skip the black hold
  assert.equal(fade.opacity, 1)
  for (let i = 0; i < 15; i++) fade.step(1 / 60, true)
  assert.ok(fade.opacity > 0 && fade.opacity < 1)
  fade.step(1 / 60, false)
  assert.equal(fade.opacity, 1)
  for (let i = 0; i < 36; i++) {
    const previous = fade.opacity
    assert.ok(!fade.step(1 / 60, true))
    assert.ok(fade.opacity <= previous)
  }
  assert.ok(!fade.active)
  assert.equal(fade.opacity, 0)
})

test('the fade excludes mirrors, ignores scene depth and clears on session end', () => {
  const scene = new Scene()
  const fade = new CockpitFade(scene)
  fade.start()
  fade.step(0.03, true)
  fade.render(
    {
      render() {
        assert.ok(fade.cover.visible && !fade.cover.frustumCulled)
        assert.ok(!fade.cover.material.depthTest && !fade.cover.material.depthWrite)
        assert.equal(fade.cover.material.uniforms.amount.value, fade.opacity)
      },
    },
    scene,
  )
  assert.ok(!fade.cover.visible)
  fade.reset()
  assert.equal(fade.opacity, 0)
  assert.ok(!fade.active)
})

test('missing tracking, an old reference space or an incomplete eye pair prevent the reveal', () => {
  const base = {}
  const views = [{ eye: 'left' }, { eye: 'right' }]
  const cameras = [{}, {}]
  const xr = { getReferenceSpace: () => base, getCamera: () => ({ cameras }) }
  const frame = { getViewerPose: () => ({ views }) }
  assert.ok(!seatViewsReady({ getViewerPose: () => null }, xr, base))
  assert.ok(!seatViewsReady(frame, xr, {}))
  assert.ok(seatViewsReady(frame, xr, base))
  cameras.pop()
  assert.ok(!seatViewsReady(frame, xr, base))
  views.pop()
  assert.ok(!seatViewsReady(frame, xr, base))
  views[0].eye = 'none'
  assert.ok(seatViewsReady(frame, xr, base))
})
