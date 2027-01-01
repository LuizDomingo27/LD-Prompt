import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import { EXECUTAVEL, expect, test } from './aplicativo';

test.skip(process.platform !== 'win32', 'O WebKitGTK do Linux não aceita o Playwright.');

test('CMD abre com o prompt do Kali, executa e mostra o título', async ({ app }) => {
  await expect(app.tela()).toContainText('㉿');
  await expect(app.tela()).toContainText('└─');
  await app.digitar('echo soma-%OS%\r');
  await expect(app.tela()).toContainText('soma-Windows_NT');
  await expect(app.pagina.getByRole('banner')).toContainText('@');
});

test('abas e painéis têm shells separados', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('set ONDE=primeiro\r');
  await app.pagina.keyboard.press('Control+Shift+R');
  await expect(app.tela(1)).toContainText('└─');
  await app.digitar('echo [%ONDE%]\r');
  await expect(app.tela(1)).toContainText('[%ONDE%]');
  await app.pagina.keyboard.press('Alt+ArrowLeft');
  await app.digitar('echo [%ONDE%]\r');
  await expect(app.tela(0)).toContainText('[primeiro]');

  await app.pagina.keyboard.press('Control+Shift+T');
  await expect(app.pagina.getByRole('tab')).toHaveCount(2);
  await app.pagina.keyboard.press('Control+Shift+W');
  await expect(app.pagina.getByRole('tablist')).toBeHidden();
});

test('uma saída enorme chega inteira e a janela continua respondendo', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('for /L %i in (1,1,20000) do @echo linha %i de um texto comprido\r');
  await app.pagina.getByRole('menuitem', { name: 'Editar' }).click();
  await expect(app.pagina.getByRole('menuitem', { name: /Preferências/ })).toBeVisible();
  await app.pagina.keyboard.press('Escape');
  await expect(app.tela()).toContainText('linha 20000 de', { timeout: 40_000 });
});

test('a preferência muda a tela e fica salva no disco', async ({ app }) => {
  await app.pagina.keyboard.press('Control+,');
  await app.pagina.getByText('Dracula', { exact: true }).click();
  await expect(app.pagina.locator('html')).toHaveCSS('color', 'rgb(248, 248, 242)');
  await expect(async () => {
    expect((await app.configuracaoSalva()).aparencia.temaId).toBe('dracula');
  }).toPass();
});

test('o Rust recusa servidor perigoso e a tela aponta o campo', async ({ app }) => {
  await app.pagina.keyboard.press('Control+,');
  await app.pagina.getByRole('tab', { name: 'Servidores SSH' }).click();
  await app.pagina.getByRole('button', { name: 'Adicionar servidor' }).click();
  await app.pagina.getByRole('textbox', { name: 'Nome' }).fill('Teste');
  await app.pagina.getByRole('textbox', { name: 'Usuário' }).fill('ana');
  const host = app.pagina.getByRole('textbox', { name: 'Host' });
  await host.fill('-oProxyCommand=calc');
  await app.pagina.getByRole('button', { name: 'Salvar servidor' }).click();
  await expect(host).toHaveAttribute('aria-invalid', 'true');
  expect((await app.configuracaoSalva()).servidores).toEqual([]);
});

test.describe('SSH sem servidor', () => {
  // 127.0.0.1:1 recusa a conexão na hora, sem sair da máquina.
  const servidor = { id: 's1', nome: 'Fora do ar', usuario: 'ana', host: '127.0.0.1' };
  const { comportamento } = configuracoesDeFabrica();
  test.use({
    ajustes: {
      servidores: [{ ...servidor, porta: 1, chave: null }],
      comportamento: { ...comportamento, perfilPadrao: 'ssh:s1' },
    },
  });

  test('mantém a mensagem do ssh e oferece reabrir', async ({ app }) => {
    await expect(app.pagina.getByText('A conexão terminou (código 255).')).toBeVisible();
    await expect(app.tela()).toContainText('127.0.0.1');
    await expect(app.pagina.getByRole('button', { name: 'Reabrir' })).toBeVisible();
  });
});

test('sair do último shell fecha o aplicativo', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  await app.digitar('exit\r');
  await expect.poll(() => app.processo.exitCode).toBe(0);
  expect(await app.log()).toMatch(/sessao=1 encerrada codigo=0 duracao=\d+s/);
});

test('fechar um painel encerra o shell sem registrar falha', async ({ app }) => {
  await app.pagina.keyboard.press('Control+Shift+R');
  await expect(app.tela(1)).toContainText('└─');
  await app.pagina.keyboard.press('Control+Shift+E');
  await expect.poll(app.log).toContain('sessao=2 encerrada');
  expect(await app.log()).not.toContain('WARN');
});

test('colar sem o atalho também pergunta antes de executar várias linhas', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  // Simula o Shift+Insert sem ler nem trocar a área de transferência da pessoa.
  await app.pagina.locator('.xterm-helper-textarea').evaluate((campo) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'echo um\necho dois');
    campo.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  });
  await expect(app.pagina.getByRole('dialog', { name: 'Colar 2 linhas?' })).toBeVisible();
  await expect(app.tela()).not.toContainText('echo um');
});

test('sem poder gravar na pasta, termina com erro em vez de travar', async ({ app }) => {
  const ocupada = join(app.pasta, 'um-arquivo');
  await writeFile(ocupada, '');
  const env = { ...process.env, LDPROMPT_PASTA: ocupada };
  const processo = spawn(EXECUTAVEL, { env, stdio: 'ignore' });
  await once(processo, 'exit');
  expect(processo.exitCode).toBe(1);
});

interface PaginaDeTeste extends Window {
  abertos: string[];
  __TAURI_INTERNALS__: { invoke: (comando: string, argumentos?: object) => Promise<unknown> };
}

/**
 * Troca o comando que abre o navegador por uma lista. A troca é feita na página: a interceptação do
 * Playwright derruba as outras chamadas ao Rust que estiverem em andamento.
 */
async function interceptarLinks(pagina: Page): Promise<() => Promise<string[]>> {
  const abertos = () => pagina.evaluate(() => (window as unknown as PaginaDeTeste).abertos);
  await pagina.evaluate(async () => {
    const janela = window as unknown as PaginaDeTeste;
    const original = window.fetch.bind(window);
    janela.abertos = [];
    window.fetch = (endereco, opcoes) => {
      if (typeof endereco !== 'string' || !endereco.includes('open_url'))
        return original(endereco, opcoes);
      const { url } = JSON.parse(opcoes?.body as string) as { url: string };
      janela.abertos.push(url);
      const headers = { 'Tauri-Response': 'ok', 'content-type': 'application/json' };
      return Promise.resolve(new Response('null', { headers }));
    };
    // Prova que a troca funciona com um endereço que o Rust recusaria de qualquer forma.
    await janela.__TAURI_INTERNALS__.invoke('plugin:opener|open_url', { url: 'file:///teste' });
  });
  expect(await abertos()).toEqual(['file:///teste']);
  return abertos;
}

test('mostra para onde vai um link disfarçado e só o abre com Ctrl', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  const escape = String.fromCharCode(27);
  const arquivo = join(app.pasta, 'link.txt');
  const link = `${escape}]8;;https://falso.test/entrar${escape}\\meu-banco${escape}]8;;${escape}\\`;
  await writeFile(arquivo, `${link}\r\n`);
  await app.digitar(`cls & type "${arquivo}"\r`);
  await expect(app.tela()).toContainText('meu-banco');
  const abertos = await interceptarLinks(app.pagina);
  const texto = app.tela().getByText('meu-banco');
  await texto.hover({ force: true });
  await expect(app.pagina.locator('.xterm')).toHaveAttribute('title', 'https://falso.test/entrar');
  await texto.click({ force: true });
  expect(await abertos()).toEqual(['file:///teste']);
  await texto.click({ force: true, modifiers: ['Control'] });
  await expect.poll(abertos).toEqual(['file:///teste', 'https://falso.test/entrar']);
});

test('a página não alcança a rede nem comandos fora da lista', async ({ app }) => {
  const resultado = await app.pagina.evaluate(async () => {
    const { invoke } = (window as unknown as PaginaDeTeste).__TAURI_INTERNALS__;
    const tentar = (chamada: Promise<unknown>) =>
      chamada.then(
        () => 'permitido',
        (erro: unknown) => String(erro),
      );
    return {
      rede: await tentar(fetch('https://exemplo.test/')),
      arquivoLocal: await tentar(
        invoke('plugin:opener|open_url', { url: 'file:///C:/Windows/System32/calc.exe' }),
      ),
      abrirPrograma: await tentar(invoke('plugin:opener|open_path', { path: 'calc.exe' })),
      copiar: await tentar(invoke('plugin:clipboard-manager|write_text', {})),
    };
  });
  expect(resultado.rede).toContain('Failed to fetch');
  expect(resultado.arquivoLocal).toMatch(/not allowed|Not allowed/);
  expect(resultado.abrirPrograma).toContain('not allowed');
  // Sem argumentos de propósito: passa pela permissão sem mexer na área de transferência.
  expect(resultado.copiar).not.toContain('not allowed');
});
