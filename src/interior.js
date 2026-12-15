import * as T from 'three'
import { group, mesh, cyl, torus, bake, picture, texture, V, glow } from './mesh.js'
import { TouchPlane } from './touch.js'
import { clamp } from './track.js'

export function switches(consoleGroup) {
  const actions = ['lights', 'high', 'gearMode', 'menu']
  const buttons = actions.map((action, i) => {
    const knob = group(consoleGroup, i === 3 ? 0.162 : (i - 1) * 0.081, -0.131, 0.024)
    cyl(knob, 0x161923, 0, 0, 0, 0.03, 0.03, 0.021, 28).rotation.x = Math.PI / 2
    const bulb = new T.MeshBasicMaterial({ color: 0x606a71 })
    torus(knob, bulb, 0, 0, 0.012, 0.026, 0.002)
    const map = texture(128, 128, (c) => {
      c.fillStyle = '#0a1119'
      c.fillRect(0, 0, 128, 128)
      c.font = i === 3 ? 'bold 26px sans-serif' : 'bold 34px sans-serif'
      c.textAlign = 'center'
      c.fillStyle = '#eef7ff'
      c.fillText(['LOW', 'HI', 'A/M', 'MENU'][i], 64, 83)
    })
    const face = mesh(knob, new T.CircleGeometry(0.024, 32), picture(map), 0, 0, 0.013)
    return { action, face, knob, bulb, timer: 0 }
  })
  const local = new T.Matrix4(),
    touch = new TouchPlane()
  const point = V()
  consoleGroup.updateMatrix()
  const fromSeat = consoleGroup.matrix.clone().invert()
  return {
    buttons,
    near(sample) {
      return (sample.tips ?? [sample.p]).some((tip) => {
        if (!tip) return false
        point.copy(tip).applyMatrix4(fromSeat)
        return (
          Math.abs(point.z - 0.037) < 0.1 &&
          Math.abs(point.y + 0.131) < 0.069 &&
          point.x > -0.14 &&
          point.x < 0.22
        )
      })
    },
    update(g, race, eye, action, dt) {
      consoleGroup.updateWorldMatrix(true, false)
      local.copy(consoleGroup.matrixWorld).invert().multiply(eye.matrixWorld)
      local.elements[14] -= 0.037
      const { press, hover } = touch.sample(g?.hands ?? [], local, (x, y) =>
        buttons.find((b) => Math.hypot(x - b.knob.position.x, y - b.knob.position.y) < 0.031),
      )
      if (press && !press.hit.timer) {
        press.hit.timer = 0.16
        g.pulse(press.i, 0.52, 39)
        action(press.hit.action)
      }
      for (const [i, b] of buttons.entries()) {
        b.timer = Math.max(0, b.timer - dt)
        b.knob.position.z = b.timer ? 0.016 : 0.024
        const active = i === 3 || (i === 2 ? race.auto : race.lights === i + 1)
        b.bulb.color.setHex(
          b.timer || b === hover?.hit
            ? 0xffffff
            : active
              ? [0x46ff97, 0x51baff, 0xff963e, 0xff7533][i]
              : 0x535f68,
        )
      }
    },
  }
}

// The two damped suspension axes also drive the anchor of the little fox.
export function suspension(mirror) {
  const arm = group(mirror, 0.048, -0.045, 0)
  cyl(arm, 0x483326, 0, -0.047, 0, 0.0013, 0.0013, 0.094, 6)
  torus(arm, 0xd99029, 0, -0.09, 0, 0.005, 0.0013, 16)
  const toy = group(arm, 0, -0.117, 0)
  const fur = 0xf26926,
    cream = 0xffeed3
  const soft = new T.SphereGeometry(1, 16, 10)
  const ball = (color, x, y, z, w, h, d) => mesh(toy, soft, color, x, y, z).scale.set(w, h, d)
  ball(fur, 0, -0.018, 0, 0.018, 0.024, 0.014)
  ball(cream, 0, -0.018, 0.009, 0.012, 0.016, 0.006)
  ball(fur, 0, 0.007, 0, 0.027, 0.022, 0.021)
  for (const side of [-1, 1]) {
    cyl(toy, fur, side * 0.018, 0.026, 0, 0.0007, 0.012, 0.022, 5).rotation.z = -side * 0.22
    ball(cream, side * 0.009, 0, 0.014, 0.013, 0.01, 0.009)
    ball(0x201a1b, side * 0.011, 0.009, 0.019, 0.0035, 0.004, 0.003)
    ball(glow(0xffffff), side * 0.012, 0.01, 0.0215, 0.001, 0.001, 0.001)
    ball(0x4b2d26, side * 0.011, -0.038, 0.001, 0.007, 0.008, 0.008)
    ball(fur, side * 0.018, -0.016, 0, 0.006, 0.013, 0.007)
  }
  ball(0x1a1618, 0, 0.002, 0.023, 0.004, 0.003, 0.003)
  torus(toy, 0x149e93, 0, -0.011, 0, 0.018, 0.003, 18).rotation.x = Math.PI / 2
  bake(arm)
  const axis = () => ({ x: 0, v: 0 })
  const roll = axis(),
    dive = axis(),
    sway = axis(),
    swing = axis(),
    heave = axis()
  function spring(a, target, stiffness, drag, dt) {
    a.v += ((target - a.x) * stiffness - a.v * drag) * dt
    a.x += a.v * dt
  }
  let last = 0
  return (rig, c, dt, settings) => {
    arm.visible = settings.toy
    const jolt = Math.max(0, c.hit - last)
    last = c.hit
    sway.v -= c.impactSide * jolt * 7
    swing.v += jolt * 4
    for (let i = 0; i < 4; i++) {
      const d = dt / 4
      spring(roll, clamp(c.ay * 0.003, -0.06, 0.06), 102, 13, d)
      spring(dive, clamp(c.ax * 0.0018, -0.036, 0.036), 97, 11, d)
      spring(heave, -0.043 * c.landing, 230, 13, d)
      spring(sway, clamp(-Math.atan2(c.ay, 10) * 0.67 - 1.6 * roll.x, -0.89, 0.89), 68, 3.8, d)
      spring(swing, clamp(-Math.atan2(c.ax, 11) * 0.57 + dive.v - heave.v, -0.86, 0.86), 76, 4.1, d)
    }
    const scale = settings.motion ? 1 : 0.28
    rig.rotateX(dive.x * scale)
    rig.rotateZ(roll.x * scale)
    rig.translateY(heave.x * scale)
    arm.rotation.set(swing.x, 0.07 + sway.x * 0.34, sway.x, 'ZXY')
  }
}
