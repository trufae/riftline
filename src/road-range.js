import { BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mod } from './track.js'

// Draw both sides of the road together. Interleave indices by track
// sample, not by mesh, so each material still takes one contiguous range.
function batchStrips(group, count) {
  const batches = new Map()
  for (const mesh of group.children) {
    if (!mesh.geometry.userData.offsets) continue
    const key = mesh.material.id + '-' + mesh.castShadow + '-' + mesh.receiveShadow
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(mesh)
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue
    const sources = meshes.map((mesh) => mesh.geometry)
    const merged = mergeGeometries(sources)
    const indices = merged.index.array
    const offsets = new Uint32Array(count + 1)
    let dest = 0
    for (let i = 0; i < count; i++) {
      let base = 0
      for (const source of sources) {
        const from = source.userData.offsets
        const index = source.index.array
        for (let j = from[i]; j < from[i + 1]; j++) indices[dest++] = base + index[j]
        base += source.attributes.position.count
      }
      offsets[i + 1] = dest
    }
    merged.userData.offsets = offsets
    meshes[0].geometry = merged
    group.remove(...meshes.slice(1))
  }
}

// Lap-ordered strips share the same longitudinal samples. Duplicate only
// the leading indices needed to cross the start line in one draw. No
// vertices move or upload during a lap, including at the seam.
export function roadRange(group, track) {
  const count = track.count
  batchStrips(group, count)
  const max = Math.min(Math.ceil(1170 / track.step), count)
  const strips = group.children.map(({ geometry }) => {
    const source = geometry.index.array
    // A shoulder, gravel marking or stunt loop can skip a different
    // number of triangles on each strip at the same track sample.
    const offsets = geometry.userData.offsets
    const length = source.length
    const stride = length / count
    const at = offsets ? (n) => offsets[n] : (n) => n * stride
    const index = new source.constructor(source.length + at(max))
    index.set(source)
    index.set(source.subarray(0, at(max)), source.length)
    geometry.setIndex(new BufferAttribute(index, 1))
    return (start, end) => {
      const first = at(start)
      const last = end <= count ? at(end) : length + at(end - count)
      geometry.setDrawRange(first, last - first)
    }
  })
  let previous = -1,
    span = -1
  return (s, distance) => {
    const radius = Math.min(Math.floor(max / 2), Math.ceil(distance / track.step))
    const start = mod(Math.floor(s / track.step) - radius, count)
    if (start === previous && span === radius) return
    previous = start
    span = radius
    for (const draw of strips) draw(start, start + radius * 2)
  }
}
