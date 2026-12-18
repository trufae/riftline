// Original finish fanfare. Render offline so the same arrangement plays
// on the standalone headset, where the oscillator graph isn't available.
import { writeFileSync } from 'node:fs'
import { random } from '../src/track.js'
import { wave } from './wave.mjs'

const rate = 24000, beat = 60 / 156
const rng = random(4210)
const { sin, exp, PI } = Math
const tau = PI * 2
const music = new Float32Array(Math.round(31 * beat * rate))
const drums = new Float32Array(music.length)

function note(at, beats, midi, level, voice = 'horn') {
  const hz = 440 * 2 ** ((midi - 69) / 12)
  const start = Math.round(at * beat * rate)
  const length = beats * beat
  const bass = voice === 'bass', bell = voice === 'bell'
  const release = bass ? 0.035 : bell ? 0.38 : 0.12
  for (let i = 0; i < (length + release) * rate; i++) {
    const t = i / rate
    const env = Math.min(1, t / (bass ? 0.004 : 0.012), 1 + (length - t) / release)
    const p = tau * hz * t
    let sample
    if (bass) {
      sample = (sin(p) + 0.47 * sin(2 * p) + 0.24 * sin(3 * p)) * exp(-2 * t)
    } else if (bell) {
      sample = (sin(p) + 0.42 * sin(2.01 * p) + 0.22 * sin(3.98 * p)) * exp(-7 * t)
    } else {
      // Detuned brass, with a quick pitch scoop and a brighter attack.
      const q = p + 0.65 * exp(-48 * t) + 0.11 * sin(32 * t)
      const edge = 0.47 + 0.53 * exp(-7 * t)
      sample = sin(q) + 0.55 * sin(q * 1.004) + edge *
        (0.79 * sin(2 * q) + 0.62 * sin(3 * q) + 0.41 * sin(4.01 * q) + 0.24 * sin(5 * q))
    }
    music[start + i] += level * env * sample
  }
}

// A two-beat pickup under the flag, then D, G, B minor, A, G, A and D.
for (const [at, duration, key] of [
  [0, .35, 62], [.5, .35, 66], [1, .35, 69], [1.5, .35, 73],
  [2, 1.35, 74], [3.5, .35, 69], [4, .4, 74], [4.5, 1.25, 78],
  [6, .9, 79], [7, .4, 78], [7.5, .4, 76], [8, 1.35, 74], [9.5, .35, 71],
  [10, 1.35, 78], [11.5, .35, 74], [12, .4, 78], [12.5, 1.25, 81],
  [14, .9, 81], [15, .4, 79], [15.5, .4, 78], [16, 1.75, 76],
  [18, .65, 74], [19, .65, 79], [20, .4, 78], [20.5, .4, 76], [21, .85, 74],
  [22, .65, 76], [23, .65, 81], [24, .4, 78], [24.5, .4, 79], [25, .75, 81],
  [26, 2.85, 86],
]) {
  note(at, duration, key, .17)
  note(at, duration, key - 12, .081)
}
const chords = [[38, 66, 69, 74], [31, 62, 67, 71], [35, 62, 66, 71], [33, 61, 64, 69]]
for (const [bar, id] of [0, 1, 2, 3, 1, 3, 0].entries()) {
  const at = 2 + bar * 4
  const [root, ...keys] = chords[id]
  const last = bar === 6
  for (const key of keys) {
    note(at, last ? 2.9 : 1.22, key, .066)
    if (!last) note(at + 1.5, 2.12, key, .049)
  }
  for (let i = 0; i < 8; i++) {
    if (!last) note(at + i / 2, .4, root + (i % 4 === 3 ? 12 : 0), .33, 'bass')
    note(at + i / (last ? 4 : 2), .55, keys[i % 3] + (last ? 12 + 12 * Math.floor(i / 3) : 12), .074, 'bell')
  }
  if (last) note(at, 2.45, root, .41, 'bass')
}

function hit(at, type, level) {
  const start = Math.round(at * beat * rate)
  const decay = { kick: 12, snare: 16, hat: 42, crash: 3.8 }[type]
  let previous = 0
  for (let i = 0; i < Math.min(drums.length - start, rate * 7 / decay); i++) {
    const t = i / rate, noise = rng() * 2 - 1
    let sound = noise - previous
    previous = noise
    if (type === 'kick') sound = sin(tau * (52 * t + 2.9 * (1 - exp(-51 * t))))
    if (type === 'snare') sound = .72 * noise + .52 * sin(tau * 192 * t) * exp(-12 * t)
    drums[start + i] += level * sound * exp(-decay * t)
  }
}
for (let i = 0; i < 8; i++) hit(i / 4, 'snare', .13 + .055 * i)
for (let i = 0; i < 24; i++) {
  const at = i + 2
  hit(at, 'kick', .72)
  if (i % 2) hit(at, 'snare', .5)
  hit(at + .5, 'hat', .19)
  if (i % 8 === 0) hit(at, 'crash', .25)
}
for (let i = 0; i < 6; i++) hit(24.5 + i / 4, 'snare', .25 + i * .06)
hit(26, 'kick', 1)
hit(26, 'crash', .43)

// A short room reflection and a dotted eighth echo behind the melody.
const wav = wave(rate, music.length)
for (let i = 0; i < music.length; i++) {
  music[i] += .15 * (music[i - 1193] || 0) + .21 * (music[i - Math.round(.75 * beat * rate)] || 0)
  const tail = Math.min(1, (music.length - 1 - i) / (rate * .48))
  wav.writeInt16LE(Math.round(30600 * Math.tanh(music[i] + drums[i]) * tail), 44 + i * 2)
}
writeFileSync(new URL('../public/assets/victory.wav', import.meta.url), wav)
