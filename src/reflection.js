import * as T from 'three'
import { V } from './mesh.js'

// Hybrid reflections. Dynamic environment captures provide detail at distance.
// The optional secondary ray tests nearby traffic, walls and tree crowns for
// parallax and occlusion that an environment map by itself cannot represent.
const limit = 10
const vectors = () => ({ value: Array.from({ length: limit }, () => new T.Vector4()) })
const uniforms = {
  rlCenters: vectors(),
  rlBounds: vectors(),
  rlTints: vectors(),
  rlCount: { value: 0 },
  rlBuffer: { value: null },
  rlLive: { value: 0 },
  rlWet: { value: 0 },
}
const trace = `
uniform vec4 rlCenters[10],rlBounds[10],rlTints[10];
uniform int rlCount;
uniform samplerCube rlBuffer;
uniform float rlLive,rlWet;
vec3 reflectedWorld(vec3 o, vec3 ray){
  vec3 light=textureCube(rlBuffer,ray).rgb;
  float nearest=100.;
  for(int i=0;i<10;i++){
    if(i>=rlCount)break;
    vec3 local=o-rlCenters[i].xyz;
    vec3 halfSize=rlBounds[i].xyz;
    float s=rlBounds[i].w,c=rlCenters[i].w;
    mat2 rot=mat2(c,-s,s,c);
    local.xz=rot*local.xz;
    vec3 d=ray;d.xz=rot*d.xz;
    float t;
    if(rlTints[i].w>1.5){
      // Ellipsoid around the foliage.
      vec3 u=local/halfSize,v=d/halfSize;
      float b=dot(u,v),a=dot(v,v),det=b*b-a*(dot(u,u)-1.);
      if(det<0.)continue;
      t=(-b-sqrt(det))/a;
    }else{
      // Oriented box intersection by clipping the ray to each pair of planes.
      vec3 inv=1./(d+vec3(.000001));
      vec3 a=(-halfSize-local)*inv,b=(halfSize-local)*inv;
      vec3 nearT=min(a,b),farT=max(a,b);
      t=max(nearT.x,max(nearT.y,nearT.z));
      if(t>min(farT.x,min(farT.y,farT.z)))continue;
    }
    if(t<.04||t>=nearest)continue;
    nearest=t;
    vec3 hit=(local+d*t)/halfSize;
    light=rlTints[i].rgb*(.5+.25*hit.y);
    if(rlTints[i].w<.5){
      if(hit.y>.23)light*=.27;
      if(abs(hit.y)<.13&&abs(hit.x)>.48&&hit.z>.95)light=vec3(1.,.07,.01);
    }
    if(rlTints[i].w==1.){
      vec2 uv=fract((hit.xy+1.)*vec2(3.,2.));
      if(uv.x>.21&&uv.y>.24)light*=vec3(.25,.39,.61);
    }
  }
  return light;
}
`
// Paint is a dielectric. Its pigment stays visible under broad highlights.
// Glass and wet roads keep their separate reflection response.
export function bodyPaint(color, grain = null) {
  const paint = new T.MeshPhysicalMaterial({
    color,
    metalness: 0.23,
    roughness: 0.398,
    roughnessMap: grain,
    clearcoat: 0.32,
    clearcoatRoughness: 0.184,
    specularIntensity: 0.56,
    side: T.DoubleSide,
  })
  return reflective(paint, 0.294, 'paint')
}
export function reflective(material, strength, surface = 'glass') {
  const painted = surface === 'paint'
  const before = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    if (painted || surface === 'road') {
      // Reuse the filtered sun visibility from Three's direct lighting pass
      // to shade sky fill and reflections, without sampling the map twice.
      // Fade the edge of the moving shadow camera on paint as well as asphalt.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>',
        'float rlShade = 0.;\n' + T.ShaderChunk.shadowmap_pars_fragment.replace(
          'return mix( 1.0, shadow, shadowIntensity );',
          `vec2 edge=abs(shadowCoord.xy-.5);
           rlShade=(1.-shadow)*shadowIntensity*(1.-smoothstep(.31,.5,max(edge.x,edge.y)));
           return 1.-rlShade;`,
        ),
      )
    }
    if (painted) {
      // A translucent colour coat over a fine metallic base. Dark pigments
      // retain a softer finish, including when a player repaints the car.
      shader.vertexShader =
        'varying float panelHeight;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n panelHeight=position.y;',
        )
      shader.fragmentShader =
        'varying float panelHeight;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          float baseLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          float flakeStrength=smoothstep(.002,.119,baseLuma);
          diffuseColor.rgb*=mix(.42,.91,smoothstep(.04,.93,panelHeight));
        `,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
          #include <metalnessmap_fragment>
          metalnessFactor*=flakeStrength;
        `,
          )
          .replace(
            '#include <lights_physical_fragment>',
            `
          #include <lights_physical_fragment>
          material.clearcoat*=mix(.2,1.,flakeStrength);
          material.specularColor*=mix(.64,1.,flakeStrength);
        `,
          )
    }
    shader.fragmentShader =
      trace +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float rlFactor=rlLive*${strength.toFixed(3)}${surface === 'road' ? '*rlWet' : ''};
      if(rlFactor>.001){
        vec3 viewDir=normalize(-vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(viewDir,normal),viewMatrix);
        vec3 worldPos=cameraPosition+inverseTransformDirection(viewDir,viewMatrix)*length(vViewPosition);
        float fresnel=pow(1.-clamp(dot(-viewDir,normal),0.,1.),3.);
        vec3 light=reflectedWorld(worldPos+ray*.035,ray);
        ${
          painted
            ? `
        float pigment=smoothstep(.002,.12,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        float glint=(.143+.746*fresnel)*mix(.14,1.,pigment)*(1.+.37*rlWet);
        float sky=clamp(ray.y*.5+.5,0.,1.);
        float roll=mix(.34,1.,smoothstep(.32,.68,sky));
        outgoingLight*=mix(.92,roll,flakeStrength*.77);
        outgoingLight+=light*diffuseColor.rgb*rlFactor*.53;
        outgoingLight=mix(outgoingLight,light,rlFactor*glint);`
            : 'outgoingLight=mix(outgoingLight,light,clamp(rlFactor*(.37+fresnel),0.,.9));'
        }
      }
      ${painted || surface === 'road' ? `
      #if NUM_DIR_LIGHTS > 0
        float rlSun = smoothstep(.1,1.65,directionalLights[0].color.r);
        outgoingLight *= mix(vec3(1.),vec3(.39,.46,.59),rlShade*rlSun);
      #endif
      ` : ''}
      ${
        painted
          ? `
      // Compress highlights in linear light while preserving the pigment hue.
      float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
      float shoulder=max(peak-.62,0.);
      outgoingLight*=(min(peak,.62)+.38*shoulder/(.38+shoulder))/max(.00001,peak);
      `
          : ''
      }
      #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => 'rift' + strength + '-' + surface
  return material
}

export function reflections() {
  const targets = Array.from(
    { length: 2 },
    () => new T.WebGLCubeRenderTarget(128, { minFilter: T.LinearFilter, generateMipmaps: false }),
  )
  const cube = new T.CubeCamera(0.35, 340, targets[0])
  let face = 0,
    write = 0,
    frames = 0
  const forward = V()
  return {
    reset() {
      face = write = frames = 0
      uniforms.rlLive.value = 0
      uniforms.rlBuffer.value = null
    },
    update(renderer, scene, rig, world, vehicles, race, settings, wet, frame, hero) {
      uniforms.rlWet.value = wet
      let i = 0
      function add(p, h, x, y, z, color, kind) {
        uniforms.rlCenters.value[i].set(p.x, p.y + y, p.z, Math.cos(h))
        uniforms.rlBounds.value[i].set(x, y, z, Math.sin(h))
        uniforms.rlTints.value[i++].set(color.r, color.g, color.b, kind)
      }
      if (race && settings.trace && settings.reflections) {
        for (const v of vehicles) {
          if (!v.root.visible || v.root.position.distanceToSquared(rig.position) > 75 ** 2) continue
          forward.set(0, 0, -1).applyQuaternion(v.root.quaternion)
          const { halfWidth, halfLength, height } = v.chassis
          add(
            v.root.position,
            Math.atan2(forward.x, -forward.z),
            halfWidth,
            height / 2,
            halfLength,
            v.color,
            0,
          )
        }
        for (const o of world.objects) {
          if (i >= limit) break
          if (o.b.broken || o.pos.distanceToSquared(rig.position) > 88 ** 2) continue
          const building = o.b.type === 'building'
          add(
            o.pos,
            race.track.at(o.b.s).h,
            building ? 3.4 : 1.75,
            building ? 6.1 : 5.7,
            building ? 5.4 : 1.75,
            new T.Color(o.tint),
            building ? 1 : 2,
          )
        }
      }
      uniforms.rlCount.value = i
      if (!settings.reflections) {
        uniforms.rlLive.value = 0
        return
      }
      uniforms.rlLive.value = frames > 0 ? 1 : 0
      if (frame % (settings.reduceCaptures ? 6 : 3) !== 0) return
      const wasXR = renderer.xr.enabled,
        prev = renderer.getRenderTarget()
      if (cube.coordinateSystem !== renderer.coordinateSystem) {
        cube.coordinateSystem = renderer.coordinateSystem
        cube.updateCoordinateSystem()
      }
      const showRig = rig.visible
      const sky = world.sky
      const scale = sky.scale.x
      try {
        renderer.xr.enabled = false
        world.capture(true)
        rig.visible = false
        if (hero) hero.visible = false
        sky.scale.setScalar(0.36)
        cube.position.copy(hero?.position ?? rig.position)
        cube.position.y += 1.22
        cube.updateMatrixWorld(true)
        renderer.setRenderTarget(targets[write], face)
        renderer.render(scene, cube.children[face])
        if (++face === 6) {
          uniforms.rlBuffer.value = targets[write].texture
          frames++
          face = 0
          write = 1 - write
        }
        return true
      } finally {
        renderer.setRenderTarget(prev)
        world.capture(false)
        sky.scale.setScalar(scale)
        rig.visible = showRig
        if (hero) hero.visible = true
        renderer.xr.enabled = wasXR
      }
    },
  }
}
