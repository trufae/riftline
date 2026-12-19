import * as T from 'three'
import { exhaust, voices } from './exhaust.js'
import { standalone } from './platform.js'
import { group, rod, box, plane, V, bake } from './mesh.js'
import { clamp, random } from './track.js'

const rainfall = { 'Light Rain': 0.28, Rain: 0.62, 'Heavy Rain': 1 }

export function climate(mode, time, trackId = 0, period = 'Day') {
  const cycle = time * 0.048
  const night = period === 'Night'
  const ice = Number(mode === 'Ice')
  const winter = mode === 'Dynamic' && (trackId === 0 || trackId === 4)
  const snow =
    mode === 'Snow'
      ? 1
      : winter
        ? clamp((trackId === 4 ? 0.72 : 0.15) - 0.65 * Math.cos(cycle + (trackId === 4 ? 2 : 0)), 0, 1)
        : 0
  const rain = mode === 'Dynamic' && !winter
    ? clamp(0.24 - 0.98 * Math.cos(cycle), 0, 1)
    : rainfall[mode] ?? 0
  const wet =
    snow > 0
      ? snow * 0.6
      : winter
        ? 0
        : mode === 'Dynamic'
          ? clamp(0.61 - 0.79 * Math.cos(cycle - 0.39), 0, 1)
          : rain
  const mist =
    mode === 'Fog' ? 0.89 : mode === 'Dynamic' ? clamp(0.09 + 0.62 * Math.sin(cycle - 0.36), 0, 1) : 0
  // Cloud banks can arrive before precipitation without changing the grip.
  const clouds = mode === 'Cloudy' ? 1
    : mode === 'Dynamic' ? clamp(0.76 - 0.37 * Math.cos(cycle + 0.54), 0, 1)
    : Math.max(0.15, rain, snow, mist)
  return {
    clouds,
    ice,
    wet,
    rain,
    mist,
    snow,
    period,
    night,
    label: ice ? 'Ice' : snow > 0.12 ? 'Snow'
      : rain > 0.8 ? 'Heavy Rain' : rain > 0.43 ? 'Rain' : rain > 0.08 ? 'Light Rain'
      : mist > 0.37 ? 'Fog' : wet > 0.33 ? 'Wet' : clouds > 0.77 ? 'Cloudy' : 'Dry',
  }
}

export function windshield(eye, air = eye) {
  const rng = random(247)
  const pivots = []
  for (const x of [-0.35, 0.394]) {
    const pivot = group(eye, x, -0.189, -0.99)
    pivot.rotation.x = 0.64
    const blade = group(pivot)
    rod(blade, 0x15161a, V(), V(0.283, 0.093, 0), 0.006)
    box(blade, 0x0b0c0f, 0.435, 0.103, 0, 0.444, 0.018, 0.012)
    box(blade, 0x3f454a, 0.435, 0.115, 0, 0.418, 0.004, 0.01)
    bake(blade)
    pivots.push(blade)
  }
  const wetGlass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, rain: { value: 0 }, sweep: { value: 0 } },
    vertexShader: `varying vec2 vUv;
    void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;
    uniform float time,rain,sweep;
    float hash(vec2 p){return fract(sin(dot(p,vec2(123.4,323.3)))*4578.231);}
    void main(){
      vec2 pos=vUv*vec2(80.,29.);
      vec2 cell=floor(pos);
      float seed=hash(cell);
      vec2 d=fract(pos)-.27-.44*vec2(hash(cell+4.),seed);
      d.y+=.13*sin(time*2.+seed*110.);
      float size=.045+.132*seed;
      float r=length(d*vec2(1.,.79))/size;
      vec2 p=vUv*vec2(1.82,.64);
      p.x=mod(p.x-.21,.744);
      float a=atan(p.y,p.x);
      float clean=length(p)<.684 && length(p)>.212 ? smoothstep(.01,.55,abs(a-sweep)) : 1.;
      float density=smoothstep(0.,.16,rain-.84*fract(seed*17.27));
      float drop=(1.-smoothstep(.76,1.,r))*smoothstep(.23,.77,fract(seed*8.+time*.27))*density*clean;
      float light=smoothstep(.04,.12,d.y+d.x*.52);
      gl_FragColor=vec4(mix(vec3(.11,.18,.24),vec3(.95,.98,1.),light),drop*.39);
    }`,
  })
  const pane = plane(eye, wetGlass, 0.35, 0.059, -0.766, 1.82, 0.64)
  pane.rotation.x = 0.68
  const n = 470,
    lines = new Float32Array(n * 6)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(lines, 3))
  const streaks = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ color: 0xcad8ed, transparent: true, opacity: 0.29, depthWrite: false }),
  )
  streaks.frustumCulled = false
  air.add(streaks)
  const particles = Array.from({ length: n }, () => [rng() * 22 - 11, rng() * 8, rng() * 19 + 1.6])
  let phase = 0
  return (dt, time, rain, speed, particlesEnabled) => {
    pane.visible = rain > 0.018
    streaks.visible = pane.visible && particlesEnabled
    if (rain > 0.018) phase += dt * (2.45 + rain * 4.7)
    else phase = 0
    const sweep = phase ? (0.5 - 0.5 * Math.cos(phase)) * 1.07 : 0
    for (const blade of pivots) blade.rotation.z = sweep - 0.184
    if (!pane.visible) return
    wetGlass.uniforms.time.value = time
    wetGlass.uniforms.rain.value = rain
    wetGlass.uniforms.sweep.value = sweep
    if (!streaks.visible) return
    const count = Math.floor(n * rain)
    geo.setDrawRange(0, 2 * count)
    for (let i = 0; i < count; i++) {
      const p = particles[i],
        k = i * 6
      p[0] += dt * 0.65
      p[1] -= dt * 14
      p[2] -= dt * speed
      if (p[1] < 0 || p[2] < 1.4 || p[2] > 21) {
        p[0] = rng() * 22 - 11
        p[1] = 7 + rng()
        p[2] = rng() * 19 + 1.65
      }
      lines[k] = p[0]
      lines[k + 1] = p[1] - 1
      lines[k + 2] = -p[2]
      lines[k + 3] = p[0] + 0.012
      lines[k + 4] = p[1] - 1.228
      lines[k + 5] = -p[2] + speed * 0.015
    }
    geo.attributes.position.needsUpdate = true
  }
}

async function sample(ctx, name) {
  const response = await fetch('./assets/' + name + '.wav')
  if (!response.ok) throw Error(name + ' audio unavailable')
  return ctx.decodeAudioData(await response.arrayBuffer())
}

// Six circuit loops and a separate layer of gusts, rendered by tools/ambience.mjs.
// Use the sampled path on both platforms so the headset needs no synth graph.
async function ambience(ctx) {
  const bank = await sample(ctx, 'ambience')
  function loop(index) {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = bank
    source.loop = true
    source.loopStart = index * 16
    source.loopEnd = source.loopStart + 16
    gain.gain.value = 0
    source.connect(gain).connect(ctx.destination)
    source.start(ctx.currentTime, source.loopStart)
    return { source, gain: gain.gain }
  }
  const wind = loop(6)
  let local, circuit
  return (id, weather, speed, enabled) => {
    const t = ctx.currentTime
    if (id !== circuit) {
      if (local) {
        local.gain.setTargetAtTime(0, t, 0.12)
        local.source.stop(t + 0.7)
      }
      local = loop(id)
      circuit = id
    }
    const level = enabled ? 0.19 - 0.075 * clamp(Math.abs(speed) / 55, 0, 1) : 0
    const quiet = 1 - 0.37 * weather.snow - 0.48 * weather.rain
    local.gain.setTargetAtTime(level * quiet, t, enabled ? 0.24 : 0.04)
    wind.gain.setTargetAtTime(level * weather.snow * 1.15, t, enabled ? 0.55 : 0.04)
  }
}

// Engine firing harmonics, intake, slip, rain and impact transients. No streamed audio.
export class Sound {
  _enabled = true
  get enabled() {
    return this._enabled
  }
  set enabled(value) {
    this._enabled = value
    // The garage can play before the engine or even a race exists.
    const song = this.song
    song?.volume?.gain.setTargetAtTime(value ? song.level : 0, this.ctx.currentTime, 0.04)
  }
  constructor() {
    // Where autoplay is blocked, the first gesture resumes this context.
    if (!standalone && typeof AudioContext !== 'undefined') {
      try {
        this.ctx = new AudioContext()
        if (this.ctx.state === 'running') this.listen()
      } catch {
        // Some browsers require creation itself to happen inside the gesture.
      }
    }
  }
  listen() {
    const ctx = (this.ctx ??= new AudioContext())
    if (ctx.state === 'suspended') ctx.resume()
    if (this.listening) return
    this.listening = true
    ambience(ctx)
      .then((mix) => {
        this.ambience = mix
      })
      .catch((error) => console.warn('Circuit audio unavailable', error))
  }
  start() {
    this.listen()
    if (this.out) return
    const ctx = this.ctx
    const out = (this.out = ctx.createGain())
    out.gain.value = 0
    this.fanfare = sample(ctx, 'victory').catch((error) => console.warn('Finish music unavailable', error))
    exhaust(ctx, out)
      .then((play) => {
        this.samples = play
      })
      .catch((error) => console.warn('Engine samples unavailable', error))
    // IWER Native supports sampled audio and gain, but not the synth/effects graph.
    if (standalone) {
      out.connect(ctx.destination)
      return
    }
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -12
    compressor.knee.value = 9
    compressor.ratio.value = 5
    compressor.attack.value = 0.004
    compressor.release.value = 0.14
    out.connect(compressor).connect(ctx.destination)
    this.pipeGain = ctx.createGain()
    this.pipeGain.connect(out)
    ctx.audioWorklet
      ?.addModule('./engine.js')
      .then(() => {
        this.engine = new AudioWorkletNode(ctx, 'powertrain', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        })
        const exhaust = ctx.createBiquadFilter()
        exhaust.type = 'peaking'
        exhaust.frequency.value = 146
        exhaust.gain.value = 5
        this.engine.connect(exhaust).connect(this.pipeGain)
      })
      .catch(() => {})
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.voice = (type, hz, filter, Q = 1) => {
      const source = type ? ctx.createOscillator() : ctx.createBufferSource(),
        gain = ctx.createGain(),
        f = ctx.createBiquadFilter()
      if (type) {
        source.type = type
        source.frequency.value = hz
      } else {
        source.buffer = noise
        source.loop = true
      }
      f.type = filter
      f.frequency.value = hz
      f.Q.value = Q
      gain.gain.value = 0
      source.connect(f)
      f.connect(gain)
      gain.connect(out)
      source.start()
      return { gain: gain.gain, freq: source.frequency, filter: f.frequency }
    }
    this.motor = this.voice('sawtooth', 90, 'lowpass')
    this.bass = this.voice('triangle', 65, 'lowpass')
    this.rivals = this.voice('sawtooth', 90, 'lowpass')
    this.air = this.voice(null, 520, 'lowpass', 0.45)
    this.road = this.voice(null, 115, 'bandpass', 0.74)
    this.rain = this.voice(null, 3150, 'highpass')
    this.slip = this.voice(null, 1280, 'bandpass', 13)
    this.turbo = this.voice(null, 850, 'bandpass', 2.4)
    this.spool = 0
    this.reverse = this.voice('triangle', 300, 'lowpass')
    this.hit = this.voice(null, 90, 'lowpass', 2)
    this.last = 0
    this.count = 0
    this.shift = 0
  }
  garage(active) {
    if (!active) {
      if (this.song?.loop) this.stopMusic()
      return
    }
    if (!this.listening || !this.enabled || this.song) return
    this.theme ??= sample(this.ctx, 'garage').catch((error) => console.warn('Garage music unavailable', error))
    return this.playMusic(this.theme, 0.22, true)
  }
  finish() {
    return this.playMusic(this.fanfare, 0.4, false)
  }
  async playMusic(track, level, loop) {
    if (!track || this.song) return
    const song = (this.song = { level, loop })
    const buffer = await track
    // A quick retry or return to the garage can beat a slow decode.
    if (!buffer || this.song !== song) return
    const ctx = this.ctx
    song.source = ctx.createBufferSource()
    song.volume = ctx.createGain()
    song.volume.gain.value = 0
    song.volume.gain.setTargetAtTime(this.enabled ? level : 0, ctx.currentTime, loop ? 0.16 : 0.01)
    song.source.buffer = buffer
    song.source.loop = loop
    song.source.connect(song.volume).connect(ctx.destination)
    song.source.start()
  }
  stopMusic() {
    const song = this.song
    this.song = null
    if (!song?.source) return
    const t = this.ctx.currentTime
    song.volume.gain.setTargetAtTime(0, t, 0.055)
    song.source.stop(t + 0.35)
  }
  update(race, weather, active) {
    if (!this.out) return
    const ctx = this.ctx,
      t = ctx.currentTime,
      car = race.player
    const set = (v, x, k = 0.046) => v.setTargetAtTime(x, t, k)
    set(this.out.gain, this.enabled && active ? 0.47 : 0)
    if (!active) return
    const key = this.v8 ? 'bison' : car.model.chassis.body
    this.samples?.(car, key)
    if (standalone) return
    const voice = voices[key]
    const speed = clamp(Math.abs(car.speed) / 76, 0, 1)
    const underLoad = car.gas * (car.cut > 0 ? 0.15 : 1)
    // Turbo pressure builds under load and vents on a lift or shift. Track
    // boost pads still have their own whoosh on naturally aspirated cars.
    const demand = voice.turbo * underLoad * clamp((car.rpm - 1800) / 3200, 0, 1)
    const vent = Math.max(0, this.spool - demand)
    const elapsed = t - (this.lastTime ?? t)
    this.spool += (demand - this.spool) * (1 - Math.exp(-elapsed * (vent ? 9 : 5)))
    this.lastTime = t
    set(this.turbo.filter, 920 + car.boost * 530 + 1550 * this.spool, 0.072)
    set(this.turbo.gain, car.boost * 0.092 + this.spool * 0.05 + vent * 0.24, 0.023)
    set(this.reverse.freq, 125 + Math.abs(car.speed) * 55)
    set(this.reverse.filter, 1480)
    set(this.reverse.gain, car.reverse ? Math.min(0.067, Math.abs(car.speed) * 0.007) : 0)
    const cylinders = this.v8 ? 8 : car.model.cylinders
    const recorded = !!this.samples
    set(this.pipeGain.gain, recorded ? 0.25 - 0.12 * clamp((car.rpm - 3000) / 3300, 0, 1) : 1)
    this.engine?.port.postMessage({
      rpm: car.rpm,
      gas: car.gas,
      cut: car.cut > 0,
      cylinders,
      pipe: voice.pipe,
      boost: car.boost,
    })
    const pulse = (car.rpm * cylinders) / 120
    set(this.motor.freq, pulse)
    set(this.motor.filter, pulse * (2.1 + underLoad * voice.intake / 1000))
    set(this.motor.gain, recorded ? 0 : this.engine ? 0.014 + 0.021 * underLoad : 0.12 + 0.14 * underLoad)
    set(this.bass.freq, pulse * 0.5)
    set(this.bass.filter, pulse * 1.6)
    set(this.bass.gain, recorded ? 0.055 * clamp((4100 - car.rpm) / 2100, 0, 1) : 0.08 + underLoad * 0.09)
    const nearest = race.cars.slice(1).sort((a, b) => Math.abs(a.s - car.s) - Math.abs(b.s - car.s))[0]
    if (nearest) set(this.rivals.freq, (nearest.rpm * nearest.model.cylinders) / 120)
    set(this.rivals.filter, 500)
    set(this.rivals.gain, nearest ? 0.04 / (1 + Math.abs(nearest.s - car.s) * 0.25) : 0)
    set(this.air.filter, 380 + speed * 1050)
    set(this.air.gain, speed ** 1.65 * 0.29 + car.boost * 0.052)
    set(this.road.filter, 86 + speed * 93 + car.dirt * 217)
    set(this.road.gain, car.airborne ? 0 : speed * (0.28 + weather.wet * 0.11 + car.dirt * 0.19))
    set(this.rain.gain, weather.rain * 0.038)
    set(this.slip.gain, car.skid * 0.62)
    set(this.slip.filter, 1170 + car.skid * 640)
    if (car.hit > this.last + 0.06 || car.cut > this.shift + 0.04) {
      this.hit.gain.cancelScheduledValues(t)
      this.hit.gain.setValueAtTime(car.hit * 3 + 0.31, t)
      set(this.hit.gain, 0, 0.083)
    }
    this.last = car.hit
    this.shift = car.cut
    const count = Math.ceil(-race.time)
    if (count !== this.count && count >= 0) {
      const o = ctx.createOscillator(),
        v = ctx.createGain()
      o.frequency.value = count === 0 ? 960 : 520
      v.gain.value = 0.18
      o.connect(v)
      v.connect(this.out)
      o.start()
      v.gain.setTargetAtTime(0, t + (count === 0 ? 0.34 : 0.123), 0.027)
      o.stop(t + 0.54)
    }
    this.count = count
  }
}
