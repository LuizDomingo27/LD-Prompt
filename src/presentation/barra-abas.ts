/** Barra de abas. Os elementos são reaproveitados para não perder foco nem o segundo clique. */

import type { TipoPerfil } from '@/domain/contrato/TipoPerfil';
import { criar, focarVizinho } from './dom';
import { icone } from './icones';

export interface ResumoAba {
  readonly id: string;
  readonly titulo: string;
  readonly tipo: TipoPerfil;
}

export interface EventosBarraAbas {
  readonly aoEscolher: (id: string) => void;
  readonly aoFechar: (id: string) => void;
  readonly aoRenomear: (id: string) => void;
}

interface AbaDesenhada {
  readonly elemento: HTMLElement;
  readonly titulo: HTMLElement;
}

const BOTAO_DO_MEIO = 1;

export class BarraAbas {
  readonly elemento = criar('div', {
    classe: 'barra-abas',
    atributos: { role: 'tablist', 'aria-label': 'Abas' },
  });
  private readonly desenhadas = new Map<string, AbaDesenhada>();

  constructor(private readonly eventos: EventosBarraAbas) {}

  atualizar(abas: readonly ResumoAba[], ativa: string | undefined, ocultarUnica: boolean): void {
    this.elemento.hidden = ocultarUnica && abas.length < 2;
    const ids = new Set(abas.map((aba) => aba.id));
    for (const [id, { elemento }] of this.desenhadas) {
      if (ids.has(id)) continue;
      elemento.remove();
      this.desenhadas.delete(id);
    }
    for (const aba of abas) this.atualizarAba(aba, aba.id === ativa);
  }

  private atualizarAba(aba: ResumoAba, ativa: boolean): void {
    let desenhada = this.desenhadas.get(aba.id);
    if (!desenhada) {
      desenhada = this.criarAba(aba);
      this.desenhadas.set(aba.id, desenhada);
      this.elemento.append(desenhada.elemento);
    }
    const { elemento, titulo } = desenhada;
    titulo.textContent = aba.titulo;
    elemento.title = aba.titulo;
    elemento.setAttribute('aria-selected', String(ativa));
    elemento.tabIndex = ativa ? 0 : -1;
    if (ativa) elemento.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private criarAba({ id, tipo }: ResumoAba): AbaDesenhada {
    const titulo = criar('span', { classe: 'aba-titulo' });
    // Só para o mouse: um botão dentro da aba confundiria o leitor de tela, que usa Delete.
    const fechar = criar(
      'span',
      {
        classe: 'aba-fechar',
        atributos: { 'aria-hidden': 'true', title: 'Fechar aba' },
        ao: {
          pointerdown: (evento) => evento.stopPropagation(),
          click: (evento) => {
            evento.stopPropagation();
            this.eventos.aoFechar(id);
          },
        },
      },
      icone('fechar'),
    );
    const elemento = criar(
      'div',
      {
        classe: 'aba',
        atributos: { role: 'tab' },
        ao: {
          pointerdown: (evento) => {
            if (evento.button === 0) this.eventos.aoEscolher(id);
          },
          auxclick: (evento) => {
            if (evento.button === BOTAO_DO_MEIO) this.eventos.aoFechar(id);
          },
          dblclick: () => this.eventos.aoRenomear(id),
          keydown: (evento) => this.aoTeclar(evento, id),
        },
      },
      icone(tipo),
      titulo,
      fechar,
    );
    return { elemento, titulo };
  }

  private aoTeclar(evento: KeyboardEvent, id: string): void {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    if (passo !== undefined) {
      focarVizinho([...this.elemento.querySelectorAll<HTMLElement>('.aba')], passo);
    } else if (evento.key === 'Enter' || evento.key === ' ') {
      this.eventos.aoEscolher(id);
    } else if (evento.key === 'Delete') {
      this.eventos.aoFechar(id);
    } else {
      return;
    }
    evento.preventDefault();
  }
}
