import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { localDropSignalPlugin } from './vite-drop-signal.ts';

export default defineConfig({
  plugins: [
    react(),
    localDropSignalPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'LifeHub',
        short_name: 'LifeHub',
        description:
          'A cozy, private, offline-first personal hub for your planner, documents, books, news, and peer-to-peer transfers.',
        theme_color: '#5b7c65',
        background_color: '#f8f3ec',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Keep precache lean; skip large optional PDF worker until user opens PDFs.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/__drop-signal\//],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    open: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
