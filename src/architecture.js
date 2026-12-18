import * as T from 'three'
import { box, cyl, glow, group, mesh, photo, plane } from './mesh.js'

export function clayTiles() {
  return new T.MeshStandardMaterial({
    map: photo('clay_roof_tiles_diff'),
    bumpMap: photo('clay_roof_tiles_disp', false),
    bumpScale: 0.105,
    roughness: 0.79,
    color: new T.Color().setRGB(1.42, 1.14, 1.03),
  })
}

export function chaletRoof(parent, tiles, eave, trim) {
  const pitch = 0.55
  for (const side of [-1, 1]) {
    const wing = group(parent, side * 2.24, eave + 1.08, 0)
    wing.rotation.z = -side * pitch
    // Keep the wood underneath separate from the weathered tile surface.
    box(wing, trim, 0, -0.06, 0, 5.46, 0.21, 7.26)
    const face = plane(wing, tiles, 0, 0.17, 0, 7.34, 5.48)
    // U follows the ridge, V points uphill on both sides. Set the repeats
    // on the mesh so the shared colour and height textures stay in register.
    face.rotation.set(-Math.PI / 2, 0, side * Math.PI / 2)
    const uv = face.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.2)
    for (const end of [-1, 1])
      box(wing, trim, 0, -0.016, end * 3.6, 5.48, 0.34, 0.13)
    box(wing, 0x883f27, side * 2.697, 0.1, 0, 0.085, 0.13, 7.32)
    // Exposed rafter tails and a metal gutter break up the eave from below.
    for (let i = -4; i <= 4; i++)
      box(wing, 0x553321, side * 2.21, -0.257, i * 0.8, 0.94, 0.2, 0.13)
    cyl(wing, 0x514b45, side * 2.79, 0.016, 0, 0.092, 0.092, 7.46, 8).rotation.x = Math.PI / 2
  }
  const ridge = eave + 1.08 + 2.24 * Math.tan(pitch) + 0.17 / Math.cos(pitch)
  for (let i = -7; i <= 7; i++)
    cyl(parent, i % 3 ? 0x9b492b : 0x894026, 0, ridge, i * 0.49, 0.147, 0.108, 0.53, 8).rotation.x = Math.PI / 2
}

// All buildings in a street share the same two maps. Vary paint, number
// of bays and starting floor in the geometry so the blocks can still batch.
export function frontage(city) {
  const map = photo(city ? 'harbor_offices' : 'ligurian_shutters')
  return new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    bumpMap: map,
    bumpScale: city ? 0.13 : 0.54,
    emissiveMap: city ? map : null,
    emissive: city ? 0xf3f4ff : 0,
  })
}

const plaster = [0xffc97e, 0xfd9e89, 0xfff6d5, 0xf58a6d, 0xffe6a1, 0xaccdbf, 0xe9a17c]
const glass = [0x93d9ef, 0xffc378, 0xd1d8ff, 0xb5c4d2, 0x7ceacf]
export function facadeBlock(parent, material, city, rng, width, height, depth, base) {
  const block = box(parent, material, 0, base + height / 2, -depth / 2, width, height, depth)
  block.geometry = block.geometry.clone()
  const uv = block.geometry.attributes.uv
  const colors = new Float32Array(uv.count * 3)
  const palette = city ? glass : plaster
  const tint = new T.Color(palette[Math.floor(rng() * palette.length)])
  const grid = material.userData.grid
  const [bays, floors] = grid ?? (city ? [16, 12] : [4, 4])
  const sizes = grid && new Float32Array(uv.count * 2)
  const u = Math.floor(rng() * bays),
    v = Math.floor(rng() * floors)
  const bay = city ? (1.25 + rng() * 0.55) * (16 / bays) : 2.45 + rng() * 0.59
  const rows = Math.max(1, Math.round(height / (city ? 3.42 : 3.13)))
  for (let j = 0; j < uv.count; j++) {
    const span = j < 8 ? depth : width
    const cols = Math.max(1, Math.round(span / bay))
    if (sizes) {
      sizes[2 * j] = span / cols
      sizes[2 * j + 1] = height / rows
    }
    uv.setXY(j, (u + uv.getX(j) * cols) / bays, (v + uv.getY(j) * rows) / floors)
    tint.toArray(colors, j * 3)
  }
  block.geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  if (sizes) block.geometry.setAttribute('baySize', new T.BufferAttribute(sizes, 2))
  return height / rows
}

// Glazed arches wrap the ground floor onto side streets. Reuse the same
// geometry on every return wall, including the breakable shops.
const arch = new T.CircleGeometry(0.94, 12, 0, Math.PI)
export function arcade(parent, side, w, d) {
  const g = group(parent, side * (w / 2 + 0.055), 0, -d / 2)
  g.rotation.y = (side * Math.PI) / 2
  for (const x of [-d * 0.29, 0, d * 0.29]) {
    const glass = 0x26373e
    mesh(g, arch, glass, x, 1.89, 0.02)
    box(g, glass, x, 0.92, 0, 1.88, 1.96, 0.045)
    box(g, 0x806244, x, 1.39, 0.035, 0.086, 2.79, 0.064)
    box(g, 0x806244, x, 1.87, 0.035, 1.87, 0.086, 0.064)
    box(g, 0x614032, x, 0.25, 0.035, 1.86, 0.72, 0.065)
  }
}

export function skyline(parent, materials, rng) {
  const w = 15 + rng() * 12,
    d = 13 + rng() * 9
  const style = Math.floor(rng() * 4)
  const light = glow([0xffbc53, 0x78cdff, 0xffe4ac, 0x86fff9][style])
  const h = style === 2 ? 15 + rng() * 13 : 28 + rng() * 72
  const stone = style === 2 ? 0xb39973 : 0x273344
  const surface = style === 1 ? materials.alternate : materials.windows
  const floor = facadeBlock(parent, surface, true, rng, w, h, d, 0)
  box(parent, stone, 0, -0.75, -d / 2, w + 0.6, 2.3, d + 0.6)
  box(parent, stone, 0, h, -d / 2, w + 0.6, 0.84, d + 0.6)
  box(parent, light, 0, h - 0.57, -d / 2, w + 0.3, 0.16, d + 0.3)
  // Recessed arcades on the quay and glazed lobbies under the towers.
  const bays = style === 2 ? 8 : 5
  for (let i = 0; i <= bays; i++) {
    const x = w * (i / bays - 0.5)
    box(parent, stone, x, 2.3, 0.52, 0.47, 5.2, 0.93)
    if (i < bays) box(parent, light, x + w / bays / 2, 4.26, 0.62, w / bays - 0.49, 0.13, 0.35)
  }
  box(parent, stone, 0, 4.63, 0.72, w + 0.8, 0.32, 2.46)
  if (style === 0 || style === 2) {
    for (let y = floor * 2; y < h - 0.5; y += floor * (style === 2 ? 1 : 4)) {
      box(parent, stone, 0, y, -d / 2, w + 0.5, 0.41, d + 0.5)
      if (style === 2) box(parent, light, 0, y - 0.24, -d / 2, w + 0.31, 0.095, d + 0.31)
    }
  } else {
    for (let j = 0; j < 5; j++) {
      const x = w * (j / 4 - 0.5)
      box(parent, stone, x, h / 2, 0.24, 0.54, h, 0.58)
      if (!(j % 4)) box(parent, light, x, h / 2, 0.54, 0.14, h, 0.11)
    }
  }
  if (style === 0 || style === 3) {
    // Setbacks and lit crowns break up the skyline seen across the bay.
    for (let k = 0; k < (style === 0 ? 3 : 1); k++) {
      const scale = 0.81 - k * 0.18
      const top = h + k * 5
      box(parent, stone, 0, top + 2.5, -d / 2, w * scale, 5, d * scale)
      box(parent, light, 0, top + 4.8, -d / 2, w * scale + 0.15, 0.34, d * scale + 0.15)
    }
  } else if (style === 1) {
    cyl(parent, stone, 0, h + 5, -d / 2, 0.12, 0.49, 11, 6)
    box(parent, glow(0xff3021), 0, h + 10.64, -d / 2, 0.5, 0.5, 0.5)
  }
  if (rng() < 0.33)
    plane(parent, materials.signs[Math.floor(rng() * materials.signs.length)], 0, 7, 0.58, w * 0.66, 2.3)
}

export function village(parent, materials, rng) {
  const w = 10.8 + rng() * 3.1,
    d = 10
  const floors = 2 + Math.floor(rng() * 5),
    h = 3.65 + floors * 3.14
  const surface = rng() < 0.23 ? materials.alternate : materials.windows
  facadeBlock(parent, surface, false, rng, w, h - 3.65, d, 3.65)
  const stone = rng() > 0.5 ? 0xead6ac : 0xc3b199
  box(parent, stone, 0, 1, -5, w + 0.08, 5.3, d + 0.08)
  for (const y of [3.62, h]) box(parent, stone, 0, y, -5, w + 0.47, 0.26, d + 0.45)
  for (const side of [-1, 1]) {
    arcade(parent, side, w, d)
    const x = side * w * 0.27
    box(parent, 0x584139, x, 1.31, 0.07, 3.41, 2.81, 0.17)
    box(parent, 0x233d43, x, 1.62, 0.18, 3.05, 1.95, 0.09)
    box(parent, 0x734937, x, 1.42, 0.24, 0.12, 2.34, 0.08)
    if (rng() < 0.56) {
      const y = 3.75 + 3.14 * Math.floor(rng() * floors)
      box(parent, stone, x, y, 0.39, 3.76, 0.19, 0.98)
      box(parent, 0x373432, x, y + 0.92, 0.86, 3.68, 0.065, 0.06)
      for (let k = -5; k <= 5; k++) box(parent, 0x373432, x + k * 0.36, y + 0.47, 0.86, 0.037, 0.93, 0.043)
    }
  }
  if (rng() < 0.78) {
    for (const side of [-1, 1])
      box(parent, materials.roof, 0, h + 0.77, -5 + side * 2.7, w + 0.89, 0.32, 5.98).rotation.x =
        side * 0.355
    box(parent, materials.wall, w * 0.24, h + 1, -5, 0.92, 3.7, 0.98)
  } else {
    box(parent, stone, 0, h + 0.46, 0, w, 0.81, 0.27)
    box(parent, materials.wall, -w * 0.21, h + 1.25, -5, 4, 2.5, 3.5)
  }
  if (rng() < 0.79) {
    const cloth = [0x9d3126, 0x25576b, 0xe9ac3a, 0x467766][Math.floor(rng() * 4)]
    for (let j = 0; j < 15; j++)
      box(
        parent,
        j % 2 ? 0xffedd7 : cloth,
        ((j - 7) * w) / 16,
        2.83,
        0.76,
        w / 16 + 0.002,
        0.12,
        1.62,
      ).rotation.x = 0.29
    plane(parent, materials.signs[Math.floor(rng() * materials.signs.length)], 0, 3.48, 0.26, 5, 0.7)
  }
}
