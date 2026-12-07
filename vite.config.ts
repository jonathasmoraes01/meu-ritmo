import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite'

function offlineBuild(): Plugin {
  let config: ResolvedConfig

  return {
    name: 'meu-ritmo-offline',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    async closeBundle() {
      const directory = resolve(config.root, config.build.outDir)
      const files = (await readdir(directory, { recursive: true, withFileTypes: true }))
        .filter(entry => entry.isFile())
        .map(entry => resolve(entry.parentPath, entry.name).slice(directory.length + 1).split('\\').join('/'))
        .filter(file => file !== 'sw.js' && !file.endsWith('.map'))
        .sort()
      const hash = createHash('sha256')
      for (const file of files) {
        hash.update(file).update(await readFile(resolve(directory, file)))
      }
      const version = hash.digest('hex').slice(0, 16)
      const urls = files.map(file => file.split('/').map(encodeURIComponent).join('/'))
      await writeFile(resolve(directory, 'sw.js'), `
const PREFIX = 'meu-ritmo-' + self.registration.scope + '-'
const CACHE = PREFIX + ${JSON.stringify(version)}
const files = ${JSON.stringify(urls)}
const resolve = path => new URL(path, self.registration.scope).href
const cachedUrls = new Set(files.map(resolve))
const home = resolve('index.html')
const homePath = new URL(home).pathname

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...cachedUrls].map(url => new Request(url, { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys())
      .filter(key => key.startsWith(PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find(client => client.url.startsWith(self.registration.scope))
    if (existing) return existing.focus()
    return self.clients.openWindow(self.registration.scope)
  })())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return

  if (event.request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === homePath)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(home)) ?? fetch(event.request)))
  } else if (cachedUrls.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(url.href)) ?? fetch(event.request)))
  }
})
`.trimStart())
    },
  }
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/meu-ritmo/',
  plugins: [react(), offlineBuild()],
})
