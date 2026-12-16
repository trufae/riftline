import { standalone } from './platform.js'

// Device indexes vary. Save the gamepad ID and learn both rest and pressed
// values, so inverted and split axes work without assumptions about a brand.
export class Pedals {
  constructor() {
    this.status = document.getElementById('pedalStatus')
    this.cameraStatus = document.getElementById('cameraStatus')
    this.pair = document.getElementById('pairFeet')
    if (standalone) {
      this.pair.disabled = true
      this.cameraStatus.textContent = 'Camera pairing requires the web server.'
    } else this.pair.onclick = () => (this.link ? this.disconnect() : this.connect())
    this.received = -Infinity
    try {
      this.mapping = JSON.parse(localStorage.getItem('rift-pedals'))
    } catch {}
    this.message()
    document.getElementById('calibrate').onclick = () => {
      this.stroke = null
      this.baseline = this.read()
      this.pending = {}
      this.status.textContent = this.baseline.length
        ? 'Press the right accelerator fully, then release.'
        : 'Activate a pedal device and try again.' + (standalone ? '' : ' W and S always work.')
      if (!this.baseline.length) this.baseline = null
    }
    document.getElementById('clearPedals').onclick = () => {
      this.baseline = this.mapping = null
      try {
        localStorage.removeItem('rift-pedals')
      } catch {}
      this.message()
    }
  }
  connect() {
    if (standalone) return
    this.pair.textContent = 'Disconnect camera'
    this.cameraStatus.textContent = 'Waiting for the local game server…'
    const link = (this.link = new EventSource('./__pedals'))
    link.onmessage = ({ data }) => {
      const msg = JSON.parse(data)
      if (msg.code) {
        this.code = msg.code
        this.cameraStatus.textContent = 'Code ' + this.code + '   ·   Open /feet.html on your camera device'
      } else {
        this.received = performance.now()
        this.camera = msg
      }
    }
    link.onerror = () => this.disconnect('Start the local game server to pair a camera.')
  }
  disconnect(reason = 'Camera off') {
    this.link?.close()
    this.link = null
    this.received = -Infinity
    this.pair.textContent = 'Pair camera'
    this.cameraStatus.textContent = reason
  }
  message() {
    this.status.textContent = this.mapping
      ? 'Calibrated for ' + this.mapping.gas.id
      : standalone ? 'No pedals calibrated.' : 'Keyboard pedal input is ready.'
  }
  read() {
    const out = []
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || pad.mapping === 'xr-standard') continue
      const values = [...pad.axes, ...pad.buttons.map((b) => b.value)]
      values.forEach((v, i) => out.push({ id: pad.id, i, v }))
    }
    return out
  }
  update(cmd, vrSettings = false) {
    if (this.link && Number.isFinite(this.received)) {
      const live = performance.now() - this.received < 250
      const status = live
        ? 'Foot camera live   ·   ' + this.code
        : 'Waiting for camera   ·   ' + this.code + '   /feet.html'
      if (this.cameraStatus.textContent !== status) this.cameraStatus.textContent = status
      if (cmd && live) {
        const { gas, brake } = this.camera
        cmd.pedalGas = gas
        cmd.pedalBrake = brake
        cmd.gas = Math.max(gas, cmd.gas)
        cmd.stop = Math.max(brake, cmd.stop || 0)
        cmd.brake = Math.max(brake, cmd.brake)
      }
    }
    if (!this.baseline && !this.mapping) return
    const values = this.read()
    const find = (a) => values.find((v) => v.id === a.id && v.i === a.i)
    if (this.baseline) {
      if (!vrSettings && !document.getElementById('settings').open) {
        this.baseline = null
        return
      }
      const name = this.pending.gas ? 'brake' : 'gas'
      if (this.stroke) {
        const { rest, end } = this.stroke
        const value = find(rest)
        if (!value) return
        if (Math.abs(value.v - rest.v) > Math.abs(end - rest.v)) this.stroke.end = value.v
        if (Math.abs(value.v - rest.v) < 0.12) {
          this.pending[name] = { ...rest, end: this.stroke.end }
          this.stroke = null
          if (name === 'gas') this.status.textContent = 'Press the left brake fully, then release.'
          else {
            this.mapping = this.pending
            this.baseline = null
            try {
              localStorage.setItem('rift-pedals', JSON.stringify(this.mapping))
            } catch {}
            this.message()
          }
        }
      } else
        for (const rest of this.baseline) {
          if (name === 'brake' && this.pending.gas.id === rest.id && this.pending.gas.i === rest.i) continue
          const value = find(rest)
          if (value && Math.abs(value.v - rest.v) > 0.4) {
            this.stroke = { rest, end: value.v }
            break
          }
        }
    } else if (cmd) {
      for (const name of ['gas', 'brake']) {
        const m = this.mapping[name],
          v = find(m)
        if (!v) continue
        const amount = Math.max(0, Math.min(1, ((v.v - m.v) / (m.end - m.v) - 0.04) / 0.92))
        cmd[name] = Math.max(cmd[name], amount)
        if (name === 'brake') {
          cmd.pedalBrake = Math.max(cmd.pedalBrake || 0, amount)
          cmd.stop = Math.max(cmd.stop || 0, amount)
        } else cmd.pedalGas = Math.max(cmd.pedalGas || 0, amount)
      }
    }
  }
}
