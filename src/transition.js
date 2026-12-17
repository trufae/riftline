import * as T from 'three'

// Draw in clip space in each eye's own viewport. A world-space plane would
// have parallax and could clip through the driver's face or the side windows.
export class CockpitFade {
  constructor(scene) {
    const material = new T.ShaderMaterial({
      uniforms: { amount: { value: 0 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform float amount; void main() { gl_FragColor = vec4(0., 0., 0., amount); }',
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    this.cover = new T.Mesh(new T.PlaneGeometry(2, 2), material)
    this.cover.frustumCulled = false
    this.cover.renderOrder = 100
    scene.add(this.cover)
    this.reset()
  }
  reset() {
    this.state = ''
    this.time = this.opacity = 0
    this.cover.visible = false
  }
  get active() {
    return !!this.state
  }
  start() {
    if (!this.active) this.state = 'out'
  }
  // Return true exactly once, on the frame AFTER submitting full black.
  step(dt, seated) {
    if (!this.active) return false
    // A long frame building the grid must never skip the fade back in.
    this.time += Math.min(dt, 1 / 30)
    if (this.state === 'out') {
      this.opacity = T.MathUtils.smoothstep(this.time, 0, 0.26)
      if (this.opacity === 1) this.state = 'swap'
    } else if (this.state === 'swap') {
      this.state = 'in'
      this.time = 0
      return true
    } else {
      if (!seated) this.time = 0
      this.opacity = 1 - T.MathUtils.smoothstep(this.time, 0.12, 0.56)
      if (!this.opacity) this.reset()
    }
    return false
  }
  render(renderer, scene, camera) {
    // Only the primary pass gets the fade. Mirrors and cube maps stay clean.
    this.cover.material.uniforms.amount.value = this.opacity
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
