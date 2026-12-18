import * as T from 'three'
import { geometry, mesh } from './mesh.js'
import ridge from './alpine-ridge.json' with { type: 'json' }

// The polyline is in pixel coordinates on the 4K equirectangular panorama.
// Keep longitude and elevation fixed as the slopes descend into the valley.
// Only the part below the skyline is used, excluding the photographed sun.
export function alpineRange() {
  const pos = [],
    uv = [],
    indices = []
  const segments = 5
  for (const [x, top] of ridge) {
    const u = x / 4096
    const azimuth = (u - 0.5) * 2 * Math.PI
    for (let j = 0; j <= segments; j++) {
      const t = j / segments
      const v = 1 - (top + (1180 - top) * t) / 2048
      const elevation = (v - 0.5) * Math.PI
      const radius = 586 + 36 * Math.sin(azimuth * 3) - 78 * t
      const i = pos.length / 3
      pos.push(radius * Math.cos(azimuth), radius * Math.tan(elevation), radius * Math.sin(azimuth))
      uv.push(u, v)
      if (x && j) {
        const a = i - segments - 1
        indices.push(a - 1, i - 1, i, a - 1, i, a)
      }
    }
  }
  return geometry(pos, uv, indices)
}

export function mountains(sky, panorama) {
  const { balance, night, cover, tint, frost } = sky.material.uniforms
  const haze = new T.Color()
  const material = new T.ShaderMaterial({
    uniforms: { terrain: { value: panorama }, haze: { value: haze }, balance, night, cover, tint, frost },
    depthWrite: false,
    side: T.BackSide,
    vertexShader: `
      varying vec2 valley;
      void main() {
        valley = uv;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position,1.)).xyww;
      }`,
    fragmentShader: `
      uniform sampler2D terrain;
      uniform vec3 haze, balance, tint;
      uniform float night, cover, frost;
      varying vec2 valley;
      void main() {
        vec3 rock = texture2D(terrain,valley).rgb;
        float altitude = smoothstep(.49,.65,valley.y);
        rock += vec3(.15,.16,.18) * frost * altitude * smoothstep(.047,.23,rock.g);
        rock *= tint * balance * (1.-.84*night) * (1.-cover*.48);
        float air = mix(.008, .67, cover*cover) + .032 * (1. - altitude);
        air = mix(1., air, smoothstep(.49, .522, valley.y));
        gl_FragColor = vec4(mix(rock, haze, air), 1.);
        #include <colorspace_fragment>
      }`,
  })
  // Both mirror and paint captures shrink the sky. Draw the range with
  // it, over the sun and clouds but behind the actual road and trees.
  const range = mesh(sky, alpineRange(), material)
  range.renderOrder = sky.renderOrder + 1
  range.frustumCulled = false
  return (center, fog) => {
    range.visible = !!panorama.image
    // At 1:10 scale, a 600 m shell represents a ridge 6 km from the grid.
    range.position.copy(center).multiplyScalar(-0.1)
    haze.copy(fog)
  }
}
