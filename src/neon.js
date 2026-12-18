import * as T from 'three'
import { V } from './mesh.js'
import { shoulder } from './track.js'

// Build a single depth-tested light veil for sign edges, tube lights, rails
// and lamps. In a headset each eye orients the ribbons independently.
export function neon(root, track) {
  const vertices = [],
    directions = [],
    colors = [],
    widths = [],
    uv = [],
    indices = []
  const color = new T.Color(),
    direction = V()
  function segment(a, b, paint, width, gain = 0.62) {
    direction.subVectors(b, a)
    const length = direction.length()
    if (length < 0.01) return
    direction.normalize()
    color.set(paint).multiplyScalar(gain)
    const n = widths.length
    for (const p of [a, b])
      for (const side of [-1, 1]) {
        vertices.push(p.x, p.y, p.z)
        directions.push(direction.x, direction.y, direction.z)
        colors.push(color.r, color.g, color.b)
        widths.push(width)
        uv.push(side, p === a ? 0 : 1)
      }
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  function collect(group) {
    group.updateWorldMatrix(true, true)
    group.traverse((o) => {
      const mat = o.material
      if (
        !mat?.isMeshBasicMaterial ||
        mat.map ||
        mat.transparent ||
        Math.max(mat.color.r, mat.color.g, mat.color.b) < 0.37
      )
        return
      const geo = o.geometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      const dims = geo.boundingBox.getSize(V()).multiply(o.scale)
      const point = (x, y, z) => V(x, y, z).applyMatrix4(o.matrixWorld)
      if (dims.x > 5 && dims.z > 5 && dims.y < 1) {
        for (const s of [-0.5, 0.5]) {
          segment(point(-0.5, 0, s), point(0.5, 0, s), mat.color, 2.1, 0.54)
          segment(point(s, 0, -0.5), point(s, 0, 0.5), mat.color, 2.1, 0.54)
        }
        return
      }
      const axis = dims.x > dims.y && dims.x > dims.z ? 'x' : dims.z > dims.y ? 'z' : 'y'
      const len = dims[axis]
      const a = geo.boundingBox.getCenter(V()),
        b = a.clone()
      a[axis] = geo.boundingBox.min[axis]
      b[axis] = geo.boundingBox.max[axis]
      a.applyMatrix4(o.matrixWorld)
      b.applyMatrix4(o.matrixWorld)
      const width = len > 15 ? 1.95 : len > 1 ? 0.92 : Math.max(0.4, len * 2.35)
      segment(a, b, mat.color, width, len < 0.15 ? 0.36 : 0.75)
    })
  }
  if (track.stunt || track.id === 1) {
    for (const s of [-1, 1]) {
      const col = track.stunt?.colors[s === 1 ? 1 : 0] ?? 0x86dfff
      let previous
      for (let i = 0; i <= track.count; i++) {
        const d = track.step * i,
          p = track.surface(d, s * (track.width - 0.071), 0.8)
        const v = V(p.x, p.y, p.z)
        if (previous && !shoulder(track, d - track.step * 0.5, s))
          segment(previous, v, col, 0.85, track.stunt ? 0.65 : 0.33)
        previous = v
      }
    }
    for (const pad of track.pads)
      for (const s of [-1, 1]) {
        const edge = (dist) => {
          const p = track.surface(dist, pad.x + s * pad.half, 0.08)
          return V(p.x, p.y, p.z)
        }
        segment(edge(pad.s), edge(pad.s + 14), 0x1fccff, 1.35, 1.3)
      }
  }
  function finish(gate) {
    // Keep the gantry last so hiding it doesn't cost another draw.
    const gateStart = indices.length
    collect(gate)
    const geo = new T.BufferGeometry()
    for (const [key, data, n] of [
      ['position', vertices, 3],
      ['lineDir', directions, 3],
      ['hue', colors, 3],
      ['spread', widths, 1],
      ['uv', uv, 2],
    ]) {
      geo.setAttribute(key, new T.Float32BufferAttribute(data, n))
    }
    geo.setIndex(indices)
    const strength = { value: 1 }
    const mat = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { strength },
      vertexShader: `
      attribute vec3 lineDir,hue;
      attribute float spread;
      varying vec3 energy;
      varying vec2 coord;
      void main(){
        vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
        vec3 tangent=mat3(modelViewMatrix)*lineDir;
        vec3 view=normalize(-p);
        vec3 side=cross(tangent,view);
        side=length(side)<.001?vec3(1.,0.,0.):normalize(side);
        vec3 along=cross(view,side);
        float tail=uv.y*2.-1.;
        p+=view*min(.42,spread*.29)+spread*(side*uv.x+along*tail*.26);
        energy=hue*(1.-smoothstep(105.,205.,length(p)))*smoothstep(.2,2.,-p.z);
        coord=vec2(uv.x,tail);
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec3 energy;
      varying vec2 coord;
      uniform float strength;
      void main(){
        float x=abs(coord.x);
        float falloff=pow(max(0.,1.-x),3.)*.68+exp(-x*10.)*.56;
        float cap=1.-smoothstep(.69,1.,abs(coord.y));
        gl_FragColor=vec4(energy,falloff*cap*strength);
        #include <colorspace_fragment>
      }`,
    })
    mat.forceSinglePass = true
    const light = new T.Mesh(geo, mat)
    light.renderOrder = 2
    root.add(light)
    return (enabled, weather) => {
      light.visible = enabled
      geo.setDrawRange(0, gate.visible ? indices.length : gateStart)
      strength.value = (weather.night ? 0.93 : 0.38) + weather.wet * 0.06
    }
  }
  return { collect, finish }
}
