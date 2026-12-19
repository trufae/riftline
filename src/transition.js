import * as T from 'three'

// Draw in clip space in each eye's own viewport. A world-space plane would
// have parallax and could clip through the driver's face or the side windows.
export class CockpitFade {
  constructor(scene) {
    const material = new T.ShaderMaterial({
      uniforms: { amount: { value: 0 }, flag: { value: false }, sweep: { value: false }, reveal: { value: false } },
      vertexShader: `
        varying vec2 point;
        varying float aspect;
        void main() {
          point = uv;
          aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        uniform float amount;
        uniform bool flag, sweep, reveal;
        varying vec2 point;
        varying float aspect;
        void main() {
          if (sweep) {
            // In viewport coordinates the leading edge clears even a portrait
            // frame. Both halves meet at the same solid colour during the cut.
            float x = .84 * point.x + .16 * point.y;
            float edge = (reveal ? 1. - amount : amount) * 1.12 - .06;
            float d = reveal ? x - edge : edge - x;
            float stripe = 1. - smoothstep(.003, .009, abs(d));
            gl_FragColor = vec4(vec3(1.,.11,.013)*stripe, smoothstep(-.05,-.01,d));
            #include <colorspace_fragment>
            return;
          }
          if (!flag) {
            gl_FragColor = vec4(0., 0., 0., amount);
            return;
          }
          // A diagonal wave of squares closes and opens in the same direction.
          vec2 grid = vec2(aspect, 1.) * 10.;
          float fold = point.x * 11. + point.y * 3. - (reveal ? 2. - amount : amount) * 3.;
          vec2 p = point * grid + vec2(0., .32 * sin(fold));
          vec2 cell = floor(p);
          vec2 center = clamp((cell + .5) / grid, 0., 1.);
          float delay = .76 * center.x + .24 * (1. - center.y);
          float size = smoothstep(0., .38, amount * 1.38 - (reveal ? 1. - delay : delay));
          vec2 d = abs(fract(p) - .5);
          float edge = max(d.x, d.y);
          float aa = max(fwidth(edge), .001);
          float alpha = amount >= 1. ? 1. : smoothstep(edge, edge + aa, size * (.5 + aa));
          float shade = .86 + .1 * cos(fold) + .04 * sin(fold * 2.);
          vec3 cloth = mix(vec3(.045,.054,.074), vec3(1.,.98,.93), mod(cell.x + cell.y, 2.));
          gl_FragColor = vec4(cloth * shade, alpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    this.cover = new T.Mesh(new T.PlaneGeometry(2, 2), material)
    this.cover.frustumCulled = false
    this.cover.renderOrder = 1000
    scene.add(this.cover)
    this.reset()
  }
  reset() {
    this.state = ''
    this.kind = ''
    this.time = this.opacity = 0
    this.cover.visible = false
  }
  get active() {
    return !!this.state
  }
  get flag() {
    return this.kind === 'finish'
  }
  get blocking() {
    return this.active && this.kind !== 'circuit'
  }
  start(kind = 'seat') {
    if (this.active) return
    this.kind = kind
    this.state = 'out'
  }
  // A new display has no previous frame to fade out.
  reveal() {
    this.reset()
    this.kind = 'intro'
    this.state = 'in'
    this.opacity = 1
  }
  // Return true exactly once, on the frame AFTER submitting full coverage.
  step(dt, seated, ready = true) {
    if (!this.active) return false
    const circuit = this.kind === 'circuit'
    // A long frame building the grid must never skip the fade back in.
    this.time += Math.min(dt, 1 / 30)
    if (this.state === 'out') {
      this.opacity = this.flag
        ? Math.min(1, this.time / 0.46)
        : T.MathUtils.smoothstep(this.time, 0, circuit ? 0.18 : 0.26)
      if (this.opacity === 1) this.state = 'swap'
    } else if (this.state === 'swap') {
      if (!ready) return false
      this.state = 'in'
      this.time = 0
      return true
    } else {
      if (!seated && !this.flag) this.time = 0
      this.opacity = this.flag
        ? 1 - T.MathUtils.clamp((this.time - 0.1) / 0.54, 0, 1)
        : 1 - T.MathUtils.smoothstep(this.time, circuit ? 0.06 : 0.12, circuit ? 0.32 : 0.56)
      if (!this.opacity) this.reset()
    }
    return false
  }
  render(renderer, scene, camera, motion = true) {
    // Only the primary pass gets the fade. Mirrors and cube maps stay clean.
    const uniforms = this.cover.material.uniforms
    uniforms.amount.value = this.opacity
    uniforms.flag.value = this.flag
    uniforms.sweep.value = this.kind === 'circuit' && motion
    uniforms.reveal.value = this.state === 'in'
    this.cover.visible = this.opacity > 0
    try {
      renderer.render(scene, camera)
    } finally {
      this.cover.visible = false
    }
  }
}

// WebXRManager samples the eye cameras before the game's frame callback.
// The frame in which we re-centre still has the old cameras.
export function seatViewsReady(frame, xr, base) {
  if (!base || base !== xr.getReferenceSpace()) return false
  const views = frame.getViewerPose(base)?.views
  if (!views?.length || views.length !== xr.getCamera().cameras.length) return false
  if (views.length === 1) return views[0].eye === 'none'
  return views.some((v) => v.eye === 'left') && views.some((v) => v.eye === 'right')
}
