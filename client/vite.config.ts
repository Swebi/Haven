import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { phosphorRegular, phosphorRegularDeps } from './vite-plugins/phosphor-regular';

export default defineConfig({
  plugins: [phosphorRegular(), react(), tailwindcss()],
  optimizeDeps: {
    rolldownOptions: { plugins: [phosphorRegularDeps] },
  },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
});
