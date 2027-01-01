/** Menu suspenso com submenus, usado pela barra de menus e pelo botão direito. */

import { criar, focarVizinho } from './dom';
import { icone } from './icones';

export interface ItemMenu {
  readonly rotulo: string;
  readonly teclas?: string;
  readonly marcado?: boolean;
  readonly desabilitado?: boolean;
  readonly aoAcionar?: () => void;
  readonly itens?: readonly EntradaMenu[];
}
export type EntradaMenu = ItemMenu | 'separador';

export interface OpcoesMenu {
  readonly itens: readonly EntradaMenu[];
  readonly posicao: { readonly x: number; readonly y: number };
  /** Aberto pelo teclado: foca o primeiro item e dispensa a animação. */
  readonly porTeclado?: boolean;
  /** Área que trata o próprio clique, como a barra de menus. */
  readonly dono?: HTMLElement;
  readonly aoFechar?: (motivo: MotivoFechamento) => void;
  /** Setas laterais fora de um submenu: -1 ou 1. */
  readonly aoMoverPara?: (passo: number) => void;
}

/** `troca` é a barra passando de um menu ao outro: o foco ainda não volta ao terminal. */
export type MotivoFechamento = 'escolha' | 'desistencia' | 'troca';

const MARGEM_DA_JANELA = 6;
const RECUO_SUBMENU = 4;

let aberto: Menu | undefined;

export function haMenuAberto(): boolean {
  return aberto !== undefined;
}

export function fecharMenu(motivo: MotivoFechamento = 'desistencia'): void {
  aberto?.fechar(motivo);
}

export function abrirMenu(opcoes: OpcoesMenu): void {
  fecharMenu('troca');
  aberto = new Menu(opcoes);
}

class Menu {
  private readonly paineis: HTMLElement[] = [];
  private readonly controle = new AbortController();

  constructor(private readonly opcoes: OpcoesMenu) {
    const raiz = this.mostrar(opcoes.itens, opcoes.posicao, opcoes.porTeclado ?? false);
    if (opcoes.porTeclado) itensDe(raiz)[0]?.focus();
    else raiz.focus();

    const { signal } = this.controle;
    const fora = (evento: Event) => {
      const alvo = evento.target as Node;
      const dentro = this.paineis.some((painel) => painel.contains(alvo));
      if (!dentro && !opcoes.dono?.contains(alvo)) this.fechar('desistencia');
    };
    document.addEventListener('pointerdown', fora, { capture: true, signal });
    const desistir = () => this.fechar('desistencia');
    window.addEventListener('blur', desistir, { signal });
    window.addEventListener('resize', desistir, { signal });
  }

  fechar(motivo: MotivoFechamento): void {
    if (aberto !== this) return;
    aberto = undefined;
    this.controle.abort();
    for (const painel of this.paineis) painel.remove();
    this.opcoes.aoFechar?.(motivo);
  }

  private mostrar(
    itens: readonly EntradaMenu[],
    posicao: { x: number; y: number },
    semAnimacao: boolean,
  ): HTMLElement {
    const nivel = this.paineis.length;
    const painel = criar(
      'div',
      {
        classe: 'menu',
        atributos: { role: 'menu', tabindex: -1, 'data-sem-animacao': semAnimacao },
        ao: {
          keydown: (evento) => this.aoTeclar(evento, nivel),
        },
      },
      ...itens.map((item) => this.criarEntrada(item, nivel)),
    );
    document.body.append(painel);
    posicionar(painel, posicao);
    this.paineis.push(painel);
    return painel;
  }

  private criarEntrada(entrada: EntradaMenu, nivel: number): HTMLElement {
    if (entrada === 'separador') {
      return criar('div', { classe: 'menu-separador', atributos: { role: 'separator' } });
    }
    const temSubmenu = entrada.itens !== undefined;
    const botao: HTMLButtonElement = criar(
      'button',
      {
        classe: 'menu-item',
        atributos: {
          type: 'button',
          role: entrada.marcado === undefined ? 'menuitem' : 'menuitemcheckbox',
          tabindex: -1,
          disabled: entrada.desabilitado,
          'aria-checked': entrada.marcado === undefined ? undefined : String(entrada.marcado),
          'aria-haspopup': temSubmenu ? 'menu' : undefined,
        },
        ao: {
          click: () => {
            if (temSubmenu) this.abrirSubmenu(entrada, botao, nivel, false);
            else this.escolher(entrada);
          },
          pointerenter: () => {
            botao.focus({ preventScroll: true });
            this.fecharNiveisAcimaDe(nivel);
            if (temSubmenu) this.abrirSubmenu(entrada, botao, nivel, false);
          },
          keydown: (evento) => {
            if (!temSubmenu || !['ArrowRight', 'Enter', ' '].includes(evento.key)) return;
            evento.preventDefault();
            evento.stopPropagation();
            this.abrirSubmenu(entrada, botao, nivel, true);
          },
        },
      },
      criar('span', { classe: 'menu-marca' }, entrada.marcado ? icone('certo') : undefined),
      criar('span', { classe: 'menu-rotulo', texto: entrada.rotulo }),
    );
    if (entrada.teclas) {
      botao.append(' ', criar('span', { classe: 'menu-teclas', texto: entrada.teclas }));
    }
    if (temSubmenu) botao.append(icone('setaDireita'));
    return botao;
  }

  private escolher(item: ItemMenu): void {
    this.fechar('escolha');
    item.aoAcionar?.();
  }

  private abrirSubmenu(item: ItemMenu, botao: HTMLElement, nivel: number, porTeclado: boolean) {
    this.fecharNiveisAcimaDe(nivel);
    const { right, top } = botao.getBoundingClientRect();
    const posicao = { x: right + RECUO_SUBMENU, y: top - RECUO_SUBMENU };
    const painel = this.mostrar(item.itens ?? [], posicao, porTeclado);
    if (porTeclado) itensDe(painel)[0]?.focus();
  }

  private fecharNiveisAcimaDe(nivel: number): void {
    for (const painel of this.paineis.splice(nivel + 1)) painel.remove();
  }

  private aoTeclar(evento: KeyboardEvent, nivel: number): void {
    const itens = itensDe(evento.currentTarget as HTMLElement);
    const acoes: Record<string, () => void> = {
      ArrowDown: () => focarVizinho(itens, 1),
      ArrowUp: () => focarVizinho(itens, -1),
      Home: () => itens[0]?.focus(),
      End: () => itens.at(-1)?.focus(),
      ArrowLeft: () => this.voltar(nivel),
      ArrowRight: () => this.opcoes.aoMoverPara?.(1),
      Escape: () => this.fechar('desistencia'),
      Tab: () => this.fechar('desistencia'),
    };
    const acao = acoes[evento.key];
    if (!acao) return;
    evento.preventDefault();
    evento.stopPropagation();
    acao();
  }

  private voltar(nivel: number): void {
    if (nivel === 0) {
      this.opcoes.aoMoverPara?.(-1);
      return;
    }
    this.fecharNiveisAcimaDe(nivel - 1);
    const anterior = this.paineis[nivel - 1];
    anterior?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
  }
}

function itensDe(painel: HTMLElement): HTMLElement[] {
  return [...painel.querySelectorAll<HTMLElement>('.menu-item:not(:disabled)')];
}

/** Mantém o menu dentro da janela. */
function posicionar(menu: HTMLElement, { x, y }: { x: number; y: number }): void {
  const { width, height } = menu.getBoundingClientRect();
  const limiteX = window.innerWidth - width - MARGEM_DA_JANELA;
  const limiteY = window.innerHeight - height - MARGEM_DA_JANELA;
  menu.style.left = `${Math.max(MARGEM_DA_JANELA, Math.min(x, limiteX))}px`;
  menu.style.top = `${Math.max(MARGEM_DA_JANELA, Math.min(y, limiteY))}px`;
}
