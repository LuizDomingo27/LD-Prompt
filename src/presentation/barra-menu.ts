/** Barra de menus: abre ao pressionar e troca de menu ao passar o mouse. */

import { criar } from './dom';
import { botaoDeIcone } from './icones';
import { abrirMenu, fecharMenu, type EntradaMenu, type MotivoFechamento } from './menu';

export interface MenuDaBarra {
  readonly rotulo: string;
  readonly itens: () => readonly EntradaMenu[];
}

export interface OpcoesBarraMenu {
  readonly menus: readonly MenuDaBarra[];
  readonly perfis: () => readonly EntradaMenu[];
  readonly aoCriarAba: () => void;
  readonly aoTerminar: () => void;
}

export class BarraMenu {
  readonly elemento: HTMLElement;
  private readonly menus: HTMLElement;
  private readonly titulos: HTMLButtonElement[];
  private atual: number | undefined;

  constructor(private readonly opcoes: OpcoesBarraMenu) {
    this.titulos = opcoes.menus.map((menu, posicao) => this.criarTitulo(menu.rotulo, posicao));
    this.menus = criar(
      'div',
      { classe: 'menus', atributos: { role: 'menubar', 'aria-label': 'Menus' } },
      ...this.titulos,
    );
    this.elemento = criar('nav', { classe: 'barra-menu' }, this.menus, this.criarBotoesDeAba());
  }

  private criarTitulo(rotulo: string, posicao: number): HTMLButtonElement {
    return criar('button', {
      classe: 'titulo-menu',
      texto: rotulo,
      atributos: { type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', tabindex: -1 },
      ao: {
        pointerdown: (evento) => {
          if (evento.button !== 0) return;
          evento.preventDefault();
          if (this.atual === posicao) fecharMenu();
          else this.abrir(posicao, false);
        },
        pointerenter: () => {
          if (this.atual !== undefined && this.atual !== posicao) this.abrir(posicao, true);
        },
        // Leitor de tela e teclado chegam como clique sem ponteiro.
        click: (evento) => {
          if (evento.detail === 0) this.abrir(posicao, true);
        },
      },
    });
  }

  private abrir(posicao: number, semAnimacao: boolean): void {
    const titulo = this.titulos[posicao];
    const menu = this.opcoes.menus[posicao];
    if (!titulo || !menu) return;
    const { left, bottom } = titulo.getBoundingClientRect();
    abrirMenu({
      itens: menu.itens(),
      posicao: { x: left, y: bottom },
      porTeclado: semAnimacao,
      dono: this.menus,
      aoFechar: (motivo) => this.aoFechar(titulo, motivo),
      aoMoverPara: (passo) => {
        const total = this.titulos.length;
        this.abrir((posicao + passo + total) % total, true);
      },
    });
    this.atual = posicao;
    titulo.setAttribute('aria-expanded', 'true');
  }

  private aoFechar(titulo: HTMLElement, motivo: MotivoFechamento): void {
    titulo.removeAttribute('aria-expanded');
    this.atual = undefined;
    if (motivo !== 'troca') this.opcoes.aoTerminar();
  }

  private criarBotoesDeAba(): HTMLElement {
    const nova = botaoDeIcone('Nova aba', 'mais', () => this.opcoes.aoCriarAba());
    const escolher = botaoDeIcone('Escolher o que abrir', 'seta', (evento) => {
      const { left, bottom } = escolher.getBoundingClientRect();
      abrirMenu({
        itens: this.opcoes.perfis(),
        posicao: { x: left, y: bottom + 4 },
        porTeclado: evento.detail === 0,
        aoFechar: () => this.opcoes.aoTerminar(),
      });
    });
    escolher.classList.add('botao-perfis');
    escolher.setAttribute('aria-haspopup', 'menu');
    return criar('div', { classe: 'botoes-aba' }, nova, escolher);
  }
}
