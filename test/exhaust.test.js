import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { voices } from '../src/exhaust.js'
import bands from '../src/exhaust.json' with { type: 'json' }
import { fleet } from '../src/fleet.js'

test('each car has its own audible RPM range in the offline engine bank', () => {
  const wav = readFileSync(new URL('../public/assets/exhaust.wav', import.meta.url))
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt32LE(24), 24000)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt16LE(34), 16)
  const ranges = []
  for (const { chassis: { body }, engine } of fleet) {
    const loops = bands[body]
    assert.equal(voices[body].turbo > 0, engine.includes('turbo'))
    assert.ok(loops[0][0] <= 1100 && loops.at(-1)[0] >= 6000, body)
    let previous = 0
    for (const [rpm, index, length] of loops) {
      assert.ok(rpm > previous && length > 4800, body)
      previous = rpm
      let energy = 0
      for (let i = index; i < index + length; i++) energy += (wav.readInt16LE(44 + 2 * i) / 32768) ** 2
      assert.ok(Math.sqrt(energy / length) > 0.1, body)
      ranges.push([index, length])
    }
  }
  let end = 0
  for (const [index, length] of ranges.sort((a, b) => a[0] - b[0])) {
    assert.equal(index, end)
    end += length
  }
  assert.equal(44 + 2 * end, wav.length)
})
