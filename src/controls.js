import { Vector3, Quaternion, Euler, Group } from 'three'
import { clamp, damp, wrap } from './track.js'
import { idle } from './race.js'
import { LowerBody } from './body.js'
import { TouchDrive } from './touch-drive.js'

export const WHEEL = new Vector3(0, -0.248, -0.395)
export const RADIUS = 0.177,
  TILT = -0.25
export const STICK = new Vector3(0.302, -0.389, -0.312)
export const LEVER = new Vector3(0.215, -0.422, -0.166)
export const SEAT_MIN = -16,
  SEAT_MAX = 14
export const seatHandle = (cm) => new Vector3(-0.379, -0.35 + cm / 100, -0.223)
const point = (p, lift = 0) => new Vector3(p.x, p.y + lift, p.z)
const distance = (a, b) => a.distanceTo(b)
const dead = (v, limit) => Math.sign(v) * Math.max(0, Math.abs(v) - limit)
// One full turn either side. Keep the centre ratio through ordinary bends,
// then progressively spread the remaining steering over the outer turns.
export const WHEEL_LOCK = 2 * Math.PI
const slack = 0.018,
  ratio = 1.34,
  knee = 0.52
const curve = 1 / (1 - knee) - 1 / ((WHEEL_LOCK - slack) / ratio - knee)
function wheelSteer(angle) {
  const x = Math.abs(dead(angle, slack)) / ratio
  const extra = Math.max(0, x - knee)
  return Math.sign(angle) * Math.min(1, Math.min(x, knee) + extra / (1 + curve * extra))
}
// Inverse for the thumbstick and keyboard. Tracked hands drive the rim directly.
export function wheelAngle(steer) {
  const x = Math.min(1, Math.abs(steer))
  const extra = Math.max(0, x - knee)
  const travel = ratio * (Math.min(x, knee) + extra / (1 - curve * extra))
  return Math.sign(steer) * (travel + slack * Math.min(1, x / 0.02))
}
function rimPoint(p, reach = 0) {
  const x = p.x,
    y = (p.y - WHEEL.y) / Math.cos(TILT)
  const z = WHEEL.z - p.z
  const distance = Math.hypot(Math.hypot(x, y) - RADIUS, z + y * Math.sin(TILT) + reach)
  return { x, y, distance }
}
const newHand = () => ({ target: '', hover: '', lost: 0, anchor: 0, closed: false, raw: null })

// Seat coordinates have the eyes at (0,0,0) and the windscreen along -Z.
export class Gestures {
  constructor(height = -4) {
    this.height = height
    this.hands = [newHand(), newHand()]
    this.angle = 0
    this.travel = 0
    this.stick = 0
    this.lift = null
    this.command = idle()
    this.hold = 0
    this.action = ''
    this.prevButtons = []
    this.headZ = 0
    this.menuHold = 0
    this.rim = false
    this.rimLost = 0
  }
  // Both controllers reach the wheel together. The line between them gives
  // the turn angle without steering when both arms move in the same direction.
  controllerRim(dt, samples, enabled) {
    if (enabled && samples.every((s) => s?.gripPose && !s.mirror)) {
      const [left, right] = samples.map((s) => rimPoint(s.p))
      const dx = right.x - left.x,
        dy = right.y - left.y
      const near = (p) => p.distance < (this.rim ? 0.175 : 0.119) && Math.hypot(p.x, p.y) > 0.065
      const both = near(left) && near(right) && Math.hypot(dx, dy) > 0.16
      // Start with two hands. One can hold the angle while the other
      // repositions. Re-anchor whenever the contact changes.
      const contact = both ? 'both' : near(left) ? 'left' : near(right) ? 'right' : null
      if (this.rim ? contact : both && dx > 0.12) {
        const p = contact === 'left' ? left : right
        const angle = both ? -Math.atan2(dy, dx) : -Math.atan2(p.y, p.x)
        if (!this.rim) {
          this.angle = angle
          for (let i = 0; i < 2; i++) this.pulse(i, 0.22, 38)
        } else if (contact === this.contact) {
          this.angle = clamp(this.angle + wrap(angle - this.lastAngle), -WHEEL_LOCK, WHEEL_LOCK)
        }
        this.contact = contact
        this.lastAngle = angle
        this.rim = true
        this.rimLost = 0
        return wheelSteer(this.angle)
      }
    } else if (enabled && this.rim && samples.some((s) => !s?.gripPose)) {
      this.rimLost += dt
      if (this.rimLost < 0.115) return wheelSteer(this.angle)
    }
    this.rim = false
    return null
  }
  update(dt, samples, headZ = 0, automatic = false, stickThrottle = false) {
    this.headZ = headZ
    let rightPull = 0
    const cmd = idle()
    this.action = ''
    this.stick = damp(this.stick, 0, 14, dt)
    let weight = 0,
      angle = 0,
      depth = 0
    for (let i = 0; i < 2; i++) {
      const hand = this.hands[i],
        sample = samples[i]
      hand.raw = sample
      if (!sample) {
        hand.lost += dt
        if (hand.lost > 0.115) {
          if (hand.target === 'seat') this.seatGrab = null
          hand.target = ''
          hand.closed = false
          hand.hover = ''
          if (i) this.lift = null
        }
        continue
      }
      hand.lost = 0
      const { p } = sample
      const closed = sample.closed && !sample.touching
      // Absolute reach along the seat axis. Looking sideways must not steer or throttle.
      const reach = stickThrottle ? 0 : headZ
      const { x, y, distance: wheelDist } = rimPoint(p, reach - this.travel)
      const z = reach + WHEEL.z - p.z
      const a = -Math.atan2(y, x)
      const stickDist = i ? distance(p, STICK) : 100
      const brakeDist = i ? distance(p, LEVER) : 100
      hand.hover = sample.mirror
        ? 'mirror'
        : sample.seat
          ? 'seat'
          : stickDist < 0.111 && stickDist < wheelDist
            ? 'stick'
            : brakeDist < 0.103 && brakeDist < wheelDist
              ? 'brake'
              : wheelDist < 0.126
                ? 'wheel'
                : ''
      if (!closed) hand.target = ''
      if (closed && !hand.target && hand.hover) {
        hand.target = hand.hover
        hand.anchor = p.clone()
        hand.lastAngle = a
        hand.rotation = this.angle

        hand.armed = true
        this.pulse(i, 0.3, 42)
      }
      if (hand.target === 'wheel') {
        hand.rotation = clamp(hand.rotation + wrap(a - hand.lastAngle), -WHEEL_LOCK, WHEEL_LOCK)
        hand.lastAngle = a
        if (Math.hypot(x, y) < 0.055) hand.rotation = this.angle
        angle += hand.rotation
        if (!stickThrottle) depth += z
        if (automatic && i === 1) {
          if (!stickThrottle) rightPull = clamp((-z - 0.012) / 0.04, 0, 1)
          cmd.stop = sample.buttons?.[1]?.pressed ? sample.buttons?.[0]?.value || 0 : 0
        }
        weight++
        if (i) this.lift = null
      } else if (hand.target === 'mirror' || sample.touching) {
        if (i) this.lift = null
      } else if (i) {
        // The sequential lever must come back through its centre before a new stroke.
        if (hand.target === 'stick') {
          const stroke = hand.anchor.z - p.z
          this.stick = clamp(stroke / 0.062, -1, 1)
          if (Math.abs(stroke) < 0.024) hand.armed = true
          cmd.stick = clamp(dead(stroke, 0.008) / 0.048, -1, 1)
          if (automatic || stickThrottle) rightPull = Math.max(0, -cmd.stick)
          if (!stickThrottle && !automatic && hand.armed && Math.abs(stroke) > 0.054) {
            cmd.shift = Math.sign(stroke)
            hand.armed = false
            this.pulse(i, 0.65, 68)
          }
        }
        // Lifting the detached right hand pulls the brake. Lowering it releases.
        if (hand.target === 'brake' || hand.target === 'stick') {
          this.lift = hand.anchor.y
          cmd.hand = clamp((p.y - this.lift - 0.044) / 0.095, 0, 1)
        } else if (this.hands[0].target === 'wheel') {
          this.lift = Math.min(this.lift ?? p.y, p.y)
          if (p.x > 0.08) cmd.hand = clamp((p.y - Math.max(this.lift, WHEEL.y) - 0.119) / 0.09, 0, 1)
          if (p.y < -0.31 && !closed) this.lift = p.y
        } else this.lift = null
      }
      hand.closed = closed
    }
    const grace = !weight && this.hands.some((h) => h.target === 'wheel')
    if (!grace) {
      this.angle = damp(this.angle, weight ? angle / weight : 0, weight ? 42 : 10, dt)
      this.travel = damp(this.travel, weight ? clamp(depth / weight, -0.055, 0.055) : 0, weight ? 34 : 24, dt)
    }
    if (stickThrottle) this.travel = 0
    cmd.steer = wheelSteer(this.angle)
    cmd.gas = stickThrottle ? Math.max(0, cmd.stick) : clamp(dead(this.travel, 0.009) / 0.041, 0, 1)
    cmd.pull = Math.max(rightPull, weight ? clamp(-dead(this.travel, 0.009) / 0.041, 0, 1) : 0)
    if (!weight && !grace && !cmd.stick) {
      cmd.stop = 0.32
      cmd.gas = 0
    }
    cmd.brake = Math.max(cmd.pull, cmd.stop)
    if (cmd.brake > 0.03) cmd.gas = 0
    const bothHigh =
      samples[0] &&
      samples[1] &&
      samples.every((s) => s.p.y > 0.05) &&
      !weight &&
      !this.hands.some((h) => h.target === 'mirror')
    this.hold = bothHigh ? this.hold + dt : 0
    if (this.hold > 1.1) {
      this.action = samples.every((s) => s.closed) ? 'center' : 'reset'
      this.hold = -10
    }
    // Both hands pinched near the chest, clear of the wheel and shifter.
    const menu = samples.every(
      (s, i) => s?.pinched && !this.hands[i].target && s.p.z > headZ - 0.29 && s.p.y < 0.04 && s.p.y > -0.46,
    )
    this.menuHold = menu ? this.menuHold + dt : 0
    if (this.menuHold > 1) {
      this.action = 'menu'
      this.menuHold = -10
    }
    const buttons = samples.flatMap((s) => [s?.buttons?.[4]?.pressed, s?.buttons?.[5]?.pressed])
    for (let i = 0; i < 4; i++)
      if (buttons[i] && !this.prevButtons[i]) this.action = ['center', 'reset', 'resume', 'menu'][i]
    this.prevButtons = buttons
    this.command = cmd
    return cmd
  }
  pulse(i, intensity, duration) {
    const actuator = this.hands[i].raw?.actuator ?? this.pads?.[i]?.hapticActuators?.[0]
    actuator?.pulse?.(intensity, duration)?.catch?.(() => {})
  }
}

export class Tracking {
  constructor(xr) {
    this.xr = xr
    this.pose = { position: new Vector3(), quaternion: new Quaternion() }
    this.body = new LowerBody()
    this.touch = new TouchDrive()
    this.touchDrive = true
    this.height = -4
    try {
      const saved = localStorage.getItem('rl-seat-height')
      if (saved !== null && Number.isFinite(+saved)) this.height = clamp(+saved, SEAT_MIN, SEAT_MAX)
    } catch {}
    this.gestures = new Gestures(this.height)
    // Both eyes inherit a positive, car-local lift. Recentring the native
    // tracking space and moving the driver's seat are independent operations.
    this.seat = new Group()
    this.seat.position.y = this.height / 100
  }
  mount(parent, camera) {
    parent.add(this.seat)
    this.seat.add(camera)
  }
  begin() {
    this.origin = this.xr.getReferenceSpace()
    this.origin.addEventListener?.('reset', () => this.center())
    this.center()
  }
  center(turn = true) {
    this.turn = turn
    this.base = null
    this.body.reset()
    // Keep the button edge across a change of origin. Holding B to return
    // from a walk must not immediately dismiss Seat Fit as well.
    const held = this.gestures.prevButtons
    this.gestures = new Gestures(this.height)
    this.gestures.prevButtons = held
  }
  setHeight(cm) {
    const height = clamp(Math.round(cm), SEAT_MIN, SEAT_MAX)
    if (height === this.height) return
    this.pose.position.y += (height - this.height) / 100
    this.seat.position.y = height / 100
    this.gestures.height = this.height = height
    try {
      localStorage.setItem('rl-seat-height', String(this.height))
    } catch {}
  }
  applySeat() {
    // Always offset from the native space, never from a previous calibration.
    const { x, y, z } = this.anchor
    const origin = new XRRigidTransform({ x, y, z }, this.heading)
    this.base = this.origin.getOffsetReferenceSpace(origin)
    this.xr.setReferenceSpace(this.base)
    this.body.reset()
  }
  // Measure hand travel in tracking space. The lift already added to the
  // rendered hand must never feed back into the next height calculation.
  seatBar(s) {
    const g = this.gestures
    const hand = g.hands[0]
    // Let Gestures apply the same brief tracking grace as the handbrake.
    if (!s) return
    if (!s.joints || s.touching) {
      g.seatGrab = null
      return
    }
    const y = s.p.y - this.seat.position.y
    if (hand.target === 'seat' && g.seatGrab) {
      if (s.closed) {
        this.setHeight(g.seatGrab.height + (y - g.seatGrab.y) * 100)
        s.seat = true
      } else {
        g.seatGrab = null
        g.pulse(0, 0.3, 35)
      }
    } else if (!hand.target && !hand.closed && s.p.distanceTo(seatHandle(this.height)) < 0.085) {
      s.seat = true
      if (s.closed) g.seatGrab = { y, height: this.height }
    }
  }
  read(frame, dt, automatic, phase = 'race', speed = 0) {
    const garage = phase === 'garage' || phase === 'walk'
    if (!this.base) {
      const pose = this.origin && frame.getViewerPose(this.origin)
      if (!pose) return idle()
      this.anchor = point(pose.transform.position)
      if (this.turn || !this.heading) {
        const yaw = new Euler().setFromQuaternion(new Quaternion().copy(pose.transform.orientation), 'YXZ').y
        this.heading = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw)
      }
      this.applySeat()
    }
    const viewer = frame.getViewerPose(this.base)
    const samples = [null, null]
    if (!viewer) {
      this.body.legs.fill(null)
      this.mirrors?.(samples, this.gestures)
      this.gestures = new Gestures(this.height)
      return this.gestures.update(dt, samples)
    }
    const lift = this.seat.position.y
    this.pose.position.copy(viewer.transform.position)
    this.pose.position.y += lift
    this.pose.quaternion.copy(viewer.transform.orientation)
    if (this.useBody !== false) this.body.read(frame, this.base)
    else this.body.reset()
    const pads = [null, null]
    for (const src of frame.session.inputSources) {
      if (src.handedness === 'none') continue
      const i = src.handedness === 'left' ? 0 : 1,
        pad = src.gamepad
      const target = src.targetRaySpace && frame.getPose(src.targetRaySpace, this.base)?.transform
      const ray = target && { position: point(target.position, lift), orientation: target.orientation }
      if (src.hand) {
        const joint = (name) => {
          const space = src.hand.get(name)
          const pose = space && frame.getJointPose(space, this.base)
          return pose ? point(pose.transform.position, lift) : null
        }
        const index = joint('index-finger-tip'),
          thumb = joint('thumb-tip'),
          wrist = joint('wrist')
        const knuckle = joint('middle-finger-phalanx-proximal'),
          tip = joint('middle-finger-tip')
        if (!index || !thumb || !wrist || !knuckle) continue
        const pinch = distance(index, thumb),
          curled = tip ? distance(tip, wrist) / Math.max(0.04, distance(wrist, knuckle)) : 2
        const held = this.gestures.hands[i].closed
        const pointing =
          !this.gestures.hands[i].target && distance(index, wrist) > 1.48 * distance(knuckle, wrist)
        const closed = pinch < (held ? 0.047 : 0.031) || (!pointing && curled < (held ? 1.13 : 0.94))
        const p = knuckle.clone().lerp(wrist, 0.2)
        const pinched = pinch < (this.gestures.hands[i].raw?.pinched ? 0.044 : 0.029)
        const joints = [wrist]
        for (const finger of ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
          for (const suffix of [
            'metacarpal',
            'phalanx-proximal',
            'phalanx-intermediate',
            'phalanx-distal',
            'tip',
          ]) {
            if (finger === 'thumb' && suffix === 'phalanx-intermediate') continue
            joints.push(joint(finger + '-' + suffix))
          }
        }
        samples[i] = {
          p,
          ray,
          closed: !garage && closed,
          pinched,
          joints,
          tip: index,
          tips: [index, tip, joints[19], joints[24], thumb],
        }
      } else {
        // A seated player's controllers can be outside camera coverage.
        // Buttons and axes still work without a tracked grip pose.
        if (pad && pad.connected !== false && pad.axes?.length >= 2 && pad.buttons.length >= 4) pads[i] = pad
        const pose = src.gripSpace && frame.getPose(src.gripSpace, this.base)
        if (!pose && !ray) continue
        const transform = pose?.transform ?? target
        samples[i] = {
          p: point(transform.position, lift),
          gripPose: !!pose && !pose.emulatedPosition,
          ray,
          closed: !garage && !!(pad?.buttons[1]?.pressed || pad?.buttons[0]?.pressed),
          buttons: pad?.buttons,
          actuator: pad?.hapticActuators?.[0],
          orientation: transform.orientation,
        }
      }
    }
    const controller = this.touchDrive && pads.some(Boolean)
    if (!!this.gestures.controller !== controller) this.gestures = new Gestures(this.height)
    const g = this.gestures
    if (controller) {
      g.controller = true
      g.pads = pads
      for (const [i, h] of g.hands.entries()) {
        h.raw = samples[i]
        if (h.raw) h.raw.closed = !garage && !!pads[i]?.buttons[1]?.pressed
      }
      this.mirrors?.(garage ? [null, null] : samples, g)
      const enabled = pads.every(Boolean) && (phase === 'race' || phase === 'ready')
      const rim = g.controllerRim(dt, samples, enabled)
      g.command = this.touch.read(dt, pads, speed, phase, rim, samples)
      g.steeringRim = this.touch.onRim
      g.action = this.touch.action
      return g.command
    }
    if (!garage) for (const sample of samples) if (sample) sample.touching = this.nearPanel?.(sample)
    this.seatBar(garage ? null : samples[0])
    this.mirrors?.(garage ? [null, null] : samples, g)
    return g.update(dt, samples, viewer.transform.position.z, automatic, this.stickThrottle)
  }
}

export class Keyboard {
  constructor(action) {
    this.held = new Set()
    this.turn = 0
    this.shift = 0
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.repeat) return
      this.held.add(e.code)
      if (e.code === 'KeyE') this.shift = 1
      if (e.code === 'KeyQ') this.shift = -1
      const key = {
        KeyR: 'reset',
        Escape: 'menu',
        KeyP: 'pause',
        Enter: 'resume',
        KeyM: 'audio',
        KeyC: 'center',
        KeyL: 'lights',
        KeyK: 'high',
        KeyT: 'gearMode',
      }[e.code]
      if (key) action(key)
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    })
    window.addEventListener('keyup', (e) => this.held.delete(e.code))
    window.addEventListener('blur', () => this.held.clear())
  }
  read(dt, speed) {
    const down = (...keys) => Number(keys.some((k) => this.held.has(k)))
    const turn = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
    this.turn = damp(this.turn, turn / (1 + 0.039 * Math.abs(speed)), turn ? 6.8 : 13, dt)
    const shift = this.shift
    this.shift = 0
    const pull = down('KeyS', 'ArrowDown', 'Numpad7')
    return {
      steer: this.turn,
      gas: down('KeyW', 'ArrowUp', 'Numpad9'),
      brake: pull,
      pull,
      shift,
      hand: down('Space'),
    }
  }
}
