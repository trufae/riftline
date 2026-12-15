import bands from './exhaust.json'
import { clamp } from './track.js'

// The source bank is indexed in 24 kHz samples. AudioContext decodes at the
// output device's rate, so use seconds for all loop and seek boundaries.
export async function exhaust(ctx, out) {
  const response = await fetch('./assets/exhaust.wav')
  if (!response.ok) throw Error('Exhaust unavailable')
  const bank = await ctx.decodeAudioData(await response.arrayBuffer())
  const lowpass = ctx.createBiquadFilter(),
    growl = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.Q.value = 0.4
  growl.type = 'peaking'
  growl.frequency.value = 185
  growl.gain.value = 5
  growl.Q.value = 0.76
  lowpass.connect(growl).connect(out)
  const loops = bands.map(([rpm, index, n]) => {
    const source = ctx.createBufferSource(),
      amp = ctx.createGain()
    amp.gain.value = 0
    source.buffer = bank
    source.loop = true
    source.loopStart = index / 24000
    source.loopEnd = (index + n) / 24000
    source.connect(amp).connect(lowpass)
    source.start(0, source.loopStart)
    return { rpm, rate: source.playbackRate, gain: amp.gain }
  })
  return (car, enabled) => {
    const t = ctx.currentTime,
      rpm = clamp(car.rpm, 830, 7840),
      load = car.cut > 0 ? 0.02 : car.gas
    let i = 0
    while (i < loops.length - 2 && rpm > loops[i + 1].rpm) i++
    const progress = clamp((rpm - loops[i].rpm) / (loops[i + 1].rpm - loops[i].rpm), 0, 1)
    const blend = progress * Math.PI * 0.5
    const level = enabled ? (car.cut > 0 ? 0.51 : 0.83 + load * 0.85) : 0
    for (const [j, l] of loops.entries()) {
      const gain = j === i ? Math.cos(blend) : j === i + 1 ? Math.sin(blend) : 0
      l.rate.setTargetAtTime(clamp(rpm / l.rpm, 0.66, 1.42), t, 0.022)
      l.gain.setTargetAtTime(gain * level, t, 0.023)
    }
    lowpass.frequency.setTargetAtTime(810 + rpm * 0.21 + load * 4670, t, 0.038)
  }
}
