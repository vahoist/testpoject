import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/testpoject/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'offline.html'],
      manifest: {
        name: 'Ukraine Air Alert & Observation Map',
        short_name: 'UA Air Map',
        description: 'Open-data view of Ukrainian alert regions',
        theme_color: '#0b1f3a',
        background_color: '#eef4f8',
        display: 'standalone',
        start_url: '/testpoject/',
        scope: '/testpoject/',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globIgnores: ['**/alert-snapshot.json'],
        navigateFallback: '/testpoject/offline.html',
        navigateFallbackDenylist: [/^\/testpoject\/(api|assets)/],
        runtimeCaching: [{
          urlPattern: /\/alert-snapshot\.json$/,
          handler: 'NetworkOnly'
        }]
      }
    })
  ]
})
