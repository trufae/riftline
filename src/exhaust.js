import bands from './exhaust.json'
import { clamp } from './track.js'
import { standalone } from './platform.js'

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
  const start = ctx.currentTime + 0.012
  const loops = bands.map(([rpm, index, n]) => {
    const source = ctx.createBufferSource(),
      amp = ctx.createGain()
    amp.gain.value = 0
    source.buffer = bank
    source.loop = true
    source.loopStart = index / 24000
    source.loopEnd = (index + n) / 24000
    source.connect(amp).connect(fx?.lowpass ?? out)
    source.playbackRate.value = 950 / rpm
    source.start(start, source.loopStart)
    return { rpm, rate: source.playbackRate, gain: amp.gain }
  })
  let priorLoad = 0,
    surge = 0,
    last = ctx.currentTime
  return (car, enabled) => {
    const t = ctx.currentTime,
      rpm = clamp(car.rpm, 830, 7840),
      load = car.cut > 0 ? 0.02 : car.gas
    let i = 0
    while (i < loops.length - 2 && rpm > loops[i + 1].rpm) i++
    const progress = clamp((rpm - loops[i].rpm) / (loops[i + 1].rpm - loops[i].rpm), 0, 1)
    const blend = progress * Math.PI * 0.5
    const high = clamp((rpm - 3300) / 2700, 0, 1)
    surge = Math.max(load - priorLoad, surge * Math.exp(-10 * (t - last)))
    priorLoad = load
    last = t
    const level = enabled ? (car.cut > 0 ? 0.48 : 0.78 + load * 0.91 + 0.23 * surge) : 0
    for (const [j, l] of loops.entries()) {
      const gain = j === i ? Math.cos(blend) : j === i + 1 ? Math.sin(blend) : 0
      l.rate.setTargetAtTime(rpm / l.rpm, t, car.cut > 0 ? 0.032 : 0.018)
      l.gain.setTargetAtTime(gain * level, t, car.cut > 0 ? 0.009 : 0.029)
    }
    if (!fx) return
    fx.lowpass.frequency.setTargetAtTime(830 + rpm * 0.12 + load * (3850 - high * 1120) + surge * 820, t, 0.038)
    fx.growl.frequency.setTargetAtTime(155 + high * 66, t, 0.06)
    fx.growl.gain.setTargetAtTime(3.2 + load * 1.6, t, 0.045)
  }
}
