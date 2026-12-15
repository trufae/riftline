import { randomInt } from 'node:crypto'

// Pair one camera tab to one game tab. Only two numbers leave the camera.
// No disk storage. Closing the game invalidates the displayed code.
export function footLink() {
  const links = new Map()
  function setup(server) {
    server.middlewares.use('/__pedals', (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      function finish(status) {
        res.statusCode = status
        res.end()
      }
      const host = req.headers[':authority'] || req.headers.host
      if (
        req.headers.origin &&
        req.headers.origin !== 'https://' + host &&
        req.headers.origin !== 'http://' + host
      )
        return finish(403)
      if (req.method === 'GET' && req.headers.accept === 'text/event-stream') {
        if (links.size >= 16) return finish(429)
        let code
        do {
          code = String(randomInt(10000000, 100000000))
        } while (links.has(code))
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
        res.write('data: ' + JSON.stringify({ code }) + '\n\n')
        const timer = setInterval(() => res.write(': alive\n\n'), 12000)
        links.set(code, res)
        res.on('close', () => {
          clearInterval(timer)
          links.delete(code)
        })
        return
      }
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return finish(400)
      let data = ''
      req.on('data', (chunk) => {
        if (data.length <= 128) data += chunk.toString()
      })
      req.on('end', () => {
        if (data.length > 128) return finish(400)
        let packet
        try {
          packet = JSON.parse(data)
        } catch {
          return finish(400)
        }
        if (!Array.isArray(packet) || packet.length !== 3) return finish(400)
        const [code, gas, brake] = packet,
          target = links.get(code)
        if (!target) return finish(404)
        if (![gas, brake].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) return finish(400)
        if (!target.writableNeedDrain) target.write('data: ' + JSON.stringify({ gas, brake }) + '\n\n')
        finish(204)
      })
    })
  }
  return { name: 'riftline-foot-link', configureServer: setup, configurePreviewServer: setup }
}
