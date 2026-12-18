// Run against a local Vite server. The harness is injected into the test
// tab only and the production game never blocks on a GPU readback.
import { chromium } from 'playwright'

const base = process.argv[2] || 'https://127.0.0.1:5183/'
const circuits = process.argv[3] || '012345'
const variants = (process.argv[4] || 'high').split(',')
const width = Number(process.argv[5] || 0)
const options = {
  high: {},
  scenery: { lowScenery: true },
  textures: { lowTextures: true },
  reflections: { reflections: false },
  mirrors: { mirrors: false },
  reduced: { lowScenery: true, lowTextures: true, reflections: false },
}

// Runs in main.js scope, with the game's camera, physics, draw passes and
// opponents. Count the whole frame even when Three renders several views.
function install(eyeWidth) {
  const gl = renderer.getContext()
  const pixel = new Uint8Array(4)
  const render = renderer.render.bind(renderer)
  const info = renderer.info
  const defaults = { ...settings }
  info.autoReset = false
  // Approximate stereo geometry and fill cost on desktop. No headset
  // compositor, tracking, foveation or timewarp is simulated here.
  const height = Math.round((eyeWidth * 2208) / 2064)
  const pair = new T.StereoCamera()
  const main = eyeWidth ? new T.ArrayCamera([pair.cameraL, pair.cameraR]) : camera
  if (eyeWidth) {
    renderer.setSize(2 * eyeWidth, height, false)
    main.matrixAutoUpdate = main.matrixWorldAutoUpdate = false
    main.cameras.forEach((eye, index) => {
      eye.viewport = new T.Vector4(index * eyeWidth, 0, eyeWidth, height)
      eye.layers.mask = camera.layers.mask
    })
  }
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let totals, timers
  renderer.render = (sc, cam) => {
    const kind =
      cam === main ? 'main' : renderer.getRenderTarget()?.isWebGLCubeRenderTarget ? 'cube' : 'mirror'
    const { triangles, calls } = info.render
    const query = timers && ext && gl.createQuery()
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    render(sc, cam)
    if (query) gl.endQuery(ext.TIME_ELAPSED_EXT)
    if (!totals) return
    const slot = (totals[kind] ??= { triangles: 0, calls: 0 })
    if (query) timers.push({ query, slot })
    slot.triangles += info.render.triangles - triangles
    slot.calls += info.render.calls - calls
  }
  window.selectGrid = (i, overrides) => {
    Object.assign(settings, defaults, { lowTextures: false, lowScenery: false }, overrides)
    if (track.id !== i) {
      const builder = buildWorld(scene, tracks[i])
      let step
      do step = builder.next()
      while (!step.done)
      mount(step.value)
    }
    enterCockpit(false)
    if (eyeWidth) {
      camera.aspect = eyeWidth / height
      camera.fov = 95
      camera.updateProjectionMatrix()
      main.projectionMatrix.copy(camera.projectionMatrix)
    }
    frameCount = time = 0
  }
  window.measureGrid = async (count, profile = false) => {
    totals = {}
    timers = profile && ext ? [] : null
    const ms = []
    let cpu = 0,
      calls = 0,
      triangles = 0
    for (let i = 0; i < count; i++) {
      const start = performance.now()
      time += 1 / 90
      frameCount++
      info.reset()
      gameplay(null, 1 / 90)
      renderer.shadowMap.needsUpdate = world.shadows(rig.position, null)
      if (eyeWidth) {
        camera.updateWorldMatrix(true, false)
        main.matrixWorld.copy(camera.matrixWorld)
        main.matrixWorldInverse.copy(camera.matrixWorldInverse)
        pair.update(camera)
        for (const eye of main.cameras) eye.matrixWorldInverse.copy(eye.matrixWorld).invert()
      }
      entry.render(renderer, scene, main)
      cpu += performance.now() - start
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      ms.push(performance.now() - start)
      calls += info.render.calls
      triangles += info.render.triangles
    }
    let gpu = null
    if (timers?.length) {
      // WebGL exposes completed timer results after returning to the event loop.
      const last = timers.at(-1).query
      for (let i = 0; i < 30 && !gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE); i++)
        await new Promise((resolve) => requestAnimationFrame(resolve))
      if (gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        gpu = 0
        for (const { query, slot } of timers) {
          const value = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6 / count
          slot.gpu = (slot.gpu || 0) + value
          gpu += value
        }
      }
      for (const { query } of timers) gl.deleteQuery(query)
      timers = null
    }
    const avg = (total) => Math.round(total / count)
    for (const slot of Object.values(totals)) {
      slot.triangles = avg(slot.triangles)
      slot.calls = avg(slot.calls)
    }
    return {
      track: track.name,
      eyeWidth,
      gpu,
      ms: ms.reduce((a, b) => a + b) / count,
      p95: ms.sort((a, b) => a - b)[Math.ceil(0.95 * count) - 1],
      cpu: cpu / count,
      calls: avg(calls),
      triangles: avg(triangles),
      passes: totals,
    }
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const prefix = source.split('renderer.setAnimationLoop(')[0]
    await route.fulfill({ response, body: prefix + ';(' + install.toString() + ')(' + width + ')' })
  })
  await page.goto(base, { waitUntil: 'networkidle' })
  if (errors.length) throw Error(errors.join('\n'))
  await page.waitForFunction(() => window.selectGrid != null)
  for (const id of circuits)
    for (const variant of variants) {
      if (!options[variant]) throw Error('Unknown variant ' + variant)
      await page.evaluate((args) => window.selectGrid(...args), [Number(id), options[variant]])
      await page.waitForTimeout(500)
      await page.evaluate(() => window.measureGrid(36))
      const result = await page.evaluate(() => window.measureGrid(90, true))
      if (errors.length) throw Error(errors.join('\n'))
      console.log(JSON.stringify({ variant, ...result }))
    }
} finally {
  await browser.close()
}
