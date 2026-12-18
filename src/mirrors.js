import * as T from 'three'
import { clamp } from './track.js'
import { group, plane, box, V } from './mesh.js'
import { trigger } from './touch-drive.js'

// Layers 1 and 2 are reserved for WebXR's left and right eye cameras.
export const MIRROR_LAYER = 3

// Put the lens behind the glass at the reflection of the current viewer.
// The glass plane is also the near clip plane. Local +X is camera left.
const turnAround = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)
export function aimMirror(camera, glass, viewer, capture, span, w, h, curvature) {
  capture.copy(viewer)
  glass.worldToLocal(capture)
  const { x, y, z } = capture
  if (z <= 0.045) return false
  // Overscan for the convex edges, stereo separation and head motion
  // while the other mirrors take their turn to refresh.
  const expansion = 1 + 2.45 * capture.length() * curvature
  span.set(w * (0.5 * expansion + (curvature * x ** 2) / z) + 0.062, h * 0.5 * expansion + 0.036)
  camera.position.set(x, y, -z).applyMatrix4(glass.matrixWorld)
  glass.getWorldQuaternion(camera.quaternion).multiply(turnAround)
  camera.near = z
  camera.projectionMatrix.makePerspective(x - span.x, x + span.x, span.y - y, -span.y - y, z, camera.far)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
  return true
}

// Each eye traces its own reflection through the glass every display frame.
// Project the ray through the depth of the last capture so nearby bodywork
// has different parallax from the horizon. One scene pass serves both eyes.
function silverGlass(target, width, height, side) {
  return new T.ShaderMaterial({
    uniforms: {
      highlight: { value: 0 },
      cursor: { value: new T.Vector2() },
      image: { value: target.texture },
      depths: { value: target.depthTexture },
      capture: { value: V(0, 0, 1) },
      span: { value: new T.Vector2() },
      size: { value: new T.Vector2(width / 2, height / 2) },
      curvature: { value: side ? 0.82 : 0.5 },
    },
    vertexShader: `
      varying vec3 observer;
      varying vec2 surface;
      void main(){
        observer=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
        surface=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D image,depths;
      uniform vec3 capture;
      uniform vec2 span,size,cursor;
      uniform float curvature,highlight;
      varying vec3 observer;
      varying vec2 surface;
      vec2 projectGlass(vec2 p){return .5+vec2(-.5,.5)*p/span;}
      void main(){
        // Slight convexity, a rolled silver edge and cool anti-glare coating.
        vec2 q=abs(surface)-size+.009;
        float edge=.009-length(max(q,0.))-min(0.,max(q.x,q.y));
        if(edge<0.) discard;
        vec3 n=normalize(vec3(surface*curvature,1.));
        vec3 ray=reflect(vec3(surface,0.)-observer,n);
        vec2 horizon=capture.xy+capture.z*ray.xy/max(.01,ray.z);
        vec2 hit=horizon;
        for(int i=0;i<3;i++){
          float d=texture2D(depths,projectGlass(hit)).r;
          hit=mix(surface,horizon,d*(1.-capture.z/400.));
        }
        vec2 coord=projectGlass(hit);
        vec3 color=texture2D(image,coord).rgb*vec3(.864,.918,.965);
        float rim=1.-smoothstep(.0004,.002,edge);
        color=mix(color,vec3(.095,.12,.15),rim*.65);
        float border=max(abs(coord.x-.5),abs(coord.y-.5));
        color=mix(color,vec3(.021,.03,.044),smoothstep(.48,.5,border));
        if(highlight>0.){
          vec3 ink=highlight==1. ? vec3(.08,1.,.56) : vec3(1.,.32,.045);
          color=mix(color,ink,highlight*(1.-smoothstep(.002,.005,edge)));
          float d=distance(surface,cursor);
          color=mix(color,vec3(.015),1.-smoothstep(.006,.008,d));
          color=mix(color,ink,1.-smoothstep(.003,.005,d));
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
}

export function mirrors(eye, rearObstructions = []) {
  const views = []
  function add(parent, side, w, h, depth) {
    // Bisect the nominal line to the driver and the desired rearward sightline.
    const rear = (side ? V(side * 0.157, -0.085, 1) : V(0, -0.047, 1)).normalize()
    const pivot = parent.position.clone()
    const home = new T.Euler()
    function fit(height) {
      const normal = V(0, height, 0).sub(pivot).normalize().add(rear).normalize()
      home.set(-Math.asin(normal.y), Math.atan2(normal.x, normal.z), 0, 'YXZ')
      adjust(offset.x, offset.y)
    }
    const target = new T.WebGLRenderTarget(side ? 512 : 640, side ? 256 : 224)
    target.depthTexture = new T.DepthTexture(target.width, target.height)
    const glass = silverGlass(target, w, h, side)
    const face = plane(parent, glass, 0, 0, depth, w, h)
    const cam = new T.PerspectiveCamera(45, 1, 0.1, 400)
    cam.layers.enable(MIRROR_LAYER)
    const { capture, span, curvature } = glass.uniforms
    const offset = new T.Vector2()
    const key = 'rl-mirror-' + side
    try {
      const pair = JSON.parse(localStorage.getItem(key))
      if (pair?.length === 2 && pair.every(Number.isFinite)) offset.fromArray(pair)
    } catch {}
    function adjust(x, y, save = false) {
      offset.set(clamp(x, -0.27, 0.27), clamp(y, -0.18, 0.18))
      parent.rotation.set(home.x + offset.y, home.y + offset.x, 0, 'YXZ')
      parent.position.copy(pivot).add(V(0, 0, -depth).applyQuaternion(parent.quaternion))
      if (save)
        try {
          localStorage.setItem(key, JSON.stringify(offset.toArray()))
        } catch {}
    }
    fit(0)
    views.push({
      fit,
      pivot,
      offset,
      adjust,
      halo: glass.uniforms.highlight,
      cursor: glass.uniforms.cursor.value,
      face,
      target,
      cam,
      side,
      capture: capture.value,
      span: span.value,
      curvature: curvature.value,
      w,
      h,
      age: 100,
      ready: false,
    })
  }
  let seatHeight = 0
  const mirror = group(eye, 0.345, 0.148, -0.604)
  box(mirror, 0x080a0c, 0, 0, 0, 0.316, 0.105, 0.025, 0.012)
  box(mirror, 0x080a0c, 0, 0.088, -0.04, 0.024, 0.143, 0.035)
  add(mirror, 0, 0.297, 0.088, 0.014)
  const paint = new T.MeshStandardMaterial({ color: 0xfd4716, metalness: 0, roughness: 0.51 })
  for (const s of [-1, 1]) {
    const pod = group(eye, 0.346 + s * 1.032, -0.106, -0.535)
    box(pod, paint, 0, 0, -0.021, 0.239, 0.14, 0.132, 0.047)
    box(pod, 0x12141a, 0, 0, 0.047, 0.216, 0.119, 0.024, 0.011)
    box(pod, 0x242631, -s * 0.137, -0.041, -0.021, 0.196, 0.041, 0.067, 0.017)
    add(pod, s, 0.198, 0.101, 0.061)
  }
  const head = V(),
    forward = V(),
    toMirror = V()
  const holds = [null, null],
    previously = [0, 0]
  const ray = new T.Ray(),
    inv = new T.Quaternion(),
    tip = V()
  // Follow the pointer at the original grab distance so rotating the glass
  // never changes the drag reference, even if the ray leaves the mirror.
  function pointer(s, distance) {
    if (!distance) return tip.copy(s.p)
    return tip.set(0, 0, -distance).applyQuaternion(s.ray.orientation).add(s.ray.position)
  }
  function highlight(v, x, y, held) {
    v.cursor.set(clamp(x, 0.009 - v.w / 2, v.w / 2 - 0.009), clamp(y, 0.009 - v.h / 2, v.h / 2 - 0.009))
    v.halo.value = held ? 1 : 0.78
  }
  function grab(samples, gestures, enabled, blocks) {
    for (const v of views) v.halo.value = 0
    for (const [i, s] of samples.entries()) {
      const hand = gestures.hands[i]
      // Capture the button that started the drag. An accelerator already
      // down when the ray crosses the glass must keep driving the car.
      const buttons = s?.buttons
      const down = buttons
        ? Number(!!buttons[1]?.pressed) | (buttons[0]?.pressed || trigger(buttons) ? 2 : 0)
        : Number(!!s?.closed)
      const start = down & ~previously[i]
      previously[i] = down
      const held = holds[i]
      if (held) {
        const { v, origin, offset, distance, button, right, cursor } = held
        if (!(down & button) || !enabled || (distance && !s.ray) || hand !== held.hand) {
          v.adjust(v.offset.x, v.offset.y, true)
          holds[i] = null
          held.hand.target = ''
        } else {
          const delta = pointer(s, distance).sub(origin)
          const dx = delta.dot(right)
          v.adjust(offset.x + dx * 1.25, offset.y - delta.y)
          v.age = 100
          highlight(v, cursor.x + dx, cursor.y + delta.y, true)
          s.mirror = s.closed = true
          s.mirrorTrigger = button === 2
          s.touching = false
        }
        continue
      }
      if (!enabled || !s || hand.target || s.seat || (s.touching && !buttons)) continue
      for (const v of views) {
        if (holds[1 - i]?.v === v) continue
        inv.copy(v.face.parent.quaternion).invert()
        tip.subVectors(s.tip ?? s.p, v.pivot).applyQuaternion(inv)
        let hit =
          Math.abs(tip.x) < v.w / 2 + 0.045 && Math.abs(tip.y) < v.h / 2 + 0.038 && Math.abs(tip.z) < 0.075
        let distance = 0
        if (!hit && s.ray && (buttons || s.p.y > -0.29)) {
          ray.origin.subVectors(s.ray.position, v.pivot).applyQuaternion(inv)
          ray.direction.set(0, 0, -1).applyQuaternion(s.ray.orientation).applyQuaternion(inv)
          if (ray.origin.z > 0 && ray.direction.z < -0.08) {
            distance = -ray.origin.z / ray.direction.z
            ray.at(distance, tip)
            hit = Math.abs(tip.x) < v.w / 2 + 0.028 && Math.abs(tip.y) < v.h / 2 + 0.022
          }
        }
        if (!hit) continue
        // A ray from the lap may cross a menu button on its way to
        // the glass. Leave trigger/pinch to that button, grip to the mirror.
        const blocked = blocks?.(s)
        if (blocked && !buttons) break
        s.mirrorGripOnly = !!blocked
        const button = (start & 1) || (!blocked && (start & 2))
        highlight(v, tip.x, tip.y, !!button)
        if (button) {
          // Project motion across the sightline so a wrist turn also
          // works when pointing almost sideways at the passenger mirror.
          const right = V(-v.pivot.z, 0, v.pivot.x).normalize()
          distance = buttons && s.ray ? Math.max(distance, 0.32) : 0
          const origin = pointer(s, distance).clone()
          holds[i] = { v, origin, offset: v.offset.clone(), distance, hand, button, right, cursor: v.cursor.clone() }
          if (gestures.controller) {
            hand.target = 'mirror'
            gestures.pulse(i, 0.28, 38)
          }
          s.mirror = s.closed = true
          s.mirrorTrigger = button === 2
          s.touching = false
        }
        break
      }
    }
  }
  return {
    grab,
    reset() {
      for (const held of holds) if (held) held.hand.target = ''
      holds.fill(null)
      for (const v of views) {
        v.adjust(0, 0, true)
        v.halo.value = 0
        v.age = 100
      }
    },
    mirror,
    paint,
    reflect(renderer, scene, sky, enabled, pose, height = 0, refresh = true) {
      // Reproject the last capture for both eyes even on a busy frame.
      // Mirror drags and seat changes always get an immediate refresh.
      if (enabled && !refresh && height === seatHeight && !holds.some(Boolean) && views.every(v => v.ready))
        return
      // Never sample the current framebuffer or draw a mirror inside itself.
      for (const v of views) v.face.visible = false
      if (!enabled) return
      // Refit on calibration only. Leaning should still move the reflection.
      if (height !== seatHeight) {
        seatHeight = height
        for (const v of views) {
          v.fit(height)
          v.age = 100
        }
      }
      eye.updateWorldMatrix(true, true)
      head.copy(pose.position).applyMatrix4(eye.matrixWorld)
      forward.set(0, 0, -1).applyQuaternion(pose.quaternion).transformDirection(eye.matrixWorld)
      let view,
        score = -1
      for (const v of views) {
        const facing = toMirror.setFromMatrixPosition(v.face.matrixWorld).sub(head).normalize().dot(forward)
        v.age = Math.min(v.age + 1, 100)
        const priority = v.age * (0.12 + Math.max(0, facing - 0.19) ** 2)
        if (priority > score && facing > 0.23) {
          score = priority
          view = v
        }
      }
      const xr = renderer.xr.enabled,
        last = renderer.getRenderTarget(),
        scale = sky.scale.x
      try {
        if (!view) return
        const { face, capture, span, cam, target, w, h, curvature } = view
        if (!aimMirror(cam, face, head, capture, span, w, h, curvature)) return
        renderer.xr.enabled = false
        sky.scale.setScalar(0.41)
        renderer.setRenderTarget(target)
        // Keep the rear wing and seat backs out of the center sightline.
        if (!view.side) for (const part of rearObstructions) part.visible = false
        renderer.render(scene, cam)
        view.age = 0
        view.ready = true
      } finally {
        for (const part of rearObstructions) part.visible = true
        renderer.setRenderTarget(last)
        sky.scale.setScalar(scale)
        renderer.xr.enabled = xr
        for (const v of views) v.face.visible = v.ready
      }
    },
  }
}
