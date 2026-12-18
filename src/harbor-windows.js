import * as T from 'three'

// Intersect the ray from each eye with a shallow room behind the glass.
// This keeps a whole block on one box, including in the mirrors.
export function harborGlass(map, paired = false) {
  const material = new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    emissive: paired ? 0xcccccc : 0xf3f4ff,
  })
  material.userData.grid = paired ? [8, 16] : [16, 12]
  material.defines = paired ? { PAIRED_WINDOWS: 1 } : {}
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 baySize; varying vec2 vBaySize;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBaySize = baySize;')
    shader.fragmentShader =
      rooms +
      shader.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <emissivemap_fragment>',
        `
        vec3 glazing = officeGlass(vMapUv, normal, vViewPosition, map, viewMatrix[1].xyz);
        diffuseColor.rgb *= glazing;
        totalEmissiveRadiance *= glazing;
      `,
      )
  }
  return material
}

const rooms = /* glsl */ `
varying vec2 vBaySize;

#ifdef PAIRED_WINDOWS
  const vec2 grid = vec2(8., 16.);
#else
  const vec2 grid = vec2(16., 12.);
  // Bottom-up pixel boundaries and first bays of adjoining three-pane
  // offices in harbor_offices.jpg. The empty entries lie outside the tile.
  const float floors[13] = float[13](0.,88.,168.,246.,326.,406.,492.,577.,664.,752.,841.,930.,1024.);
  const vec3 offices[12] = vec3[12](
    vec3(0,11,16), vec3(2,8,13), vec3(1,8,16), vec3(6,12,16),
    vec3(2,8,16), vec3(1,6,12), vec3(0,11,16), vec3(1,6,16),
    vec3(3,8,16), vec3(6,12,16), vec3(0,8,16), vec3(3,10,16)
  );
#endif

vec3 officeGlass(vec2 uv, vec3 n, vec3 eye, sampler2D atlas, vec3 up) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 cell = uv * grid;
  vec2 pixel = max(fwidth(cell), vec2(.0001));
  float distanceToEye = length(eye);
  float detail = 1. - smoothstep(45., 110., distanceToEye);
  if (detail <= 0. || abs(dot(up,n)) > .5) return textureGrad(atlas,uv,dx,dy).rgb;

  vec3 ray = -eye / max(distanceToEye,.001);
  float facing = max(.08, -dot(ray,n));
  vec2 direction = vec2(dot(ray,cross(up,n)), dot(ray,up));
  vec2 slope = direction / (facing * vBaySize);
  vec2 bay = mod(floor(cell),grid), p = fract(cell);
  vec2 room = p;
  float span = 1.;
  float depth = .94;
  #ifndef PAIRED_WINDOWS
    int row = int(bay.y);
    vec3 offsets = bay.x - offices[row];
    vec3 inside = step(vec3(0.),offsets) - step(vec3(3.),offsets);
    span += 2. * dot(inside,vec3(1.));
    room.x += dot(offsets, inside);
    depth = span > 1. ? 1.08 : .19;
  #endif

  // Keep the frame at the outer wall. Clip the interior at the first
  // jamb, ceiling or floor, so a glancing ray cannot enter the next room.
  vec2 farEdge = step(vec2(0.),slope) * vec2(span,1.);
  vec2 bounds = abs(farEdge - room) / max(abs(slope),vec2(.0001));
  float hit = min(depth, min(bounds.x,bounds.y));
  vec2 roomHit = clamp(room + slope * hit, vec2(.015), vec2(span,1.)-.015);
  vec2 back = bay + p - room + roomHit;
  vec2 sampleUV;
  #ifdef PAIRED_WINDOWS
    sampleUV = (bay + mix(vec2(.077,.22),vec2(.954,.953),clamp(back-bay,0.,1.))) / grid;
  #else
    // Omit the frame pixels in the source since a stationary frame is
    // drawn below. The artwork varies a little in height on each floor.
    float y = mix(floors[row]+3., floors[row+1]-3., clamp(back.y-bay.y,0.,1.));
    float x = floor(back.x) + mix(.046,.954,fract(back.x));
    sampleUV = vec2(x / grid.x, y / 1024.);
  #endif
  vec3 interior = textureGrad(atlas,sampleUV,dx,dy).rgb;
  float side = 1. - smoothstep(.96,1.,hit/depth);
  float ceiling = step(bounds.y,bounds.x) * step(0.,slope.y);
  vec3 reveal = vec3(.024,.043,.074) * (.25 + .75 * hit/depth);
  reveal += interior * (.22 + .38 * ceiling);
  // An inset rail catches light along the inside of the ceiling.
  float cove = 1. - smoothstep(.015,.05 + pixel.y,abs(hit-.32));
  reveal += ceiling * cove * (vec3(.047,.068,.093) + interior * .68);
  interior = mix(interior, reveal, side);

  // The reflected skyline slides in the glass independently of the room.
  float grazing = 1. - facing;
  vec2 skyUV = vec2(.42,.52) + direction * vec2(.34,-.43);
  vec3 skyline = textureGrad(atlas,skyUV,dx*2.,dy*2.).rgb;
  interior += (.034 + .16 * grazing*grazing) * (skyline + vec3(.027,.063,.13));

  vec2 edge = min(p,1.-p);
  #ifdef PAIRED_WINDOWS
    edge.x = min(edge.x,abs(p.x-.5));
    // Opaque sill below the double glazing.
    float sill = 1. - smoothstep(.103-pixel.y*.5,.103+pixel.y*.5,p.y);
    interior = mix(interior,vec3(.012,.024,.044)+.025*skyline,sill);
  #endif
  vec2 frame = vec2(.039,.075) / vBaySize;
  vec2 aperture = smoothstep(frame-pixel*.5,frame+pixel*.5,edge);
  vec2 rim = smoothstep(frame-pixel*.5,frame+pixel*.5,edge+.016/vBaySize);
  vec3 metal = vec3(.006,.013,.024) + vec3(.08,.14,.21) * (rim.x*rim.y-aperture.x*aperture.y);
  vec3 windowColor = mix(metal,interior,aperture.x*aperture.y);
  if (detail < 1.) windowColor = mix(textureGrad(atlas,uv,dx,dy).rgb,windowColor,detail);
  return windowColor;
}
`
