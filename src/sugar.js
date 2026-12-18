import * as T from 'three'
import { mesh, texture } from './mesh.js'
import { random } from './track.js'

export const spectrum = [0xff3983, 0xff8840, 0xffe142, 0x68ec86, 0x22dbff, 0x8364ff, 0xf046df]

// Keep the vertex tints on the baked candy batch. Fine sugar crystals and
// broad bands use the original UVs of the doughnuts, gummies and icing.
export function sugarGrain() {
  const rand = random(1852)
  const map = texture(256, 256, (c, w, h) => {
    const data = c.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const x = ((i % w) * Math.PI * 2) / w,
        y = (Math.floor(i / w) * Math.PI * 2) / h
      const wave = Math.sin(x * 5 + y * 3 + Math.sin(y * 4) * 0.7)
      const value = 242 + 8 * wave + (rand() - 0.5) * 17
      data.data.set([value, value, value, 255], i * 4)
    }
    c.putImageData(data, 0, 0)
    for (let i = 0; i < 1900; i++) {
      c.fillStyle = i % 3 ? '#ffffffba' : '#ca887d5c'
      c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1.5)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export function glaze(map, vertexColors = true) {
  const coat = new T.MeshPhongMaterial({
    map,
    vertexColors,
    specular: 0xae9996,
    shininess: 74,
    bumpMap: map,
    bumpScale: vertexColors ? 0.045 : 0.009,
  })
  // A soft sky reflection plus a narrow highlight along the curved edges.
  coat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eye = normalize(vViewPosition);
      vec3 reflection = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float rim = pow(1.0-clamp(dot(eye,normal),0.0,1.0),3.0);
      float stripe = smoothstep(.89,.99,reflection.y);
      outgoingLight += vec3(.84,.9,1.)*(.29*rim + .36*stripe);
      #include <opaque_fragment>`,
    )
  }
  return coat
}

const pieces = 950,
  sparks = 196,
  steps = 52
const count = pieces + sparks + spectrum.length * steps

// One instanced draw for tumbling confetti, ballistic sparks and a
// seven-colour arch. Only the time and origin uniforms change per frame.
export function party(root, track) {
  const rng = random(22094)
  const data = new Float32Array(count * 4),
    tint = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const arc = i - pieces - sparks
    const band = arc < 0 ? i % 7 : Math.floor(arc / steps)
    new T.Color(spectrum[band]).toArray(tint, i * 3)
    if (arc >= 0) data.set([(arc % steps) / steps, 1 / steps, band, 2], i * 4)
    else data.set([rng(), rng(), rng(), i < pieces ? 0 : 1], i * 4)
  }
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  geo.setAttribute('seed', new T.InstancedBufferAttribute(data, 4))
  geo.setAttribute('tint', new T.InstancedBufferAttribute(tint, 3))
  const uniforms = {
    time: { value: 0 },
    age: { value: 0 },
    center: { value: new T.Vector3() },
    origin: { value: new T.Vector3() },
    across: { value: new T.Vector3() },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
    uniform vec3 center,origin,across;
    uniform float time,age;
    attribute vec4 seed;
    attribute vec3 tint;
    varying vec4 paint;
    void main() {
      vec3 p;
      paint=vec4(tint,1.);
      if(seed.w<.5){
        vec3 span=vec3(64.,24.,64.);
        float phase=seed.y*63.+time*(2.5+seed.x*1.6);
        vec3 q=span*seed.xyz+vec3(time*.7+sin(phase)*.43,-time*(2.1+seed.z*1.8),cos(phase*.74)*.8);
        vec3 d=mod(q-center+span*.5,span)-span*.5;
        float dist=length(d);
        paint.a=smoothstep(3.,6.,dist)*(1.-smoothstep(24.,32.,dist))*(1.-smoothstep(10.,12.,abs(d.y)));
        float spin=phase*1.7;
        vec3 right=vec3(cos(spin),0.,sin(spin));
        vec3 up=vec3(-right.z*sin(phase),cos(phase),right.x*sin(phase));
        p=center+d+(right*position.x*.055+up*position.y*.115)*(.7+seed.z*.85);
        paint.rgb+=vec3(.35)*pow(abs(cos(spin+phase)),12.);
      }else if(seed.w<1.5){
        float a=seed.x*6.283185;
        vec3 dir=vec3(cos(a),sin(a),seed.z-.5);
        float speed=10.+seed.y*13.;
        float t=max(0.,age-.065*seed.z);
        float trail=max(0.,t-(position.x+1.)*.043);
        p=origin+dir*speed*trail/(1.+.48*trail);
        p.y-=4.2*trail*trail;
        p+=vec3(-dir.y,dir.x,0.)*position.y*(.08+.08*seed.z);
        paint.rgb+=vec3(.55)*(1.-smoothstep(.0,.32,t));
        paint.a=(1.-smoothstep(.63,1.25+seed.x*.6,t))*(.67-.32*position.x);
      }else{
        float a=3.14159265*(seed.x+seed.y*(position.x*.5+.5));
        float r=(13.-(seed.z+position.y*.5)*.81)*smoothstep(0.,.9,age);
        p=origin+r*(cos(a)*across+vec3(0.,sin(a),0.));
        p.y-=3.5;
        paint.a=.87*smoothstep(.22,.56,age)*(1.-smoothstep(1.4,2.7,age));
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `varying vec4 paint;
    void main(){
      gl_FragColor=paint;
      #include <colorspace_fragment>
    }`,
  })
  const effect = mesh(root, geo, mat)
  effect.frustumCulled = false
  let last = -1
  return (time, center, s, enabled) => {
    effect.visible = enabled
    if (!enabled) return
    uniforms.time.value = time
    uniforms.center.value.copy(center)
    const cycle = Math.floor(time / 8)
    const age = time - cycle * 8 - 2
    const burst = age >= 0 && age < 2.7
    geo.instanceCount = burst ? count : pieces
    if (!burst) return
    if (last !== cycle) {
      // Anchor once per burst so driving past it and turning the head
      // reveal the same firework from both eyes and from the mirrors.
      last = cycle
      const a = track.surface(s),
        b = track.surface(s + 10)
      const forward = new T.Vector3(b.x - a.x, 0, b.z - a.z).normalize()
      uniforms.across.value.set(-forward.z, 0, forward.x)
      uniforms.origin.value
        .copy(a)
        .addScaledVector(forward, 62)
        .addScaledVector(uniforms.across.value, cycle % 2 ? 10 : -10)
      uniforms.origin.value.y += 17
    }
    uniforms.age.value = age
  }
}
