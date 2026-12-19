// Original garage theme. Render a complete 32-bar loop so the headset and
// browser only need one sampled voice. Every release wraps into the pickup.
import { writeFileSync } from 'node:fs'
import { random } from '../src/track.js'
import { wave } from './wave.mjs'

const rate = 24000, beat = rate * 60 / 150, length = beat * 128
const { sin, exp, PI, tanh } = Math
const tau = PI * 2, noise = random(9584)
const drums = new Float32Array(length), bass = new Float32Array(length)
const keys = new Float32Array(length), lead = new Float32Array(length)

function note(bus, at, duration, key, level) {
  const hz = 440 * 2 ** ((key - 69) / 12)
  const sustain = duration * beat
  const pad = bus === keys && duration > 1
  const attack = rate * (pad ? .065 : bus === lead ? .012 : .003)
  const release = rate * (pad ? .28 : bus === lead ? .1 : .034)
  const start = Math.round(at * beat)
  for (let i = 0; i < sustain + release; i++) {
    const t = i / rate, p = tau * t * hz
    const envelope = Math.min(1, i / attack, 1 + (sustain - i) / release)
    let sound
    if (bus === bass) {
      // Sub, growling octave and a short pick attack.
      const pick = exp(-17 * t)
      sound = .62 * sin(p) + .55 * tanh(1.7 * sin(p * 2) + .7 * sin(p * 3) + pick * sin(p * 6))
    } else if (bus === lead) {
      const q = p + .28 * sin(tau * 5.4 * t) * (1 - exp(-5 * t)) + exp(-43 * t)
      const edge = .48 + .52 * exp(-12 * t)
      sound = tanh(.8 * sin(q) + .55 * sin(q * 1.005) + .42 * sin(q * .996)
        + edge * (.49 * sin(2 * q) + .36 * sin(3 * q) + .23 * sin(4.01 * q) + .15 * sin(5 * q)))
    } else if (pad) {
      sound = sin(p) + .62 * sin(p * 1.007) + .45 * sin(p * 1.993) + .21 * sin(p * 3)
    } else {
      sound = sin(p + 1.7 * exp(-21 * t) * sin(2 * p)) * exp(-13 * t)
    }
    bus[(start + i) % length] += level * envelope * sound
  }
}

function hit(at, type, level) {
  const decay = { kick: 12, snare: 17, hat: 67, open: 19, crash: 3.8 }[type]
  const start = Math.round(at * beat)
  let prev = 0, smooth = 0
  for (let i = 0; i < 8 * rate / decay; i++) {
    const t = i / rate, n = noise() * 2 - 1
    smooth += .52 * (n - smooth)
    let sound = n - prev
    prev = n
    if (type === 'kick') {
      sound = tanh(1.6 * sin(tau * (50 * t + 3.2 * (1 - exp(-52 * t))))) + .31 * n * exp(-340 * t)
    } else if (type === 'snare') {
      const snap = t < .037 ? .55 + .45 * sin(tau * 82 * t) : .74
      sound = .66 * sin(tau * (185 * t + .5 * (1 - exp(-55 * t)))) * exp(-10 * t) + 2.1 * smooth * snap
    }
    drums[(start + i) % length] += level * sound * exp(-decay * t) * Math.min(1, i / 12)
  }
}

// F# minor, D, A, E. The middle eight opens up into half time, then the
// hook returns with an octave double and a rising bass turnaround.
const chords = [
  [30, 57, 61, 64, 68], [26, 54, 57, 61, 64],
  [33, 57, 61, 64, 71], [28, 56, 59, 64, 66],
]
const hook = [
  [[0, .66, 73], [.75, .2, 73], [1, .4, 76], [1.5, 1.19, 78], [3, .4, 76], [3.5, .4, 73]],
  [[0, 1.36, 74], [1.5, .38, 73], [2, .4, 69], [2.75, .64, 66], [3.5, .4, 69]],
  [[0, .68, 73], [.75, .2, 73], [1, .4, 76], [1.5, 1.28, 81], [3, .44, 80], [3.5, .38, 76]],
  [[0, 1.16, 71], [1.5, .42, 73], [2, .9, 76], [3, .43, 71], [3.5, .39, 68]],
]
const answer = [
  [[0, 1.35, 78], [1.5, .35, 76], [2, .45, 73], [2.5, .36, 69], [3, .85, 73]],
  [[0, .38, 74], [.5, .38, 73], [1, .34, 69], [1.5, 1.6, 66], [3.25, .6, 69]],
  [[0, .86, 76], [1, .36, 73], [1.5, .4, 76], [2.25, .64, 81], [3, .86, 85]],
  [[0, .42, 83], [.5, .4, 81], [1, .35, 80], [1.5, 1.34, 76], [3, .86, 71]],
]
for (let bar = 0; bar < 32; bar++) {
  const at = bar * 4, pos = bar % 8, bridge = bar >= 16 && bar < 24
  const id = bridge ? [1, 3, 0, 2, 1, 1, 3, 3][pos] : pos % 4
  const [root, ...notes] = chords[id]
  const fill = pos === 7
  if (pos === 0) hit(at, 'crash', .16)
  for (let i = 0; i < 4; i++) {
    if (!bridge || i === 0 || (i === 3 && pos < 6)) hit(at + i, 'kick', .85)
    if (bridge ? i === 2 : i % 2) hit(at + i, 'snare', .54)
    hit(at + i, 'hat', .065)
    hit(at + i + .5, bridge ? 'hat' : 'open', .12)
    if (!bridge && i % 2) hit(at + i + .76, 'hat', .074)
  }
  if (fill) {
    for (let j = 0; j < 8; j++) hit(at + 2 + j / 4, 'snare', .08 + .044 * j)
  } else if (pos % 2) hit(at + 3.75, 'kick', .57)
  for (const n of notes) note(keys, at, 3.79, n, bridge ? .078 : .051)
  if (bridge) {
    note(bass, at, 3.45, root, .39)
    note(lead, at + .5, 2.4, notes[pos % 3] + 12, .17)
  } else {
    for (let i = 0; i < 8; i++) {
      const octave = i === 3 || i === 6 || (fill && i === 7)
      note(bass, at + i / 2, .425, root + (octave ? 12 : 0), i % 2 ? .44 : .36)
    }
    const phrase = bar >= 8 && bar < 16 ? answer : hook
    for (const [offset, duration, pitch] of phrase[id]) {
      const key = pos === 7 && offset >= 2 ? pitch + 2 : pitch
      note(lead, at + offset, duration, key, .26)
      if (bar >= 24 || pos >= 4) note(lead, at + offset, duration, key - 12, .115)
    }
  }
  for (let i = 0; i < 16; i++) {
    const n = notes[[0, 1, 2, 1, 3, 2, 1, 2][i % 8]]
    note(keys, at + i / 4, .21, n + 12, bridge || bar >= 8 ? .12 : .061)
  }
}

// Dotted eighths and short room reflections wrap across the loop point.
const wav = wave(rate, length)
for (let i = 0; i < length; i++) {
  const echo = (delay) => lead[(length + i - delay) % length]
  const melody = lead[i] + .23 * echo(beat * .75) + .1 * echo(beat * 1.5) + .14 * echo(1157)
  const pump = 1 - .63 * exp(-19 * (i % beat) / rate)
  const mix = drums[i] + pump * (bass[i] + keys[i]) + melody
  wav.writeInt16LE(Math.round(30800 * tanh(mix * 1.22)), 44 + i * 2)
}
writeFileSync(new URL('../public/assets/garage.wav', import.meta.url), wav)
