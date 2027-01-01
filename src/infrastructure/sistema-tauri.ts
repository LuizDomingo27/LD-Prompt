/** Janela e recursos do sistema, pelos módulos do Tauri. */

import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { openUrl } from '@tauri-apps/plugin-opener';
import type { ArquivosSoltos, Janela, Sistema } from '@/services/portas';
import { fontesInstaladas, medidorDoNavegador } from './fontes';

const TEMA_ESCURO = matchMedia('(prefers-color-scheme: dark)');
const PROTOCOLOS_PERMITIDOS = new Set(['http:', 'https:']);

/** O que o Tauri responde quando há só imagem, ou nada, na área de transferência. */
const SEM_TEXTO = 'not available in the requested format';

export class SistemaTauri implements Sistema {
  private fontes: string[] | undefined;

  async lerAreaDeTransferencia() {
    try {
      return await readText();
    } catch (erro) {
      if (String(erro).includes(SEM_TEXTO)) return '';
      throw new Error(`Falha ao ler a área de transferência: ${String(erro)}`, { cause: erro });
    }
  }

  escreverAreaDeTransferencia(texto: string) {
    return writeText(texto);
  }

  async abrirLink(url: string) {
    // O Tauri confere de novo, em `capabilities/terminal.json`.
    if (PROTOCOLOS_PERMITIDOS.has(URL.parse(url)?.protocol ?? '')) await openUrl(url);
  }

  fontesInstaladas() {
    this.fontes ??= fontesInstaladas(medidorDoNavegador());
    return this.fontes;
  }

  temaEscuro() {
    return TEMA_ESCURO.matches;
  }

  aoMudarTemaDoSistema(ouvinte: () => void) {
    TEMA_ESCURO.addEventListener('change', ouvinte);
  }
}

export class JanelaTauri implements Janela {
  private readonly janela = getCurrentWindow();

  definirTitulo(titulo: string) {
    return this.janela.setTitle(titulo);
  }

  minimizar() {
    return this.janela.minimize();
  }

  alternarMaximizada() {
    return this.janela.toggleMaximize();
  }

  async alternarTelaCheia() {
    await this.janela.setFullscreen(!(await this.janela.isFullscreen()));
  }

  fechar() {
    return this.janela.close();
  }

  destruir() {
    return this.janela.destroy();
  }

  async aoPedirFechamento(ouvinte: () => void) {
    await this.janela.onCloseRequested((evento) => {
      evento.preventDefault();
      ouvinte();
    });
  }

  focar() {
    return this.janela.setFocus();
  }

  async aoSoltarArquivos(ouvinte: (arquivos: ArquivosSoltos) => void) {
    await getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type !== 'drop' || payload.paths.length === 0) return;
      const { paths, position } = payload;
      // O GTK já informa a posição na escala da página, embora o Tauri a chame de física.
      const noWindows = navigator.userAgent.includes('Windows');
      const ponto = noWindows ? position.toLogical(devicePixelRatio) : position;
      ouvinte({ caminhos: paths, ponto });
    });
  }
}
