import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import { ADMINISTRADOR, expect, test } from './aplicativo';

test.skip(process.platform !== 'win32', 'O WebKitGTK do Linux não aceita o Playwright.');

const { aparencia } = configuracoesDeFabrica();

/**
 * Problemas de acessibilidade, fora o texto do terminal, que é do programa em execução, e a prévia
 * dos temas, um desenho escondido do leitor de tela.
 */
async function problemas(pagina: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page: pagina })
    .exclude('.xterm')
    .exclude('.previa')
    .analyze();
  return violations.flatMap(({ id, nodes }) => nodes.map((no) => `${id}: ${no.html}`));
}

test('com uma ou duas abas, o terminal vai até o fim da janela', async ({ app }) => {
  const sobra = () =>
    app.pagina.evaluate(
      () => innerHeight - document.querySelector('.area-terminal')!.getBoundingClientRect().bottom,
    );
  expect(await sobra()).toBe(0);
  await app.pagina.keyboard.press('Control+Shift+T');
  await expect(app.pagina.getByRole('tab')).toHaveCount(2);
  expect(await sobra()).toBe(0);
});

for (const temaId of ['kali-dark', 'kali-light']) {
  test.describe(temaId, () => {
    test.use({ ajustes: { aparencia: { ...aparencia, temaId } } });

    test(`${temaId}: telas acessíveis, também em 375 px`, async ({ app }) => {
      const { pagina } = app;
      await pagina.emulateMedia({ reducedMotion: 'reduce' });
      await pagina.setViewportSize({ width: 375, height: 640 });
      await pagina.keyboard.press('Control+Shift+T');
      expect(await problemas(pagina)).toEqual([]);

      await pagina.keyboard.press('Control+,');
      const preferencias = pagina.getByRole('dialog', { name: 'Preferências' });
      for (const secao of ['Aparência', 'Terminal', 'Atalhos', 'Servidores SSH']) {
        await preferencias.getByRole('tab', { name: secao }).click();
        await pagina.waitForTimeout(200);
        expect(await problemas(pagina), secao).toEqual([]);
        const largura = await pagina
          .locator('.preferencias-conteudo')
          .evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth);
        expect(largura, `${secao} não rola para o lado`).toBe(0);
      }
    });
  });
}

test('com movimento reduzido, a janela de preferências não cresce nem desliza', async ({ app }) => {
  await app.pagina.emulateMedia({ reducedMotion: 'reduce' });
  await app.pagina.keyboard.press('Control+,');
  const dialogo = app.pagina.getByRole('dialog', { name: 'Preferências' });
  await expect(dialogo).toBeVisible();
  const transicao = await dialogo.evaluate((elemento) => getComputedStyle(elemento));
  expect(transicao.transitionProperty).not.toContain('transform');
});

test('a segunda janela acompanha as preferências da primeira', async ({ app }) => {
  const abrindo = app.pagina.context().waitForEvent('page');
  await app.pagina.keyboard.press('Control+Shift+N');
  const outra = await abrindo;
  await outra.locator('.xterm').waitFor();
  await app.pagina.keyboard.press('Control+,');
  await app.pagina.getByText('Nord', { exact: true }).click();
  await expect(outra.locator('html')).toHaveCSS('color', 'rgb(216, 222, 233)');
});

test.describe('com placa de vídeo', () => {
  test.skip(ADMINISTRADOR, 'No registro, a opção que desliga a placa vale para todos os testes.');
  test.use({ argumentosNavegador: '' });

  test('desenha pelo WebGL e continua funcionando', async ({ app }) => {
    await expect(app.pagina.locator('.xterm-screen canvas').first()).toBeAttached();
    await app.digitar('exit\r');
    await expect.poll(() => app.processo.exitCode).toBe(0);
  });
});
