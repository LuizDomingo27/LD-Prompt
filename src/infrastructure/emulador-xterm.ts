/** Emulador de terminal com o xterm.js, o mesmo componente do VS Code. */

import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon, type ISearchOptions } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal, type ITerminalOptions } from '@xterm/xterm';
import { sequenciaDoWindows } from '@/domain/teclas-windows';
import type {
  Emulador,
  EstiloEmulador,
  FabricaEmulador,
  OuvintesEmulador,
  Tamanho,
} from '@/services/portas';

const CURSORES = { bloco: 'block', barra: 'bar', sublinhado: 'underline' } as const;
/** `win32-input-mode`: o console pede as teclas no formato do Windows. */
const MODO_TECLAS_WINDOWS = 9001;
const FONTES_RESERVA = '"Cascadia Mono", "DejaVu Sans Mono", monospace';

/** `compilacaoWindows` ajusta a quebra de linhas ao ConPTY daquela versão do Windows. */
export function fabricaDeXterm(compilacaoWindows: number | null): FabricaEmulador {
  return (estilo, ouvintes) => new EmuladorXterm(estilo, ouvintes, compilacaoWindows);
}

class EmuladorXterm implements Emulador {
  private readonly terminal: Terminal;
  private readonly ajuste = new FitAddon();
  private readonly busca = new SearchAddon();
  private readonly observador = new ResizeObserver(() => this.ajustarAoEspaco());

  constructor(
    private estilo: EstiloEmulador,
    private readonly ouvintes: OuvintesEmulador,
    compilacaoWindows: number | null,
  ) {
    const abrirLink = (evento: MouseEvent, url: string) => {
      if (evento.ctrlKey) ouvintes.aoAbrirLink(url);
    };
    this.terminal = new Terminal({
      ...opcoesDoEstilo(estilo),
      allowProposedApi: true,
      allowTransparency: true,
      cursorInactiveStyle: 'outline',
      linkHandler: {
        activate: abrirLink,
        // O texto do link é escolhido pelo programa e pode não ser o endereço.
        hover: (_evento, url) => this.mostrarDestino(url),
        leave: () => this.mostrarDestino(''),
      },
      ...(compilacaoWindows !== null && {
        windowsPty: { backend: 'conpty', buildNumber: compilacaoWindows },
      }),
    });
    this.terminal.loadAddon(this.ajuste);
    this.terminal.loadAddon(this.busca);
    this.terminal.loadAddon(new WebLinksAddon(abrirLink));
    this.terminal.onData((texto) => ouvintes.aoDigitar(texto));
    this.terminal.onResize(({ cols, rows }) =>
      ouvintes.aoRedimensionar({ colunas: cols, linhas: rows }),
    );
    this.terminal.onTitleChange((titulo) => ouvintes.aoMudarTitulo(titulo));
    this.atenderTeclasDoWindows();
  }

  montar(elemento: HTMLElement): Tamanho {
    this.terminal.open(elemento);
    this.usarPlacaDeVideo();
    elemento.addEventListener('pointerup', () => {
      const texto = this.selecao();
      if (texto !== '') this.ouvintes.aoSelecionar(texto);
    });
    this.observador.observe(elemento);
    this.ajustarAoEspaco();
    this.carregarFonte();
    return { colunas: this.terminal.cols, linhas: this.terminal.rows };
  }

  escrever(dados: Uint8Array | string, aoDesenhar?: () => void): void {
    this.terminal.write(dados, aoDesenhar);
  }

  colar(texto: string): void {
    this.terminal.paste(texto);
  }

  colagemProtegida(): boolean {
    return this.terminal.modes.bracketedPasteMode;
  }

  aplicarEstilo(estilo: EstiloEmulador): void {
    const trocouFonte = estilo.aparencia.fonte !== this.estilo.aparencia.fonte;
    this.estilo = estilo;
    Object.assign(this.terminal.options, opcoesDoEstilo(estilo));
    this.ajustarAoEspaco();
    if (trocouFonte) this.carregarFonte();
  }

  ajustarAoEspaco(): void {
    // Aba escondida não tem tamanho; ajustar agora deixaria o shell com uma coluna.
    if (this.terminal.element?.offsetParent) this.ajuste.fit();
  }

  focar(): void {
    this.terminal.focus();
  }

  selecao(): string {
    return this.terminal.getSelection();
  }

  selecionarTudo(): void {
    this.terminal.selectAll();
  }

  limpar(): void {
    this.terminal.clear();
  }

  buscar(termo: string, sentido: 'proximo' | 'anterior'): boolean {
    if (termo === '') {
      this.encerrarBusca();
      return false;
    }
    const opcoes = this.opcoesDeBusca();
    return sentido === 'proximo'
      ? this.busca.findNext(termo, opcoes)
      : this.busca.findPrevious(termo, opcoes);
  }

  encerrarBusca(): void {
    this.busca.clearDecorations();
    this.terminal.clearSelection();
  }

  descartar(): void {
    this.observador.disconnect();
    this.terminal.dispose();
  }

  /** Quem liga e desliga o formato de teclas do Windows é o próprio console. */
  private atenderTeclasDoWindows(): void {
    let ligado = false;
    const aoTrocar = (valor: boolean) => (modos: (number | number[])[]) => {
      if (modos.includes(MODO_TECLAS_WINDOWS)) ligado = valor;
      // `false` deixa o xterm.js tratar os outros modos da mesma sequência.
      return false;
    };
    this.terminal.parser.registerCsiHandler({ prefix: '?', final: 'h' }, aoTrocar(true));
    this.terminal.parser.registerCsiHandler({ prefix: '?', final: 'l' }, aoTrocar(false));
    this.terminal.attachCustomKeyEventHandler((evento) => {
      if (!ligado || evento.type !== 'keydown') return true;
      const sequencia = sequenciaDoWindows(evento);
      if (sequencia === undefined) return true;
      evento.preventDefault();
      this.terminal.input(sequencia);
      return false;
    });
  }

  private mostrarDestino(url: string): void {
    if (this.terminal.element) this.terminal.element.title = url;
  }

  /** Sem WebGL, ou se a placa falhar depois, o xterm.js volta sozinho ao desenho comum. */
  private usarPlacaDeVideo(): void {
    const webgl = new WebglAddon();
    webgl.onContextLoss(() => webgl.dispose());
    try {
      this.terminal.loadAddon(webgl);
    } catch {
      webgl.dispose();
    }
  }

  /** A fonte pode terminar de carregar depois de o terminal medir as letras. */
  private carregarFonte(): void {
    const { fonte, tamanhoFonte } = this.estilo.aparencia;
    const estilos = ['', 'bold '].map((peso) =>
      document.fonts.load(`${peso}${tamanhoFonte}px "${fonte}"`),
    );
    void Promise.allSettled(estilos).then(() => {
      if (!this.terminal.element) return;
      this.terminal.options.fontFamily = 'monospace';
      this.terminal.options.fontFamily = familia(this.estilo);
      this.terminal.clearTextureAtlas();
      this.ajustarAoEspaco();
    });
  }

  private opcoesDeBusca(): ISearchOptions {
    const { cores } = this.estilo.paleta;
    const comum = cores['yellow'] ?? '#ffff00';
    const atual = cores['brightYellow'] ?? '#ffaa00';
    return {
      decorations: {
        matchBorder: comum,
        matchOverviewRuler: comum,
        activeMatchBorder: atual,
        activeMatchBackground: atual,
        activeMatchColorOverviewRuler: atual,
      },
    };
  }
}

function familia({ aparencia }: EstiloEmulador): string {
  return `"${aparencia.fonte}", ${FONTES_RESERVA}`;
}

function opcoesDoEstilo(estilo: EstiloEmulador): ITerminalOptions {
  const { aparencia, paleta, linhasHistorico } = estilo;
  return {
    fontFamily: familia(estilo),
    fontSize: aparencia.tamanhoFonte,
    lineHeight: aparencia.alturaLinha / 100,
    cursorStyle: CURSORES[aparencia.cursor],
    cursorBlink: aparencia.cursorPiscante,
    scrollback: linhasHistorico,
    theme: paleta.cores,
    minimumContrastRatio: paleta.contrasteMinimo,
  };
}
