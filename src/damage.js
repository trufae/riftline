import * as T from 'three'
import { random } from './track.js'
import { picture, texture } from './mesh.js'

// Four panes and four painted panels share a damage map. The cockpit and
// the curved exterior windows use the same coordinates, including in mirrors.
const panels = ['front', 'rear', 'left', 'right']
const width = 1024, row = 256

export function windowUV(mesh, panel, project) {
  const uv = mesh.geometry.attributes.uv
  const n = panels.indexOf(panel)
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = project(uv.getX(i), uv.getY(i))
    uv.setXY(i, u, 1 - (n + 1 - v) / 8)
  }
  return mesh
}

// A dark groove and a bright chipped lip stay readable on both black
// paint and sunlit glass. Taper the ends and skip flakes along each gouge.
function scratches(c, rng, x, y, length, spread, glass) {
  c.save()
  c.translate(x, y)
  c.rotate((rng() - 0.5) * 0.38)
  for (let i = 0; i < (glass ? 5 : 24); i++) {
    const start = (rng() - 0.85) * length * 0.63
    const size = length * (0.25 + 0.68 * rng())
    const h = (rng() - 0.5) * spread, slope = (rng() - 0.5) * 8
    const thickness = glass ? 0.55 + rng() : 0.7 + 4 * rng() ** 3
    c.beginPath()
    for (let j = 0; j <= 14; j++) {
      const t = j / 14
      const u = start + t * size, v = h + slope * t + rng() * 1.6
      if (!j || rng() < 0.16) c.moveTo(u, v)
      else c.lineTo(u, v)
    }
    c.lineWidth = thickness * 1.8
    c.strokeStyle = glass ? '#11273565' : '#1c1720c7'
    c.stroke()
    c.lineWidth = thickness
    c.strokeStyle = glass ? '#dff6ffad' : i % 3 ? '#c2c5bdcc' : '#fff8e6e0'
    c.stroke()
  }
  c.restore()
}

function fracture(c, rng, x, y, radius) {
  const spokes = 11 + Math.floor(rng() * 6)
  const ring = []
  c.beginPath()
  for (let i = 0; i < spokes; i++) {
    const angle = (i + rng() * 0.63) * Math.PI * 2 / spokes
    const length = radius * (0.43 + 0.72 * rng())
    let a = x, b = y
    c.moveTo(a, b)
    for (let k = 1; k <= 13; k++) {
      const dir = angle + (rng() - 0.5) * 0.95
      a += Math.cos(dir) * length / 13
      b += Math.sin(dir) * length / 13
      c.lineTo(a, b)
      if (k === 3 || k === 6) {
        if (ring[k] && rng() < 0.71) c.lineTo(...ring[k])
        ring[k] = [a, b]
      } else if (rng() < 0.12) {
        const split = dir + (rng() < 0.5 ? -1 : 1)
        c.lineTo(a + Math.cos(split) * radius * 0.19, b + Math.sin(split) * radius * 0.19)
      }
      c.moveTo(a, b)
    }
  }
  c.strokeStyle = '#101f2a99'
  c.lineWidth = 2.8
  c.stroke()
  c.strokeStyle = '#def6ffcc'
  c.lineWidth = 1.2
  c.stroke()
  c.fillStyle = '#e0f6ffaf'
  for (let i = 0; i < 38; i++) {
    const a = rng() * 6.28, d = rng() ** 2 * radius * 0.26
    c.fillRect(x + d * Math.cos(a), y + d * Math.sin(a), 1 + rng() * 3, 1 + rng() * 2)
  }
}

function drawDamage(map, dents) {
  const c = map.image.getContext('2d')
  const scale = map.image.width / width
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.clearRect(0, 0, width, row * 8)
  for (const { panel, at, depth } of dents) {
    const n = panels.indexOf(panel)
    const rng = random(7853 * (n + 1) + Math.round(2719 * at))
    const strip = (index, draw) => {
      c.save()
      c.translate(0, index * row)
      c.beginPath()
      c.rect(3, 3, width - 6, row - 6)
      c.clip()
      c.globalAlpha = Math.min(1, 0.16 + 3 * depth)
      draw()
      c.restore()
    }
    if (depth > 0.1) strip(n, () => {
      const x = width * (0.5 + at * 0.34 + (rng() - 0.5) * 0.09)
      const y = row * (0.28 + rng() * 0.47)
      scratches(c, rng, x, y, 80 + 143 * depth, 16, true)
      if (depth > 0.2) fracture(c, rng, x, y, 43 + 121 * depth)
      // Satellite chips spread away from the contact, across the pane.
      for (let j = 0; j < Math.floor(depth * 4); j++) {
        const u = x + (x > width / 2 ? -1 : 1) * (133 + j * 108 + rng() * 58)
        fracture(c, rng, u, row * (0.15 + rng() * 0.7), 27 + rng() * 64 * depth)
      }
    })
    strip(n + 4, () => {
      if (n < 2) {
        // The projection continues over the bumper and onto the deck.
        const x = width * (0.5 + 0.35 * at)
        scratches(c, rng, x, 172, 190 + 317 * depth, 43, false)
        scratches(c, rng, x, 76, 148 + 253 * depth, 28, false)
      } else {
        const x = width * (0.5 + 0.31 * at)
        scratches(c, rng, x, 125, 179 + 283 * depth, 52, false)
        scratches(c, rng, x - at * 85, 82, 88 + 162 * depth, 19, false)
      }
    })
  }
  map.needsUpdate = true
}

// Project onto the curved paint in body space. This leaves the car's
// original UVs, custom finish, reflections and racing stripes intact.
function scuffPaint(paint, chassis, map, damaged) {
  const before = paint.onBeforeCompile
  const key = paint.customProgramCacheKey()
  paint.customProgramCacheKey = () => key + '-damage'
  paint.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.scuffs = map
    shader.uniforms.damaged = damaged
    shader.uniforms.extent = { value: new T.Vector2(chassis.halfWidth, chassis.halfLength) }
    shader.vertexShader = 'varying vec3 panelPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panelPoint=position;',
    )
    shader.fragmentShader = `
      varying vec3 panelPoint;
      uniform sampler2D scuffs;
      uniform bool damaged;
      uniform vec2 extent;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if(damaged){
        vec2 p=panelPoint.xz/extent;
        bool endPanel=abs(p.y)>.68;
        float strip=endPanel ? step(0.,p.y) : 2.+step(0.,p.x);
        float u=.5+(endPanel ? p.x : p.y)*.47;
        float v=endPanel ? (panelPoint.y+.74*(extent.y-abs(panelPoint.z)))/1.82 : panelPoint.y/1.15;
        if(v>.02 && v<.98 && (endPanel || abs(p.x)>.68)){
          vec4 mark=texture2D(scuffs,vec2(u,(3.-strip+v)/8.));
          outgoingLight=mix(outgoingLight,mark.rgb*(.37+.55*outgoingLight),mark.a);
        }
      }
      #include <opaque_fragment>
    `)
  }
}

// Bend the trim and sheet metal together. Evaluate each impact from the
// factory positions so repeated hits cannot drift or open seams in the hull.
function buckle(p, base, chassis, { panel, at, depth }) {
  const side = panel === 'left' || panel === 'right'
  const sign = panel === 'left' || panel === 'front' ? -1 : 1
  const end = sign * (side ? chassis.halfWidth : chassis.halfLength)
  const center = at * (side ? chassis.halfLength * 0.78 : chassis.halfWidth * 0.82)
  const span = (side ? 0.76 : 0.56) + depth * 0.56
  const reach = side ? 0.43 : 0.79 + depth * 0.48
  for (let i = 0; i < base.length; i += 3) {
    const x = base[i], y = base[i + 1], z = base[i + 2]
    const inward = ((side ? x : z) - end) / reach
    if (Math.abs(inward) >= 1) continue
    const across = ((side ? z : x) - center) / span
    const weight = 1 - inward ** 2 - across ** 2 - ((y - 0.62) / 0.62) ** 2
    if (weight <= 0) continue
    const fold = Math.sin(17 * across + 6 * inward + y * 8)
    const crush = depth * weight ** 2
    p[i + (side ? 0 : 2)] -= sign * crush * (side ? 0.145 : 0.36) * (1 + 0.24 * fold)
    p[i + 1] += crush * (0.084 * fold + 0.125 * (y - 0.51))
  }
}

export function bodyDamage(body, chassis, paint, glass, hero) {
  const map = { value: null }, damaged = { value: false }
  scuffPaint(paint, chassis, map, damaged)
  const cracks = picture(null, { transparent: true, depthWrite: false, side: T.DoubleSide })
  cracks.visible = false
  const parts = body.children.slice()
  const windows = parts.find((part) => part.material === glass)
  const overlay = new T.Mesh(windows.geometry, cracks)
  overlay.renderOrder = 2
  body.add(overlay)
  let previous = []
  return {
    cracks,
    update(dents) {
      if (previous === dents) return
      const clean = !previous.length && !dents.length
      previous = dents
      if (clean) return
      cracks.visible = damaged.value = !!dents.length
      if (!dents.length) {
        map.value.dispose()
        cracks.map = map.value = null
      } else {
        const w = hero ? width : width / 2
        map.value ??= texture(w, w * 2)
        cracks.map = map.value
        drawDamage(map.value, dents)
      }
      for (const part of parts) {
        const geo = part.geometry, p = geo.attributes.position
        const base = part.userData.rest ??= p.clone()
        p.array.set(base.array)
        for (const dent of dents) buckle(p.array, base.array, chassis, dent)
        p.needsUpdate = true
        if (part.material === paint) geo.computeVertexNormals()
      }
    },
  }
}
