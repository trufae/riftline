import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const V = (...a) => new T.Vector3(...a)
export const group = (parent, x = 0, y = 0, z = 0) => {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
const paints = new Map()
export function mat(color, lit = true) {
  if (color?.isMaterial) return color
  const key = color + '-' + lit
  if (!paints.has(key))
    paints.set(key, lit ? new T.MeshLambertMaterial({ color }) : new T.MeshBasicMaterial({ color }))
  return paints.get(key)
}
export const glow = (color) => mat(color, false)
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(g, mat(m))
  parent?.add(obj)
  obj.position.set(x, y, z)
  return obj
}
const cube = new T.BoxGeometry()
export function box(parent, m, x, y, z, w, h, d, r = 0) {
  const obj = mesh(parent, r ? new RoundedBoxGeometry(w, h, d, 2, r) : cube, m, x, y, z)
  if (!r) obj.scale.set(w, h, d)
  return obj
}
export function cyl(parent, m, x, y, z, top, bottom, h, n = 16) {
  return mesh(parent, new T.CylinderGeometry(top, bottom, h, n), m, x, y, z)
}
export function rod(parent, m, a, b, r, n = 8) {
  const center = a.clone().lerp(b, 0.5)
  const o = cyl(parent, m, ...center.toArray(), r, r, distance(a, b), n)
  o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
  return o
}
const distance = (a, b) => a.distanceTo(b),
  up = V(0, 1, 0)
export function pipe(parent, m, pts, r, n = 8, segments = 16) {
  return mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), segments, r, n), m)
}
export function torus(parent, m, x, y, z, r, t, segments = 40) {
  return mesh(parent, new T.TorusGeometry(r, t, 10, segments), m, x, y, z)
}
export function plane(parent, m, x, y, z, w, h) {
  return mesh(parent, new T.PlaneGeometry(w, h), m, x, y, z)
}
export function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw?.(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function picture(map, opts = {}) {
  return new T.MeshBasicMaterial({ map, ...opts })
}
// Repeat a single relief tile across the painted windows. The frame depth
// stays the same whether a room is lit, dark or covered by a blind.
export function windows(map, style) {
  const town = style === 'town', neon = style === 'neon'
  const tile = town ? 128 : neon ? 32 : 64
  const height = texture(tile, town ? 256 : tile, (c, w, h) => {
    c.fillStyle = '#888'
    c.fillRect(0, 0, w, h)
    if (town) {
      c.fillStyle = '#ccc'
      c.fillRect(24, 31, 80, 147)
      c.fillStyle = '#222'
      c.fillRect(33, 46, 62, 124)
      c.fillStyle = '#999'
      c.fillRect(61, 46, 5, 124)
      c.fillRect(33, 93, 62, 6)
      c.fillStyle = '#ddd'
      for (const x of [3, 102]) {
        c.fillRect(x, 42, 23, 130)
        c.fillStyle = '#aaa'
        for (let i = 0; i < 25; i++) c.fillRect(x + 1, 45 + i * 5, 21, 2)
        c.fillStyle = '#ddd'
      }
      c.fillRect(0, 244, w, 12)
      c.fillStyle = '#fff'
      c.fillRect(16, 175, 96, 12)
    } else {
      c.fillStyle = '#222'
      c.fillRect(4, neon ? 1 : 2, w - 6, neon ? 18 : 49)
      c.fillStyle = '#bbb'
      if (!neon) c.fillRect(31, 2, 3, 49)
      c.fillRect(0, neon ? 22 : 52, w, neon ? 3 : 6)
    }
  })
  height.colorSpace = T.NoColorSpace
  height.wrapS = height.wrapT = T.RepeatWrapping
  height.repeat.set(neon ? 16 : town ? 4 : 8, neon ? 32 : town ? 4 : 16)
  return new T.MeshLambertMaterial({
    map,
    bumpMap: height,
    bumpScale: 1.65,
    emissiveMap: town ? null : map,
    emissive: town ? 0 : 0xffffff,
    emissiveIntensity: neon ? 0.88 : 0.65,
  })
}
const cache = new Map()
export function photo(name, srgb = true, extension = 'jpg') {
  if (!cache.has(name)) {
    const tex = new T.TextureLoader().load('./assets/' + name + '.' + extension)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 4
    if (srgb) tex.colorSpace = T.SRGBColorSpace
    cache.set(name, tex)
  }
  return cache.get(name)
}
const white = () => new T.Color(0xffffff)
export function geometry(pos, uv, index, colors) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Bake static groups by material. Flat paints share vertex colour buffers.
const bakedLit = new T.MeshLambertMaterial({ vertexColors: true })
const bakedFlat = new T.MeshBasicMaterial({ vertexColors: true })
// Subtle grain on painted scenery. Reuse the plaster already loaded for
// roadside buildings. Project in metres so large walls don't stretch it.
export function sceneryPaint() {
  const paint = new T.MeshLambertMaterial({ vertexColors: true, map: photo('white_plaster_02_diff') })
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv = vec2(position.x + position.z*.71, position.y + position.z*.83) * .53;`,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor.rgb *= clamp(.71 + texture2D(map,vMapUv).g * 1.18, .63, 1.22);',
    )
  }
  return paint
}
// Cached paints, cube geometry and photographs also belong to the live scene.
export function disposeScenery(root) {
  const shared = new Set([bakedLit, bakedFlat, ...paints.values()])
  const release = new Set()
  root.traverse((o) => {
    if (!o.geometry || !o.material) return
    if (o.isInstancedMesh) o.dispose()
    if (o.geometry !== cube) release.add(o.geometry)
    if (shared.has(o.material)) return
    release.add(o.material)
    if (o.material.map?.isCanvasTexture) release.add(o.material.map)
    if (o.material.bumpMap?.isCanvasTexture) release.add(o.material.bumpMap)
  })
  for (const resource of release) resource.dispose()
}

export function bake(root, shadows = false, finish = bakedLit) {
  const buckets = new Map()
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  root.traverse((o) => {
    if (!o.isMesh) return
    const src = o.material
    const tint =
      !src.map &&
      !src.transparent &&
      !src.vertexColors &&
      !src.envMap &&
      src.side === T.FrontSide &&
      (src.isMeshLambertMaterial || src.isMeshBasicMaterial)
    const m = tint ? (src.isMeshLambertMaterial ? finish : bakedFlat) : src
    const g = o.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    if (tint) {
      const c = src.color ?? white(),
        col = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < col.length; i += 3) c.toArray(col, i)
      g.setAttribute('color', new T.BufferAttribute(col, 3))
    }
    if (!buckets.has(m)) buckets.set(m, [])
    buckets.get(m).push(g)
  })
  root.clear()
  for (const [m, gs] of buckets) {
    const part = mesh(root, mergeGeometries(gs), m)
    if (shadows && !m.isMeshBasicMaterial) part.castShadow = part.receiveShadow = true
  }
  return root
}
export function shadowMaterial() {
  return picture(
    texture(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 10, 64, 64, 64)
      g.addColorStop(0, 'rgba(4,5,7,.96)')
      g.addColorStop(0.58, 'rgba(4,5,7,.66)')
      g.addColorStop(1, 'rgba(4,5,7,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
    }),
    { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 },
  )
}
