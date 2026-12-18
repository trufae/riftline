import { Vector3 } from 'three'

// Sweep fingertips from the last sample to this one. Hit-test at the
// crossing, even if a quick tap goes all the way through between frames.
export class TouchPlane {
  constructor() {
    this.history = new Map()
  }
  reset() {
    this.history.clear()
  }
  sample(hands, matrix, hitTest, preferLaser = false) {
    const next = new Map()
    let press, hover
    for (const [i, h] of hands.entries()) {
      if (!h.raw || h.target) continue
      if (preferLaser && h.raw.buttons && h.raw.ray) continue
      const tips = h.raw.tips ?? [h.raw.tip ?? h.raw.p]
      for (const [j, tip] of tips.entries()) {
        if (!tip) continue
        const id = i * 5 + j
        const p = new Vector3().copy(tip).applyMatrix4(matrix)
        const old = this.history.get(id)
        const armed = p.z > 0.022 || !!old?.armed
        const contact = { p, armed }
        next.set(id, contact)
        if (p.z > -0.035 && p.z < 0.05) {
          const hit = hitTest(p.x, p.y)
          if (hit && (!hover || j === 0)) hover = { hit, i, p }
        }
        if (!old || !armed || old.p.z <= 0.003 || p.z > 0.003) continue
        contact.armed = false
        if (old.p.distanceToSquared(p) > 0.22 ** 2) continue
        const at = old.p.clone().lerp(p, (old.p.z - 0.003) / (old.p.z - p.z))
        const hit = hitTest(at.x, at.y)
        if (hit && !press) press = { hit, i, p: at, tip: j }
      }
    }
    // A single hand often crosses with two fingers in successive frames.
    if (press)
      for (const [id, point] of next) {
        if (Math.floor(id / 5) === press.i && point.p.z < 0.043) point.armed = false
      }
    this.history = next
    return { press, hover }
  }
}
