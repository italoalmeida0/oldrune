import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const serverPort = Number(process.env.PORT || 43594);

export default defineConfig({
  publicDir: 'public',
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    proxy: {
      '/ws': {
        target: `ws://127.0.0.1:${serverPort}`,
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: `http://127.0.0.1:${serverPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        play: resolve(rootDir, 'play.html'),
        wiki: resolve(rootDir, 'wiki.html'),
      },
      output: {
        manualChunks: {
          pixi: ['pixi.js'],
          pixi3d: ['@pixi/3d', '@pixi/3d/extras'],
        },
      },
    },
  },
});
