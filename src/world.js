import * as T from 'three'
import {
  group,
  box,
  cyl,
  rod,
  mesh,
  plane,
  V,
  geometry,
  texture,
  windows,
  picture,
  glow,
  photo,
  bake,
  disposeScenery,
  sceneryPaint,
} from './mesh.js'
import { clayTiles, frontage, skyline, village } from './architecture.js'
import { harborGlass } from './harbor-windows.js'
import { chaletGlass } from './chalet.js'
import { conifers } from './conifers.js'
import { details, harbor, meadow, roughWood } from './scenery.js'
import { daylight, snowfall } from './light.js'
import { reflective } from './reflection.js'
import { roadRange } from './road-range.js'
import { textureDetail } from './quality.js'
import { glaze, sugarGrain } from './sugar.js'
import { festival } from './festival.js'
import { roadside } from './roadside.js'
import { neon } from './neon.js'
import { illuminate } from './effects.js'
import { random, mix, shoulder, dirtAt } from './track.js'

function ribbon(parent, track, mat, left, right, period = 4, repeat = 1, railSide = 0) {
  const offsets = new Uint32Array(track.count + 1)
  const pos = [],
    uv = [],
    indices = [],
    colors = []
  for (let i = 0; i <= track.count; i++) {
    if (i) offsets[i - 1] = indices.length
    for (const edge of [left, right]) {
      const [x, y, tint = 1] = typeof edge === 'function' ? edge(i % track.count) : edge
      const p = track.surface(i * track.step, x, y)
      pos.push(p.x, p.y, p.z)
      uv.push(edge === left ? 0 : repeat, (i * track.step) / period)
      colors.push(tint, tint, tint)
    }
    const a = pos.length / 3 - 4
    if (railSide && mat.userData.bank && i * track.step > track.loop.start && i * track.step < track.loop.end) continue
    if (mat.userData.roadMark && dirtAt(track, (i - 0.5) * track.step) > 0.32) continue
    if (a >= 0 && (!railSide || !shoulder(track, (i - 0.5) * track.step, railSide)))
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const strip = mesh(parent, geometry(pos, uv, indices, mat.vertexColors ? colors : null), mat)
  offsets[track.count] = indices.length
  strip.geometry.userData.offsets = offsets
  strip.receiveShadow = !mat.isMeshBasicMaterial
  strip.castShadow = !!railSide && strip.receiveShadow
  return strip
}

function* pavement(parent, track) {
  const w = track.width
  const road = new T.MeshStandardMaterial({
    map: photo('asphalt_track_diff'),
    normalMap: photo('asphalt_track_nor_gl', false),
    roughnessMap: photo('asphalt_track_rough', false),
    normalScale: new T.Vector2(1.05, 1.05),
    bumpMap: photo('asphalt', false),
    bumpScale: 0.007,
    roughness: 0.97,
    metalness: 0.08,
    color: 0xbab9ba,
    vertexColors: true,
  })
  const uid = track.id
  const cyber = uid === 3,
    candy = uid === 5,
    woods = uid === 4
  const lane = texture(64, 512, (c) => {
    c.fillStyle = '#eee8d8'
    c.fillRect(0, 0, 64, 170)
  })
  lane.wrapT = T.RepeatWrapping
  const stripe = new T.MeshLambertMaterial({ map: lane, alphaTest: 0.5 })
  const curb = texture(64, 256, (c) => {
    for (let i = 0; i < 2; i++) {
      c.fillStyle = i ? '#ebe4d9' : '#e03c20'
      c.fillRect(0, i * 128, 64, 128)
      for (let j = 0; j < 128; j += 16) {
        c.fillStyle = '#221d1833'
        c.fillRect(0, i * 128 + j, 64, 3)
      }
    }
  })
  curb.wrapT = T.RepeatWrapping
  const edge = new T.MeshLambertMaterial({ map: curb, side: T.DoubleSide })
  const whiteLine = new T.MeshLambertMaterial({ color: 0xf5f2e7 })
  for (const m of [stripe, edge, whiteLine]) m.userData.roadMark = true
  const dirt = []
  // Baked shoulder shading and tyre wear across the road.
  const path = [
    [-w, 0.38],
    [-w + 0.58, 0.83],
    [-3.8, 1],
    [-3.05, 0.78],
    [-2.73, 0.78],
    [-1.95, 0.95],
    [-1.15, 0.82],
    [-0.83, 0.82],
    [0, 1],
  ]
  const section = path.concat(
    path
      .slice(0, -1)
      .reverse()
      .map(([x, t]) => [-x, t]),
  )
  const pos = [],
    uv = [],
    colors = [],
    index = []
  for (let i = 0; i <= track.count; i++) {
    const s = i * track.step
    const earth = dirtAt(track, s)
    const light = uid === 1 ? 0.7 + 0.22 * Math.max(0, Math.sin(s * 0.236)) : 0.94 + 0.06 * Math.sin(s * 0.19)
    for (let j = 0; j < section.length; j++) {
      const [x, shade] = section[j],
        p = track.surface(s, x),
        k = pos.length / 3
      pos.push(p.x, p.y, p.z)
      dirt.push(earth)
      uv.push(x / 5.5, s / 5.5)
      const value = shade * light
      if (candy) {
        const dye = new T.Color(
          [0xff3176, 0xff8821, 0xffde55, 0x24ffb8, 0x2da4ff, 0x913dff, 0xff4edf][
            Math.min(6, Math.floor((j * 7) / section.length))
          ],
        )
        colors.push(dye.r * value, dye.g * value, dye.b * value)
      } else colors.push(value, value, value)
      const n = section.length
      if (i && j) index.push(k - n - 1, k - n, k - 1, k - n, k, k - 1)
    }
    if (i % 96 === 0) yield
  }
  const pavementMesh = geometry(pos, uv, index, colors)
  pavementMesh.setAttribute('earth', new T.Float32BufferAttribute(dirt, 1))
  mesh(parent, pavementMesh, road).receiveShadow = true
  yield
  ribbon(parent, track, stripe, [-0.069, 0.012], [0.069, 0.012], 10)
  const rail = new T.MeshStandardMaterial({
    color: 0xb4bdc4,
    roughness: 0.39,
    metalness: 0.56,
    side: T.DoubleSide,
  })
  const stone = new T.MeshLambertMaterial({ map: photo('concrete_wall_004_diff'), side: T.DoubleSide })
  const soil = new T.MeshLambertMaterial({
    map: photo(
      cyber
        ? 'blue_metal_plate_diff'
        : woods
          ? 'forest_ground_04_diff'
          : uid === 1 || uid === 2
            ? 'concrete_wall_004_diff'
            : 'grass_ground_diff',
    ),
    vertexColors: true,
    side: T.DoubleSide,
  })
  const rock = new T.MeshLambertMaterial({
    map: photo('rock_face_diff'),
    side: T.DoubleSide,
    vertexColors: true,
  })
  if (cyber) stone.map = photo('blue_metal_plate_diff')
  if (uid === 0) soil.color.setRGB(1.05, 1.48, 0.81)
  if (uid === 2) soil.color.setRGB(1.38,1.36,1.25)
  if (candy) {
    soil.map = sugarGrain()
    soil.color.setHex(0xffc7e1)
    stone.color.setHex(0xff91b7)
  }
  for (const material of [soil, rock, stone]) {
    material.bumpMap = material.map
    material.bumpScale = material === rock ? 1.55 : 0.72
  }
  for (const sign of [-1, 1]) {
    ribbon(parent, track, whiteLine, [sign * (w - 0.9) - 0.089, 0.015], [sign * (w - 0.9) + 0.089, 0.015])
    const A = sign * (w - 0.71),
      B = sign * (w - 0.23)
    ribbon(parent, track, edge, [A, 0.009], [B, 0.084], 5)
    yield
    const guard = (m, left, right, period = 4, repeat = 1) =>
      ribbon(parent, track, m, left, right, period, repeat, sign)
    guard(stone, [sign * (w - 0.19), -0.11], [sign * w, 0.27], 3, 0.18)
    if (track.stunt) {
      const neon = glow(track.stunt.colors[sign === 1 ? 1 : 0])
      guard(stone, [sign * w, 0.24], [sign * w, 0.87], 3, 0.31)
      yield
      guard(neon, [sign * (w - 0.018), 0.72], [sign * (w - 0.018), 0.91])
      guard(neon, [sign * (w - 0.13), 0.125], [sign * (w - 0.13), 0.204])
      yield
      ribbon(parent, track, stone, [sign * (w + 0.08), -0.57], [sign * (w + 0.08), 0.018], 4, 0.31)
      const ground = ribbon(parent, track, soil, [sign * (w - 0.26), -0.1], [sign * (w + 38), -1.6], 6, 6)
      yield
      if (woods) {
        soil.userData.bank = true
        // Scalloped plough banks use the same snow/earth transition as the ground.
        const ridge = (i) => {
          const s = i * track.step
          const gap = shoulder(track, s, sign)
          const h = gap ? -0.36 : 1.18 + 0.28 * Math.sin(s * 0.4) + 0.22 * Math.cos(s * 0.96)
          return [sign * (w + 1.64 + 0.24 * Math.sin(s)), h, 0.95]
        }
        guard(soil, [sign * (w + 0.13), 0.33, 0.51], ridge, 3.7, 0.6)
        guard(soil, ridge, [sign * (w + 4.7), -0.44, 0.68], 3.7, 1)
      }
      const bottom = ribbon(parent, track, stone, [sign * (w + 38), -1.6], [sign * (w + 47), -32], 6, 5)
      const { start, end } = track.loop
      for (const m of [ground, bottom]) {
        const idx = m.geometry.index
        for (let i = 0; i < track.count; i++) {
          const s = i * track.step
          if (s > start - 2 && s < end + 3) idx.array.fill(0, i * 6, i * 6 + 6)
        }
      }
      continue
    }
    if (uid === 0) {
      for (let j = 0; j < 2; j++) {
        const h = 0.29 + 0.235 * j
        guard(rail, [sign * (w + 0.014), h], [sign * (w - 0.066), h + 0.109])
        guard(rail, [sign * (w - 0.066), h + 0.109], [sign * (w + 0.014), h + 0.203])
        yield
      }
    } else {
      guard(stone, [sign * w, 0.26], [sign * w, 0.78], 4, 0.31)
      guard(rail, [sign * w, 0.78], [sign * (w + 0.31), 0.78])
      if (uid === 1) guard(glow(0xbde7fc), [sign * w - 0.02, 0.767], [sign * w + 0.02, 0.767])
    }
    yield
    const cliff = (i) =>
      Math.max(0, Math.sin(0.017 * i + sign * 1.1) - 0.05) *
      Math.min(1, Math.max(0, Math.min(i, track.count - i) - 77) / 53)
    const foot = (i) => [sign * (w + 6), uid === 0 ? cliff(i) * 1.1 - 0.1 : -0.09, 0.86]
    ribbon(parent, track, soil, [sign * (w - 0.09), -0.17, 0.48], foot, 4, 1.5)
    if (uid === 0) {
      const wall = (i) => [
        sign * (w + 10 + Math.sin(i * 0.18) * 1.4),
        cliff(i) * (12 + 2.6 * Math.sin(i * 0.36) + 1.4 * Math.cos(i * 0.79)) - 0.3,
        0.65 + 0.16 * Math.cos(i * 0.63),
      ]
      const top = (i) => [sign * (w + 17), cliff(i) * (18 + 4 * Math.sin(i * 0.26)) + 1, 0.86]
      ribbon(parent, track, rock, foot, wall, 10, 1.3).castShadow = true
      ribbon(parent, track, rock, wall, top, 10, 1.2).castShadow = true
      const ledge = [sign * 33, -9, 0.72]
      ribbon(parent, track, soil, top, ledge, 9, 2)
      ribbon(parent, track, rock, ledge, [sign * 47, -49, 0.47], 9, 6)
    } else {
      const bank = [sign * 38, uid === 1 ? -2.95 : -1.02]
      ribbon(parent, track, soil, foot, bank, 6, 5)
      ribbon(parent, track, stone, bank, [sign * 40, -24], 5, 4)
    }
  }
  return { road, soil, rock, groundMap: soil.map }
}

function facade(city, rng) {
  const img = texture(1024, 2048, (c, width, height) => {
    c.scale(2, 2)
    const w = width / 2,
      h = height / 2
    c.fillStyle = city ? '#384352' : '#d7c09a'
    c.fillRect(0, 0, w, h)
    const sx = city ? 64 : 128,
      sy = city ? 64 : 256
    for (let y = 0; y < h; y += sy)
      for (let x = 0; x < w; x += sx) {
        const on = rng() < 0.28
        if (city) {
          c.fillStyle = '#101827'
          c.fillRect(x, y, sx, sy - 7)
          const g = c.createLinearGradient(x, y, x, y + sy)
          g.addColorStop(0, on ? (rng() > 0.45 ? '#ffe9b7' : '#cef3ff') : '#52647d')
          g.addColorStop(1, on ? '#bd7940' : '#142438')
          c.fillStyle = g
          c.fillRect(x + 4, y + 2, sx - 6, sy - 15)
          c.fillStyle = '#0c152588'
          if (rng() < 0.62) c.fillRect(x + 4, y + 2, sx - 6, rng() * 21)
          c.fillRect(x + 6, y + sy * 0.58, sx * 0.33, 17)
          c.fillStyle = '#b9defa55'
          c.fillRect(x + 4, y + 2, sx - 6, 1)
          c.fillStyle = '#0c1525aa'
          c.fillRect(x + 2, y + sy - 13, sx - 4, 2)
          for (let j = 0; j < 4; j++) {
            const l = x + 6 + j * 13
            if (on) {
              c.fillStyle = '#55362144'
              for (let k = 0; k < 8; k++) c.fillRect(l, y + 6 + k * 2, 11, 0.6)
              c.fillStyle = '#47321fa8'
              c.fillRect(l, y + 36 + rng() * 4, 7, 9)
            } else {
              c.fillStyle = '#bad6ff13'
              c.fillRect(l, y + 5, 1.3, 36)
            }
          }
          if (rng() < 0.21) {
            c.fillStyle = '#1f2c3b'
            c.fillRect(x + 26, y + 42, 30, 14)
            c.fillStyle = '#637582'
            c.fillRect(x + 27, y + 43, 28, 12)
            c.fillStyle = '#16283b'
            for (let f = 0; f < 7; f++) c.fillRect(x + 29 + f * 3.1, y + 45, 1.5, 8)
          }
        } else {
          c.fillStyle = '#76543c'
          c.fillRect(x + 24, y + 31, 80, 147)
          c.fillStyle = '#f8edd3'
          c.fillRect(x + 25, y + 35, 78, 143)
          c.fillStyle = on ? '#ffc365' : '#334142'
          c.fillRect(x + 33, y + 46, 62, 124)
          c.fillStyle = '#342c24'
          c.fillRect(x + 61, y + 46, 5, 124)
          c.fillRect(x + 33, y + 93, 62, 6)
          c.fillStyle = '#34504c'
          for (const j of [3, 102]) c.fillRect(x + j, y + 42, 23, 130)
          for (const l of [4, 103]) {
            for (let row = 0; row < 25; row++) {
              c.fillStyle = '#142d26'
              c.fillRect(x + l, y + 45 + row * 5, 21, 2.4)
              c.fillStyle = '#688373'
              c.fillRect(x + l, y + 48 + row * 5, 21, 1)
            }
          }
          c.fillStyle = '#786956'
          c.fillRect(x + 16, y + 175, 96, 12)
          c.fillStyle = '#a79679'
          c.fillRect(x, y + sy - 12, sx, 12)
          c.fillStyle = '#3a292333'
          c.fillRect(x + 18, y + 187, 100, 10)
          if (rng() > 0.5) {
            c.fillStyle = '#a3472d'
            c.fillRect(x + 24, y + 163, 82, 17)
            for (let j = 0; j < 62; j++) {
              c.fillStyle = ['#486034', '#748441', '#aa2741', '#f28e97'][j % 4]
              c.beginPath()
              c.arc(x + 26 + rng() * 77, y + 155 + rng() * 15, 1 + rng() * 4, 0, Math.PI * 2)
              c.fill()
            }
          }
          for (let i = 0; i < 1000; i++) {
            c.fillStyle = '#34281f18'
            c.fillRect(x + rng() * sx, y + rng() * sy, 2, rng() * 9)
          }
        }
      }
  })
  img.wrapS = img.wrapT = T.RepeatWrapping
  if (city) return harborGlass(img, true)
  const material = windows(img, 'town')
  material.vertexColors = true
  return material
}
function banner(text, bg, fg, wide = 1024) {
  const map = texture(wide, 128, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = fg
    c.font = 'italic 900 78px sans-serif'
    c.textAlign = 'center'
    c.fillText(text, w / 2, 93, w - 32)
  })
  return picture(map, { side: T.DoubleSide })
}
function* scenery(scene, track, halos, rock, sky, soil) {
  const rng = random(track.seed),
    w = track.width
  const city = track.id === 1 || track.id === 3,
    town = track.id === 2
  const tree = conifers()
  const grass = track.id === 0 || track.id === 4 ? meadow() : null
  const signals = [-1, 1].map((s) => banner(s > 0 ? '❯' : '❮', '#ffb816', '#101116', 128))
  const plaster = photo('white_plaster_02_diff')
  const tiles = track.id === 2 ? photo('clay_roof_tiles_diff') : null
  const materials = {
    finish: track.id === 5 ? glaze(soil.map) : sceneryPaint(),
    wood: track.id === 0 ? roughWood() : null,
    rooms: track.id === 0 ? chaletGlass(sky) : null,
    windows: track.id === 1 ? harborGlass(photo('harbor_offices')) : city || town ? frontage(city) : null,
    alternate: !track.stunt && (city || town) ? facade(city, rng) : null,
    wall: new T.MeshLambertMaterial({ map: plaster, bumpMap: plaster, bumpScale: 0.61 }),
    roof: track.id === 0
      ? clayTiles()
      : tiles && new T.MeshLambertMaterial({ map: tiles, bumpMap: tiles, bumpScale: 1.24 }),
    signs: (city
      ? ['N O V A', 'R I F T L I N E', 'H A R B O R', 'E L E K T R A']
      : ['CAFFÈ', 'AL SOLE', 'PANETTERIA', 'VINI']
    ).map((s, i) =>
      banner(s, city ? ['#ec5151', '#137188', '#8239b2', '#e67f30'][i] : '#412721', '#fff2dd', 640),
    ),
  }
  const gate = group(scene)
  for (const s of [-1, 1]) {
    box(gate, 0x161b22, s * (w + 0.5), 3.12, 0, 0.8, 6.4, 0.76)
    box(gate, glow(0xff5d20), s * (w + 0.5), 3.16, 0.41, 0.13, 6.29, 0.041)
  }
  box(gate, 0x141721, 0, 6.15, 0, w * 2 + 2, 1.79, 1)
  plane(gate, banner('///    R I F T L I N E    ///', '#14171d', '#fff8e9'), 0, 6.18, 0.52, w * 1.86, 1.42)
  const line = group()
  for (let j = -13; j < 13; j++)
    for (let i = 0; i < 2; i++) {
      const x = ((j + 0.5) * w) / 13,
        p = track.at(-0.23 + i * 0.45, x, 0.017)
      box(line, (i + j) % 2 === 0 ? 0xf9f3e5 : 0x343435, p.x, p.y, p.z, w / 13, 0.01, 0.45).rotation.z =
        p.bank
    }
  const chunks = []
  yield
  for (let start = 0; start < track.length; start += 112) {
    const part = group(scene)
    if (start === 0) part.add(line)
    const end = Math.min(start + 112, track.length)
    for (const side of [-1, 1]) {
      if (track.loop && start < track.loop.end + 4 && end > track.loop.start - 3) continue
      const anchor = (s, x, y = 0) => {
        const p = track.surface(s, side * x, y),
          g = group(part, p.x, p.y, p.z)
        if (p.q) g.quaternion.copy(p.q)
        else g.rotation.y = -p.h
        return g
      }
      for (let s = start; s < end; s += 4) {
        if (shoulder(track, s, side) > 0) continue
        const g = anchor(s, w + 0.105)
        if (track.id === 0) box(g, 0x65696c, 0, 0.341, 0, 0.11, 0.876, 0.141)
        if (s % 8 === 0)
          box(g, glow(side === 1 ? 0xff8c32 : 0xf4f3df), -side * 0.192, 0.646, 0, 0.067, 0.11, 0.124)
        const turn = track.at(s).curve
        if (turn * side < -0.012 && s % 12 === 0) {
          const sign = anchor(s, w + 0.47)
          cyl(sign, 0x343737, 0, 0.83, 0, 0.046, 0.046, 1.71, 6)
          plane(sign, signals[side < 0 ? 1 : 0], 0, 1.47, 0.05, 0.79, 0.87).rotation.y = -side * 0.43
        }
        if (s % (city ? 28 : 56) === 0 && (city || town || s % 112 === 0)) {
          const post = anchor(s, w + 0.64)
          if (s === 0) gate.add(post)
          const H = city ? 9 : 5.7
          cyl(post, 0x353c3e, 0, H * 0.5, 0, 0.063, 0.133, H, 7)
          rod(post, 0x353c3e, V(0, H, 0), V(-side * 2.5, H + 0.32, 0), 0.067, 6)
          box(post, 0x34363a, -side * 2.35, H + 0.32, 0, 1.038, 0.16, 0.48)
          box(post, glow(city ? 0xbfe9ff : 0xffe6b1), -side * 2.35, H + 0.219, 0, 0.84, 0.05, 0.39)
        }
      }
      details(track, start, end, side, anchor, rock, materials)
      if (track.stunt) continue
      if (city || town) {
        for (let s = start + (city ? 14 : 7); s < end; s += city ? 28 : 14) {
          const p = track.at(s)
          if (city && side === 1 && start % 560 === 0 && s < start + 58) continue
          if (town && side < 0 && (s < 66 || s > track.length - 85)) continue
          if (shoulder(track, s, side) > 0 || p.curve * side > 0.015 || rng() < (city ? 0.15 : 0.055)) continue
          const g = anchor(s, w + (city ? 6 + rng() * 4 : 3.8 + rng() * 1.9), -0.17)
          g.rotation.y -= (side * Math.PI) / 2
          if (city) skyline(g, materials, rng)
          else village(g, materials, rng)
          if (city && rng() < 0.64) {
            const far = anchor(s, w + 41 + rng() * 21, -0.61)
            far.rotation.y -= (side * Math.PI) / 2
            skyline(far, materials, rng)
          }
        }
      }
      if (track.id === 0 && side === 1 && (start === 0 || end > track.length - 70)) {
        for (let i = 0; i < 34; i++) {
          if (start === 0 && i > 24) continue
          if (i % 5 === 2) {
            const verge = anchor(start + i * 3.1, w + 3.6 + rng() * 1.8, -0.37)
            tree.plant(verge, rng, 8.5 + rng() * 3)
          }
          const g = anchor(start + i * 3.1, w + 11 + rng() * 5, -1.7)
          tree.plant(g, rng, 4 + rng() * 3)
          const back = anchor(start + i * 3.1 + rng() * 2, w + 16 + rng() * 3, -3.5)
          tree.plant(back, rng, 6.1 + rng() * 3.3)
        }
      }
      for (let k = 0; k < (city ? 1 : town ? 3 : 42); k++) {
        const s = start + rng() * (end - start)
        const dist = city || town ? w + 0.97 + rng() * 2.5 : w + 2 + rng() * 32
        if (
          (shoulder(track, s, side) > 0 && dist < w + 10) ||
          (track.id === 0 && dist < w + 14 && Math.abs(s - start - (side > 0 ? 93 : 18)) < 8) ||
          track.at(s).curve * side * dist > 0.68 ||
          (track.id === 0 && side === 1 && (s < 119 || s > track.length - 65))
        )
          continue
        const h = city || town ? 4 + rng() * 4 : 6 + rng() * 16
        const g = anchor(s, dist, dist > w + 14 ? -4 : -0.39)
        tree.plant(g, rng, h)
      }
    }
    if (town && start % 560 === 0) {
      const p = track.at(start, w + 23),
        tower = group(part, p.x, p.y, p.z)
      box(tower, materials.wall, 0, 11, 0, 6, 24, 6)
      cyl(tower, 0x923e24, 0, 27, 0, 0.11, 5.4, 8, 4).rotation.y = 0.785
      for (let j = 0; j < 4; j++) {
        const face = group(tower)
        face.rotation.y = (j * Math.PI) / 2
        box(face, 0x382f28, 0, 20, 3.02, 2.2, 3.82, 0.15)
        box(face, 0x84613b, 0, 22.43, 3.09, 6.8, 0.39, 0.39)
      }
    }
    halos.collect(part)
    bake(part, true, materials.finish)
    tree.flush(part)
    if (!track.loop || start > track.loop.end || end < track.loop.start)
      grass?.plant(part, track, start, end)
    chunks.push({ part, s: (start + end) * 0.5 })
    yield
  }
  const animate = track.stunt ? yield* festival(scene, track, chunks, tree, halos, rock, materials.finish) : null
  const roadsideProps = yield* roadside(scene, track, materials, tree)
  const glowLights = halos.finish(gate)
  bake(gate, true, materials.finish)
  return { chunks, animate, roadsideProps, tree, grass, gate, glowLights }
}

// Build off-scene. A superseded generator has no GPU resources or visible side effects.
export function* buildWorld(scene, track) {
  const root = group()
  const light = daylight(root, track, scene)
  const flakes = snowfall(root)
  const ground = new T.MeshLambertMaterial({
    color: track.id === 3 ? 0x0b0625 : track.id === 5 ? 0xff94be : 0x344c47,
  })
  const floor = plane(root, ground, 150, -11, 0, 2400, 2400)
  floor.renderOrder = 90
  floor.rotation.x = -Math.PI * 0.5
  floor.receiveShadow = true
  const tide = track.id === 1 || track.id === 2 ? harbor(root, light.sky) : null
  const strips = group(root)
  const { road, soil, rock, groundMap } = yield* pavement(strips, track)
  const drawRoad = roadRange(strips, track)
  const lights = illuminate(road, track)
  reflective(road, 0.62, 'road')
  const halos = neon(root, track)
  yield
  const { chunks, animate, roadsideProps, tree, grass, gate, glowLights } =
    yield* scenery(root, track, halos, rock, light.sky, soil)
  // These meshes are baked in world coordinates. Their wind, snow and
  // lighting animate via uniforms, so repeated camera passes can reuse
  // the same transforms. Breakable roadside objects remain dynamic.
  for (const { part } of chunks) {
    part.updateWorldMatrix(true, true)
    part.traverse((object) => {
      object.matrixAutoUpdate = object.matrixWorldAutoUpdate = false
    })
  }
  yield
  const textures = textureDetail(root, soil)
  let reduced = false
  let winter = false, shadowsDirty = false
  let viewS = 0, roadRadius = 0
  const distant = []
  return {
    root,
    track,
    sky: light.sky,
    dispose() {
      textures(false)
      tree.dispose()
      light.dispose()
      disposeScenery(root)
    },
    shadows(center, showroom) {
      const refresh = light.shadows(center, showroom, shadowsDirty)
      shadowsDirty = false
      return refresh
    },
    objects: roadsideProps.objects,
    capture(active) {
      // The cubemap is only 128 pixels across. Keep the sky and terrain
      // silhouette, but skip distant streets and rails in small reflections.
      tree.capture(active)
      for (const part of distant) part.visible = !active
      drawRoad(viewS, active ? Math.min(roadRadius, 275) : roadRadius)
    },
    update(s, center, time, weather, race, settings, orbit = false) {
      const { wet, rain, snow, night, ice } = weather
      const c = race?.player
      light.update(center, time, weather, settings)
      lights(c || track.at(s, -1.47), rain, wet, race?.lights ?? (night ? 1 : 0), night, snow, ice)
      flakes(center, time, snow, settings.particles)
      // The posts can cross the camera path when finishing near a rail.
      const gateChanged = gate.visible === orbit
      gate.visible = !orbit
      glowLights(settings.halos, weather)
      animate?.(time, center, s, settings.particles)
      tide?.(time)
      grass?.update(time, snow, settings.lowScenery)
      shadowsDirty = roadsideProps.update(s, time, race, settings.particles) || gateChanged
      if (winter !== snow > 0.16) {
        winter = snow > 0.16
        if (track.id === 0) soil.color.setRGB(...(winter ? [1, 1, 1] : [1.05, 1.48, 0.81]))
        if (groundMap) {
          soil.map = winter ? photo('snow_02_diff') : groundMap
          if (!settings.lowTextures) soil.bumpMap = soil.map
        }
      }
      textures(!!settings.lowTextures)
      if (reduced !== !!settings.lowScenery) {
        reduced = !!settings.lowScenery
        shadowsDirty = true
      }
      road.roughness = ice ? 0.19 : mix(0.96, 0.35, wet)
      road.metalness = ice ? 0.24 : mix(0.04, 0.27, wet)
      road.color.setScalar(track.id === 5 ? 3.5 : 1.04 - 0.36 * wet)
      const limit = reduced ? 149 : settings.distance ? (track.id === 0 ? 398 : 328) : 197
      viewS = s
      roadRadius = limit + 180
      drawRoad(s, roadRadius)
      distant.length = 0
      for (const { part, s: mid } of chunks) {
        const d = Math.abs(mid - s)
        const distance = Math.min(d, track.length - d)
        const loop = track.loop && s < track.loop.end + 100 && mid < track.loop.end + 121
        part.visible = distance < limit || !!loop
        if (part.visible && distance > 184 && !loop) distant.push(part)
      }
      tree.update(center, snow, reduced)
    },
  }
}
