// Run node tools/ambience.mjs to rebuild the original, offline scenery loops.
// Each PCM region is 16 seconds. Render an extra second to crossfade the seam.
import { writeFileSync } from 'node:fs'
import { random } from '../src/track.js'

const rate = 16000, frames = 16 * rate, tau = Math.PI * 2
const rng = random(92843)
const { sin, cos, exp } = Math
const samples = new Float32Array(frames + rate)
const bank = Buffer.alloc(44 + 7 * frames * 2)
let cursor = 44
function save() {
  let peak = 0, power = 0
  for (let i = 0; i < frames; i++) {
    if (i < rate) {
      const t = (i * Math.PI) / (2 * rate)
      samples[i] = samples[i] * sin(t) + samples[i + frames] * cos(t)
    }
    peak = Math.max(peak, Math.abs(samples[i]))
    power += samples[i] ** 2
  }
  const scale = 32767 * Math.min(0.9 / peak, 0.13 / Math.sqrt(power / frames))
  for (let i = 0; i < frames; i++, cursor += 2) bank.writeInt16LE(Math.round(samples[i] * scale), cursor)
  samples.fill(0)
}

// Moving resonant bands for the air, surf, branches and distant traffic.
function noise(hz, q, gain) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  let a, b, c
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    if (i % 64 === 0) {
      const w = (tau * hz(t)) / rate, alpha = sin(w) / (2 * q)
      a = alpha / (1 + alpha)
      b = (2 * cos(w)) / (1 + alpha)
      c = (1 - alpha) / (1 + alpha)
    }
    const x = rng() * 2 - 1
    const y = a * (x - x2) + b * y1 - c * y2
    samples[i] += y * gain(t)
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
}
function note(start, duration, hz, level, decay = 0, attack = 0.015) {
  let phase = rng() * tau
  for (let j = 0; j < duration * rate; j++) {
    const t = j / rate, u = t / duration
    phase += (tau * (typeof hz === 'function' ? hz(t, u) : hz)) / rate
    const envelope = Math.min(1, t / attack, (1 - u) * 6) * exp(-decay * t)
    samples[Math.round(start * rate) + j] += sin(phase) * level * envelope
  }
}
function bell(start, hz, level) {
  for (const [ratio, amp, decay] of [[0.5, 0.42, 1], [1, 1, 0.85], [1.19, 0.47, 1.4], [2.01, 0.35, 2.2], [2.74, 0.18, 3.8]]) {
    note(start, 4.5, hz * ratio, level * amp, decay)
    note(start + 0.09, 4.5, hz * ratio + 1.6, level * amp * 0.29, decay)
  }
}
const gust = (t) => 0.56 + 0.21 * sin(t * 0.91) + 0.14 * sin(t * 2.23) + 0.06 * sin(t * 4.26)
function birds(start, pitch, count, level) {
  for (let i = 0; i < count; i++) {
    const length = 0.085 + rng() * 0.15, base = pitch * (0.87 + rng() * 0.22)
    const sweep = i % 3 ? 0.31 : -0.29
    const freq = (t, u) => base * (1 + sweep * u + 0.12 * sin(u * 3.7) + 0.019 * sin(141 * t))
    note(start, length, freq, level, 4, 0.028)
    note(start + 0.052, length, freq, level * 0.23, 5, 0.02)
    start += length + 0.038 + rng() * 0.12
  }
}

// Alpine Crest — ridge wind, distant bells and short mountain calls.
noise((t) => 240 + 440 * gust(t), 0.78, (t) => 0.31 * gust(t))
noise(() => 104, 0.58, () => 0.18)
for (const t of [1.2, 1.61, 4.15, 9.2, 10.1]) bell(t, 590 + rng() * 180, 0.032)
birds(6.6, 2450, 3, 0.041)
save()
// Neon Harbor — waves, a low ship horn and gulls.
noise(() => 238, 0.61, (t) => 0.27 + 0.11 * sin(t * 1.72))
noise(() => 1950, 0.75, (t) => 0.026 + 0.08 * Math.max(0, sin(t * 1.72 - 0.6)))
for (const f of [109, 145, 218, 290]) note(2.4, 2.8, (t) => f + 0.41 * sin(9 * t), 0.032, 0.22, 0.48)
for (const t of [7.6, 8.29, 11.87]) note(t, 0.55, (_, u) => 820 + 495 * sin(3.9 * u), 0.035, 1, 0.15)
save()
// Porto Sole — a bell tower and cicadas in the warm air.
noise(() => 290, 0.85, () => 0.158)
noise(() => 4650, 9, (t) => 0.075 * gust(t) * (1 + 0.64 * sin(t * 121)))
bell(1.7, 392, 0.083)
bell(4.2, 329, 0.067)
bell(10.36, 493, 0.043)
birds(7.5, 2830, 3, 0.031)
save()
// Ion District — power conduits and pitched flybys.
noise(() => 82, 0.84, () => 0.28)
for (const hz of [82, 123, 164.5, 246]) note(0, 17, hz, 0.013, 0, 0.5)
for (const t of [1.6, 7.3, 12.5]) {
  const pitch = 216 + rng() * 190
  for (const h of [1, 2, 3]) note(t, 2.8, (s) => h * pitch * (1 - 0.16 * Math.tanh(5 * s - 5)), 0.05 / h, 0.48, 1)
  noise((s) => 920 - 520 * Math.tanh(5 * (s - t - 1)), 2, (s) => 0.28 * exp(-3 * (s - t - 1) ** 2))
}
save()
// Frostwood Run — rustling branches and answering birds.
noise((t) => 720 + 920 * gust(t), 0.62, (t) => 0.14 * gust(t))
noise(() => 199, 0.54, (t) => 0.19 * gust(t))
for (const t of [1.26, 6.14, 11.76]) {
  birds(t, 2240, 4, 0.092)
  birds(t + 1.73, 3230, 3, 0.056)
}
save()
// Sugar Rush — airy glass chimes and pitched bubbles.
noise(() => 470, 0.57, (t) => 0.089 * gust(t))
for (let i = 0; i < 17; i++) {
  const t = 1.1 + rng() * 11.6, f = [523, 659, 784, 988, 1175, 1319][i % 6]
  note(t, 2.1, f, 0.032, 2.2)
  note(t, 0.81, f * 2.67, 0.01, 6)
  note(t + 0.34, 0.18, (_, u) => f * (0.42 + 0.62 * u * u), 0.038, 14)
}
save()
// Snow overlay — turbulent low gusts with a shifting high whistle.
noise((t) => 92 + 140 * gust(t), 0.55, (t) => 0.52 * gust(t))
noise((t) => 375 + 430 * gust(t), 12, (t) => 0.34 * gust(t) ** 2)
noise(() => 2250, 0.95, (t) => 0.085 * gust(t))
save()

bank.write('RIFF', 0)
bank.writeUInt32LE(bank.length - 8, 4)
bank.write('WAVEfmt ', 8)
bank.writeUInt32LE(16, 16)
bank.writeUInt16LE(1, 20)
bank.writeUInt16LE(1, 22)
bank.writeUInt32LE(rate, 24)
bank.writeUInt32LE(rate * 2, 28)
bank.writeUInt16LE(2, 32)
bank.writeUInt16LE(16, 34)
bank.write('data', 36)
bank.writeUInt32LE(bank.length - 44, 40)
writeFileSync(new URL('../public/assets/ambience.wav', import.meta.url), bank)
