import { CatmullRomCurve3, Vector3, Quaternion, Euler } from 'three'

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const mix = (a, b, t) => a + (b - a) * t
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt))
export const mod = (x, n) => ((x % n) + n) % n
export const wrap = (a) => mod(a + Math.PI, Math.PI * 2) - Math.PI
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Survey points in metres, with a flat section behind the timing line for the grid.
export const courses = [
  {
    name: 'Alpine Crest',
    type: 'Mountain',
    gravel: [
      [18, 410],
      [1390, 1840],
    ],
    sky: 'alps_field',
    width: 6.4,
    seed: 42,
    points: [
      [0, 0, 0],
      [0, 0, -130],
      [32, 5, -250],
      [142, 12, -347],
      [179, 17, -445],
      [141, 20, -525],
      [180, 23, -581],
      [324, 28, -570],
      [448, 32, -485],
      [478, 31, -379],
      [396, 26, -296],
      [363, 23, -217],
      [409, 21, -173],
      [555, 17, -219],
      [633, 13, -128],
      [596, 8, 24],
      [476, 4, 125],
      [301, 2, 161],
      [248, 1, 258],
      [160, 0, 336],
      [39, 0, 303],
      [-5, 0, 207],
      [0, 0, 105],
    ],
  },
  {
    name: 'Neon Harbor',
    type: 'City',
    sky: 'qwantani_dusk_2_puresky',
    width: 7.7,
    seed: 913,
    points: [
      [0, 0, 0],
      [0, 0, -218],
      [36, 0, -281],
      [111, 0, -299],
      [310, 0, -299],
      [368, 0, -250],
      [369, 0, -95],
      [425, 0, -49],
      [596, 0, -51],
      [658, 0, -7],
      [660, 0, 229],
      [600, 0, 293],
      [366, 0, 291],
      [316, 0, 246],
      [315, 0, 137],
      [255, 0, 86],
      [189, 0, 106],
      [149, 0, 213],
      [52, 0, 227],
      [0, 0, 173],
      [0, 0, 92],
    ],
  },
  {
    name: 'Porto Sole',
    type: 'Town',
    sky: 'qwantani_sunset_puresky',
    width: 5.8,
    seed: 53,
    points: [
      [0, 0, 0],
      [0, 0, -126],
      [-37, 0, -238],
      [23, 1, -313],
      [145, 3, -309],
      [209, 6, -229],
      [272, 7, -227],
      [314, 8, -322],
      [412, 9, -380],
      [536, 8, -340],
      [565, 6, -256],
      [492, 4, -168],
      [476, 3, -92],
      [543, 1, 38],
      [503, 0, 147],
      [414, 0, 152],
      [349, 0, 63],
      [255, 0, 20],
      [190, 0, 55],
      [170, 0, 180],
      [80, 0, 218],
      [7, 0, 167],
      [0, 0, 91],
    ],
  },
  {
    name: 'Ion District',
    type: 'Cyberpunk',
    sky: 'qwantani_dusk_2_puresky',
    width: 8.4,
    seed: 446,
    stunt: { radius: 32, start: 238, shift: 26, colors: [0x1afaff, 0xff288e] },
    points: [
      [0, 0, 0],
      [0, 0, -140],
      [0, 0, -670],
      [0, 0, -865],
      [65, 0, -968],
      [310, 6, -988],
      [410, 13, -903],
      [410, 12, -744],
      [512, 6, -654],
      [733, 0, -664],
      [814, 0, -503],
      [772, 0, -380],
      [616, 4, -348],
      [499, 9, -236],
      [552, 6, -108],
      [733, 0, 8],
      [694, 0, 176],
      [467, 0, 259],
      [359, 0, 151],
      [281, 0, 121],
      [132, 0, 284],
      [13, 0, 228],
      [0, 0, 95],
    ],
  },
  {
    name: 'Frostwood Run',
    type: 'Forest',
    gravel: [
      [801, 1620],
      [2070, 2790],
    ],
    sky: 'alps_field',
    width: 7.6,
    seed: 991,
    stunt: { radius: 37, start: 253, shift: -25, colors: [0x56ffcf, 0xffaa26] },
    points: [
      [0, 0, 0],
      [0, 0, -130],
      [0, 0, -731],
      [0, 0, -879],
      [-97, 5, -980],
      [-240, 14, -951],
      [-327, 23, -777],
      [-480, 25, -823],
      [-601, 21, -765],
      [-569, 13, -609],
      [-405, 7, -452],
      [-467, 4, -341],
      [-648, 7, -306],
      [-717, 12, -149],
      [-628, 15, 34],
      [-477, 11, 45],
      [-377, 6, -27],
      [-292, 3, 7],
      [-219, 0, 181],
      [-91, 0, 273],
      [0, 0, 192],
      [0, 0, 92],
    ],
  },
  {
    name: 'Sugar Rush',
    type: 'Rainbow candy',
    sky: 'kloofendal_48d_partly_cloudy_puresky',
    width: 8.8,
    seed: 217,
    stunt: { radius: 29, start: 229, shift: 28, colors: [0xff358f, 0x71ffff] },
    points: [
      [0, 0, 0],
      [0, 0, -130],
      [0, 0, -650],
      [0, 0, -790],
      [120, 2, -930],
      [305, 11, -838],
      [375, 4, -692],
      [511, 0, -816],
      [691, 6, -783],
      [736, 15, -621],
      [616, 19, -502],
      [351, 14, -442],
      [236, 6, -310],
      [360, 0, -198],
      [601, 6, -231],
      [767, 14, -61],
      [720, 11, 111],
      [561, 6, 137],
      [408, 3, 52],
      [334, 0, 112],
      [205, 0, 288],
      [24, 0, 243],
      [0, 0, 118],
    ],
  },
]

const smooth = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
const Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
// Surface boundaries in metres from the line. Ease the compacted edges
// over 12 m so grip, material and wheel spray all change together.
export function dirtAt(track, distance) {
  if (!track.gravel) return 0
  const s = distance >= 0 && distance < track.length ? distance : mod(distance, track.length)
  for (const [a, b] of track.gravel) {
    if (s >= a && s <= b) return smooth(Math.min(s - a, b - s) / 12)
  }
  return 0
}
export class Track {
  constructor(id) {
    Object.assign(this, courses[id])
    this.id = id
    this.pads = []
    this.ramps = []
    if (this.stunt) {
      const { start, radius } = this.stunt
      const end = start + 2 * Math.PI * radius
      this.loop = { start, end, radius }
      this.ramps = [
        { base: 76, lip: 103, rise: 2.5 },
        { base: end + 98, lip: end + 128, rise: 3.15 },
      ]
      this.pads = [
        { s: 47, x: 0, half: this.width - 1.6 },
        { s: start - 37, x: 0, half: this.width - 1.3 },
        { s: end + 65, x: 0, half: this.width - 1.3 },
        { s: end + 233, x: -2.8, half: 2.9 },
      ]
    }
    const spline = new CatmullRomCurve3(
      this.points.map((p) => new Vector3(...p)),
      true,
    )
    spline.arcLengthDivisions = 5000
    const n = (this.count = Math.round(spline.getLength() / 2))
    this.length = spline.getLength()
    this.step = this.length / n
    this.nodes = Array.from({ length: n }, (_, i) => {
      const p = spline.getPointAt(i / n),
        t = spline.getTangentAt(i / n)
      return { x: p.x, y: p.y, z: p.z, h: Math.atan2(t.x, -t.z), grade: t.y }
    })
    this.nodes.forEach((p, i) => {
      p.curve = wrap(this.nodes[mod(i + 3, n)].h - this.nodes[mod(i - 3, n)].h) / (6 * this.step)
      p.bank = id === 1 ? 0 : clamp(-p.curve * 3.2, -0.056, 0.056)
    })
    if (this.stunt) {
      // A second frame for rendering keeps lateral tyre and collision coordinates
      // continuous while the road turns completely upside down.
      this.frames = this.nodes.map((_, i) => this.frame(i * this.step))
    }
    this.bays = bays(this)
  }
  frame(distance) {
    const s = mod(distance, this.length),
      p = this.at(s)
    let pitch = Math.asin(p.grade),
      yaw = p.h,
      twist = 0
    if (this.loop) {
      const { start, end, radius } = this.loop
      const length = end - start,
        u = clamp((s - start) / length, 0, 1)
      const exit = clamp((s - end) / 210, 0, 1)
      // One full revolution with an offset between entry and exit. Close the
      // displacement gradually along the back stretch, away from the stunts.
      const back = this.length - end - 540,
        t = clamp((s - end - 340) / back, 0, 1)
      p.z += length * (u - smooth(t)) - radius * Math.sin(u * Math.PI * 2)
      p.y += radius * (1 - Math.cos(u * Math.PI * 2))
      p.x += this.stunt.shift * (smooth(u) - smooth(exit))
      twist = Math.atan(this.stunt.shift * 6 * ((u * (1 - u)) / length - (exit * (1 - exit)) / 210))
      if (u > 0 && u < 1) pitch = u * Math.PI * 2
      if (t > 0 && t < 1) yaw = Math.atan2(Math.sin(p.h), Math.cos(p.h) + (length * 6 * t * (1 - t)) / back)
    }
    const q = new Quaternion().setFromEuler(new Euler(pitch, -yaw, 0, 'YXZ'))
    if (twist) q.multiply(new Quaternion().setFromAxisAngle(Y, -twist))
    q.multiply(new Quaternion().setFromAxisAngle(Z, p.bank))
    return { origin: new Vector3(p.x, p.y, p.z), q }
  }
  surface(s, offset = 0, height = 0) {
    if (!this.frames) return this.at(s, offset, height)
    const k = mod(s / this.step, this.count),
      i = Math.floor(k),
      t = k - i
    const a = this.frames[i],
      b = this.frames[(i + 1) % this.count]
    const q = a.q.clone().slerp(b.q, t)
    const p = new Vector3(offset, height, 0)
      .applyQuaternion(q)
      .add(a.origin)
      .addScaledVector(b.origin, t)
      .addScaledVector(a.origin, -t)
    return { x: p.x, y: p.y, z: p.z, q }
  }
  pose(car, obj) {
    const p = this.surface(car.s, car.road.offset, car.elevation + 0.021)
    obj.position.set(p.x, p.y, p.z)
    if (p.q) obj.quaternion.copy(p.q)
    else obj.rotation.set(Math.asin(p.grade), -p.h, p.bank, 'YXZ')
    obj.rotateY(-wrap(car.h - car.road.h))
    obj.rotateX(car.jumpPitch)
  }
  at(s, offset = 0, height = 0) {
    const k = mod(s / this.step, this.count),
      i = Math.floor(k),
      t = k - i
    const a = this.nodes[i],
      b = this.nodes[(i + 1) % this.count]
    const h = a.h + wrap(b.h - a.h) * t,
      bank = mix(a.bank, b.bank, t)
    return {
      x: mix(a.x, b.x, t) + Math.cos(h) * offset,
      z: mix(a.z, b.z, t) + Math.sin(h) * offset,
      y: mix(a.y, b.y, t) + bank * offset + height,
      h,
      bank,
      grade: mix(a.grade, b.grade, t),
      curve: mix(a.curve, b.curve, t),
    }
  }
  // Project only onto adjacent segments. The unwrapped distance counts laps in both directions.
  project(x, z, prev) {
    let best = Infinity,
      s = prev
    const k = Math.floor(prev / this.step)
    for (let i = k - 3; i <= k + 3; i++) {
      const a = this.nodes[mod(i, this.count)],
        b = this.nodes[mod(i + 1, this.count)]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
      if (d < best) {
        best = d
        s = (i + t) * this.step
      }
    }
    const p = this.at(s)
    p.offset = (x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h)
    p.s = s
    return p
  }
  map(ctx, x, y, w, h, progress = [], color = '#fff', line = 4) {
    const xs = this.points.map((p) => p[0]),
      zs = this.points.map((p) => p[2])
    const l = Math.min(...xs),
      r = Math.max(...xs),
      t = Math.min(...zs),
      b = Math.max(...zs)
    const scale = Math.min(w / (r - l), h / (b - t))
    const X = (p) => x + w / 2 + (p.x - (l + r) / 2) * scale,
      Y = (p) => y + h / 2 + (p.z - (t + b) / 2) * scale
    ctx.strokeStyle = color
    ctx.lineWidth = line
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i < this.nodes.length; i += 6) ctx.lineTo(X(this.nodes[i]), Y(this.nodes[i]))
    ctx.closePath()
    ctx.stroke()
    if (this.gravel) {
      ctx.strokeStyle = '#e2b275'
      for (const [a, b] of this.gravel) {
        ctx.beginPath()
        for (let d = a; d <= b; d += 8) {
          const p = this.at(d)
          ctx.lineTo(X(p), Y(p))
        }
        ctx.stroke()
      }
    }
    for (let i = progress.length - 1; i >= 0; i--) {
      const p = this.at(progress[i])
      ctx.fillStyle = i ? '#bbd5e0' : '#ff602b'
      ctx.beginPath()
      ctx.arc(X(p), Y(p), line * (i ? 1.2 : 1.9), 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

// Open shoulders are cut into both guard rails. A tapered run-out brings the
// outer collision boundary back to the normal rail after each service bay.
export function bays(track) {
  const list = []
  for (let base = 0; base + 110 < track.length; base += 112) {
    if (track.stunt && base < track.loop.end + 275) continue
    for (const side of [-1, 1]) {
      const s = base + (side > 0 ? 41 : 70)
      if (Math.abs(track.at(s).curve) > 0.014) continue
      const type = track.id === 4 || track.id === 0 ? 'tree' : track.id === 5 ? 'sweet' : 'building'
      list.push({
        s,
        side,
        offset: side * (track.width + (type === 'building' ? 7.3 : 3.3)),
        half: type === 'building' ? 3.4 : 0.52,
        length: type === 'building' ? 5.4 : 0.55,
        type,
        broken: false,
      })
    }
  }
  return list
}
export function shoulder(track, s, side) {
  const d = mod(s, track.length)
  const item = track.bays.find((b) => b.side === side && Math.abs(d - b.s) < 31)
  return item ? clamp((31 - Math.abs(d - item.s)) * 0.385, 0, 6.6) : 0
}

export function strike(c, track, hits) {
  if (Math.abs(c.road.offset) < track.width || c.elevation > 1.8) return
  const s = mod(c.road.s, track.length)
  for (const b of track.bays) {
    if (b.broken || Math.abs(s - b.s) > b.length + 2.1 || Math.abs(c.road.offset - b.offset) > b.half + 1.04)
      continue
    const speed = Math.hypot(c.vx, c.vz)
    if (speed < 2.8) continue
    b.broken = true
    const loss = b.type === 'building' ? 0.61 : 0.32
    c.vx *= 1 - loss
    c.vz *= 1 - loss
    c.yaw -= b.side * clamp(speed * 0.021, 0, 0.8)
    // Nearest point of the roadside object, rotated from road to car axes.
    const lateral = b.offset - c.road.offset,
      forward = b.s - s
    const x = lateral - clamp(lateral, -b.half, b.half)
    const z = clamp(forward, -b.length, b.length) - forward
    if (x || z) {
      const turn = c.h - c.road.h
      c.impact(speed * loss, x * Math.cos(turn) + z * Math.sin(turn), z * Math.cos(turn) - x * Math.sin(turn))
    } else {
      // When already inside the prop, the closest point has no direction.
      // Use the car's direction of travel to identify the leading panel.
      const cos = Math.cos(c.h),
        sin = Math.sin(c.h),
        reach = c.model.chassis.halfLength / (speed * (1 - loss))
      c.impact(speed * loss, (c.vx * cos + c.vz * sin) * reach, (c.vz * cos - c.vx * sin) * reach)
    }
    hits.push({ b, speed, car: c.id })
  }
}
