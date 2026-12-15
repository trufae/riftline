import { Vector3 } from 'three'
import { clamp, wrap } from './track.js'

// Optional WebXR joint deltas in seated space. Estimated joints animate
// the avatar only. The camera and calibrated pedals supply driving inputs.
export class LowerBody {
  constructor() {
    this.reset()
  }
  reset() {
    this.rest = [{}, {}]
    this.legs = [null, null]
  }
  read(frame, space) {
    this.legs.fill(null)
    if (!frame.body?.get) return
    const joint = (name) => {
      try {
        const node = frame.body.get(name)
        const pose = node && frame.getPose(node, space)
        return pose ? new Vector3().copy(pose.transform.position) : null
      } catch {
        // A runtime can implement only a subset of the joint names.
        return null
      }
    }
    for (const [i, side] of ['left', 'right'].entries()) {
      const ankle = joint(side + '-foot-ankle')
      const knee = joint(side + '-lower-leg')
      if (!ankle && !knee) continue
      if (ankle && knee && ankle.distanceTo(knee) < 0.1) continue
      const axis = ankle && joint(side + '-foot-ball')?.sub(ankle)
      const toes = !!axis && axis.lengthSq() > 0.0004
      const rest = this.rest[i]
      const leg = (this.legs[i] = { pitch: 0, yaw: 0, toes })
      if (toes) {
        const pitch = Math.atan2(axis.y, Math.hypot(axis.x, axis.z))
        const yaw = Math.atan2(-axis.x, -axis.z)
        rest.pitch ??= pitch
        rest.yaw ??= yaw
        leg.pitch = clamp(pitch - rest.pitch, -0.58, 0.58)
        leg.yaw = clamp(wrap(yaw - rest.yaw), -0.55, 0.55)
      }
      if (ankle) leg.ankle = ankle.sub((rest.ankle ??= ankle.clone())).clampLength(0, 0.16)
      if (knee) leg.knee = knee.sub((rest.knee ??= knee.clone())).clampLength(0, 0.15)
    }
  }
}
