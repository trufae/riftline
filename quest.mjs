import { execFileSync } from 'node:child_process'
import { createServer } from 'vite'

import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { execFileSync as execSync } from 'node:child_process'

function getCerts() {
  const hosts = Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address)
  const dir = 'node_modules/.vrcar'
  mkdirSync(dir, { recursive: true })
  const key = dir + '/local.key', cert = dir + '/local.crt'
  if (!existsSync(key) || !existsSync(cert)) {
    execSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-nodes', '-days', '90', '-subj', '/CN=localhost', '-addext', 'subjectAltName=' + ['DNS:localhost', 'IP:127.0.0.1', ...hosts.map((h) => 'IP:' + h)].join(','), '-keyout', key, '-out', cert], { stdio: 'inherit' })
  }
  return { key: readFileSync(key), cert: readFileSync(cert) }
}

const port = 5183
const server = await createServer({ server: { host: '0.0.0.0', port, strictPort: true, https: getCerts() } })
await server.listen()
const url = 'https://localhost:' + port
const adb = (...args) => execFileSync('adb', args, { stdio: 'inherit' })
try {
  adb('reverse', 'tcp:' + port, 'tcp:' + port)
  adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, 'com.oculus.browser')
  console.log('Open Enter VR in Quest Browser. Keep this server running.')
} catch {
  console.warn(
    'Connect an authorized Quest via USB, run adb reverse tcp:5183 tcp:5183 and open ' +
      url +
      ' in Quest Browser.',
  )
}
server.printUrls()
