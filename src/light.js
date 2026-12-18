import * as T from 'three'
import { mesh, texture, V } from './mesh.js'
import { random } from './track.js'
import { mountains } from './alpine.js'

// Decode before handing the 4K image to WebGL. Uploading an undecoded JPEG
// can otherwise block the first frame of the new circuit.
const skies = new Map()
function panorama(name) {
  if (skies.has(name)) return skies.get(name)
  const sky = new T.Texture()
  sky.colorSpace = T.SRGBColorSpace
  sky.minFilter = T.LinearFilter
  sky.generateMipmaps = false
  sky.wrapS = T.RepeatWrapping
  skies.set(name, sky)
  const url = './assets/' + name + '.jpg'
  function fallback() {
    // The standalone runtime may only expose the native image and canvas APIs.
    new T.ImageLoader().load(url, (image) => {
      sky.image = image
      sky.environment = texture(1024, 512, (ctx, w, h) => ctx.drawImage(image, 0, 0, w, h))
      sky.environment.mapping = T.EquirectangularReflectionMapping
      sky.needsUpdate = true
    })
  }
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    // Keep the mountain ridgeline at full resolution. The cloud-only skies
    // need fewer texels and a much smaller upload when changing circuits.
    const width = name === 'alps_field' ? 4096 : 2048
    const options = { imageOrientation: 'flipY', resizeWidth: width, resizeHeight: width / 2 }
    fetch(url)
      .then((response) => response.blob())
      .then((blob) => createImageBitmap(blob, options))
      .then(async (full) => {
        const small = await createImageBitmap(full, { resizeWidth: 1024, resizeHeight: 512 })
        sky.image = full
        sky.flipY = false
        sky.environment = new T.Texture(small, T.EquirectangularReflectionMapping)
        sky.environment.colorSpace = T.SRGBColorSpace
        sky.environment.flipY = false
        sky.environment.needsUpdate = true
        sky.needsUpdate = true
      })
      .catch(fallback)
  } else fallback()
  return sky
}

export function circuitSky(track, period) {
  if (period === 'Night') return panorama('qwantani_night_puresky')
  if (period === 'Afternoon') return panorama('qwantani_sunset_puresky')
  if (period === 'Morning') return panorama('qwantani_dusk_2_puresky')
  return panorama([1, 2, 3].includes(track.id) ? 'kloofendal_48d_partly_cloudy_puresky' : track.sky)
}

// Start with an environment of the same dimensions as the decoded panorama.
// Switching from no environment to one recompiles every car paint and road
// shader together, often just as the first circuit change finishes.
function skyLighting(scene, sky) {
  if (sky.environment) {
    if (scene.environment?.userData.loadingSky) scene.environment.dispose()
    scene.environment = sky.environment
  } else if (!scene.environment) {
    const map = texture(1024, 512, (ctx, w, h) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, '#649bbb')
      gradient.addColorStop(0.48, '#dce6ef')
      gradient.addColorStop(0.53, '#63704d')
      gradient.addColorStop(1, '#37373b')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
    })
    map.mapping = T.EquirectangularReflectionMapping
    map.userData.loadingSky = true
    scene.environment = map
  }
}

// Sun direction, key colour, sky light and fog for each solar period.
const periods = {
  Morning: {
    dir: [81, 23, -53],
    sun: 0xffd5a3,
    sky: 0xbadfff,
    fog: 0xeacfc0,
    key: 1.75,
    fill: 1.55,
    tint: [1.08, 0.91, 0.85],
  },
  Day: {
    dir: [-43, 87, 18],
    sun: 0xfff6e2,
    sky: 0xe2f3ff,
    fog: 0xbdd7eb,
    key: 2.55,
    fill: 1.85,
    tint: [1, 1, 1],
  },
  Afternoon: {
    dir: [-81, 28, -62],
    sun: 0xffad5c,
    sky: 0xffdbcb,
    fog: 0xe6a078,
    key: 2.25,
    fill: 1.43,
    tint: [1.12, 0.69, 0.45],
  },
  Night: {
    dir: [50, 36, 82],
    sun: 0x9eb7ff,
    sky: 0x93adff,
    fog: 0x172243,
    key: 0.31,
    fill: 0.75,
    tint: [0.26, 0.39, 0.8],
  },
}
// The brightest part of the pure-sky photographs is around 60% of the
// panorama width. Rotate it to the same bearing as the disk and shadows.
export function skyTurn(direction) {
  return 0.6 - (Math.atan2(direction.z, direction.x) / (Math.PI * 2) + 0.5)
}

// Keep the shadow camera fixed between captures. Snapping its centre in
// light space stops the edge of a shadow crawling as the driver moves.
export function shadowCache(sun) {
  const { shadow, target } = sun
  const anchor = V(), right = V(), up = V(), lastDir = V()
  let caster
  sun.castShadow = true
  shadow.mapSize.set(1536, 1536)
  return (center, direction, showroom, dirty) => {
    if (!dirty && caster === showroom && lastDir.equals(direction) && center.distanceToSquared(anchor) < 144)
      return false
    caster = showroom
    lastDir.copy(direction)
    anchor.copy(center)
    const r = showroom ? 32 : 64
    const texel = (2 * r) / shadow.mapSize.x
    Object.assign(shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 340 })
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias = texel * 0.8
    shadow.bias = -texel * 0.0008
    right.set(direction.z, 0, -direction.x).normalize()
    up.crossVectors(direction, right)
    target.position.copy(center)
    for (const axis of [right, up]) {
      const projection = center.dot(axis)
      target.position.addScaledVector(axis, Math.round(projection / texel) * texel - projection)
    }
    sun.position.copy(target.position).addScaledVector(direction, 180)
    return true
  }
}

export function daylight(root, track, scene) {
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight()
  root.add(ambient, sun, sun.target)
  const shadows = shadowCache(sun)
  const fog = new T.FogExp2(0xbdd7eb, 0.002)
  const uniforms = {
    sky: { value: null },
    storm: { value: panorama('kloofendal_overcast_puresky') },
    cumulus: { value: panorama('kloofendal_48d_partly_cloudy_puresky') },
    clouds: { value: 0 },
    cover: { value: 0 },
    wind: { value: 0 },
    night: { value: 0 },
    frost: { value: 0 },
    skyReady: { value: 0 },
    cloudReady: { value: 0 },
    day: { value: 0 },
    skyTurn: { value: 0 },
    tint: { value: V(1, 1, 1) },
    balance: { value: V(1, 1, 1) },
    sunlight: { value: 1 },
    sunDir: { value: V() },
    candy: { value: track.id === 5 ? 1 : 0 },
  }
  const skyMat = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 d;
    void main(){d=position;gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}`,
    fragmentShader: `uniform sampler2D sky,storm,cumulus;
    uniform float cover,wind,night,frost,candy,sunlight,skyReady,cloudReady,day,clouds,skyTurn;
    uniform vec3 tint,sunDir,balance;
    varying vec3 d;
    // Key out the blue sky between banks of cumulus. Use the photograph's
    // luminance for shading, with highlights limited to avoid a second sun.
    vec4 bank(vec2 uv) {
      vec3 sampleColor=texture2D(cumulus,uv).rgb;
      float neutral=sampleColor.r / max(.05,sampleColor.b);
      float opacity=smoothstep(.39,.8,neutral);
      float light=.27+.72*min(sampleColor.g,.81);
      return vec4(vec3(light*.95,light,light*1.06)*tint,opacity);
    }
    // Measure angles around the light in world space so the spokes stay
    // fixed as the driver turns, including in the mirrors and both eyes.
    vec3 solarGlow(vec3 v) {
      float alignment=dot(v,sunDir);
      if(alignment<.9 || night>0. || sunlight<=0.) return vec3(0.);
      vec3 right=normalize(vec3(sunDir.z,0.,-sunDir.x));
      vec2 p=vec2(dot(v,right),dot(v,cross(sunDir,right)));
      float r=length(p);
      float a=atan(p.y,p.x+.00001);
      float spokes=pow(abs(cos(a*5.+.32)),36.)+.45*pow(abs(sin(a*9.-.6)),20.);
      float rays=spokes*(1.-smoothstep(.0,.35,r))*(.36+.14*sin(3.*a));
      float glow=.52*exp(-r*r*35.)+.78*exp(-r*r*380.);
      float disk=1.-smoothstep(.016,.023,r);
      float ring=1.-smoothstep(.0,.038,abs(r-.214));
      vec3 halo=mix(vec3(1.,.51,.21),vec3(.44,.73,1.),smoothstep(.19,.235,r));
      vec3 flare=vec3(1.,.8,.51)*(glow+2.5*disk+rays)+.13*ring*halo;
      return flare*sunlight*(1.-smoothstep(.18,.75,cover));
    }
    void main(){
      vec3 v=normalize(d);
      vec2 uv=vec2(atan(v.z,v.x)/6.2831853+.5,asin(v.y)/3.14159265+.5);
      vec3 horizon=mix(vec3(.61,.76,.95),vec3(.053,.21,.53),smoothstep(-.08,.88,v.y));
      vec2 skyUv=vec2(uv.x+skyTurn,uv.y);
      vec3 base=horizon*(1.-.94*night);
      if(skyReady*(1.-day)>0.) base=mix(base,texture2D(sky,skyUv).rgb,skyReady*(1.-day));
      base*=tint;
      base+=solarGlow(v);
      base+=candy*vec3(.29,.025,.17)*pow(1.-abs(v.y),3.)*(1.-night*.8);
      // Drift two layers independently, both behind the mountain mesh.
      vec4 high=bank(vec2(uv.x+.28+wind*.62, max(.502,uv.y)));
      vec4 low=bank(vec2(uv.x-.13+wind*1.39, .5+max(0.,uv.y-.5)*.81));
      float fade=smoothstep(.0,.13,v.y)*(1.-smoothstep(.95,1.,v.y));
      float amount=fade*min(1.,clouds*2.35);
      vec3 shade=mix(vec3(1.),vec3(.21,.21,.23),night)*(1.-.25*cover);
      base=mix(base,high.rgb*shade,high.a*amount);
      base=mix(base,low.rgb*shade,low.a*amount*clouds);
      if(cover*cloudReady>0.){
        vec3 cloud=min(texture2D(storm,vec2(skyUv.x+wind,max(.502,uv.y))).rgb,vec3(.73));
        vec3 gray=cloud*mix(vec3(.51,.58,.67),vec3(.89,.94,1.),frost)*(1.-night*.94);
        base=mix(base,gray,cover*cloudReady);
      }
      gl_FragColor=vec4(base*balance,1.);
      #include <colorspace_fragment>
    }`,
  })
  const sky = mesh(root, new T.SphereGeometry(805, 56, 36), skyMat)
  // Draw at far depth after opaque geometry. Early depth rejection keeps
  // the sky and cloud shaders off pixels covered by the car or the world.
  sky.renderOrder = 100
  sky.frustumCulled = false
  const range = track.sky === 'alps_field' ? mountains(sky, panorama(track.sky)) : null
  const wetFog = new T.Color(),
    balance = new T.Color(),
    dryFog = new T.Color()
  let previous = ''
  return {
    sky,
    dispose: () => sun.shadow.dispose(),
    shadows(center, showroom, dirty) {
      return shadows(center, uniforms.sunDir.value, showroom, dirty)
    },
    update(center, time, weather, { sunlight, warmth }) {
      const { rain, snow, mist, period, night, clouds = 0 } = weather
      const light = periods[period]
      if (period !== previous) {
        previous = period
        uniforms.sky.value = circuitSky(track, period)
        uniforms.day.value = Number(period === 'Day')
        // A lower sun on forest routes casts the roadside crowns across the
        // racing line. The sky disk, lighting and depth camera share this vector.
        const forest = track.id === 0 || track.id === 4
        const dir = forest && period === 'Day' ? [78, 35, 29] : light.dir
        uniforms.sunDir.value.set(...dir).normalize()
        uniforms.skyTurn.value = night ? 0 : skyTurn(uniforms.sunDir.value)
        ambient.groundColor.setHex(night ? 0x464466 : 0x9e8776)
        uniforms.tint.value.set(...light.tint)
        dryFog.setHex(light.fog)
      }
      scene.fog = fog
      uniforms.skyReady.value = Number(!!uniforms.sky.value.image)
      uniforms.cloudReady.value = Number(!!uniforms.storm.value.image)
      skyLighting(scene, uniforms.sky.value)
      scene.environmentRotation.y = uniforms.skyTurn.value * Math.PI * 2
      balance.setRGB(1 + warmth * 0.39, 1 + warmth * 0.075, 1 - warmth * 0.44)
      uniforms.balance.value.set(balance.r, balance.g, balance.b)
      uniforms.sunlight.value = sunlight
      sun.color.setHex(light.sun).multiply(balance)
      ambient.color.setHex(light.sky).multiply(balance)
      const cover = Math.max(rain * 0.91, mist * 0.71, snow * 0.86, (clouds - 0.5) * 1.33)
      uniforms.clouds.value = uniforms.cumulus.value.image ? clouds : 0
      sky.position.copy(center)
      uniforms.cover.value = cover
      uniforms.night.value = Number(night)
      uniforms.wind.value = time * 0.00088
      uniforms.frost.value = snow
      wetFog.setHex(night ? 0x263552 : snow > 0.1 ? 0xcad4df : 0x8997a2)
      fog.color.copy(dryFog).lerp(wetFog, cover).multiply(balance)
      range?.(center, fog.color)
      fog.density = (night ? 0.004 : 0.0021) + mist * 0.012 + rain * 0.0054 + snow * 0.0046
      const clear = night ? 0 : (1 - cover) * Math.min(1, sunlight)
      ambient.intensity = (light.fill - 0.18 * cover) * (1 - 0.14 * clear)
      sun.intensity = light.key * sunlight * (1 - 0.88 * cover) * (1 + 0.35 * clear)
      scene.environmentIntensity = (night ? 0.59 : 1.09) * (1 - cover * 0.39)
    },
  }
}

export function headlamps(rig) {
  const beams = [-1, 1].map((side) => {
    const lamp = new T.SpotLight(0xfff1dc, 0, 85, 0.27, 0.54, 1.53)
    lamp.position.set(side * 0.68, 0.69, -2.16)
    lamp.target.position.set(side * 1.6, -0.6, -25)
    rig.add(lamp, lamp.target)
    return lamp
  })
  const cabin = new T.PointLight(0xffae67, 0, 1.34)
  cabin.position.set(0, 1.09, -0.09)
  rig.add(cabin)
  const reverse = new T.SpotLight(0xe4f0ff, 0, 14, 0.94, 0.74, 1.7)
  reverse.position.set(0, 0.61, 2.24)
  reverse.target.position.set(0, -0.36, 5.3)
  rig.add(reverse, reverse.target)
  return (level, night, backing, chassis) => {
    const [x, y, z] = chassis.lamps
    reverse.position.z = chassis.tail[2]
    reverse.intensity = backing ? 17 : 0
    for (const light of beams) {
      light.visible = level > 0
      light.position.set(Math.sign(light.position.x) * x, y, z)
      light.intensity = level === 0 ? 0 : level === 1 ? 116 : 245
      light.angle = level === 2 ? 0.224 : 0.32
      light.distance = level === 2 ? 128 : 68
      light.target.position.y = level === 2 ? 0.62 : -0.86
      light.color.setHex(level === 2 ? 0xd4eaff : 0xffefd7)
    }
    cabin.visible = night
    cabin.intensity = 0.057
  }
}

// A fixed-size cloud follows the car. Flakes fall in world space even through a loop.
export function snowfall(root) {
  const count = 2400,
    rng = random(445),
    positions = new Float32Array(count * 3)
  for (let i = 0; i < positions.length; i++) positions[i] = rng() - 0.5
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  const uniforms = { time: { value: 0 }, center: { value: V() } }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float time;uniform vec3 center;varying float alpha;
    void main(){
      vec3 span=vec3(44.,20.,44.);
      vec3 p=position*span*8.+vec3(time*1.2+sin(time+position.z*19.),-time*(3.3+position.x*2.),-time*.43);
      vec3 delta=mod(p-center+span*.5,span)-span*.5;
      vec4 view=viewMatrix*vec4(center+delta,1.);
      float dist=length(delta);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(23./max(.1,-view.z),1.,9.);
      alpha=smoothstep(1.65,3.,dist)*(1.-smoothstep(14.,21.,dist));
    }`,
    fragmentShader: `varying float alpha;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.87,.94,1.,alpha*(1.-smoothstep(.17,.5,r)));}`,
  })
  const p = new T.Points(geo, mat)
  p.frustumCulled = false
  root.add(p)
  return (center, time, snow, enabled) => {
    p.visible = enabled && snow > 0.02
    if (!p.visible) return
    uniforms.time.value = time
    uniforms.center.value.copy(center)
    geo.setDrawRange(0, Math.floor(count * snow))
  }
}
