/** Avisos passageiros no canto da janela. */

import { criar } from './dom';
import { botaoDeIcone } from './icones';

const DURACAO_MS = 7_000;
const SAIDA_MS = 160;
const MAXIMO_NA_TELA = 3;

export class Avisos {
  readonly elemento = criar('div', { classe: 'avisos' });

  mostrar(mensagem: string, tipo: 'informacao' | 'erro' = 'informacao'): void {
    const repetido = [...this.elemento.children].find(
      (aviso) => aviso.firstElementChild?.textContent === mensagem,
    );
    repetido?.remove();
    while (this.elemento.childElementCount >= MAXIMO_NA_TELA) {
      this.elemento.firstElementChild?.remove();
    }

    const aviso: HTMLElement = criar(
      'div',
      {
        classe: 'aviso',
        atributos: { role: tipo === 'erro' ? 'alert' : 'status', 'data-tipo': tipo },
        ao: {
          pointerenter: () => clearTimeout(espera),
          pointerleave: () => {
            espera = agendar();
          },
        },
      },
      criar('span', { texto: mensagem }),
      botaoDeIcone('Dispensar aviso', 'fechar', () => dispensar(aviso)),
    );
    const agendar = () => setTimeout(() => dispensar(aviso), DURACAO_MS);
    let espera = agendar();
    this.elemento.append(aviso);
  }
}

function dispensar(aviso: HTMLElement): void {
  aviso.dataset['saindo'] = '';
  setTimeout(() => aviso.remove(), SAIDA_MS);
}
