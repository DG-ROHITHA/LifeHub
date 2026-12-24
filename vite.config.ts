import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { localDropSignalPlugin } from './vite-drop-signal.ts';

export default defineConfig({
  plugins: [react(), localDropSignalPlugin()],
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
