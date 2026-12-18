import * as T from 'three'
import { coachwork, skin } from './bodywork.js'
import { vector, bison, vela, neunelf, mustangGT, maranello } from './models.js'
import { clamp, mix } from './track.js'
import { fastback } from './mustang.js'
import { fleet } from './fleet.js'
import { bodyDamage } from './damage.js'
import { reflective, bodyPaint } from './reflection.js'
import {
  mat,
  bake,
  group,
  box,
  cyl,
  torus,
  mesh,
  rod,
  V,
  plane,
  texture,
  picture,
  shadowMaterial,
} from './mesh.js'

const black = 0x101217,
  rubber = 0x15161a,
  trim = 0x25282c,
  chrome = 0xbcc4cc
const alloys = new T.MeshStandardMaterial({ color: 0xb5b7bd, metalness: 0.65, roughness: 0.27 })
const dark = new T.MeshStandardMaterial({
  color: 0x202129,
  metalness: 0.55,
  roughness: 0.31,
  side: T.DoubleSide,
})
const glass = new T.MeshStandardMaterial({
  color: 0x152027,
  metalness: 0.12,
  roughness: 0.18,
  envMapIntensity: 0.85,
  transparent: true,
  opacity: 0.64,
  depthWrite: false,
  side: T.DoubleSide,
})
reflective(glass, 0.46)
let contact, grille, aura
// Reuse tread and sidewall pairs across all seven showroom models.
const compounds = new Map()
function tireFinish(name) {
  if (compounds.has(name)) return compounds.get(name)
  const winter = name === 'Winter' || name === 'Studded'
  const ink = { Road: '#f9de8d', Wet: '#66ceff', Winter: '#fffefa', Studded: '#ff8054' }[name]
  const tread = texture(512, 128, (c) => {
    c.fillStyle = '#353638'
    c.fillRect(0, 0, 512, 128)
    for (let i = -1; i <= 32; i++) {
      const x = i * 16
      for (const side of [-1, 1]) {
        c.strokeStyle = '#111318'
        c.lineWidth = winter ? 5 : 3
        c.beginPath()
        c.moveTo(x - (winter ? 9 : 3), 64 + side * (winter ? 0 : 7))
        c.lineTo(x + 6, 64 + side * 47)
        c.lineTo(x + 5, 64 + side * 65)
        c.stroke()
        if (winter) {
          // Narrow cuts across the tread blocks and exposed stud heads.
          c.fillStyle = '#111317'
          for (let j = 0; j < 5; j++) c.fillRect(x - 6 + j * 3, 64 + side * (8 + 9 * j), 9, 1)
          if (name === 'Studded') {
            c.fillStyle = '#acb4ba'
            c.fillRect(x + 10, 62 + side * (i % 2 ? 52 : 35), 4, 4)
          }
        }
      }
    }
    for (const y of winter ? [26, 102] : [20, 42, 64, 86, 108]) {
      c.fillStyle = '#0c0c0e'
      c.fillRect(0, y - (name === 'Wet' ? 7 : 3), 512, name === 'Wet' ? 9 : 5)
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
      const letters = 'R I F T   /   ' + name.toUpperCase().split('').join(' ')
      for (let i = 0; i < letters.length; i++) {
        c.save()
        c.rotate(a + (i - letters.length / 2) * 0.072)
        c.font = 'italic 900 26px sans-serif'
        c.fillStyle = ink
        c.textAlign = 'center'
        c.fillText(letters[i], 0, -219)
        c.restore()
      }
      c.beginPath()
      c.arc(0, 0, 227, a - 0.39, a + 0.39)
      c.lineWidth = 6
      c.strokeStyle = ink
      c.stroke()
    }
    for (let i = 0; i < 112; i++) {
      c.rotate(Math.PI / 56)
      c.fillStyle = '#545257'
      c.fillRect(-1, 246, 2, 6)
    }
  })
  const finish = {
    tread: new T.MeshStandardMaterial({ map: tread, bumpMap: tread, bumpScale: 0.0018, roughness: 0.89 }),
    wall: new T.MeshLambertMaterial({ map: wall }),
  }
  compounds.set(name, finish)
  return finish
}

let finishes
function materials() {
  if (finishes) return finishes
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
    carbon: new T.MeshStandardMaterial({ map: weave, metalness: 0.48, roughness: 0.29, side: T.DoubleSide }),
    flake,
  })
}

// A single shared rotor face replaces the individual cylinders that used
// to draw each drilled hole. Its UVs turn with the hub, independently of
// the upright and brake pads.
let rotorFace
function rotorFinish() {
  if (rotorFace) return rotorFace
  const map = texture(512, 512, (c) => {
    c.translate(256, 256)
    c.fillStyle = '#aaa9a5'
    c.fillRect(-256, -256, 512, 512)
    for (let r = 95; r <= 256; r++) {
      c.strokeStyle = r % 7 === 0 ? '#40403f66' : r % 3 ? '#ffffff33' : '#52505330'
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * Math.PI)
      c.stroke()
    }
    for (let i = 0; i < 18; i++) {
      c.rotate(Math.PI / 9)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = '#222329'
        c.beginPath()
        c.arc(156 + j * 26, j * 10, 4.5, 0, 2 * Math.PI)
        c.fill()
      }
    }
  })
  return (rotorFace = new T.MeshStandardMaterial({ name: 'Rotor', map, roughness: 0.41, metalness: 0.54 }))
}

function tire(parent, x, z, hero, chassis) {
  const { radius: r, spokes, style, metal, disc } = chassis
  const steering = group(parent, x, r, z)
  const rolling = group(steering)
  const tire = group(rolling)
  tire.rotation.z = (-Math.sign(x) * Math.PI) / 2
  // Both the fixed and spinning parts use the same normalized hub space.
  steering.scale.setScalar(r / 0.343)
  const race = chassis.race
  const lip = style === 'classic' ? 0.212 : style === 'rally' ? 0.231 : 0.256
  const width = 0.136,
    ring = hero ? 52 : 20
  const rubberMap = hero ? tireFinish('Road').tread : mat(rubber)
  // Rounded shoulders and a recessed barrel give the rim actual depth.
  const contour = [
    [lip, 0.127],
    [lip + 0.012, 0.135],
    [0.303, 0.139],
    [0.323, 0.136],
    [0.339, 0.121],
    [0.343, 0.104],
    [0.343, -0.104],
    [0.336, -0.12],
    [0.314, -0.132],
    [lip, -0.133],
    [lip, 0.127],
  ]
  const profile = hero ? contour : [contour[0], contour[2], contour[5], contour[6], contour[9], contour[10]]
  const rubberSkin = new T.LatheGeometry(
    profile.reverse().map(([x, y]) => new T.Vector2(x, y)),
    ring,
  )
  // Map the tread across the contact width, independently of how many
  // points were used for the rounded shoulders of the tire.
  mesh(tire, rubberSkin, rubberMap)
  if (hero) {
    const { uv, position } = rubberSkin.attributes
    for (let i = 0; i < uv.count; i++) uv.setY(i, clamp(0.5 + position.getY(i) / 0.25, 0, 1))
    const wall = mesh(tire, new T.RingGeometry(lip + 0.003, 0.333, ring), tireFinish('Road').wall, 0, 0.141, 0)
    wall.rotation.x = -Math.PI / 2
  }
  // Local Y points out of the wheel. The rotor occupies 24–46 mm,
  // leaving room for both pads behind the 117 mm back of the spokes.
  const radius = lip * 0.8
  cyl(tire, black, 0, -0.07, 0, lip, lip, 0.108, ring)
  cyl(tire, disc, 0, 0.035, 0, radius, radius, 0.022, ring)
  if (hero) {
    const face = mesh(tire, new T.RingGeometry(0.088, radius, ring), rotorFinish(), 0, 0.0465, 0)
    face.rotation.x = -Math.PI / 2
  }
  cyl(tire, trim, 0, 0.06, 0, 0.082, 0.09, 0.033, ring)
  cyl(tire, black, 0, 0.098, 0, 0.058, 0.064, 0.048, ring)
  const hub = group(tire)
  const spokesMat = hero
    ? new T.MeshStandardMaterial({ color: metal, metalness: 0.67, roughness: 0.288 })
    : mat(metal)
  const rim = mesh(hub, new T.TorusGeometry(lip, 0.011, hero ? 10 : 5, ring), spokesMat, 0, width, 0)
  rim.rotation.x = Math.PI / 2
  if (hero) torus(hub, alloys, 0, width + 0.009, 0, lip + 0.004, 0.0028, ring).rotation.x = Math.PI / 2
  for (let i = 0; i < spokes; i++) {
    const spoke = group(hub)
    spoke.rotation.y = (i * Math.PI * 2) / spokes
    const blade = (start, end, inner, outer, wa, wb) => {
      // Four longitudinal edges define the taper and concavity of a spoke.
      const rows = [
        [start, inner, wa, 0.134],
        [mix(start, end, 0.28), mix(inner, outer, 0.28), mix(wa, wb, 0.28), 0.141],
        [end, outer, wb, 0.154],
      ]
      skin(
        spoke,
        spokesMat,
        rows.map(([u, v, w, h]) => [
          [u, 0.117, v - w],
          [u, h - 0.006, v - w],
          [u, h, v - w * 0.69],
          [u, h, v + w * 0.69],
          [u, h - 0.006, v + w],
          [u, 0.117, v + w],
          [u, 0.117, v - w],
        ].reverse()),
      )
    }
    if (style === 'turbine') blade(0.04, lip, -0.007, 0.069, 0.013, 0.024)
    else if (style === 'split' || style === 'mesh') {
      const spread = style === 'mesh' ? 0.068 : 0.044
      blade(0.04, 0.137, 0, 0, 0.03, 0.021)
      for (const s of [-1, 1]) blade(0.117, lip, s * 0.008, s * spread, 0.011, 0.009)
    } else if (style === 'classic') {
      blade(0.04, lip, 0, 0, 0.034, 0.023)
      box(spoke, black, 0.135, 0.151, 0, 0.131, 0.005, 0.023)
    } else
      blade(
        0.036,
        lip,
        0,
        style === 'star' ? 0.018 : 0,
        style === 'rally' ? 0.011 : 0.022,
        style === 'race' ? 0.011 : 0.015,
      )
  }
  // Rival wheels use one vertex-colour batch for all rotating parts.
  cyl(hub, hero ? dark : 0x202129, 0, 0.138, 0, 0.061, 0.071, 0.037, hero ? 32 : 12)
  cyl(hub, race ? 0xd89843 : hero ? alloys : 0xb5b7bd, 0, 0.163, 0, 0.027, 0.027, 0.019, race ? 6 : hero ? 20 : 10)
  if (hero && !race)
    for (let i = 0; i < 5; i++) {
      const t = i * Math.PI * 0.4
      cyl(hub, chrome, 0.044 * Math.cos(t), 0.159, 0.044 * Math.sin(t), 0.006, 0.006, 0.009, 6)
    }
  bake(rolling)
  // The upright turns with steering. The brake caliper stays fixed to it.
  const caliper = group(steering)
  const side = Math.sign(x), end = z < 0 ? 1 : -1
  const pad = (depth, width, offset, height, thickness) =>
    box(caliper, chassis.caliper, side * depth, 0, end * offset, width, height, thickness, hero ? 0.012 : 0)
  pad(0.069, 0.038, radius * 0.865, lip * 0.66, lip * 0.27)
  if (hero) {
    pad(0.006, 0.032, radius * 0.865, lip * 0.64, lip * 0.27)
    pad(0.035, 0.076, radius + 0.012, lip * 0.48, 0.022)
    pad(0.088, 0.012, radius * 0.83, lip * 0.4, lip * 0.14)
    bake(caliper)
  }
  steering.userData.caliper = caliper
  steering.userData.spin = rolling
  return steering
}

// Position the seats relative to each roof and windscreen, in car coordinates.
// The showroom is empty. Opponent cars carry a helmeted driver.
function interior(body, model, hero) {
  const { chassis } = model
  const [dash, seat, shelf, ceiling] = {
    vector: [-0.54, 0.428, 0.97, 1.426],
    bison: [-0.273, 0.674, 0.874, 1.263],
    vela: [-0.716, 0.24, 0.743, 1.107],
    neunelf: [-0.557, 0.464, 0.832, 1.271],
    mustangGT: [-0.47, 0.53, 0.954, 1.311],
    maranello: [-0.705, 0.208, 0.775, 1.177],
    fastback: [-0.51, 0.392, 0.923, 1.317],
  }[chassis.body]
  const rise = ceiling - shelf
  const seatTop = ceiling - 0.064
  const cockpit = group(body)
  box(cockpit, black, 0, shelf - 0.026, dash, 1.29, 0.129, 0.277, hero ? 0.045 : 0)
  box(cockpit, black, 0, shelf - 0.021, (seat + dash) / 2, 1.35, 0.052, seat - dash + 0.27)
  torus(cockpit, trim, -0.34, shelf + 0.028, dash + 0.243, 0.158, 0.016, 24).rotation.x = -0.243
  box(cockpit, black, 0, ceiling - 0.049, dash + 0.192, 0.24, 0.071, 0.04, hero ? 0.014 : 0)
  for (const s of [-1, 1]) {
    if (s < 0 || !chassis.race) {
      const x = s * 0.34
      box(cockpit, black, x, shelf + 0.031, seat, 0.443, 0.361, 0.126, hero ? 0.055 : 0).rotation.x = 0.142
      box(cockpit, trim, x, seatTop - 0.087, seat + 0.033, 0.252, 0.175, 0.101, hero ? 0.039 : 0)
      for (const side of [-1, 1]) {
        box(
          cockpit,
          0x191b21,
          x + side * 0.189,
          shelf + 0.097,
          seat - 0.061,
          0.069,
          0.151,
          0.219,
          hero ? 0.034 : 0,
        ).rotation.z = side * -0.26
        box(
          cockpit,
          chassis.race ? 0xa82c1e : 0x303337,
          x + side * 0.089,
          shelf + 0.094,
          seat - 0.073,
          0.047,
          0.232,
          0.021,
        ).rotation.x = 0.125
      }
    }
    if (chassis.race) {
      rod(cockpit, 0x767a7f, V(s * 0.628, shelf, seat + 0.032), V(s * 0.507, ceiling - 0.051, seat), 0.026)
      rod(cockpit, 0x767a7f, V(s * 0.509, ceiling - 0.045, seat), V(-s * 0.562, shelf, seat + 0.376), 0.024)
      rod(
        cockpit,
        0x767a7f,
        V(s * 0.509, ceiling - 0.045, seat),
        V(s * 0.514, ceiling - 0.061, dash + 0.43),
        0.023,
      )
    }
  }
  if (chassis.race)
    rod(cockpit, 0x767a7f, V(-0.516, ceiling - 0.046, seat), V(0.516, ceiling - 0.046, seat), 0.026)
  if (!hero) {
    const y = shelf + rise * 0.54
    mesh(cockpit, new T.SphereGeometry(0.138, 12, 8), 0xd6d2c8, -0.34, y, seat - 0.25)
    mesh(cockpit, new T.SphereGeometry(1, 12, 8), 0x11151c, -0.34, y + 0.009, seat - 0.313).scale.set(
      0.139,
      0.061,
      0.099,
    )
  }
  return cockpit
}

// Keep the exterior surfaces visible from the seat and mirrors. The vertex
// buffers and materials stay shared with the showroom, including custom paint.
function decks(body, chassis) {
  const decks = group()
  for (const { geometry, material } of body.children) {
    if (material.transparent) continue
    const p = geometry.attributes.position
    const indices = geometry.index.array,
      kept = []
    const visible = (i) => {
      const z = p.getZ(i),
        y = p.getY(i)
      if (Math.abs(p.getX(i)) > 0.82 && y > 0.25 && y < 0.91) return true
      if (y < 0.475) return false
      if (z > 1.315) return true
      return z < -0.834 && y < (chassis.body === 'fastback' ? 1.065 : 0.95)
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2]
      if (visible(a) && visible(b) && visible(c)) kept.push(a, b, c)
    }
    if (!kept.length) continue
    const geo = new T.BufferGeometry()
    for (const [name, attribute] of Object.entries(geometry.attributes)) geo.setAttribute(name, attribute)
    geo.setIndex(kept)
    mesh(decks, geo, material).receiveShadow = true
  }
  return decks
}

// Reuse the car's geometry without its lights, shadows, or reflective paint.
// The ghost never enters the physics or proximity calculations.
export function ghostCar(scene) {
  const root = group(scene)
  const tint = new T.MeshLambertMaterial({
    color: 0x44cffa,
    emissive: 0x095574,
    transparent: true,
    depthWrite: false,
  })
  root.visible = false
  let source
  return {
    hide() {
      root.visible = false
    },
    update(vehicle, track, ghost, player) {
      root.visible = false
      if (!ghost) return
      const gap = Math.abs(ghost.s - (player.s - (player.lap - 1) * track.length))
      if (gap < 3 || gap > 180) return
      const car = vehicle.root
      if (source !== car) {
        root.clear()
        source = car
        car.updateWorldMatrix(true, true)
        const inverse = car.matrixWorld.clone().invert()
        car.traverse((part) => {
          if (!part.isMesh || part.material.transparent) return
          // A time-trial ghost keeps its original silhouette after a crash.
          let geometry = part.geometry
          if (part.parent === vehicle.body) {
            const rest = part.userData.rest ??= geometry.attributes.position.clone()
            geometry = new T.BufferGeometry()
              .setAttribute('position', rest)
              .setAttribute('normal', geometry.attributes.normal)
              .setIndex(geometry.index)
          }
          const copy = mesh(root, geometry, tint)
          copy.matrixAutoUpdate = false
          copy.matrix.multiplyMatrices(inverse, part.matrixWorld)
        })
      }
      track.pose(ghost, root)
      tint.opacity = 0.19 * clamp((gap - 3) / 5, 0, 1) * clamp((180 - gap) / 25, 0, 1)
      root.visible = true
    },
  }
}

export function vehicle(scene, id, hero = false) {
  const root = group(scene),
    body = group(root)
  const model = fleet[id],
    color = model.color
  const { chassis } = model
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
    grille = new T.MeshLambertMaterial({ map, side: T.DoubleSide })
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
  const kit = { paint, glass, grille, alloys, head, tail, carbon: hero ? materials().carbon : dark }
  if (chassis.body === 'fastback') fastback(body, skin, kit)
  else {
    const build = { vector, bison, vela, neunelf, mustangGT, maranello }[chassis.body]
    build(coachwork(body, model, kit, hero))
  }
  if (!chassis.race && chassis.body !== 'vela') {
    const tag = texture(256, 64, (c) => {
      c.fillStyle = '#0c1012'
      c.fillRect(0, 0, 256, 64)
      c.font = 'italic 900 39px sans-serif'
      c.fillStyle = '#e3e3da'
      c.textAlign = 'center'
      c.fillText(model.name.toUpperCase(), 128, 46, 242)
    })
    const z = chassis.tail[2] - 0.032
    box(body, trim, 0, 0.451, z, 0.495, 0.123, 0.039, 0.009)
    plane(body, picture(tag), 0, 0.451, z + 0.022, 0.48, 0.118)
  }
  interior(body, model, hero)
  bake(body)
  const damage = bodyDamage(body, chassis, paint, glass, hero)
  const wheels = []
  for (const s of [-1, 1])
    for (const [i, z] of chassis.axles.entries()) {
      const x = s * chassis.hubs[i]
      wheels.push(tire(root, x, z, hero, chassis))
      if (hero) plane(root, contact, x, 0.02, z, 0.853, 1.251).rotation.x = -Math.PI / 2
    }
  const casters = []
  root.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return
    if (hero) casters.push(o)
    o.castShadow = hero
    o.receiveShadow = true
  })
  let exterior
  const shade = plane(root, contact, 0, 0.027, 0, chassis.halfWidth * 3.67, chassis.halfLength * 3.245)
  shade.rotation.x = -Math.PI / 2
  const flare = picture(aura, { depthWrite: false, transparent: true, blending: T.AdditiveBlending })
  const glowRoad = flare.clone()
  const lights = group(root)
  for (const s of [-1, 1]) {
    plane(lights, flare, s * chassis.tail[0], chassis.tail[1], chassis.tail[2], 0.84, 0.32)
    plane(lights, glowRoad, s * 0.644, 0.032, 2.9, 0.7, 3.4).rotation.x = -Math.PI / 2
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
    plane(lights, beam, s * 0.82, 0.046, -6.9, 4.23, 13.3).rotation.x = -Math.PI * 0.5
    const [x, y, z] = chassis.lamps
    plane(lights, beam, s * x, y, z, 0.726, 0.417).rotation.y = Math.PI
  }
  bake(lights)
  const paintLights = (braking, wet, night = false) => {
    head.color.setHex(night ? 0xe5faff : 0xbfcbd9)
    beam.opacity = night ? 0.8 : wet * 0.14
    tail.color.setHex(braking ? 0xff7350 : 0xff3220)
    flare.opacity = braking ? 0.86 : 0.33
    glowRoad.opacity = wet * (braking ? 0.85 : 0.43)
    beam.visible = beam.opacity > 0.001
    glowRoad.visible = glowRoad.opacity > 0.001
  }
  paintLights(false, 0)
  let fitted = hero && tireFinish('Road')
  return {
    root,
    body,
    damage,
    paintLights,
    setMoving(active) {
      // The sun map is cached for several metres. Only parked cars can
      // cast into it without leaving a shadow behind on the road.
      for (const part of casters) part.castShadow = !active
    },
    fitTires({ name }) {
      if (!hero) return
      const next = tireFinish(name)
      if (next === fitted) return
      for (const wheel of wheels) {
        for (const part of wheel.userData.spin.children) {
          if (part.material === fitted.tread) part.material = next.tread
          else if (part.material === fitted.wall) part.material = next.wall
        }
      }
      fitted = next
    },
    chassis,
    color: paint.color,
    exterior: () => (exterior ??= decks(body, chassis)),
    park() {
      // The full-size car can come from a paused skid or jump. Let the
      // suspension settle in the garage without repairing its bodywork.
      shade.visible = true
      body.rotation.set(0, 0, 0)
      body.position.y = 0
      for (const w of wheels) {
        w.position.y = chassis.radius
        w.rotation.y = 0
      }
    },
    update(c, dt, weather, track) {
      track.pose(c, root)
      shade.visible = !c.airborne
      body.rotation.x = c.ride.pitch.x
      body.rotation.z = c.ride.roll.x
      body.position.y = c.ride.heave.x
      damage.update(c.dents)
      for (const w of wheels) {
        w.position.y = chassis.radius + c.ride.wheelOffset(w.position.x, w.position.z, c)
        w.rotation.order = 'YXZ'
        const front = w.position.z < 0
        const spin = front ? c.frontSpin : c.rearSpin
        const tread = (c.speed + (c.reverse ? -12 : 12) * spin) * (front ? 1 : 1 - c.hand)
        w.userData.spin.rotation.x -= (tread * dt) / chassis.radius
        if (front) w.rotation.y = -c.steerAngle
      }
      paintLights(c.brake > 0.1 || c.hand > 0.2, weather.wet, weather.night)
    },
  }
}
