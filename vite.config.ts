import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    assetsDir: 'app', // keeps assets/ free for game art and its manifest
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: { pixi: ['pixi.js'] } } },
  },
  test: { globals: true, environment: 'node', include: ['tests/**/*.test.ts'] },
});
