/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Served from https://bobeic.github.io/<repo name>/ in production. The Pages workflow
// passes BASE_PATH from the repo name, so renaming the repo doesn't break the site.
const base = process.env.BASE_PATH ?? (process.env.NODE_ENV === 'production' ? '/music-learning-lab/' : '/')

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Music Learning Lab',
        short_name: 'Music Lab',
        description: 'Guitar and singing: lessons, tuner, pitch exercises and daily practice',
        theme_color: '#2e1d12',
        background_color: '#fbf8f4',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'] },
    }),
  ],
  test: { environment: 'node' },
})
