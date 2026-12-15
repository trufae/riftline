// One phase cycle represents two crank revolutions. Combustion excites two
// unequal exhaust delay lines with a coupling pipe, intake hiss and overrun.
class Powertrain extends AudioWorkletProcessor {
  constructor() {
    super()
    this.rpm = 900
    this.gas = 0
    this.phase = 0
    this.last = -1
    this.pipes = [new Float32Array(1024), new Float32Array(1024)]
    this.index = 0
    this.pressure = [0, 0]
    this.pulse = [0, 0]
    this.banks = { 6: [0, 1, 0, 1, 0, 1], 8: [0, 1, 1, 0, 1, 0, 0, 1], 10: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1] }
    this.target = { rpm: 900, gas: 0, boost: 0, cylinders: 6, cut: false }
    this.port.onmessage = (e) => {
      this.target = e.data
    }
    this.pop = 0
    this.charge = 0
    this.hp = 0
    this.previous = 0
  }
  process(inputs, outputs) {
    const channels = outputs[0],
      left = channels[0],
      right = channels[1]
    const { rpm, gas, cylinders: n, cut, boost } = this.target
    const len = Math.round(sampleRate * (n === 8 ? 0.0052 : n === 6 ? 0.0042 : 0.0031))
    const [a, b] = this.pipes
    const k = 1 / sampleRate
    for (let i = 0; i < left.length; i++) {
      this.rpm += (rpm - this.rpm) * k * (cut ? 117 : 52)
      this.gas += ((cut ? 0 : gas) - this.gas) * k * 82
      const noise = Math.random() * 2 - 1
      this.phase = (this.phase + (this.rpm * k) / 120) % 1
      const fire = Math.floor(this.phase * n)
      if (this.last !== fire) {
        this.last = fire
        const bank = this.banks[n][fire]
        const power = (0.28 + 0.86 * this.gas) * (1 + noise * 0.1 + 0.055 * Math.sin(5.2 * fire))
        this.pulse[bank] += power
        if (this.rpm > 4000 && (cut || (gas < 0.03 && this.gas > 0.15)) && noise > 0.17) this.pop = 0.68
      }
      const j = this.index
      const p = a[(j - len) & 1023],
        q = b[(j - Math.round(len * 1.109)) & 1023]
      const gain = 0.62 + this.gas * 0.15
      this.pressure[0] += (this.pulse[0] - this.pressure[0]) * 0.25
      this.pressure[1] += (this.pulse[1] - this.pressure[1]) * 0.24
      const l = this.pressure[0] + p * gain + q * 0.087
      const r = this.pressure[1] + q * gain + p * 0.087
      a[j] = l
      b[j] = r
      this.index = (j + 1) & 1023
      this.pulse[0] *= 1 - k * 1190
      this.pulse[1] *= 1 - k * 1240
      this.pop *= 1 - k * 47
      const induction = (0.008 + this.gas * 0.045 + boost * 0.073) * noise
      const dry = 0.57 * (l + r) + this.pop * noise + induction
      this.hp = 0.995 * this.hp + dry - this.previous
      this.previous = dry
      const body = Math.sin(this.phase * 2 * Math.PI * n) * 0.09
      const mix = 0.47 * Math.tanh(this.hp * 2.7 + body)
      left[i] = mix + 0.045 * (l - r)
      if (right) right[i] = mix + 0.045 * (r - l)
    }
    return true
  }
}
registerProcessor('powertrain', Powertrain)
