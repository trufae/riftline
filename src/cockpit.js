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
import { driver, torso } from './driver.js'
import { passthrough } from './passthrough.js'
import { reflective, bodyPaint } from './reflection.js'
import { clamp } from './track.js'
import { STICK, LEVER, WHEEL, TILT, RADIUS } from './controls.js'
import { LAPS } from './race.js'
import { TouchPlane } from './touch.js'

const charcoal = 0x191b21,
  trim = 0x383c46,
  black = 0x090c10,
  silver = 0x939ba1,
  orange = 0xf4501c
const white = glow(0xfaf1d9)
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
function instruments(panel, race, weather) {
  const { c, map } = panel,
    car = race.player
  c.fillStyle = '#070d13'
  c.fillRect(0, 0, 1024, 480)
  c.beginPath()
  c.arc(512, 250, 217, Math.PI, Math.PI * 2)
  c.strokeStyle = '#1f2c37'
  c.lineWidth = 19
  c.stroke()
  const rpm = car.rpm / 8000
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
  text(c, 512, 235, Math.round(Math.abs(car.speed) * 3.6), 158)
  text(c, 512, 278, 'KM/H', 34, '#c0cbd8')
  text(c, 91, 102, 'POS', 35, '#9babbf')
  text(c, 73, 185, race.rank + ' / 6', 51)
  text(c, 68, 238, 'L' + Math.max(1, car.lap) + ' / ' + LAPS, 34, '#ff6926')
  text(c, 936, 101, 'GEAR', 36, '#9babbf')
  text(c, 936, 211, car.reverse ? 'R' : car.gear, 119, car.reverse || car.rpm > 6810 ? '#ff602e' : '#f1f3ea')
  text(c, 936, 257, race.auto ? 'AT' : 'MT', 35, '#ff6926')
  c.fillStyle = '#263544'
  c.fillRect(20, 299, 984, 3)
  text(c, 30, 364, clock(race.time - car.split), 50, '#ffffff', 'left')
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
          : 'R I F T L I N E',
    34,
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
    race.cars.map((o) => o.s),
    '#95abbb',
    7,
  )
  const record = Math.min(car.best, race.record ?? Infinity)
  const best = Number.isFinite(record) ? clock(record) : '–:––.–––'
  text(c, 430, 121, 'BEST LAP', 31, '#afc4ce')
  text(c, 430, 175, best, 45)
  text(c, 430, 238, 'RACE TIME', 31, '#afc4ce')
  text(c, 430, 288, clock(race.time), 43, '#ff6529')
  text(c, 430, 350, Math.round((clamp(car.s / race.track.length, 0, LAPS) * 100) / LAPS) + ' %', 32)
  map.needsUpdate = true
}

function createWheel(parent, leather) {
  const mount = group(parent, ...WHEEL.toArray())
  mount.rotation.x = TILT
  const wheel = group(mount)
  const keys = []
  torus(wheel, leather, 0, 0, 0, RADIUS, 0.018, 72)
  torus(wheel, 0x87513d, 0, 0, 0.011, RADIUS - 0.013, 0.0017, 64)
  for (const side of [-1, 1]) {
    const b = group(wheel)
    b.rotation.z = side * 0.095
    box(b, leather, side * 0.164, 0.016, 0.001, 0.04, 0.119, 0.041, 0.018).rotation.z = side * 0.12
    box(b, trim, side * 0.11, 0, 0, 0.119, 0.053, 0.024, 0.009)
    box(b, black, side * 0.112, 0.003, 0.014, 0.073, 0.043, 0.01, 0.004)
    for (let i = -1; i <= 1; i++) {
      const local = V(side * 0.112 + i * 0.02, 0.004, 0.029).applyQuaternion(b.quaternion)
      const action = (side < 0 ? ['lower', 'menu', 'raise'] : ['downshift', 'lights', 'upshift'])[i + 1]
      keys.push({ local, action })
      const button = cyl(b, i ? trim : orange, side * 0.112 + i * 0.02, 0.004, 0.023, 0.007, 0.007, 0.01, 12)
      button.rotation.x = Math.PI / 2
      box(b, white, side * 0.112 + i * 0.02, 0.004, 0.029, 0.006, 0.001, 0.001)
      if (i === 1) box(b, white, side * 0.112 + i * 0.02, 0.004, 0.029, 0.001, 0.006, 0.001)
    }
    pipe(
      wheel,
      silver,
      [
        [side * 0.155, -0.011, 0.012],
        [side * 0.088, -0.028, 0.018],
        [side * 0.046, -0.074, 0.02],
        [side * 0.034, -0.164, 0.002],
      ],
      0.006,
    )
    box(wheel, trim, side * 0.029, -0.102, 0.003, 0.024, 0.138, 0.016, 0.006).rotation.z = side * 0.136
    box(wheel, silver, side * 0.134, 0.031, -0.032, 0.029, 0.111, 0.008, 0.004)
  }
  for (const [r, z, d, m] of [
    [0.078, 0.011, 0.04, black],
    [0.071, 0.029, 0.018, leather],
    [0.038, 0.039, 0.004, trim],
    [0.034, 0.042, 0.005, black],
  ]) {
    cyl(wheel, m, 0, 0, z, r, r, d, 36).rotation.x = Math.PI / 2
  }
  for (let i = -1; i < 2; i++)
    box(wheel, i === -1 ? orange : white, i * 0.011, 0, 0.046, 0.006, 0.028, 0.002).rotation.z = -0.42
  box(wheel, orange, 0, RADIUS, 0, 0.019, 0.04, 0.039, 0.005)
  for (const s of [-1, 1])
    for (let i = 0; i < 18; i++) {
      const a = s * (0.158 + i * 0.06)
      box(
        wheel,
        0xab694d,
        Math.sin(a) * 0.168,
        Math.cos(a) * 0.168,
        0.016,
        0.005,
        0.0015,
        0.0015,
      ).rotation.z = -a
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
      keys.find((k) => Math.hypot(x - k.local.x, y - k.local.y) < 0.0095),
    )
    if (press) {
      action(press.hit.action)
      g.pulse(press.i, 0.45, 35)
    }
  }
  return { mount, wheel, tap }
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
  // Bonnet, wheel wells and windscreen frame.
  const bonnet = bodyPaint(0xf94513)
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
  plane(eye, glazing, 0.346, 0.044, -0.765, 1.744, 0.652).rotation.x = 0.67
  plane(eye, glazing, 0.346, 0.044, 1.031, 1.65, 0.571)
  const stripes = group(eye)
  const lacquer = new T.MeshStandardMaterial({ metalness: 0.03, roughness: 0.47 })
  const bands = [-1, 1].map((s) => box(stripes, lacquer, 0, -0.304, -1.62, 1, 0.005, 1.278))
  for (const band of bands) band.rotation.x = 0.062
  const scoop = group(eye, 0.34, -0.255, -1.77)
  box(scoop, charcoal, 0, 0, 0, 0.469, 0.115, 0.541, 0.041).rotation.x = 0.16
  box(scoop, black, 0, -0.011, 0.259, 0.412, 0.048, 0.03, 0.013)
  box(shell, bonnet, 0.34, -0.394, -1.621, 1.81, 0.171, 1.395, 0.079).rotation.x = 0.062
  for (const s of [-1, 1]) {
    const x = 0.346 + s * 0.842
    box(shell, bonnet, x, -0.318, -1.566, 0.17, 0.126, 1.29, 0.061).rotation.x = 0.063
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
    plane(eye, glazing, x, 0.044, -0.153, 1.43, 0.471).rotation.y = (s * Math.PI) / 2
  }
  box(shell, leather, 0.352, 0.368, 0.288, 1.583, 0.111, 1.497, 0.051)
  box(shell, black, 0.335, -1.03, 0.134, 1.83, 0.21, 2.7)
  box(shell, charcoal, 0.346, -0.719, -1.033, 1.77, 0.538, 0.193)
  box(shell, charcoal, 0.346, -0.563, 1.009, 1.86, 0.782, 0.228)
  // Open rear window, parcel shelf and quarter panels visible in the glass.
  box(shell, black, 0.346, 0.337, 1.04, 1.79, 0.118, 0.16, 0.034)
  box(shell, bonnet, 0.346, -0.254, 1.518, 1.78, 0.13, 0.881, 0.047)
  box(shell, black, 0.346, -0.162, 0.859, 1.57, 0.049, 0.38, 0.018)
  for (const s of [-1, 1]) {
    box(shell, charcoal, 0.346 + s * 0.796, 0.046, 0.97, 0.183, 0.589, 0.317, 0.038)
    box(shell, bonnet, 0.346 + s * 0.841, -0.355, 1.162, 0.213, 0.422, 1.54, 0.079)
    box(shell, bonnet, 0.346 + s * 0.892, -0.35, 0.025, 0.084, 0.393, 1.307, 0.038)
  }
  for (const x of [0, 0.709]) {
    box(shell, leather, x, -0.652, 0.154, 0.508, 0.139, 0.589, 0.058)
    box(shell, leather, x, -0.344, 0.382, 0.485, 0.662, 0.136, 0.065).rotation.x = 0.186
    box(shell, leather, x, 0.016, 0.464, 0.297, 0.233, 0.152, 0.069)
    for (const s of [-1, 1])
      box(shell, leather, x + s * 0.204, -0.361, 0.304, 0.086, 0.491, 0.16, 0.042).rotation.x = 0.207
  }
  box(shell, leather, 0.352, -0.382, -0.917, 1.685, 0.38, 0.641, 0.083)
  box(shell, carbon, 0.352, -0.288, -0.636, 1.611, 0.142, 0.118, 0.031)
  box(shell, trim, 0.352, -0.347, -0.574, 1.58, 0.013, 0.028, 0.005)
  box(shell, glow(0xf05224), 0.352, -0.337, -0.564, 1.55, 0.004, 0.01)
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
  const { mount, wheel, tap } = createWheel(eye, leather)
  const hands = makeHands(eye)
  const views = mirrors(eye)
  const suit = group(eye)
  const legs = driver(suit)
  const upper = torso(suit)
  const room = passthrough(eye)
  const dampers = suspension(views.mirror)
  const hud = panel(eye, 0, 0.018, -1.26, 0.74, 0.212, 1024)
  hud.screen.material.transparent = true
  hud.screen.material.depthWrite = false
  hud.screen.renderOrder = 5
  const badge = panel(eye, 0, -0.076, -0.931, 0.335, 0.06, 512)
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
    nearControls: controls.near,
    grabMirrors: views.grab,
    resetMirrors: views.reset,
    room,
    announce,
    update(dt, race, weather, input, g, phase, simTime, settings, action, body, head) {
      const c = race.player
      race.track.pose(c, rig)
      const diff = c.h - c.road.h
      dampers(rig, c, dt, settings)
      bonnet.color.setHex(settings.carColor ?? c.model.color)
      scoop.visible = c.model.photo === 'boss'
      stripes.visible = !!c.model.bands
      if (stripes.visible) {
        const [inner, outer] = c.model.bands
        lacquer.color.setHex(c.model.stripe)
        bands.forEach((band, i) => {
          band.position.x = 0.34 + (i - 0.5) * (outer + inner)
          band.scale.x = outer - inner
        })
      }
      views.paint.color.copy(bonnet.color)
      controls.update(phase === 'race' || phase === 'finish' ? g : null, race, eye, action, dt)
      eye.position.x = -0.345 + c.hit * c.impactSide * Math.sin(simTime * 58) * 0.009
      eye.position.y = 1.172 + c.hit * Math.sin(simTime * 49) * 0.012
      wheel.rotation.z = g ? -g.angle : -c.steer * 1.35
      mount.position.z =
        WHEEL.z +
        (settings.stickThrottle
          ? 0
          : g
            ? clamp(g.headZ, -0.05, 0.08) - g.travel
            : -0.048 * (input.gas - input.brake))
      tap(phase === 'race' ? g : null, action)
      shifter.rotation.x =
        -(g
          ? g.stick
          : settings.stickThrottle
            ? input.gas - input.brake
            : c.cut > 0
              ? Math.sin(c.cut * 19)
              : 0) * 0.61
      brake.rotation.x = input.hand * 0.69
      const real = settings.room && settings.roomBody
      suit.visible = !real
      hands(g, real && phase === 'race')
      if (!real) upper(g, head, c, wheel.rotation.z, mount.position.z, simTime)
      const preview = phase === 'ready' || race.time < 0
      const trigger = (i) => g?.hands[i].raw?.buttons?.[0]?.value || 0
      const brakeFoot = preview ? Math.max(input.pull || 0, trigger(0), input.pedalBrake || 0) : c.brake
      const gasFoot = preview ? Math.max(input.gas, trigger(1)) : c.gas
      legs(c, dt, simTime, settings.bodyPose ? body : null, brakeFoot, gasFoot)
      interval -= dt
      if (interval <= 0) {
        interval = 1 / 25
        instruments(speedo, race, weather)
        navigation(nav, race)
      }
      const grip = g?.hands.some((h) => h.target === 'wheel')
      const hover = g?.hands[1]?.target
      let msg = c.reverse
        ? c.stopped
          ? 'R   /   PULL TO BACK UP'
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
      if (c.airborne) msg = 'AIR   ' + c.elevation.toFixed(1) + ' M'
      else if (c.boost > 0) msg = 'TURBO   ' + Math.round((c.boost * 100) / 1.38) + '%'
      else if (c.loopPitch) msg = 'LOOP'
      else if (!msg && c.dirt > 0.45)
        msg = weather.snow > 0.4 ? 'SNOW   /   GRAVEL' : weather.wet > 0.4 ? 'WET GRAVEL' : 'GRAVEL'
      if (phase !== 'race') msg = ''
      if (hint !== msg) {
        hint = msg
        badge.screen.visible = !!msg
        badge.c.clearRect(0, 0, 512, 110)
        badge.c.fillStyle = '#0a111bd9'
        badge.c.fillRect(0, 13, 512, 69)
        text(badge.c, 256, 64, msg, 46, '#ffae79')
        badge.map.needsUpdate = true
      }
      if (phase === 'ready') announce('', '')
      else if (phase === 'pause') announce(g ? '' : 'PAUSED', g ? '' : 'P   /   Resume race')
      else if (phase === 'finish')
        announce(
          'FINISH   ' + race.rank + ' / 6',
          clock(race.time) + '    •    ' + (g ? 'Grip both sides to race again' : 'Enter to race again'),
        )
      else if (race.time < 0.78)
        announce(
          race.time <= 0 ? String(Math.ceil(-race.time)) : 'GO',
          race.track.name.toUpperCase() +
            '   /   ' +
            race.difficulty.toUpperCase() +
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
