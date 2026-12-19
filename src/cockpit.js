import * as T from 'three'
import {
  group,
  mesh,
  plane,
  box,
  cyl,
  torus,
  pipe,
  rod,
  texture,
  picture,
  photo,
  bake,
  V,
  glow,
} from './mesh.js'
import { suspension, switches } from './interior.js'
import { mirrors } from './mirrors.js'
import { windowUV } from './damage.js'
import { driver, torso } from './driver.js'
import { passthrough } from './passthrough.js'
import { reflective, bodyPaint } from './reflection.js'
import { clamp } from './track.js'
import { STICK, LEVER, WHEEL, TILT, RADIUS, wheelAngle, seatHandle } from './controls.js'
import { LAPS } from './race.js'
import { TouchPlane } from './touch.js'

const charcoal = 0x191b21,
  trim = 0x383c46,
  black = 0x090c10,
  silver = 0x939ba1,
  orange = 0xf4501c
const white = glow(0xfaf1d9)
const gapText = (delta) => (delta > 0 ? '+' : '') + delta.toFixed(2) + ' S'
const gapColor = (delta) => (delta <= 0 ? '#64edc4' : '#ff9876')
// Keep the full car in frame throughout the orbit, including on narrow screens.
export const finishFov = (aspect) => T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.49, 0.46 / aspect)))
export const clock = (t) => {
  const ms = Math.floor(Math.max(0, t) * 1000)
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
function panel(parent, x, y, z, w, h, pixels) {
  const map = texture(pixels, Math.round((pixels * h) / w))
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const screen = plane(parent, picture(map, { toneMapped: false }), x, y, z, w, h)
  return { screen, c: map.image.getContext('2d'), map }
}
function text(c, x, y, label, size, ink = '#fff', align = 'center', style = 'italic 800') {
  c.fillStyle = ink
  c.font = style + ' ' + size + 'px "Barlow Condensed", sans-serif'
  c.textAlign = align
  c.fillText(label, x, y)
}
function drivingCue({ c, map, screen }, message, ink, turn) {
  screen.visible = !!message
  if (!message) return
  c.clearRect(0, 0, 512, 106)
  c.beginPath()
  c.roundRect(2, 11, 508, 84, 15)
  c.fillStyle = '#09111ee6'
  c.fill()
  if (turn) {
    // Keep the arrow in a fixed position so a change of direction is obvious.
    const side = turn === 'LEFT' ? -1 : 1
    c.beginPath()
    c.moveTo(56 - side * 22, 72)
    c.lineTo(56 - side * 22, 43)
    c.lineTo(56 + side * 22, 43)
    c.moveTo(56 + side * 6, 27)
    c.lineTo(56 + side * 22, 43)
    c.lineTo(56 + side * 6, 59)
    c.strokeStyle = ink
    c.lineWidth = 9
    c.stroke()
  }
  c.fillStyle = ink
  c.font = 'italic 800 48px "Barlow Condensed", sans-serif'
  c.textAlign = 'center'
  c.fillText(message, turn ? 299 : 256, 69, turn ? 380 : 470)
  map.needsUpdate = true
}
function lapClock({ player, time, lastLap }) {
  return clock(player.finished ? lastLap : player.lap ? time - player.split : 0)
}
function chaseInstruments({ c, map }, race) {
  const car = race.player
  c.clearRect(0, 0, 896, 120)
  c.fillStyle = '#09111ee6'
  c.beginPath()
  c.roundRect(0, 0, 896, 120, 22)
  c.fill()
  c.fillStyle = car.rpm > 6750 ? '#ff5037' : '#ff792f'
  c.fillRect(22, 8, 852 * Math.min(1, car.rpm / 8000), 6)
  text(c, 137, 92, Math.round(Math.abs(car.speed) * 3.6), 82, '#fff', 'right')
  text(c, 149, 91, 'KM/H', 34, '#bbc9d8', 'left')
  text(c, 281, 92, car.reverse ? 'R' : car.gear, 77, '#ff864f')
  text(c, 407, 82, race.trial ? 'TRIAL' : 'P' + race.rank + ' / ' + race.cars.length, 45)
  text(c, 554, 82, 'L' + Math.max(1, car.lap) + ' / ' + LAPS, 45)
  text(c, 865, 82, lapClock(race), 50, '#a7ecd9', 'right')
  map.needsUpdate = true
}
function instruments(panel, race, weather, fps) {
  const { c, map } = panel,
    car = race.player
  c.fillStyle = '#070d13'
  c.fillRect(0, 0, 1024, 480)
  const rpm = Math.min(1, car.rpm / 8000)
  const { chassis, accent } = car.model
  const flat = chassis.race || chassis.body === 'vela'
  const speed = Math.round(Math.abs(car.speed) * 3.6)
  if (flat) {
    // The top strip is visible above the rim at the default seat height.
    for (let i = 0; i < 24; i++) {
      const red = i >= 20,
        height = 18 + i * 0.9
      c.fillStyle = i >= rpm * 24 ? '#26303b' : red ? '#ff3e1e' : i > 15 ? '#ffce44' : '#4cf19e'
      c.fillRect(371 + i * 12, 73 - height, 9, height)
    }
    text(c, 225, 77, speed, 66)
    text(c, 312, 72, 'KM/H', 29, '#c0cbd8')
    text(c, 762, 73, Math.round(car.rpm) + ' RPM', 39, accent)
  } else if (chassis.body === 'fastback') {
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * (1 + i / 40)
      const mark = i % 5 === 0,
        ink = i >= 34 ? '#fa6d36' : '#ffe6b4'
      const inner = mark ? 198 : 212
      c.strokeStyle = ink
      c.lineWidth = mark ? 5 : 3
      c.beginPath()
      c.moveTo(512 + inner * Math.cos(a), 254 + inner * Math.sin(a))
      c.lineTo(512 + 224 * Math.cos(a), 254 + 224 * Math.sin(a))
      c.stroke()
      if (mark) text(c, 512 + 177 * Math.cos(a), 261 + 177 * Math.sin(a), i / 5, 27, ink)
    }
    c.beginPath()
    c.arc(512, 254, 232, Math.PI, 2 * Math.PI)
    c.lineWidth = 4
    c.strokeStyle = '#927963'
    c.stroke()
    const angle = Math.PI * (1 + rpm)
    c.strokeStyle = '#ff4e21'
    c.lineWidth = 9
    c.beginPath()
    c.moveTo(512 + 131 * Math.cos(angle), 254 + 131 * Math.sin(angle))
    c.lineTo(512 + 231 * Math.cos(angle), 254 + 231 * Math.sin(angle))
    c.stroke()
  } else {
    c.beginPath()
    c.arc(512, 250, 217, Math.PI, Math.PI * 2)
    c.strokeStyle = '#1f2c37'
    c.lineWidth = 19
    c.stroke()
    for (let i = 0; i < 64; i++) {
      const a = Math.PI * (1 + i / 63)
      const outer = 221,
        inner = i % 8 ? 204 : 192
      c.strokeStyle = i > rpm * 64 ? '#354553' : i > 51 ? '#ff3e1e' : '#f9eacf'
      c.lineWidth = 6
      c.beginPath()
      c.moveTo(512 + inner * Math.cos(a), 250 + inner * Math.sin(a))
      c.lineTo(512 + outer * Math.cos(a), 250 + outer * Math.sin(a))
      c.stroke()
      if (i % 8 === 0) text(c, 512 + 175 * Math.cos(a), 259 + 175 * Math.sin(a), i / 8, 27, '#c5ced8')
    }
  }
  if (!flat) {
    text(c, 512, 235, speed, 158)
    text(c, 512, 278, 'KM/H', 34, '#c0cbd8')
  }
  if (fps) text(c, 83, 49, fps + ' FPS', 39, '#72edc4')
  text(c, 91, 102, race.trial ? 'TIME' : 'POS', 35, '#9babbf')
  text(c, 81, 185, race.trial ? 'TRIAL' : race.rank + ' / 6', 51)
  text(c, 68, 238, 'L' + Math.max(1, car.lap) + ' / ' + LAPS, 34, '#ff6926')
  text(c, 936, 101, 'GEAR', 36, '#9babbf')
  text(c, 936, 211, car.reverse ? 'R' : car.gear, 119, car.reverse || car.rpm > 6810 ? '#ff602e' : '#f1f3ea')
  text(c, 936, 257, race.auto ? 'AT' : 'MT', 35, '#ff6926')
  c.fillStyle = '#263544'
  c.fillRect(20, 299, 984, 3)
  text(c, 30, 364, lapClock(race), 50, '#ffffff', 'left')
  text(c, 990, 364, weather.label.toUpperCase(), 38, '#ccdae6', 'right')
  text(
    c,
    512,
    363,
    car.reverse
      ? 'REVERSE'
      : car.hand > 0.2
        ? 'HANDBRAKE'
        : car.damage > 0.16
          ? 'DAMAGE  ' + Math.round(car.damage * 100) + '%'
          : car.model.name.toUpperCase(),
    32,
    car.hand > 0.2 || car.damage > 0.16 ? '#ff501b' : '#bbc4cd',
  )
  for (const [x, v, ink] of [
    [30, car.brake, '#ff4028'],
    [540, car.gas, '#68e4c4'],
  ]) {
    c.fillStyle = '#253847'
    c.fillRect(x, 392, 450, 12)
    c.fillStyle = ink
    c.fillRect(x, 392, 450 * v, 12)
  }
  map.needsUpdate = true
}
function navigation(panel, race) {
  const { c, map } = panel,
    car = race.player
  c.fillStyle = '#101922'
  c.fillRect(0, 0, 576, 410)
  c.strokeStyle = '#20303c'
  c.lineWidth = 1
  for (let i = 0; i < 576; i += 32) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i, 410)
    c.moveTo(0, i)
    c.lineTo(576, i)
    c.stroke()
  }
  text(c, 27, 55, race.track.name.toUpperCase(), 43, '#fff', 'left')
  race.track.map(
    c,
    34,
    94,
    264,
    248,
    race.ghost ? [car.s, race.ghost.s] : race.cars.map((o) => o.s),
    '#95abbb',
    7,
  )
  const record = Math.min(car.best, race.trial?.best ?? race.record ?? Infinity)
  const best = Number.isFinite(record) ? clock(record) : '–:––.–––'
  text(c, 430, 121, 'BEST LAP', 31, '#afc4ce')
  text(c, 430, 175, best, 45)
  const delta = race.trial?.delta
  if (race.trial) {
    text(c, 430, 238, car.finished ? 'LAST LAP' : 'TO GHOST', 31, '#afc4ce')
    if (car.finished) text(c, 430, 288, clock(race.lastLap), 43)
    else text(c, 430, 288, delta == null ? '—' : gapText(delta), 43, gapColor(delta))
  } else {
    text(c, 430, 238, 'RACE TIME', 31, '#afc4ce')
    text(c, 430, 288, clock(race.time), 43, '#ff6529')
  }
  text(c, 430, 350, Math.round((clamp(car.s / race.track.length, 0, LAPS) * 100) / LAPS) + ' %', 32)
  map.needsUpdate = true
}

// The 9 and 3 o'clock grip centres and switch planes stay fixed for hand tracking.
function wheelTrim(model, leather, carbon) {
  const { body, race } = model.chassis
  const vintage = body === 'fastback',
    gt = body === 'bison',
    rally = body === 'vector'
  const flat = race || body === 'vela'
  const trimRoot = group()
  const color = new T.Color(model.accent).getHex()
  const top = { neunelf: 0.133, mustangGT: 0.148, maranello: 0.119, vela: 0.151 }[body] ?? RADIUS
  const bottom = flat ? top - 0.008 : RADIUS
  function loop(radius, z, mat, r) {
    const pts = Array.from({ length: 96 }, (_, i) => {
      const a = (i / 96) * 2 * Math.PI
      const x = Math.sin(a),
        y = Math.cos(a)
      const h = y > 0 ? top : bottom
      // Blend the edges into a flattened top and bottom with rounded corners.
      const ry = flat ? (y * h) / ((0.61 * x) ** 4 + y ** 4) ** 0.25 : RADIUS * y
      return V(radius * x, (ry * radius) / RADIUS, z)
    })
    mesh(trimRoot, new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 96, r, 10, true), mat)
  }
  loop(RADIUS, 0, vintage ? 0x68351b : leather, vintage ? 0.014 : 0.018)
  loop(RADIUS - 0.013, vintage ? 0.005 : 0.011, vintage ? silver : gt ? trim : color, 0.00165)
  if (!vintage) box(trimRoot, color, 0, top, 0, 0.018, 0.039, 0.037, 0.005)
  if (flat) {
    box(trimRoot, carbon, 0, 0, 0.002, 0.175, 0.133, 0.037, 0.017)
    for (const s of [-1, 1]) {
      const post = group(trimRoot, s * 0.055, -bottom * 0.61)
      post.rotation.z = s * 0.235
      box(post, carbon, 0, 0, 0, 0.027, bottom * 0.802, 0.017, 0.007)
      box(post, color, 0, 0, 0.01, 0.004, bottom * 0.695, 0.002)
      for (const y of [-0.038, 0.042]) {
        cyl(trimRoot, silver, s * 0.061, y, 0.022, 0.0045, 0.0045, 0.005, 6).rotation.x = Math.PI / 2
        cyl(trimRoot, black, s * 0.061, y, 0.025, 0.002, 0.002, 0.002, 6).rotation.x = Math.PI / 2
      }
      const dial = group(trimRoot, s * 0.042, -0.031, 0.026)
      cyl(dial, trim, 0, 0, 0, 0.016, 0.018, 0.014, 16).rotation.x = Math.PI / 2
      torus(dial, s > 0 ? color : silver, 0, 0, 0.008, 0.014, 0.0014, 24)
      box(dial, white, 0, 0.006, 0.009, 0.002, 0.012, 0.002).rotation.z = -s * 0.217
    }
    box(trimRoot, black, 0, 0.021, 0.022, 0.107, 0.068, 0.009, 0.004)
  } else {
    if (vintage) {
      for (const angle of [0, Math.PI * 0.635, -Math.PI * 0.635]) {
        const arm = group(trimRoot)
        arm.rotation.z = angle
        box(arm, silver, 0, -0.106, 0, 0.038, 0.129, 0.012, 0.005)
        for (let i = 0; i < 3; i++)
          cyl(arm, black, 0, -0.081 - i * 0.03, 0.006, 0.01 - i * 0.001, 0.01, 0.003, 20).rotation.x =
            Math.PI / 2
      }
      torus(trimRoot, silver, 0, 0, 0.027, 0.049, 0.004, 40)
    } else {
      for (const s of [-1, 1]) {
        const spread = gt ? 0.068 : 0.023
        pipe(
          trimRoot,
          gt ? silver : trim,
          [
            [s * 0.14, -0.018, 0.006],
            [s * 0.073, -0.041, 0.014],
            [s * spread, -0.102, 0.003],
            [s * spread, -Math.sqrt(RADIUS ** 2 - spread ** 2), 0],
          ],
          gt ? 0.006 : 0.012,
        )
        if (rally) box(trimRoot, silver, s * 0.023, -0.113, 0.016, 0.004, 0.094, 0.003)
      }
    }
    const hub = vintage ? 0.052 : 0.073
    cyl(trimRoot, vintage ? trim : leather, 0, 0, 0.011, hub, hub + 0.004, 0.036, 40).rotation.x = Math.PI / 2
    torus(trimRoot, gt || vintage ? silver : color, 0, 0, 0.031, 0.038, 0.002, 40)
    cyl(trimRoot, black, 0, 0, 0.031, 0.036, 0.036, 0.006, 40).rotation.x = Math.PI / 2
    const emblem = texture(256, 96, (c) => {
      c.textAlign = 'center'
      c.font = 'italic 900 78px sans-serif'
      c.fillStyle = model.accent
      c.fillText(vintage ? '429' : gt ? 'GT' : 'RS', 128, 76, 240)
    })
    plane(trimRoot, picture(emblem, { alphaTest: 0.47 }), 0, 0, 0.035, 0.06, 0.023)
    for (const s of [-1, 1])
      for (let i = 0; i < 19; i++) {
        const a = s * (0.143 + i * 0.055)
        box(
          trimRoot,
          vintage ? 0xdfb472 : 0x9a8f80,
          Math.sin(a) * 0.169,
          Math.cos(a) * 0.169,
          vintage ? 0.011 : 0.016,
          0.005,
          0.0015,
          0.0015,
        ).rotation.z = -a
      }
  }
  bake(trimRoot)
  if (flat) {
    const readout = panel(trimRoot, 0, 0.021, 0.027, 0.099, 0.06, 384)
    trimRoot.userData.update = (car) => {
      const { c, map } = readout
      c.fillStyle = '#080d11'
      c.fillRect(0, 0, 384, 240)
      for (let j = 0; j < 14; j++) {
        c.fillStyle = car.rpm < (j + 1) * 535 ? '#273644' : j < 8 ? '#58efb9' : j < 12 ? '#ffbf3b' : '#ff4322'
        c.fillRect(12 + j * 26, 13, 20, 19)
      }
      text(c, 94, 84, model.number ? '#' + model.number : 'R10', 42, model.accent)
      text(c, 94, 165, Math.round(Math.abs(car.speed) * 3.6), 89)
      text(c, 94, 208, 'KM/H', 32, '#92a7b3')
      text(c, 268, 194, car.reverse ? 'R' : car.gear, 182)
      map.needsUpdate = true
    }
  }
  return trimRoot
}

function createWheel(parent, leather, carbon) {
  const mount = group(parent, ...WHEEL.toArray())
  mount.rotation.x = TILT
  const wheel = group(mount)
  const keys = [],
    styles = new Map()
  let style
  for (const side of [-1, 1]) {
    const b = group(wheel)
    b.rotation.z = side * 0.095
    box(b, leather, side * 0.164, 0.016, 0.001, 0.04, 0.119, 0.041, 0.018).rotation.z = side * 0.12
    box(b, trim, side * 0.11, 0, 0, 0.119, 0.053, 0.024, 0.009)
    box(b, black, side * 0.112, 0.003, 0.014, 0.073, 0.043, 0.01, 0.004)
    if (side < 0) {
      const local = V(-0.112, 0.004, 0.029).applyQuaternion(b.quaternion)
      keys.push({ local, action: 'menu', radius: 0.016 })
      cyl(b, orange, -0.112, 0.004, 0.023, 0.014, 0.014, 0.01, 20).rotation.x = Math.PI / 2
      for (const y of [-0.001, 0.004, 0.009]) box(b, white, -0.112, y, 0.029, 0.014, 0.0016, 0.001)
    } else {
      for (let i = -1; i <= 1; i++) {
        const local = V(0.112 + i * 0.02, 0.004, 0.029).applyQuaternion(b.quaternion)
        const action = ['downshift', 'lights', 'upshift'][i + 1]
        keys.push({ local, action, radius: 0.0095 })
        const button = cyl(b, i ? trim : orange, 0.112 + i * 0.02, 0.004, 0.023, 0.007, 0.007, 0.01, 12)
        button.rotation.x = Math.PI / 2
        box(b, white, 0.112 + i * 0.02, 0.004, 0.029, 0.006, 0.001, 0.001)
        if (i === 1) box(b, white, 0.112 + i * 0.02, 0.004, 0.029, 0.001, 0.006, 0.001)
      }
    }
    box(wheel, silver, side * 0.134, 0.031, -0.032, 0.029, 0.111, 0.008, 0.004)
  }
  bake(wheel)
  const pad = new TouchPlane(),
    matrix = new T.Matrix4()
  function tap(g, action) {
    if (!g) {
      pad.reset()
      return
    }
    wheel.updateWorldMatrix(true, false)
    matrix.copy(wheel.matrixWorld).invert().multiply(parent.matrixWorld)
    matrix.elements[14] -= 0.029
    const { press } = pad.sample(g.hands, matrix, (x, y) =>
      keys.find((k) => Math.hypot(x - k.local.x, y - k.local.y) < k.radius),
    )
    if (press) {
      action(press.hit.action)
      g.pulse(press.i, 0.45, 35)
    }
  }
  function updateWheel(car) {
    if (style !== styles.get(car.model) || !style) {
      style?.removeFromParent()
      if (!styles.has(car.model)) styles.set(car.model, wheelTrim(car.model, leather, carbon))
      style = styles.get(car.model)
      wheel.add(style)
    }
    style.userData.update?.(car)
  }
  return { mount, wheel, tap, updateWheel }
}
export function makeHands(parent) {
  const joint = new T.SphereGeometry(1, 8, 6)
  const bone = new T.CylinderGeometry(1, 1, 1, 7)
  const cursor = new T.MeshBasicMaterial({ color: 0xd9e4ed, transparent: true, opacity: 0.83 })
  const glove = new T.MeshLambertMaterial({ color: 0x454954 })
  const colors = [0xd5e1ed, 0x53ffbe, 0xff882f, 0x525765]
  const obj = new T.Object3D(),
    up = V(0, 1, 0),
    dir = V()
  const links = []
  let index = 1
  for (const n of [4, 5, 5, 5, 5]) for (let k = 0; k < n; k++, index++) links.push([k ? index - 1 : 0, index])
  const hands = [0, 1].map((i) => {
    const balls = new T.InstancedMesh(joint, cursor, 28)
    const bones = new T.InstancedMesh(bone, glove, 24)
    balls.frustumCulled = bones.frustumCulled = false
    const handle = group(parent)
    const palm = group(parent)
    const side = i ? 1 : -1
    mesh(palm, new T.SphereGeometry(1, 18, 12), glove).scale.set(0.048, 0.061, 0.025)
    cyl(palm, black, 0, -0.045, 0, 0.037, 0.035, 0.038, 18)
    cyl(palm, orange, 0, -0.059, 0, 0.036, 0.036, 0.007, 18)
    for (const sign of [-1, 1]) {
      box(palm, black, 0, 0.005, sign * 0.019, 0.054, 0.051, 0.011, 0.005)
      for (let j = -1; j < 2; j++)
        box(palm, j === -1 ? orange : white, j * 0.01, 0.005, sign * 0.025, 0.005, 0.021, 0.002).rotation.z =
          -0.42
    }
    bake(palm)
    box(handle, glove, 0, -0.009, 0, 0.081, 0.112, 0.079, 0.032)
    box(handle, black, 0, -0.052, 0, 0.083, 0.031, 0.082, 0.015)
    box(handle, orange, 0, -0.048, 0, 0.085, 0.008, 0.084, 0.004)
    box(handle, trim, -side * 0.031, 0.018, 0.026, 0.031, 0.072, 0.036, 0.015).rotation.z = side * 0.51
    for (let j = 0; j < 4; j++)
      box(handle, black, -side * 0.009, 0.036 - j * 0.02, -0.026, 0.082, 0.019, 0.042, 0.009)
    bake(handle)
    parent.add(balls, bones)
    return { balls, bones, handle, palm }
  })
  return (g, cursorsOnly = false) => {
    for (let i = 0; i < 2; i++) {
      const { balls, bones, handle, palm } = hands[i],
        h = g?.hands[i],
        sample = h?.raw
      balls.visible = !!sample
      bones.visible = !cursorsOnly && !!sample?.joints
      handle.visible = !cursorsOnly && !!sample?.orientation
      palm.visible = !cursorsOnly && !!(sample?.joints?.[6] && sample.joints[21] && sample.joints[11])
      if (palm.visible) {
        const j = sample.joints
        palm.position.lerpVectors(j[0], j[11], 0.57)
        const y = dir.subVectors(j[11], j[0]).normalize()
        const z = V().subVectors(j[6], j[21]).cross(y).normalize()
        palm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(y, z), y, z))
      }
      if (!sample) continue
      const { p, joints, orientation } = sample
      if (orientation) {
        handle.position.copy(p)
        handle.quaternion.copy(orientation)
      }
      let cnt = 0
      const ball = (q, r, mode) => {
        obj.position.copy(q)
        obj.scale.setScalar(r)
        obj.updateMatrix()
        balls.setMatrixAt(cnt, obj.matrix)
        balls.setColorAt(cnt++, new T.Color(colors[mode]))
      }
      if (cursorsOnly || !joints || h.target || h.hover)
        ball(p, h.target ? 0.014 : 0.01, h.target ? 1 : h.hover ? 2 : 0)
      if (!joints && sample.tips) for (const point of sample.tips) if (point) ball(point, 0.008, 0)
      if (cursorsOnly && sample.tip) ball(sample.tip, 0.007, 0)
      if (joints && !cursorsOnly) {
        let n = 0
        for (const [a, b] of links) {
          if (!joints[a] || !joints[b]) continue
          dir.subVectors(joints[b], joints[a])
          obj.position.copy(joints[a]).lerp(joints[b], 0.5)
          const r = a === 0 ? 0.013 : b <= 4 ? 0.012 : 0.0095
          obj.scale.set(r, dir.length(), r)
          obj.quaternion.setFromUnitVectors(up, dir.normalize())
          obj.updateMatrix()
          bones.setMatrixAt(n++, obj.matrix)
          ball(joints[b], r + 0.0004, b === 9 ? (h.target ? 1 : 0) : 3)
        }
        bones.count = n
        bones.instanceMatrix.needsUpdate = true
      }
      balls.count = cnt
      balls.instanceMatrix.needsUpdate = balls.instanceColor.needsUpdate = true
    }
  }
}

export function cockpit(rig) {
  const eye = group(rig, -0.345, 1.172, 0.22),
    shell = group(eye)
  const leather = new T.MeshStandardMaterial({
    map: photo('leather_white_diff'),
    normalMap: photo('leather_white_nor_gl', false),
    normalScale: new T.Vector2(0.375, 0.375),
    color: 0x353639,
    roughness: 0.71,
  })
  const weave = texture(128, 128, (c) => {
    c.fillStyle = '#131518'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        c.fillStyle = (i + j) % 4 < 2 ? '#303137' : '#22252a'
        c.fillRect(i * 8, j * 8, 7, 8)
      }
  })
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(8, 3)
  const carbon = new T.MeshStandardMaterial({ map: weave, roughness: 0.32, metalness: 0.31 })
  // Painted door sills and windscreen frame.
  const sill = bodyPaint(0xf94513)
  const glazing = reflective(
    new T.MeshStandardMaterial({
      color: 0xbad6ef,
      metalness: 0.55,
      roughness: 0.11,
      transparent: true,
      opacity: 0.073,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    0.83,
  )
  const panes = []
  function windowPane(panel, x, y, z, w, h, rx = 0, ry = 0) {
    const pane = plane(eye, glazing, x, y, z, w, h)
    pane.rotation.set(rx, ry, 0)
    windowUV(pane, panel, (u, v) => [ry > 0 ? 1 - u : u, v])
    const marks = pane.clone()
    marks.renderOrder = 2
    eye.add(marks)
    panes.push(marks)
  }
  windowPane('front', 0.346, 0.044, -0.765, 1.744, 0.652, 0.67)
  windowPane('rear', 0.346, 0.044, 1.031, 1.65, 0.571)
  for (const s of [-1, 1]) {
    const x = 0.346 + s * 0.842
    pipe(
      shell,
      charcoal,
      [
        [x, -0.21, -0.908],
        [x - s * 0.06, 0.048, -0.622],
        [x - s * 0.135, 0.28, -0.289],
        [x - s * 0.151, 0.318, 0.04],
      ],
      0.055,
      12,
    )
    pipe(
      shell,
      black,
      [
        [x - s * 0.015, -0.203, -0.885],
        [x - s * 0.092, 0.031, -0.579],
        [x - s * 0.162, 0.27, -0.245],
      ],
      0.023,
    )
    box(shell, leather, x, -0.556, 0.072, 0.118, 0.795, 1.891, 0.053)
    box(shell, black, x - s * 0.087, 0.303, 0.314, 0.151, 0.094, 1.276, 0.033)
    box(shell, black, x - s * 0.028, -0.843, -0.135, 0.173, 0.218, 1.881, 0.038)
    box(shell, carbon, x - s * 0.042, -0.249, 0.063, 0.081, 0.082, 1.492, 0.014)
    box(shell, silver, x - s * 0.074, -0.298, -0.018, 0.026, 0.026, 0.833, 0.009)
    box(shell, charcoal, x - s * 0.095, -0.421, 0.164, 0.066, 0.094, 0.592, 0.027)
    box(shell, black, x, 0.045, 0.506, 0.126, 0.653, 0.128, 0.045)
    windowPane(s < 0 ? 'left' : 'right', x, 0.044, -0.153, 1.43, 0.471, 0, (s * Math.PI) / 2)
  }
  box(shell, leather, 0.352, 0.368, 0.288, 1.583, 0.111, 1.497, 0.051)
  box(shell, black, 0.335, -1.03, 0.134, 1.83, 0.21, 2.7)
  box(shell, charcoal, 0.346, -0.719, -1.033, 1.77, 0.538, 0.193)
  box(shell, charcoal, 0.346, -0.563, 1.009, 1.86, 0.782, 0.228)
  // Open rear window, parcel shelf and quarter panels visible in the glass.
  box(shell, black, 0.346, 0.337, 1.04, 1.79, 0.118, 0.16, 0.034)
  box(shell, black, 0.346, -0.378, 1.223, 1.695, 0.102, 0.479, 0.033)
  box(shell, black, 0.346, -0.162, 0.859, 1.57, 0.049, 0.38, 0.018)
  for (const s of [-1, 1]) {
    box(shell, charcoal, 0.346 + s * 0.796, 0.046, 0.97, 0.183, 0.589, 0.317, 0.038)
    box(shell, sill, 0.346 + s * 0.841, -0.355, 1.162, 0.213, 0.422, 1.54, 0.079)
    box(shell, sill, 0.346 + s * 0.892, -0.35, 0.025, 0.084, 0.393, 1.307, 0.038)
  }
  const seats = group(eye),
    decks = group(rig)
  const rail = group(eye)
  rail.position.copy(seatHandle(-1))
  rail.position.x -= 0.032
  box(rail, black, 0, 0, 0, 0.028, 0.356, 0.075, 0.012)
  box(rail, silver, 0.015, 0, 0, 0.004, 0.31, 0.006)
  for (let i = -3; i <= 3; i++) box(rail, white, 0.015, i * 0.05, 0.015, 0.004, 0.003, 0.015)
  bake(rail)
  const handle = group(eye)
  const indicator = new T.MeshBasicMaterial({ color: 0xff6617 })
  box(handle, charcoal, 0, 0, 0, 0.055, 0.048, 0.137, 0.015)
  box(handle, indicator, 0.013, 0.006, 0, 0.036, 0.04, 0.109, 0.012)
  for (const z of [-0.022, 0, 0.022]) box(handle, black, 0.012, 0.026, z, 0.022, 0.002, 0.005)
  for (const x of [0, 0.709]) {
    box(seats, leather, x, -0.652, 0.154, 0.508, 0.139, 0.589, 0.058)
    box(seats, leather, x, -0.344, 0.382, 0.485, 0.662, 0.136, 0.065).rotation.x = 0.186
    box(seats, leather, x, 0.016, 0.464, 0.297, 0.233, 0.152, 0.069)
    for (const s of [-1, 1])
      box(seats, leather, x + s * 0.204, -0.361, 0.304, 0.086, 0.491, 0.16, 0.042).rotation.x = 0.207
  }
  bake(seats)
  box(shell, leather, 0.352, -0.406, -0.917, 1.685, 0.38, 0.641, 0.083).rotation.x = -0.103
  box(shell, carbon, 0.352, -0.288, -0.636, 1.611, 0.142, 0.118, 0.031)
  box(shell, trim, 0.352, -0.347, -0.574, 1.58, 0.013, 0.028, 0.005)
  const piping = new T.MeshBasicMaterial({ side: T.DoubleSide })
  box(shell, piping, 0.352, -0.337, -0.564, 1.55, 0.004, 0.01)
  box(shell, leather, 0, -0.197, -0.752, 0.568, 0.248, 0.199, 0.047)
  box(shell, black, 0, -0.181, -0.648, 0.543, 0.206, 0.032, 0.014)
  const speedo = panel(eye, 0, -0.175, -0.617, 0.519, 0.198, 1024)
  speedo.screen.rotation.x = -0.113
  for (const x of [-0.369, 0.707, 1.015]) {
    box(shell, black, x, -0.264, -0.57, 0.186, 0.081, 0.04, 0.018)
    for (let i = -2; i <= 2; i++) box(shell, trim, x, -0.263 + i * 0.013, -0.545, 0.152, 0.006, 0.019)
    box(shell, silver, x, -0.264, -0.53, 0.031, 0.011, 0.009)
  }
  const consoleGroup = group(eye, 0.418, -0.247, -0.542)
  consoleGroup.rotation.set(-0.26, -0.304, -0.06, 'YXZ')
  box(consoleGroup, black, 0, 0, 0, 0.274, 0.197, 0.028, 0.013)
  const nav = panel(consoleGroup, 0, 0, 0.016, 0.25, 0.17, 576)
  const controls = switches(consoleGroup)
  box(shell, carbon, 0.343, -0.563, -0.075, 0.226, 0.219, 0.917, 0.056)
  box(shell, trim, 0.302, -0.457, -0.312, 0.147, 0.021, 0.172, 0.009)
  box(shell, black, 0.302, -0.445, -0.312, 0.061, 0.009, 0.15, 0.003)
  for (const s of [-1, 1]) {
    box(shell, white, 0.352, -0.443, -0.312 + s * 0.059, 0.016, 0.002, 0.003)
    if (s === -1) box(shell, white, 0.352, -0.443, -0.371, 0.003, 0.002, 0.016)
  }
  const shifter = group(eye, STICK.x, STICK.y - 0.089, STICK.z)
  cyl(shifter, silver, 0, 0.041, 0, 0.01, 0.014, 0.095)
  cyl(shifter, leather, 0, 0.093, 0, 0.029, 0.024, 0.06, 24)
  cyl(shifter, silver, 0, 0.125, 0, 0.024, 0.029, 0.008, 24)
  cyl(shifter, orange, 0, 0.131, 0, 0.012, 0.012, 0.004)
  const brake = group(eye, LEVER.x, LEVER.y - 0.069, LEVER.z + 0.173)
  rod(brake, black, V(), V(0, 0.067, -0.205), 0.019)
  rod(brake, trim, V(0, 0.048, -0.14), V(0, 0.071, -0.214), 0.022)
  box(brake, silver, 0, 0.073, -0.217, 0.031, 0.028, 0.023, 0.009)
  bake(shell)
  bake(brake)
  bake(shifter)
  const { mount, wheel, tap, updateWheel } = createWheel(eye, leather, carbon)
  for (const part of [shell, seats, wheel]) part.traverse((o) => {
    if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) o.receiveShadow = true
  })
  const gloves = group(eye)
  const hands = makeHands(gloves)
  const views = mirrors(eye, [seats, decks])
  const suit = group(eye)
  const legs = driver(suit)
  const upper = torso(suit, photo('balaclava'))
  const room = passthrough(eye)
  const dampers = suspension(views.mirror)
  const chase = group(rig)
  chase.visible = false
  const finish = group(rig)
  finish.visible = false
  let angle = 0
  const readouts = group(chase)
  const strip = panel(readouts, 0, 0.7, -2.35, 1.792, 0.24, 896)
  strip.screen.material.transparent = true
  strip.screen.material.depthWrite = false
  // Carry rain streaks and speed lines with the viewer. The wet glass
  // and wipers stay in the cockpit.
  const air = group(eye)
  const cues = group(eye)
  const hud = panel(cues, 0, 0.018, -1.26, 0.74, 0.212, 1024)
  hud.screen.material.transparent = true
  hud.screen.material.depthWrite = false
  hud.screen.renderOrder = 5
  // Keep the road ahead clear even when the time trial delta is always visible.
  const badge = panel(cues, 0.254, -0.036, -0.931, 0.296, 0.061, 512)
  badge.screen.rotation.y = -0.26
  badge.screen.material.transparent = true
  badge.screen.material.depthWrite = false
  let prev = '',
    hint = ''
  function announce(line, info) {
    if (prev === line + info) return
    prev = line + info
    hud.screen.visible = !!prev
    const { c, map } = hud
    c.clearRect(0, 0, 1024, 300)
    c.fillStyle = '#0c111be6'
    c.beginPath()
    c.roundRect(16, 24, 992, 239, 24)
    c.fill()
    c.fillStyle = '#ff5a1b'
    c.fillRect(58, 62, 7, 152)
    text(c, 512, 142, line, 94)
    text(c, 512, 213, info, 39, '#ffba87')
    map.needsUpdate = true
  }
  hud.screen.visible = false
  badge.screen.visible = false
  let interval = 0
  return {
    eye,
    air,
    chase,
    finish,
    setView(viewer, chassis) {
      chase.visible = viewer === chase
      finish.visible = viewer === finish
      eye.visible = decks.visible = viewer === eye
      chase.position.set(0, 2.7, chassis.halfLength + 3.55)
      angle = -2.35
      const driving = chase.visible ? chase : eye
      driving.add(air)
      const overlay = chase.visible ? readouts : viewer
      overlay.add(cues)
      const handSpace = finish.visible ? finish : eye
      handSpace.add(gloves)
      cues.scale.setScalar(chase.visible ? 2 : 1)
      cues.position.y = chase.visible ? 0.22 : 0
      hud.screen.scale.setScalar(1)
      hud.screen.position.y = 0.018
      interval = 0
      return viewer
    },
    setCar(next, cracks) {
      interval = 0
      decks.clear().add(next)
      for (const pane of panes) pane.material = cracks
    },
    nearControls: controls.near,
    grabMirrors: views.grab,
    resetMirrors: views.reset,
    room,
    announce,
    update(dt, race, weather, input, g, phase, simTime, settings, action, body, pose) {
      const c = race.player
      race.track.pose(c, rig)
      this.updateCues(race, weather, input, g, phase, settings)
      if (finish.visible) {
        // Orbit the stationary car. Only the mount moves, so both
        // headset eyes keep their tracked offsets and can still look around.
        const vr = !!g
        if (settings.motion) angle += dt * (vr ? 0.19 : 0.39)
        // Rise above the verge and leave room for the full car under a steeper lens.
        const clearance = race.track.width - Math.abs(c.road.offset)
        const radius = clamp(clearance + 0.6, 1.4, vr ? 4.4 : 5.12)
        const distance = vr ? 5.35 : 6.5 + 0.3 * (5.12 - radius)
        const height = Math.sqrt(distance ** 2 - radius ** 2)
        finish.position.set(Math.sin(angle) * radius, 0.65 + height, Math.cos(angle) * radius)
        finish.rotation.set((vr ? 0.15 : -0.09) - Math.atan2(height, radius), angle, 0, 'YXZ')
        // Put results above the car in VR and along the lower edge on Web.
        const halfHeight = vr ? 0 : -hud.screen.position.z * Math.tan(T.MathUtils.degToRad(pose.fov / 2))
        hud.screen.position.y = vr ? 0.5 : -0.8 * halfHeight
        hud.screen.scale.setScalar(vr ? 1 : Math.min(halfHeight * 1.85, halfHeight * pose.aspect * 2.4))
        hands(g)
        return
      }
      interval -= dt
      const refresh = interval <= 0
      if (refresh) interval = 1 / 25
      if (chase.visible) {
        // Fit the timing strip and driving cues inside a narrow Web viewport.
        readouts.position.z = Math.min(0, 2 - 1.21 / (pose.aspect ?? 1))
        if (refresh) chaseInstruments(strip, race)
        return
      }
      dampers(rig, c, dt, settings)
      sill.color.setHex(settings.carColor ?? c.model.color)
      piping.color.set(c.model.accent)
      views.paint.color.copy(sill.color)
      const pad = g?.controller
      rail.visible = handle.visible = !!g && !pad
      if (handle.visible) {
        const drag = g.seatGrab ? g.height - g.seatGrab.height : 0
        rail.position.y = seatHandle(drag - 1).y
        handle.position.copy(seatHandle(g.height + drag))
        indicator.color.setHex(g.seatGrab ? 0x53ffbe : g.hands[0].hover === 'seat' ? 0xffca63 : 0xff6617)
      }
      const tracked = pad && phase === 'race' && !g.rim ? null : g
      controls.update(phase === 'race' && !pad ? g : null, race, eye, action, dt)
      eye.position.x = -0.345 + c.hit * c.impactSide * Math.sin(simTime * 58) * 0.009
      eye.position.y = 1.172 + c.hit * Math.sin(simTime * 49) * 0.012
      wheel.rotation.z = g && (!pad || g.steeringRim) ? -g.angle : -wheelAngle(pad ? input.steer : c.steer)
      mount.position.z =
        WHEEL.z +
        (pad || settings.stickThrottle
          ? 0
          : g
            ? clamp(g.headZ, -0.05, 0.08) - g.travel
            : -0.048 * (input.gas - input.brake))
      tap(phase === 'race' && !pad ? tracked : null, action)
      shifter.rotation.x =
        -(g && !pad
          ? g.stick
          : settings.stickThrottle && !pad
            ? input.gas - input.brake
            : c.cut > 0
              ? Math.sin(c.cut * 19)
              : 0) * 0.61
      brake.rotation.x = input.hand * 0.69
      const real = settings.room && settings.roomBody
      suit.visible = !real
      hands(tracked, real && phase === 'race')
      if (!real) upper(tracked, pose, c, wheel.rotation.z, mount.position.z, simTime, dt, settings.motion)
      const preview = phase === 'ready' || race.time < 0
      const trigger = (i) => g?.hands[i].raw?.mirrorTrigger ? 0 : g?.hands[i].raw?.buttons?.[0]?.value || 0
      const brakeFoot = preview ? Math.max(input.pull || 0, trigger(0), input.pedalBrake || 0) : c.brake
      const gasFoot = preview ? Math.max(input.gas, trigger(1)) : c.gas
      legs(c, dt, simTime, settings.bodyPose ? body : null, brakeFoot, gasFoot)
      if (refresh) {
        updateWheel(c)
        instruments(speedo, race, weather, settings.showFPS && settings.fps)
        navigation(nav, race)
      }
    },
    updateCues(race, weather, input, g, phase, settings) {
      const c = race.player
      const diff = c.h - c.road.h
      const pad = g?.controller
      const grip = pad || g?.hands.some((h) => h.target === 'wheel')
      const hover = g?.hands[1]?.target
      let msg = c.reverse
        ? c.stopped
          ? pad
            ? 'R   /   L TRIGGER TO BACK UP'
            : 'R   /   PULL TO BACK UP'
          : pad
            ? 'R   /   R TRIGGER TO BRAKE'
            : 'R   /   PUSH TO BRAKE'
        : c.reverseHold > 0
          ? 'HOLD FOR REVERSE'
          : phase === 'race' && race.time > 1 && g && !grip && hover !== 'stick'
            ? 'GRIP THE WHEEL'
            : hover === 'stick'
              ? settings.stickThrottle
                ? 'PUSH GAS   /   PULL BRAKE'
                : c.stopped
                  ? 'PULL FOR REVERSE'
                  : race.auto
                    ? 'PULL TO BRAKE'
                    : 'PUSH  +     /     PULL  −'
              : input.hand > 0.15
                ? 'HANDBRAKE'
                : !race.auto && c.rpm > 6750 && c.gear < c.model.ratios.length - 1
                  ? 'SHIFT UP'
                  : Math.abs(c.speed) > 3 && Math.cos(diff) < -0.45
                    ? 'WRONG WAY'
                    : ''
      const guide = settings.cornerGuide && race.advice
      let ink = '#ffae79',
        turn = ''
      if (pad && !g.pads.every(Boolean)) msg = 'CONNECT BOTH CONTROLLERS'
      else if (c.airborne) msg = 'AIR   ' + c.elevation.toFixed(1) + ' M'
      else if (c.loopPitch) msg = 'LOOP'
      else if (guide && (!msg || msg === 'SHIFT UP')) {
        turn = guide.direction
        msg = (guide.brake ? 'BRAKE' : turn) + '   /   ' + guide.speed + ' KM/H'
        ink = guide.brake ? '#ff725b' : '#f6f7fa'
      } else if (c.boost > 0) msg = 'TURBO   ' + Math.round((c.boost * 100) / 1.38) + '%'
      else if (!msg && race.lastLap && race.time - c.split < 3) {
        msg = 'LAP 1   /   ' + clock(race.lastLap)
        ink = '#64edc4'
      } else if (!msg && c.draft > 0.18) {
        msg = 'SLIPSTREAM'
        ink = '#64edc4'
      } else if (!msg && race.trial?.delta != null) {
        msg = 'GHOST   /   ' + gapText(race.trial.delta)
        ink = gapColor(race.trial.delta)
      } else if (!msg && c.dirt > 0.45)
        msg = weather.ice ? 'ICE' : weather.snow > 0.4 ? 'SNOW   /   GRAVEL' : weather.wet > 0.4 ? 'WET GRAVEL' : 'GRAVEL'
      if (phase !== 'race' || c.finished) msg = ''
      if (hint !== turn + msg) {
        hint = turn + msg
        drivingCue(badge, msg, ink, turn)
      }
      if (phase === 'ready') announce('', '')
      else if (phase === 'pause') announce(g ? '' : 'PAUSED', g ? '' : 'P   /   Resume race')
      else if (phase === 'finish')
        announce(
          race.trial
            ? (race.trial.improved ? 'NEW BEST   ' : 'BEST LAP   ') + clock(c.best)
            : (race.rank === 1 ? 'VICTORY' : 'FINISH') + '   ' + race.rank + ' / ' + race.cars.length,
          (race.trial ? 'Time trial' : clock(c.finished)) +
            '    •    ' +
            (pad ? 'A to retry' : g ? 'Select Retry to race again' : 'Enter to race again'),
        )
      else if (race.time < 0.78)
        announce(
          race.time <= 0 ? String(Math.ceil(-race.time)) : 'GO',
          race.track.name.toUpperCase() +
            '   /   ' +
            (race.trial ? 'TIME TRIAL' : race.difficulty.toUpperCase()) +
            '   /   ' +
            LAPS +
            ' LAPS',
        )
      else announce('', '')
    },
    reflect: views.reflect,
    pick(ray) {
      return controls.buttons.find((b) => ray.intersectObject(b.face, false).length)?.action
    },
  }
}
