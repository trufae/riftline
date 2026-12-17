import { clamp, damp } from './track.js'
import { idle } from './race.js'

// WebXR reserves axes 0/1 for the touchpad, even on Touch controllers.
const horizontal = (pad) => pad.axes[pad.axes.length >= 4 ? 2 : 0] || 0
const pressed = (pad, i) => !!pad?.buttons[i]?.pressed
const trigger = (pad) => clamp(((pad?.buttons[0]?.value || 0) - 0.035) / 0.965, 0, 1)

export class TouchDrive {
  constructor() {
    this.turn = 0
    this.previous = {}
    this.blocked = [false, false]
    this.handbrake = false
    this.rumble = 0
    this.landing = 0
  }
  read(dt, pads, speed, phase, rim = null) {
    const [left, right] = pads
    const driving = phase === 'race'
    const now = {
      x: pressed(left, 4),
      y: pressed(left, 5),
      a: pressed(right, 4),
      b: pressed(right, 5),
      down: pressed(left, 1),
      up: pressed(right, 1),
      lights: pressed(right, 3),
    }
    // The gamepad objects are live. Store the bits, never the objects.
    const edge = (key) => now[key] && !this.previous[key]
    this.action = ''
    if (edge('b')) this.action = 'menu'
    else if (edge('x')) this.action = 'center'
    else if (edge('y')) this.action = 'reset'
    else if (edge('a') && !driving) this.action = 'resume'
    else if (edge('lights') && driving) this.action = 'cycleLights'

    const cmd = idle()
    this.onRim = false
    // A held menu selection must never launch the car or lock the rear wheels.
    this.handbrake = driving && now.a && (this.handbrake || edge('a'))
    const values = pads.map((pad, i) => {
      const value = trigger(pad)
      if (!driving || !value) this.blocked[i] = value > 0
      return driving && this.blocked[i] ? 0 : value
    })
    if (left && right) {
      const x = clamp(horizontal(left), -1, 1)
      const travel = (Math.sign(x) * Math.max(0, Math.abs(x) - 0.1)) / 0.9
      // Fine adjustments near centre, full lock when manoeuvring.
      const lock = 1 / (1 + 0.021 * Math.abs(speed))
      const onRim = (this.onRim = rim !== null && !travel)
      const target = onRim ? rim : travel * (0.72 + 0.28 * travel ** 2) * lock
      this.turn = damp(this.turn, target, onRim ? 32 : target * this.turn > 0 ? 13 : 20, dt)
      cmd.steer = this.turn
      cmd.brake = cmd.pull = values[0]
      cmd.gas = cmd.brake > 0.03 ? 0 : values[1]
      cmd.hand = Number(this.handbrake)
      if (driving) cmd.shift = Number(edge('up')) - Number(edge('down'))
    } else {
      this.turn = 0
      cmd.stop = cmd.brake = 0.32
    }
    this.previous = now
    return cmd
  }
  feedback(g, car, dt, impact) {
    this.rumble -= dt
    const landed = car.landing > this.landing + 0.1
    this.landing = car.landing
    let strength = 0,
      duration = 35
    if (impact || landed) {
      strength = Math.max(impact, landed ? car.landing * 0.68 : 0)
      duration = 105
    } else if (this.rumble <= 0 && !car.airborne && car.skid > 0.22) {
      strength = car.skid * 0.32
    }
    if (!strength) return
    for (let i = 0; i < 2; i++) g.pulse(i, strength, duration)
    this.rumble = 0.12
  }
}
