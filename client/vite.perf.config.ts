// TEMPORARY (performance pass): preview/dev against the throwaway perf API on :4100.
// PERF_PROFILE=1 builds an unminified React profiling build into PERF_PROFILE_OUT (port 4174; keep it outside the repo so ESLint skips it),
// so render counts have component names and fibers carry actualDuration.
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

const profile = process.env.PERF_PROFILE === '1';

export default mergeConfig(
  base,
  defineConfig({
    ...(profile
      ? {
          resolve: { alias: { 'react-dom/client': 'react-dom/profiling' } },
          build: { outDir: process.env.PERF_PROFILE_OUT ?? 'dist-profile', emptyOutDir: true, minify: false },
        }
      : {}),
    server: { port: 5174, strictPort: true, proxy: { '/api': 'http://localhost:4100' } },
    preview: {
      port: profile ? 4174 : 4173,
      strictPort: true,
      proxy: { '/api': 'http://localhost:4100' },
    },
  }),
);
