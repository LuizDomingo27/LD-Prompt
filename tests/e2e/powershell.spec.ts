/** O que se espera de uma janela do PowerShell, com o PowerShell de verdade. */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import { ADMINISTRADOR, expect, test, type Aplicativo } from './aplicativo';

test.skip(process.platform !== 'win32', 'O WebKitGTK do Linux não aceita o Playwright.');

const { comportamento } = configuracoesDeFabrica();
test.use({ ajustes: { comportamento: { ...comportamento, perfilPadrao: 'shell:powershell' } } });

test('o que o teste digita não vai para o histórico da pessoa', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('"linha-" + (40 + 2)\r');
  await expect(app.tela()).toContainText('linha-42');
  const gravado = 'AppData/Roaming/Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt';
  await expect.poll(() => readFile(join(app.pasta, 'casa', gravado), 'utf8')).toContain('linha-');
});

test('fechar a janela encerra o shell', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('"pid-" + $PID + "-fim"\r');
  await expect(app.tela()).toContainText(/pid-\d+-fim/);
  const pid = Number(/pid-(\d+)-fim/.exec((await app.tela().textContent()) ?? '')?.[1]);
  await app.pagina.getByRole('button', { name: 'Fechar janela' }).click();
  await expect.poll(() => app.processo.exitCode).toBe(0);
  await expect(() => {
    expect(() => process.kill(pid, 0)).toThrow('ESRCH');
  }).toPass();
});

test('o título diz quando a janela é de administrador', async ({ app }) => {
  const titulo = app.pagina.getByRole('banner');
  await expect(titulo).toContainText('@');
  await expect(titulo).toContainText(ADMINISTRADOR ? /^Administrador: / : /^(?!Administrador)/);
  await app.pagina.getByRole('menuitem', { name: 'Arquivo' }).click();
  const oferta = app.pagina.getByRole('menuitem', { name: 'Nova janela como administrador' });
  await expect(oferta).toHaveCount(ADMINISTRADOR ? 0 : 1);
});

test('Ctrl+C interrompe um programa, mesmo aberto por quem desligou a tecla', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('ping -t 127.0.0.1\r');
  await expect(app.tela()).toContainText('TTL=');
  await app.pagina.keyboard.press('Control+c');
  // O Ctrl+C descarta o que já foi digitado: espera o segundo prompt.
  await expect(app.tela()).toContainText(/└─[^]*└─/);
  await app.digitar('"livre-" + (40 + 2)\r');
  await expect(app.tela()).toContainText('livre-42');
});

/** Mostra a próxima tecla como o .NET a recebe. */
async function teclar(app: Aplicativo, combinacao: string): Promise<void> {
  await app.digitar('cls; $t = [Console]::ReadKey($true); "tecla=$($t.Modifiers)+$($t.Key);"');
  await expect(app.tela()).toContainText('ReadKey');
  await app.digitar('\r');
  // O comando some da tela quando o `cls` roda. Antes disso, a tecla ficaria com o editor de linha.
  await expect(app.tela()).not.toContainText('ReadKey');
  await app.pagina.keyboard.press(combinacao);
}

test('combinações que um terminal comum confunde chegam inteiras', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  for (const [combinacao, recebida] of [
    ['Shift+Enter', 'Shift+Enter'],
    ['Control+Enter', 'Control+Enter'],
    ['Control+Shift+Enter', 'Shift, Control+Enter'],
    ['Control+Tab', 'Control+Tab'],
    ['Control+Shift+Tab', 'Shift, Control+Tab'],
    ['Control+Space', 'Control+Spacebar'],
    ['Control+Alt+k', 'Alt, Control+K'],
    ['Control+1', 'Control+D1'],
  ] as const) {
    await teclar(app, combinacao);
    await expect(app.tela(), combinacao).toContainText(`tecla=${recebida};`);
  }
});

test('Shift+Enter continua o comando na linha de baixo', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('$a = 40');
  await app.pagina.keyboard.press('Shift+Enter');
  await expect(app.tela()).toContainText('>>');
  await app.digitar('"soma-" + ($a + 2)\r');
  await expect(app.tela()).toContainText('soma-42');
});

test.describe('aberto em uma pasta', () => {
  test.use({
    // eslint-disable-next-line no-empty-pattern -- o Playwright exige este formato
    argumentos: async ({}, usar) => {
      const pasta = await mkdtemp(join(tmpdir(), "ld-prompt e2e d'água "));
      // O Explorer acrescenta `\.` para a barra de `C:\` não engolir a aspa.
      await usar([`${pasta}\\.`]);
      await rm(pasta, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    },
  });

  test('todas as abas da janela começam nela', async ({ app }) => {
    for (const painel of [0, 1]) {
      await expect(app.tela(painel)).toContainText("ld-prompt e2e d'água");
      if (painel === 0) await app.pagina.keyboard.press('Control+Shift+R');
    }
  });
});

test.describe('aberto em uma pasta que não existe', () => {
  test.use({ argumentos: ['C:\\nao\\existe'] });

  test('avisa e começa na pasta da pessoa', async ({ app }) => {
    await expect(app.pagina.getByRole('status').getByText('C:\\nao\\existe')).toBeVisible();
    await expect(app.tela()).toContainText('└─');
  });
});
