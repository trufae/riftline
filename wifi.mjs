import { networkInterfaces } from 'node:os'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { preview } from 'vite'
const hosts = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i.family === 'IPv4' && !i.internal)
  .map((i) => i.address)
const dir = 'node_modules/.vrcar'
mkdirSync(dir, { recursive: true })
const key = dir + '/local.key',
  cert = dir + '/local.crt'
if (!existsSync(key) || !existsSync(cert)) {
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-sha256',
      '-nodes',
      '-days',
      '90',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=' + ['DNS:localhost', 'IP:127.0.0.1', ...hosts.map((h) => 'IP:' + h)].join(','),
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'inherit' },
  )
}
const server = await preview({
  preview: {
    host: '0.0.0.0',
    port: 5183,
    strictPort: true,
    https: { key: readFileSync(key), cert: readFileSync(cert) },
  },
})
console.log('Open the network URL from the headset on the same Wi-Fi.')
server.printUrls()
