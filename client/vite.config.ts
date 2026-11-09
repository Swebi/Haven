import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { phosphorRegular, phosphorRegularDeps } from './vite-plugins/phosphor-regular';
import { inlineStylesheet, prerenderLanding } from './vite-plugins/prerender-landing';

export default defineConfig({
  plugins: [phosphorRegular(), react(), tailwindcss(), prerenderLanding(), inlineStylesheet()],
  optimizeDeps: {
    rolldownOptions: { plugins: [phosphorRegularDeps] },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      // Pure, dependency-free API modules the in-browser demo shares (data/, lib/calendar, lib/text).
      '@api': path.resolve(import.meta.dirname, '../api/src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
});
