import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const PORTA_DESENVOLVIMENTO = 5317;

export default defineConfig({
  clearScreen: false,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: PORTA_DESENVOLVIMENTO, strictPort: true, host: '127.0.0.1' },
  build: { target: 'es2024', assetsInlineLimit: 0, sourcemap: false },
});
