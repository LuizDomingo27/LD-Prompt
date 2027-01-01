import { defineConfig } from '@playwright/test';

/** Cada projeto apaga a própria pasta ao começar; juntos, um levaria as evidências do outro. */
const RESULTADOS = 'tests/e2e/resultados';

/** Usa o aplicativo compilado e os shells de verdade. Compile antes com `npm run build:e2e`. */
export default defineConfig({
  projects: [
    { name: 'aplicativo', testDir: 'tests/e2e', outputDir: `${RESULTADOS}/aplicativo` },
    // Instala o programa e move o mouse: um teste por vez, e só quando pedido.
    {
      name: 'maquina',
      testDir: 'tests/maquina',
      outputDir: `${RESULTADOS}/maquina`,
      workers: 1,
      fullyParallel: false,
    },
  ],
  timeout: 45_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  reporter: [['list']],
});
