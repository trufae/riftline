import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Sound } from '../src/weather.js'

test('the finish fanfare has audible music and a clean fade to silence', () => {
  const wav = readFileSync(new URL('../public/assets/victory.wav', import.meta.url))
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt16LE(34), 16)
  const frames = (wav.length - 44) / 2
  assert.ok(frames / wav.readUInt32LE(24) > 10)
  let power = 0, peak = 0
  for (let i = 0; i < frames; i++) {
    const value = wav.readInt16LE(44 + 2 * i) / 32768
    power += value * value
    peak = Math.max(peak, Math.abs(value))
  }
  assert.ok(Math.sqrt(power / frames) > 0.1 && peak < 1)
  assert.equal(wav.readInt16LE(wav.length - 2), 0)
})

test('finish audio plays once over the muted engine, honours mute and cancels pending starts', async () => {
  const sound = new Sound()
  const gain = () => ({
    gain: { setTargetAtTime(value) { this.value = value } },
    connect() {},
  })
  let starts = 0, stops = 0
  sound.ctx = {
    currentTime: 10,
    createGain: gain,
    createBufferSource: () => ({
      connect: (node) => node,
      start() { starts++ },
      stop() { stops++ },
    }),
  }
  sound.out = gain()
  sound.fanfare = Promise.resolve({})
  const pending = sound.finish()
  sound.stopMusic()
  await pending
  assert.equal(starts, 0)
  await sound.finish()
  await sound.finish()
  assert.equal(starts, 1)
  for (const enabled of [true, false, true]) {
    sound.enabled = enabled
    sound.update({}, {}, false)
    assert.equal(sound.out.gain.value, 0)
    assert.equal(sound.song.volume.gain.value > 0, enabled)
  }
  sound.stopMusic()
  sound.stopMusic()
  assert.equal(stops, 1)
  await sound.finish()
  assert.equal(starts, 2)
})
