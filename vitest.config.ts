import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
      setupFiles: ['tests/apoio/preparar-jsdom.ts'],
      restoreMocks: true,
      // Sem isto, cada falha despeja a página inteira no terminal.
      env: { DEBUG_PRINT_LIMIT: '0' },
      coverage: {
        provider: 'v8',
        include: ['src/**/*.ts'],
        // O xterm.js e a ponte com o Tauri só existem de verdade no WebView: quem os cobre é tests/e2e.
        exclude: [
          'src/main.ts',
          'src/domain/contrato/**',
          'src/infrastructure/emulador-xterm.ts',
          'src/infrastructure/ponte-tauri.ts',
        ],
        thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      },
    },
  }),
);
