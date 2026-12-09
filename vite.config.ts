/// <reference types="vitest" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
  },
  server: { host: '0.0.0.0', allowedHosts: ['.e2b.app'], port: 5173 },
  preview: { host: '0.0.0.0', allowedHosts: ['.e2b.app'], port: 4173 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
