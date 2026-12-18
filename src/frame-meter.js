// Count every draw, including offscreen passes and both eyes. Time CPU
// submission separately from actual presentation cadence. Read occasional
// GPU queries asynchronously so the meter never waits for the GPU.
export class FrameMeter {
  constructor(renderer) {
    this.info = renderer.info
    this.info.autoReset = false
    this.gl = renderer.getContext()
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.reset()
  }
  reset() {
    this.frames = this.cpu = this.calls = this.triangles = this.gpu = this.samples = 0
  }
  begin(measureGPU) {
    this.info.reset()
    this.start = performance.now()
    const { gl, ext } = this
    if (!ext) return
    if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        this.gpu += gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6
        this.samples++
      }
      gl.deleteQuery(this.query)
      this.query = null
    }
    if (measureGPU && !this.query && this.frames % 7 === 0) {
      this.query = gl.createQuery()
      if (this.query) {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query)
        this.active = true
      }
    }
  }
  end() {
    if (this.active) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
      this.active = false
    }
    this.cpu += performance.now() - this.start
    this.calls += this.info.render.calls
    this.triangles += this.info.render.triangles
    this.frames++
  }
  report() {
    if (!this.frames) return ''
    const parts = ['CPU ' + (this.cpu / this.frames).toFixed(1) + ' ms']
    if (this.samples) parts.push('GPU ' + (this.gpu / this.samples).toFixed(1) + ' ms')
    parts.push(
      Math.round(this.calls / this.frames) + ' draws',
      Math.round(this.triangles / this.frames / 1000) + 'k triangles',
    )
    this.reset()
    return parts.join('   ·   ')
  }
}
