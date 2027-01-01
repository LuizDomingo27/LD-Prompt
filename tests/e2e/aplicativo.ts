import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { glob, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  test as base,
  chromium,
  expect,
  type Browser,
  type Locator,
  type Page,
} from '@playwright/test';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import type { Configuracoes } from '@/domain/contrato/Configuracoes';

export const EXECUTAVEL = join(import.meta.dirname, '../../src-tauri/target/debug/ld-prompt.exe');

/** O Windows marca assim os programas abertos como administrador. Na esteira, todos são. */
const NIVEL_DE_ADMINISTRADOR = 'S-1-16-12288';
export const ADMINISTRADOR =
  process.platform === 'win32' &&
  // O Git Bash tem outro `whoami`, que não conhece esta opção.
  execFileSync(`${process.env['SystemRoot']}/System32/whoami.exe`, ['/groups']).includes(
    NIVEL_DE_ADMINISTRADOR,
  );
const ARQUIVO_DE_LOG = ADMINISTRADOR ? 'ld-prompt-administrador.log' : 'ld-prompt.log';

/** O texto fica na página, onde o teste o lê, em vez de ser desenhado pela placa. */
const SEM_PLACA_DE_VIDEO = '--disable-3d-apis';

export interface Aplicativo {
  readonly pagina: Page;
  readonly processo: ChildProcess;
  readonly pasta: string;
  /** Texto visível do painel. */
  readonly tela: (posicao?: number) => Locator;
  readonly digitar: (texto: string) => Promise<void>;
  readonly configuracaoSalva: () => Promise<Configuracoes>;
  readonly log: () => Promise<string>;
}

interface Opcoes {
  /** Trocado por cima da configuração de fábrica. */
  readonly ajustes: Partial<Configuracoes>;
  readonly argumentosNavegador: string;
  /** O que vem depois do nome do programa na linha de comando. */
  readonly argumentos: readonly string[];
}

/** A porta que o WebView escolheu. Ele a grava na pasta de dados, seja ela a do teste ou a padrão. */
async function enderecoDoWebview(pasta: string): Promise<string> {
  const dados = '{webview*,casa/AppData/Local/*}/EBWebView/DevToolsActivePort';
  for await (const arquivo of glob(dados, { cwd: pasta })) {
    const [porta] = (await readFile(join(pasta, arquivo), 'utf8')).split('\n');
    return `http://127.0.0.1:${porta}`;
  }
  throw new Error('o WebView não abriu a porta dos testes');
}

/** Tenta até o WebView terminar de abrir. */
async function conectarAoWebview(pasta: string): Promise<Browser> {
  let navegador: Browser | undefined;
  await expect(async () => {
    navegador = await chromium.connectOverCDP(await enderecoDoWebview(pasta));
  }).toPass({ timeout: 30_000 });
  return navegador!;
}

/** Pasta de usuário de mentira: o PowerShell grava nela o histórico do que o teste digita. */
async function criarCasa(pasta: string): Promise<string> {
  const casa = join(pasta, 'casa');
  // O WebView não abre sem a pasta `Local`.
  for (const dados of ['Roaming', 'Local']) {
    await mkdir(join(casa, 'AppData', dados), { recursive: true });
  }
  return casa;
}

/** Pasta temporária que some no fim, mesmo que o teste falhe. */
export async function emPastaTemporaria(usar: (pasta: string) => Promise<void>): Promise<void> {
  const pasta = await mkdtemp(join(tmpdir(), 'ld-prompt-e2e-'));
  try {
    await usar(pasta);
  } finally {
    // O WebView solta os arquivos da pasta um instante depois de o aplicativo sair.
    await rm(pasta, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

/** Processo do WebView, que não é o do aplicativo. */
async function processoDoWebview(navegador: Browser): Promise<number> {
  const sessao = await navegador.newBrowserCDPSession();
  const { processInfo } = await sessao.send('SystemInfo.getProcessInfo');
  return processInfo.find(({ type }) => type === 'browser')!.id;
}

function estaVivo(processo: number): boolean {
  try {
    // O sinal 0 só pergunta.
    return process.kill(processo, 0);
  } catch {
    return false;
  }
}

export interface Abertura {
  readonly pasta: string;
  readonly executavel?: string;
  readonly argumentos?: readonly string[];
  readonly argumentosNavegador?: string;
  readonly ambiente?: Readonly<Record<string, string>>;
}

export interface Aberto {
  readonly navegador: Browser;
  readonly processo: ChildProcess;
  /** Chama o programa outra vez, com o mesmo ambiente. */
  readonly chamarDeNovo: (argumentos: readonly string[]) => ChildProcess;
}

/** Abre o programa sem alcançar os dados da pessoa e o encerra no fim. */
export async function comAplicativoAberto(
  abertura: Abertura,
  usar: (aberto: Aberto) => Promise<void>,
): Promise<void> {
  const { pasta, executavel = EXECUTAVEL, argumentos = [], ambiente = {} } = abertura;
  if (!existsSync(executavel)) throw new Error('Compile antes: npm run build:e2e');
  const navegacao = abertura.argumentosNavegador ?? SEM_PLACA_DE_VIDEO;
  const env = {
    ...process.env,
    USERPROFILE: await criarCasa(pasta),
    // O WebView ignora a variável em programas de administrador. Neles, a esteira usa o registro.
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=0 ${navegacao}`,
    ...ambiente,
  };
  // No Windows, `detached` abre o programa com o Ctrl+C desligado, como fazem alguns lançadores.
  const chamar = (pedidos: readonly string[]) =>
    spawn(executavel, pedidos, { detached: true, env, stdio: 'ignore' });
  const processo = chamar(argumentos);
  let webview: number | undefined;
  try {
    const navegador = await conectarAoWebview(pasta);
    webview = await processoDoWebview(navegador);
    await usar({ navegador, processo, chamarDeNovo: chamar });
    await navegador.close();
  } finally {
    if (processo.exitCode === null) {
      processo.kill();
      await once(processo, 'exit');
    }
    // O WebView termina um instante depois e, até lá, recriaria a pasta que o teste apaga.
    await expect.poll(() => webview !== undefined && estaVivo(webview)).toBe(false);
  }
}

/** Cada teste abre o aplicativo em uma pasta própria, sem tocar na configuração da pessoa. */
export const test = base.extend<{ app: Aplicativo } & Opcoes>({
  ajustes: [{}, { option: true }],
  argumentosNavegador: [SEM_PLACA_DE_VIDEO, { option: true }],
  argumentos: [[], { option: true }],

  app: async ({ ajustes, argumentosNavegador, argumentos }, usar) => {
    await emPastaTemporaria(async (pasta) => {
      const fabrica = configuracoesDeFabrica();
      fabrica.comportamento.perfilPadrao = 'shell:cmd';
      const arquivo = join(pasta, 'configuracoes.json');
      await writeFile(arquivo, JSON.stringify({ ...fabrica, ...ajustes }));

      const ambiente = { LDPROMPT_PASTA: pasta };
      const abertura = { pasta, argumentos, argumentosNavegador, ambiente };
      await comAplicativoAberto(abertura, async ({ navegador, processo }) => {
        const contexto = navegador.contexts()[0]!;
        const pagina = contexto.pages()[0] ?? (await contexto.waitForEvent('page'));
        await pagina.locator('.xterm').first().waitFor();
        await usar({
          pagina,
          processo,
          pasta,
          tela: (posicao = 0) => pagina.locator('.xterm-rows').nth(posicao),
          digitar: async (texto) => {
            await pagina.keyboard.type(texto);
          },
          configuracaoSalva: async () =>
            JSON.parse(await readFile(arquivo, 'utf8')) as Configuracoes,
          log: () => readFile(join(pasta, 'logs', ARQUIVO_DE_LOG), 'utf8'),
        });
      });
    });
  },
});

export { expect };
