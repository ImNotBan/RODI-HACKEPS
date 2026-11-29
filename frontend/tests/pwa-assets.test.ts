import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const publicFile = (path: string) => resolve(process.cwd(), 'public', path)

describe('PWA assets', () => {
  it('declares installable raster icons that exist', () => {
    const manifest = JSON.parse(readFileSync(publicFile('manifest.webmanifest'), 'utf8')) as {
      display: string
      start_url: string
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>
    }

    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/')
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sizes: '192x192', type: 'image/png', purpose: 'any' }),
        expect.objectContaining({ sizes: '512x512', type: 'image/png', purpose: 'any' }),
        expect.objectContaining({ sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
      ]),
    )
    for (const icon of manifest.icons) {
      expect(existsSync(publicFile(icon.src.replace(/^\//, '')))).toBe(true)
    }
  })

  it.each([
    ['GET', 'https://demo.test/api'],
    ['GET', 'https://demo.test/api/health'],
    ['POST', 'https://demo.test/upload'],
    ['GET', 'https://demo.test/uploads/customer-photo.jpg'],
    ['GET', 'https://third-party.test/asset.js'],
  ])('does not intercept private or external request %s %s', (method, url) => {
    const listeners = new Map<string, (event: { request: object; respondWith: () => void }) => void>()
    runInNewContext(readFileSync(publicFile('sw.js'), 'utf8'), {
      URL,
      self: {
        location: { origin: 'https://demo.test' },
        addEventListener: (
          name: string,
          listener: (event: { request: object; respondWith: () => void }) => void,
        ) => listeners.set(name, listener),
      },
    })
    let intercepted = false

    listeners.get('fetch')?.({
      request: { method, url, mode: 'cors' },
      respondWith: () => {
        intercepted = true
      },
    })

    expect(intercepted).toBe(false)
  })

  it('precaches the complete Vite shell during the first install', async () => {
    let installPromise: Promise<void> | undefined
    let cachedPaths: string[] = []
    const listeners = new Map<string, (event: { waitUntil: (promise: Promise<void>) => void }) => void>()
    const manifest = {
      'index.html': {
        file: 'assets/index-123.js',
        css: ['assets/index-123.css'],
        assets: ['assets/inter-123.woff2'],
      },
      'src/Scene.tsx': { file: 'assets/Scene-123.js' },
    }

    runInNewContext(readFileSync(publicFile('sw.js'), 'utf8'), {
      URL,
      fetch: async () => ({ ok: true, json: async () => manifest }),
      caches: {
        open: async () => ({
          addAll: async (paths: string[]) => {
            cachedPaths = paths
          },
        }),
      },
      self: {
        location: { origin: 'https://demo.test' },
        addEventListener: (
          name: string,
          listener: (event: { waitUntil: (promise: Promise<void>) => void }) => void,
        ) => listeners.set(name, listener),
      },
    })

    listeners.get('install')?.({ waitUntil: (promise) => (installPromise = promise) })
    await installPromise

    expect(cachedPaths).toEqual(
      expect.arrayContaining([
        '/',
        '/.vite/manifest.json',
        '/assets/index-123.js',
        '/assets/index-123.css',
        '/assets/inter-123.woff2',
        '/assets/Scene-123.js',
      ]),
    )
  })

  it('never persists a same-origin media navigation', async () => {
    let responsePromise: Promise<object> | undefined
    let cacheWrites = 0
    const listeners = new Map<
      string,
      (event: { request: object; respondWith: (promise: Promise<object>) => void }) => void
    >()

    runInNewContext(readFileSync(publicFile('sw.js'), 'utf8'), {
      URL,
      fetch: async () => ({ ok: true }),
      caches: {
        match: async () => undefined,
        open: async () => ({
          put: async () => {
            cacheWrites += 1
          },
        }),
      },
      self: {
        location: { origin: 'https://demo.test' },
        addEventListener: (
          name: string,
          listener: (event: { request: object; respondWith: (promise: Promise<object>) => void }) => void,
        ) => listeners.set(name, listener),
      },
    })

    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://demo.test/uploads/customer-photo.jpg',
        mode: 'navigate',
      },
      respondWith: (promise) => {
        responsePromise = promise
      },
    })
    await responsePromise

    expect(cacheWrites).toBe(0)
  })
})
