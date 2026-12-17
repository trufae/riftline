import * as T from 'three'
import { box, cyl, geometry, glow, group, mesh, plane, rod, V } from './mesh.js'
import { random, shoulder } from './track.js'

// The harbor circuit is flat. Keep the water below the quay, and let the sky
// reflection break up into small ripples and long streaks of light.
export function harbor(root, sky) {
  const clock = { value: 0 }
  const { sky: panorama, tint, night, cover } = sky.material.uniforms
  const water = new T.ShaderMaterial({
    uniforms: { tide: clock, panorama, tint, night, cover },
    vertexShader: `varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: `uniform float tide,night,cover;
      uniform vec3 tint;
      uniform sampler2D panorama;
      varying vec3 wp;
      void main(){
        vec3 eye=wp-cameraPosition;
        vec2 wave=sin(wp.xz*vec2(.73,1.3)+tide+sin(wp.zx*.58-tide));
        wave+=.43*sin(wp.zx*vec2(4.1,7.3)-tide*1.52+wave);
        vec3 ref=reflect(normalize(eye),normalize(vec3(wave.x*.09,1.,wave.y*.09)));
        vec2 uv=vec2(atan(ref.z,ref.x)/6.2831853+.5,asin(abs(ref.y))/3.14159265+.5);
        vec3 water=texture2D(panorama,uv).rgb*tint*vec3(.24,.43,.58);
        float light=pow(abs(sin(.23*wp.z+.87*wave.x)),14.);
        water+=mix(vec3(.018,.19,.28),vec3(.39,.073,.02),step(0.,sin(.3*wp.z)))*light*(.4+.3*wave.y);
        vec3 haze=mix(vec3(.38,.57,.72),vec3(.011,.022,.054),night);
        gl_FragColor=vec4(mix(water,haze,smoothstep(12.,450.-300.*cover,length(eye))),1.);
        #include <colorspace_fragment>
      }`,
  })
  plane(root, water, 150, -0.61, 0, 1640, 1640).rotation.x = -Math.PI / 2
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

function chalet(g, winter) {
  const timber = 0x633f2e
  box(g, timber, 0, 1.45, 0, 7.8, 4.5, 5.6)
  for (const side of [-1, 1]) {
    box(g, 0x482d25, side * 3.74, 1.81, 2.83, 0.28, 3.8, 0.31)
    box(g, glow(0xffbd66), side * 2.1, 1.9, 2.82, 1.57, 1.39, 0.09)
    box(g, timber, side * 2.1, 1.9, 2.9, 1.62, 0.082, 0.1)
    box(g, timber, side * 2.1, 1.9, 2.9, 0.085, 1.42, 0.1)
    box(g, 0x482d25, side * 2.1, 1.13, 2.92, 1.87, 0.17, 0.37)
    const roof = box(g, winter ? 0xd9e8f4 : 0x823e2b, 0, 4.08, side * 1.77, 9.1, 0.45, 4.05)
    roof.rotation.x = side * 0.49
  }
  box(g, 0x392c28, 0, 1.2, 2.86, 1.49, 2.64, 0.18)
  box(g, 0x635754, -2.4, 5.2, -0.9, 0.73, 2.35, 0.71)
  box(g, 0x363539, -2.4, 6.37, -0.9, 0.92, 0.26, 0.9)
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

const stone = new T.DodecahedronGeometry(1)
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
    update(time, snow) {
      breeze.value = time * 1.85
      frost.value = snow
    },
  }
}

export function details(track, start, end, side, anchor) {
  const w = track.width
  const rng = random(track.seed * 471 + start + side)
  const near = (s) => !shoulder(track, s, side) && track.at(s).curve * side < 0.027
  if (track.id === 0 || track.id === 4) {
    for (let s = start + 2; s < end; s += 4 + rng() * 5) {
      if (!near(s)) continue
      const g = anchor(s, w + 1.7 + rng() * 2.9, -0.25)
      for (let j = 0; j < 3; j++) {
        const rock = mesh(g, stone, [0x625e51, 0x777769, 0x516044][j], rng() - 0.5, 0, j * 0.69)
        rock.scale.set(0.52 + rng() * 0.73, 0.3 + rng() ** 2 * 1.42, 0.9 + rng() * 0.8)
        rock.rotation.y = rng() * 4
      }
    }
    const s = start + (side > 0 ? 93 : 18)
    if (s < end && start % 336 === 0 && near(s)) {
      const g = anchor(s, w + 6.6, -0.2)
      g.rotateY((-side * Math.PI) / 2)
      chalet(g, track.id === 4)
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
