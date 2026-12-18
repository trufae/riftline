import * as T from 'three'
import { box, group, plane, cyl, mesh, glow, bake, V } from './mesh.js'
import { arcade, facadeBlock } from './architecture.js'
import { random, clamp } from './track.js'

function storefront(g, type, windows, material, signs, rng) {
  const color = type === 3 ? 0x1afaff : type === 2 ? 0xffba70 : 0x9adeff
  const h = type === 2 ? 3.14 * (2 + Math.floor(rng() * 4)) : 15 + rng() * 18
  // Keep the structural columns and upper storeys standing after a strike.
  const floor = facadeBlock(g, windows, type !== 2, rng, 10.8, h, 6.5, 3.4)
  box(g, type === 2 ? 0xbb694a : 0x354151, 0, h + 3.45, -3.25, 11.25, 0.4, 6.88)
  if (type === 2) {
    for (const side of [-1, 1]) {
      arcade(g, side, 10.8, 6.5)
      box(g, 0xb55a35, 0, h + 4.15, -3.25 + 1.74 * side, 11.53, 0.28, 3.89).rotation.x = side * 0.38
      box(g, 0xeee1c8, side * 5.24, (h + 3.4) / 2, -3.26, 0.29, h + 3.4, 6.66)
    }
  } else {
    const light = glow(rng() > 0.5 ? color : 0xffb95a)
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        box(g, 0x192f44, side * 5.44, 1.66, -0.65 - j * 1.29, 0.08, 3.03, 1.16)
        box(g, light, side * 5.48, 3.03, -0.65 - j * 1.29, 0.06, 0.085, 1.16)
      }
    for (let i = type === 1 ? 3.4 + floor : 8; i < h + 3.3; i += type === 1 ? 3 * floor : 8.6)
      box(g, light, 0, i, -3.25, 10.93, 0.14, 6.67)
  }
  for (const x of [-5.1, 5.1]) box(g, material, x, 1.56, -3.28, 0.6, 3.98, 6.6)
  box(g, material, 0, 1.5, -6.5, 10.8, 4, 0.32)
  box(g, 0x141c26, 0, 3.67, -3, 11.3, 0.51, 7.6)
  box(g, glow(color), 0, 3.52, 0.83, 11.16, 0.09, 0.08)
  plane(g, signs[Math.floor(rng() * signs.length)], 0, 4.59, 0.16, 8.52, 1.15)
  for (let i = 0; i < 5; i++) {
    box(g, 0x394251, 0, 0.24 + i * 0.44, -5.7, 9.5, 0.063, 0.95)
    for (let x = -4; x < 4; x += 0.74)
      box(g, rng() > 0.5 ? 0x97795a : 0x668baa, x, 0.45 + i * 0.44, -5.55, 0.62, 0.34, 0.43)
  }
  const front = group(g)
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 1.21
    box(front, 0x324652, x, 1.57, 0.013, 1.17, 3.2, 0.09)
    box(front, 0x81aab8, x, 1.95, 0.074, 1.083, 2.13, 0.027)
    box(front, 0x283543, x, 1.9, 0.102, 1.12, 0.073, 0.046)
    box(front, 0x374858, x, 0.36, 0.13, 1.19, 0.66, 0.24)
    box(front, glow(color), x, 2.9, 0.1, 1.1, 0.033, 0.05)
    if (i === 3 || i === 4) box(front, 0xafbdc4, x, 1.26, 0.15, 0.044, 0.51, 0.069)
  }
  return front
}
export function* roadside(root, track, materials, tree) {
  const rng = random(track.seed * 7),
    objects = []
  for (const b of track.bays) {
    const p = track.surface(b.s, b.offset),
      g = group(root, p.x, p.y - 0.18, p.z)
    if (p.q) g.quaternion.copy(p.q)
    else g.rotation.y = -p.h
    g.rotateY(-b.side * Math.PI * 0.5)
    let front, treeHeight
    const tint =
      b.type === 'tree' ? 0x365335 : b.type === 'sweet' ? 0xfa468b : track.id === 3 ? 0x5154c5 : 0x8c949d
    if (b.type === 'building') {
      g.translateZ(b.half)
      front = storefront(g, track.id, materials.windows, materials.wall, materials.signs, rng)
    } else {
      front = group(g, 0, 0.41)
      if (b.type === 'tree') {
        cyl(g, 0x644b35, 0, 0.23, 0, 0.41, 0.54, 0.79, 9)
        treeHeight = 12 + rng() * 6
      } else {
        cyl(front, 0xfabccf, 0, 2, 0, 0.28, 0.26, 5)
        mesh(front, new T.SphereGeometry(1.63, 18, 12), tint, 0, 5, 0)
        for (let i = 0; i < 4; i++) cyl(front, 0xffffff, 0, 0.9 * i, 0, 0.293, 0.293, 0.38)
      }
    }
    g.remove(front)
    bake(g, true)
    if (treeHeight) tree.falling(front, treeHeight)
    else bake(front, true)
    g.add(front)
    objects.push({ b, g, front, tint, pos: V(p.x, p.y, p.z), fall: 0 })
    yield
  }
  const chips = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0.18 }),
    240,
  )
  chips.frustumCulled = false
  root.add(chips)
  const shards = [],
    dummy = new T.Object3D()
  let prevTime = 0
  return {
    objects,
    update(s, time, race, enabled) {
      const dt = clamp(time - prevTime, 0, 0.06)
      prevTime = time
      let dirty = false
      for (const o of objects) {
        const d = Math.abs(o.b.s - s)
        o.g.visible = Math.min(d, track.length - d) < 171
        const before = o.fall
        if (!race || !o.b.broken) o.fall = 0
        else o.fall = Math.min(1, o.fall + dt * 1.52)
        if (o.g.visible && (!!before !== !!o.fall || Math.floor(before * 4) !== Math.floor(o.fall * 4)))
          dirty = true
        o.front.visible = !o.fall || o.b.type !== 'building'
        o.front.rotation.x = -1.52 * o.fall * o.fall
      }
      if (!race || !enabled) shards.length = 0
      if (race)
        for (const { b, speed } of race.hits.splice(0)) {
          if (!enabled) continue
          const glass = b.type === 'building',
            q = track.surface(b.s, b.offset - b.side * b.half)
          for (let j = 0; j < 68; j++) {
            const color = glass
              ? [0xbeeaff, 0x709aac, 0x344351, 0xffffff]
              : b.type === 'tree'
                ? [0x8c582e, 0x4f7734, 0x533326, 0xd3a164]
                : [0xff0071, 0x00eeff, 0xfbce15, 0xeeeef1]
            shards.push({
              p: V(q.x + rng() - 0.5, q.y + rng() * 2, q.z + rng() - 0.5),
              floor: q.y,
              v: V(rng() - 0.5, rng() * 0.78, rng() - 0.5).multiplyScalar(Math.min(20, 6 + speed * 0.28)),
              life: 2.4 + rng(),
              scale: V(0.06 + rng() * 0.16, 0.07 + rng() * 0.35, glass ? 0.019 : 0.074),
              color: new T.Color(color[j % 4]),
            })
          }
        }
      if (shards.length > 240) shards.splice(0, shards.length - 240)
      let n = 0
      for (let i = shards.length - 1; i >= 0; i--) {
        const a = shards[i]
        a.life -= dt
        if (a.life <= 0) {
          shards.splice(i, 1)
          continue
        }
        a.v.y -= 12 * dt
        a.p.addScaledVector(a.v, dt)
        if (a.p.y < a.floor) {
          a.p.y = a.floor + 0.02
          a.v.y *= -0.34
          a.v.x *= 0.76
          a.v.z *= 0.76
        }
        dummy.position.copy(a.p)
        dummy.scale.copy(a.scale).multiplyScalar(Math.min(1, a.life * 3))
        dummy.rotation.set(a.life * 7 + i, a.life * 4, i)
        dummy.updateMatrix()
        chips.setMatrixAt(n, dummy.matrix)
        chips.setColorAt(n++, a.color)
      }
      chips.count = n
      chips.visible = n > 0
      if (n) {
        chips.instanceMatrix.needsUpdate = true
        chips.instanceColor.needsUpdate = true
      }
      return dirty
    },
  }
}
