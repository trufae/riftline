import bands from './exhaust.json' with { type: 'json' }
import { clamp } from './track.js'
import { standalone } from './platform.js'

// Resonance and intake cutoff in Hz, exhaust delay in seconds. Keep the two
// turbo sixes distinct even on devices using only the synthesized fallback.
export const voices = {
  vector:    { resonance: 165, intake: 3200, pipe: 0.0048, turbo: 1 },
  bison:     { resonance: 138, intake: 3450, pipe: 0.0052, turbo: 0 },
  vela:      { resonance: 370, intake: 5300, pipe: 0.0031, turbo: 0 },
  neunelf:   { resonance: 270, intake: 5100, pipe: 0.0036, turbo: 0 },
  mustangGT: { resonance: 203, intake: 4600, pipe: 0.0044, turbo: 0 },
  maranello: { resonance: 315, intake: 4850, pipe: 0.0033, turbo: 0.72 },
  fastback:  { resonance: 112, intake: 2770, pipe: 0.0061, turbo: 0 },
}

function filters(ctx, out) {
  const lowpass = ctx.createBiquadFilter(),
    growl = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.Q.value = 0.4
  growl.type = 'peaking'
  growl.frequency.value = 185
  growl.gain.value = 3
  growl.Q.value = 0.76
  // Keep the dry attack centered. Two short, damped reflections give the
  // exhaust a little cabin width without pitch-shifting a second engine.
  lowpass.connect(growl).connect(out)
  for (const [seconds, pan] of [
    [0.0083, -0.79],
    [0.0147, 0.74],
  ]) {
    const delay = ctx.createDelay(0.04),
      shade = ctx.createBiquadFilter(),
      level = ctx.createGain(),
      side = ctx.createStereoPanner()
    delay.delayTime.value = seconds
    shade.frequency.value = 1780
    level.gain.value = 0.18
    side.pan.value = pan
    growl.connect(delay).connect(shade).connect(level).connect(side).connect(out)
  }
  return { lowpass, growl }
}

// The source bank is indexed in 24 kHz samples. AudioContext decodes at the
// output device's rate, so use seconds for all loop and seek boundaries.
export async function exhaust(ctx, out) {
  const response = await fetch('./assets/exhaust.wav')
  if (!response.ok) throw Error('Exhaust unavailable')
  const bank = await ctx.decodeAudioData(await response.arrayBuffer())
  const fx = standalone ? null : filters(ctx, out)
  function loop([rpm, index, n], start, initialRPM) {
    const source = ctx.createBufferSource(),
      amp = ctx.createGain()
    amp.gain.value = 0
    source.buffer = bank
    source.loop = true
    source.loopStart = index / 24000
    source.loopEnd = (index + n) / 24000
    source.connect(amp).connect(fx?.lowpass ?? out)
    source.playbackRate.value = initialRPM / rpm
    source.start(start, source.loopStart)
    return { rpm, source, gain: amp.gain }
  }
  let current,
    loops = [],
    priorLoad = 0,
    surge = 0,
    last = ctx.currentTime
  return (car, key) => {
    const t = ctx.currentTime,
      rpm = clamp(car.rpm, 830, 7840),
      load = car.cut > 0 ? 0.02 : car.gas
    if (current !== key) {
      for (const { source, gain } of loops) {
        gain.setTargetAtTime(0, t, 0.008)
        source.stop(t + 0.05)
      }
      current = key
      loops = bands[key].map((band) => loop(band, t + 0.012, rpm))
      priorLoad = surge = 0
    }
    let i = 0
    while (i < loops.length - 2 && rpm > loops[i + 1].rpm) i++
    const progress = clamp((rpm - loops[i].rpm) / (loops[i + 1].rpm - loops[i].rpm), 0, 1)
    const blend = progress * Math.PI * 0.5
    const high = clamp((rpm - 3300) / 2700, 0, 1)
    surge = Math.max(load - priorLoad, surge * Math.exp(-10 * (t - last)))
    priorLoad = load
    last = t
    const level = car.cut > 0 ? 0.47 : 0.72 + high * 0.12 + load * 0.83 + 0.25 * surge
    for (const [j, l] of loops.entries()) {
      const gain = j === i ? Math.cos(blend) : j === i + 1 ? Math.sin(blend) : 0
      l.source.playbackRate.setTargetAtTime(rpm / l.rpm, t, car.cut > 0 ? 0.032 : 0.018)
      l.gain.setTargetAtTime(gain * level, t, car.cut > 0 ? 0.009 : 0.029)
    }
    if (!fx) return
    const { intake, resonance } = voices[key]
    fx.lowpass.frequency.setTargetAtTime(720 + rpm * 0.15 + load * intake + surge * 820, t, 0.038)
    fx.growl.frequency.setTargetAtTime(resonance * (1 + high * 0.37), t, 0.06)
    fx.growl.gain.setTargetAtTime(2.4 + load * 1.4, t, 0.045)
  }
}
