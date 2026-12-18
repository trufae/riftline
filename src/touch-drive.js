import { clamp, damp } from './track.js'
import { idle } from './race.js'

// WebXR reserves axes 0/1 for the touchpad, even on Touch controllers.
function horizontal(pad) {
  const x = clamp(pad.axes[pad.axes.length >= 4 ? 2 : 0] || 0, -1, 1)
  return (Math.sign(x) * Math.max(0, Math.abs(x) - 0.1)) / 0.9
}

// Filter each stick independently so a resting thumb cannot bias the other.
// Either stick can make a normal turn. At speed, reserve the outer part of
// the wheel for pushing both together. The tire model limits road-wheel lock.
function stickSteer(left, right, speed) {
  const sum = horizontal(left) + horizontal(right)
  const travel = Math.min(1, Math.abs(sum))
  const extra = Math.max(0, Math.abs(sum) - 1)
  const reserve = 0.08 * Math.min(1, Math.abs(speed) / 20)
  return Math.sign(sum) * (travel * (0.84 + 0.16 * travel ** 2) * (1 - reserve) + extra * reserve)
}
const pressed = (pad, i) => !!pad?.buttons[i]?.pressed
export const trigger = (buttons) => clamp(((buttons?.[0]?.value || 0) - 0.035) / 0.965, 0, 1)

export class TouchDrive {
  constructor() {
    this.turn = 0
    this.previous = {}
    this.blocked = [false, false]
    this.handbrake = false
    this.rumble = 0
    this.landing = 0
  }
  read(dt, pads, speed, phase, rim = null, samples = []) {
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
      const value = trigger(pad?.buttons)
      if (!driving || samples[i]?.mirrorTrigger || !value) this.blocked[i] = value > 0
      return driving && this.blocked[i] ? 0 : value
    })
    if (left && right) {
      const stick = stickSteer(left, right, speed)
      // Blend into a tracked turn instead of dropping the rim on first movement.
      const target = stick + (rim ?? 0) * (1 - Math.abs(stick))
      const onRim = rim !== null && !stick
      this.turn = damp(this.turn, target, onRim ? 32 : target * this.turn > 0 ? 19 : 26, dt)
      this.onRim = onRim && Math.abs(this.turn - rim) < 0.01
      cmd.steer = this.turn
      cmd.brake = cmd.pull = values[0]
      cmd.gas = cmd.brake > 0.03 ? 0 : values[1]
      cmd.hand = Number(this.handbrake)
      // Remember the physical grip edges even when the mirror owns a press.
      if (driving)
        cmd.shift = Number(edge('up') && !samples[1]?.mirror) - Number(edge('down') && !samples[0]?.mirror)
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
