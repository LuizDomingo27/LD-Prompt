/** O que só o Windows de verdade mostra: o instalador e um arquivo arrastado de outro programa. */

import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import {
  ADMINISTRADOR,
  comAplicativoAberto,
  emPastaTemporaria,
  expect,
  test,
} from '../e2e/aplicativo';
import pacote from '../../package.json' with { type: 'json' };

test.skip(process.platform !== 'win32', 'O instalador e o arrastar testados são os do Windows.');

const { comportamento } = configuracoesDeFabrica();
test.use({ ajustes: { comportamento: { ...comportamento, perfilPadrao: 'shell:powershell' } } });

const INSTALADOR = join(
  import.meta.dirname,
  `../../src-tauri/target/debug/bundle/nsis/LD-Prompt_${pacote.version}_x64-setup.exe`,
);
const DESINSTALAR = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LD-Prompt';
const PROGRAMAS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\ld-prompt.exe';
const MENUS = ['Directory', 'Directory\\Background', 'Drive'].map(
  (tipo) => `HKCU\\Software\\Classes\\${tipo}\\shell\\LD-Prompt\\command`,
);

/** Valor padrão de uma chave do registro, ou `undefined` se ela não existir. */
function valorPadrao(chave: string): string | undefined {
  try {
    const saida = execFileSync('reg', ['query', chave, '/ve'], { stdio: 'pipe' }).toString();
    return /REG_SZ\s+(.*?)\r?\n/.exec(saida)?.[1];
  } catch {
    return undefined;
  }
}

function existe(chave: string): boolean {
  try {
    execFileSync('reg', ['query', chave], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

test('o arquivo arrastado de outro programa tem o caminho colado', async ({ app }) => {
  await expect(app.tela()).toContainText('└─');
  const arquivo = join(app.pasta, 'meu arquivo.txt');
  await writeFile(arquivo, '');
  const ponto = await app.pagina.evaluate(() => ({
    x: Math.round((screenX + innerWidth / 2) * devicePixelRatio),
    y: Math.round((screenY + innerHeight / 2) * devicePixelRatio),
  }));
  const roteiro = join(import.meta.dirname, 'soltar-arquivo.ps1');
  const argumentos = ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', roteiro];
  const destino = [arquivo, String(ponto.x), String(ponto.y)];
  const aceito = execFileSync('powershell.exe', [...argumentos, ...destino], { timeout: 20_000 });
  expect(aceito.toString().trim()).toBe('True');
  await expect(app.tela()).toContainText("meu arquivo.txt'");
  await expect.poll(() => app.pagina.evaluate(() => document.hasFocus())).toBe(true);
});

test('aberto de novo em outra pasta, cria a janela no mesmo processo', async () => {
  test.skip(ADMINISTRADOR, 'O administrador tem um processo por abertura.');
  const abertos = execFileSync('tasklist', [
    '/FI',
    'IMAGENAME eq ld-prompt.exe',
    '/NH',
    '/FO',
    'CSV',
  ]);
  if (abertos.includes('ld-prompt'))
    throw new Error('Feche o LD-Prompt antes: ele atenderia o teste.');

  await emPastaTemporaria(async (pasta) => {
    const [primeira, segunda] = [join(pasta, 'primeira'), join(pasta, 'segunda')];
    for (const projeto of [primeira, segunda]) await mkdir(projeto);
    const abertura = { pasta, argumentos: [primeira] };
    await comAplicativoAberto(abertura, async ({ navegador, processo, chamarDeNovo }) => {
      const contexto = navegador.contexts()[0]!;
      const pagina = contexto.pages()[0] ?? (await contexto.waitForEvent('page'));
      await expect(pagina.locator('.xterm-rows')).toContainText('primeira');

      const abrindo = contexto.waitForEvent('page');
      const repetido = chamarDeNovo([segunda]);
      await expect((await abrindo).locator('.xterm-rows')).toContainText('segunda');
      await expect.poll(() => repetido.exitCode).toBe(0);
      expect(processo.exitCode).toBeNull();
      expect(contexto.pages()).toHaveLength(2);
    });
  });
});

test.describe('instalado', () => {
  let destino: string;

  test.beforeAll(async () => {
    if (!existsSync(INSTALADOR)) throw new Error('Compile antes: npm run build:maquina');
    if (existe(DESINSTALAR))
      throw new Error('Desinstale o LD-Prompt antes: o teste o substituiria.');
    destino = await mkdtemp(join(tmpdir(), 'ld-prompt-instalado-'));
    // O NSIS exige `/D=` por último e sem aspas.
    execFileSync(INSTALADOR, ['/S', `/D=${destino}`]);
  });

  test.afterAll(async () => {
    await rm(destino, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  });

  test('entra no menu do Explorer e sai dele ao desinstalar', () => {
    const programa = join(destino, 'ld-prompt.exe');
    for (const menu of MENUS) expect(valorPadrao(menu), menu).toBe(`"${programa}" "%V\\."`);
    expect(valorPadrao(PROGRAMAS)).toBe(programa);

    // Pelo nome, como no Win+R; para o administrador, o Windows não consulta o registro da pessoa.
    const nome = ADMINISTRADOR ? programa : 'ld-prompt';
    // O processo termina antes de abrir a janela.
    const abrir =
      '$aberto = Start-Process $env:NOME -PassThru; $aberto.Path; $aberto | Stop-Process';
    const aberto = execFileSync('powershell.exe', ['-NoProfile', '-Command', abrir], {
      env: { ...process.env, LDPROMPT_PASTA: join(destino, 'dados'), NOME: nome },
    });
    // A pasta temporária da esteira vem no formato curto (`RUNNER~1`).
    const [obtido, esperado] = [aberto.toString().trim(), programa].map((c) =>
      realpathSync.native(c),
    );
    expect(obtido).toBe(esperado);

    // `_?=` faz o desinstalador terminar antes de responder.
    execFileSync(join(destino, 'uninstall.exe'), ['/S', `_?=${destino}`]);
    for (const chave of [...MENUS, PROGRAMAS, DESINSTALAR])
      expect(existe(chave), chave).toBe(false);
    expect(existsSync(programa)).toBe(false);
  });
});
