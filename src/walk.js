import { Euler, Group, Vector3 } from 'three'
import { clamp, damp, mod } from './track.js'
import { rampProfile } from './stunts.js'

// Stay seated for ordinary leaning, including reaching down to the height bar.
// Use a smaller box to re-enter so the view cannot flicker at the doorway.
export function outsideSeat({ x, y, z }, returning = false) {
  const scale = returning ? 0.72 : 1
  return y > 0.32 * scale || x < -0.57 * scale || x > 1.12 * scale || Math.abs(z) > 0.77 * scale
}

// Physics uses an unfolded centreline. Walking uses the actual rendered XZ
// coordinates so a loop overhead cannot pull the viewer up or rotate the horizon.
export function groundAt(track, x, z) {
  let nearest = Infinity,
    distance = 0
  const { frames, nodes, count, step, loop } = track
  for (let i = 0; i < count; i++) {
    if (loop && i * step > loop.start && (i + 1) * step < loop.end) continue
    const j = (i + 1) % count
    const a = frames ? frames[i].origin : nodes[i]
    const b = frames ? frames[j].origin : nodes[j]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const squared = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
    if (squared < nearest) {
      nearest = squared
      distance = (i + t) * step
    }
  }
  const s = mod(distance, track.length)
  const p = track.surface(s)
  const bank = track.at(s).bank
  const cross = p.q
    ? new Vector3(1, 0, 0).applyQuaternion(p.q)
    : new Vector3(Math.cos(p.h), bank, Math.sin(p.h))
  const offset = (x - p.x) * cross.x + (z - p.z) * cross.z
  const verge = Math.max(0, Math.abs(offset) - track.width)
  let y = p.y + cross.y * offset - verge * 0.04
  for (const ramp of track.ramps) {
    if (!verge && s >= ramp.base && s <= ramp.lip) y += rampProfile(ramp, s).height
  }
  return { s, y, distance: Math.sqrt(nearest) }
}

const up = new Vector3(0, 1, 0)
const heading = new Euler()
const yaw = (q) => heading.setFromQuaternion(q, 'YXZ').y
const local = new Vector3()
function sticks(sources) {
  let x = 0,
    z = 0,
    turn = 0
  for (const { handedness, gamepad, hand } of sources) {
    if (hand || gamepad?.connected === false || !gamepad?.axes) continue
    const axes = gamepad.axes
    const i = axes.length >= 4 ? 2 : 0
    if (handedness === 'left') {
      x = axes[i] || 0
      z = axes[i + 1] || 0
    } else if (handedness === 'right') turn = axes[i] || 0
  }
  return { x, z, turn }
}

function insideCar(p, { root, chassis }) {
  if (!root.visible || root.position.distanceToSquared(p) > 16) return false
  root.worldToLocal(local.copy(p))
  return (
    Math.abs(local.x) < chassis.halfWidth + 0.2 &&
    Math.abs(local.z) < chassis.halfLength + 0.2 &&
    Math.abs(local.y) < 1.8
  )
}

export class CircuitWalk {
  root = new Group()
  position = new Vector3()
  head = new Vector3()
  move = new Vector3()
  active = false
  garageArmed = true

  // Give the player room to reach across the panel without dismissing it.
  // After returning with B, a held stick has to spring back before re-entry.
  garageIntent(sources, head) {
    const { x, z, turn } = sticks(sources)
    const push = Math.hypot(x, z)
    if (push < 0.17 && Math.abs(turn) < 0.32) this.garageArmed = true
    if (this.garageArmed && (push > 0.32 || Math.abs(turn) > 0.68)) return 'stick'
    if (Math.hypot(head.x, head.z) > 0.8) return 'step'
    return ''
  }

  start(track, seat, pose, physical) {
    this.active = true
    this.physical = physical
    this.turned = false
    this.pinch = this.time = 0
    this.ground = null
    this.track = track
    this.head.copy(pose.position).sub(seat.position)
    seat.getWorldPosition(this.root.position)
    seat.getWorldQuaternion(this.root.quaternion)
    this.root.rotation.set(0, yaw(this.root.quaternion), 0)
    this.position.copy(this.head).applyQuaternion(this.root.quaternion).add(this.root.position)
  }
  beginGarage(track, seat, pose, parked, intent) {
    this.start(track, seat, pose, intent === 'step')
    this.garage = true
    this.garageArmed = false
    // Stepping away or pushing a stick continues from the exact panel pose.
    // The Walk button also turns the viewer to face the chosen car.
    if (intent === 'button') {
      this.root.rotation.y =
        Math.atan2(this.position.x - parked.x, this.position.z - parked.z) - yaw(pose.quaternion)
      this.place()
    }
    const ground = groundAt(track, this.position.x, this.position.z)
    this.s = ground.s
    this.eyeHeight = this.root.position.y - ground.y
  }
  begin(track, car, seat, pose, physical) {
    this.start(track, seat, pose, physical)
    this.garage = false
    this.s = mod(car.s, track.length)
    if (!physical) {
      // Start on the less crowded side of the car, looking back at its nose.
      const surface = track.surface(this.s)
      const direction = surface.q ? yaw(surface.q) : -surface.h
      const side = car.road.offset < -track.width + 3.8 ? 1 : -1
      const origin = track.surface(this.s, car.road.offset)
      this.position
        .set(side * 3.4, 0, -3.2)
        .applyAxisAngle(up, direction)
        .add(origin)
      this.position.y = groundAt(track, this.position.x, this.position.z).y + 1.62
      this.root.rotation.y =
        Math.atan2(this.position.x - origin.x, this.position.z - origin.z) - yaw(pose.quaternion)
      this.place()
    }
    this.eyeHeight = this.root.position.y - groundAt(track, this.position.x, this.position.z).y
  }
  // Turn around the tracked eyes, even when the user has physically stepped
  // away from the calibrated seat. Never write into WebXR's head transform.
  place() {
    this.root.position.copy(this.head).applyQuaternion(this.root.quaternion).negate().add(this.position)
  }
  update(dt, sources, pose, lift, vehicles) {
    this.time += dt
    this.head.copy(pose.position)
    this.head.y -= lift
    this.position.copy(this.head).applyQuaternion(this.root.quaternion).add(this.root.position)
    const { x, z, turn } = sticks(sources)
    const length = Math.hypot(x, z)
    if (Math.abs(turn) < 0.32) this.turned = false
    if (!this.turned && Math.abs(turn) > 0.68) {
      this.root.rotation.y -= (Math.sign(turn) * Math.PI) / 6
      this.turned = true
      this.physical = false
    }
    if (length > 0.17) {
      this.physical = false
      const speed = 2.45 * clamp((length - 0.17) / 0.83, 0, 1)
      this.move
        .set(x, 0, z)
        .applyAxisAngle(up, this.root.rotation.y + yaw(pose.quaternion))
        .multiplyScalar((speed * dt) / length)
      const next = this.move.add(this.position)
      const ground = groundAt(this.track, next.x, next.z)
      // Clip virtual travel at the outer scenery edge and parked bodywork.
      // Physical tracking always stays one-to-one, including when leaning in.
      if (
        ground.distance < this.track.width + 32 &&
        !vehicles.some((v) => insideCar(next, v) && !insideCar(this.position, v))
      ) {
        this.position.copy(next)
        this.s = ground.s
        this.ground = ground.y
      }
    }
    if (this.ground != null) {
      this.position.y = damp(this.position.y, this.ground + this.eyeHeight + this.head.y, 10, dt)
    }
    this.place()
    return (
      this.physical &&
      (this.garage ? Math.hypot(this.head.x, this.head.z) < 0.48 : !outsideSeat(this.head, true))
    )
  }
}
