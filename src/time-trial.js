import { clamp, mix, wrap } from './track.js'

// One sample every four metres bounds storage even if the driver stops or
// reverses. Each gate stores the first forward crossing. Distances are implicit.
const STRIDE = 5
function write(trace, car, time) {
  trace.push(
    Math.round(time * 1000),
    Math.round(car.road.offset * 100),
    Math.round(wrap(car.h - car.road.h) * 1000),
    Math.round(car.elevation * 100),
    Math.round(car.jumpPitch * 1000),
  )
}

export class TimeTrial {
  constructor(length) {
    this.gates = Math.ceil(length / 4)
    this.spacing = length / this.gates
    this.best = Infinity
    this.trace = null
    this.delta = null
    this.improved = false
  }
  load(trace) {
    if (!Array.isArray(trace) || trace.length !== (this.gates + 1) * STRIDE || trace[0] !== 0) return
    for (let i = 0; i < trace.length; i++) {
      if (!Number.isSafeInteger(trace[i])) return
      if (i % STRIDE === 0 && i && trace[i] <= trace[i - STRIDE]) return
    }
    this.trace = trace
    this.best = trace[this.gates * STRIDE] / 1000
  }
  begin(car) {
    this.lap = []
    write(this.lap, car, 0)
    this.delta = this.trace ? 0 : null
  }
  sample(car, distance, step, elapsed, dt) {
    const gate = this.lap.length / STRIDE
    const at = gate * this.spacing
    if (gate < this.gates && step > 0 && distance >= at) {
      write(this.lap, car, elapsed - dt * clamp((distance - at) / step, 0, 1))
    }
    if (!this.trace) return
    const pos = clamp(distance / this.spacing, 0, this.gates)
    const i = Math.min(this.gates - 1, Math.floor(pos))
    const reference = mix(this.trace[i * STRIDE], this.trace[(i + 1) * STRIDE], pos - i)
    this.delta = elapsed - reference / 1000
  }
  finish(car, elapsed) {
    if (this.lap.length !== this.gates * STRIDE || elapsed >= this.best) return
    write(this.lap, car, elapsed)
    this.trace = this.lap
    this.best = elapsed
    this.improved = true
  }
  ghostAt(elapsed) {
    if (!this.trace || elapsed < 0 || elapsed > this.best) return null
    const time = elapsed * 1000
    let lo = 0,
      hi = this.gates
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (this.trace[mid * STRIDE] <= time) lo = mid
      else hi = mid
    }
    const a = lo * STRIDE,
      b = hi * STRIDE
    const t = clamp((time - this.trace[a]) / (this.trace[b] - this.trace[a]), 0, 1)
    const read = (k) => mix(this.trace[a + k], this.trace[b + k], t)
    // Heading is stored relative to the road. Track.pose supplies the road
    // orientation, including banking and the full loop on stunt courses.
    return {
      s: (lo + t) * this.spacing,
      road: { offset: read(1) / 100, h: 0 },
      h: this.trace[a + 2] / 1000 + wrap((this.trace[b + 2] - this.trace[a + 2]) / 1000) * t,
      elevation: read(3) / 100,
      jumpPitch: read(4) / 1000,
    }
  }
}
