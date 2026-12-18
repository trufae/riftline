import * as T from 'three'
import { box, cyl, torus, pipe, group, plane, texture, mesh } from './mesh.js'
import { windowUV } from './damage.js'

// Long bonnet, narrow waist and an uninterrupted rear slope. Coordinates
// run from the leading edge of the hood to the tail in wheel space.
export function fastback(body, skin, { paint, glass, grille, alloys, head, tail }) {
  const black = 0x0b0d10
  const stripe = new T.MeshStandardMaterial({
    color: 0x101215,
    metalness: 0,
    roughness: 0.55,
    side: T.DoubleSide,
  })
  const bright = new T.MeshStandardMaterial({
    color: 0xd9e1eb,
    metalness: 0.72,
    roughness: 0.18,
    side: T.DoubleSide,
  })
  const fenders = [
    [-2.235, 0.814, 0.822],
    [-2.202, 0.888, 0.858],
    [-2.137, 0.931, 0.873],
    [-1.96, 0.955, 0.893],
    [-1.58, 0.963, 0.906],
    [-1.26, 0.961, 0.913],
    [-0.91, 0.934, 0.91],
    [-0.61, 0.91, 0.873],
    [-0.12, 0.898, 0.838],
    [0.36, 0.921, 0.86],
    [0.67, 0.954, 0.907],
    [0.97, 0.986, 0.971],
    [1.29, 0.99, 0.988],
    [1.68, 0.972, 0.956],
    [1.96, 0.942, 0.918],
    [2.14, 0.904, 0.912],
    [2.18, 0.856, 0.88],
  ]
  const path = new T.CatmullRomCurve3(fenders.map((row) => new T.Vector3(...row)))
  const rows = path.getPoints(220).map((v) => v.toArray())
  // The deep pressed-in lower door rolls into the wheel lips. The nose
  // tucks inward below the bumper instead of ending in a straight wall.
  const stations = rows.map(([z, w, y]) => {
    const d = Math.abs(Math.abs(z) - 1.35)
    const flare = Math.exp(-((d / 0.48) ** 2))
    const lower = 0.207 + Math.max(0, Math.abs(z) - 1.81) * 0.28
    const base = d < 0.377 ? 0.337 + Math.sqrt(0.377 ** 2 - d * d) : lower
    const nose = Math.max(0, (-z - 1.83) / 0.405)
    const side = (s) => [
      [s * (w - 0.065 + 0.045 * flare), base, z + nose * 0.103],
      [s * (w - 0.029 + 0.04 * flare), Math.max(base, 0.32), z + nose * 0.068],
      [s * (w - 0.026 + 0.036 * flare), Math.max(base + 0.006, 0.441), z + nose * 0.049],
      [s * (w - 0.003 + 0.027 * flare), Math.max(base + 0.014, 0.613), z + nose * 0.023],
      [s * (w + 0.006 + 0.013 * flare), Math.max(base + 0.021, y - 0.163), z],
      [s * w, y - 0.114, z],
      [s * (w - 0.018), y - 0.049, z],
      [s * (w - 0.057), y - 0.006, z],
      [s * (w - 0.113), y + 0.008, z],
      [s * (w - 0.216), y - 0.025, z],
      [s * 0.53, y - 0.027, z],
      [s * 0.302, y - 0.008, z],
      [s * 0.261, y + 0.009, z],
    ]
    return [...side(-1), [0, y + 0.024, z], ...side(1).reverse()]
  })
  skin(body, paint, stations)
  box(body, black, 0, 0.37, 0, 1.56, 0.36, 3.98, 0.062)
  for (const s of [-1, 1]) {
    for (const part of [rows.filter((r) => r[0] < -0.66), rows.filter((r) => r[0] > 1.77)]) {
      for (const pair of [
        [0.027, 0.209],
        [0.224, 0.232],
      ])
        skin(
          body,
          stripe,
          part.map(([z, w, y]) => pair.map((x) => [s * x, y + 0.027 - x * 0.0575, z])),
        )
    }
    for (const z of [-1.35, 1.35]) {
      const arc = Array.from({ length: 31 }, (_, i) => {
        const a = (i / 30) * Math.PI
        const u = z + 0.378 * Math.cos(a)
        return [s * ((z < 0 ? 0.984 : 1.012) - 0.036 * Math.cos(a) ** 2), 0.333 + 0.377 * Math.sin(a), u]
      })
      pipe(body, paint, arc, 0.022, 10, 42)
      pipe(
        body,
        black,
        arc.map(([x, y, z]) => [x - s * 0.017, y - 0.021, z]),
        0.018,
      )
    }
    const door = rows.filter(([z]) => Math.abs(z) < 0.955)
    skin(
      body,
      stripe,
      door.map(([z, w]) => [
        [s * (w - 0.017), 0.317, z],
        [s * (w - 0.022), 0.254, z],
      ]),
    )
    pipe(
      body,
      bright,
      door.map(([z, w]) => [s * (w - 0.032), 0.224, z]),
      0.009,
    )
    pipe(
      body,
      black,
      [
        [s * 0.911, 0.872, -0.632],
        [s * 0.921, 0.734, -0.648],
        [s * 0.891, 0.419, -0.715],
        [s * 0.86, 0.235, -0.687],
      ],
      0.004,
    )
    pipe(
      body,
      black,
      [
        [s * 0.954, 0.877, 0.569],
        [s * 0.951, 0.736, 0.575],
        [s * 0.913, 0.54, 0.508],
        [s * 0.875, 0.229, 0.41],
      ],
      0.004,
    )
    box(body, bright, s * 0.933, 0.757, 0.4, 0.037, 0.023, 0.139, 0.009)
    const scoop = group(body, s * 0.963, 0.664, 0.754)
    scoop.rotation.y = s * 0.211
    mesh(scoop, new T.SphereGeometry(1, 20, 12), paint).scale.set(0.07, 0.105, 0.268)
    mesh(scoop, new T.SphereGeometry(1, 18, 12), black, s * 0.053, 0, -0.088).scale.set(0.015, 0.065, 0.081)
    const logo = texture(256, 80, (c) => {
      c.textAlign = 'center'
      c.font = 'italic 900 48px sans-serif'
      c.fillStyle = '#101216'
      c.strokeStyle = '#e3e3da'
      c.lineWidth = 2
      c.strokeText('BOSS 429', 128, 56, 248)
      c.fillText('BOSS 429', 128, 56, 248)
    })
    plane(
      body,
      new T.MeshBasicMaterial({ map: logo, alphaTest: 0.5 }),
      s * 0.959,
      0.548,
      -0.812,
      0.212,
      0.069,
    ).rotation.y = (s * Math.PI) / 2
  }

  // The centre of the screen and rear glass bow away from the pillars.
  const cabin = [
    [-0.788, 0.826, 0.894],
    [-0.728, 0.796, 0.971],
    [-0.201, 0.665, 1.307],
    [-0.089, 0.643, 1.35],
    [0.132, 0.641, 1.37],
    [0.411, 0.648, 1.363],
    [0.593, 0.664, 1.33],
    [0.856, 0.695, 1.265],
    [1.238, 0.727, 1.137],
    [1.63, 0.756, 1.01],
    [1.876, 0.782, 0.928],
  ]
  const curve = (z, w, y, x) => [
    x,
    y + 0.035 * (1 - (x / w) ** 2),
    z + Math.sign(z) * 0.047 * (1 - (x / w) ** 2),
  ]
  const panes = cabin.map(([z, w, y]) =>
    [-1, -0.76, -0.48, 0, 0.48, 0.76, 1].map((f) => curve(z, w, y, w * f)),
  )
  windowUV(skin(body, glass, panes.slice(0, 3)), 'front', (u, v) => [u, v])
  windowUV(skin(body, glass, panes.slice(6)), 'rear', (u, v) => [u, 1 - v])
  const roof = cabin.slice(2, 7)
  const roofAt = ([z, w, y], f) => {
    const p = curve(z, w, y, w * f)
    p[1] += 0.011
    return p
  }
  skin(
    body,
    paint,
    roof.map((r) =>
      [-1.04, -0.99, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.99, 1.04].map((x) => roofAt(r, x)),
    ),
  )
  for (const s of [-1, 1]) {
    skin(
      body,
      stripe,
      roof.map((r) =>
        [0.027, 0.12, 0.209].map((x) => {
          const p = roofAt(r, (s * x) / r[1])
          p[1] += 0.004
          return p
        }),
      ),
    )
    const belt = [
      [-0.79, 0.843, 0.882],
      [-0.728, 0.848, 0.885],
      [-0.2, 0.861, 0.867],
      [-0.09, 0.864, 0.862],
      [0.132, 0.867, 0.862],
      [0.411, 0.874, 0.869],
      [0.593, 0.888, 0.885],
      [0.856, 0.916, 0.913],
      [1.238, 0.91, 0.955],
      [1.63, 0.871, 0.94],
      [1.876, 0.812, 0.929],
    ]
    const ledge = belt.map(([z, w, y]) => [s * w, y, z])
    const pillar = cabin.map(([z, w, y]) => [s * w, y, z])
    const sides = pillar.map((p, i) => [p, ledge[i]])
    windowUV(skin(body, glass, sides.slice(0, 7)), s < 0 ? 'left' : 'right', (u, v) => [v, 1 - u])
    skin(body, paint, sides.slice(6))
    // Broad sail panel tapering down to the quarter panel.
    skin(
      body,
      paint,
      sides.slice(5, 8).map(([top, bottom], i) => [top, i ? bottom : ledge[6]]),
    )
    pipe(body, paint, pillar, 0.03, 10, 32)
    pipe(
      body,
      bright,
      pillar.slice(0, 7).map(([x, y, z]) => [x + s * 0.021, y - 0.012, z]),
      0.012,
    )
    pipe(body, bright, ledge.slice(0, 7), 0.012)
    pipe(body, black, [pillar[5], ledge[6]], 0.018)
    pipe(
      body,
      bright,
      [
        [s * 0.866, 0.852, -0.499],
        [s * 0.927, 0.916, -0.493],
        [s * 0.979, 0.951, -0.505],
      ],
      0.013,
    )
    mesh(body, new T.SphereGeometry(1, 22, 12), paint, s * 0.997, 0.957, -0.517).scale.set(
      0.102,
      0.054,
      0.084,
    )
    mesh(body, new T.SphereGeometry(1, 22, 12), alloys, s * 0.997, 0.958, -0.467).scale.set(
      0.085,
      0.041,
      0.039,
    )
  }
  for (let i = 0; i < 7; i++) {
    const z = 0.796 + i * 0.129
    box(body, stripe, 0, 1.34 - (z - 0.796) * 0.32, z, 1.325 + 0.024 * i, 0.018, 0.112).rotation.x = 0.17
  }
  // Ram-air mouth narrows and drops into the rear of the hood.
  skin(
    body,
    stripe,
    [
      [-1.768, 0.251, 1.032],
      [-1.718, 0.264, 1.045],
      [-1.504, 0.249, 1.017],
      [-1.192, 0.229, 0.955],
      [-1.02, 0.191, 0.916],
    ].map(([z, w, y]) => [
      [-w, 0.913, z],
      [-w * 0.92, y - 0.009, z],
      [0, y, z],
      [w * 0.92, y - 0.009, z],
      [w, 0.913, z],
    ]),
  )
  box(body, grille, 0, 0.982, -1.757, 0.46, 0.085, 0.026, 0.012)
  box(body, black, 0, 0.981, -1.775, 0.416, 0.063, 0.008)
  // Rolled upper lip, recessed centre grille and chrome wraparound bumper.
  box(body, paint, 0, 0.611, -2.116, 1.826, 0.457, 0.194, 0.075)
  box(body, grille, 0, 0.649, -2.231, 1.245, 0.29, 0.039, 0.017)
  for (let i = -5; i <= 5; i++) box(body, 0x44484c, i * 0.1, 0.649, -2.253, 0.006, 0.248, 0.007)
  for (let i = -4; i <= 4; i++) box(body, 0x42454a, 0, 0.646 + i * 0.028, -2.254, 1.152, 0.004, 0.008)
  for (const s of [-1, 1]) {
    const edge = [
      [0, 0.809, -2.29],
      [s * 0.38, 0.808, -2.276],
      [s * 0.593, 0.784, -2.252],
      [s * 0.553, 0.535, -2.257],
      [s * 0.357, 0.502, -2.261],
      [0, 0.494, -2.265],
    ]
    pipe(body, bright, edge, 0.014, 10, 32)
    pipe(
      body,
      paint,
      [
        [0, 0.836, -2.266],
        [s * 0.38, 0.832, -2.259],
        [s * 0.641, 0.831, -2.241],
        [s * 0.845, 0.832, -2.218],
        [s * 0.912, 0.776, -2.15],
      ],
      0.029,
    )
    pipe(
      body,
      bright,
      [
        [0, 0.447, -2.289],
        [s * 0.522, 0.454, -2.281],
        [s * 0.855, 0.47, -2.248],
        [s * 0.918, 0.461, -2.178],
        [s * 0.952, 0.457, -2.023],
      ],
      0.041,
      12,
      32,
    )
    box(body, black, s * 0.757, 0.653, -2.21, 0.323, 0.298, 0.065, 0.032)
    for (const x of [0.444, 0.755]) {
      const lamp = group(body, s * x, 0.65, x > 0.5 ? -2.235 : -2.265)
      cyl(lamp, black, 0, 0, 0, 0.119, 0.136, 0.038, 32).rotation.x = Math.PI / 2
      torus(lamp, bright, 0, 0, -0.018, 0.099, 0.009)
      mesh(lamp, new T.SphereGeometry(1, 24, 16), head, 0, 0, -0.016).scale.set(0.09, 0.09, 0.024)
      for (let j = -4; j <= 4; j++) {
        const w = Math.sqrt(0.087 ** 2 - (j * 0.018) ** 2)
        box(lamp, alloys, j * 0.018, 0, -0.04, 0.002, w * 2, 0.002)
      }
    }
    box(body, 0xff963a, s * 0.708, 0.321, -2.178, 0.123, 0.039, 0.036, 0.014)
  }
  for (const s of [-1, 0, 1])
    box(body, s === 0 ? head : bright, s * 0.023, 0.648, -2.27, 0.016, 0.105, 0.014).rotation.z = -0.42
  box(body, paint, 0, 0.322, -2.036, 1.798, 0.239, 0.292, 0.081)
  box(body, grille, 0, 0.303, -2.164, 1.064, 0.111, 0.066, 0.029)
  box(body, black, 0, 0.204, -2.139, 1.823, 0.048, 0.212, 0.024).rotation.x = -0.14
  box(body, paint, 0, 0.581, 2.073, 1.746, 0.617, 0.219, 0.073)
  box(body, stripe, 0, 0.669, 2.168, 1.642, 0.315, 0.06, 0.027)
  box(body, bright, 0, 0.44, 2.186, 1.806, 0.074, 0.091, 0.032)
  cyl(body, bright, 0, 0.669, 2.205, 0.097, 0.097, 0.04, 32).rotation.x = Math.PI / 2
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.435 + i * 0.138)
      box(body, bright, x, 0.67, 2.2, 0.101, 0.242, 0.043, 0.019)
      box(body, tail, x, 0.67, 2.227, 0.078, 0.213, 0.024, 0.01)
    }
    cyl(body, bright, s * 0.629, 0.276, 2.162, 0.069, 0.069, 0.204, 28).rotation.x = Math.PI / 2
    cyl(body, black, s * 0.629, 0.276, 2.2, 0.054, 0.054, 0.142, 28).rotation.x = Math.PI / 2
  }
}
