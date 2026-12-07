import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const basePath = process.env.VITE_BASE_PATH ?? '/meu-ritmo/'

test('instala o service worker no caminho do Pages e reabre offline', async ({ context, page }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')

  const manifestLink = page.locator('link[rel="manifest"]')
  const manifestUrl = new URL((await manifestLink.getAttribute('href')) ?? '', page.url())
  expect(manifestUrl.pathname).toBe(`${basePath}manifest.webmanifest`)
  const response = await page.request.get(manifestUrl.href)
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest.name).toBe('Meu Ritmo')
  expect(manifest.display).toBe('standalone')
  expect(new URL(manifest.start_url, manifestUrl).pathname).toBe(basePath)
  for (const icon of manifest.icons) {
    const response = await page.request.get(new URL(icon.src, manifestUrl).href)
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toContain('image/png')
  }

  const session = await context.newCDPSession(page)
  const result = await session.send('Page.getInstallabilityErrors')
  expect(result.installabilityErrors).toEqual([])

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: /250\s*ml/i }).first()).toBeVisible()
  await page.getByRole('button', { name: /250\s*ml/i }).first().click()
  await page.reload()
  await expect(page.locator('.water-total')).toHaveText('250 ml')
  await page.evaluate(() => { location.hash = 'saude' })
  await expect(page.getByRole('heading', { level: 1, name: 'Minha saúde' })).toBeVisible()
})

test('ativa uma nova versão e mantém o aplicativo acessível offline', async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Atualização do service worker independe do tamanho da tela.')
  let workerRevision = 1
  const mime: Record<string, string> = {
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.css': 'text/css',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  }
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    const file = pathname.slice(basePath.length) || 'index.html'
    const directory = resolve('dist')
    const target = resolve(directory, file)
    if (!pathname.startsWith(basePath) || !target.startsWith(directory + '/')) {
      response.writeHead(404).end()
      return
    }
    try {
      let body: string | Buffer = await readFile(target)
      if (file === 'sw.js' && workerRevision === 2) {
        body = body.toString().replace(/(const CACHE = PREFIX \+ "[^"]+)"/, '$1-next"')
      }
      response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream')
      response.setHeader('Cache-Control', 'no-store')
      response.end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Servidor de teste sem porta.')
    await page.goto(`http://127.0.0.1:${address.port}${basePath}`)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
    expect(await page.evaluate(() => caches.keys())).toHaveLength(1)
    workerRevision = 2
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      await registration.update()
    })
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state))
      .toBe('installed')
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      registration.waiting?.postMessage('ACTIVATE_UPDATE')
    })
    await expect.poll(() => page.evaluate(() => caches.keys()))
      .toEqual([expect.stringMatching(/-next$/)])
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('button', { name: /250\s*ml/i }).first()).toBeVisible()
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
