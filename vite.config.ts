import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Demo app (dev server and static build). The library build lives in vite.lib.config.ts.
export default defineConfig({
  root: 'demo',
  plugins: [react()],
  build: { outDir: '../dist-demo', emptyOutDir: true },
});
