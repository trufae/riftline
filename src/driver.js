import * as T from 'three'
import { group, mesh, box, cyl, V, bake, rod } from './mesh.js'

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
    return (amount) => {
      boot.position.set(s * 0.122, -0.87, -0.568 - 0.036 * amount)
      boot.rotation.set(0.87 - 0.32 * amount, -s * 0.075, 0, 'YXZ')
      plate.position.copy(boot.position)
      plate.quaternion.copy(boot.quaternion)
      joint.set(0, -0.055, -0.206).applyQuaternion(boot.quaternion).add(boot.position)
      link.position.copy(pin)
      link.scale.y = axis.subVectors(joint, pin).length()
      link.quaternion.setFromUnitVectors(up, axis.normalize())
      ankle.set(0, 0.071, -0.035).applyQuaternion(boot.quaternion).add(boot.position)
      const reach = axis.subVectors(ankle, hip).length()
      axis.normalize()
      const along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
      const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
      across.set(s * 0.26, 1, 0)
      across.addScaledVector(axis, -axis.dot(across)).normalize()
      knee.copy(hip).addScaledVector(axis, along).addScaledVector(across, bend)
      thigh.position.copy(hip)
      thigh.quaternion.setFromUnitVectors(up, axis.subVectors(knee, hip).normalize())
      shin.position.copy(knee)
      shin.quaternion.setFromUnitVectors(up, axis.subVectors(ankle, knee).normalize())
    }
  })
  const footwell = new T.PointLight(0xffdfbd, 0.058, 0.91, 1.5)
  footwell.position.set(0, -0.306, -0.463)
  eye.add(footwell)
  return (car) => {
    legs[0](car.brake)
    legs[1](car.gas)
  }
}
