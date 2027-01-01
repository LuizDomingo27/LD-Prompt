/** Barra de título própria, com os botões da janela à direita como no Kali. */

import type { Janela } from '@/services/portas';
import { criar } from './dom';
import { icone, type NomeIcone } from './icones';

const MARCA_DE_ADMINISTRADOR = 'Administrador: ';
/** O Windows põe a marca, no idioma dele, no título do shell que o usuário não personalizou. */
const MARCA_DO_WINDOWS = /^Administra(?:dor|tor): /;

export class BarraTitulo {
  private readonly titulo = criar('h1', { classe: 'titulo-texto' });
  readonly elemento: HTMLElement;

  constructor(
    private readonly janela: Janela,
    private readonly executar: (tarefa: Promise<void>) => void,
    private readonly administrador: boolean,
  ) {
    // O Tauri usa este atributo para arrastar a janela e para maximizar com dois cliques.
    const arrastavel = { 'data-tauri-drag-region': 'deep' };
    this.elemento = criar(
      'header',
      { classe: 'barra-titulo', atributos: arrastavel },
      this.titulo,
      criar(
        'div',
        { classe: 'botoes-janela' },
        this.botao('Minimizar', 'minimizar', () => janela.minimizar()),
        this.botao('Maximizar ou restaurar', 'maximizar', () => janela.alternarMaximizada()),
        this.botao('Fechar janela', 'fechar', () => janela.fechar()),
      ),
    );
  }

  /** Como no Windows, a marca de administrador vem antes do que o shell informar. */
  definir(informado: string): void {
    const titulo = this.administrador
      ? MARCA_DE_ADMINISTRADOR + informado.replace(MARCA_DO_WINDOWS, '')
      : informado;
    if (this.titulo.textContent === titulo) return;
    this.titulo.textContent = titulo;
    this.executar(this.janela.definirTitulo(titulo));
  }

  private botao(rotulo: string, nome: NomeIcone, acao: () => Promise<void>): HTMLElement {
    return criar(
      'button',
      {
        classe: `botao-janela botao-janela-${nome}`,
        atributos: { type: 'button', tabindex: -1, 'aria-label': rotulo, title: rotulo },
        ao: {
          click: () => this.executar(acao()),
        },
      },
      icone(nome),
    );
  }
}
