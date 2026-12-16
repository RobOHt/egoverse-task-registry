import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  // Relative base so the same build works at https://<user>.github.io/<repo>/ and locally.
  base: './',
  plugins: [react()],
  // Data files keep their names across deploys, so their URLs carry the build time to skip stale caches.
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1200 },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
