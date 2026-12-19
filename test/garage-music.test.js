import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Sound } from '../src/weather.js'

test('the garage music loops on a bar boundary without clipping or a hard splice', () => {
  const wav = readFileSync(new URL('../public/assets/garage.wav', import.meta.url))
  const rate = wav.readUInt32LE(24)
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt16LE(34), 16)
  const bar = rate * 4 * 60 / 150
  assert.equal(wav.length, 44 + 32 * bar * 2)
  assert.ok(Math.abs(wav.readInt16LE(44) - wav.readInt16LE(wav.length - 2)) < 1024)
  for (let i = 0; i < 32; i++) {
    let power = 0, peak = 0
    for (let j = 0; j < bar; j++) {
      const sample = wav.readInt16LE(44 + (i * bar + j) * 2) / 32768
      power += sample * sample
      peak = Math.max(peak, Math.abs(sample))
    }
    assert.ok(Math.sqrt(power / bar) > 0.1 && peak < 0.98)
  }
})

test('garage audio follows mute before the first race and never overlaps the fanfare', async () => {
  const sound = new Sound()
  const sources = []
  sound.ctx = {
    currentTime: 10,
    createGain: () => ({
      gain: { setTargetAtTime(value, time, fade) { this.value = value; this.fade = fade } },
      connect() {},
    }),
    createBufferSource: () => ({
      connect: (node) => node,
      start() { sources.push(this) },
      stop(time) { this.stopAt = time },
    }),
  }
  sound.theme = Promise.resolve({})
  sound.fanfare = Promise.resolve({})
  await sound.garage(true)
  assert.equal(sources.length, 0)
  sound.listening = true
  const pending = sound.garage(true)
  sound.garage(false)
  await pending
  assert.equal(sources.length, 0)
  await sound.garage(true)
  await sound.garage(true)
  assert.equal(sources.length, 1)
  assert.ok(sources[0].loop)
  const gain = sound.song.volume.gain
  assert.ok(gain.value > 0 && gain.fade > 0)
  sound.enabled = false
  assert.equal(gain.value, 0)
  sound.enabled = true
  assert.ok(gain.value > 0)
  sound.garage(false)
  assert.equal(gain.value, 0)
  assert.ok(sources[0].stopAt > sound.ctx.currentTime)
  await sound.finish()
  sound.garage(false)
  assert.ok(!sources[1].loop && !sources[1].stopAt)
  sound.stopMusic()
  await sound.garage(true)
  assert.ok(sources[2].loop)
})
