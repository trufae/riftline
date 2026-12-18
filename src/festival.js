import * as T from 'three'
import {
  group,
  mesh,
  plane,
  box,
  cyl,
  rod,
  pipe,
  torus,
  bake,
  geometry,
  texture,
  photo,
  windows,
  picture,
  glow,
  V,
} from './mesh.js'
import { rampProfile } from './stunts.js'
import { random } from './track.js'
import { boulder } from './scenery.js'
import { glaze, party, spectrum } from './sugar.js'
const sphere = new T.SphereGeometry(1, 14, 9)
function ball(parent, m, x, y, z, w, h, d) {
  const o = mesh(parent, sphere, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}

function streakMap() {
  const m = texture(512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0)
    for (const [x, col] of [
      [0, '#eaffff'],
      [0.02, '#08d1ff'],
      [0.15, '#044396'],
      [0.5, '#221073'],
      [0.85, '#044396'],
      [0.98, '#08d1ff'],
      [1, '#eaffff'],
    ])
      g.addColorStop(x, col)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.shadowBlur = 27
    c.shadowColor = '#00ffff'
    for (const y of [0, 256, 512]) {
      c.beginPath()
      c.moveTo(6, y + 62)
      c.lineTo(256, y - 95)
      c.lineTo(506, y + 62)
      c.lineWidth = 86
      c.strokeStyle = '#02c4ff'
      c.stroke()
      c.lineWidth = 41
      c.strokeStyle = '#ebffff'
      c.stroke()
    }
  })
  m.wrapT = T.RepeatWrapping
  return m
}

// Use the same road frames for the meshes, magnetic rails and vehicles.
function section(root, track, m, start, end, left, right, profile, repeat = 1) {
  const n = Math.ceil((end - start) / 1.1),
    pos = [],
    uv = [],
    indices = []
  for (let i = 0; i <= n; i++) {
    const s = start + ((end - start) * i) / n
    for (const offset of [left, right]) {
      const p = track.surface(s, offset, profile(s, offset))
      pos.push(p.x, p.y, p.z)
      uv.push(offset === left ? 0 : 1, (i / n) * repeat)
    }
    const a = 2 * i
    if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a)
  }
  return mesh(root, geometry(pos, uv, indices), m)
}
function ramps(root, track) {
  const arrows = streakMap(),
    boost = picture(arrows)
  const w = track.width
  for (const pad of track.pads) {
    section(root, track, boost, pad.s, pad.s + 14, pad.x - pad.half, pad.x + pad.half, () => 0.046, 2)
  }
  const rampTex = texture(1024, 512, (c, w, h) => {
    c.fillStyle = '#192439'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 512; i += 16) {
      c.fillStyle = i % 64 ? '#33465b' : '#9daec0'
      c.fillRect(0, i, w, 2)
    }
    c.fillStyle = '#ffae18'
    c.fillRect(0, 0, 55, h)
    c.fillRect(w - 55, 0, 55, h)
    for (let x = 0; x < w; x += 128) {
      c.fillStyle = '#0c1525'
      c.fillRect(x, 0, 4, h)
    }
    for (let j = 0; j < 2; j++)
      for (let y = 0; y < 512; y += 256) {
        c.lineWidth = 44
        c.strokeStyle = '#fff3c9'
        const x = j * 410 + 305
        c.beginPath()
        c.moveTo(x - 156, y + 193)
        c.lineTo(x, y + 64)
        c.lineTo(x + 156, y + 193)
        c.stroke()
      }
  })
  rampTex.wrapT = T.RepeatWrapping
  const deck = new T.MeshStandardMaterial({
    map: rampTex,
    emissiveMap: rampTex,
    emissive: 0x9b8060,
    metalness: 0.51,
    roughness: 0.36,
    side: T.DoubleSide,
  })
  for (const r of track.ramps) {
    const y = (s) => rampProfile(r, s).height + 0.033
    const ramp = section(root, track, deck, r.base, r.lip, -w, w, y, 3)
    ramp.castShadow = ramp.receiveShadow = true
    const p = track.surface(r.lip, 0, r.rise / 2)
    const lip = group(root, p.x, p.y, p.z)
    lip.quaternion.copy(p.q)
    box(lip, 0x1e242e, 0, 0, 0, w * 2, r.rise, 0.09)
    box(lip, glow(0xffac20), 0, r.rise / 2, 0, w * 2, 0.124, 0.23)
    for (const side of [-1, 1]) {
      const a = side * w,
        b = side * (w + 0.07)
      section(
        root,
        track,
        new T.MeshLambertMaterial({ color: 0x30374a, side: T.DoubleSide }),
        r.base,
        r.lip,
        a,
        b,
        (s, x) => (x === a ? 0 : y(s)),
      )
      section(
        root,
        track,
        glow(0xff9f22),
        r.base,
        r.lip,
        side * w - 0.12,
        side * w + 0.12,
        (s) => y(s) + 0.05,
      )
    }
  }
  return arrows
}
function neonWindows(rng) {
  const map = texture(512, 1024, (c, w, h) => {
    c.fillStyle = '#140d2c'
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 32) {
      const on = rng()
      for (let x = 0; x < w; x += 32) {
        const lit = rng()
        c.fillStyle = lit > 0.73 ? (on > 0.6 ? '#f569bb' : '#4ad5f7') : lit > 0.38 ? '#373565' : '#221f42'
        c.fillRect(x + 4, y + 1, 26, 18)
        c.fillStyle = '#100c2799'
        c.fillRect(x + 6, y + 9, 13, 11)
      }
      if (on > 0.83) {
        c.fillStyle = '#5e30c4'
        c.fillRect(0, y + 23, w, 2)
      }
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return windows(map, 'neon')
}
function holo() {
  return picture(
    texture(512, 1024, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#31136b')
      g.addColorStop(0.58, '#b20b74')
      g.addColorStop(1, '#190c34')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      c.save()
      c.beginPath()
      c.arc(256, 364, 203, 0, 7)
      c.clip()
      for (let i = 0; i < 25; i++) {
        c.fillStyle = 'hsl(' + (48 - i * 3) + ' 100% 65%)'
        c.fillRect(0, 155 + 17 * i, w, 17 - i * 0.43)
      }
      c.restore()
      c.font = 'italic 900 196px sans-serif'
      c.fillStyle = '#d5ffff'
      c.textAlign = 'center'
      c.fillText('ION', 256, 792, 460)
      c.font = 'bold 54px sans-serif'
      c.fillText('D I S T R I C T', 256, 895)
      for (let j = 0; j < h; j += 5) {
        c.fillStyle = '#39245744'
        c.fillRect(0, j, w, 1)
      }
    }),
    { side: T.DoubleSide },
  )
}
// One sheet for the narrow projecting signs on the shopping streets.
// Their different heights and setbacks give the neon depth at driving speed.
function nightSigns() {
  const signs = [
    ['ARCADE', '#e63627'],
    ['RAMEN', '#ff9123'],
    ['METRO', '#0086cb'],
    ['HOTEL', '#ee2167'],
    ['MUSIC', '#6b35fa'],
    ['CAFE', '#009e95'],
    ['TURBO', '#f94220'],
    ['ION', '#097bb9'],
  ]
  const map = texture(1024, 1024, (c) => {
    signs.forEach(([word, color], i) => {
      c.save()
      c.translate(i * 128, 0)
      c.fillStyle = '#090f26'
      c.fillRect(0, 0, 128, 1024)
      c.fillStyle = color
      c.fillRect(4, 4, 120, 1016)
      c.fillStyle = i % 3 === 1 ? '#35182a' : '#15162b'
      c.fillRect(11, 126, 106, 768)
      c.fillStyle = '#fff6db'
      c.textAlign = 'center'
      c.font = '900 58px sans-serif'
      c.fillText(['8F', '24', 'M', '5F', 'FM', '7F', 'GT', '03'][i], 64, 87, 96)
      c.font = '900 93px sans-serif'
      for (let j = 0; j < word.length; j++) {
        const y = 538 + (j - (word.length - 1) / 2) * 114
        c.fillStyle = color
        c.fillText(word[j], 65, y + 5)
        c.fillStyle = i % 2 ? '#fff1be' : '#c9ffff'
        c.fillText(word[j], 62, y)
      }
      for (let j = 0; j < 3; j++) c.fillRect(26, 923 + j * 24, 76, 11)
      c.fillStyle = '#0a122734'
      for (let j = 0; j < 1024; j += 5) c.fillRect(0, j, 128, 1)
      c.restore()
    })
  })
  return picture(map, { side: T.DoubleSide })
}

function marquee(g, sheet, index, x, y, z, h) {
  const sign = group(g, x, y, z)
  sign.rotation.y = Math.sign(x) * 0.79
  box(sign, 0x14162d, 0, 0, 0, h * 0.184, h + 0.28, 0.42)
  const face = plane(sign, sheet, 0, 0, 0.23, h * 0.17, h)
  const uv = face.geometry.attributes.uv
  for (let j = 0; j < uv.count; j++) uv.setX(j, (index + 0.012 + uv.getX(j) * 0.976) / 8)
}

function tower(g, rng, windows, ad, color, signs) {
  const h = 35 + rng() * 108,
    w = 12 + rng() * 12
  const style = Math.floor(rng() * 4)
  const block = box(g, windows, 0, h / 2 - 9, 0, w, h + 18, w)
  block.geometry = block.geometry.clone()
  const uv = block.geometry.attributes.uv
  const shift = Math.floor(rng() * 16)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (shift + uv.getX(i) * (style === 0 ? 9 : 16)) / 16, (uv.getY(i) * (h + 18)) / 93)
  }
  for (const side of [-1, 1]) {
    box(g, 0x181329, w * 0.48 * side, h * 0.5, w * 0.51, w * 0.09, h, 1.3)
    box(g, glow(color), w * 0.48 * side, h * 0.5, w * 0.56, 0.29, h, 0.24)
  }
  if (style === 0 || style === 3) {
    for (let i = 10; i < h; i += style === 0 ? 12 : 21) box(g, glow(color), 0, i, 0, w + 1, 0.23, w + 1)
  } else {
    box(g, 0x211c38, 0, h + 4, 0, w * 0.66, 9, w * 0.66)
    for (const y of [h, h + 8.5]) box(g, glow(color), 0, y, 0, w * 0.72, 0.4, w * 0.72)
    for (let i = -2; i < 3; i++) box(g, 0x383052, i * w * 0.17, h * 0.5, w * 0.51, 0.36, h, 0.58)
  }
  if (signs) {
    const z = w * 0.56
    const base = Math.floor(rng() * 8)
    if (style === 3) plane(g, ad, 0, 20, z + 0.24, w * 0.72, w * 1.44)
    for (const side of [-1, 1]) {
      const height = 11 + rng() * 13
      const x = side * w * 0.38
      marquee(g, signs, side > 0 ? base : (base + 3) % 8, x, 6 + height / 2, z + 1.75, height)
      for (const y of [7, 5 + height]) box(g, 0x211935, x, y, z + 0.6, 0.32, 0.32, 2.4)
    }
    const hue = [0xffab37, 0x39e6ed, 0xff467d, 0xffeff0][style]
    box(g, 0x241332, 0, 5.26, z, w, 0.65, 2.9)
    box(g, glow(hue), 0, 5.29, z + 1.5, w, 0.26, 0.15)
    for (let j = 0; j < 6; j++) box(g, glow(hue), ((j - 2.5) * w) / 6, 3.64, z - 0.21, w * 0.125, 1.61, 0.17)
  }
  cyl(g, glow(0xff248d), 0, h + 5, 0, 0.063, 0.17, 12, 6)
}
function peppermint() {
  const map = texture(512, 512, (c, w, h) => {
    const img = c.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x - 256,
          v = y - 256,
          r = Math.hypot(u, v)
        const a = Math.sin(9 * Math.atan2(v, u) - r * 0.054)
        const t = T.MathUtils.smoothstep(a, -0.07, 0.07)
        const edge = Math.pow(1 - Math.abs(a), 4)
        const k = (y * w + x) * 4
        img.data.set([255 - 22 * edge, 249 - 226 * t, 217 - 129 * t + 30 * edge, 255], k)
      }
    c.putImageData(img, 0, 0)
  })
  return glaze(map, false)
}
function candy(g, rng, pepper, pop, color) {
  const h = 6 + rng() * 10,
    r = h * 0.266
  cyl(g, 0xffebe3, 0, h * 0.5 - 2, 0, 0.21, 0.23, h + 4, 10)
  g.rotation.y += rng() * 0.7 - 0.35
  if (rng() > 0.48) {
    mesh(g, pop, pepper, 0, h, 0).scale.set(r, r, r * 0.36)
    torus(g, 0xffede2, 0, h, 0, r, 0.092, 36)
  } else {
    torus(g, 0xb85e3b, 0, h, 0, r * 0.8, r * 0.33, 26)
    torus(g, color, 0, h, 0.22 * r, r * 0.8, r * 0.299, 26)
    for (let j = 0; j < 19; j++) {
      const angle = rng() * Math.PI * 2,
        rho = (0.69 + rng() * 0.23) * r
      cyl(
        g,
        spectrum[j % 7],
        rho * Math.cos(angle),
        h + rho * Math.sin(angle),
        (0.22 + Math.sqrt(0.299 ** 2 - (rho / r - 0.8) ** 2)) * r,
        0.074,
        0.074,
        0.44,
        6,
      ).rotation.z = rng() * 4
    }
  }
}
function wafer() {
  const rng = random(185)
  const map = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#d67837'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 8000; i++) {
      c.fillStyle = i % 2 ? '#76311d55' : '#ffedaf55'
      c.fillRect(rng() * w, rng() * h, 2, 2)
    }
    for (const [dy, color] of [
      [0, '#84382480'],
      [3, '#ffe4959c'],
    ]) {
      c.strokeStyle = color
      c.lineWidth = 3
      c.beginPath()
      for (let x = -w; x <= 2 * w; x += 32) {
        c.moveTo(x, dy - 8)
        c.lineTo(x + w + 16, dy + h + 8)
        c.moveTo(x, dy - 8)
        c.lineTo(x - w - 16, dy + h + 8)
      }
      c.stroke()
    }
  })
  return new T.MeshLambertMaterial({ map, bumpMap: map, bumpScale: 0.28 })
}

function gingerbread(g, rng, biscuit, pepper) {
  const cream = 0xfff3d9
  const flavor = Math.floor(rng() * 5)
  const icing = [0xff78a4, 0x56e1ce, 0xbd8af5, 0xfff5dc, 0xf94465][flavor]
  const wall = flavor === 3 ? 0xf78884 : biscuit
  g.scale.set(0.88 + rng() * 0.53, 0.9 + rng() * 0.54, 1)
  box(g, wall, 0, 1.65, 0, 8, 5.3, 6.6)
  for (const side of [-1, 1]) {
    const z = side * 3.3
    mesh(g, geometry([-4 * side, 4.3, z, 4 * side, 4.3, z, 0, 8.3, z], [0, 0, 1, 0, 0.5, 1], [0, 1, 2]), wall)
    box(g, icing, side * 2.34, 6.06, 0, 6.82, 0.45, 8).rotation.z = (-side * Math.PI) / 4
    rod(g, cream, V(0, 8.48, 4), V(side * 4.75, 3.73, 4), 0.23)
    for (let i = 0; i < 5; i++) {
      const x = 0.62 + i * 0.9
      cyl(g, spectrum[(flavor + i) % 7], side * x, 8.51 - x, 4.14, 0.29, 0.34, 0.32, 9).rotation.x =
        Math.PI / 2
    }
    const x = side * 2.42
    box(g, cream, x, 2.47, 3.34, 2.08, 2.2, 0.2)
    box(g, glow(0xffbd56), x, 2.47, 3.46, 1.73, 1.85, 0.08)
    box(g, 0x793449, x, 2.47, 3.54, 0.12, 1.96, 0.1)
    box(g, 0x793449, x, 2.47, 3.54, 1.83, 0.12, 0.1)
    for (let i = 0; i < 9; i++)
      cyl(g, i % 2 ? 0xef335a : cream, side * 3.89, i * 0.5, 3.3, 0.25, 0.25, 0.5, 8)
  }
  mesh(g, new T.CircleGeometry(1.065, 32), pepper, 0, 5.71, 3.36)
  box(g, cream, 0, 1.66, 3.4, 2.24, 3.5, 0.24)
  box(g, flavor === 3 ? 0x37bab3 : icing, 0, 1.56, 3.56, 1.86, 3.35, 0.14)
  ball(g, 0xffb534, 0.61, 1.7, 3.7, 0.15, 0.15, 0.15)
  if (flavor % 2) {
    box(g, biscuit, 2.71, 6.72, -1.7, 1.23, 3.6, 1.26)
    box(g, cream, 2.71, 8.46, -1.7, 1.51, 0.53, 1.52)
  }
}

function rainbow(g) {
  for (let j = 0; j < 7; j++) {
    const geo = new T.TorusGeometry(11 + j * 0.68, 0.36, 7, 48, Math.PI)
    mesh(g, geo, glow(spectrum[6 - j]))
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++)
      ball(g, 0xffecfb, side * (11 + i * 1.32), 0.58 + Math.sin(i), 0, 2.1, 2.1, 1.92)
}
function forest(g, rng, tree, stone) {
  const h = 11 + rng() * 20
  tree.plant(g, rng, h)
  if (rng() > 0.82) {
    const rock = boulder(g, stone, rng)
    rock.scale.set(2 + rng() * 2, rng() * 4 + 1, 2.3)
    rock.rotation.y = rng() * 6
  }
}

// Match the bottom edges of the two retaining walls. Follow the track's
// local down vector through the inversion, including the lateral twist.
export function loopDeck(track) {
  const { start, end } = track.loop
  const half = track.width + 0.08
  const vertices = [], uv = [], indices = []
  for (let i = Math.floor(start / track.step) - 2; i <= Math.ceil(end / track.step) + 2; i++) {
    const s = i * track.step
    const k = vertices.length / 3
    for (const x of [-half, 0, half]) {
      const p = track.surface(s, x, -0.57)
      vertices.push(p.x, p.y, p.z)
      uv.push(x / 4, s / 4)
    }
    if (k) {
      for (const j of [k, k + 1]) indices.push(j - 3, j, j - 2, j - 2, j, j + 1)
    }
  }
  return geometry(vertices, uv, indices)
}

export function* festival(root, track, chunks, tree, halos, stone, finish) {
  const rng = random(track.seed * 41),
    w = track.width
  const cyber = track.id === 3,
    woods = track.id === 4
  const windows = cyber ? neonWindows(rng) : null,
    ad = cyber ? holo() : null,
    signs = cyber ? nightSigns() : null,
    pepper = track.id === 5 ? peppermint() : null,
    biscuit = track.id === 5 ? wafer() : null
  const arrows = ramps(root, track)
  let celebrate, pop
  if (pepper) {
    celebrate = party(root, track)
    pop = new T.SphereGeometry(1, 28, 16)
    const { position, uv } = pop.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + position.getX(i) * 0.5, 0.5 + position.getY(i) * 0.5)
  }
  const panels = photo('blue_metal_plate_diff')
  const deck = mesh(root, loopDeck(track), new T.MeshLambertMaterial({
    map: panels, bumpMap: panels, bumpScale: 0.32, color: cyber ? 0x9acaec : 0xe9effd,
  }))
  deck.castShadow = deck.receiveShadow = true
  yield
  const { start: entry, end: exit } = track.loop
  for (const { part, s: mid } of chunks) {
    const props = group(part)
    const anchor = (s, x, y = 0) => {
      const p = track.surface(s, x, y),
        o = group(props, p.x, p.y, p.z)
      o.quaternion.copy(p.q)
      return o
    }
    const base = mid - 56
    for (let i = 0; i < 14; i++) {
      const s = base + i * 8
      if (s > track.length) continue
      const loop = s > entry - 3 && s < exit + 3
      const color = track.stunt.colors[(i >> 1) % 2]
      if (loop || cyber || i % 3 === 0) {
        const g = anchor(s, 0)
        for (const sign of [-1, 1]) {
          const x = sign * (w + 0.35)
          box(g, 0x132331, x, 0.52, 0, 0.41, 1.45, 0.54)
          box(g, glow(color), x, 1.22, 0, 0.47, 0.36, 0.57)
          if (loop || (cyber && i % 4 === 0)) {
            rod(g, 0x142035, V(x, 0, 0), V(x, 6, 0), 0.21)
            rod(g, glow(color), V(x, 1, 0.21), V(x, 6, 0.21), 0.072)
            rod(g, glow(color), V(x, 6, 0), V(x * 0.67, 8, 0), 0.13)
          }
        }
        if (loop && i % 3 === 0) box(g, glow(color), 0, 8, 0, w * 1.43, 0.17, 0.22)
      }
      if (loop) continue
      const clear = s > entry - 62 && s < exit + 79
      if (!clear && track.id === 5 && i === 2) rainbow(anchor(s, 0))
      if (woods && i === 4 && !clear) {
        const g = anchor(s, 0)
        for (const sign of [-1, 1]) {
          cyl(g, 0x593821, sign * (w + 0.74), 4, 0, 0.39, 0.45, 10, 9)
          rod(g, 0x573422, V(sign * (w + 0.74), 4, 0), V(sign * w * 0.53, 8, 0), 0.27)
        }
        box(g, 0x593921, 0, 8, 0, w * 2 + 3.1, 0.68, 0.94)
        for (let l = -4; l <= 4; l++) ball(g, glow(0xffcc66), l * 1.75, 7.27, 0, 0.22, 0.38, 0.22)
      }
      for (const sign of [-1, 1]) {
        const dist = (clear ? 52 : w + 3) + rng() * 5
        if (woods) {
          const clearing = Math.abs(i * 8 - (sign > 0 ? 93 : 18)) < 12
          for (let k = clearing ? 2 : 0; k < 4; k++) {
            const g = anchor(s + rng() * 8, sign * (dist + k * 6), -1.6)
            forest(g, rng, tree, stone)
          }
        } else if (cyber && i % 3 === 0) {
          const g = anchor(s, sign * (dist + 15), -2)
          g.rotateY(-sign * 1.06)
          tower(g, rng, windows, ad, color, signs)
          const b = anchor(s + 11, sign * (dist + 53 + rng() * 28), -7)
          tower(b, rng, windows, ad, track.stunt.colors[1])
        } else if (track.id === 5 && i % 2 === 0) {
          const house = !clear && (sign > 0 ? i === 8 || i === 12 : i === 4 || i === 0)
          const g = anchor(s, sign * (house ? w + 10 : dist), -0.36)
          if (house) {
            g.rotateY(-sign * 0.99)
            gingerbread(g, rng, biscuit, pepper)
          } else candy(g, rng, pepper, pop, spectrum[Math.floor(7 * rng())])
          const hill = anchor(s, sign * (dist + (house ? 26 : 22)))
          ball(hill, spectrum[i % 7], 0, -5, 0, 17, 9 + rng() * 8, 16)
          ball(hill, 0xffeffa, -sign * 12, -3, 7, 7, 5, 6)
        }
      }
    }
    halos.collect(props)
    bake(props, true, finish)
    tree.flush(part)
    yield
  }
  return (time, center, s, particles) => {
    arrows.offset.y = -time * 1.3
    celebrate?.(time, center, s, particles)
  }
}
