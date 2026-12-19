import { fleet } from './fleet.js'
import { tires, tireGrip, treadLoss, suspensions } from './setup.js'
import { Suspension } from './suspension.js'
import { TimeTrial } from './time-trial.js'
import { resetStunts, stuntStep } from './stunts.js'
import { clamp, damp, mod, wrap, strike, shoulder, dirtAt } from './track.js'

export const LAPS = 2
export const STEP = 1 / 120
const FINISH_COAST = 40 // Metres, short of the first turbo pad at 47 m.
const G = 9.81
// The pilot inverts the same progressive rack that the tires receive.
const rackCenter = 0.305,
  rackOuter = 0.625 - rackCenter
const rackRatio = (model, speed) => model.rack / (1 + 0.00035 * speed * speed)
const rackTravel = (steer) => steer * (rackCenter + rackOuter * steer * steer)
const maxRadius = Math.max(...fleet.map(({ chassis }) => Math.hypot(chassis.halfWidth, chassis.halfLength)))
const rpmAt = (speed, gear, model) =>
  (Math.abs(speed * model.ratios[gear]) * model.final * 30) / (Math.PI * model.chassis.radius)
export const idle = () => ({ steer: 0, gas: 0, brake: 0, hand: 0, shift: 0, pull: 0, stop: 0, stick: 0 })
const cross = (x, z, a, b) => x * b - z * a

// Excess body roll costs contact area at the loaded outside wheels.
const rollGrip = (angle) => 1 - 0.12 * Math.min(1, (angle / 0.08) ** 2)

// Estimate the steady-state lean for the braking guide and the driving
// assists. They have to plan the bend before the suspension has loaded up.
function cornerGrip(c, wet, snow, ice) {
  const traction = tireGrip(c.tires, wet, snow, ice) / tires[0].dry
  const lean = 12 * traction * c.model.dynamics.cgHeight / 0.5 * c.suspension.lean
  return traction * rollGrip(lean)
}

function surfaceGrip(c, dirt, snow, ice, gravelLoss) {
  const gravel = dirt * (1 - snow) * (1 - ice)
  return (1 - gravelLoss * gravel) * (1 + c.suspension.rough * (gravel + 0.42 * snow))
}

export class Car {
  constructor(track, id, model) {
    this.model = model
    this.tires = tires[0]
    this.suspension = suspensions[1]
    const { chassis, dynamics } = model
    this.wheelbase = chassis.axles[1] - chassis.axles[0]
    this.rear = this.wheelbase * dynamics.frontWeight
    this.front = this.wheelbase - this.rear
    this.mass = dynamics.mass
    // Approximate yaw inertia from the wheelbase and body width.
    this.inertia = (this.mass * (this.wheelbase ** 2 + chassis.halfWidth ** 2)) / 5
    this.trackWidth = track.width
    this.id = id
    this.lane = (id % 2 ? 1 : -1) * 1.95
    this.place(track, -34 + id * 6, this.lane)
    this.best = Infinity
    this.lap = 0
    this.split = 0
    this.finished = 0
    this.damage = 0
    this.damageRate = 1
    this.dents = []
    this.hit = 0
    this.impactSide = this.impactX = this.impactZ = 0
    this.autoDelay = 0
  }
  place(track, s, offset) {
    resetStunts(this)
    this.ride = new Suspension()
    const p = track.at(s, offset)
    this.s = s
    this.dirt = dirtAt(track, s)
    this.x = p.x
    this.z = p.z
    this.h = p.h
    this.road = track.project(this.x, this.z, s)
    this.vx = this.vz = this.speed = this.yaw = this.ax = this.ay = this.skid = this.steer = 0
    this.tireAx = 0
    this.steerAngle = this.turnDemand = this.draft = 0
    this.drift = this.driftSide = this.frontSlip = this.rearSlip = 0
    this.frontSpin = this.rearSpin = 0
    this.gear = 1
    this.reverseHold = this.autoDelay = 0
    this.rpm = 950
    this.cut = 0
    this.brake = 0
    this.hand = 0
    this.gas = 0
  }
  get reverse() {
    return this.gear === 0
  }
  get stopped() {
    return Math.hypot(this.vx, this.vz) < 0.28 && !this.airborne && !this.loopPitch
  }
  selectDirection(reverse) {
    if (!this.stopped || this.reverse === reverse) return
    this.gear = reverse ? 0 : 1
    this.gas = this.boost = this.reverseHold = this.autoDelay = 0
    this.cut = 0.115
  }
  direction(dt, c, automatic) {
    // Only an intentional rim, selector or keyboard pull can become reverse.
    // A brake pedal, grip trigger or tracking-loss stop always remains a brake.
    const stick = c.stick || 0
    const lever = automatic || this.reverse || this.stopped ? Math.max(0, -stick) : 0
    const pull = Math.max(c.pull || 0, lever)
    const stop = Math.max(c.stop || 0, c.brake > pull ? c.brake : 0)
    const push = pull > 0.03 ? 0 : Math.max(0, c.gas - (c.pedalGas || 0))
    if (!this.reverse) {
      const deliberate = pull > 0.58 && stop < 0.03 && c.hand < 0.1 && this.stopped
      this.reverseHold = deliberate ? this.reverseHold + dt : 0
      if (this.reverseHold >= 0.4 || (c.shift < 0 && this.gear === 1)) this.selectDirection(true)
    } else if (push > 0.12 || stick > 0.61 || c.shift > 0) {
      this.selectDirection(false)
    }
    if (this.reverse) {
      const brake = Math.max(stop, push, stick)
      const gas = brake > 0.03 ? 0 : Math.max(pull, c.pedalGas || 0)
      return { gas, brake }
    }
    return { gas: c.gas, brake: Math.max(c.brake, pull) }
  }
  shift(dir) {
    const next = this.gear + Math.sign(dir)
    if (
      this.cut > 0 ||
      !dir ||
      this.reverse ||
      next < 1 ||
      next >= this.model.ratios.length ||
      rpmAt(this.speed, next, this.model) > 7750
    )
      return false
    this.gear = next
    this.cut = 0.06
    this.autoDelay = 2
    return true
  }
  drive(dt, c, wet, automatic, snow = 0, ice = 0) {
    const sin = Math.sin(this.h),
      cos = Math.cos(this.h)
    let u = this.vx * sin - this.vz * cos,
      v = this.vx * cos + this.vz * sin
    this.cut = Math.max(this.cut - dt, 0)
    this.autoDelay -= dt
    this.hit = Math.max(0, this.hit - dt * 1.6)
    const pedals = this.id === 0 ? this.direction(dt, c, automatic) : c
    if (c.shift) this.shift(c.shift)
    else if (!this.reverse && automatic && this.autoDelay <= 0) {
      if (this.shift(this.rpm > 6810 ? 1 : this.rpm < 3380 ? -1 : 0)) this.autoDelay = 0.35
    }
    const gas = (this.gas = damp(this.gas, pedals.gas * (1 - pedals.brake), 36, dt))
    this.brake = damp(this.brake, pedals.brake, 22, dt)
    this.hand = damp(this.hand, c.hand, 26, dt)
    this.steer = damp(this.steer, c.steer, 44, dt)
    const speed = Math.abs(u)
    const slipR = Math.atan2(v - this.yaw * this.rear, Math.max(3, speed))
    const contact = !this.airborne && !this.loopPitch
    // A handbrake flick starts the slide. Rear slip and power sustain it after release.
    const canDrift = contact && !this.reverse && u > 6
    if (canDrift && this.hand > 0.3 && Math.abs(this.steer) > 0.1 && this.drift < 0.15)
      this.driftSide = Math.sign(this.steer)
    const sliding = clamp((-this.driftSide * slipR - 0.04) / 0.14, 0, 1)
    const hold = Math.max(this.hand, gas * sliding) * clamp((u - 6) / 6, 0, 1)
    this.drift = canDrift && this.driftSide ? damp(this.drift, hold, hold > this.drift ? 12 : 4, dt) : 0
    if (!canDrift || (this.drift < 0.01 && this.hand < 0.1)) this.driftSide = 0
    // Give countersteer extra lock without making normal high-speed inputs twitchy.
    const counter = clamp(-this.steer * this.driftSide, 0, 1)
    const rack = rackRatio(this.model, u) * rackTravel(this.steer)
    const { mass, frontWeight, cgHeight, frontDrive, downforce, drag } = this.model.dynamics
    const rpm = rpmAt(u, this.gear, this.model)
    this.rpm = damp(this.rpm, Math.max(950 + gas * 1250, rpm) * (this.cut > 0 ? 0.89 : 1), 18, dt)
    const torque = this.model.torque - 165 * ((this.rpm - 4500) / 3700) ** 2
    const reverseLimit = this.reverse ? 0.21 * clamp((12 + u) / 3, 0, 1) : 1
    const thrust =
      (this.cut > 0 || rpm > 7580
        ? 0
        : (torque * gas * this.model.ratios[this.gear] * this.model.final * 0.9) /
          this.model.chassis.radius) *
      (1 - 0.24 * this.damage) *
      reverseLimit
    const slope = this.loopPitch ? Math.sin(this.loopPitch) : this.road.grade
    const along = Math.cos(this.h - this.road.h),
      across = Math.sin(this.h - this.road.h)
    const grade = G * (slope * along + this.road.bank * across)
    const gravity = G * (slope * across - this.road.bank * along)
    const rain = Math.max(0, wet - 0.6 * snow)
    const roughness = this.dirt * (1 - snow) * (1 - ice) + 0.42 * snow
    this.ride.step(this, dt, roughness)
    const mu =
      this.model.grip *
      tireGrip(this.tires, wet, snow, ice) *
      rollGrip(this.ride.roll.x) *
      surfaceGrip(this, this.dirt, snow, ice, 0.18) *
      (Math.abs(this.road.offset) > this.trackWidth - 0.5 ? 0.72 : 1)
    // At speed, winding on more lock can just scrub the fronts. Keep small
    // corrections direct, then roll off the rack near the usable slip angle.
    const lock = 0.062 + (1.55 * this.wheelbase * mu * G) / Math.max(1, u * u)
    const turn = rack / (1 + (rack / lock) ** 4) ** 0.25
    const delta = (this.steerAngle = turn + (rack - turn - this.driftSide * counter * 0.29) * this.drift)
    const weight = (mass * G + downforce * u * u) * this.ride.load
    const frontLoad = clamp(
      weight * frontWeight - (mass * cgHeight * this.tireAx) / this.wheelbase,
      0.14 * weight,
      0.86 * weight,
    )
    const rearLoad = weight - frontLoad
    // Uneven loading across an axle costs grip as the inside tire unloads.
    const transfer = (mass * cgHeight * this.ay) / weight
    const [frontHub, rearHub] = this.model.chassis.hubs
    const frontGrip = mu * frontLoad * (1 - 0.065 * Math.min(1, (transfer / frontHub) ** 2))
    const rearGrip = mu * rearLoad * (1 - 0.075 * Math.min(1, (transfer / rearHub) ** 2))
    const sign = clamp(u * 3, -1, 1)
    const slipF = Math.atan2(v + this.yaw * this.front, Math.max(3, speed)) - delta * clamp(u / 3, -1, 1)
    // Brake distribution follows axle load. As slip builds, ease longitudinal
    // demand to leave grip for steering, especially on wet corner exits.
    const curvature = Math.tan(delta) / (this.wheelbase + 0.00092 * u * u)
    this.turnDemand = (Math.abs(curvature) * u * u) / (mu * G)
    const cornering = Math.min(1, this.turnDemand)
    const reserve = (0.17 + rain * 0.1) * (1 - this.hand) * cornering
    // At the apex, keep enough of each tire's friction circle for the requested
    // turn. Feed torque back in as the wheel unwinds. Let handbrake slides spin.
    const lateral = (0.94 + 0.035 * snow) * cornering * (1 - this.drift) * (1 - this.hand)
    const driveLimit = Math.sqrt(1 - lateral * lateral)
    // Use more of the tire's grip under straight-line power. Return the
    // steering reserve as soon as the driver starts turning or sliding.
    const pull = gas * (1 - cornering) ** 2 * (1 - this.hand) * (1 - this.drift)
    const braking = this.brake * mass * 17 * sign
    const bias = clamp(frontLoad / weight + 0.035, 0.5, 0.84)
    const fxF = clamp(
      frontDrive * thrust - bias * braking,
      -frontGrip * (0.95 - reserve),
      frontGrip * Math.min(0.94 + 0.045 * pull - reserve, driveLimit),
    )
    const rearLimit = rearGrip * (0.91 - reserve + 0.09 * this.hand)
    const fxR = clamp(
      (1 - frontDrive) * thrust * (1 - this.hand) - (1 - bias) * braking - this.hand * rearGrip * sign,
      -rearLimit,
      Math.min(rearLimit + rearGrip * 0.075 * pull, rearGrip * driveLimit),
    )
    // Friction circles couple longitudinal traction and cornering at each contact axle.
    const fyF = -Math.tanh(13.5 * slipF) * Math.sqrt(Math.max(0, frontGrip ** 2 - fxF * fxF))
    const fyR =
      -Math.tanh(14.5 * slipR) *
      Math.sqrt(Math.max(0, rearGrip ** 2 - fxR * fxR)) *
      (1 - 0.83 * this.hand) *
      (1 - 0.12 * this.drift * gas)
    const sideF = fyF * Math.cos(delta) + fxF * Math.sin(delta)
    const aero = drag * u * Math.abs(u) * (1 - 0.38 * this.draft)
    const rollingLoss = 0.013 + this.dirt * 0.019 + treadLoss(this.tires, speed, wet, snow, ice)
    const resistance = sign * (mass * G * rollingLoss + (1 - gas) * this.rpm * 0.065)
    // Turbo jets and the magnetic loop rails work independently of tire traction.
    // Taper the jet over the last 16 m/s so it settles smoothly at peak speed.
    const jet =
      this.boost > 0 && !this.reverse
        ? 46 * clamp((120 - u) / 16, 0, 1) * clamp(1 - this.brake * 5, 0, 1) * (1 - this.hand)
        : 0
    // An air brake sheds the extra speed from a pad, including during flight.
    const airBrake = this.turboBrake ? Math.max(0, u - 46) * 1.65 * this.brake : 0
    const rail = this.loopPitch ? Math.max(0, (30 - u) * 4) : 0
    const driveForce = fxF * Math.cos(delta) - fyF * Math.sin(delta) + fxR - resistance
    // The turbo and air brake act through the body. Only forces at the
    // contact patches pitch weight onto the other axle before a jump.
    this.tireAx = damp(this.tireAx, this.airborne ? 0 : driveForce / mass, 9, dt)
    const ax = (this.airborne ? 0 : jet + rail + driveForce / mass - grade) - aero / mass - airBrake
    const ay = this.airborne ? 0 : (sideF + fyR) / mass + gravity - 0.018 * v * Math.abs(v)
    this.ax = damp(this.ax, ax, 9, dt)
    this.ay = damp(this.ay, ay, 10, dt)
    if (this.airborne) this.yaw *= 0.975
    else this.yaw += ((this.front * sideF - this.rear * fyR) / this.inertia - 0.62 * this.yaw) * dt
    const desired = clamp(
      u * curvature,
      (-mu * G) / Math.max(3, Math.abs(u)),
      (mu * G) / Math.max(3, Math.abs(u)),
    )
    const assist = this.airborne ? 0 : clamp((Math.abs(u) - 5) / 10, 0, 1) * (1 - this.hand)
    const correction = (desired - this.yaw) * (7.6 + 4 * rain) + slipR * (4 + 3 * rain)
    this.yaw += clamp(correction, -3.4, 3.4) * dt * assist
    // Match yaw to the velocity vector's turn rate during a drift. Easing off
    // or steering against the turn reduces the target sideslip progressively.
    if (this.drift > 0) {
      const beta = Math.atan2(v, u)
      const trajectory = (u * ay - v * ax) / (u * u + v * v)
      const angle = clamp(0.13 + 0.35 * gas + 0.18 * this.hand + 0.32 * this.steer * this.driftSide, 0, 0.59)
      const target = trajectory + 3.8 * (beta + this.driftSide * angle)
      this.yaw = damp(this.yaw, target, 11 * this.drift, dt)
    }
    this.yaw = clamp(this.yaw, -3.3, 3.3)
    // Tire scrub and excess drive torque feed the same sound, haptics and wheel smoke.
    const rolling = clamp(speed / 6, 0, 1)
    const spin = (1 - this.hand) * Math.max(this.drift, clamp(1 - speed / 17, 0, 1))
    const excess = (drive, grip) => clamp(((drive * Math.abs(thrust)) / grip - 1) * 0.57, 0, 1) * spin
    this.frontSpin = contact ? damp(this.frontSpin, excess(frontDrive, frontGrip), 12, dt) : 0
    this.rearSpin = contact ? damp(this.rearSpin, excess(1 - frontDrive, rearGrip), 12, dt) : 0
    const scrub = (angle) => clamp((Math.abs(angle) - 0.09) * 4.2, 0, 1) * rolling
    const front = Math.max(scrub(slipF), this.frontSpin)
    const rear = Math.max(scrub(slipR), this.rearSpin, this.hand * rolling)
    this.frontSlip = contact ? damp(this.frontSlip, front, 15, dt) : 0
    this.rearSlip = contact ? damp(this.rearSlip, rear, 15, dt) : 0
    this.skid = Math.max(this.frontSlip, this.rearSlip)
    u += ax * dt
    v += ay * dt
    if (Math.abs(u) < 0.15 && gas < 0.03 && (this.brake > 0.1 || this.hand > 0.1 || Math.abs(grade) < 0.12))
      u = 0
    if (Math.abs(u) < 0.2 && Math.abs(v) < 0.2) {
      v = 0
      this.yaw *= 0.85
    }
    this.speed = u
    this.vx = u * sin + v * cos
    this.vz = -u * cos + v * sin
    this.h = wrap(this.h + this.yaw * dt)
    this.x += this.vx * dt
    this.z += this.vz * dt
  }
  // Contact in body metres, +X right and -Z forward. Keep a few persistent
  // sites per panel. Another blow to the same spot deepens the existing dent.
  impact(dv, x, z = 0) {
    if (dv < 1) return
    const { halfWidth, halfLength } = this.model.chassis
    this.impactX = clamp(x, -halfWidth, halfWidth)
    this.impactZ = clamp(z, -halfLength, halfLength)
    this.impactSide = Math.sign(x)
    this.hit = Math.max(this.hit, Math.min(1, dv * 0.075))
    // Bumpers absorb the first 4 m/s of velocity change. Scale with the
    // remaining impact energy, softening to linear for high-speed crashes.
    const excess = dv - 4
    if (excess <= 0) return
    const severity = excess * Math.min(1, excess / 24) * this.damageRate
    this.damage = Math.min(1, this.damage + severity * 0.004)
    const across = this.impactX / halfWidth, along = this.impactZ / halfLength
    const mark = (panel, at) => {
      const prev = this.dents.find((d) => d.panel === panel && Math.abs(d.at - at) < 0.42)
      const old = prev?.depth ?? 0
      const depth = Math.min(1, old + (1 - old) * severity * 0.016)
      if (depth === old) return
      const dent = { panel, at: prev?.at ?? at, depth }
      this.dents = prev ? this.dents.map((d) => d === prev ? dent : d) : [...this.dents, dent]
    }
    // A clipped corner folds the end of the car and scrapes its flank.
    if (Math.abs(along) >= Math.abs(across) * 0.78) mark(z > 0 ? 'rear' : 'front', across)
    if (Math.abs(across) >= Math.abs(along) * 0.78) mark(x > 0 ? 'right' : 'left', along)
  }
}

function axes(c) {
  const x = Math.cos(c.h),
    z = Math.sin(c.h)
  return [
    [x, z, c.model.chassis.halfWidth],
    [z, -x, c.model.chassis.halfLength],
  ]
}
function radius(b, nx, nz) {
  return Math.abs(b[0][0] * nx + b[0][1] * nz) * b[0][2] + Math.abs(b[1][0] * nx + b[1][1] * nz) * b[1][2]
}
function support(c, base, nx, nz) {
  let x = c.x,
    z = c.z
  for (const [a, b, l] of base) {
    const s = clamp((a * nx + b * nz) * 20, -1, 1) * l
    x += s * a
    z += s * b
  }
  return [x, z]
}

// Impulse at the contact patch. A missing second body is an immovable barrier.
function resolve(a, b, nx, nz, px, pz, depth) {
  const ax = px - a.x,
    az = pz - a.z,
    bx = b ? px - b.x : 0,
    bz = b ? pz - b.z : 0
  const dx = a.vx - az * a.yaw - (b ? b.vx - bz * b.yaw : 0)
  const dz = a.vz + ax * a.yaw - (b ? b.vz + bx * b.yaw : 0)
  const invMass = 1 / a.mass + (b ? 1 / b.mass : 0)
  const move = depth / (a.mass * invMass)
  a.x += nx * move
  a.z += nz * move
  if (b) {
    b.x -= nx * (depth - move)
    b.z -= nz * (depth - move)
  }
  const rel = dx * nx + dz * nz
  if (rel >= 0) return
  const eff = (x, z) =>
    invMass + cross(ax, az, x, z) ** 2 / a.inertia + (b ? cross(bx, bz, x, z) ** 2 / b.inertia : 0)
  const j = (-(1 + (b ? 0.22 : 0.13)) * rel) / eff(nx, nz)
  const f = clamp((dx * nz - dz * nx) / eff(-nz, nx), -j * 0.36, j * 0.36)
  const ix = j * nx - f * nz,
    iz = j * nz + f * nx
  a.vx += ix / a.mass
  a.vz += iz / a.mass
  a.yaw += cross(ax, az, ix, iz) / a.inertia
  const hit = (car, x, z) => {
    const cos = Math.cos(car.h), sin = Math.sin(car.h)
    car.impact(j / car.mass, x * cos + z * sin, z * cos - x * sin)
  }
  hit(a, ax, az)
  if (b) {
    b.vx -= ix / b.mass
    b.vz -= iz / b.mass
    b.yaw -= cross(bx, bz, ix, iz) / b.inertia
    hit(b, bx, bz)
  }
}
function collide(a, b) {
  const dx = a.x - b.x,
    dz = a.z - b.z
  if (dx * dx + dz * dz > 4 * maxRadius ** 2 || Math.abs(a.elevation - b.elevation) > 1.38) return
  const A = axes(a),
    B = axes(b)
  let depth = Infinity,
    nx,
    nz
  for (const [x, z] of [...A, ...B]) {
    const distance = dx * x + dz * z,
      gap = radius(A, x, z) + radius(B, x, z) - Math.abs(distance)
    if (gap <= 0) return
    if (gap < depth) {
      depth = gap
      nx = x * Math.sign(distance || 1)
      nz = z * Math.sign(distance || 1)
    }
  }
  const p = support(a, A, -nx, -nz),
    q = support(b, B, nx, nz)
  // Use the incident face's support point for glancing blows.
  const t = clamp(((q[0] - p[0]) * -nz + (q[1] - p[1]) * nx) * 0.5, -1.8, 1.8)
  resolve(a, b, nx, nz, p[0] - t * nz, p[1] + t * nx, depth)
}
function barrier(c, track) {
  const p = c.road
  if (Math.abs(p.offset) < track.width - maxRadius) return
  const sign = -Math.sign(p.offset),
    nx = sign * Math.cos(p.h),
    nz = sign * Math.sin(p.h)
  const B = axes(c),
    depth = Math.abs(p.offset) + radius(B, nx, nz) - track.width - shoulder(track, p.s, -sign)
  if (depth > 0) {
    const [x, z] = support(c, B, -nx, -nz)
    resolve(c, null, nx, nz, x, z, depth)
  }
}

const levels = {
  Rookie: { pace: 0.73, damage: 0.44, assist: 0.95 },
  Sport: { pace: 0.94, damage: 1, assist: 1.09 },
  Expert: { pace: 1.09, damage: 1.52, assist: 0 },
}
// Mix the grid so faster drivers have to pass. Speeds are in m/s, lateral
// and braking targets in m/s², and the turn-in margin in metres.
const drivers = [
  { speed: 70, lateral: 10.1, decel: 8.6, margin: 15, throttle: 0.96 },
  { speed: 62, lateral: 8.5, decel: 7.2, margin: 22, throttle: 0.89 },
  { speed: 79, lateral: 12.2, decel: 10.4, margin: 9, throttle: 1 },
  { speed: 66, lateral: 9.3, decel: 7.9, margin: 18, throttle: 0.93 },
  { speed: 75, lateral: 11.1, decel: 9.4, margin: 12, throttle: 1 },
]
// Only cars immediately behind another car benefit. Test the wake in the
// leader's frame so adjacent lanes and nearby switchbacks give no tow.
export function slipstream(c, field) {
  if (c.airborne || c.loopPitch || c.speed <= 16) return 0
  let best = 0
  for (const other of field) {
    if (other === c || other.airborne || other.loopPitch || other.speed <= 16) continue
    const x = c.x - other.x,
      z = c.z - other.z
    if (x * x + z * z > 42 ** 2 || Math.cos(other.h - c.h) < 0.97) continue
    const sin = Math.sin(other.h),
      cos = Math.cos(other.h)
    const gap = z * cos - x * sin
    if (gap < c.model.chassis.halfLength + other.model.chassis.halfLength || gap >= 42) continue
    const lateral = Math.abs(x * cos + z * sin)
    const tow = clamp((Math.min(c.speed, other.speed) - 16) / 15, 0, 1)
    best = Math.max(best, (tow * (1 - lateral / 2.2) * (42 - gap)) / 38)
  }
  return best
}

// Sample fixed points on the road so the suggested entry speed doesn't
// fluctuate as the car moves. Allow room to react before the braking zone.
export function cornerAdvice(c, track, wet, snow = 0, ice = 0) {
  if (c.speed < 12 || c.airborne || c.loopPitch || Math.cos(c.h - c.road.h) < 0.6) return null
  const grip = c.model.grip * cornerGrip(c, wet, snow, ice)
  const decel = 9.5 * grip * surfaceGrip(c, c.dirt, snow, ice, 0.18)
  const horizon = clamp(c.speed * 1.7 + c.speed ** 2 / (2 * decel), 60, 350)
  let urgent = Infinity,
    entry,
    direction
  const start = Math.ceil(c.s / track.step)
  for (let i = start; i * track.step < c.s + horizon; i++) {
    const { curve } = track.nodes[mod(i, track.count)]
    if (Math.abs(curve) < 0.003) continue
    const distance = i * track.step - c.s
    const surface = surfaceGrip(c, dirtAt(track, i * track.step), snow, ice, 0.18)
    const target = (10.4 * grip * surface) / Math.abs(curve)
    if (target >= (c.speed - 1) ** 2) continue
    const margin = distance - (c.speed ** 2 - target) / (2 * decel)
    if (margin < urgent) {
      urgent = margin
      entry = Math.sqrt(target)
      direction = curve > 0 ? 'RIGHT' : 'LEFT'
    }
  }
  if (urgent > 1.7 * c.speed) return null
  return { direction, speed: Math.round((entry * 3.6) / 5) * 5, brake: urgent < c.speed * 0.58 }
}

function cornerSpeed(c, track, wet, snow, ice, pace, driver) {
  const traction = cornerGrip(c, wet, snow, ice)
  const grip = c.model.grip * traction
  const lateral = (driver?.lateral ?? 9.6) * pace ** 2 * grip
  const decel = (driver?.decel ?? 9.2) * traction
  // Give the player time to turn in after braking, even on a fast approach.
  const margin = driver?.margin ?? clamp(c.speed * 0.55, 13, 30)
  let target = Infinity
  // Sample fixed road nodes so a sharp apex doesn't move in and out of the
  // braking plan between frames. Compare squared speeds until the last step.
  const start = Math.ceil(c.s / (track.step * 3)) * 3
  for (let i = start; i * track.step < c.s + 265; i += 3) {
    const bend = Math.abs(track.nodes[mod(i, track.count)].curve)
    if (bend < 0.001) continue
    const surface = surfaceGrip(c, dirtAt(track, i * track.step), snow, ice, 0.14)
    const distance = Math.max(0, i * track.step - c.s - margin)
    target = Math.min(target, (lateral * surface) / bend + 2 * decel * distance)
  }
  return Math.sqrt(target)
}
// Once the requested lateral acceleration exceeds grip, more steering angle
// alone won't tighten the radius. At deep lock, lift first, then brake lightly.
function tightTurn(c, input) {
  if (c.airborne || c.turboBrake || c.turnDemand <= 1 || c.steer * input.steer <= 0) return 0
  const lock = clamp((Math.abs(c.steer) - 0.64) / 0.36, 0, 1)
  return lock ** 3 * Math.min(1, c.turnDemand - 1, (c.speed - 10) / 6)
}

function pilot(c, field, track, wet, dt, snow, ice, pace) {
  const v = Math.max(0, c.speed),
    lead = 9 + v * 0.47
  // Lift off after the finish and aim close enough to steer clear of the rails.
  if (c.id === 0) {
    const steer = laneSteering(c, track, Math.min(lead, FINISH_COAST / 2), field, dt)
    return { ...idle(), steer }
  }
  const driver = drivers[c.id - 1]
  const apex = clamp(track.at(c.s + lead).curve * 58, -1.6, 1.6)
  let lane = Math.sign(c.lane) * 1.8 + apex
  let target = Math.min(driver.speed * pace, cornerSpeed(c, track, wet, snow, ice, pace, driver))
  for (const other of field) {
    if (other === c) continue
    const ahead = mod(other.s - c.s + track.length * 0.5, track.length) - track.length * 0.5
    const closing = Math.max(0, v - other.speed)
    if (ahead < 0 || ahead > 12 + v * 0.5 + closing || Math.abs(c.road.offset - other.road.offset) > 2.7)
      continue
    const passing = other.road.offset > 0 ? -2.45 : 2.45
    const blocked = field.some(
      (o) => o !== c && Math.abs(o.s - c.s) < 8 && Math.abs(o.road.offset - passing) < 2,
    )
    if (!blocked) lane = passing
    if (blocked || ahead < 7 + closing * 0.5)
      target = Math.min(target, Math.max(3, other.speed + (ahead - 7) * 1.6))
  }
  c.lane = damp(c.lane, lane, 2.2, dt)
  return {
    steer: laneSteering(c, track, lead, field, dt),
    gas: clamp((target - v) * 0.6, 0, 1) * driver.throttle * Math.min(1, pace),
    brake: clamp((v - target) * 0.29, 0, 1),
    hand: 0,
  }
}

function laneSteering(c, track, lead, field, dt) {
  const aim = track.at(c.s + lead, c.lane)
  const turn = wrap(Math.atan2(aim.x - c.x, c.z - aim.z) - c.h)
  const angle = Math.atan((2 * c.wheelbase * Math.sin(turn)) / lead) + turn * 0.095 - c.yaw * 0.027
  const demand = angle / rackRatio(c.model, Math.max(0, c.speed))
  let steer = clamp(demand / rackCenter, -1, 1)
  for (let i = 0; i < 3; i++)
    steer -= (rackTravel(steer) - demand) / (rackCenter + 3 * rackOuter * steer ** 2)
  if (Math.abs(turn) > 1.65 || (Math.abs(c.road.offset) > track.width - 1.1 && c.speed < 1)) {
    c.stuck = (c.stuck || 0) + dt
    if (
      c.stuck > 2.5 &&
      field.every((o) => o === c || Math.abs(o.s - c.s) > 6 || Math.abs(o.road.offset) > 2.6)
    ) {
      c.place(track, c.s, 0)
      c.stuck = 0
    }
  } else c.stuck = 0
  return clamp(steer, -1, 1)
}

export class Race {
  constructor(track, automatic = true, selection = 0, difficulty = 'Sport', solo = false) {
    this.difficulty = difficulty
    this.level = levels[difficulty] || levels.Sport
    this.track = track
    this.auto = automatic
    this.lights = 0
    this.hits = []
    for (const b of track.bays) b.broken = false
    this.trial = solo ? new TimeTrial(track.length) : null
    this.cars = Array.from(
      { length: solo ? 1 : 6 },
      (_, i) => new Car(track, i, fleet[(selection + i) % fleet.length]),
    )
    this.player = this.cars[0]
    if (solo) this.player.place(track, -34, 0)
    this.player.damageRate = this.level.damage
    this.time = -3
    this.coastTime = 0
    this.rank = this.cars.length
    this.lastLap = 0
    this.advice = null
    this.nextAdvice = 0
  }
  recover() {
    const car = this.player
    if (car.finished) return
    let s = car.s
    while (
      this.cars.some(
        (c) =>
          c !== car &&
          Math.abs(mod(c.s - s + this.track.length * 0.5, this.track.length) - this.track.length * 0.5) < 6,
      )
    )
      s -= 7
    car.place(this.track, s, 0)
    this.advice = null
  }
  get flagReady() {
    // A slow or blocked car must still reach the results screen.
    return !!this.player.finished && (this.player.s >= this.track.length * LAPS + FINISH_COAST || this.coastTime >= 2)
  }
  tick(dt, input, wet, snow = 0, ice = 0) {
    if (this.flagReady) return
    const coasting = !!this.player.finished
    if (coasting) this.coastTime += dt
    else this.time += dt
    if (this.time < 0) return
    const len = this.track.length
    if (!coasting && this.time >= this.nextAdvice) {
      this.advice = cornerAdvice(this.player, this.track, wet, snow, ice)
      this.nextAdvice = this.time + 0.1
    }
    for (const c of this.cars) c.draft = slipstream(c, this.cars)
    for (const c of this.cars) {
      const ai = coasting || c !== this.player
      let cmd = ai ? pilot(c, this.cars, this.track, wet, dt, snow, ice, this.level.pace) : input
      if (!ai && this.level.assist && c.speed > 10 && !c.loopPitch && !c.driftSide && !input.hand) {
        const excess = c.speed - cornerSpeed(c, this.track, wet, snow, ice, this.level.assist)
        const tight = tightTurn(c, input)
        if (excess > -1 || tight > 0) {
          const brake = clamp(Math.max(excess * 0.27, (tight - 0.5) * 0.2), 0, 0.94)
          const gas = input.gas * clamp(Math.min(-excess, 1 - 2 * tight), 0, 1)
          cmd = { ...input, gas, brake: Math.max(input.brake, brake) }
        }
      }
      c.dirt = dirtAt(this.track, c.s)
      c.drive(dt, cmd, wet, ai || this.auto, snow, ice)
    }
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]
      for (let j = 0; j < i; j++) collide(c, this.cars[j])
      c.road = this.track.project(c.x, c.z, c.s)
      strike(c, this.track, this.hits)
      barrier(c, this.track)
      const previous = c.s
      c.s = c.road.s
      stuntStep(c, this.track, dt, previous)
      if (coasting) continue
      const step = c.s - previous
      if (this.trial && c.lap > 0)
        this.trial.sample(c, c.s - len * (c.lap - 1), step, this.time - c.split, dt)
      if (c.s >= len * c.lap && !c.finished) {
        const crossing = this.time - (step > 0 ? dt * clamp((c.s - len * c.lap) / step, 0, 1) : 0)
        if (c.lap > 0) {
          const elapsed = crossing - c.split
          c.best = Math.min(c.best, elapsed)
          if (c === this.player) this.lastLap = elapsed
          this.trial?.finish(c, elapsed)
        }
        c.split = crossing
        if (c.lap === LAPS) c.finished = crossing
        else {
          c.lap++
          this.trial?.begin(c)
        }
      }
    }
    if (coasting) return
    if (this.player.finished) {
      this.coastTime = this.time - this.player.finished
      this.time = this.player.finished
      const edge = this.track.width - maxRadius
      this.player.lane = clamp(this.player.road.offset, -edge, edge)
    }
    this.rank =
      1 +
      this.cars.filter(
        (c) =>
          c !== this.player &&
          (this.player.finished
            ? c.finished && c.finished < this.player.finished
            : c.finished || c.s > this.player.s),
      ).length
  }
}
