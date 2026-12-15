import * as T from 'three'
import { fastback } from './mustang.js'
import { fleet } from './fleet.js'
import { reflective, bodyPaint } from './reflection.js'
import {
  mat,
  bake,
  group,
  box,
  cyl,
  torus,
  pipe,
  mesh,
  plane,
  geometry,
  texture,
  picture,
  glow,
  shadowMaterial,
} from './mesh.js'

const black = 0x101217,
  rubber = 0x15161a,
  trim = 0x25282c,
  chrome = 0xbcc4cc
const alloys = new T.MeshStandardMaterial({ color: 0xb5b7bd, metalness: 0.65, roughness: 0.27 })
const dark = new T.MeshStandardMaterial({ color: 0x202129, metalness: 0.55, roughness: 0.31 })
const glass = new T.MeshStandardMaterial({
  color: 0x152027,
  metalness: 0.12,
  roughness: 0.18,
  envMapIntensity: 0.85,
  side: T.DoubleSide,
})
reflective(glass, 0.46)
let contact, grille, aura
function skin(parent, m, rows) {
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
  return mesh(parent, geometry(pos, uv, indices), m)
}
// One set of reusable, tiled material maps for the entire showroom.
let finishes
function materials() {
  if (finishes) return finishes
  const tread = texture(512, 128, (c) => {
    c.fillStyle = '#353638'
    c.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 32; i++) {
      const x = i * 16
      for (const side of [-1, 1]) {
        c.strokeStyle = '#111318'
        c.lineWidth = 3
        c.beginPath()
        c.moveTo(x - 3, 64 + side * 7)
        c.lineTo(x + 6, 64 + side * 47)
        c.lineTo(x + 5, 64 + side * 65)
        c.stroke()
      }
    }
    for (const y of [20, 42, 64, 86, 108]) {
      c.fillStyle = '#0c0c0e'
      c.fillRect(0, y - 3, 512, 5)
      c.fillStyle = '#454544'
      c.fillRect(0, y + 2, 512, 1)
    }
  })
  tread.wrapS = T.RepeatWrapping
  tread.repeat.x = 2
  const wall = texture(512, 512, (c) => {
    c.translate(256, 256)
    c.fillStyle = '#202025'
    c.fillRect(-256, -256, 512, 512)
    for (const a of [0, Math.PI]) {
      const letters = 'R I F T   /   S P O R T'
      for (let i = 0; i < letters.length; i++) {
        c.save()
        c.rotate(a + (i - letters.length / 2) * 0.072)
        c.font = 'italic 900 26px sans-serif'
        c.fillStyle = '#f9de8d'
        c.textAlign = 'center'
        c.fillText(letters[i], 0, -219)
        c.restore()
      }
    }
    for (let i = 0; i < 112; i++) {
      c.rotate(Math.PI / 56)
      c.fillStyle = '#545257'
      c.fillRect(-1, 246, 2, 6)
    }
  })
  const weave = texture(128, 128, (c) => {
    c.fillStyle = '#101114'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const light = (i + j) % 4 < 2
        c.fillStyle = light ? '#3b3e41' : '#24272d'
        c.fillRect(i * 8, j * 8, light ? 7 : 8, light ? 8 : 7)
        c.fillStyle = '#12151888'
        c.fillRect(i * 8 + 3, j * 8 + 3, light ? 1 : 5, light ? 5 : 1)
      }
  })
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(14, 3)
  const flake = texture(256, 256, (c) => {
    const pixels = c.createImageData(256, 256)
    let seed = 3
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 148 + (seed >>> 25) * 0.83
      pixels.data[i + 3] = 255
    }
    c.putImageData(pixels, 0, 0)
  })
  flake.colorSpace = T.NoColorSpace
  flake.wrapS = flake.wrapT = T.RepeatWrapping
  flake.repeat.set(4, 6)
  return (finishes = {
    tread: new T.MeshStandardMaterial({ map: tread, bumpMap: tread, bumpScale: 0.0018, roughness: 0.89 }),
    wall: new T.MeshLambertMaterial({ map: wall }),
    carbon: new T.MeshStandardMaterial({ map: weave, metalness: 0.48, roughness: 0.29, side: T.DoubleSide }),
    flake,
  })
}

// Lay stripes over the sampled contours of the hood, roof and rear deck.
function raceKit(body, model, profile, canopy, head, grille, hero, paint) {
  const porsche = model.photo === '911',
    ford = model.photo === 'mustang'
  const carbon = hero ? materials().carbon : dark
  const accent = new T.MeshStandardMaterial({
    color: model.stripe,
    roughness: 0.47,
    metalness: 0.03,
    side: T.DoubleSide,
  })
  for (const s of [-1, 1]) {
    const [a, b] = model.bands
    for (const [rows, roof] of [
      [profile.filter((r) => r[0] < -0.87), false],
      [canopy.slice(2, 7), true],
      [profile.filter((r) => r[0] > 1.58), false],
    ]) {
      skin(
        body,
        accent,
        rows.map(([z, w, y]) =>
          [a, b].map((x) => [
            s * x,
            y + (roof ? 0.061 - (0.045 * x) / (w * 0.94) : 0.025 - (0.021 * x) / (w * 0.65)),
            z,
          ]),
        ),
      )
    }
    box(body, carbon, s * 0.52, 1.122, 1.933, 0.038, 0.449, 0.138).rotation.x = 0.29
    box(body, accent, s * 0.983, 1.312, 2, 0.028, 0.205, 0.416, 0.012)
    box(body, accent, s * 0.997, 0.184, 0, 0.052, 0.061, 1.88)
    box(body, carbon, s * 0.91, 0.292, -1.98, 0.202, 0.023, 0.47).rotation.x = 0.19
    for (let j = 0; j < 5; j++)
      box(
        body,
        carbon,
        s * 0.834,
        0.893 - (j - 2) ** 2 * 0.004,
        -1.402 + j * 0.059,
        0.166,
        0.019,
        0.027,
      ).rotation.x = 0.17
    const bib = texture(256, 256, (c) => {
      c.fillStyle = '#e7e5df'
      c.fillRect(0, 0, 256, 256)
      c.fillStyle = '#111822'
      c.fillRect(0, 0, 256, 56)
      c.fillStyle = '#fff'
      c.font = 'italic 900 33px sans-serif'
      c.textAlign = 'center'
      c.fillText('R I F T L I N E', 128, 41, 234)
      c.fillStyle = '#12141a'
      c.font = 'italic 900 178px sans-serif'
      c.fillText(model.number, 128, 216, 222)
      c.fillStyle = model.accent
      c.fillRect(0, 238, 256, 18)
    })
    plane(body, new T.MeshLambertMaterial({ map: bib }), s * 0.971, 0.517, -0.344, 0.437, 0.417).rotation.y =
      (s * Math.PI) / 2
    for (let j = 0; j < 3; j++) {
      const l = 0.48 - j * 0.06
      box(body, accent, s * 0.992, 0.36 + j * 0.089, 0.177 + j * 0.053, 0.017, 0.041, l).rotation.x = -0.27
    }
    if (porsche) {
      // Taper the lamp buckets back into the front wheel arches.
      mesh(body, new T.SphereGeometry(1, 28, 16), paint, s * 0.722, 0.697, -1.754).scale.set(
        0.214,
        0.163,
        0.325,
      )
      const lamp = group(body, s * 0.722, 0.758, -1.952)
      lamp.rotation.x = -0.54
      lamp.rotation.z = -s * 0.18
      lamp.scale.z = 1.19
      cyl(lamp, dark, 0, 0, 0, 0.151, 0.172, 0.051, 36)
      torus(lamp, head, 0, 0.034, 0, 0.129, 0.009).rotation.x = Math.PI / 2
      for (const x of [-0.059, 0.059])
        for (const z of [-0.05, 0.05]) cyl(lamp, head, x, 0.038, z, 0.022, 0.028, 0.014, 14)
      box(body, carbon, s * 0.973, 0.625, 0.699, 0.045, 0.276, 0.337, 0.02).rotation.x = -0.39
      box(body, paint, s * 0.518, 0.365, -2.165, 0.081, 0.29, 0.098, 0.012).rotation.z = s * 0.28
      box(body, carbon, s * 0.663, 0.354, -2.201, 0.182, 0.171, 0.035, 0.01)
      for (let j = 0; j < 3; j++) box(body, dark, s * 0.663, 0.301 + j * 0.055, -2.229, 0.177, 0.012, 0.017)
      pipe(
        body,
        paint,
        [
          [s * 0.943, 0.158, -2.053],
          [s * 0.734, 0.212, -2.203],
          [s * 0.417, 0.219, -2.218],
          [0, 0.21, -2.224],
        ],
        0.036,
      )
    } else if (ford) {
      const surround = [
        [
          [s * 0.51, 0.562, -2.253],
          [s * 0.826, 0.57, -2.238],
          [s * 0.923, 0.594, -2.165],
          [s * 0.976, 0.611, -2.06],
          [s * 0.989, 0.622, -1.978],
        ],
        [
          [s * 0.617, 0.426, -2.253],
          [s * 0.843, 0.446, -2.238],
          [s * 0.923, 0.447, -2.165],
          [s * 0.975, 0.451, -2.06],
          [s * 0.99, 0.452, -1.936],
        ],
        [
          [s * 0.714, 0.211, -2.242],
          [s * 0.859, 0.248, -2.227],
          [s * 0.938, 0.252, -2.165],
          [s * 0.972, 0.254, -2.06],
          [s * 0.998, 0.24, -1.888],
        ],
      ]
      skin(body, accent, surround)
      pipe(body, carbon, surround[2], 0.025)
      box(body, carbon, s * 0.715, 0.662, -2.151, 0.372, 0.106, 0.094, 0.035).rotation.y = -s * 0.32
      for (let j = 0; j < 3; j++)
        box(
          body,
          head,
          s * (0.621 + j * 0.077),
          0.661 + j * 0.006,
          -2.231 + j * 0.024,
          0.048,
          0.036,
          0.024,
          0.009,
        ).rotation.z = s * 0.22
      pipe(
        body,
        head,
        [
          [s * 0.571, 0.621, -2.229],
          [s * 0.728, 0.635, -2.197],
          [s * 0.897, 0.672, -2.142],
        ],
        0.009,
      )
      skin(
        body,
        accent,
        profile
          .filter(([z]) => z < -1)
          .map(([z, w, y]) => [
            [s * w * 0.942, y + 0.027, z],
            [s * w * 0.82, y + 0.052, z],
            [s * w * 0.728, y + 0.017, z],
          ]),
      )
      for (let j = 0; j < 3; j++)
        box(body, carbon, s * 0.989, 0.303 + j * 0.102, -0.773, 0.027, 0.058, 0.176, 0.014).rotation.x = -0.26
    } else {
      pipe(
        body,
        head,
        [
          [s * 0.53, 0.618, -2.16],
          [s * 0.73, 0.67, -2.114],
          [s * 0.873, 0.8, -1.85],
        ],
        0.014,
      )
      pipe(
        body,
        accent,
        [
          [s * 0.9, 0.153, -1.98],
          [s * 0.69, 0.132, -2.24],
          [0, 0.14, -2.283],
        ],
        0.019,
      )
      box(body, carbon, s * 0.657, 1.026, 1.44, 0.14, 0.054, 0.78, 0.021).rotation.x = 0.33
    }
  }
  box(body, carbon, 0, 1.313, 2.006, 1.981, 0.059, 0.342, 0.021).rotation.x = -0.12
  box(body, carbon, 0, 0.141, -2.146, 1.977, 0.045, 0.251, 0.021)
  if (ford) {
    box(body, grille, 0, 0.637, -2.197, 1.159, 0.162, 0.085, 0.029)
    box(body, grille, 0, 0.369, -2.16, 1.533, 0.332, 0.094, 0.035)
    for (const s of [-1, 1]) {
      pipe(
        body,
        carbon,
        [
          [s * 0.618, 0.476, -2.239],
          [s * 0.559, 0.417, -2.247],
          [s * 0.455, 0.212, -2.236],
        ],
        0.036,
      )
      pipe(
        body,
        accent,
        [
          [0, 0.542, -2.248],
          [s * 0.542, 0.54, -2.247],
          [s * 0.839, 0.57, -2.194],
        ],
        0.028,
      )
      box(body, carbon, s * 0.401, 0.64, -2.235, 0.189, 0.124, 0.058, 0.026)
      for (const x of [0.376, 0.421])
        cyl(body, head, x * s, 0.648, -2.269, 0.018, 0.018, 0.021, 12).rotation.x = Math.PI / 2
    }
    box(body, accent, 0, 0.507, -2.172, 1.48, 0.052, 0.086, 0.02)
  }
  if (model.photo === '296') box(body, carbon, 0, 0.841, -1.47, 0.57, 0.047, 0.214, 0.015).rotation.x = -0.19
}

function tire(parent, x, z, hero, boss) {
  const wheel = group(parent, x, 0.341, z)
  const tire = group(wheel)
  tire.rotation.z = (-Math.sign(x) * Math.PI) / 2
  if (hero) {
    const wall = mesh(tire, new T.RingGeometry(0.265, 0.343, 64), materials().wall, 0, 0.134, 0)
    wall.rotation.x = -Math.PI / 2
  }
  cyl(tire, hero ? materials().tread : rubber, 0, 0, 0, 0.343, 0.343, 0.254, hero ? 42 : 20)
  const hub = group(tire)
  cyl(hub, dark, 0, 0.131, 0, 0.267, 0.267, 0.012, 28)
  cyl(hub, 0x585965, 0, 0.14, 0, 0.204, 0.204, 0.014, 24)
  box(hub, 0xef4319, 0.158, 0.15, 0, 0.073, 0.018, 0.178, 0.009)
  const rim = torus(hub, alloys, 0, 0.159, 0, 0.256, 0.013, hero ? 40 : 22)
  rim.rotation.x = Math.PI / 2
  for (let i = 0; i < 5; i++) {
    const spoke = group(hub)
    spoke.rotation.y = i * Math.PI * 0.4
    if (boss) {
      box(spoke, alloys, 0.128, 0.16, 0, 0.236, 0.028, 0.061, 0.012)
      box(spoke, dark, 0.14, 0.177, 0, 0.189, 0.008, 0.035)
    } else
      for (const dir of [-1, 1]) {
        const arm = box(spoke, alloys, 0.141, 0.161, dir * 0.037, 0.239, 0.018, 0.023)
        arm.rotation.y = -dir * 0.26
      }
    if (hero) {
      cyl(spoke, chrome, 0.039, 0.187, 0, 0.007, 0.007, 0.008, 6)
      for (let j = 0; j < 5; j++)
        cyl(
          spoke,
          black,
          0.155 * Math.cos(j * 0.25),
          0.15,
          0.155 * Math.sin(j * 0.25),
          0.006,
          0.006,
          0.003,
          6,
        )
    }
  }
  cyl(hub, dark, 0, 0.171, 0, 0.065, 0.059, 0.022)
  cyl(hub, chrome, 0, 0.184, 0, 0.025, 0.025, 0.005)
  if (hero)
    for (const r of [0.286, 0.307, 0.33]) torus(tire, trim, 0, 0.131, 0, r, 0.002).rotation.x = Math.PI / 2
  if (!hero)
    tire.traverse((o) => {
      if (o.material === alloys) o.material = mat(0xbcc4cc)
      if (o.material === dark) o.material = mat(0x282b30)
    })
  if (boss) {
    // Smaller deep dish alloy and taller sidewall than the modern GT cars.
    hub.scale.set(0.79, 1, 0.79)
    cyl(tire, rubber, 0, 0.128, 0, 0.272, 0.272, 0.016, 48)
    torus(tire, alloys, 0, 0.161, 0, 0.219, 0.009, 48).rotation.x = Math.PI / 2
    torus(tire, trim, 0, 0.14, 0, 0.241, 0.015, 48).rotation.x = Math.PI / 2
  }
  bake(tire)
  return wheel
}

export function vehicle(scene, id, hero = false) {
  const root = group(scene),
    body = group(root)
  const model = fleet[id],
    color = model.color
  const boss = model.photo === 'boss'
  const head = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })
  const paint = bodyPaint(color, hero ? materials().flake : null)
  const tail = new T.MeshBasicMaterial({ color: 0xff3020, side: T.DoubleSide })
  if (!grille) {
    const map = texture(64, 64, (c) => {
      c.fillStyle = '#07080b'
      c.fillRect(0, 0, 64, 64)
      c.strokeStyle = '#363a3d'
      c.lineWidth = 1.6
      for (let y = -1; y < 6; y++)
        for (let x = -1; x < 5; x++) {
          c.beginPath()
          for (let i = 0; i <= 6; i++)
            c.lineTo(
              x * 16 + 8 * (y & 1) + 8.8 * Math.sin((i * Math.PI) / 3),
              y * 16 + 10.5 * Math.cos((i * Math.PI) / 3),
            )
          c.stroke()
        }
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(16, 3)
    grille = new T.MeshLambertMaterial({ map })
    contact = shadowMaterial()
    aura = texture(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 1, 64, 64, 64)
      g.addColorStop(0, '#ffbdaa')
      g.addColorStop(0.18, '#ff3009a0')
      g.addColorStop(1, '#ff190000')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
    })
  }
  if (boss) fastback(body, skin, { paint, glass, grille, alloys, head, tail })
  else buildCoupe(body, model, id, hero, paint, head, tail)
  const tag = texture(256, 64, (c) => {
    c.fillStyle = '#121519'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = '#e3e3da'
    c.font = 'italic 900 39px sans-serif'
    c.textAlign = 'center'
    c.fillText(hero ? fleet[id].name.toUpperCase() : 'RL    0' + (id + 1), 128, 46, 242)
  })
  box(body, trim, 0, 0.434, 2.18, 0.51, 0.144, 0.03, 0.01)
  plane(body, picture(tag), 0, 0.434, 2.197, 0.48, 0.12)
  bake(body)
  const wheels = []
  for (const s of [-1, 1])
    for (const z of [-1.35, 1.35])
      wheels.push(tire(root, s * (model.photo === 'mustang' ? 0.876 : 0.834), z, hero, boss))
  const shade = plane(root, contact, 0, 0.027, 0, 3.76, 6.94)
  shade.rotation.x = -Math.PI / 2
  const flare = picture(aura, { depthWrite: false, transparent: true, blending: T.AdditiveBlending })
  const glowRoad = flare.clone()
  for (const s of [-1, 1]) {
    plane(root, flare, s * 0.644, 0.722, 2.224, 0.85, 0.39)
    plane(root, glowRoad, s * 0.644, 0.032, 2.9, 0.7, 3.4).rotation.x = -Math.PI / 2
  }
  const beamMap = texture(128, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h * 0.67, 0, w / 2, h * 0.67, 67)
    g.addColorStop(0, '#e1f3ffbd')
    g.addColorStop(1, '#c7e6ff00')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  })
  const beam = picture(beamMap, {
    color: 0xd9edff,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
  })
  for (const s of [-1, 1]) {
    plane(root, beam, s * 0.82, 0.046, -6.9, 4.23, 13.3).rotation.x = -Math.PI * 0.5
    plane(
      root,
      beam,
      s * (id === 3 ? 0.72 : 0.639),
      id === 3 ? 0.77 : 0.652,
      id === 3 ? -2.07 : boss ? -2.325 : -2.28,
      0.94,
      0.59,
    ).rotation.y = Math.PI
  }
  const paintLights = (braking, wet, night = false) => {
    head.color.setHex(night ? 0xe5faff : 0xbfcbd9)
    beam.opacity = night ? 0.8 : wet * 0.14
    tail.color.setHex(braking ? 0xff7350 : 0xff3220)
    flare.opacity = braking ? 0.86 : 0.33
    glowRoad.opacity = wet * (braking ? 0.85 : 0.43)
  }
  paintLights(false, 0)
  return {
    root,
    body,
    paintLights,
    color: paint.color,
    update(c, dt, weather, track) {
      track.pose(c, root)
      shade.visible = !c.airborne
      body.rotation.x = c.ax * 0.003
      body.rotation.z = c.ay * 0.004
      body.scale.z = 1 - 0.075 * c.damage
      for (const w of wheels) {
        w.rotation.order = 'YXZ'
        w.rotation.x -= (c.speed * dt) / 0.34
        if (w.position.z < 0) w.rotation.y = -c.steer * 0.39
      }
      paintLights(c.brake > 0.1 || c.hand > 0.2, weather.wet, weather.night)
    },
  }
}

function buildCoupe(body, model, id, hero, paint, head, tail) {
  const gt = !!model.number,
    ford = model.photo === 'mustang'
  const variant = id % 3
  const height = gt ? [-0.02, 0.024, -0.114][variant] : [0, 0.114, -0.07][variant]
  const high = 1.33 + height
  const bodyRows = [
    [-2.18, 0.74, 0.535],
    [-2.13, 0.862, 0.61],
    [-1.96, 0.944, 0.704],
    [-1.74, 0.978, 0.782],
    [-1.52, 0.985, 0.823],
    [-1.34, 0.986, 0.844],
    [-1.14, 0.977, 0.853],
    [-0.94, 0.968, 0.851],
    [-0.72, 0.953, 0.829],
    [-0.2, 0.945, 0.828],
    [0.4, 0.953, 0.86],
    [0.92, 0.963, 0.923],
    [1.13, 0.988, 0.94],
    [1.35, 1, 0.953],
    [1.56, 1, 0.955],
    [1.76, 0.99, 0.938],
    [2, 0.969, 0.924],
    [2.143, 0.902, 0.904],
    [2.18, 0.786, 0.855],
  ]
  if (ford) {
    // Wide front arches and a dropped sill give the GT3 its low stance.
    bodyRows.splice(
      0,
      9,
      [-2.2, 0.784, 0.708],
      [-2.164, 0.885, 0.741],
      [-2.055, 0.946, 0.762],
      [-1.88, 0.989, 0.809],
      [-1.6, 1.02, 0.86],
      [-1.35, 1.026, 0.883],
      [-1.13, 1.02, 0.881],
      [-0.918, 0.974, 0.871],
      [-0.69, 0.943, 0.853],
    )
    for (const row of bodyRows) if (row[0] > 0.87) row[1] += 0.032
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        box(body, dark, s * 0.444, 0.892 - j * 0.008, -1.192 - j * 0.073, 0.208, 0.027, 0.049).rotation.x =
          0.22
      box(body, dark, s * 0.98, 0.203, 0.009, 0.107, 0.099, 1.921, 0.02)
      for (let j = 0; j < 3; j++)
        box(body, tail, s * (0.54 + j * 0.141), 0.616, 2.218, 0.069, 0.157, 0.031, 0.011).rotation.z =
          s * 0.16
    }
  } else if (variant === 1) {
    for (const row of bodyRows) row[2] += row[0] < -0.87 ? 0.086 : 0.028
    for (const side of [-1, 1]) {
      box(body, dark, side * 0.73, 0.516, 2.209, 0.405, 0.11, 0.041, 0.018)
      for (let j = 0; j < 3; j++)
        box(body, tail, side * (0.57 + j * 0.137), 0.541, 2.236, 0.071, 0.134, 0.018, 0.009)
      box(body, dark, side * 0.362, 0.921, -1.34, 0.274, 0.085, 0.513, 0.035)
      box(body, dark, side * 0.973, 0.239, 0, 0.088, 0.12, 1.83, 0.012)
    }
    box(body, paint, 0, 1.001, 2.064, 1.9, 0.093, 0.198, 0.039)
  } else if (variant === 2) {
    for (const s of [-1, 1]) {
      box(body, dark, s * 0.963, 0.489, 0.597, 0.085, 0.359, 0.552, 0.031).rotation.x = 0.34
      for (let j = 0; j < 5; j++) box(body, trim, s * 1.007, 0.373 + j * 0.056, 0.615, 0.024, 0.015, 0.435)
      if (!gt) box(body, paint, s * 0.941, 1.114, 2.08, 0.06, 0.244, 0.326, 0.012)
      for (let j = 0; j < 4; j++) box(body, dark, s * 0.371, 0.839, -1.45 + j * 0.084, 0.31, 0.022, 0.038)
    }
    if (!gt) box(body, dark, 0, 1.212, 2.064, 1.96, 0.044, 0.309, 0.016)
    box(body, black, 0, 0.263, 2.19, 1.149, 0.175, 0.094, 0.027)
    for (let j = -4; j <= 4; j++) box(body, dark, j * 0.12, 0.196, 2.216, 0.026, 0.188, 0.142)
  }
  // Sample extra sections around the wheel openings for a curved lip.
  const profile = []
  for (let i = 0; i < bodyRows.length; i++) {
    const [z, w, y] = bodyRows[i],
      next = bodyRows[i + 1]
    profile.push([z, w, y])
    if (!next) break
    const steps = Math.ceil((next[0] - z) / (hero ? 0.043 : 0.071))
    for (let k = 1; k < steps; k++) {
      const t = k / steps
      profile.push([z + (next[0] - z) * t, w + (next[1] - w) * t, y + (next[2] - y) * t])
    }
  }
  skin(
    body,
    paint,
    profile.map(([z, w, y]) => {
      const d = Math.min(Math.abs(z + 1.35), Math.abs(z - 1.35))
      const arch = d < 0.396 ? 0.332 + Math.sqrt(0.396 ** 2 - d * d) : 0.149
      const side = (s) => [
        [s * w * 0.981, arch + (z < -1.86 ? (-z - 1.86) * 0.343 : 0), z],
        [s * w, Math.max(arch, y - 0.13), z],
        [s * w * 0.995, y - 0.03, z],
        [s * w * 0.938, y + 0.024, z],
        [s * w * 0.82, y + 0.048, z],
        [s * w * 0.72, y + 0.008, z],
        [s * w * 0.65, y, z],
      ]
      return [...side(-1), [0, y + 0.021, z], ...side(1).reverse()]
    }),
  )
  box(body, black, 0, 0.33, 0, 1.52, 0.4, 3.98, 0.067)
  box(body, paint, 0, 0.442, 2.025, 1.86, 0.557, 0.297, 0.107)
  box(body, paint, 0, 0.744, 2.024, 1.82, 0.256, 0.291, 0.073)
  box(body, paint, 0, 0.535, -2.047, 1.68, 0.155, 0.212, 0.059)
  box(body, paint, 0, 0.387, -2.015, 1.804, 0.434, 0.32, 0.104)
  for (const z of [-1.35, 1.35]) {
    for (const s of [-1, 1]) {
      const arch = Array.from({ length: 15 }, (_, j) => {
        const a = (j * Math.PI) / 14
        return [
          s * (ford ? 1.024 : z < 0 ? 0.984 : 0.999),
          0.332 + 0.39 * Math.sin(a),
          z + 0.394 * Math.cos(a),
        ]
      })
      pipe(body, paint, arch, 0.015, 6, 16)
    }
  }
  const canopy = [
    [-0.956, 0.771, 0.838],
    [-0.843, 0.785, 0.921],
    [-0.229, 0.688, high - 0.065],
    [-0.08, 0.67, high],
    [0.16, 0.662, high + 0.022],
    [0.544, 0.667, high + 0.015],
    [0.717, 0.682, high - 0.004],
    [1.328 + height, 0.742, 1.059],
    [1.633, 0.772, 0.955],
  ]
  if (variant === 1) canopy[7] = [1.16, 0.77, 1.164]
  if (variant === 2) {
    canopy[0][0] = -1.23
    canopy[1] = [-1.16, 0.79, 0.881]
  }
  if (ford) {
    canopy[1] = [-0.844, 0.793, 0.916]
    canopy[2] = [-0.139, 0.675, 1.276]
    canopy[6] = [0.672, 0.689, 1.306]
    canopy[7] = [1.277, 0.753, 1.106]
  }
  if (model.photo === '911') {
    canopy[2][2] -= 0.043
    canopy[4][2] += 0.04
    canopy[6][2] -= 0.034
    canopy[7] = [1.263, 0.72, 1.083]
  }
  skin(
    body,
    glass,
    canopy.map(([z, w, y]) => {
      const sill = 0.808 + 0.045 * (z + 1)
      return [
        [-0.9, sill, z],
        [-w, y - 0.036, z],
        [-w * 0.94, y, z],
        [0, y + 0.046, z],
        [w * 0.94, y, z],
        [w, y - 0.036, z],
        [0.9, sill, z],
      ]
    }),
  )
  skin(
    body,
    paint,
    canopy.slice(2, 7).map(([z, w, y]) => [
      [-w - 0.013, y - 0.026, z],
      [-w * 0.94, y + 0.012, z],
      [0, y + 0.057, z],
      [w * 0.94, y + 0.012, z],
      [w + 0.013, y - 0.026, z],
    ]),
  )
  box(body, grille, 0, 0.68, 2.149, 1.77, 0.246, 0.086, 0.036)
  if (!ford) box(body, grille, 0, 0.374, -2.162, 1.59, 0.249, 0.043, 0.024)
  box(body, dark, 0, 0.17, 2.095, 1.843, 0.117, 0.23, 0.033)
  box(body, dark, 0, 0.17, -2.108, 1.86, 0.068, 0.207, 0.027)
  for (let i = -3; i <= 3; i++) box(body, black, i * 0.158, 0.146, 2.135, 0.018, 0.11, 0.187)
  if (!ford) box(body, tail, 0, 0.758, 2.2, 1.6, 0.019, 0.012)
  box(body, dark, 0, 0.94, 2.116, 1.822, 0.041, 0.107, 0.016)
  box(body, paint, 0, 0.887, 2.072, 1.822, 0.067, 0.145, 0.024)
  if (!gt && variant !== 1) {
    box(body, dark, 0, 1.062, 2.04, 1.922, 0.047, 0.196, 0.016).rotation.x = -0.08
    for (const s of [-1, 1]) {
      box(body, dark, s * 0.54, 0.98, 2.03, 0.024, 0.193, 0.112).rotation.x = 0.29
      box(body, dark, s * 0.945, 1.065, 2.04, 0.022, 0.097, 0.238, 0.008)
    }
  }
  for (const s of [-1, 1]) {
    const side = group(body)
    pipe(
      side,
      paint,
      [
        [s * 0.852, 0.824, -0.929],
        [s * 0.771, 0.983, -0.72],
        [s * 0.677, high - 0.016, -0.126],
        [s * 0.671, high - 0.014, 0.556],
        [s * 0.785, 0.958, 1.597],
      ],
      0.035,
    )
    pipe(
      side,
      black,
      [
        [s * 0.931, 0.833, -0.883],
        [s * 0.927, 0.85, -0.216],
        [s * 0.933, 0.89, 0.52],
        [s * 0.868, 0.953, 1.341],
      ],
      0.017,
    )
    pipe(
      side,
      black,
      [
        [s * 0.905, 0.874, 0.482],
        [s * 0.77, 1.138, 0.487],
        [s * 0.68, high, 0.428],
      ],
      0.033,
    )
    pipe(
      side,
      paint,
      [
        [s * 0.863, 0.905, 0.615],
        [s * 0.722, high - 0.056, 0.733],
        [s * 0.749, 1.109, 1.254],
        [s * 0.794, 0.951, 1.61],
      ],
      0.055,
    )
    box(side, dark, s * 0.921, 0.186, 0, 0.14, 0.087, 1.94, 0.016)
    box(side, paint, s * 0.963, 0.236, 0, 0.041, 0.064, 1.88, 0.013)
    box(side, black, s * 0.732, 0.396, 2.172, 0.293, 0.123, 0.039, 0.018)
    for (let j = 0; j < 3; j++) box(side, trim, s * 0.732, 0.362 + j * 0.034, 2.194, 0.261, 0.008, 0.01)
    box(side, tail, s * 0.732, 0.48, 2.174, 0.261, 0.015, 0.013)
    pipe(
      side,
      paint,
      [
        [s * 0.957, 0.686, -0.822],
        [s * 0.953, 0.703, 0.036],
        [s * 0.962, 0.73, 0.583],
        [s * 0.991, 0.793, 1.277],
      ],
      0.009,
    )
    box(side, black, s * 0.957, 0.742, 0.547, 0.022, 0.034, 0.187, 0.011)
    box(side, dark, s * 0.942, 0.908, -0.612, 0.224, 0.036, 0.053).rotation.z = s * 0.22
    box(side, paint, s * 1.044, 0.963, -0.635, 0.22, 0.109, 0.15, 0.043)
    box(side, glass, s * 1.046, 0.961, -0.562, 0.181, 0.076, 0.02, 0.009)
    if (!ford) {
      box(side, tail, s * 0.635, 0.709, 2.203, 0.455, 0.027, 0.014)
      for (let i = 0; i < 6; i++)
        box(side, tail, s * (0.493 + 0.064 * i), 0.678, 2.2, 0.023, 0.06, 0.02).rotation.z = s * -0.31
    }
    if (!ford && model.photo !== '911') {
      box(side, dark, s * 0.673, 0.613, -2.042, 0.424, 0.137, 0.19, 0.037).rotation.y = -s * 0.217
      box(side, head, s * 0.642, 0.64, -2.139, 0.382, 0.035, 0.034, 0.009).rotation.y = -s * 0.217
    }
    for (let i = 0; i < 2; i++) {
      const x = s * (0.629 + 0.142 * i)
      cyl(side, alloys, x, 0.257, 2.201, 0.062, 0.062, 0.138, 20).rotation.x = Math.PI / 2
      cyl(side, black, x, 0.257, 2.209, 0.051, 0.051, 0.143, 20).rotation.x = Math.PI / 2
    }
    if (hero) {
      pipe(
        side,
        0x40211a,
        [
          [s * 0.968, 0.241, -0.813],
          [s * 0.96, 0.573, -0.8],
          [s * 0.949, 0.79, -0.755],
        ],
        0.004,
      )
      pipe(
        side,
        0x40211a,
        [
          [s * 0.953, 0.835, 0.724],
          [s * 0.978, 0.506, 0.716],
          [s * 0.957, 0.261, 0.533],
        ],
        0.005,
      )
      for (let j = 0; j < 4; j++)
        box(side, trim, s * 0.912, 0.519, 1.965 - j * 0.048, 0.028, 0.137, 0.019).rotation.x = 0.33
    }
  }
  if (model.photo) raceKit(body, model, profile, canopy, head, grille, hero, paint)
  if (hero)
    body.traverse((o) => {
      if (o.material === dark) o.material = materials().carbon
    })
}
