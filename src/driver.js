import * as T from 'three'
import { group, mesh, box, cyl, V, bake, rod, pipe } from './mesh.js'
import { clamp, damp } from './track.js'
import { MIRROR_LAYER } from './mirrors.js'

// Seat-local hip and heel anchors. The pedal stroke pivots the boot about
// its heel, then a two-link leg follows the ankle with the knee facing up.
export function driver(eye) {
  const fabric = 0x303743,
    panel = 0x171d26,
    piping = 0xff6026,
    ivory = 0xe9e5d8
  const soft = new T.SphereGeometry(1, 16, 12)
  const pad = (parent, color, x, y, z, w, h, d) => mesh(parent, soft, color, x, y, z).scale.set(w, h, d)
  const up = V(0, 1, 0),
    axis = V(),
    across = V()
  const upper = 0.475,
    lower = 0.455
  const legs = [-1, 1].map((s) => {
    const hip = V(s * 0.108, -0.516, 0.187)
    const knee = V(),
      ankle = V()
    const thigh = group(eye),
      shin = group(eye),
      boot = group(eye)
    // Tapered suit panels, quilted knees and stitched side stripes.
    cyl(thigh, fabric, 0, upper / 2, 0, 0.063, 0.092, upper, 24)
    pad(thigh, fabric, 0, 0, 0, 0.094, 0.083, 0.091)
    pad(thigh, panel, 0, upper, 0, 0.069, 0.083, 0.069)
    for (let j = 0; j < 5; j++) {
      const t = upper - 0.031 + j * 0.014
      pad(thigh, 0x3c4653, 0, t, 0.044, 0.056, 0.006, 0.026)
    }
    for (const [offset, color, r] of [
      [0, piping, 0.009],
      [0.016, ivory, 0.003],
    ]) {
      rod(thigh, color, V(s * 0.073, 0, 0.053 + offset), V(s * 0.049, upper, 0.037 + offset), r)
      rod(shin, color, V(s * 0.057, 0, 0.017 + offset), V(s * 0.037, lower, 0.015 + offset), r)
    }
    cyl(shin, fabric, 0, lower / 2, 0, 0.043, 0.062, lower, 24)
    for (const t of [0.055, 0.08, 0.104]) cyl(shin, panel, 0, t, 0, 0.061, 0.063, 0.009, 18)
    cyl(shin, panel, 0, lower - 0.036, 0, 0.051, 0.048, 0.128, 18)
    cyl(shin, piping, 0, lower - 0.088, 0, 0.05, 0.05, 0.011, 18)

    box(boot, 0x090d13, 0, -0.016, -0.096, 0.103, 0.032, 0.279, 0.015)
    box(boot, panel, 0, 0.024, -0.091, 0.104, 0.076, 0.268, 0.033)
    pad(boot, fabric, 0, 0.048, -0.066, 0.051, 0.061, 0.102)
    box(boot, piping, 0, 0.027, -0.199, 0.105, 0.066, 0.057, 0.026)
    for (let i = 0; i < 5; i++)
      box(boot, ivory, 0, 0.067 + i * 0.008, -0.151 + i * 0.017, 0.059, 0.006, 0.006).rotation.y =
        i % 2 ? -0.15 : 0.15
    box(boot, piping, 0, 0.101, -0.059, 0.092, 0.012, 0.034, 0.005)
    // The top-hinged plates follow the ball of the foot.
    const plate = group(eye)
    const width = s < 0 ? 0.14 : 0.075
    box(plate, 0x9aa3ae, 0, -0.044, -0.178, width, 0.021, 0.16, 0.009)
    for (let i = -3; i <= 3; i++)
      box(plate, 0x161b23, 0, -0.032, -0.178 + i * 0.02, width - 0.01, 0.006, 0.01)
    const link = group(eye)
    cyl(link, panel, 0, 0.5, 0, 0.013, 0.016, 1)
    const pin = V(s * 0.122, -0.523, -0.885),
      joint = V()
    for (const part of [thigh, shin, boot, plate]) bake(part)
    const motion = { foot: 0, press: 0, brace: 0, pitch: 0, yaw: 0 }
    const displacement = V(),
      kneeMotion = V(),
      zero = V()
    return (amount, car, body, dt, time) => {
      // The ankle tips first, then the knee extends under load. Resting
      // shoes can move away from the plates without moving the mechanism.
      const m = motion
      m.foot = damp(m.foot, amount, 24, dt)
      m.press = damp(m.press, amount, 12, dt)
      m.brace = damp(m.brace, clamp(car.ay / 14 + car.steer * 0.33, -1, 1), 8, dt)
      const free = 1 - clamp(m.foot * 2.5, 0, 1)
      const alpha = 1 - Math.exp(-16 * dt)
      displacement.lerp(body?.ankle ?? zero, alpha)
      kneeMotion.lerp(body?.knee ?? zero, alpha)
      m.pitch = damp(m.pitch, body?.pitch ?? 0, 17, dt)
      m.yaw = damp(m.yaw, body?.yaw ?? 0, 17, dt)
      const idle = Math.sin(time * 2.6 + s * 1.7)
      plate.position.set(s * 0.122, -0.87, -0.58 - 0.071 * m.press)
      plate.rotation.set(0.9 - 0.46 * m.foot, -s * 0.075, 0, 'YXZ')
      joint.set(0, -0.055, -0.206).applyQuaternion(plate.quaternion).add(plate.position)
      boot.position.copy(plate.position)
      boot.position.x += free * (s * (s < 0 ? 0.069 : 0.013) + clamp(displacement.x, -0.085, 0.085))
      boot.position.y += free * clamp(displacement.y + Math.abs(m.pitch) * 0.065, 0, 0.14)
      boot.position.z += free * (0.046 + clamp(displacement.z, -0.046, 0.12))
      boot.rotation.set(
        clamp(plate.rotation.x + free * (m.pitch + 0.055 + idle * 0.018), 0.34, 1.23),
        plate.rotation.y + free * (m.yaw - s * 0.13),
        -0.07 * m.brace * free,
        'YXZ',
      )
      link.position.copy(pin)
      link.scale.y = axis.subVectors(joint, pin).length()
      link.quaternion.setFromUnitVectors(up, axis.normalize())
      ankle.set(0, 0.071, -0.035).applyQuaternion(boot.quaternion).add(boot.position)
      hip.x = s * 0.108 - 0.016 * m.brace
      hip.y = -0.517 + 0.003 * idle - 0.015 * car.landing
      hip.z = 0.187 + clamp(car.ax * 0.001, -0.019, 0.016)
      const reach = axis.subVectors(ankle, hip).length()
      axis.normalize()
      const along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
      const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
      across.set(
        s * (0.24 + 0.16 * free) - m.brace * 0.21 + kneeMotion.x * 3.2,
        1 + kneeMotion.y * 3,
        kneeMotion.z * 3,
      )
      across.addScaledVector(axis, -axis.dot(across)).normalize()
      knee.copy(hip).addScaledVector(axis, along).addScaledVector(across, bend)
      thigh.position.copy(hip)
      thigh.quaternion.setFromUnitVectors(up, axis.subVectors(knee, hip).normalize())
      shin.position.copy(knee)
      shin.quaternion.setFromUnitVectors(up, axis.subVectors(ankle, knee).normalize())
    }
  })
  const footwell = new T.PointLight(0xffdfbd, 0.125, 0.91, 1.5)
  footwell.position.set(0, -0.306, -0.463)
  eye.add(footwell)
  return (car, dt, time, body, brake, gas) => {
    legs[0](brake, car, body?.[0], dt, time)
    legs[1](gas, car, body?.[1], dt, time)
  }
}

// The pose origin is midway between the eyes, looking along local -Z.
// Leave the visor open so the face is visible even in the small side mirrors.
function driverHead(parent) {
  const head = group(parent)
  const shell = 0xf2eee3,
    stripe = 0xff5618,
    liner = 0x191e28,
    skin = 0xd89568
  const soft = new T.SphereGeometry(1, 16, 12)
  const oval = (color, x, y, z, w, h, d) => {
    const part = mesh(head, soft, color, x, y, z)
    part.scale.set(w, h, d)
    return part
  }

  // Crown, brow seal and open cheek guards share the same ellipsoid.
  const arc = (color, start, span, top, length, scale = 1) => {
    const surface = new T.SphereGeometry(1, 32, 9, start, span, top, length)
    mesh(head, surface, color, 0, 0, 0.075).scale.set(0.115 * scale, 0.136 * scale, 0.141 * scale)
  }
  const front = -Math.PI / 2
  arc(shell, 0, 2 * Math.PI, 0, 1.24)
  arc(liner, 0, 2 * Math.PI, 1.24, 0.095)
  arc(shell, front + 1.04, 2 * Math.PI - 2.08, 1.33, 1.03)
  arc(stripe, front - 0.18, 0.36, 0, 1.24, 1.009)
  arc(stripe, Math.PI / 2 - 0.18, 0.36, 0, 1.24, 1.009)
  oval(liner, 0, -0.015, 0.096, 0.106, 0.114, 0.088)
  oval(skin, 0, -0.004, 0.059, 0.079, 0.098, 0.08)
  oval(skin, 0, -0.043, 0.043, 0.067, 0.06, 0.063)
  for (const s of [-1, 1]) {
    oval(liner, s * 0.084, -0.027, 0.026, 0.024, 0.069, 0.052)
    oval(stripe, s * 0.111, -0.001, 0.065, 0.009, 0.04, 0.04)
    oval(liner, s * 0.118, -0.001, 0.065, 0.006, 0.027, 0.027)
    oval(0xa6b1be, s * 0.123, -0.001, 0.065, 0.003, 0.012, 0.012)
    rod(head, liner, V(s * 0.085, -0.036, 0.026), V(s * 0.032, -0.102, 0.012), 0.011)
    const x = s * 0.032
    oval(0x754533, x, 0.002, -0.014, 0.02, 0.012, 0.007).rotation.y = -0.38 * s
    oval(0xfff6df, x, 0, -0.016, 0.016, 0.008, 0.007).rotation.y = -0.38 * s
    oval(0x271e1b, x, 0, -0.022, 0.007, 0.008, 0.003)
    oval(0xffffff, x + 0.002, 0.003, -0.025, 0.002, 0.002, 0.001)
    oval(0x37221c, x, 0.018, -0.014, 0.022, 0.005, 0.006).rotation.set(0, -0.37 * s, s * 0.11)
  }
  oval(0xc6845b, 0, -0.016, -0.021, 0.01, 0.022, 0.012).rotation.x = 0.3
  oval(skin, 0, -0.029, -0.03, 0.014, 0.01, 0.011)
  pipe(head, 0x733d31, [[-0.022, -0.051, -0.017], [0, -0.055, -0.021], [0.022, -0.051, -0.017]], 0.0026)
  bake(head)
  head.traverse((part) => part.layers.set(MIRROR_LAYER))
  return head
}

// Seated suit and harness. Shoulders follow the head with limited travel,
// while elbows bend outwards to keep both arm chains attached at the wrist.
export function torso(parent) {
  const suit = 0x303743,
    fabric = 0x1c222c,
    red = 0xe94f19,
    white = 0xd5d9d9
  const soft = new T.SphereGeometry(1, 16, 12)
  const pad = (part, color, x, y, z, w, h, d) => mesh(part, soft, color, x, y, z).scale.set(w, h, d)
  const chest = group(parent),
    hips = group(parent)
  const helmet = driverHead(parent)
  const neck = cyl(parent, fabric, 0, 0, 0, 0.057, 0.073, 1, 16)
  neck.geometry.translate(0, 0.5, 0)
  neck.layers.set(MIRROR_LAYER)
  const collar = V(), nape = V()
  pad(hips, fabric, 0, -0.493, 0.158, 0.213, 0.094, 0.156)
  box(hips, 0x15191e, 0, -0.458, 0.035, 0.368, 0.067, 0.041, 0.016)
  pad(chest, suit, 0, 0, 0, 0.203, 0.232, 0.128)
  box(chest, fabric, 0, -0.068, 0, 0.315, 0.212, 0.226, 0.069)
  box(chest, white, 0, 0.025, -0.127, 0.006, 0.22, 0.006)
  box(chest, 0x949eaa, 0, 0.091, -0.135, 0.015, 0.037, 0.006, 0.003)
  cyl(chest, fabric, 0, 0.154, 0, 0.086, 0.106, 0.08, 24)
  for (const s of [-1, 1]) {
    pad(chest, suit, s * 0.17, 0.084, 0, 0.082, 0.08, 0.096)
    const belt = group(chest, s * 0.087, 0.007, -0.126)
    belt.rotation.z = -s * 0.38
    belt.rotation.x = -0.14
    box(belt, red, 0, 0, 0, 0.064, 0.339, 0.019, 0.008)
    for (const edge of [-1, 1]) box(belt, 0xf59060, edge * 0.025, 0, -0.01, 0.002, 0.327, 0.002)
    box(belt, fabric, 0, 0.016, -0.014, 0.06, 0.085, 0.012, 0.006)
    for (let i = -1; i <= 1; i++)
      box(belt, i === -1 ? red : white, i * 0.011, 0.016, -0.021, 0.006, 0.041, 0.002).rotation.z = 0.34
  }
  cyl(hips, 0x90949d, 0, -0.451, 0.012, 0.052, 0.054, 0.027, 24).rotation.x = Math.PI / 2
  cyl(hips, red, 0, -0.451, -0.003, 0.036, 0.036, 0.013, 24).rotation.x = Math.PI / 2
  bake(chest)
  bake(hips)
  const up = V(0, 1, 0),
    right = V(),
    direction = V(),
    pole = V(),
    elbow = V(),
    shoulder = V(),
    wrist = V()
  function segment(part, a, b) {
    part.position.copy(a)
    part.scale.y = direction.subVectors(b, a).length()
    part.quaternion.setFromUnitVectors(up, direction.normalize())
  }
  const arms = [-1, 1].map((s) => {
    const sleeve = group(parent),
      arm = group(parent),
      glove = group(parent)
    for (const [part, r0, r1] of [
      [sleeve, 0.068, 0.052],
      [arm, 0.055, 0.036],
    ]) {
      cyl(part, suit, 0, 0.5, 0, r1, r0, 1, 18)
      cyl(part, red, 0, 0.68, 0, r1 + 0.007, r1 + 0.009, 0.064, 18)
      cyl(part, white, 0, 0.746, 0, r1 + 0.007, r1 + 0.007, 0.018, 18)
      pad(part, fabric, 0, 0.96, 0, r1 + 0.003, 0.16, r1 + 0.003)
    }
    cyl(arm, fabric, 0, 0.91, 0, 0.041, 0.047, 0.18, 18)
    pad(glove, fabric, 0, 0, 0, 0.044, 0.061, 0.048)
    pad(glove, suit, 0, 0, 0.023, 0.042, 0.053, 0.029)
    pad(glove, red, -s * 0.032, 0.017, 0.007, 0.018, 0.034, 0.018)
    for (let i = 0; i < 4; i++) pad(glove, 0x101419, 0, i * 0.019 - 0.026, -0.029, 0.041, 0.009, 0.023)
    for (const o of [sleeve, arm, glove]) bake(o)
    return (raw, g, wheel, travel) => {
      shoulder
        .set(s * 0.192, 0.081, 0)
        .applyQuaternion(chest.quaternion)
        .add(chest.position)
      glove.visible = !raw
      if (raw?.joints) wrist.copy(raw.joints[0])
      else if (raw) wrist.copy(raw.p).add(right.set(0, -0.028, 0.046).applyQuaternion(raw.orientation))
      else if (!g) {
        // Let the rim slide through the simulated hands beyond comfortable reach.
        glove.rotation.set(-0.25, 0, clamp(wheel, -1.32, 1.32))
        glove.position.set(s * 0.177, 0, 0).applyQuaternion(glove.quaternion)
        glove.position.add(right.set(0, -0.248, travel))
        wrist.copy(glove.position).add(right.set(s * 0.017, -0.021, 0.046))
      } else {
        glove.position.set(s * 0.133, -0.37, -0.115)
        glove.rotation.set(-1.22, 0, -s * 0.17)
        wrist.copy(glove.position).add(right.set(s * 0.013, 0.014, 0.052))
      }
      const reach = direction.subVectors(wrist, shoulder).length()
      direction.normalize()
      pole.set(0.62 * s, -1, 0.27)
      pole.addScaledVector(direction, -pole.dot(direction)).normalize()
      const bend = Math.sqrt(Math.max(0.0005, 0.297 ** 2 - reach * reach * 0.25))
      elbow.copy(shoulder).lerp(wrist, 0.52).addScaledVector(pole, bend)
      segment(sleeve, shoulder, elbow)
      segment(arm, elbow, wrist)
    }
  })
  return (g, pose, car, wheel, travel, time) => {
    const head = pose.position
    helmet.position.copy(head)
    helmet.quaternion.copy(pose.quaternion)
    const lean = clamp(head.x * 0.57 - car.ay * 0.0014, -0.115, 0.115)
    chest.position.set(
      lean * 0.53,
      -0.297 + clamp(head.y * 0.23, -0.04, 0.034) + 0.002 * Math.sin(time * 2.7),
      0.134 + clamp(head.z * 0.28, -0.091, 0.055),
    )
    chest.rotation.set(-0.12 + clamp(head.z, -0.37, 0.19), -lean * 0.74, -lean * 2.5, 'YXZ')
    collar.set(0, 0.128, 0).applyQuaternion(chest.quaternion).add(chest.position)
    nape.set(0, -0.046, 0.078).applyQuaternion(helmet.quaternion).add(head)
    segment(neck, collar, nape)
    for (let i = 0; i < 2; i++) arms[i](g?.hands[i].raw, g, wheel, travel)
  }
}
