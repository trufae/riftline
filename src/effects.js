import * as T from 'three'
import { clamp, random, mod } from './track.js'
import { texture, picture, plane, photo } from './mesh.js'

// Pool the spray, tyre smoke and contact sparks. Particles stay in world space.
export function effects(scene, eye) {
  const count = 436,
    position = new Float32Array(count * 3),
    colors = new Float32Array(count * 3)
  const velocity = new Float32Array(count * 3),
    life = new Float32Array(count)
  const size = new Float32Array(count),
    rng = random(115)
  const geometry = new T.BufferGeometry()
  const attr = (name, array, n) => geometry.setAttribute(name, new T.BufferAttribute(array, n))
  attr('position', position, 3)
  attr('color', colors, 3)
  attr('radius', size, 1)
  attr('life', life, 1)
  const particles = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      vertexShader: `attribute float radius,life;
    varying vec4 tint;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(650.*radius/max(.15,-view.z),1.,96.);
      tint=vec4(color,life*(radius>.08?.23:1.));
    }`,
      fragmentShader: `varying vec4 tint;
    void main(){
      float a=length(gl_PointCoord-.5)*2.;
      gl_FragColor=tint*(1.-smoothstep(.15,1.,a));
      #include <colorspace_fragment>
    }`,
    }),
  )
  particles.frustumCulled = false
  scene.add(particles)
  let next = 0
  const hits = new Array(6).fill(0)
  function emit(car, side, impact, track) {
    const i = next,
      k = 3 * i
    next = (next + 1) % count
    const a = car.h,
      dx = side * (impact ? 0.99 : 0.81),
      back = impact ? -1.49 : 1.91
    const pos = track.surface(car.s, car.road.offset, car.elevation)
    position[k] = pos.x + Math.cos(a) * dx - Math.sin(a) * back
    position[k + 1] = pos.y + (impact ? 0.45 : 0.1)
    position[k + 2] = pos.z + Math.sin(a) * dx + Math.cos(a) * back
    velocity[k] = car.vx * 0.12 + (rng() - 0.5) * (impact ? 11 : 3)
    velocity[k + 1] = rng() * (impact ? 6 : 1.9)
    velocity[k + 2] = car.vz * 0.12 + (rng() - 0.5) * (impact ? 11 : 3)
    colors[k] = impact ? 1 : 0.7
    colors[k + 1] = impact ? 0.32 + rng() * 0.5 : 0.77
    colors[k + 2] = impact ? 0.047 : 0.86
    size[i] = impact ? 0.027 + rng() * 0.038 : 0.17 + rng() * 0.36
    life[i] = 1
  }
  const lines = texture(1024, 512, (c, w, h) => {
    for (let i = 0; i < 19; i++) {
      let x = 881,
        y = 280
      const dir = (i * 6.28) / 19
      for (let j = 0; j < 21; j++) {
        c.beginPath()
        c.moveTo(x, y)
        const a = dir + rng() * 0.68 - 0.34,
          len = 3 + rng() * 12
        x += Math.cos(a) * len
        y += Math.sin(a) * len
        c.lineTo(x, y)
        c.lineWidth = 1.3 - j * 0.04
        c.strokeStyle = '#e3f3ffb2'
        c.stroke()
        if (rng() < 0.24) {
          c.lineTo(x + Math.sin(a) * 21, y - Math.cos(a) * 21)
          c.stroke()
        }
      }
    }
  })
  const cracks = plane(
    eye,
    picture(lines, { transparent: true, depthWrite: false }),
    0.35,
    0.052,
    -0.759,
    1.8,
    0.622,
  )
  cracks.rotation.x = 0.68
  cracks.visible = false
  return (dt, race, wet, show = true) => {
    particles.visible = show
    if (!show) {
      life.fill(0)
      hits.fill(0)
      return
    }
    const driver = race.player
    cracks.visible = driver.damage > 0.16
    cracks.material.opacity = clamp((driver.damage - 0.16) * 1.62, 0, 0.96)
    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) continue
      const k = i * 3,
        spark = size[i] < 0.08
      life[i] = Math.max(0, life[i] - dt * (spark ? 2.36 : 1.64))
      for (let j = k; j < k + 3; j++) position[j] += velocity[j] * dt
      velocity[k + 1] -= (spark ? 13 : 1.42) * dt
      if (!spark) size[i] += dt * 0.74
    }
    for (const c of race.cars) {
      if ((c.x - driver.x) ** 2 + (c.z - driver.z) ** 2 > 110 ** 2) continue
      if (c.hit > hits[c.id] + 0.035) for (let k = 0; k < 34; k++) emit(c, c.impactSide, true, race.track)
      hits[c.id] = c.hit
      const spray = clamp(Math.abs(c.speed) / 28, 0, 1) * wet
      const amount = c.airborne ? 0 : (spray * 89 + c.skid * 68 + c.landing * 185) * dt
      for (let j = 0; j < Math.floor(amount + rng()); j++) emit(c, rng() > 0.5 ? 1 : -1, false, race.track)
    }
    for (const a of Object.values(geometry.attributes)) a.needsUpdate = true
  }
}

// Headlamp pools and reflected roadside lights on wet asphalt.
export function illuminate(road, track) {
  const car = { value: new T.Vector4() },
    power = { value: 0 },
    wetness = { value: 0 },
    frost = { value: 0 },
    salt = { value: photo('asphalt_snow_diff') },
    powder = { value: photo('snow_02_diff') }
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { driver: car, power, wetness, frost, salt, powder })
    shader.vertexShader =
      'varying vec3 surface; varying float along;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n surface=position; along=uv.y*5.5;',
      )
    shader.fragmentShader =
      'varying vec3 surface; varying float along; uniform vec4 driver; uniform float power,wetness,frost;uniform sampler2D salt,powder;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        float shoulder=smoothstep(.15,1.12,abs(vMapUv.x));
        float rut=abs(mod(vMapUv.x*5.5+2.,4.)-2.);
        float packedTread=1.-smoothstep(.07,.38,abs(rut-.86));
        vec3 snowy=mix(texture2D(salt,vMapUv*1.5).rgb,texture2D(powder,vMapUv).rgb,clamp(.24+shoulder-packedTread*.53,0.,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,snowy,frost*(1.-packedTread*.56));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec2 d=surface.xz-driver.xy;
        float z=along-driver.z;
        float x=abs(vMapUv.x*5.5-driver.w);
        float beam=(1.-smoothstep(.25,1.0,abs(x-.76)/max(.2,1.1+z*.178)))*smoothstep(1.7,5.,z)*(1.-smoothstep(9.,42.,z));
        float lamp=abs(mod(along+14.,28.)-14.);
        float scatter=.27+.75*texture2D(roughnessMap,vRoughnessMapUv).g;
        float streak=pow(1.-smoothstep(0.,2.6,abs(abs(vMapUv.x*5.5)-5.)),2.)*(1.-smoothstep(0.,12.,lamp));
        outgoingLight+=vec3(.39,.424,.45)*beam*power*scatter+vec3(.28,.29,.26)*streak*wetness*scatter;
        #include <opaque_fragment>`,
        )
  }
  return (c, rain, wet, level, night, snow) => {
    car.value.set(c.x, c.z, mod(c.s ?? 34, track.length), c.road?.offset ?? -1.47)
    frost.value = snow
    power.value = level * (night ? 0.37 : 0.16) * (1 + rain * 0.34)
    wetness.value = wet * (night ? 1 : 0.32)
  }
}

export function rush(eye) {
  const n = 96,
    points = new Float32Array(6 * n),
    rng = random(847)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(points, 3))
  const lines = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color: 0x79faff,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  eye.add(lines)
  lines.frustumCulled = false
  const lanes = Array.from({ length: n }, () => [rng() * 6.28, rng() * 21, rng() * 4 + 2])
  return (time, c, enabled) => {
    const strength = clamp(c.boost * 2 + Math.max(0, c.speed - 52) * 0.015, 0, 1)
    lines.visible = enabled && strength > 0.03
    if (!lines.visible) return
    lines.material.opacity = strength * 0.51
    for (let i = 0; i < n; i++) {
      const [a, start, r] = lanes[i],
        k = 6 * i
      points[k] = points[k + 3] = r * Math.cos(a)
      points[k + 1] = points[k + 4] = r * 0.55 * Math.sin(a)
      points[k + 2] = -mod(start - time * 56, 21) - 1.9
      points[k + 5] = points[k + 2] - 1.7 * strength
    }
    geo.attributes.position.needsUpdate = true
  }
}
