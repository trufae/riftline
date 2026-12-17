import { clamp, damp, mod } from './track.js'

export const GRAVITY = 19
export function rampProfile(ramp, s) {
  const u = clamp((s - ramp.base) / (ramp.lip - ramp.base), 0, 1)
  return { height: ramp.rise * u * u, slope: (2 * ramp.rise * u) / (ramp.lip - ramp.base) }
}

export function resetStunts(c) {
  c.boost = c.elevation = c.vertical = c.jumpPitch = c.landing = c.loopPitch = 0
  c.airborne = false
  c.turboBrake = false
  c.lastPad = -Infinity
}

export function stuntStep(c, track, dt, previous) {
  if (!track.stunt) return
  const s = mod(c.s, track.length),
    lap = Math.floor(c.s / track.length) * track.length
  c.boost = Math.max(0, c.boost - dt)
  if (!c.boost && c.speed <= 46) c.turboBrake = false
  c.landing = Math.max(0, c.landing - dt * 3)
  const { start, end, radius } = track.loop
  c.loopPitch = s >= start && s < end ? (s - start) / radius : 0
  for (const pad of track.pads) {
    if (
      s >= pad.s &&
      s < pad.s + 14 &&
      !c.airborne &&
      c.speed > 0 &&
      Math.abs(c.road.offset - pad.x) < pad.half &&
      lap + pad.s > c.lastPad
    ) {
      c.lastPad = lap + pad.s
      c.boost = 1.38
      c.turboBrake = true
    }
  }
  let ground = 0,
    angle = 0
  for (const r of track.ramps) {
    if (s >= r.base && s < r.lip) {
      const { height, slope } = rampProfile(r, s)
      ground = height
      angle = Math.atan(slope)
    }
    if (previous < lap + r.lip && c.s >= lap + r.lip && !c.airborne) {
      c.elevation = r.rise
      // At turbo speed, cap the launch angle to land before the next pad.
      // Solve rise + vertical*t - gravity*t²/2 = 0 for the available flight.
      const pad = track.pads.find((p) => p.s > r.lip)
      const flight = (pad.s - r.lip - 3) / Math.max(1, c.speed)
      const limit = 0.5 * GRAVITY * flight - r.rise / flight
      c.vertical = Math.max(0, Math.min(11.6, limit, c.speed * rampProfile(r, r.lip).slope))
      c.airborne = true
    }
  }
  if (c.airborne) {
    c.vertical -= GRAVITY * dt
    c.elevation += c.vertical * dt
    angle = clamp(Math.atan2(c.vertical, Math.max(8, Math.abs(c.speed))), -0.14, 0.22)
    if (c.elevation <= ground) {
      c.landing = clamp(-c.vertical / 14, 0, 1)
      c.airborne = false
      c.vertical = 0
    }
  }
  if (!c.airborne) c.elevation = ground
  c.jumpPitch = damp(c.jumpPitch, angle, 16, dt)
}
