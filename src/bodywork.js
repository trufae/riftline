import * as T from 'three'
import { box, cyl, geometry, group, mesh, pipe, texture, torus } from './mesh.js'
import { clamp, mix } from './track.js'
import { windowUV } from './damage.js'

export function skin(parent, material, rows) {
  const pos = [],
    uv = [],
    indices = [],
    n = rows[0].length
  rows.forEach((row, i) =>
    row.forEach((p, j) => {
      pos.push(...p)
      uv.push(j / (n - 1), i / (rows.length - 1))
      const k = i * n + j
      if (i && j) indices.push(k - n - 1, k - 1, k, k - n - 1, k, k - n)
    }),
  )
  return mesh(parent, geometry(pos, uv, indices), material)
}

const smooth = (x) => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const samples = (count, f) => Array.from({ length: count + 1 }, (_, i) => f(i / count))
const steel = new T.MeshStandardMaterial({
  color: 0x78797b,
  metalness: 0.8,
  roughness: 0.27,
  side: T.DoubleSide,
})
const gasket = new T.MeshStandardMaterial({ color: 0x080a0b, roughness: 0.67, side: T.DoubleSide })
const lens = new T.MeshStandardMaterial({
  color: 0x191f28,
  roughness: 0.142,
  metalness: 0.44,
  side: T.DoubleSide,
})
const redGlass = new T.MeshStandardMaterial({
  color: 0x55030b,
  roughness: 0.177,
  metalness: 0.24,
  side: T.DoubleSide,
})

// Interpolate individual section dimensions in metres along the car.
// Flatten tangents at extrema to keep the surface inside the design envelope.
function sections(rows) {
  const slopes = rows.map((row, i) =>
    row.map((v, k) => {
      const a = rows[i - 1],
        b = rows[i + 1]
      const l = a && (v - a[k]) / (row[0] - a[0]),
        r = b && (b[k] - v) / (b[0] - row[0])
      if (!a) return r
      if (!b) return l
      return l * r > 0 ? (2 * l * r) / (l + r) : 0
    }),
  )
  return (z) => {
    let i = 0
    while (i < rows.length - 2 && rows[i + 1][0] < z) i++
    const a = rows[i],
      b = rows[i + 1],
      step = b[0] - a[0],
      t = clamp((z - a[0]) / step, 0, 1)
    return a.map(
      (v, k) =>
        mix(v, b[k], smooth(t)) + t * (1 - t) * step * ((1 - t) * slopes[i][k] - t * slopes[i + 1][k]),
    )
  }
}

// A panel has a rolled perimeter, a depth change and a separate inset.
// The local projection follows the curvature of its parent surface.
function panel(root, project, points, material, bezel, depth = 0.009) {
  const center = points.reduce(([x, y], [a, b]) => [x + a / points.length, y + b / points.length], [0, 0])
  const ring = (scale, h) =>
    points.map(([u, v]) => project(mix(center[0], u, scale), mix(center[1], v, scale), h))
  const closed = (arr) => [...arr, arr[0]]

  // Subdivide between the centre and the perimeter so long grilles wrap
  // around the nose instead of hitting the body at the centre.
  const steps = 5
  const contoured = points.flatMap(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length]
    return Array.from({ length: steps }, (_, j) => [mix(x, u, j / steps), mix(y, v, j / steps)])
  })
  // Follow the curvature even along the long edges.
  points = contoured
  if (bezel)
    skin(root, bezel, [
      closed(ring(1.055, 0)),
      closed(ring(1.035, depth + 0.005)),
      closed(ring(0.976, depth + 0.005)),
      closed(ring(0.96, depth)),
    ])
  skin(
    root,
    material,
    [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => closed(ring(f, depth + 0.001))),
  )
}

export function coachwork(body, model, m, hero) {
  const { paint, carbon, head, tail, glass, grille, alloys } = m
  const { axles, radius } = model.chassis
  const accent = new T.MeshStandardMaterial({
    color: model.stripe ?? 0x171b20,
    metalness: 0.11,
    roughness: 0.37,
    side: T.DoubleSide,
  })
  const front = -1,
    rear = 1
  const both = (f) => {
    f(-1)
    f(1)
  }
  const line = (mat, points, r = 0.007) =>
    pipe(body, mat, points, r, hero ? 8 : 5, Math.max(6, points.length * 2))
  const oval = (mat, p, scale, angles = [0, 0, 0]) => {
    const item = mesh(body, new T.SphereGeometry(1, hero ? 32 : 16, hero ? 16 : 9), mat, ...p)
    item.rotation.set(...angles)
    item.scale.set(...scale)
    return item
  }
  let section, nose, back, corner, waist, clearance, camber, crease
  const end = (sign) => (sign === front ? nose : back)
  const face = (sign, x, y, offset = 0) => {
    const z = end(sign)
    const inset =
      corner[sign === front ? 0 : 1] * Math.abs(x / model.chassis.halfWidth) ** 3 +
      0.072 * (1 - smooth((y - clearance) / 0.223))
    return [x, y, z + sign * (offset - inset)]
  }
  function panelFace(sign, points, material = grille, bezel = carbon, depth = 0.014) {
    panel(body, (x, y, d) => face(sign, x, y, d), points, material, bezel, depth)
  }
  const lamp = (sign, mat, points, r = 0.011, d = 0.043) =>
    line(
      mat,
      points.map(([x, y]) => face(sign, x, y, d)),
      r,
    )
  function top(z, x, raise = 0) {
    const [, w, crest, deck] = section(z)
    const f = Math.abs(x) / w
    const peak = smooth((f - waist) / (0.865 - waist))
    // A quarter ellipse leaves a vertical tangent where the side panel begins.
    const roll = clamp((f - 0.865) / 0.135, 0, 1)
    const y =
      mix(deck - camber * Math.min(1, f * 2.35) ** 2, crest, peak) - 0.094 * (1 - Math.sqrt(1 - roll * roll))
    const sign = z < 0 ? front : rear
    const setback = (face(sign, x, y)[2] - end(sign)) * smooth(1 - Math.abs(z - end(sign)) / 0.53)
    return [x, y + raise, z + setback]
  }
  function ribbon(z0, z1, a, b, material = accent, steps = 32) {
    skin(
      body,
      material,
      samples(steps, (t) => {
        const z = mix(z0, z1, t)
        return samples(4, (u) =>
          top(z, mix(typeof a === 'function' ? a(t) : a, typeof b === 'function' ? b(t) : b, u), 0.005),
        )
      }),
    )
  }
  const archAt = (z) => {
    const delta = Math.min(...axles.map((a) => Math.abs(a - z))),
      r = radius + 0.036
    if (delta >= r + 0.017) return clearance
    if (delta >= r) return mix(radius, clearance, (delta - r) / 0.017)
    return radius + Math.sqrt(r * r - delta * delta)
  }
  function flank(z, y, s, extra = 0) {
    const [, width, h, , inset] = section(z)
    const t = clamp((y - clearance) / (h - 0.094 - clearance), 0, 1)
    const w =
      width -
      inset * Math.sin(t * Math.PI) ** 1.55 -
      crease * (1 - t) ** 3 +
      0.009 * Math.sin(t * Math.PI * 3)
    const sign = z < 0 ? front : rear
    const u = z + (face(sign, w, y)[2] - end(sign)) * smooth(1 - Math.abs(z - end(sign)) / 0.53)
    return [s * (w + extra), y, u]
  }
  function hull(rows, opts) {
    // Each station describes z, half width, shoulder, centre height and door inset.
    section = sections(rows)
    nose = rows[0][0]
    back = rows.at(-1)[0]
    ;({ corner, waist, clearance, camber, crease } = opts)
    const cuts = new Set(samples(hero ? 126 : 66, (f) => mix(nose, back, f)))
    for (const [z] of rows) cuts.add(z)
    for (const a of axles) {
      for (const z of samples(hero ? 32 : 18, (t) => a + (radius + 0.036) * Math.cos(t * Math.PI)))
        cuts.add(z)
      for (const s of [-1, 1]) cuts.add(a + s * (radius + 0.054))
    }
    const grid = [...cuts].sort((a, b) => a - b).filter((z, i, l) => i === 0 || z - l[i - 1] > 0.0001)
    const deckRow = (z) => {
      const [, w] = section(z)
      const half = [
        0.115, 0.23, 0.345, 0.455, 0.55, 0.63, 0.694, 0.755, 0.814, 0.865, 0.905, 0.942, 0.979, 0.994, 0.999,
        1,
      ]
      return [...half.map((f) => top(z, -w * f)).reverse(), top(z, 0), ...half.map((f) => top(z, w * f))]
    }
    skin(body, paint, grid.map(deckRow))
    both((s) => {
      skin(
        body,
        paint,
        grid.map((z) => {
          const [, , h] = section(z)
          const y = Math.min(archAt(z), h - 0.096)
          return [0, 0.037, 0.101, 0.239, 0.416, 0.625, 0.706, 0.748, 0.78, 0.89, 0.962, 1].map((f) =>
            flank(z, mix(y, h - 0.094, f), s),
          )
        }),
      )
      // Inner returns hide the daylight between the rotating tyres and their arches.
      skin(
        body,
        gasket,
        grid.map((z) => {
          const y = archAt(z)
          const [x, , u] = flank(z, y, s)
          return [
            [x, y, u],
            [x - s * 0.045, y + 0.012, u],
            [s * 0.55, y + 0.006, u],
          ]
        }),
      )
      for (const a of axles) {
        const edge = samples(38, (t) => {
          const z = a - (radius + 0.036) * Math.cos(t * Math.PI)
          return flank(z, archAt(z), s, 0.004)
        })
        skin(
          body,
          paint,
          edge.map(([x, y, z], i) => {
            const a = (i / 38) * Math.PI
            return [
              [x, y, z],
              [x + s * 0.009, y + 0.009 * Math.sin(a), z - 0.009 * Math.cos(a)],
              [x - s * 0.002, y + 0.029 * Math.sin(a), z - 0.029 * Math.cos(a)],
            ]
          }),
        )
        line(gasket, edge, 0.006)
      }
      const z = end(s),
        upper = deckRow(z)
      skin(
        body,
        paint,
        [0, 0.037, 0.101, 0.239, 0.416, 0.625, 0.706, 0.748, 0.78, 0.89, 0.962, 1].map((t) =>
          upper.map(([x, y]) => {
            const [, width, h] = section(z)
            const [w] = flank(z, mix(clearance, h - 0.094, t), 1)
            return face(s, (x * w) / width, mix(clearance, y, t))
          }),
        ),
      )
    })
    box(body, gasket, 0, clearance + 0.135, (nose + back) / 2, 1.14, 0.244, back - nose - 0.17)
  }
  // Loft the centre glass, crown and side windows independently. The belt
  // line is sampled on the fenders, keeping all the lower edges joined.
  function greenhouse(
    rows,
    { start, stop, sail, bulge = 0.052, rake = 0.07, frame = paint, post, roof = paint },
  ) {
    const surface = sections(rows)
    const a = rows[0][0],
      b = rows.at(-1)[0]
    const point = (z, f, raise = 0) => {
      const [, w, h] = surface(z)
      const bow = f * f
      const x = w * f
      return [
        x,
        h - bulge * bow + raise,
        z + rake * bow * (smooth((start - z) / (start - a)) - smooth((z - stop) / (b - stop))),
      ]
    }
    const edge = (z, s) => {
      const [, w] = section(z)
      return top(z, s * w * 0.895, -0.018)
    }
    const web = (z, s, t) => {
      const lower = edge(z, s),
        upper = point(z, s)
      return [
        mix(lower[0], upper[0], t) + s * Math.sin(t * Math.PI) * 0.018,
        mix(lower[1], upper[1], t),
        mix(lower[2], upper[2], t),
      ]
    }
    const wrap = (a, b, mat) =>
      skin(
        body,
        mat,
        samples(hero ? 23 : 12, (t) => samples(18, (f) => point(mix(a, b, t), 2 * f - 1))),
      )
    // Low-glare inner shelf covers the body colour under the windows.
    skin(
      body,
      gasket,
      samples(20, (t) => {
        const z = mix(a + 0.092, b - 0.091, t)
        return samples(12, (u) => top(z, (2 * u - 1) * section(z)[1] * 0.792, 0.01))
      }),
    )
    windowUV(wrap(a, start, glass), 'front', (u, v) => [u, v])
    wrap(start, stop, roof)
    windowUV(wrap(stop, b, glass), 'rear', (u, v) => [u, 1 - v])
    if (model.bands)
      both((s) =>
        skin(
          body,
          accent,
          samples(18, (t) => {
            const z = mix(start, stop, t),
              w = surface(z)[1]
            return samples(4, (f) => point(z, (s * mix(...model.bands, f)) / w, 0.004))
          }),
        ),
      )
    if (hero) {
      // The parked blades follow the compound curvature of the windscreen.
      for (const [pivot, tip] of model.chassis.race
        ? [[-0.18, 0.79]]
        : [
            [-0.12, -0.891],
            [0.772, 0.036],
          ]) {
        const wiper = (t, offset = 0) =>
          point(a + (start - a) * (0.147 + offset + 0.037 * t), mix(pivot, tip, t), 0.008)
        line(
          gasket,
          samples(12, (t) => wiper(t)),
          0.009,
        )
        line(steel, [wiper(0.043, -0.104), wiper(0.256, -0.064), wiper(0.576)], 0.006)
      }
    }
    for (const z of [start, stop])
      line(
        gasket,
        samples(18, (t) => point(z, 2 * t - 1)),
        0.012,
      )
    both((s) => {
      for (const [z0, z1, mat] of [
        [a, sail, glass],
        [sail, b, paint],
      ]) {
        const part = skin(
          body,
          mat,
          samples(hero ? 32 : 17, (t) => samples(5, (u) => web(mix(z0, z1, t), s, u))),
        )
        if (mat === glass) windowUV(part, s < 0 ? 'left' : 'right', (u, v) => [v, u])
      }
      line(
        gasket,
        samples(29, (t) => point(mix(a, b, t), s * 0.956)),
        0.012,
      )
      line(
        frame,
        samples(29, (t) => point(mix(a, b, t), s)),
        0.024,
      )
      line(
        gasket,
        samples(29, (t) => edge(mix(a, sail, t), s)),
        0.014,
      )
      if (post)
        line(
          gasket,
          samples(8, (t) => web(mix(post[0], post[1], t), s, t)),
          0.029,
        )
      line(
        frame,
        samples(7, (t) => web(sail, s, t)),
        0.021,
      )
      line(frame, [edge(a, s), point(a, s), point(mix(a, start, 0.4), s), point(start, s)], 0.027)
    })
  }
  function door(s, from, to, handle, lower = 0.25) {
    const points = [
      [from, section(from)[2] - 0.033],
      [from - 0.02, 0.57],
      [from + 0.012, lower + 0.066],
      [from + 0.103, lower],
      [to - 0.105, lower],
      [to - 0.023, lower + 0.05],
      [to, 0.537],
      [to, section(to)[2] - 0.037],
    ]
    // Project the whole shut line onto the metal, including the shoulder roll.
    const curve = new T.CatmullRomCurve3(points.map(([z, y]) => new T.Vector3(z, y, 0)))
    const seam = curve.getSpacedPoints(hero ? 55 : 25).map(({ x: z, y }) => {
      const [, w, h] = section(z)
      if (y <= h - 0.094) return flank(z, y, s, 0.003)
      const t = clamp(1 - (h - y) / 0.094, 0, 1)
      const x = w * (0.865 + 0.135 * Math.sqrt(1 - t * t))
      return top(z, s * x, 0.004)
    })
    line(gasket, seam, 0.0032)
    if (handle) {
      const p = flank(handle[0], handle[1], s, 0.008)
      oval(gasket, p, [0.012, 0.017, 0.089])
      oval(steel, [p[0] + s * 0.011, p[1] + 0.004, p[2]], [0.007, 0.008, 0.072])
    }
  }
  function mirror(s, z, h, w, slim = false) {
    const base = top(z, s * section(z)[1] * 0.846)
    line(gasket, [base, [base[0] + s * 0.04, h - 0.035, z], [s * w, h, z - 0.04]], slim ? 0.014 : 0.023)
    oval(slim ? carbon : paint, [s * w, h, z - 0.037], [0.115, slim ? 0.043 : 0.062, 0.071])
    oval(steel, [s * w, h, z + 0.002], [0.098, 0.041, 0.039])
  }
  function port(s, points, mat = grille, bezel = carbon, depth = 0.02) {
    panel(body, (z, y, d) => flank(z, y, s, d + 0.006), points, mat, bezel, depth)
  }
  function splitter(sign, width, height, lip, mat = carbon) {
    skin(
      body,
      mat,
      samples(32, (t) => {
        const x = (t * 2 - 1) * width,
          y = height + 0.023 * (x / width) ** 6
        return [
          face(sign, x, y + 0.064, -0.074),
          face(sign, x, y + 0.028, lip - 0.022),
          face(sign, x, y + 0.015, lip),
          face(sign, x, y - 0.009, lip),
          face(sign, x, y - 0.017, -0.082),
        ]
      }),
    )
  }
  function wing(height, z, span, chord, posts, tilt, style = 'straight') {
    const swan = style === 'swan',
      swept = style === 'swept'
    const sweep = (x) => (swept ? 0.128 * (x / span) ** 2 : 0)
    both((s) => {
      const x = posts * s
      const root = top(z - 0.23, x)
      const path = [[root[1] - 0.036, root[2], 0.085]]
      if (swan)
        path.push(
          [height - 0.081, z - 0.238, 0.043],
          [height + 0.064, z - 0.222, 0.032],
          [height + 0.073, z - 0.164, 0.042],
          [height + 0.032, z - 0.081, 0.057],
        )
      else path.push([height - 0.134, z - 0.046, 0.05], [height, z, 0.044])
      skin(
        body,
        carbon,
        path.map(([y, u, r]) => [
          [x - 0.013, y, u - r],
          [x + 0.013, y, u - r],
          [x + 0.013, y, u + r],
          [x - 0.013, y, u + r],
          [x - 0.013, y, u - r],
        ]),
      )
      const cap = swept
        ? [
            [-0.58, 0.021],
            [-0.28, 0.013],
            [0.5, 0.087],
          ]
        : swan
          ? [
              [-0.5, 0.03],
              [-0.16, 0.065],
              [0.57, 0.097],
            ]
          : [
              [-0.56, 0.103],
              [0.55, 0.103],
            ]
      skin(
        body,
        carbon,
        cap.map(([u, r]) =>
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
            [-1, -1],
          ].map(([dx, dy]) => [
            s * span + dx * 0.009,
            height + dy * r - u * chord * tilt,
            z + u * chord + sweep(span),
          ]),
        ),
      )
      if (swept)
        line(
          accent,
          cap.map(([u, r]) => [s * span, height + r - u * chord * tilt, z + u * chord + sweep(span)]),
          0.007,
        )
    })
    skin(
      body,
      carbon,
      samples(26, (t) => {
        const x = (2 * t - 1) * span
        return [
          [-0.5, 0],
          [-0.47, 0.025],
          [-0.13, 0.027],
          [0.5, 0.008],
          [0.51, -0.008],
          [-0.07, -0.024],
          [-0.47, -0.02],
          [-0.5, 0],
        ].map(([u, h]) => [
          x,
          height + h - u * chord * tilt + 0.026 * (x / span) ** 4,
          z + u * chord + sweep(x),
        ])
      }),
    )
  }
  function exhaust(x, y, size, stretch = 1) {
    const p = face(rear, x, y, 0.033)
    const socket = group(body, ...p)
    socket.scale.x = stretch
    cyl(socket, steel, 0, 0, 0, size, size, 0.092, 24).rotation.x = Math.PI / 2
    cyl(socket, gasket, 0, 0, 0.033, size * 0.85, size * 0.85, 0.032, 24).rotation.x = Math.PI / 2
    torus(socket, alloys, 0, 0, 0.046, size * 0.96, 0.004, 20)
  }
  function diffuser(width, count, h = 0.26) {
    splitter(rear, width, 0.126, 0.041)
    for (let i = 0; i < count; i++) {
      const x = width * 1.57 * (i / (count - 1) - 0.5)
      const [, y, z] = face(rear, x, 0.095, 0.059)
      skin(
        body,
        carbon,
        [
          [-0.32, 0.014],
          [-0.095, h - 0.067],
          [0, h - 0.134],
        ].map(([u, r]) => [
          [x - 0.008, y, z + u],
          [x - 0.008, y + r, z + u],
          [x + 0.008, y + r, z + u],
          [x + 0.008, y, z + u],
          [x - 0.008, y, z + u],
        ]),
      )
    }
  }
  function gills(s, x, z, n, span, gap) {
    for (let j = 0; j < n; j++) {
      const a = z + j * gap
      skin(
        body,
        carbon,
        samples(8, (t) => {
          const u = s * (x + (t - 0.5) * span)
          return [top(a, u, 0.006), top(a + 0.026, u, 0.017), top(a + 0.035, u, 0.005)]
        }),
      )
    }
  }
  function livery(s, z = 0.0) {
    const map = texture(256, 256, (c) => {
      c.fillStyle = '#eeeae1'
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = '#16171b'
      c.fillRect(0, 0, 256, 56)
      c.textAlign = 'center'
      c.font = 'italic 900 34px sans-serif'
      c.fillStyle = '#fff'
      c.fillText('R I F T L I N E', 128, 42, 234)
      c.fillStyle = '#0a0d11'
      c.font = 'italic 900 174px sans-serif'
      c.fillText(model.number, 128, 214, 222)
      c.fillStyle = model.accent
      c.fillRect(0, 238, 256, 18)
    })
    skin(
      body,
      new T.MeshLambertMaterial({ map, side: T.DoubleSide }),
      samples(9, (t) =>
        samples(9, (u) => flank(z - s * (u - 0.5) * 0.406, 0.522 + (t - 0.5) * 0.406, s, 0.011)),
      ),
    )
  }
  return {
    body,
    model,
    paint,
    carbon,
    glass,
    head,
    tail,
    accent,
    alloys,
    grille,
    gasket,
    steel,
    lens,
    redGlass,
    front,
    rear,
    both,
    line,
    oval,
    hull,
    top,
    face,
    flank,
    ribbon,
    panelFace,
    lamp,
    greenhouse,
    door,
    mirror,
    port,
    splitter,
    wing,
    exhaust,
    diffuser,
    gills,
    livery,
  }
}
