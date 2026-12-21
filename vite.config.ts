import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const BASE = '/testpoject/'

// Strict CSP for the production build only (the dev server needs inline scripts for HMR).
// GitHub Pages cannot set response headers, so it is delivered as a <meta> tag.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // Leaflet positions tiles/markers with inline styles
  "img-src 'self' data: https://tile.openstreetmap.org",
  "connect-src 'self' https://nominatim.openstreetmap.org https://mapa.ua",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml: () => [{
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend'
    }]
  }
}

// Shown in the status card as "Deployed … · code …". Scheduled snapshot refreshes rebuild too, so the build
// time is the last deploy and the commit identifies the code version.
// Minimal declaration so this config does not need @types/node.
declare const process: { env: Record<string, string | undefined> }
const BUILD_TIME = new Date().toISOString()
const COMMIT_SHA = process.env.GITHUB_SHA?.slice(0, 7) || 'local'

export default defineConfig({
  base: BASE,
  // The settlements list (src/data/places.json, ~1.4 MB, ~370 KB gzip) is one lazily loaded chunk by design.
  build: { chunkSizeWarningLimit: 1500 },
  define: {
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    __COMMIT_SHA__: JSON.stringify(COMMIT_SHA)
  },
  plugins: [
    react(),
    contentSecurityPolicy(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Ukraine Air Alert & Observation Map',
        short_name: 'UA Air Map',
        description: 'Open-data view of Ukrainian alert regions',
        theme_color: '#0b1f3a',
        background_color: '#eef4f8',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }
        ]
      },
      workbox: {
        globIgnores: ['**/alert-snapshot.json'],
        // The SPA shell is served for navigations; the app itself shows offline/stale status.
        navigateFallback: `${BASE}index.html`,
        navigateFallbackDenylist: [/alert-snapshot\.json/, /\/assets\//],
        runtimeCaching: [{
          urlPattern: /\/alert-snapshot\.json/,
          handler: 'NetworkOnly'
        }]
      }
    })
  ],
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']
  }
})
