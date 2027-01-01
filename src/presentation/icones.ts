/** Ícones em linha, desenhados na grade de 16 por 16. */

import type { TipoPerfil } from '@/domain/contrato/TipoPerfil';
import { criar } from './dom';

const TRACOS = {
  mais: 'M8 3.5v9M3.5 8h9',
  seta: 'M4.5 6.5 8 10l3.5-3.5',
  setaCima: 'M4.5 9.5 8 6l3.5 3.5',
  setaDireita: 'M6.5 4.5 10 8l-3.5 3.5',
  fechar: 'm4.5 4.5 7 7M11.5 4.5l-7 7',
  minimizar: 'M4 8.5h8',
  maximizar: 'M4.5 4.5h7v7h-7z',
  certo: 'm3.5 8.5 3 3 6-7',
  local: 'm3.5 4.5 3.5 3.5-3.5 3.5M8.5 11.5h4',
  wsl: 'M2.5 3.5h11v9h-11zM5 6.5 6.5 8 5 9.5M8.5 9.5h2.5',
  ssh: 'M3 3h10v4H3zM3 9h10v4H3zM5.5 5h.01M5.5 11h.01',
} as const satisfies Record<TipoPerfil, string> & Record<string, string>;

export type NomeIcone = keyof typeof TRACOS;

const SVG = 'http://www.w3.org/2000/svg';

export function icone(nome: NomeIcone): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'icone');
  svg.setAttribute('aria-hidden', 'true');
  const traco = document.createElementNS(SVG, 'path');
  traco.setAttribute('d', TRACOS[nome]);
  svg.append(traco);
  return svg;
}

/** Botão só com ícone. O rótulo serve ao leitor de tela e à dica do mouse. */
export function botaoDeIcone(
  rotulo: string,
  nome: NomeIcone,
  aoAcionar: (evento: MouseEvent) => void,
): HTMLButtonElement {
  return criar(
    'button',
    {
      classe: 'botao-icone',
      atributos: { type: 'button', 'aria-label': rotulo, title: rotulo },
      ao: { click: aoAcionar },
    },
    icone(nome),
  );
}
