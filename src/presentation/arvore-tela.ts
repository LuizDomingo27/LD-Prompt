/** Desenha a árvore de painéis, com divisórias que se arrastam ou se movem pelo teclado. */

import type { Divisao, No } from '@/domain/arvore-paineis';
import { limitarProporcao, PROPORCAO_MAXIMA, PROPORCAO_MINIMA } from '@/domain/arvore-paineis';
import { criar } from './dom';

export interface OpcoesArvore {
  readonly painel: (id: string) => HTMLElement;
  readonly aoAjustar: (divisao: string, proporcao: number) => void;
}

const PASSO_TECLADO = 0.05;

export function desenharArvore(no: No, opcoes: OpcoesArvore): HTMLElement {
  if (no.tipo === 'painel') return opcoes.painel(no.id);
  const primeiro = criar('div', { classe: 'lado' }, desenharArvore(no.primeiro, opcoes));
  const segundo = criar('div', { classe: 'lado' }, desenharArvore(no.segundo, opcoes));
  const divisoria = new Divisoria(no, { primeiro, segundo }, opcoes.aoAjustar).elemento;
  const classe = `divisao divisao-${no.direcao}`;
  return criar('div', { classe }, primeiro, divisoria, segundo);
}

interface Lados {
  readonly primeiro: HTMLElement;
  readonly segundo: HTMLElement;
}

const METADE = 0.5;

class Divisoria {
  readonly elemento: HTMLElement;
  private readonly emColunas: boolean;
  private proporcao: number;

  constructor(
    private readonly divisao: Divisao,
    private readonly lados: Lados,
    private readonly aoAjustar: OpcoesArvore['aoAjustar'],
  ) {
    this.emColunas = divisao.direcao === 'ladoALado';
    this.proporcao = divisao.proporcao;
    this.elemento = criar('div', {
      classe: 'divisoria',
      atributos: {
        role: 'separator',
        tabindex: 0,
        'aria-label': 'Ajustar tamanho dos painéis',
        'aria-orientation': this.emColunas ? 'vertical' : 'horizontal',
        'aria-valuemin': PROPORCAO_MINIMA * 100,
        'aria-valuemax': PROPORCAO_MAXIMA * 100,
      },
      ao: {
        pointerdown: (evento) => this.pegar(evento),
        pointermove: (evento) => this.arrastar(evento),
        lostpointercapture: () => this.soltar(),
        dblclick: () => this.ajustar(METADE),
        keydown: (evento) => this.aoTeclar(evento),
      },
    });
    this.desenhar(this.proporcao);
  }

  private pegar(evento: PointerEvent): void {
    if (evento.button !== 0) return;
    evento.preventDefault();
    this.elemento.setPointerCapture(evento.pointerId);
    this.elemento.dataset['arrastando'] = '';
  }

  private arrastar({ clientX, clientY }: PointerEvent): void {
    const area = this.elemento.parentElement?.getBoundingClientRect();
    if (!area || !('arrastando' in this.elemento.dataset)) return;
    const { left, top, width, height } = area;
    this.desenhar(this.emColunas ? (clientX - left) / width : (clientY - top) / height);
  }

  private soltar(): void {
    delete this.elemento.dataset['arrastando'];
    this.aoAjustar(this.divisao.id, this.proporcao);
  }

  private aoTeclar(evento: KeyboardEvent): void {
    const teclas = this.emColunas ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const sentido = teclas.indexOf(evento.key);
    if (sentido === -1 || evento.altKey) return;
    evento.preventDefault();
    this.ajustar(this.proporcao + (sentido === 0 ? -PASSO_TECLADO : PASSO_TECLADO));
  }

  private ajustar(proporcao: number): void {
    this.desenhar(proporcao);
    this.aoAjustar(this.divisao.id, this.proporcao);
  }

  private desenhar(pedida: number): void {
    this.proporcao = limitarProporcao(pedida);
    this.lados.primeiro.style.flexGrow = String(this.proporcao);
    this.lados.segundo.style.flexGrow = String(1 - this.proporcao);
    this.elemento.setAttribute('aria-valuenow', String(Math.round(this.proporcao * 100)));
  }
}
