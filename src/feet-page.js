import { calibrateFeet } from './foot-camera.js'

const el = (selector) => document.querySelector(selector)
const video = el('video'),
  label = el('output'),
  start = el('#start'),
  code = el('input')
const canvas = document.createElement('canvas'),
  ctx = canvas.getContext('2d', { willReadFrequently: true })
canvas.width = 112
canvas.height = 72
let timer,
  model,
  phase,
  busy = false,
  lastTime,
  lastFrame
function sample() {
  ctx.drawImage(video, 0, 0, 112, 72)
  const image = ctx.getImageData(0, 0, 112, 72).data
  const pixels = new Float32Array(112 * 72)
  let i = 0
  for (let x = 0; x < 112; x++)
    for (let y = 0; y < 72; y++) {
      const j = (y * 112 + x) * 4
      pixels[i++] = 0.3 * image[j] + 0.55 * image[j + 1] + 0.15 * image[j + 2]
    }
  return pixels
}
function meters(gas, brake) {
  el('#gas').value = gas
  el('#brake').value = brake
}
function stop(message) {
  clearInterval(timer)
  model = phase = null
  video.srcObject?.getTracks().forEach((t) => t.stop())
  video.srcObject = null
  code.disabled = false
  start.disabled = false
  start.textContent = 'Use camera'
  label.textContent = message
  meters(0, 0)
}
async function send(gas, brake) {
  if (busy) return
  busy = true
  try {
    const r = await fetch('./__pedals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([code.value, gas, brake]),
      signal: AbortSignal.timeout(900),
    })
    if (!r.ok) throw Error()
    return true
  } catch {
    stop('Link lost. Check the pairing code and the game server.')
  } finally {
    busy = false
  }
}
function update() {
  if (!video.srcObject || video.readyState < 2) return
  const now = performance.now()
  if (video.currentTime !== lastTime) {
    lastTime = video.currentTime
    lastFrame = now
  }
  if (now - lastFrame > 300) {
    meters(0, 0)
    return
  }
  if (phase) {
    const steps = [
      'Rest both feet',
      'Press only your RIGHT foot',
      'Release the right. Press only your LEFT foot',
      'Release both feet',
    ]
    const seconds = Math.ceil((phase.until - now) / 1000)
    label.textContent = steps[phase.samples.length] + ' · ' + Math.max(1, seconds)
    if (seconds > 0) return
    phase.samples.push(sample())
    phase.until = now + 3500
    if (phase.samples.length < 4) return
    model = calibrateFeet(...phase.samples)
    const released = phase.samples[3]
    if (model && (model.gas.read(released) > 0.18 || model.brake.read(released) > 0.18)) model = null
    phase = null
    label.textContent = model
      ? 'Connected. Check both bars before racing. Keep this page visible.'
      : 'Try again with more toe movement. Keep one shoe on each side.'
    start.disabled = false
    start.textContent = 'Recalibrate'
  }
  if (!model) return
  const data = sample()
  const gas = model.gas.read(data),
    brake = model.brake.read(data)
  meters(gas, brake)
  send(+gas.toFixed(3), +brake.toFixed(3))
}
start.onclick = async () => {
  if (!/^\d{8}$/.test(code.value)) {
    label.textContent = 'Enter the 8-digit code from the game.'
    return
  }
  if (!video.srcObject) {
    start.disabled = true
    try {
      if (await send(0, 0)) {
        video.srcObject = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: 640 },
          audio: false,
        })
        await video.play()
        code.disabled = true
        lastFrame = performance.now()
        timer = setInterval(update, 50)
        start.textContent = 'Calibrate'
        label.textContent = 'Center both feet, then choose Calibrate and follow the countdown.'
      }
    } catch {
      stop('Allow camera access on HTTPS or localhost and try again.')
    } finally {
      start.disabled = false
    }
    return
  }
  model = null
  start.disabled = true
  phase = { until: performance.now() + 3500, samples: [] }
}
el('#stop').onclick = () => {
  stop('Camera stopped.')
  start.disabled = false
}
window.addEventListener('pagehide', () => stop('Camera stopped.'))
document.addEventListener('visibilitychange', () => {
  if (document.hidden && video.srcObject) {
    stop('Camera stopped while hidden.')
    start.disabled = false
  }
})
