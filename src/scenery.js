import * as T from 'three'
import { box, cyl, geometry, glow, group, mesh, photo, plane, rod, V } from './mesh.js'
import { random, shoulder } from './track.js'
import { chaletRoof } from './architecture.js'
import { casement } from './chalet.js'

// A tile of random slopes. Filtering the tile also smooths distant wavelets
// in the mirrors, where subpixel highlights would otherwise shimmer.
function ripples() {
  const rng = random(1741)
  const data = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < data.length; i++) data[i] = rng() * 256
  const map = new T.DataTexture(data, 128, 128)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// The harbor circuit is flat. Keep the water below the quay, and let the sky
// reflection break up into small ripples and long streaks of light.
export function harbor(root, sky) {
  const clock = { value: 0 }
  const slopes = ripples()
  const { sky: panorama, tint, night, cover, sunDir, sunlight, skyTurn } = sky.material.uniforms
  const water = new T.ShaderMaterial({
    uniforms: { tide: clock, slopes: { value: slopes }, panorama, tint, night, cover, sunDir, sunlight, skyTurn },
    vertexShader: `varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: `uniform float tide,night,cover,sunlight,skyTurn;
      uniform vec3 tint,sunDir;
      uniform sampler2D panorama,slopes;
      varying vec3 wp;
      void main(){
        vec3 eye=wp-cameraPosition;
        // Swell bends the shorter, crossing waves. Each layer drifts at its
        // own speed, with calmer patches between groups of wind ripples.
        vec2 p=mat2(.8,.6,-.6,.8)*wp.xz;
        vec4 swell=texture2D(slopes,p*.00081+tide*vec2(-.0011,.00037))-.5;
        vec2 drift=p+2.6*swell.xy;
        vec2 chop=texture2D(slopes,drift*vec2(.008,.0031)-tide*vec2(.005,.0008)).xy-.5;
        vec2 crossSea=mat2(.28,-.96,.96,.28)*drift;
        vec2 ripple=texture2D(slopes,crossSea*vec2(.017,.039)+tide*vec2(.002,-.012)).zw-.5;
        vec2 wave=.15*swell.xy+(.21+.11*swell.z+.09*cover)*(chop+.57*ripple);
        vec3 ref=reflect(normalize(eye),normalize(vec3(wave.x,1.,wave.y)));
        vec2 uv=vec2(atan(ref.z,ref.x)/6.2831853+.5,asin(abs(ref.y))/3.14159265+.5);
        uv.x+=skyTurn;
        vec3 water=min(texture2D(panorama,uv).rgb,vec3(.76))*tint*vec3(.24,.43,.58);
        float glint=pow(max(0.,dot(ref,sunDir)),140.);
        water+=vec3(1.,.8,.56)*glint*sunlight*(1.-cover)*(1.-.88*night);
        vec2 quay=texture2D(slopes,wp.xz*vec2(.0006,.0027)+wave*.037).zw;
        vec3 lamp=mix(vec3(.018,.19,.28),vec3(.39,.073,.02),smoothstep(.38,.66,quay.x));
        water+=lamp*smoothstep(.57,.94,quay.y)*(.08+.52*night);
        vec3 haze=mix(vec3(.38,.57,.72),vec3(.011,.022,.054),night);
        gl_FragColor=vec4(mix(water,haze,smoothstep(12.,450.-300.*cover,length(eye))),1.);
        #include <colorspace_fragment>
      }`,
  })
  water.addEventListener('dispose', () => slopes.dispose())
  const sea = plane(root, water, 150, -0.61, 0, 1640, 1640)
  sea.rotation.x = -Math.PI / 2
  sea.renderOrder = 80
  return (time) => (clock.value = time * 0.82)
}

// The following props are folded into the existing 112 m scenery batches.
function crane(g) {
  const paint = 0xc85927,
    steel = 0x354153
  box(g, steel, 0, -0.6, 0, 12, 1.4, 13)
  for (const x of [-4, 4]) {
    for (const z of [-4, 4]) rod(g, paint, V(x, 0, z), V(x * 0.65, 14, z * 0.67), 0.43)
    box(g, steel, x, 1.2, 0, 1.4, 2.4, 10)
    rod(g, paint, V(x * 0.65, 14, -2.7), V(2, 25, 0), 0.24)
    rod(g, steel, V(2, 25, 0), V(x * 3 - 3, 14, 0), 0.07)
  }
  box(g, paint, -3, 14, 0, 27, 1.1, 5.9)
  box(g, steel, 6, 16, 0, 5.4, 3.2, 4.7)
  box(g, glow(0xffc478), 6, 16, 2.4, 4.7, 1, 0.2)
  box(g, glow(0xff3030), 2, 25, 0, 0.47, 0.46, 0.47)
  for (const x of [-12, -9]) cyl(g, steel, x, 11, 0, 0.06, 0.06, 6, 5)
  box(g, 0x208893, -10.5, 6.7, 0, 6, 2.6, 2.5)
  for (let x = -13; x <= -8; x += 0.5) box(g, 0x13646e, x, 6.7, 1.27, 0.09, 2.5, 0.11)
}

function festa(g, width) {
  const colors = [0xe84a28, 0xf3cb56, 0xfff1cc, 0x329782]
  const h = (x) => 6.6 + 1.2 * (x / width) ** 2
  for (const side of [-1, 1]) cyl(g, 0x58473b, side * width, 3.8, 0, 0.07, 0.13, 8.6, 6)
  for (let i = 0; i < 16; i++) {
    const x = width * (i / 8 - 1),
      x2 = x + width / 8
    rod(g, 0x433830, V(x, h(x), 0), V(x2, h(x2), 0), 0.019, 4)
    if (i % 3 === 0) cyl(g, glow(0xffdc92), x, h(x) - 0.12, 0, 0.064, 0.11, 0.22, 6)
    const flag = cyl(g, colors[i % 4], (x + x2) / 2, h((x + x2) / 2) - 0.37, 0, 0.38, 0.01, 0.73, 4)
    flag.scale.z = 0.12
    flag.rotation.x = Math.sin(i * 1.87) * 0.42
  }
}

export function roughWood() {
  return new T.MeshLambertMaterial({
    map: photo('rough_wood_diff'),
    normalMap: photo('rough_wood_nor_gl', false),
    normalScale: new T.Vector2(.72,.72),
    color: new T.Color(1.33,.89,.58),
  })
}

// V follows the timber's long axis. Vary the cut along each section,
// keeping colour and relief locked to the same grain.
export function grain(part, across, along, offset, horizontal = false) {
  if (part.geometry instanceof T.BoxGeometry) part.geometry = part.geometry.clone()
  const uv = part.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    uv.setXY(i, (horizontal ? v : u) * across + offset, (horizontal ? u : v) * along + offset * .43)
  }
  return part
}

function chalet(g, winter, tall, { roof, rooms, wood }, seed) {
  const timber = winter ? 0x9d3326 : 0x68412a
  const trim = winter ? 0xfff6df : 0x442f29
  const eave = tall ? 5.95 : 3.65
  const pick = random(seed)
  const lastRoom = new Map()
  function windowAt(wall, x, y, shutter = 0) {
    if (rooms) {
      let room = Math.floor(pick() * 4)
      if (lastRoom.get(wall) === room) room = (room + 1 + Math.floor(pick() * 3)) % 4
      lastRoom.set(wall, room)
      return casement(wall, rooms, x, y, room, shutter)
    }
    box(wall, trim, x, y, 0.08, 1.84, 1.68, 0.16)
    box(wall, glow(0xffcf78), x, y, 0.17, 1.53, 1.4, 0.08)
    box(wall, trim, x, y, 0.23, 1.58, 0.085, 0.09)
    box(wall, trim, x, y, 0.23, 0.085, 1.4, 0.09)
    box(wall, trim, x, y - 0.8, 0.24, 2, 0.16, 0.37)
  }
  const siding = box(g, wood || timber, 0, eave / 2 - 0.4, 0, 7.8, eave + 0.8, 5.6)
  if (wood) grain(siding, eave*1.14, 3.2, pick(), true)
  // Siding, stone base and recessed loft under the overhanging pitched roof.
  box(g, winter ? 0xb7af9c : 0xede2bc, 0, 0.47, 0, 7.92, 1.8, 5.73)
  for (let i = -10; i <= 10; i++) {
    if (winter) box(g, 0x72241a, i * 0.37, eave / 2, 0, 0.043, eave, 5.69)
    else box(g, 0x492c1b, 0, 1.42 + (i + 10) * (eave - 1.42) / 20, 0, 7.87, 0.026, 5.67)
  }
  if (!winter) chaletRoof(g, roof, eave, trim)
  const front = group(g, 0, 0, 2.8)
  const rear = group(g, 0, 0, -2.8)
  rear.rotation.y = Math.PI
  for (const s of [-1, 1]) {
    const end = group(g, 0, eave, s * 2.8)
    end.rotation.y = s === 1 ? 0 : Math.PI
    mesh(end, geometry([-3.9,0,0, 3.9,0,0, 0,2.4,0], [0,0,1,0,0.5,1], [0,1,2]), timber)
    if (rooms) casement(end, rooms, 0, 0.69, Math.floor(pick() * 4), 0, true)
    else {
      box(end, trim, 0, 0.69, 0.04, 1.22, 1.1, 0.12)
      box(end, 0x343338, 0, 0.69, 0.115, 0.98, 0.87, 0.04)
    }
    const side = group(g, s * 3.9, 0, 0)
    side.rotation.y = s * Math.PI / 2
    if (winter) {
      const roof = box(g, 0xe9f3ff, s * 2.24, eave + 1.08, 0, 5.48, 0.34, 7.3)
      roof.rotation.z = -s * 0.55
      box(g, trim, s * 2.24, eave + 1.02, 3.65, 5.48, 0.24, 0.21).rotation.z = roof.rotation.z
    } else {
      const joint = V(2.44, eave - 0.87, 0.17)
      rod(side, 0x514b45, V(2.44, eave - 0.37, 0.73), joint, 0.069, 7)
      rod(side, 0x514b45, joint, V(2.44, 0.12, 0.17), 0.069, 7)
    }
    box(g, trim, s * 3.82, eave / 2, 0, 0.25, eave + 0.22, 5.89)
    for (const y of tall ? [1.84, 4.52] : [1.84]) {
      windowAt(front, s * 2.22, y, s)
      if (!winter) {
        windowAt(rear, s * 2.22, y, s)
        for (const x of [-1.18, 1.18]) windowAt(side, x, y)
      }
    }
  }
  if (tall) {
    box(g, trim, 0, 3.1, 3.36, 8.3, 0.18, 1.29)
    box(g, timber, 0, 4.1, 3.91, 8.3, 0.15, 0.17)
    for (let j = -11; j <= 11; j++) box(g, timber, j * 0.36, 3.6, 3.91, 0.16, 1, 0.13)
  }
  box(g, trim, 0, 1.2, 2.95, 1.63, 2.75, 0.18)
  box(g, 0x392c28, 0, 1.2, 3.06, 1.35, 2.5, 0.12)
  if (rooms) {
    for (let j = -3; j <= 3; j++)
      box(g, j % 2 ? 0x885230 : 0x794729, j * 0.183, 1.21, 3.129, 0.175, 2.31, 0.045)
    box(g, 0xc49953, 0.48, 1.24, 3.195, 0.18, 0.049, 0.065)
    box(g, 0x726557, 0, 0.08, 3.37, 1.86, 0.28, 0.7)
  }
  box(g, 0x635754, -2.4, eave + 1.18, -0.9, 0.73, 2.95, 0.71)
  box(g, 0x363539, -2.4, eave + 2.69, -0.9, 0.92, 0.26, 0.9)
}

function fence(track, start, end, side, anchor, wood) {
  let prev
  for (let s = start; s <= end; s += 4) {
    // Follow the outer edge of the run-off, clear of breakable trees.
    const inset = track.width + shoulder(track, s, side) + 1.8
    const g = anchor(s, inset)
    const h = 1.1 + 0.07 * Math.cos(s * 0.43)
    const post = box(g, wood, 0, h / 2 - 0.16, 0, 0.17, h + 0.39, 0.19)
    grain(post, .26, (h+.39)*.84, (s*.19)%1)
    if (prev) {
      for (const y of [0.44, 0.92]) {
        const rail = rod(g.parent, wood, prev.position.clone().add(V(0,y,0)), g.position.clone().add(V(0,y,0)), 0.086, 8)
        grain(rail, 1, rail.geometry.parameters.height*.61, (s*.27+y)%1)
        cyl(g, 0x463d34, -side*.092, y, 0, .027, .027, .023, 6).rotation.z = Math.PI/2
      }
    }
    prev = g
  }
}

function beacon(g, hue) {
  box(g, 0x15122e, 0, 2.5, 0, 0.32, 6, 0.56)
  box(g, glow(hue), 0, 2.5, 0.29, 0.081, 5.6, 0.06)
  const head = group(g, 0, 5.7)
  head.rotation.z = (-3 * Math.PI) / 4
  box(head, 0x272043, 0, 0, 0, 2.8, 2.8, 0.41)
  for (const side of [-1, 1]) {
    box(head, glow(hue), side * 1.4, 0, 0, 0.1, 2.9, 0.45)
    box(head, glow(hue), 0, side * 1.4, 0, 2.9, 0.1, 0.45)
    for (const d of [0, 0.56]) {
      box(head, glow(0xe0fbff), 0.44 + d - 0.55, d - 0.55, side * 0.22, 1.08, 0.17, 0.08)
      box(head, glow(0xe0fbff), d - 0.55, 0.44 + d - 0.55, side * 0.22, 0.17, 1.08, 0.08)
    }
  }
}

// Build asymmetric crowns and chipped shoulders above a buried skirt. Radial
// UVs keep the stone grain continuous across the crown and down the sides.
function outcrop(seed) {
  const rng = random(seed)
  const n = 11,
    lean = rng() * 0.62 - 0.31,
    tilt = rng() * 0.42 - 0.21
  const u = rng(), v = rng(), tint = 0.69 + rng() * 0.36
  const pos = [lean, 1, 0], uv = [u, v], colors = [tint, tint, tint], indices = []
  const edge = Array.from({ length: n }, () => 0.79 + rng() * 0.36)
  const profile = [[0.38, 0.93], [0.72, 0.72], [0.94, 0.39], [1, 0.03], [0.83, -0.58]]
  for (const [ring, [radius, height]] of profile.entries()) {
    const first = pos.length / 3
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.32) * Math.PI * 2) / n
      const x = Math.cos(a), z = Math.sin(a)
      const r = radius * edge[i] * (0.92 + rng() * 0.16)
      const y = height + tilt * r * x + 0.18 * (rng() - 0.5)
      pos.push(r * x + lean * height, y, r * z)
      uv.push(u + x * (ring + 1) * 0.132, v + z * (ring + 1) * 0.132)
      const shade = tint * (0.56 + 0.38 * y + 0.14 * rng())
      colors.push(shade, shade * (1.1 - 0.1 * y), shade * 0.93)
      const j = first + i, k = first + ((i + 1) % n)
      if (!ring) indices.push(0, k, j)
      else indices.push(j - n, k - n, j, j, k - n, k)
    }
  }
  return geometry(pos, uv, indices, colors)
}
const stones = Array.from({ length: 12 }, (_, i) => outcrop(31415 + i * 911))
export function boulder(parent, material, rng) {
  return mesh(parent, stones[Math.floor(rng() * stones.length)], material)
}
const sweet = new T.SphereGeometry(1, 10, 7)
// A single patch per verge. Dark roots and lighter tips give each clump
// depth without separate meshes or alpha-tested foliage textures.
export function meadow() {
  const breeze = { value: 0 },
    frost = { value: 0 }
  const grass = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  grass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { breeze, frost })
    shader.vertexShader =
      'uniform float breeze,frost;\n' +
      shader.vertexShader
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
        vColor=mix(vColor,vec3(.68,.77,.88),frost*uv.y);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        transformed.x+=.066*uv.y*sin(position.x*.54+position.z*.72+breeze);`,
        )
  }
  return {
    plant(part, track, start, end) {
      const rng = random(track.seed + start)
      const pos = [],
        uv = [],
        index = [],
        colors = []
      for (const sign of [-1, 1]) {
        for (let s = start; s < end; s += 1.18) {
          const x = sign * (track.width + shoulder(track, s, sign) + 0.71 + rng() * 4.1)
          const p = track.surface(s, x, -0.22)
          const h = 0.37 + rng() * 0.66
          const tint = rng() * 0.65
          for (let j = 0; j < 11; j++) {
            const a = rng() * 6.28,
              u = Math.cos(a),
              v = Math.sin(a)
            const w = 0.042 + rng() * 0.056,
              r = rng() * 0.69
            const X = p.x + r * u,
              Z = p.z + r * v
            const k = pos.length / 3
            pos.push(
              X - v * w,
              p.y,
              Z + u * w,
              X + v * w,
              p.y,
              Z - u * w,
              X + u * 0.34,
              p.y + h * (0.51 + rng() * 0.65),
              Z + v * 0.34,
            )
            colors.push(0.02, 0.036, 0.012, 0.04, 0.057, 0.019, 0.15 + 0.22 * tint, 0.26 + 0.12 * tint, 0.063)
            uv.push(0, 0, 1, 0, 0.5, 1)
            index.push(k, k + 1, k + 2)
          }
        }
      }
      if (index.length) mesh(part, geometry(pos, uv, index, colors), grass).receiveShadow = true
    },
    update(time, snow, reduced) {
      grass.visible = !reduced
      breeze.value = time * 1.85
      frost.value = snow
    },
  }
}

export function details(track, start, end, side, anchor, stone, materials) {
  const w = track.width
  const rng = random(track.seed * 471 + start + side)
  const near = (s) => !shoulder(track, s, side) && track.at(s).curve * side < 0.027
  if (track.id === 1 || track.id === 2) {
    // Warm lamps, bollards and lit handrails along the waterfront.
    const city = track.id === 1
    for (let s = start + 2; s < end; s += 4) {
      if (!near(s)) continue
      const g = anchor(s, w + (city ? 2.1 : 1.05), -0.12)
      if (city) {
        box(g, 0x443630, 0, 0.72, 0, 0.16, 1.56, 0.16)
        for (const y of [0.83, 1.34]) box(g, 0x9a7962, 0, y, 0, 0.088, 0.073, 4.12)
        box(g, glow(0xffac43), 0, 1.5, 0, 0.21, 0.14, 0.21)
      } else if ((s - start) % 16 === 2) {
        cyl(g, 0x443a34, 0, 1.97, 0, 0.052, 0.14, 4, 6)
        cyl(g, glow(0xffcb71), 0, 4.22, 0, 0.29, 0.17, 0.55, 4)
        cyl(g, 0x483a32, 0, 4.62, 0, 0.04, 0.45, 0.32, 4)
      }
    }
  }
  if (track.id === 0 || track.id === 4) {
    const house = start + (side > 0 ? 93 : 18)
    const winter = track.id === 4
    const hasHouse = house < end && (start % 224 === 0 || winter && side < 0) && near(house)
    for (let s = start + 2; s < end; s += 4 + rng() * 5) {
      if (!near(s) || (hasHouse && Math.abs(s - house) < 6)) continue
      const g = anchor(s, w + 1.7 + rng() * 2.9, -0.25)
      const count = 1 + Math.floor(rng() * 4)
      for (let j = 0; j < count; j++) {
        const rock = boulder(g, stone, rng)
        const size = j ? 0.35 + rng() * 0.65 : 0.85 + rng() * 0.66
        rock.position.set(rng() - 0.5, 0, j * 0.82 + rng() * 0.5)
        rock.scale.set(size, size * (0.47 + rng() * 0.78), size * (0.82 + rng() * 0.64))
        rock.rotation.y = rng() * Math.PI * 2
      }
    }
    if (!winter && (start % 336 === 0 || track.gravel.some(([a,b]) => a < end && b > start)))
      fence(track, start, end, side, anchor, materials.wood)
    if (winter) {
      for (let d = start + 7; d < end; d += 16) {
        if (!near(d)) continue
        const pole = anchor(d, w + 0.85)
        cyl(pole, 0xda341d, 0, 1.04, 0, 0.037, 0.055, 2.4, 6)
        cyl(pole, 0xfffce5, 0, 1.94, 0, 0.046, 0.05, 0.24, 6)
      }
    }
    if (hasHouse) {
      const g = anchor(house, w + 8.2, -0.23)
      g.rotateY(-side * 1.08)
      chalet(g, winter, (start % 448 === 0) === (side > 0), materials, track.seed + side * house)
    }
  } else if (track.id === 1 && side === 1 && start % 560 === 0 && end - start > 70) {
    crane(anchor(start + 24, w + 26))
  } else if (track.id === 2 && side === 1 && start % 224 === 0 && end - start > 12) {
    festa(anchor(start + 10, 0), w + 0.63)
  } else if (track.id === 3) {
    for (let s = start + 12; s < end; s += 32) {
      if (near(s)) beacon(anchor(s, w + 1.8), side === 1 ? 0xf737ba : 0x00ddef)
    }
  } else if (track.id === 5) {
    for (let s = start + 6; s < end; s += 13) {
      if (!near(s)) continue
      const g = anchor(s, w + 2.8, -0.3)
      for (let j = 0; j < 5; j++) {
        const color = [0xff5677, 0xffaa23, 0x7539bf, 0x4bdbe0, 0xffe6d9][j]
        const drop = mesh(g, sweet, color, side * rng() * 2, 0.5, j * 0.95)
        drop.scale.set(0.95, 0.91 + rng() * 1.28, 0.84)
        drop.rotation.z = rng() - 0.5
        mesh(
          g,
          sweet,
          0xfff4e1,
          drop.position.x - side * 0.56,
          0.57 + drop.scale.y * 0.72,
          j * 0.95,
        ).scale.set(0.18, 0.23, 0.18)
      }
    }
  }
}
