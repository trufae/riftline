// Run against a local Vite server. The harness is injected into the test
// tab only and the production game never blocks on a GPU readback.
import { chromium } from 'playwright'

const base = process.argv[2] || 'https://127.0.0.1:5183/'
const circuits = process.argv[3] || '012345'
const variants = (process.argv[4] || 'high').split(',')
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
function install() {
  const gl = renderer.getContext()
  const pixel = new Uint8Array(4)
  const render = renderer.render.bind(renderer)
  const info = renderer.info
  const defaults = { ...settings }
  info.autoReset = false
  let totals
  renderer.render = (sc, cam) => {
    const kind =
      cam === camera ? 'main' : renderer.getRenderTarget()?.isWebGLCubeRenderTarget ? 'cube' : 'mirror'
    const { triangles, calls } = info.render
    render(sc, cam)
    if (!totals) return
    const slot = (totals[kind] ??= { triangles: 0, calls: 0 })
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
    frameCount = time = 0
  }
  window.measureGrid = (count) => {
    totals = {}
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
      entry.render(renderer, scene, camera)
      cpu += performance.now() - start
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      ms.push(performance.now() - start)
      calls += info.render.calls
      triangles += info.render.triangles
    }
    const avg = (total) => Math.round(total / count)
    for (const slot of Object.values(totals)) {
      slot.triangles = avg(slot.triangles)
      slot.calls = avg(slot.calls)
    }
    return {
      track: track.name,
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
    await route.fulfill({ response, body: prefix + ';(' + install.toString() + ')()' })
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
      const result = await page.evaluate(() => window.measureGrid(90))
      if (errors.length) throw Error(errors.join('\n'))
      console.log(JSON.stringify({ variant, ...result }))
    }
} finally {
  await browser.close()
}
