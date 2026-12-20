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

export default defineConfig({
  base: BASE,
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
