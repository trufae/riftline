import { clamp, damp } from './track.js'

class Spring {
  x = 0
  v = 0
  step(target, rate, damping, limit, dt) {
    this.v += ((target - this.x) * rate ** 2 - 2 * damping * rate * this.v) * dt
    this.x += this.v * dt
    if (Math.abs(this.x) > limit) {
      this.x = Math.sign(this.x) * limit
      this.v *= -0.12
    }
  }
}

// A fixed-step sprung body. Share this pose between the cockpit, the
// external car and the contact patches, independent of headset frame rate.
export class Suspension {
  roll = new Spring()
  pitch = new Spring()
  heave = new Spring()
  droop = 0
  landing = 0
  front = 0
  rear = 0
  load = 1

  step(car, dt, roughness) {
    const { rate, damping, travel, lean } = car.suspension
    const { roll, pitch, heave } = this
    const { cgHeight } = car.model.dynamics
    const grounded = !car.airborne
    const compliance = grounded ? (lean * cgHeight) / 0.5 : 0
    const jolt = Math.max(0, car.landing - this.landing)
    this.landing = car.landing
    // A landing injects velocity once. The springs then compress and
    // rebound freely, including while the landing effects fade out.
    heave.v -= jolt * 2.45
    pitch.v -= jolt * 0.21
    this.droop = damp(this.droop, grounded ? 0 : travel, 17, dt)

    // Sample the same irregularities at both axles as they pass over them.
    const amplitude = grounded ? 0.012 * roughness * Math.min(1, Math.abs(car.speed) / 8) : 0
    this.front = amplitude && amplitude * bump(car.s + car.front)
    this.rear = amplitude && amplitude * bump(car.s - car.rear)
    const ground = (this.front + this.rear) / 2
    const slope = (this.front - this.rear) / car.wheelbase
    roll.step(car.ay * compliance, rate, damping, travel * 0.83, dt)
    pitch.step(car.ax * compliance * 0.6 + slope, rate, damping, travel * 0.47, dt)
    heave.step(ground, rate * 1.18, damping, travel, dt)

    // The rebound stroke unloads the tires. Keep the transient bounded
    // so hard landings never grant unlimited grip or reverse tire forces.
    const lift = (ground - heave.x) * (rate * 1.18) ** 2 - 2 * damping * rate * 1.18 * heave.v
    const skipping = Math.min(1, this.landing * 1.5) * 0.21 * (0.078 / travel)
    this.load = grounded ? clamp(1 + lift / 65 - skipping, 0.55, 1.14) : 1
  }

  wheelOffset(x, z, car) {
    if (!car.airborne) return z < 0 ? this.front : this.rear
    // Let the wheel touch down before the chassis finishes its flight.
    return Math.max(-car.elevation, this.heave.x + x * this.roll.x - z * this.pitch.x - this.droop)
  }
}

function bump(s) {
  return Math.sin(s * 1.07) * 0.61 + Math.sin(s * 2.83 + 1.3) * 0.39
}
