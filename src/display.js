// Display choices are shared by the browser settings and the headset panel.
export const displayChoices = {
  resolution: [80, 100, 115, 130, 150],
  refresh: [72, 80, 90, 120],
  detail: ['Performance', 'Balanced', 'Full'],
}
const defaults = { resolution: 100, refresh: 90, detail: 'Balanced' }
const foveation = { Performance: 0.85, Balanced: 0.45, Full: 0 }

export function closestRate(rates, requested) {
  const available = Array.from(rates ?? []).filter((rate) => Number.isFinite(rate) && rate > 0)
  if (!available.length) return requested
  return available.sort((a, b) => Math.abs(a - requested) - Math.abs(b - requested) || a - b)[0]
}

export class VideoSettings {
  selected = { ...defaults }
  constructor(xr, storage) {
    this.xr = xr
    this.storage = storage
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
  // Three creates the headset layer during setSession. Changing an active
  // layer's framebuffer scale would require destroying its current session.
  prepare() {
    this.activeScale = this.selected.resolution
    this.xr.setFramebufferScaleFactor(this.activeScale / 100)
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
    this.activeScale = null
    this.next = 0
    this.resetMeter()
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
  }
  get stats() {
    const vp = this.xr.getCamera().cameras[0]?.viewport
    const parts = []
    if (vp?.z && vp.w) parts.push(vp.z + ' × ' + vp.w + ' per eye')
    if (this.session?.frameRate) parts.push(this.session.frameRate + ' Hz')
    if (this.fps) parts.push(this.fps + ' fps')
    if (this.drivingFPS) parts.push('Driving ' + this.drivingFPS + ' fps')
    return parts.join('   ·   ')
  }
}
