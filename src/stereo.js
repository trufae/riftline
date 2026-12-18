import * as T from 'three'

// Used only for supersampling or when the runtime won't resize its views.
// Keep one normal ArrayCamera render, then resolve into the compositor's
// original viewports. Preserve passthrough alpha and compositor depth.
export class StereoBuffer {
  constructor() {
    this.ports = [new T.Vector4(), new T.Vector4()]
    this.camera = new T.Camera()
    this.scene = new T.Scene()
    this.material = new T.ShaderMaterial({
      uniforms: {
        left: { value: this.ports[0] },
        right: { value: this.ports[1] },
        size: { value: new T.Vector2() },
        views: { value: 2 },
        colorMap: { value: null },
        depthMap: { value: null },
      },
      depthFunc: T.AlwaysDepth,
      blending: T.NoBlending,
      toneMapped: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `
        uniform sampler2D colorMap, depthMap;
        uniform vec4 left, right;
        uniform vec2 size;
        uniform float views;
        void main(){
          vec2 pixel = gl_FragCoord.xy;
          bool second = views > 1. && all(greaterThanEqual(pixel,right.xy))
            && all(lessThan(pixel,right.xy+right.zw));
          vec4 port = second ? right : left;
          vec2 local = (pixel-port.xy)/port.zw;
          if(any(lessThan(local,vec2(0.))) || any(greaterThanEqual(local,vec2(1.)))) discard;
          // Never interpolate a texel from the opposite eye.
          vec2 uv = clamp(local,.5/size,1.-.5/size);
          uv.x = (uv.x + (second ? 1. : 0.)) / views;
          gl_FragColor = texture2D(colorMap,uv);
          gl_FragDepth = texture2D(depthMap,uv).r;
          #include <colorspace_fragment>
        }`,
    })
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  render(renderer, { width, height }, draw) {
    const xr = renderer.xr,
      eyes = xr.getCamera().cameras
    const output = renderer.getRenderTarget()
    const w = width * eyes.length
    if (!this.target) {
      this.target = new T.WebGLRenderTarget(w, height, {
        depthTexture: new T.DepthTexture(w, height, T.UnsignedIntType),
      })
    } else this.target.setSize(w, height)
    const uniforms = this.material.uniforms
    uniforms.colorMap.value = this.target.texture
    uniforms.depthMap.value = this.target.depthTexture
    uniforms.size.value.set(width, height)
    uniforms.views.value = eyes.length
    for (let i = 0; i < eyes.length; i++) {
      this.ports[i].copy(eyes[i].viewport)
      eyes[i].viewport.set(width * i, 0, width, height)
    }
    try {
      renderer.setRenderTarget(this.target)
      draw()
    } finally {
      for (let i = 0; i < eyes.length; i++) eyes[i].viewport.copy(this.ports[i])
      renderer.setRenderTarget(output)
    }
    const enabled = xr.enabled
    try {
      xr.enabled = false
      renderer.render(this.scene, this.camera)
    } finally {
      xr.enabled = enabled
    }
  }
  dispose() {
    this.target?.dispose()
    this.target = null
    this.material.dispose()
    this.quad.geometry.dispose()
  }
}
