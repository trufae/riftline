import * as T from 'three'
import { box, group, photo, plane } from './mesh.js'

// Four rooms share one atlas and one draw per scenery batch. The curtains
// sit behind the casements and move in parallax as you walk past.
export function chaletGlass(sky) {
  const { sky: panorama, tint, night, cover, day, skyTurn } = sky.material.uniforms
  const glass = new T.MeshBasicMaterial({ map: photo('chalet_rooms') })
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { panorama, tint, night, cover, day, skyTurn })
    const varyings = 'varying vec3 paneNormal, paneView;\n'
    shader.vertexShader =
      varyings +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      paneNormal = normalMatrix * normal;
      paneView = -mvPosition.xyz;`,
      )
    shader.fragmentShader =
      varyings +
      'uniform sampler2D panorama; uniform vec3 tint; uniform float night, cover, day, skyTurn;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 n=normalize(paneNormal), eye=normalize(paneView);
        float angle=max(.0,dot(n,eye));
        vec3 up=viewMatrix[1].xyz;
        vec2 shift=vec2(dot(eye,cross(up,n)),dot(eye,up));
        vec2 tile=floor(vMapUv*2.);
        vec2 room=fract(vMapUv*2.)-.11*shift/max(.45,angle);
        vec2 border=min(room,1.-room);
        float jamb=smoothstep(-.02,.024,min(border.x,border.y));
        vec2 sampleUV=(tile+clamp(room,.018,.982))*.5;
        vec3 inside=texture2D(map,sampleUV).rgb * mix(.61,1.12,night);
        inside=mix(vec3(.032,.015,.008),inside,jamb);
        vec3 ref=inverseTransformDirection(reflect(-eye,n),viewMatrix);
        vec2 skyUv=vec2(atan(ref.z,ref.x)/6.2831853+.5,asin(clamp(ref.y,-1.,1.))/3.14159265+.5);
        skyUv.x+=skyTurn*(1.-day);
        vec3 outside=texture2D(panorama,skyUv).rgb*tint*(1.-cover*.48);
        outside=mix(outside,vec3(.18,.37,.62),day*smoothstep(.48,.62,ref.y));
        float sheen=.32+.56*pow(1.-angle,2.);
        diffuseColor.rgb=mix(inside,outside+vec3(.014,.028,.04),sheen);
      `,
      )
  }
  return glass
}

export function casement(wall, glass, x, y, tile, shutter = 0, loft = false) {
  const frame = group(wall, x, y, 0)
  if (loft) frame.scale.set(0.62, 0.61, 1)
  const oak = 0x653921,
    sash = 0xf6e7c7
  box(frame, oak, 0, 0, 0.084, 1.84, 1.68, 0.15)
  const pane = plane(frame, glass, 0, 0, 0.168, 1.55, 1.41)
  const uv = pane.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, ((tile % 2) + 0.01 + uv.getX(i) * 0.98) / 2, ((tile >> 1) + 0.01 + uv.getY(i) * 0.98) / 2)
  }
  for (const s of [-1, 1]) {
    box(frame, sash, s * 0.8, 0, 0.216, 0.078, 1.54, 0.118)
    box(frame, sash, 0, s * 0.73, 0.216, 1.53, 0.078, 0.118)
  }
  box(frame, sash, 0, 0, 0.213, 0.077, 1.41, 0.099)
  box(frame, sash, 0, 0.197, 0.207, 1.53, 0.042, 0.078)
  box(frame, oak, 0, -0.825, 0.205, 2, 0.125, 0.515)
  box(frame, 0xa39a84, 0, -0.761, 0.35, 2.035, 0.043, 0.265)
  if (loft) return
  box(frame, 0xc49953, -0.049, -0.13, 0.283, 0.027, 0.155, 0.055)
  if (!shutter) return
  const panel = group(frame, shutter * 0.94, 0, 0.122)
  panel.rotation.y = -shutter * 0.165
  for (let i = 0; i < 4; i++)
    box(panel, i % 2 ? 0x366351 : 0x315846, shutter * (i + 0.5) * 0.147, 0, 0, 0.142, 1.51, 0.081)
  for (const s of [-1, 1]) {
    box(panel, 0x22463e, shutter * 0.294, s * 0.51, 0.056, 0.586, 0.12, 0.061)
    box(panel, 0x211c1a, shutter * 0.145, s * 0.51, 0.098, 0.305, 0.046, 0.032)
  }
}
