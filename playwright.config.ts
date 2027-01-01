import { defineConfig } from '@playwright/test';

/** Usa o aplicativo compilado e os shells de verdade. Compile antes com `npm run build:e2e`. */
export default defineConfig({
  projects: [
    { name: 'aplicativo', testDir: 'tests/e2e' },
    // Instala o programa e move o mouse: um teste por vez, e só quando pedido.
    { name: 'maquina', testDir: 'tests/maquina', workers: 1, fullyParallel: false },
  ],
  outputDir: 'tests/e2e/resultados',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  reporter: [['list']],
});
