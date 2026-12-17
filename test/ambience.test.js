import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { courses } from '../src/track.js'

test('each circuit and the snow layer have distinct audible 16-second loops', () => {
  const bank = readFileSync(new URL('../public/assets/ambience.wav', import.meta.url))
  const names = [...courses.map((course) => course.name), 'snow gusts']
  assert.equal(bank.toString('ascii', 8, 12), 'WAVE')
  assert.equal(bank.readUInt16LE(20), 1) // PCM
  assert.equal(bank.readUInt16LE(22), 1) // mono
  assert.equal(bank.readUInt16LE(34), 16)
  const bytes = 16 * bank.readUInt32LE(24) * 2
  assert.equal(bank.length, 44 + bytes * names.length)
  const loops = names.map((_, i) => bank.subarray(44 + bytes * i, 44 + bytes * (i + 1)))
  for (const [i, loop] of loops.entries()) {
    assert.ok(!loops.slice(0, i).some((other) => loop.equals(other)), names[i])
    let power = 0
    for (let k = 0; k < bytes; k += 2) power += (loop.readInt16LE(k) / 32768) ** 2
    assert.ok(Math.sqrt(power / (bytes / 2)) > 0.01, names[i])
  }
})
