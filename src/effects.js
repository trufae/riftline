import * as T from 'three'
import { clamp, random, mod } from './track.js'
import { texture, picture, plane, photo } from './mesh.js'

// One pool shared by the grid. Expand a turbulent puff for smoke and mist,
// use small ballistic particles for gravel, sparks and water droplets.
export function effects(scene, eye) {
  const count = 1400,
    rng = random(115)
  const position = new Float32Array(count * 3),
    colors = new Float32Array(count * 3)
  const velocity = new Float32Array(count * 3),
    life = new Float32Array(count)
  const size = new Float32Array(count),
    kind = new Float32Array(count),
    spin = new Float32Array(count)
  const geometry = new T.BufferGeometry()
  for (const [name, data, n] of [
    ['position', position, 3],
    ['color', colors, 3],
    ['radius', size, 1],
    ['life', life, 1],
    ['style', kind, 1],
    ['spin', spin, 1],
  ]) {
    geometry.setAttribute(name, new T.BufferAttribute(data, n).setUsage(T.DynamicDrawUsage))
  }
  const atlas = texture(128, 128, (c) => {
    for (let i = 0; i < 320; i++) {
      const a = rng() * Math.PI * 2,
        d = Math.sqrt(rng()) * 49
      const x = 64 + Math.cos(a) * d,
        y = 64 + Math.sin(a) * d,
        r = 3 + rng() ** 2 * 17
      const grad = c.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, 'rgba(255,255,255,' + (0.18 + rng() * 0.52) + ')')
      grad.addColorStop(1, '#ffffff00')
      c.fillStyle = grad
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
  })
  const uniforms = { cloud: { value: atlas }, scale: { value: 700 } }
  const particles = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      vertexShader: `
    attribute float radius,life,style,spin;
    uniform float scale;
    varying vec4 tint;
    varying vec2 twist,up;
    varying float type;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      if(life<=0.||view.z>-.2){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      gl_PointSize=clamp(scale*projectionMatrix[1][1]*radius/(-view.z),1.,164.);
      float angle=spin+life*1.35;
      twist=vec2(cos(angle),sin(angle));
      up=vec2(viewMatrix[1].x,-viewMatrix[1].y);
      type=style;
      tint=vec4(color,life*smoothstep(.35,2.1,-view.z));
    }`,
      fragmentShader: `
    uniform sampler2D cloud;
    varying vec4 tint;
    varying vec2 twist,up;
    varying float type;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float r=length(p)*2.;
      if(r>=1.) discard;
      float alpha=1.-smoothstep(.15,1.,r);
      if(type<3.5){
        vec2 uv=mat2(twist.x,twist.y,-twist.y,twist.x)*p+.5;
        alpha*=texture2D(cloud,uv).a*(type<.5 ? .54*tint.a:type<1.5 ? .2:.31);
        // Feather the bottom of each puff before the billboard intersects
        // the road. Project world up into each eye to allow for head roll.
        if(type<.5) alpha*=smoothstep(-.18,.075,dot(p,up));
      }
      gl_FragColor=vec4(tint.rgb,tint.a*alpha);
      #include <colorspace_fragment>
    }`,
    }),
  )
  const viewport = new T.Vector4()
  particles.onBeforeRender = (renderer, scene, cam) => {
    uniforms.scale.value = (cam.viewport?.w ?? renderer.getCurrentViewport(viewport).w) * 0.5
  }
  particles.renderOrder = 3
  particles.frustumCulled = false
  scene.add(particles)
  let next = 0
  const hits = new Float32Array(6),
    cuts = new Float32Array(6),
    smoke = new Float32Array(12)
  const pose = new T.Object3D(),
    point = new T.Vector3(),
    vec = new T.Vector3()
  const tints = [
    0xc3cad1, 0xaccbe3, 0xba9569, 0xecf5ff, 0xffab3d, 0xc0eaff, 0xff742a, 0x4bdcff, 0xae8755,
  ].map((hex) => new T.Color(hex))
  function emit(car, side, type, night, axle = 1, age = 0, lateral = 0) {
    const i = next,
      k = 3 * i
    next = (next + 1) % count
    const impact = type === 4,
      jet = type === 6 || type === 7,
      powder = type < 4
    const { hubs, axles } = car.model.chassis
    const sx = side * (impact ? 0.96 : jet ? 0.7 : hubs[axle])
    const back = impact ? -1.42 : jet ? 2.36 : axles[axle]
    // Trace the wheel back through the last frame, including rotation in a slide.
    const across = lateral - car.yaw * back
    point
      .set(
        sx + (rng() - 0.5) * 0.136 - across * age,
        impact ? 0.43 : jet ? 0.266 : type === 0 ? 0.16 : 0.113,
        back + rng() * 0.17 + (car.speed - car.yaw * sx) * age,
      )
      .applyQuaternion(pose.quaternion)
      .add(pose.position)
      .toArray(position, k)
    const drift = impact ? 11 : jet ? 3 : type === 5 ? 5 : 2.6
    vec
      .set(
        (rng() - 0.5) * drift + side * 0.49 + (type === 0 ? across * 0.15 : 0),
        type === 0 ? 0.68 + rng() * 0.98 : rng() * (jet ? 0.67 : impact ? 6.7 : powder ? 1.7 : 3.3),
        (jet ? 9 : 2) * rng() - car.speed * (jet ? 0.6 : 0.13),
      )
      .applyQuaternion(pose.quaternion)
      .toArray(velocity, k)
    const light = powder ? (night ? 0.26 : 0.87) : 1
    colors[k] = tints[type].r * light
    colors[k + 1] = tints[type].g * light * (impact ? 0.4 + rng() : 1)
    colors[k + 2] = tints[type].b * light
    size[i] = powder ? 0.22 + rng() * 0.32 : jet ? 0.075 + rng() * 0.095 : 0.018 + rng() * 0.042
    if (type === 0) size[i] += 0.19
    spin[i] = rng() * 6.28
    kind[i] = type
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
  return (dt, race, weather, show = true) => {
    particles.visible = show
    if (!show) {
      life.fill(0)
      hits.fill(0)
      cuts.fill(0)
      smoke.fill(0)
      cracks.visible = false
      return
    }
    const driver = race.player
    cracks.visible = driver.damage > 0.16
    cracks.material.opacity = clamp((driver.damage - 0.16) * 1.62, 0, 0.96)
    if (dt === 0) return
    const { wet, snow, night } = weather
    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) continue
      const k = i * 3,
        t = kind[i],
        cloud = t < 4
      life[i] = Math.max(
        0,
        life[i] - dt * (t === 0 ? 0.81 : t === 1 ? 2.31 : cloud ? 1.45 : t === 6 ? 8.7 : t === 7 ? 4.8 : 2.3),
      )
      for (let j = k; j < k + 3; j++) position[j] += velocity[j] * dt
      if (cloud) {
        size[i] += dt * (t === 0 ? 1.1 + 2.4 * life[i] : 1.28)
        velocity[k] *= 1 - dt * 1.4
        velocity[k + 2] *= 1 - dt * 1.4
        velocity[k + 1] += dt * (t === 0 ? 0.55 : -0.76)
      } else velocity[k + 1] -= (t === 7 ? 3 : 12.4) * dt
    }
    for (const c of race.cars) {
      if ((c.x - driver.x) ** 2 + (c.z - driver.z) ** 2 > 110 ** 2) continue
      race.track.pose(c, pose)
      const burst = (amount, type, side = 0) => {
        for (let j = 0, n = Math.floor(amount + rng()); j < n; j++)
          emit(c, side || (rng() < 0.5 ? 1 : -1), type, night)
      }
      if (c.hit > hits[c.id] + 0.035) burst(22 + c.hit * 50, 4, c.impactSide)
      if (c.cut > cuts[c.id] + 0.035 && c.rpm > 4000) burst(9, 6)
      hits[c.id] = c.hit
      cuts[c.id] = c.cut
      if (c.boost > 0) burst(105 * dt, 7)
      if (c.airborne || c.loopPitch) continue
      const speed = clamp(Math.abs(c.speed) / 28, 0, 1)
      const edge = Math.abs(c.road.offset) > race.track.width - 1.42
      const slip = c.skid
      const spray = wet * speed * (1 - snow)
      const loose = c.dirt * (1 - snow)
      const dry = (1 - wet) * (1 - snow) * (1 - c.dirt)
      for (let axle = 0; axle < 2; axle++) {
        const index = c.id * 2 + axle
        const scrub = axle ? c.rearSlip : c.frontSlip
        const rate = Math.max(0, scrub - 0.07) * dry * (axle ? 68 : 34)
        if (!rate) {
          smoke[index] = 0
          continue
        }
        const lateral = c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h)
        smoke[index] += rate * dt
        while (smoke[index] >= 1) {
          const age = --smoke[index] / rate
          emit(c, -1, 0, night, axle, age, lateral)
          emit(c, 1, 0, night, axle, age, lateral)
        }
      }
      if (loose > 0) {
        burst((speed * 46 + slip * 48) * loose * (1 - wet * 0.84) * dt, 2)
        burst((speed * 63 + slip * 84) * loose * dt, 8)
      }
      burst(spray * 60 * dt, 1)
      burst(spray * 73 * dt, 5)
      burst(snow * speed * 114 * dt, 3)
      if (edge && snow < 0.25) burst(speed * dt * 51, 8)
      if (edge || c.landing > 0)
        burst((c.landing * 156 + (edge ? speed * 57 : 0)) * dt, snow > 0.28 ? 3 : wet > 0.5 ? 1 : 2)
    }
    for (const a of Object.values(geometry.attributes)) a.needsUpdate = true
  }
}

// One 4.16 m lane of compacted tracks, raised edges and loose stones.
// The shared red channel stores height, independent of the gravel's colour.
let rutMap
function ruts() {
  const w = 256,
    h = 512
  const pixels = new Uint8Array(w * h)
  const rng = random(968)
  for (let x = 0; x < w; x++) {
    const d = Math.abs(Math.abs(((x + 0.5) / w - 0.5) * 4.16) - 0.86)
    const packed = Math.exp(-34 * d * d)
    const ridge = Math.exp(-190 * (d - 0.27) ** 2)
    const bed = 132 - 96 * packed + 53 * ridge
    for (let y = 0; y < h; y++) {
      const stones = (rng() ** 3 - 0.25) * 47
      const ripple = 10 * Math.sin((y * 52 * Math.PI) / h + Math.sin(x * 0.098))
      pixels[y * w + x] = bed + (stones + ripple) * (1 - 0.78 * packed)
    }
  }
  const map = new T.DataTexture(pixels, w, h, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Headlamp pools and reflected roadside lights on wet asphalt.
export function illuminate(road, track) {
  const car = { value: new T.Vector4() },
    power = { value: 0 },
    wetness = { value: 0 },
    frost = { value: 0 },
    aggregate = { value: photo('asphalt_02_nor_gl', false) },
    grooves = { value: (rutMap ??= ruts()) },
    gravel = { value: photo('gravelly_sand_diff') },
    stones = { value: photo('gravelly_sand_nor_gl', false) },
    salt = { value: photo('asphalt_snow_diff') },
    powder = { value: photo('snow_02_diff') }
  road.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      driver: car, power, wetness, frost, salt, powder, gravel, stones, grooves, aggregate,
    })
    shader.vertexShader =
      'attribute float earth; varying vec3 surface; varying float along,soil;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n surface=position; along=uv.y*5.5; soil=earth;',
      )
    shader.fragmentShader =
      `varying vec3 surface;
       varying float along,soil;
       uniform vec4 driver;
       uniform float power,wetness,frost;
       uniform sampler2D salt,powder,gravel,stones,grooves,aggregate;
      ` +
      shader.fragmentShader
        .replace(
          '#include <shadowmap_pars_fragment>',
          T.ShaderChunk.shadowmap_pars_fragment.replace(
            'return mix( 1.0, shadow, shadowIntensity );',
            `vec2 edge=abs(shadowCoord.xy-.5);
             return mix(1.,shadow,shadowIntensity*(1.-smoothstep(.31,.5,max(edge.x,edge.y))));`,
          ),
        )
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        float shoulder=smoothstep(.15,1.12,abs(vMapUv.x));
        float rut=abs(mod(vMapUv.x*5.5+2.,4.)-2.);
        float packedTread=1.-smoothstep(.07,.38,abs(rut-.86));
        vec2 gravelUV=vMapUv*1.93;
        float earthMask=0.;
        // Fine aggregate over the broad wear pattern of the track scan.
        // Smooth the polished wheel paths and fade distant subpixel detail.
        vec2 chipUV=vBumpMapUv*.81;
        float detail=(1.-smoothstep(6.,36.,length(vViewPosition)))*(1.-.44*packedTread);
        float chips=texture2D(bumpMap,chipUV).r-.366;
        float relief=chips*bumpScale*detail;
        diffuseColor.rgb*=1.+detail*chips*1.83;
        if(soil>.001){
          vec3 grain=texture2D(gravel,gravelUV).rgb;
          float variation=texture2D(gravel,vMapUv*.41).r;
          float wobble=sin(along*.24)*.084 + sin(along*.052)*.21 + (variation-.23)*.23;
          float across=vMapUv.x*5.5+wobble;
          float lane=abs(abs(across)-2.08);
          float tread=1.-smoothstep(.06,.32,abs(lane-.86));
          float dirtLine=1.-smoothstep(.13,.5,abs(lane-.86));
          earthMask=smoothstep(.04,.96,soil+(grain.r-.21)*1.3+shoulder*.18);
          vec3 terra=grain*vec3(1.05,.86,.75)*(.74+variation*1.26);
          float bed=texture2D(grooves,vec2(across,along*.5)/4.16).r-.5;
          relief=mix(relief,bed*.067,earthMask);
          terra*=1.+.24*bed;
          terra*=1.-dirtLine*.28-tread*.17;
          diffuseColor.rgb=mix(diffuseColor.rgb,terra,earthMask);
          packedTread=mix(packedTread,tread,earthMask);
        }
        vec3 snowy=mix(texture2D(salt,vMapUv*1.5).rgb,texture2D(powder,vMapUv).rgb,clamp(.24+shoulder-packedTread*.53,0.,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,snowy,frost*(1.-packedTread*.56));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor*=1.+(.68*chips*detail-.12*packedTread)*(1.-frost);
           roughnessFactor=mix(roughnessFactor,roughness*(1.-.19*packedTread),earthMask*(1.-frost));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          vec2 chipNormal=texture2D(aggregate,chipUV).xy*2.-1.;
          normal=normalize(normal+tbn*vec3(chipNormal*detail*(1.-.92*frost)*1.12,0.));
          if(earthMask>0.){
            vec3 grit=texture2D(stones,gravelUV).xyz*2.-1.;
            grit.xy*=mix(.91,.42,packedTread);
            normal=normalize(mix(normal,normalize(tbn*grit),earthMask*(1.-frost*.84)));
          }
          // Layer the height gradient in world metres over the tangent normals.
          vec2 span=vec2(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
          vec2 slope=vec2(dFdx(relief),dFdy(relief))/max(span,vec2(.004));
          normal=perturbNormalArb(-vViewPosition,normal,slope*(1.-.92*frost),faceDirection);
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
