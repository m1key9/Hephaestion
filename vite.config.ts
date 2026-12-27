/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        importScripts: ['calendar-sw.js'],
        globIgnores: ['calendar-sw.js'],
        navigateFallbackDenylist: [/\/calendar\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Full-size covers that could not be copied into the database. See openlibrary.ts.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-L\.jpg$/,
            handler: 'CacheFirst',
            options: { cacheName: 'covers', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 200 } },
          },
        ],
      },
      manifest: {
        name: 'Hephaestion',
        short_name: 'Hephaestion',
        description: 'A private daily tracker.',
        theme_color: '#17181a',
        background_color: '#17181a',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
});
