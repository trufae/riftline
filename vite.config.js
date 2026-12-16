import { defineConfig } from 'vite'
import { footLink } from './foot-link.mjs'
import { networkInterfaces } from 'node:os'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'

function getCerts() {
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
  return {
    key: readFileSync(key),
    cert: readFileSync(cert),
  }
}

export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [footLink()],
  server: {
    host: '0.0.0.0',
    https: command === 'serve' ? getCerts() : undefined,
  },
  build: {
    rollupOptions: {
      input: mode === 'metavr' ? 'index.html' : ['index.html', 'feet.html'],
      output: { manualChunks: { three: ['three'] } },
    },
  },
}))
