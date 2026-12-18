// Display choices are shared by the browser settings and the headset panel.
export const displayChoices = {
  resolution: ['Native', 1024, 1280, 1536, 1920, 2304],
  refresh: [72, 80, 90, 120],
  detail: ['Performance', 'Balanced', 'Full'],
}
const defaults = { resolution: 'Native', refresh: 90, detail: 'Balanced' }
const foveation = { Performance: 0.85, Balanced: 0.45, Full: 0 }

// Keep the window or headset projection's aspect ratio. A stereo render
// target has to fit both eyes side by side within the texture limit.
export function pixelSize(choice, width, height, limit = Infinity, views = 1) {
  const scale = Math.min(
    (choice === 'Native' ? width : choice) / width,
    Math.floor(limit / views) / width,
    limit / height,
  )
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}
export const dimensions = ({ width, height }) => width + ' × ' + height

export function closestRate(rates, requested) {
  const available = Array.from(rates ?? []).filter((rate) => Number.isFinite(rate) && rate > 0)
  if (!available.length) return requested
  return available.sort((a, b) => Math.abs(a - requested) - Math.abs(b - requested) || a - b)[0]
}

export class VideoSettings {
  selected = { ...defaults }
  constructor(xr, storage, maxSize = Infinity) {
    this.xr = xr
    this.storage = storage
    this.maxSize = maxSize
    for (const [key, choices] of Object.entries(displayChoices)) {
      try {
        const saved = storage?.getItem('rl-' + key)
        this.selected[key] = choices.find((value) => String(value) === saved) ?? defaults[key]
      } catch {}
    }
    this.stop()
  }
  choose(key, value) {
    if (!displayChoices[key]?.includes(value)) return
    this.selected[key] = value
    try {
      this.storage?.setItem('rl-' + key, String(value))
    } catch {}
    if (key === 'detail') this.xr.setFoveation(foveation[value])
    if (key === 'refresh') {
      this.next = 0
      if (this.session) return this.requestRate()
    }
  }
  // Keep the compositor layer at the runtime's recommended resolution.
  // Only the scene render size changes when the user selects a preset.
  prepare() {
    this.xr.setFramebufferScaleFactor(1)
    this.xr.setFoveation(foveation[this.selected.detail])
  }
  start(session) {
    this.resetMeter()
    this.session = session
    return this.requestRate()
  }
  stop() {
    this.session = null
    this.rateStatus = ''
    this.requested = null
    this.native = this.target = this.bufferSize = null
    this.applied = null
    this.next = 0
    this.resetMeter()
  }
  eyeSize(choice) {
    const { width, height, views } = this.native
    return pixelSize(choice, width, height, this.maxSize, views)
  }
  updateViews(frame) {
    const eyes = this.xr.getCamera().cameras
    const vp = eyes[0]?.viewport
    if (!vp?.z || !vp.w || eyes.length > 2) {
      this.bufferSize = null
      return
    }
    if (!this.native || eyes.length !== this.native.views) {
      this.native = { width: vp.z, height: vp.w, views: eyes.length }
      this.applied = null
    }
    const choice = this.selected.resolution
    if (this.applied !== choice) {
      this.target = this.eyeSize(choice)
      const ratio = Math.min(1, this.target.width / this.native.width)
      if (ratio < 1 || (this.applied != null && this.applied !== 'Native')) {
        // Three has already obtained this frame's viewports. Give a
        // supported runtime one frame to apply the request before falling
        // back to a scaled render target if it ignored or clamped it.
        const views = frame.getViewerPose(this.xr.getReferenceSpace())?.views
        if (!views?.length) return
        if (typeof views[0].requestViewportScale === 'function') {
          try {
            for (const view of views) view.requestViewportScale(ratio)
            this.applied = choice
            return
          } catch {
            // Some runtimes expose the method without implementing it.
          }
        }
      }
      this.applied = choice
    }
    this.bufferSize = null
    for (const eye of eyes) {
      const { z, w } = eye.viewport
      if (Math.abs(z - this.target.width) > 2 || Math.abs(w - this.target.height) > 2) {
        this.bufferSize = this.target
        break
      }
    }
  }
  async requestRate() {
    const session = this.session
    this.requested = closestRate(session.supportedFrameRates, this.selected.refresh)
    this.rateStatus = 'Headset controls refresh'
    if (typeof session.updateTargetFrameRate !== 'function') return
    const rate = this.requested
    this.rateStatus = 'Requesting ' + rate + ' Hz'
    try {
      await session.updateTargetFrameRate(rate)
      if (session === this.session && rate === this.requested)
        this.rateStatus = rate === this.selected.refresh ? '' : 'Closest option ' + rate + ' Hz'
    } catch {
      if (session === this.session && rate === this.requested) this.rateStatus = 'Rate unavailable'
    }
  }
  resetMeter() {
    this.since = null
    this.frames = this.fps = this.slow = 0
    this.busy = false
    this.drivingFPS = 0
    this.work = ''
  }
  // Desktop rAF follows the monitor. Keep the fractional remainder for
  // displays whose refresh is not evenly divisible by the chosen limit.
  due(now) {
    if (this.session) return true
    if (now + 0.5 < this.next) return false
    const period = 1000 / this.selected.refresh
    this.next = (this.next && now - this.next < period ? this.next : now) + period
    return true
  }
  sample(now, driving) {
    if (this.since == null || now - this.since > 2000) {
      this.since = now
      this.frames = 0
      return
    }
    this.frames++
    const elapsed = now - this.since
    if (elapsed < 1000) return
    this.fps = Math.round((this.frames * 1000) / elapsed)
    if (driving) this.drivingFPS = this.fps
    this.since = now
    this.frames = 0
    const target = this.session?.frameRate || this.requested || this.selected.refresh
    // Spare GPU time for the eye views after two slow samples. Do not
    // lower the user's resolution, throttle XR callbacks or slow physics.
    if (this.fps < 0.88 * target) this.slow++
    else this.slow = 0
    if (this.slow >= 2) this.busy = true
    if (this.fps >= 0.97 * target) this.busy = false
    return true
  }
  get budget() {
    const target = this.session?.frameRate || this.requested || this.selected.refresh
    return (1000 / target).toFixed(1) + ' ms budget at ' + target + ' Hz'
  }
  get stats() {
    const vp = this.session && this.xr.getCamera().cameras[0]?.viewport
    const parts = []
    if (this.bufferSize) parts.push(dimensions(this.bufferSize) + ' per eye')
    else if (vp?.z && vp.w) parts.push(vp.z + ' × ' + vp.w + ' per eye')
    if (this.session?.frameRate) parts.push(this.session.frameRate + ' Hz')
    if (this.fps) parts.push(this.fps + ' fps')
    if (this.drivingFPS) parts.push('Driving ' + this.drivingFPS + ' fps')
    return parts.join('   ·   ')
  }
}
